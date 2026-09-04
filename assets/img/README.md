# Hero artwork

Two layers, and they sit on opposite sides of the copy.

```
cloudbg.png              static cloud bank — painted IN FRONT of the copy
fish1..fish4.png         the fish — animated, painted BEHIND the copy
```

## The cloud

`cloudbg.png`, used whole. It is opaque (white sky, not transparent), so ink
comes from darkness.

Its height is **solved, not fixed**: the code finds the source's tallest peak
and scales the bank so that peak lands `CLOUD_OVERLAP` px into the copy. That
is what makes it graze the buttons at every viewport instead of only the one it
was eyeballed at. Lower `CLOUD_OVERLAP` for less overlap, raise it for more —
52 covered 85% of a button, 22 covers about 5%.

It is fitted with a content-aware horizontal warp so it is never cropped; see
`allocate()` in `fish.js`.

## The fish

Four clean cut-outs, played **ping-pong** — `1,2,3,4,3,2` then repeat — so the
tail beat reverses rather than snapping back to the start. `FISH_ORDER` in
`fish.js`, `FRAME_SECS` for the speed (0.18s per frame, so a ~1.1s cycle).

Requirements for replacements:

- **Same pixel dimensions, subject in the same place.** All four are cropped to
  one union bounding box, so frames that disagree will make the fish jump.
- **One subject, nothing else.** The box is taken from the ink extent, so
  anything else in the frame widens it and shrinks the fish.
- White or transparent background both work.

## What happens to them

Both layers go through the same pipeline: downsampled to one pixel per dither
cell, tone curve, Floyd-Steinberg error diffusion against the palette's actual
luminances, blitted back up with smoothing off.

**Each layer has its own tone curve** (`CLOUD_CONTRAST`/`CLOUD_PIVOT` and
`FISH_CONTRAST`/`FISH_PIVOT`). This is not fussiness — the cloud photo is pale
and needs a high pivot to pull any shadow into the dark ink, and running the
fish through that same curve collapses its pale fins into the body and loses
the shape. If you swap either source for something with a different exposure,
re-solve that layer's pair.

## Unused

`fish-a.png`, `fish-b.png` and `fish-sheet.png` are earlier artwork, no longer
referenced. The sheet's fish could not be used: it is connected to its plume in
all four frames, with no gap to cut on.
