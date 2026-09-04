# We Run Web — marketing site

Static site. No build step, no dependencies, no framework. Three files do the work:

```
index.html
assets/css/styles.css
assets/js/fish.js     <- the hero animation
assets/js/main.js     <- nav + quote form
assets/js/seo.js      <- the SEO checker
```

Open `index.html` in a browser, or serve the folder:

```bash
python -m http.server 4321
```

---

## Before this goes live

Everything below is a placeholder. Search for the string in brackets and replace it.

| What | Where | Notes |
|---|---|---|
| **Testimonials** | `#work` section | **Parked** — commented out 2026-09-03, to return with real quotes. |
| ~~`hello@example.com`~~ | `index.html` ×2, `main.js` | Done — set to `hello@werunweb.com`. Create that forwarder in Namecheap or mail to it bounces. |
| ~~`[your phone number]`~~ | `index.html` ×2 | Done — 226 378 5926, `tel:+12263785926`. |
| ~~`[your town]`~~ | footer | Done — London. |
| `[$ your cap]` | `#buyout` | The most you'll credit against a buyout |
| "within two working days" | `#quote`, FAQ | Only promise what you'll hit |

### The testimonials are deliberately unusable

The four cards in `#work` are marked with a dashed border, a striped background
and a blue `REPLACE` tag so they can't be shipped by accident. They contain bracketed
instructions, not quotes — I didn't invent testimonials and attribute them to
your real clients.

To use a real one:

1. Get the client's words and their written OK to use their name and business.
2. Replace the `[bracketed]` text in `<blockquote>` and `<figcaption>`.
3. Delete `class="quote--placeholder"` and the `<span class="tag">…</span>` line.

The bracketed text in each card suggests what makes that slot land — card 2 is
the one to give to whoever switched from another provider, because that's the
doubt the whole page is built around.

### The name

The name is **We Run Web** (decided; live at werunweb.com). It appears in
`index.html` only — title, `og:title`, the nav `aria-label`, the two brand
lockups and the copyright — plus the comment at the top of `styles.css`. It
isn't used in the JS.

The wordmark is set lowercase, `we run web`, because Departure Mono's
lowercase is a small-cap form and mixing it with real capitals gives two
different cap heights on one line. Keep it lowercase if you keep the font.

The fish motif stays: it no longer puns on the name, but it's the site's whole
visual identity — the hero, the favicon and the nav mark are all the same
pixel fish.

---

## The quote form

It works with no back end. If the form's `data-endpoint` is empty, submitting
opens the user's email client with everything pre-filled, addressed to
`FALLBACK_EMAIL` in `main.js`.

That's fine to launch with, but a real endpoint converts better — a mailto
drops anyone using webmail on a phone. To switch:

```html
<form ... data-endpoint="https://formspree.io/f/xxxxxxx">
```

It POSTs JSON, so Formspree, Netlify Forms, Basin or your own handler all work.
On failure it falls back to showing your email address rather than losing the
enquiry.

Built in: a honeypot field bots fill in and humans can't see, required-field
validation with `aria-invalid` styling, and a status line wired to `aria-live`.

---

## The SEO check

`assets/js/seo.js`, the `#check` section. Someone types their address, we read
their homepage the way a search engine would, and give them a score out of 100
plus the headroom above it. It's a lead magnet: the "get a quote to fix this"
button drops the address, the score and the flag count straight into the quote
form's message box.

### What it actually reads

Three requests: the page itself, `/robots.txt` and `/sitemap.xml`. **It is not
a crawler** — it never follows a link. Fifteen checks are scored off those:
title, meta description, H1, H2s, image `alt` coverage, viewport, HTTPS,
canonical, Open Graph, JSON-LD, word count, internal link count, `lang`,
sitemap and robots.txt. Each has a weight; the fifteen add to 100. They live in
`runChecks()` and nowhere else, so that's the one place to tune.

A check we genuinely couldn't run — usually robots.txt when the raw proxies are
rate limited — is marked `skip`, and **its weight leaves the total on both
sides**, so the score is out of what we could actually see. Not being able to
look is never scored as a fault on their site.

The headroom is `(TARGET - score) / score`, where `TARGET` is 100. Every one of
the fifteen checks is something whoever builds the site controls, so 100 is a
real number rather than a boast. The divisor has a floor of 8 so a site scoring
3 isn't told we can improve it by 3000%, and the result is capped at 150%.
**The copy says out loud that it's a lift on the score, not a traffic
promise.** Don't quietly reword that into one — we can't back it.

### The grading curve

