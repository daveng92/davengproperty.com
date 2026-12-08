# Adding a new development

Example slug: `river-park`. Everything below is copy-and-edit; no code changes.

1. `cp -r projects/wynwood-grand projects/river-park`, then empty `unit-types.json` → `"types": []` and delete files in `geometry/`, `floor-plans/`, `validation/`, `marketing/`.
2. Keep the official brochure and floor plan PDF on your computer (not in the repo: they are copyrighted and large). Note document names and page numbers.
3. Export each plan page you may use as an image (WebP or PNG, about 1600 px wide) into `floor-plans/`.
4. Add approved images (artist's impressions) to `projects/river-park/images/` with their credit lines.
5. Edit `project.json`: name, slug, path, canonical, SEO text, hero, facts. Mark each fact `developer-confirmed` only if it is in the developer's materials; otherwise `third-party` or `pending`.
6. Fill `unit-types.json` from the floor plan book (code, bedrooms, bathrooms, study, balcony, sq ft, sq m, plan file).
7. 3D (optional, per unit type): run `python3 tools/trace_plan.py <plans.pdf> <page> <scratch folder> --crop x0,y0,x1,y1` (crop in PDF points around the main plan) to get the structural walls in metres and a metre-grid image; then trace into `geometry/<TYPE>.json` (schema: `shared/floor-plan-viewer/SCHEMA.md`), add `"geometry": "geometry/<TYPE>.json"` to the unit type.
8. `python3 tools/validate_geometry.py --all projects/river-park`, draw the model over the plan with `python3 tools/trace_plan.py overlay <plans.pdf> <page> <walls.json> <geometry.json> <out.png>`, and complete the checklist (see FLOOR_PLAN_VALIDATION.md).
9. Review build: `python3 tools/build_project_page.py river-park --allow-draft-3d`, check every model against its plan.
9a. Site model (optional): trace the site plan into `projects/river-park/site/site.json` (format: see the Wynwood Grand file and SITE_MODEL_AND_SUN.md: scale, north angle, lat/lon, storeys, blocks, stacks with unit type), add `site/ground.webp`, then `python3 tools/sun_study.py projects/river-park/site/site.json`. The page adds the "Blocks, stacks & sun" section automatically; set `"siteModelApproved": true` after checking it.
9b. Intro flyover (optional, needs 9a): `node tools/capture_flyover.mjs river-park /tmp/flyover`, then the ffmpeg line at the top of that script → `projects/river-park/marketing/flyover.mp4` plus a `flyover-poster.jpg`. The page embeds it under the hero automatically.
10. Video scripts: copy `docs/wynwood-grand/MARKETING_VIDEO_PLAN.md`, change names and facts.
11. Tests: `node tests/e2e/run.mjs` (the Wynwood checks double as the pattern for the new page).
12. Release: set `publish: true`, `python3 tools/build_project_page.py river-park --release` (it refuses if anything is unverified), commit, open a pull request, merge to `main` after approval.

Agent details for every page live in `shared/agent.json`.
