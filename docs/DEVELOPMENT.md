# Development notes

How the less obvious parts of the site work, and the decisions behind them.

## The quote form

`assets/js/main.js`. With `data-endpoint` empty, the form builds a `mailto:` link
addressed to `FALLBACK_EMAIL` and also renders the enquiry in a read-only text box
with a copy button and the phone number. A `mailto:` does nothing on a phone that
only uses webmail, and the page cannot tell whether it worked, so the on-screen copy
is the safety net.

With an endpoint set, the form POSTs JSON. On failure it shows the email address
rather than dropping the enquiry. Validation marks fields with `aria-invalid`, the
status line is `aria-live`, and a hidden `company_url` honeypot drops bot
submissions silently.

## The SEO check

`assets/js/seo.js`. A visitor enters an address; the page reads it the way a search
engine would and shows a score out of 100 plus the headroom above it. The "get a
quote to fix this" button copies the address, the score and the number of flags into
the quote form.

### What it reads

Three requests: the page, `/robots.txt` and `/sitemap.xml`. It never follows a link.
Fifteen weighted checks add to 100: title, meta description, H1, H2s, image `alt`
coverage, viewport, HTTPS, canonical, Open Graph, JSON-LD, word count, internal link
count, `lang`, sitemap and robots.txt. They all live in `runChecks()`.

A check that could not run (usually robots.txt when the raw proxies are rate
limited) is marked `skip` and its weight leaves both sides of the total, so a site is
never marked down for something the check could not see.

Headroom is `(TARGET - score) / score` with `TARGET` at 100. The divisor has a floor
of 8 and the result is capped at 150%. The copy describes it as a lift on the score,
not on traffic; keep it that way.

### The grading curve

`CURVE`, at the top of `seo.js`, is an exponent applied to the raw fraction of weight
earned. At 1.4:

| raw | shown | | raw | shown |
|---|---|---|---|---|
| 41 | 29 | | 85 | 80 |
| 68 | 58 | | 96 | 94 |

0 and 100 are unchanged. It changes how strictly the findings are totalled, not the
findings. The index is our own rubric, not anything Google publishes. If the copy ever
moves from "a lift on the score" toward a traffic promise, set `CURVE` back to 1
first.

### What the list shows

Failures and warnings, worst first, plus anything that could not be checked. Passing
checks are not listed and no total is printed. The flag count is still computed for
the quote-form handoff. A site that passes everything shows 100 and a note that there
is little to improve.

### The proxy

A browser cannot fetch another origin and there is no back end, so pages come
through a public reader. Measured 2026-09-03:

| reader | result |
|---|---|
| `r.jina.ai` | 200 in 0.3s, 1.5s on a 700KB page |
| `api.allorigins.win` | timeout, then 429 |
| `api.codetabs.com` | timeout, then 429 |
| `corsproxy.io` | 401, needs a paid key |
| `cors.lol`, `thingproxy` | offline |

The fallbacks rate limited within an afternoon of testing, which is the reason for
`ENDPOINT`: a small Cloudflare Worker that fetches `?url=` and returns the body with
an `Access-Control-Allow-Origin` header. Once set, the public list is ignored.

`raw` on a proxy entry means it returns the file byte for byte. Jina does not: it
renders the page in a headless browser and returns the DOM. That suits the page
itself (it sees content added by JavaScript, closer to what Google indexes) but not
`robots.txt` or `sitemap.xml`, so those two use raw proxies only and skip rather than
guess. Rendering is also why there is no page-weight check: a site measures about 20
times heavier through Jina than through a raw proxy.

Timings: `TIMEOUT` is 9s per attempt, 6s for robots.txt and sitemap.xml (one attempt
each), and `DEADLINE` is 34s for the whole run, after which the visitor is offered a
manual review. A `runId` counter stops a late reply from overwriting a newer result.
Sites behind Cloudflare bot protection refuse the proxy; that shows as an error, not a
zero.

## The hero artwork

`assets/js/fish.js` draws two canvases on either side of the copy:

- `#clouds`, the static cloud bank, at `z-index: 2`, in front of the copy so it
  overlaps the buttons.
- `#fish`, the animated fish, at `z-index: 0`, behind it.

Neither takes pointer events.

### Placement

The cloud's height is derived from its tallest peak, scaled so that peak sits
`CLOUD_OVERLAP` px into the copy at every viewport (13-16px of overlap measured at
1440, 1366x700 and 2560). A content-aware horizontal warp fits the cloud to the width
without cropping: each source column is scored by its local gradient and low-detail
columns absorb the difference, with squared falloff.

### The fish

Four cut-outs played `1,2,3,4,3,2` so the tail reverses instead of snapping back, all
cropped to one bounding box so the fish does not jump between frames. The four frames
dither to a consistent ink area (1012-1034 dark cells).

The fish drifts in whole-cell steps only; a sub-cell offset would put its pixels off
the cloud's grid. The drift is a circle rounded to cells, sampled at 12 steps, which
gives 12 distinct positions with no repeats between neighbours.

### Rasterising

1. Downsample to one pixel per dither cell.
2. Apply a tone curve to luminance.
3. Floyd-Steinberg error diffusion, serpentine, against the palette's actual
   luminances (`#BFEDFF` is 0.88, `#014F64` is 0.23).
4. Scale up with `imageSmoothingEnabled = false`.

Dithering has to happen before scaling. Error diffusion is used instead of ordered
Bayer, which leaves a visible regular crosshatch.

Two traps:

- Clamp to the palette's range, not to 0..1. Input darker than the darkest ink
  (0.228) produces error that can never be absorbed and floods the frame.
- Each layer needs its own tone curve. The pale cloud photo needs a high pivot; the
  same curve on the fish loses its pale fins.

```js
var CELL = 6;              // css px per cell
var FRAME_SECS = 0.18;     // per fish frame
var FISH_ORDER = [0,1,2,3,2,1];
var CLOUD_CONTRAST = 2.0, CLOUD_PIVOT = 0.84;
var FISH_CONTRAST  = 1.3, FISH_PIVOT  = 0.55;
var CLOUD_OVERLAP = 22;    // px the cloud peak rises into the copy
var PAPER = [255,255,255], LIGHT = [191,237,255], DARK = [1,79,100];
```

The fish tone curve was fitted against the supplied pre-dithered reference by local
density error (mean ink per 8x8-cell block). Matching overall palette percentages
instead clipped every luminance above 0.80 to white and looked worst of everything
tried.

## Fonts

Body text is Inter and labels are JetBrains Mono, both from Google Fonts. The display
face is Departure Mono, self-hosted in `assets/fonts/` under the SIL Open Font
License (`assets/fonts/OFL.txt`).

- It ships one weight. Any `font-weight` above 400 is synthesised and smears the
  pixel shapes, so a block at the end of `styles.css` forces 400 wherever it is used.
- It is monospaced at 0.636em per character, much wider than a proportional face, so
  the display sizes were reduced for it (hero h1 52px, section titles 40px). Swapping
  the font means revisiting those sizes.
- The wordmark is lowercase, `we run web`, because the face's lowercase is a small-cap
  form and mixing it with capitals gives two cap heights on one line.

## Design tokens

All colour and type is in `:root` at the top of `styles.css`. The palette is the
artwork's own: `#014F64` and `#BFEDFF` on white. `--ink-3` (muted text) is `#555A69`
for contrast headroom over the artwork.

## Testimonials

The `#work` section is commented out until there are real quotes with written
permission to use the client's name. To restore a card, replace the bracketed text in
its `<blockquote>` and `<figcaption>`, then remove `class="quote--placeholder"` and its
tag line.
