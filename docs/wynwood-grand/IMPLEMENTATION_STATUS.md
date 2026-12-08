# Implementation status

Branch: `feature/wynwood-grand` (not pushed, not deployed). Updated 8 Dec 2026 (late evening).

## Done
- Existing site audit; reference artifact inspected in full; source inventory.
- 3D engine (`shared/floor-plan-viewer/`): procedural walls with door/window/sliding/opening cut-outs, parapets, coloured room floors, 25 illustrative furniture pieces at real sizes, HTML room labels, dollhouse + top-down + room focus + reset, cut-away vs full-height walls, furnished toggle, touch (drag/pinch/two-finger pan), full screen, renders only when something moves (saves battery), WebGL check and fallback.
- Validator with 12-item human checklist and automatic checks; publication gate in the build.
- Page template + Wynwood Grand review build: hero, overview with "to be confirmed" tags, floor plan request panel (no plans invented), map loaded on request, enquiry form (consent, same email service, never sends on review builds), agent profile with photo, CEA disclosures, sticky mobile bar, analytics hooks that use whatever the site already has.
- SEO: unique title, description, canonical, Open Graph, JSON-LD, one h1, alt text; `noindex` until release.
- Tests: 68/68 checks passing (7 Dec run; re-run 8 Dec).

- Developer documents applied: 430 homes / 14 blocks / 8 storeys / unit mix confirmed; all 8 official plans on the page; site plan + 47 facilities.
- 3D models of **all 8 unit types** built from the CAD drawings and validated 12/12 against their own plans (awaiting Dave's approval). The page shows the 3D model first for every type; the official plan is the second tab.
- `tools/trace_plan.py`: reusable tracing aid (scale bar, structural walls, metre grid, overlay sized to each plan).
- 3D site model of all 14 blocks / 54 stacks with a month-by-time sun study per stack (see SITE_MODEL_AND_SUN.md).
- 16 s intro flyover video under the hero, rendered from the site model (no AI video, no cost).
- Dave's photo from the existing site (letterbox bars cropped) in the header, hero and agent section.
- Camera framing fits each model's actual footprint, so large layouts (5P1) are not shown small.
- Walk-through of every unit: eye-level view from the front door, drag to look around, tap the floor to walk there or hold the arrows (keys: arrows / WASD), "Go to…" any room, Escape or Exit to leave. Walls, windows, balcony railings and large furniture cannot be walked through; every main room is reachable on foot.
- Site model fixed to a stable rectangle with zoom/turn/top-view buttons (it grew endlessly on high-resolution phones).
- Furniture rebuilt as detailed, realistic pieces (legs, cushions, pillows and duvets, cabinet doors and handles, sink, hob and hood, WC, basins, glass showers, washer, chairs, wood and fabric textures) for all eight unit types; still drawn in code, no downloads.
- Site model: compass ring with sunrise/sunset sides, the sun's daily path and position, sun on every storey (per-floor strips and a "sun on each floor now" colour mode), strong unit-type colours; intro video re-rendered.
- Fixed: the "To be confirmed" facts legend had been overwritten by the site legend.
- Facts checked against CDL's briefing deck: vacant possession 28 Feb 2032, District 25, Blk 21–47, lease from 24 Nov 2025, 352 car park lots, consultants, show units, Green Mark.
- Agent details moved to a footer paragraph (name, CEA no., Huttons and licence, contact) with a "subject to change / does not depict the actual unit" disclaimer; no agent photos; neutral "we" wording; WhatsApp messages no longer name the agent.
- Location map from the deck with drag, zoom, rotate (buttons, mouse, touch, keys) and the legend as text; artist's impressions on facilities (hover preview, click to open); interior design gallery; 3D finishes and fittings restyled to the deck's interior design. Deck images are gated (not public until cleared).
- Enquiries to a Google Sheet via Apps Script with an instant email alert (setup: LEADS.md).
- 30 s 9:16 TikTok video from our own 3D renders (tools/capture_tiktok.mjs + tools/make_tiktok.sh).
- Tests: 178/178 passing.

## Pending
- Dave's approval of the eight models and of the site model / sun study; permission to use developer plans in adverts; developer name/tenure/dates from the e-brochure.
- Optional: voiceover or music on the flyover via AIcutPro (quote first).
- Social-format (9:16) walkthrough videos from the unit models (scripts in MARKETING_VIDEO_PLAN.md).
- Homepage link to the new page (one line in `index.html`, after approval).
- Sitemap: the site has none; add `sitemap.xml` at release (optional).
- Unit comparison (P2).

## Known limitations
- 3D is a cut-away schematic, not photoreal. Curved walls are approximated by short straight segments.
- Floor plan tracing is manual (by design: no AI drawing recognition this sprint).
- Docs and data in the repo are public on GitHub and on the site (the repo is public). No secrets are stored.
