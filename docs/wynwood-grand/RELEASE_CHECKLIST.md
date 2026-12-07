# Release checklist (Wynwood Grand page)

`python3 tools/build_project_page.py wynwood-grand --release` refuses to build until the data items below are done. Last run (8 Dec): **blocked** (11 items: 8 unconfirmed facts, preview date, publish flag, agent items to confirm).

## Data and accuracy
- [ ] Every fact on the page marked `developer-confirmed` (or removed)
- [ ] Preview date confirmed from developer materials
- [ ] Unit types and sizes copied from the official floor plan book
- [ ] Official 2D plans added, with permission to use and credit line
- [ ] Any 3D model: all 12 checklist items passed, reviewer + date recorded
- [ ] Hero image is an approved artist's impression with credit (or no image)

## Compliance (CEA)
- [ ] Name, CEA registration number, agency name, agency licence number, contact number shown (done in footer and agent section)
- [ ] Contact number is the one registered with CEA
- [ ] Authorisation to market Wynwood Grand via Huttons confirmed
- [ ] Page states it is not the developer's website (done)
- [ ] No prices, availability, views or "best unit" claims (done)
- [ ] 3D disclaimer next to every model; furniture marked as not included (done)
- [ ] `_toConfirm` cleared in `shared/agent.json`

## Technical
- [x] Automated tests pass (68/68 on 7 Dec)
- [x] Existing homepage and enquiry form untouched (test + git diff)
- [ ] `publish: true` in project.json, release build, re-run tests
- [ ] Merge to `main` (Dave's approval) → Cloudflare Pages deploys automatically
- [ ] Add a link to the new page from the homepage New Launches section (small change to index.html, after approval)
- [ ] Check the live URL on a phone; submit one test enquiry
