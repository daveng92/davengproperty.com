# Floor plan validation

No Wynwood Grand model exists yet: the official floor plans have not been supplied. **No 3D model will be shown on the live page until it passes this process.**

## Process for each unit type

1. Put the official plan page in `projects/wynwood-grand/floor-plans/` (only if we may use it) and note document + page number.
2. Trace it into `projects/wynwood-grand/geometry/<TYPE>.json` (metres; schema in `shared/floor-plan-viewer/SCHEMA.md`). Scale from printed dimensions where shown; otherwise from the stated area, and mark affected rooms `"approx": true`.
3. Run `python3 tools/validate_geometry.py --all projects/wynwood-grand`. It checks shapes, overlaps, openings on walls, furniture fits inside rooms, traced area vs official area (expect 82–100% of strata area because walls are excluded), and writes `projects/wynwood-grand/validation/<TYPE>.md`.
4. Review side by side with the official plan (build with `--allow-draft-3d`, open the page, compare tabs). Fill the 12-item checklist in the geometry file: room count, room arrangement, walls, doors, windows, kitchen, bathrooms, balcony, main entrance, proportions, dimensions, furniture fit. Record reviewer and date.
5. Set `validation.status` to `validated` only when all 12 pass. The build then offers the model on the page automatically.

## Status (8 Dec 2026)

| Unit type | Homes | Traced | Auto checks | 12-point checklist | Overlay evidence | Agent approval | On page |
|---|---|---|---|---|---|---|---|
| **3PS1** (3-bed + study, 883 sq ft) | 120 | yes | pass | 12/12 pass | `projects/wynwood-grand/validation/3PS1-overlay.webp` | **pending Dave** | review build |
| **4P2** (4-bed, 1,076 sq ft) | 104 | yes | pass | 12/12 pass | `projects/wynwood-grand/validation/4P2-overlay.webp` | **pending Dave** | review build |
| other 6 types | 206 | no | – | – | – | – | official 2D plan only |

How they were made: `tools/trace_plan.py` measures the printed 5 m scale bar (1 m = 28.344 PDF points), lifts the grey "wall not allowed to be hacked" hatching straight out of the CAD drawing as wall outlines, and draws a metre grid for reading partitions, doors and windows. The finished model is drawn back over the official plan (`trace_plan.py overlay`) and checked line by line.

Known approximations (shown in each model's `validation.assumptions`): ceiling 2.8 m, window sills and door heights (not on the plan), railing type at balcony and A/C ledges. Models show the typical floor (#02–#08); first-storey PES units and mirror-image (*) stacks differ as the plan notes.

Why 3PS1 and 4P2 first: they are the 3-bed and 4-bed types with the most homes (120 and 104). Portals report 3PS1 and 4PS2 as the show units; 4PS2 is the natural next model.

Next: 4PS2, then 3D1, 3PS2, 4P1, 4PS1, 5P1 (about 30–45 min each with the tool).
