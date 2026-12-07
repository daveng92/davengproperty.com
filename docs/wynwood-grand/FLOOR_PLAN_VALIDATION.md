# Floor plan validation

No Wynwood Grand model exists yet: the official floor plans have not been supplied. **No 3D model will be shown on the live page until it passes this process.**

## Process for each unit type

1. Put the official plan page in `projects/wynwood-grand/floor-plans/` (only if we may use it) and note document + page number.
2. Trace it into `projects/wynwood-grand/geometry/<TYPE>.json` (metres; schema in `shared/floor-plan-viewer/SCHEMA.md`). Scale from printed dimensions where shown; otherwise from the stated area, and mark affected rooms `"approx": true`.
3. Run `python3 tools/validate_geometry.py --all projects/wynwood-grand`. It checks shapes, overlaps, openings on walls, furniture fits inside rooms, traced area vs official area (expect 82–100% of strata area because walls are excluded), and writes `projects/wynwood-grand/validation/<TYPE>.md`.
4. Review side by side with the official plan (build with `--allow-draft-3d`, open the page, compare tabs). Fill the 12-item checklist in the geometry file: room count, room arrangement, walls, doors, windows, kitchen, bathrooms, balcony, main entrance, proportions, dimensions, furniture fit. Record reviewer and date.
5. Set `validation.status` to `validated` only when all 12 pass. The build then offers the model on the page automatically.

## Status

| Unit type | Plan in hand | Traced | Auto checks | Human checklist | Publishable |
|---|---|---|---|---|---|
| (awaiting official plans) | – | – | – | – | – |

Engine test: fictional layout `tests/fixtures/test-fixture-3br.json` passes automatic checks (101.6 m² traced, 0 errors). It is flagged fictional and can never be published.

## Priority once plans arrive

1. Most popular 3-bed (reported show unit **3PS1**, 883 sq ft, to be confirmed).
2. Most popular 4-bed (reported show unit **4PS2**, to be confirmed).
3. Other show units, then the rest. Estimated 45–75 minutes per layout including review.