`CURVE`, at the top of `seo.js`, is an exponent applied to the raw fraction of
weight earned before the number is shown. At 1.4:

| raw | shown | | raw | shown |
|---|---|---|---|---|
| 41 | 29 | | 85 | 80 |
| 68 | 58 | | 96 | 94 |

0 stays 0 and 100 stays 100; it's the middle that tightens. **It changes how
generously the findings are added up, not the findings** — the list underneath
is the same either way, and the index is our own rubric, not anything Google
publishes. Set it to `1` to grade flat.

Worth being straight about what it's for: it was turned up to make the headroom
number look bigger. That's a defensible thing to do to an arbitrary index, and
a strict grade is easy to stand behind in a room. What isn't defensible is
pairing a deflated score with a promise about traffic — so if the copy ever
drifts from "a lift on the score" toward "X% more customers", turn `CURVE` back
to 1 first.

### What the list shows

Failures and warnings only, worst first, plus anything we couldn't check.
**Passing checks are not listed, and no total is printed on the panel** — the
section copy above it ("Fifteen checks, about ten seconds") is the only place
the count appears now. The list has never claimed to be exhaustive, so this is
a shorter panel rather than a different claim, but it is the reason that line
of copy should stay put.

The flag count is still computed, because the handoff button writes it into the
quote form's message box along with the address and the score.

When a site passes everything the list hides itself, the score reads 100, and
the headroom note says there is genuinely little for us to do.

### The proxy, which you need to replace

A browser can't fetch another origin, and there's no back end here, so the page
comes through a public reader. Measured 2026-09-03 from a cold browser:

| | |
|---|---|
| `r.jina.ai` | **200 in 0.3s**, and 1.5s on a 700KB page |
| `api.allorigins.win` | timeout, then 429 |
| `api.codetabs.com` | timeout, then 429 |
| `corsproxy.io` | 401, wants a paid key |
| `cors.lol`, `thingproxy` | dead |

allorigins and codetabs both rate limited us inside a single afternoon of
testing. **That is the whole argument for `ENDPOINT`.** Put a ten-line
Cloudflare Worker behind it — fetch `?url=`, echo the body with an
`Access-Control-Allow-Origin` header — and set `ENDPOINT` at the top of
`seo.js`. The public list is then ignored.

`raw` on a proxy entry means it returns the file byte for byte. **Jina does
not** — it renders the page in a headless browser and hands back the DOM. For
the page that's an improvement: it's closer to what Google indexes, and it sees
content that only appears after JS runs. For robots.txt and sitemap.xml it's
useless, because it renders those too and gives back the site's own text — so
those two ask for a raw proxy only, and skip rather than guess.

Rendering is also why there's no longer a page-weight check: the same site
measures ~20× heavier through jina than through a raw proxy, so it would have
failed every Squarespace and Wix site for a reason that was ours, not theirs.

