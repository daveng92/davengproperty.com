# Implementation status

Branch: `feature/wynwood-grand` (not pushed, not deployed). Updated 8 Dec 2026 (evening).

## Done
- Existing site audit; reference artifact inspected in full; source inventory.
- 3D engine (`shared/floor-plan-viewer/`): procedural walls with door/window/sliding/opening cut-outs, parapets, coloured room floors, 25 illustrative furniture pieces at real sizes, HTML room labels, dollhouse + top-down + room focus + reset, cut-away vs full-height walls, furnished toggle, touch (drag/pinch/two-finger pan), full screen, renders only when something moves (saves battery), WebGL check and fallback.
- Validator with 12-item human checklist and automatic checks; publication gate in the build.
- Page template + Wynwood Grand review build: hero, overview with "to be confirmed" tags, floor plan request panel (no plans invented), map loaded on request, enquiry form (consent, same email service, never sends on review builds), agent profile with photo, CEA disclosures, sticky mobile bar, analytics hooks that use whatever the site already has.
- SEO: unique title, description, canonical, Open Graph, JSON-LD, one h1, alt text; `noindex` until release.
- Tests: 68/68 checks passing (7 Dec run; re-run 8 Dec).

- Developer documents applied: 430 homes / 14 blocks / 8 storeys / unit mix confirmed; all 8 official plans on the page; site plan + 47 facilities.
- 3D models of **3PS1** and **4P2** built from the CAD drawing and validated 12/12 (awaiting Dave's approval).
- `tools/trace_plan.py`: reusable tracing aid (scale bar, structural walls, metre grid, overlay).
- Tests: 103/103 passing.

## Pending
- Dave's approval of the two models; permission to use developer plans in adverts; developer name/tenure/dates from the e-brochure.
- Next models: 4PS2 (reported show unit), then the other five.
- Video capture script (needs a validated model).
- Homepage link to the new page (one line in `index.html`, after approval).
- Sitemap: the site has none; add `sitemap.xml` at release (optional).
- Unit comparison (P2).

## Known limitations
- 3D is a cut-away schematic, not photoreal. Curved walls are approximated by short straight segments.
- Floor plan tracing is manual (by design: no AI drawing recognition this sprint).
- Docs and data in the repo are public on GitHub and on the site (the repo is public). No secrets are stored.
