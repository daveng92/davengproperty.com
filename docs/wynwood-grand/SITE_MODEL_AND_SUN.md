# 3D site model, sun study and intro flyover

Added 8 Dec 2026 at Dave's request ("a 3D view of each unit stack and block and the time series of the sun facing on each stack and block"; "a short video ... flyover of the whole development as an introduction"). The first sprint had listed sunlight simulation and stack selection as out of scope; this request overrides that.

## What is on the page

- **Blocks, stacks & sun** section (`#site-3d`), placed before the official site plan. All 14 blocks and 54 stacks in 3D on a ground made from the site plan. Month and time controls move the sun and shadows; "Play the day" runs 7 am to 7 pm.
- Tapping a stack (or a block button, or a row in the block table) shows: unit type and size, which way its outer walls face, a month-by-time chart of direct sun on those walls (blue morning, orange afternoon), average morning and afternoon sun hours for low, middle and high storeys, a button to open that unit type in 3D, and a WhatsApp button that names the stack.
- **Intro video** under the hero: 16 s flyover of the same site model with titles (`projects/wynwood-grand/marketing/flyover.mp4`, about 2 MB). Muted, plays only while on screen, does not download until then.

## Fix, 8 Dec (later)

On phones with high-resolution screens the model's box kept growing (each resize made the canvas taller), so it looked long and blank. The box is now a fixed rectangle (16:10 on larger screens, 4:3 on phones) and the canvas is pinned inside it. On-screen buttons added: zoom in/out, turn left/right, top view, reset (drag, pinch and scroll still work). On narrow screens stack numbers appear once you zoom in.

## Clearer sun and colours (8 Dec, evening)

- **Where the sun is:** a compass ring hugs the site with N, **E · sunrise** (blue) and **W · sunset** (orange). The day's path of the sun is drawn on the ring (blue dots before 1 pm, orange after), and the sun itself is a glowing marker on the ring with a beam towards the site and a label ("Morning sun · 27° up"). The text under the model says it in words, e.g. "Afternoon sun from the north-west".
- **Sun on each floor:** `tools/sun_study.py` now works out every storey (1 to 8), not just low/middle/high. A stack's panel shows one strip per storey for the chosen month (blue = morning sun, orange = afternoon, grey = shade, black line = time chosen) with morning and afternoon hours, and the year chart for any storey you tap. **Colour by → Sun on each floor now** paints every storey of every block yellow (in sun) or grey (in shade) at the chosen time; "Play the day" animates it.
- **Unit-type colours:** blocks are coloured clearly by unit type (amber 3D, terracotta 3PS, teal 4P, blue 4PS, purple 5P), with a legend under the model. The pale colours before came from the site plan's own pastel key; the type of each stack is from the brochure schedule. The intro video was re-rendered with the new colours.

## How it is made

| Step | Tool | Source |
|---|---|---|
| Unit outlines and block layout | colour tracing of the site plan (one-off, scratch scripts) → `projects/wynwood-grand/site/site.json` | Site plan, BP CX ES No. ES20260521-50017-CG01, 30 Oct 2026; 0–25 m scale bar (1 m = 3.208 pt) |
| Stack → unit type | brochure type schedule | checked: 0 mismatches across 54 stacks |
| North | site plan north point: 21° anticlockwise from page-up | |
| Heights | 8 storeys × 3.15 m + roof | 8 storeys from developer documents; storey height assumed |
| Sun positions | NOAA formula, lat 1.4285, lon 103.7955, UTC+8, 21st of each month, every 15 min 07:00–19:00 | |
| Sun on each stack | `tools/sun_study.py projects/wynwood-grand/site/site.json` → `site/sun.json` | shadows from the development's own blocks only |
| Viewer | `shared/site-viewer/site.js` (same vendored Three.js, loads only when the section is near the screen) | |
| Flyover | `tools/capture_flyover.mjs` renders frames from the same viewer; FFmpeg adds titles and encodes | no AI video generation used |

Sanity checks done: east-facing stack 13 gets its sun in the morning; south-south-west stack 22 gets more sun in December than in June, as expected just north of the equator.

## Limits (stated on the page under the model)

- Indicative only. The site plan itself says unit outlines are not a representation of the actual units.
- Trees, balconies, A/C ledges, the multi-storey car park roof details and all buildings outside the site are not modelled.
- Sun hours describe sun on the stack's outer walls, not inside a particular unit.
- The site model and sun study are blocked from the release build until Dave sets `"siteModelApproved": true` in `projects/wynwood-grand/project.json`.

## Video: AIcutPro not used

The flyover is rendered from our own model with free tools (Playwright + FFmpeg), so it shows the real block layout and costs nothing. AIcutPro could add a voiceover or music; that is optional and would be quoted with `estimate_cost` first.
