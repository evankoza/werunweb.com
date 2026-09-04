/* ==============================================================
   Hero art: a static dithered cloud bank in FRONT of the copy,
   and an animated fish BEHIND it.

   Two canvases, because they sit on opposite sides of the text.
   The cloud bank is meant to overlap the buttons — its height is
   solved so its highest peak lands CLOUD_OVERLAP px above where
   the copy ends, at any viewport.

   RASTERISING (both layers, identically)
     1. Downsample to one pixel per dither cell.
     2. Tone curve on luminance.
     3. Floyd-Steinberg error diffusion, serpentine, against the
        palette's ACTUAL luminances — the three tones are not
        evenly spaced (#BFEDFF is 0.88, #014F64 is 0.23).
     4. Blit back up with smoothing off, so every cell is a hard
        square.

   Downsample first, dither second — dithering at full resolution
   and scaling after destroys the pattern. Error diffusion rather
   than ordered Bayer: Bayer leaves a visible regular crosshatch.

   The cloud is fitted with a content-aware horizontal warp so it
   is never cropped; see allocate(). The fish is a sprite and is
   simply placed.
   ============================================================== */

(function () {
  'use strict';

  var fishCv  = document.getElementById('fish');
  var cloudCv = document.getElementById('clouds');
  if (!fishCv || !fishCv.getContext) return;
  var fishCtx  = fishCv.getContext('2d');
  var cloudCtx = cloudCv ? cloudCv.getContext('2d') : null;
  // the reflection that hangs from the top of the section below the hero
  var echoCv   = document.getElementById('clouds-echo');
  var echoCtx  = echoCv ? echoCv.getContext('2d') : null;

  var CELL = 4;             // css px per dither cell — the pixel size
  var FRAME_SECS = 0.18;    // how long each fish frame holds

  // Ping-pong, so the tail beat reverses instead of snapping back to the
  // start: 1,2,3,4,3,2 and repeat.
  var FISH_ORDER = [0, 1, 2, 3, 2, 1];

  // Bob: a small drift so the fish holds station rather than sitting still.
  //
  // Offsets are in whole CELLs, never fractions — a sub-cell offset would put
  // the fish's pixels off the grid the cloud is drawn on and the two layers
  // would visibly disagree.
  //
  // 2 cycles, not 3. The drift is a circle of radius BOB_X/BOB_Y rounded to
  // whole cells, so it only has so many distinct points: spread over 18 steps
  // six of them repeat the previous position and the fish stalls mid-drift.
  // 12 steps gives 12 distinct positions and no two neighbours alike, while
  // still taking two tail beats to come round — slower than the fins.
  var BOB_X = 2, BOB_Y = 2, BOB_CYCLES = 2;

  // Tone curves, one per layer — the two sources have different exposures and
  // a single curve cannot serve both. The cloud photo is pale, so it needs a
  // high pivot to pull shadow structure down into the dark ink at all. Run
  // the fish through that same curve and its pale fins collapse into the body,
  // losing the shape entirely.
  //
  // Fish values are the ones solved against the pre-dithered reference by
  // local density error; cloud values were swept for this source.
  var CLOUD_CONTRAST = 2.0, CLOUD_PIVOT = 0.84;
  var FISH_CONTRAST  = 1.3, FISH_PIVOT  = 0.55;

  var PAPER = [255, 255, 255];
  var LIGHT = [191, 237, 255];   // #BFEDFF
  var DARK  = [  1,  79, 100];   // #014F64
  var PAL   = [PAPER, LIGHT, DARK];
  var PAL_LUM = PAL.map(function (p) {
    return (p[0] * 0.299 + p[1] * 0.587 + p[2] * 0.114) / 255;
  });
  // The dither cannot render darker than its darkest ink. Feeding it values
  // below this makes those cells emit an error that can never be absorbed,
  // which floods outward and drags the whole image dark.
  var LUM_MIN = Math.min.apply(null, PAL_LUM);
  var LUM_MAX = Math.max.apply(null, PAL_LUM);

  var CLOUD_OVERLAP = 22;   // px the cloud peak rises past the end of the copy
  var FISH_BOOST    = 2.2;  // the photo's orange body is mid-luminance

  // Share of the hero width the fish spans, and where its centre sits down
  // the hero. Narrow viewports get a bigger sprite: there the art runs BEHIND
  // the copy under a scrim (see styles.css), and at the wide-screen 17% it was
  // too small to find through it. Sitting it lower on those viewports keeps
  // the extra size off the h1 — it crosses the body copy instead, which the
  // scrim carries far more comfortably than a pixel display face.
  // NARROW_MAX tracks the 900px breakpoint that turns that scrim on.
  var FISH_W = 0.17, FISH_W_NARROW = 0.28;
  var FISH_Y = 0.28, FISH_Y_NARROW = 0.38;
  var NARROW_MAX = 900;
  var MAX_SQUEEZE   = 1.4;
  var MIN_COL = 0.15, MAX_COL = 8;

  var CLOUD_SRC = 'assets/img/cloudbg.png';
  var FISH_SRC  = ['assets/img/fish1.png', 'assets/img/fish2.png',
                   'assets/img/fish3.png', 'assets/img/fish4.png'];

  var cloudImg = null, fishImgs = [], fishCrops = [];
  var fishFrames = [], order = [0];
  var W = 0, H = 0, cols = 0, rows = 0;
  var EW = 0, EH = -1;                      // the reflection canvas; see fitEcho
  var visible = true, shown = -1, shownOx = 1e9, shownOy = 1e9;
  var startedAt = 0, ready = false;

  var reduced = window.matchMedia &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- shared: dither a luminance grid onto a canvas -------- */

  function ditherToCanvas(buf) {
    var idx = new Uint8Array(cols * rows);
    var r, c, k, i, fwd, cn, b;
    for (r = 0; r < rows; r++) {
      var l2r = (r & 1) === 0;
      for (k = 0; k < cols; k++) {
        c = l2r ? k : cols - 1 - k;
        i = r * cols + c;
        var v = buf[i];
        var best = 0, bd = Infinity;
        for (var q = 0; q < 3; q++) {
          var dd = v - PAL_LUM[q]; if (dd < 0) dd = -dd;
          if (dd < bd) { bd = dd; best = q; }
        }
        idx[i] = best;
        var err = v - PAL_LUM[best];
        fwd = l2r ? 1 : -1; cn = c + fwd;
        if (cn >= 0 && cn < cols) buf[i + fwd] += err * 0.4375;
        if (r + 1 < rows) {
          b = i + cols;
          if (c - fwd >= 0 && c - fwd < cols) buf[b - fwd] += err * 0.1875;
          buf[b] += err * 0.3125;
          if (cn >= 0 && cn < cols) buf[b + fwd] += err * 0.0625;
        }
      }
    }
    var out = document.createElement('canvas');
    out.width = cols; out.height = rows;
    var octx = out.getContext('2d');
    var im = octx.createImageData(cols, rows), od = im.data;
    for (i = 0; i < cols * rows; i++) {
      var lvl = idx[i];
      if (lvl === 0) { od[i * 4 + 3] = 0; continue; }   // paper -> transparent
      var col = PAL[lvl];
      od[i * 4] = col[0]; od[i * 4 + 1] = col[1];
      od[i * 4 + 2] = col[2]; od[i * 4 + 3] = 255;
    }
    octx.putImageData(im, 0, 0);
    return out;
  }

  function tone(Y, k, pivot) {
    Y = (Y - pivot) * k + pivot;
    return Y < LUM_MIN ? LUM_MIN : Y > LUM_MAX ? LUM_MAX : Y;
  }

  /* ---- content-aware column allocation ---------------------- */

  function allocate(energy, n, target) {
    // Squared falloff: with a linear weight the subject still takes a visible
    // share of the stretch; squaring pushes nearly all of it onto flat sky.
    var i, u = new Float32Array(n), sum = 0;
    for (i = 0; i < n; i++) { var e = energy[i] + 0.02; u[i] = 1 / (e * e); sum += u[i]; }
    if (!(sum > 0)) sum = 1;
    for (i = 0; i < n; i++) u[i] /= sum;
    var t = new Float32Array(n), delta = target - n;
    for (i = 0; i < n; i++) t[i] = 1 + delta * u[i];
    for (var pass = 0; pass < 5; pass++) {
      var s = 0, free = 0;
      for (i = 0; i < n; i++) {
        if (t[i] < MIN_COL) t[i] = MIN_COL; else if (t[i] > MAX_COL) t[i] = MAX_COL;
        s += t[i];
        if (t[i] > MIN_COL + 1e-6 && t[i] < MAX_COL - 1e-6) free++;
      }
      var diff = target - s;
      if (Math.abs(diff) < 0.5) break;
      if (!free) { var kk = target / (s || 1); for (i = 0; i < n; i++) t[i] *= kk; break; }
      for (i = 0; i < n; i++)
        if (t[i] > MIN_COL + 1e-6 && t[i] < MAX_COL - 1e-6) t[i] += diff / free;
    }
    return t;
  }

  /* ---- the cloud bank -------------------------------------- */

  // where the copy ends, in canvas coordinates
  function copyBottom() {
    var cr = fishCv.getBoundingClientRect();
    var cta = document.querySelector('.hero .hero__cta');
    if (!cta || !cr.height) return H * 0.62;
    return cta.getBoundingClientRect().bottom - cr.top;
  }

  function buildCloud() {
    if (!cloudImg || !cloudCtx) return null;

    // Sample the source once to find how high its tallest peak sits, so the
    // bank can be scaled to land that peak just over the copy.
    var pw = 160, ph = Math.max(1, Math.round(pw * cloudImg.height / cloudImg.width));
    var pc = document.createElement('canvas'); pc.width = pw; pc.height = ph;
    var pg = pc.getContext('2d');
    pg.fillStyle = '#fff'; pg.fillRect(0, 0, pw, ph);
    pg.drawImage(cloudImg, 0, 0, pw, ph);
    var pd = pg.getImageData(0, 0, pw, ph).data;
    var topRow = ph, x, y, j;
    for (y = 0; y < ph && topRow === ph; y++)
      for (x = 0; x < pw; x++) {
        j = (y * pw + x) * 4;
        if ((pd[j] * 0.299 + pd[j + 1] * 0.587 + pd[j + 2] * 0.114) / 255 < 0.97) {
          topRow = y; break;
        }
      }
    var peak = topRow / ph;                    // fraction down the source

    // artTop + peak*artH = copyBottom - CLOUD_OVERLAP   ->  solve for artH
    var want = copyBottom() - CLOUD_OVERLAP;
    var artH = (1 - peak) > 0.05 ? (H - want) / (1 - peak) : H;
    if (artH > H * 1.6) artH = H * 1.6;
    if (artH < H * 0.35) artH = H * 0.35;

    var aspect = cloudImg.width / cloudImg.height;
    var natW = artH * aspect;
    var srcWin = 1;
    if (natW / W > MAX_SQUEEZE) srcWin = (W * MAX_SQUEEZE) / natW;

    var artRows = Math.max(1, Math.ceil(artH / CELL));
    var rowOff  = rows - artRows;
    var natCols = Math.max(2, Math.round(natW * srcWin / CELL));

    var tmp = document.createElement('canvas');
    tmp.width = natCols; tmp.height = artRows;
    var tc = tmp.getContext('2d');
    tc.fillStyle = '#fff'; tc.fillRect(0, 0, natCols, artRows);
    tc.imageSmoothingEnabled = true; tc.imageSmoothingQuality = 'high';
    var cropX = cloudImg.width * (1 - srcWin);
    tc.drawImage(cloudImg, cropX, 0, cloudImg.width - cropX, cloudImg.height,
                 0, 0, natCols, artRows);
    var px = tc.getImageData(0, 0, natCols, artRows).data;

    var i, r, c, n = natCols * artRows;
    var luma = new Float32Array(n);
    for (i = 0; i < n; i++)
      luma[i] = tone((px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 +
                      px[i * 4 + 2] * 0.114) / 255, CLOUD_CONTRAST, CLOUD_PIVOT);

    var energy = new Float32Array(natCols);
    for (c = 0; c < natCols; c++) {
      var acc = 0;
      for (r = 0; r < artRows; r++) {
        var v = luma[r * natCols + c];
        var lv = c > 0 ? luma[r * natCols + c - 1] : v;
        var rv = c < natCols - 1 ? luma[r * natCols + c + 1] : v;
        var uv = r > 0 ? luma[(r - 1) * natCols + c] : v;
        acc += Math.abs(rv - lv) + Math.abs(v - uv) * 0.5;
      }
      energy[c] = acc / artRows;
    }

    var t = allocate(energy, natCols, cols);
    var cum = new Float32Array(natCols + 1);
    for (i = 0; i < natCols; i++) cum[i + 1] = cum[i] + t[i];
    var map = new Float32Array(cols), p = 0;
    for (c = 0; c < cols; c++) {
      var wnt = c + 0.5;
      while (p < natCols - 1 && cum[p + 1] < wnt) p++;
      var f = t[p] > 0 ? (wnt - cum[p]) / t[p] : 0;
      map[c] = p + (f < 0 ? 0 : f > 1 ? 1 : f);
    }

    var buf = new Float32Array(cols * rows);
    for (i = 0; i < buf.length; i++) buf[i] = 1;
    for (r = 0; r < rows; r++) {
      var sr = r - rowOff;
      if (sr < 0 || sr >= artRows) continue;
      var base = sr * natCols;
      for (c = 0; c < cols; c++) {
        var m = map[c], c0 = m | 0;
        if (c0 > natCols - 1) c0 = natCols - 1;
        var c1 = c0 + 1 < natCols ? c0 + 1 : c0;
        var fr = m - c0;
        buf[r * cols + c] = luma[base + c0] * (1 - fr) + luma[base + c1] * fr;
      }
    }
    return ditherToCanvas(buf);
  }

  /* ---- the fish -------------------------------------------- */

  // These frames are clean cut-outs — one fish, nothing else — so the ink
  // bounding box IS the fish. (An earlier version scanned for a gap between
  // subject and background because the artwork was a whole composition; that
  // would be actively wrong here, since a thin row between body and trailing
  // fin would read as the gap and truncate the tail.)
  function inkBox(ink, w, h) {
    var x0 = w, y0 = h, x1 = -1, y1 = -1, x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++)
      if (ink[y * w + x] > 0.10) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    if (x1 < x0) return null;
    return { x0: x0, y0: y0, x1: x1, y1: y1 };
  }

  function cropFish() {
    var raw = fishImgs.map(function (img) {
      var sc = Math.min(1, 700 / img.width);
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * sc));
      c.height = Math.max(1, Math.round(img.height * sc));
      var g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      var px = g.getImageData(0, 0, c.width, c.height).data;
      var ink = new Float32Array(c.width * c.height);
      for (var i = 0; i < ink.length; i++)
        ink[i] = 1 - (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 +
                      px[i * 4 + 2] * 0.114) / 255;
      return { w: c.width, h: c.height, ink: ink, box: inkBox(ink, c.width, c.height) };
    });
    if (!raw.length || raw.some(function (r) { return !r.box; })) return;

    // one union box for every frame, or the fish jumps between them
    var u = { x0: 1e9, y0: 1e9, x1: -1, y1: -1 }, pad = 4;
    raw.forEach(function (r) {
      u.x0 = Math.min(u.x0, r.box.x0); u.y0 = Math.min(u.y0, r.box.y0);
      u.x1 = Math.max(u.x1, r.box.x1); u.y1 = Math.max(u.y1, r.box.y1);
    });
    u.x0 = Math.max(0, u.x0 - pad); u.y0 = Math.max(0, u.y0 - pad);
    fishCrops = raw.map(function (r) {
      var x1 = Math.min(r.w - 1, u.x1 + pad), y1 = Math.min(r.h - 1, u.y1 + pad);
      var cw = x1 - u.x0 + 1, ch = y1 - u.y0 + 1;
      var f = new Float32Array(cw * ch);
      for (var y = 0; y < ch; y++) for (var x = 0; x < cw; x++)
        f[y * cw + x] = r.ink[(y + u.y0) * r.w + (x + u.x0)];
      return { w: cw, h: ch, data: f };
    });
  }

  function sampleCrop(fr, sx, sy) {
    if (sx < 0 || sy < 0 || sx >= fr.w - 1 || sy >= fr.h - 1) return 0;
    var xi = sx | 0, yi = sy | 0, fx = sx - xi, fy = sy - yi;
    var i = yi * fr.w + xi;
    var a = fr.data[i], b = fr.data[i + 1];
    var c = fr.data[i + fr.w], d = fr.data[i + fr.w + 1];
    var t1 = a + (b - a) * fx, t2 = c + (d - c) * fx;
    return t1 + (t2 - t1) * fy;
  }

  function buildFish(fr) {
    var aspect = fr.h / fr.w;
    var narrow = W <= NARROW_MAX;
    var fw = Math.min(W * (narrow ? FISH_W_NARROW : FISH_W),
                      (H * 0.40) / aspect);
    var fh = fw * aspect;
    var x0 = W - fw - W * 0.10;                 // upper right
    var y0 = Math.max(H * 0.06,
                      H * (narrow ? FISH_Y_NARROW : FISH_Y) - fh * 0.5);
    var scale = fw / fr.w;

    var buf = new Float32Array(cols * rows);
    for (var i = 0; i < buf.length; i++) buf[i] = 1;
    var c0 = Math.max(0, Math.floor(x0 / CELL));
    var c1 = Math.min(cols - 1, Math.ceil((x0 + fw) / CELL));
    var r0 = Math.max(0, Math.floor(y0 / CELL));
    var r1 = Math.min(rows - 1, Math.ceil((y0 + fh) / CELL));
    for (var r = r0; r <= r1; r++) {
      var y = r * CELL + CELL * 0.5;
      for (var c = c0; c <= c1; c++) {
        var x = c * CELL + CELL * 0.5;
        var ink = sampleCrop(fr, (x - x0) / scale, (y - y0) / scale) * FISH_BOOST;
        if (ink <= 0) continue;
        if (ink > 1) ink = 1;
        buf[r * cols + c] = tone(1 - ink, FISH_CONTRAST, FISH_PIVOT);
      }
    }
    return ditherToCanvas(buf);
  }

  /* ---- the reflection -------------------------------------- */

  // How far up from the hero's bottom edge the bank's ink reaches. The whole
  // bank is reflected, so this is exactly how deep the reflection has to be:
  // any shallower and it ends on a cut line, which is the thing the
  // reflection exists to get rid of.
  function inkDepth(cf) {
    var g = cf.getContext('2d');
    var d = g.getImageData(0, 0, cf.width, cf.height).data;
    for (var r = 0; r < cf.height; r++) {
      var base = r * cf.width * 4;
      for (var c = 0; c < cf.width; c++)
        if (d[base + c * 4 + 3] !== 0) {
          // +1 so the row the ink starts on is included, not butted against
          var depth = H - r * CELL + 1;
          return depth < 0 ? 0 : depth > H ? H : depth;
        }
    }
    return 0;
  }

  // The reflection sizes itself and the space the next section leaves for it,
  // so --echo-h is written from here rather than set in the stylesheet — the
  // depth depends on the artwork, which is only known once it has loaded.
  function fitEcho(cf) {
    if (!echoCv || !echoCtx) return;
    var depth = cf ? inkDepth(cf) : 0;
    if (depth !== EH || W !== EW) {
      EW = W; EH = depth;
      document.documentElement.style.setProperty('--echo-h', depth + 'px');
      sizeCanvas(echoCv, echoCtx, EW, EH);
    }
    drawEcho(cf);
  }

  // The hero's bottom EH px, flipped about the hero's bottom EDGE — not about
  // the nearest cell line. The edge cuts a row of cells part way through, and
  // mirroring about the edge itself is what gives the reflection an identical
  // part-row to meet it with, so the seam reads as a fold rather than a join.
  function drawEcho(cf) {
    if (!echoCtx || !EH) return;
    echoCtx.clearRect(0, 0, EW, EH);
    if (!cf) return;
    echoCtx.save();
    echoCtx.scale(1, -1);
    echoCtx.translate(0, -H);          // hero y -> echo y = H - y
    echoCtx.imageSmoothingEnabled = false;
    echoCtx.drawImage(cf, 0, 0, cols, rows, 0, 0, cols * CELL, rows * CELL);
    echoCtx.restore();
  }

  /* ---- assembly -------------------------------------------- */

  function blitFish(idx, ox, oy) {
    if (!fishFrames.length) return;
    if (idx === shown && ox === shownOx && oy === shownOy) return;
    shown = idx; shownOx = ox; shownOy = oy;
    fishCtx.clearRect(0, 0, W, H);
    fishCtx.imageSmoothingEnabled = false;
    fishCtx.drawImage(fishFrames[idx], 0, 0, cols, rows,
                      ox * CELL, oy * CELL, cols * CELL, rows * CELL);
  }

  function rebuild() {
    if (!W || !H || !cols) return;
    if (cloudImg && cloudCtx) {
      var cf = buildCloud();
      cloudCtx.clearRect(0, 0, W, H);
      cloudCtx.imageSmoothingEnabled = false;
      if (cf) cloudCtx.drawImage(cf, 0, 0, cols, rows, 0, 0, cols * CELL, rows * CELL);
      fitEcho(cf);
    }
    if (fishCrops.length) {
      fishFrames = fishCrops.map(buildFish);
      // drop any order entry we have no frame for, so a missing file
      // degrades to a shorter loop instead of blanking the fish
      order = FISH_ORDER.filter(function (i) { return i < fishFrames.length; });
      if (!order.length) order = [0];
      shown = -1; shownOx = 1e9; shownOy = 1e9;
      blitFish(order[0], 0, 0);
      ready = true;
    }
  }

  function sizeCanvas(cv, ctx, w, h) {
    if (!cv || !ctx) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  function resize() {
    var rect = fishCv.getBoundingClientRect();
    var w = Math.max(1, Math.round(rect.width));
    var h = Math.max(1, Math.round(rect.height));
    if (w === W && h === H) return;
    W = w; H = h;
    sizeCanvas(fishCv, fishCtx, W, H);
    sizeCanvas(cloudCv, cloudCtx, W, H);
    cols = Math.ceil(W / CELL) + 1;
    rows = Math.ceil(H / CELL) + 1;
    rebuild();
  }

  function tick(now) {
    window.requestAnimationFrame(tick);
    if (!visible || !ready) return;
    if (!startedAt) startedAt = now;
    var tick_ = Math.floor((now - startedAt) / 1000 / FRAME_SECS);
    var step = tick_ % order.length;
    var ang = (tick_ / (order.length * BOB_CYCLES)) * Math.PI * 2;
    blitFish(order[step],
             Math.round(Math.sin(ang) * BOB_X),
             Math.round(Math.cos(ang) * BOB_Y));
  }

  function load() {
    var pending = 1 + FISH_SRC.length, got = 0;
    var done = function () {
      if (++got < pending) return;
      cropFish();
      resize();
      rebuild();
      if (!reduced) { startedAt = 0; window.requestAnimationFrame(tick); }
    };
    var ci = new Image();
    ci.onload = function () { cloudImg = ci; done(); };
    ci.onerror = done;
    ci.src = CLOUD_SRC;
    FISH_SRC.forEach(function (src, i) {
      var im = new Image();
      im.onload = function () { fishImgs[i] = im; done(); };
      im.onerror = done;
      im.src = src;
    });
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) {
      visible = e[0].isIntersecting;
    }, { threshold: 0 }).observe(fishCv);
  }
  document.addEventListener('visibilitychange', function () {
    visible = !document.hidden;
  });
  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(function () { resize(); });
    ro.observe(fishCv);
    // the cloud height is solved from where the copy ends, so refit when the
    // copy reflows (webfonts landing, a rewritten headline)
    var copyEl = document.querySelector('.hero__copy');
    if (copyEl) ro.observe(copyEl);
  } else {
    window.addEventListener('resize', resize);
  }
  if (document.fonts && document.fonts.ready)
    document.fonts.ready.then(function () { rebuild(); });

  resize();
  load();
})();
