# Wynwood Grand launch: master plan

Goal: enquiries, showflat appointments and qualified leads from the Wynwood Grand preview, plus a page template reusable for future launches.

## Findings (Phase 0, 7 Dec 2026)

- **Existing site**: one static `index.html` (about 1.7 MB, images inline), hosted on Cloudflare Pages from `main` of `daveng92/davengproperty.com`. A bot (`update-site.py` via GitHub Actions) rewrites the news and listings blocks inside `index.html` several times a week. Enquiry forms post to formsubmit.co (email to davengproperty@hotmail.com) with WhatsApp fallback. No analytics script, no sitemap, no tests, no build step. Brand: navy #0a101b + gold #d4a437, Playfair Display + Inter.
- **Decision**: build Wynwood Grand as a separate page at `/wynwood-grand/`, so the bot and the existing page are never touched. Same email form service, no new accounts or databases.
- **Reference artifact**: not reusable (see ARTIFACT_ASSESSMENT.md). Built our own viewer (option C).
- **3D feasibility**: engine proven on a fictional test layout (walls, doors, windows, balcony parapets, furniture, room labels, dollhouse/top-down/room views, cut-away and full-height walls, touch controls, WebGL fallback). The real risk is not the code but **getting official plans and tracing them accurately**: about 45–75 minutes per layout including the checklist.

## Architecture

```
wynwood-grand/index.html            built page (static HTML, SEO-friendly)
projects/wynwood-grand/             all development data
  project.json                      facts, each tagged developer-confirmed / third-party / pending
  unit-types.json                   official unit types (empty until plans arrive)
  floor-plans/ geometry/ validation/ marketing/
shared/agent.json                   agent + agency details (one place)
shared/new-launch/                  page template, styles, page script
shared/floor-plan-viewer/           3D engine (Three.js vendored, loads only when a buyer opens 3D)
tools/build_project_page.py         builds a page; --release refuses unverified content
tools/validate_geometry.py          checks traced models; only validated ones can be published
tests/e2e/run.mjs                   browser tests (Playwright), incl. existing-site regression
```

## MVP (smallest commercially useful release)

The page as built now, with facts confirmed and the official 2D plans added: hero, overview, official plans by unit type, lead capture (WhatsApp with unit type, email form), agent profile, disclosures. 3D is added per unit type as each passes validation. This is worth releasing on 11 Dec even with zero 3D models.

## Sequence and effort

| Step | Effort | Needs |
|---|---|---|
| Discovery, engine, page, tests, docs | done (about 9 h) | – |
| Confirm facts, add official plans + unit types, rebuild | 1–2 h | developer kit from Dave |
| 3D: first 3-bed and 4-bed (show units) | 2–3 h | official plans |
| Release build, merge, live check | 1 h | Dave's approval |
| Main video (capture + FFmpeg + voiceover) | 2–3 h | a validated model; credit approval |
| Remaining layouts, comparison, extra videos | P2 | – |

Total to an 11 Dec release with two 3D layouts: about 15–18 h, inside the 12–18 h budget, **if the official plans arrive by 9 Dec**.

## Cost

Cash: **$0**. No new hosting, services or subscriptions. AIcutPro credits only with prior quote and approval.

## Scope change (8 Dec 2026)

At Dave's request: 3D models for all eight unit types (3D shown before the 2D plan), a 3D site model with a per-stack sun study, an intro flyover video and his photo on the page. These replace the earlier "sunlight simulation and stack selection out of scope" note. Details: SITE_MODEL_AND_SUN.md, FLOOR_PLAN_VALIDATION.md.