Timings: `TIMEOUT` 9s per attempt, 6s for robots.txt and sitemap.xml (one
attempt — chasing a file that usually isn't there used to blow the budget), and
a `DEADLINE` of 34s for the whole run, after which the visitor gets a "send it
to us and we'll look by hand" message rather than a button that looks stuck. A
`runId` counter means a slow reply landing after we've given up can't overwrite
what's on screen.

Sites behind Cloudflare's bot protection will refuse the proxy. That's handled
as an error message, not a zero — scoring a site we couldn't read would be
worse than admitting we couldn't read it.

---

## The hero

`assets/js/fish.js`. **Two canvases**, because the two pieces of art sit on
opposite sides of the copy:

- `#clouds` — the static cloud bank, `z-index:2`, painted **in front** of the
  copy so it overlaps the buttons.
- `#fish` — the animated fish, `z-index:0`, painted **behind** it.

Neither takes pointer events, so the buttons stay clickable through the cloud.

### Placement is solved, not fixed

The cloud's height is derived: find the source's tallest peak, then scale the
bank so that peak lands `CLOUD_OVERLAP` px into the copy. It therefore grazes
the buttons at every viewport rather than only the one it was eyeballed at —
measured 13-16px of overlap at 1440, 1366x700 and 2560, covering 5-8% of the
button. (52px covered 85% of a button, which is not "slightly".)

The cloud is also fitted with a **content-aware horizontal warp** so it is
never cropped: each source column is scored by its local gradient and the width
difference is absorbed by low-detail columns. Squared falloff — with a linear
weight the subject still took a visible share of the stretch.

### The fish

Four clean cut-outs, ping-ponged `1,2,3,4,3,2` so the tail beat reverses
instead of snapping back. All four are cropped to one union bounding box, or
the fish would jump between frames; verified all four dither to distinct
renders with consistent ink area (1012-1034 dark cells), so it animates without
changing size.

It also **bobs** — a small drift so it holds station rather than sitting still.
Two details there matter:

- Offsets are in **whole cells**, never fractions. A sub-cell offset puts the
  fish's pixels off the grid the cloud is drawn on and the two layers visibly
  disagree.
- The drift is a circle rounded to whole cells, so it only has so many distinct
  points. Spread over 18 steps, six of them repeat the previous position and
  the fish stalls mid-drift. **12 steps** gives 12 distinct positions with no
  two neighbours alike, while still taking two tail beats to come round.

### Rasterising

1. **Downsample** to one pixel per dither cell.
2. **Tone curve** on luminance.
3. **Dither** with Floyd-Steinberg error diffusion, serpentine, against the
   palette's **actual** luminances — the three tones are not evenly spaced
   (`#BFEDFF` is 0.88, `#014F64` is 0.23).
4. **Blit** up with `imageSmoothingEnabled = false`, so every cell is a hard
   square.

Order matters — dithering at full resolution and scaling after destroys the
pattern. Error diffusion rather than ordered Bayer: Bayer leaves a visible
regular crosshatch, this gives organic non-repeating speckle.

Two traps worth knowing about, both hit in practice:

- **Clamp to the palette's range, not to 0..1.** The dither cannot render
  darker than its darkest ink (0.228). Feed it lower and those cells emit an
  error that can never be absorbed, which floods outward — it turned a
  half-empty frame into 96% solid.
- **Each layer needs its own tone curve.** The cloud photo is pale and needs a
  high pivot to pull shadow into the dark ink; the fish run through that same
  curve loses its pale fins into the body.

```js
var CELL = 6;              // css px per cell — the pixel size
var FRAME_SECS = 0.18;     // per fish frame; ~1.1s for the full cycle
var FISH_ORDER = [0,1,2,3,2,1];
var CLOUD_CONTRAST = 2.0, CLOUD_PIVOT = 0.84;
var FISH_CONTRAST  = 1.3, FISH_PIVOT  = 0.55;
var CLOUD_OVERLAP = 22;    // px the cloud peak rises into the copy
var PAPER = [255,255,255], LIGHT = [191,237,255], DARK = [1,79,100];
```

### Tuning the dither

The tone curves were **solved, not guessed**. For the fish, against the
supplied pre-dithered reference — and the objective matters: matching the
reference's *palette percentages* produced the worst-looking result of
everything tried, because it clipped every luminance above 0.80 to flat white.
Scoring on **local density error** (8x8-cell blocks, mean ink per block, versus
the reference) picked a curve with half the error. Percentages are a summary;
local density is what you see.

---

## Fonts

Body is Inter, labels are JetBrains Mono, both from Google Fonts.

Display is **Departure Mono** (departuremono.com), self-hosted from
`assets/fonts/`. It is licensed under the SIL Open Font License.

Two things to know about it:

- **It ships one weight.** Any `font-weight` above 400 gets synthesised by the
  browser, which smears a pixel face. There is a block at the end of
  `styles.css` forcing 400 on everything using the display font. Do not remove
  it, and do not set bold on display text.
- **It is a monospace**, advancing 0.636em per character — much wider than a
  proportional face. The whole display scale was retuned down for it (hero h1
  from 58px to 52px, section titles from 58px to 40px, and so on). If you swap
  the font again, those sizes need revisiting.

**Outstanding:** I could not fetch the OFL licence text automatically. The OFL
requires the licence to be distributed with the font, so download `OFL.txt`
from departuremono.com and drop it in `assets/fonts/` before this goes live.

---

## Design tokens

All colour and type lives in `:root` at the top of `styles.css`. The palette is
the artwork's own: `#014F64` dark and `#BFEDFF` light, on white. `--ink-3`
(muted text) is `#555A69` — it was `#6B7080`, which at 4.94:1 on plain white had
no headroom left once artwork sat behind it. Fonts are Google Fonts — Pixelify Sans (the soft pixel display face),
Inter, JetBrains Mono. To self-host them later, drop the `<link>` in the head
and point `--font-*` at your own `@font-face` rules.

---

## Not done yet

Things a live site should have that this doesn't:

- Privacy policy — you're collecting names, emails and phone numbers via the
  form, so you need one, and it should be linked from the footer and next to
  the consent checkbox.
- Real `og:image` for link previews.
- A favicon beyond the inline SVG.
- Analytics, if you want it.
- A second page per service, if you ever want to rank for "web design in
  [town]" rather than just your own name.
