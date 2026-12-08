# Floor plan validation

All eight Wynwood Grand unit types now have a 3D model traced from the developer's CAD floor plans. **No 3D model is shown on the live page until it passes this process and you approve it.**

## Process for each unit type

1. Put the official plan page in `projects/wynwood-grand/floor-plans/` (only if we may use it) and note document + page number.
2. Trace it into `projects/wynwood-grand/geometry/<TYPE>.json` (metres; schema in `shared/floor-plan-viewer/SCHEMA.md`). Scale from printed dimensions where shown; otherwise from the stated area, and mark affected rooms `"approx": true`.
3. Run `python3 tools/validate_geometry.py --all projects/wynwood-grand`. It checks shapes, overlaps, openings on walls, furniture fits inside rooms, traced area vs official area (expect 82–100% of strata area because walls are excluded), and writes `projects/wynwood-grand/validation/<TYPE>.md`.
4. Review side by side with the official plan (build with `--allow-draft-3d`, open the page, compare tabs). Fill the 12-item checklist in the geometry file: room count, room arrangement, walls, doors, windows, kitchen, bathrooms, balcony, main entrance, proportions, dimensions, furniture fit. Record reviewer and date.
5. Set `validation.status` to `validated` only when all 12 pass. The build then offers the model on the page automatically.

## Status (8 Dec 2026, late)

| Unit type | Homes | Traced | Auto checks | 12-point checklist | Overlay evidence | Agent approval | On page |
|---|---|---|---|---|---|---|---|
| **3D1** (3-bed deluxe, 829 sq ft) | 24 | yes | pass | 12/12 pass | `projects/wynwood-grand/validation/3D1-overlay.webp` | **pending Dave** | review build (3D shown first) |
| **3PS1** (3-bed + study, 883 sq ft) | 120 | yes | pass | 12/12 pass | `projects/wynwood-grand/validation/3PS1-overlay.webp` | **pending Dave** | review build (3D shown first) |
| **3PS2** (3-bed + study, 915 sq ft) | 16 | yes | pass | 12/12 pass | `projects/wynwood-grand/validation/3PS2-overlay.webp` | **pending Dave** | review build (3D shown first) |
| **4P1** (4-bed, 1,066 sq ft) | 32 | yes | pass | 12/12 pass | `projects/wynwood-grand/validation/4P1-overlay.webp` | **pending Dave** | review build (3D shown first) |
| **4P2** (4-bed, 1,076 sq ft) | 104 | yes | pass | 12/12 pass | `projects/wynwood-grand/validation/4P2-overlay.webp` | **pending Dave** | review build (3D shown first) |
| **4PS1** (4-bed + study, 1,163 sq ft) | 32 | yes | pass | 12/12 pass | `projects/wynwood-grand/validation/4PS1-overlay.webp` | **pending Dave** | review build (3D shown first) |
| **4PS2** (4-bed + study, 1,173 sq ft) | 80 | yes | pass | 12/12 pass | `projects/wynwood-grand/validation/4PS2-overlay.webp` | **pending Dave** | review build (3D shown first) |
| **5P1** (5-bed, 1,313 sq ft) | 22 | yes | pass | 12/12 pass | `projects/wynwood-grand/validation/5P1-overlay.webp` | **pending Dave** | review build (3D shown first) |

Traced room area is 88–90% of the official strata area for every type, as expected with walls and service voids left out.

How they were made: `tools/trace_plan.py` measures the printed 5 m scale bar (1 m = 28.344 PDF points), lifts the grey "wall not allowed to be hacked" hatching straight out of the CAD drawing as wall outlines, and draws a metre grid for reading partitions, doors and windows. The finished model is drawn back over the official plan (`trace_plan.py overlay`) and checked line by line.

Known approximations (shown in each model's `validation.assumptions`): ceiling 2.8 m, window sills and door heights (not on the plan), railing type at balcony and A/C ledges. Models show the typical floor (#02–#08); first-storey PES units and mirror-image (*) stacks differ as the plan notes.

Where layouts repeat, the later models reuse parts of an earlier checked model and are then redrawn over their own plan: 3D1 and 3PS2 share their upper rooms with 3PS1, 4P1 and 4PS1 share most rooms with 4P2, and 4PS2 is close to a mirror image of 4PS1. 5P1 was traced on its own. Every model's overlay was checked against its own official plan, not against the model it started from.

Dotted walls that the plans say apply only to certain stacks are left out of the typical-floor models (noted in each model's `variant` text).

Walk-through mode uses the same models. Ceiling height (2.8 m), eye height (1.6 m) and door/window heights are illustrative; the disclaimer beside the model applies.
