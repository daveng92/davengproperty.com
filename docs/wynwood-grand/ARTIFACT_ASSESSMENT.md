# Reference artifact assessment

Artifact inspected: Dave's copy "Thomson Reserve by Hugo (Copy)" (claude.ai artifact `cf0aa289…`), the same app as the shared reference link. Read in full (9.2 MB single HTML file) on 7 Dec 2026.

## What it is

- A **compiled React single-page app** (minified bundle, Tailwind CSS v4), one HTML file with images embedded as data. No readable source code is included, only the build output.
- Its 3D is **React Three Fiber / Three.js**, but it is a **site model**, not an interior model: building footprints from map data are extruded into blocks, units are picked by stack and level, and the developer's **2D floor plan image is laid flat onto each unit's outline**, aligned with hand-tuned clip polygons and transform matrices per unit type.
- There are **no walls, doors, windows, rooms or furniture** generated from the floor plans. Rooms are not separated in 3D.
- Geometry is **hardcoded per project**: unit outlines, image alignment matrices, block data, north angle. Nothing is derived automatically from floor plans.
- Other modules: SVG sun-path study per unit, calculators driven by a shared "Vantage rules" file (ABSD, LTV, EC rules), unit price tables, agent branding for its author (Hugo, a different agent) and a "powered by" lockup.
- External dependencies: Google Fonts; all else inlined.

## Can it be reused?

**No, not efficiently and not without permission.**

1. It does not do what this brief needs (interior 3D rooms, furniture, room selection). Its 3D is a block/stack picker with a flat plan image.
2. Only minified output is available. Adapting it means editing a 9 MB compiled bundle with hardcoded Thomson Reserve data: slower and riskier than building clean.
3. It is another agent's work and branding. "May be reusable" is not a licence; we would need the author's written permission and, realistically, his source code.
4. Some of its features are out of scope for this sprint (sunlight simulation, stack/floor selection).

## Options compared

| Option | Verdict |
|---|---|
| A. Adapt the artifact with permission | Rejected: no source, wrong kind of 3D, permission not held |
| B. Recreate its site-model 3D | Rejected: needs block/site data we don't have; doesn't help buyers see rooms |
| **C. Own lightweight viewer: traced floor plan → procedural 3D (Three.js)** | **Chosen**: fits the brief, small, reusable, every wall traceable back to the official plan |

## Ideas worth keeping (re-implemented, not copied)

- Official plan always one tap away from the model.
- Data-driven project config so new launches reuse the page.
- Clear credit line under developer images.
