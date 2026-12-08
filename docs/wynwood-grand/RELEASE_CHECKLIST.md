# Release checklist (Wynwood Grand page)

`python3 tools/build_project_page.py wynwood-grand --release` refuses to build until the data items below are done. Last run (8 Dec, after developer documents): **blocked** on 4 things only: (1) your approval of the eight unit models, (2) your approval of the site model and sun study (`siteModelApproved`), (3) `publish: true`, (4) the two items in `shared/agent.json` `_toConfirm`. Unconfirmed facts are now simply hidden on the release build.

## Data and accuracy
- [x] Facts from the developer documents marked `developer-confirmed`; the rest hidden on release
- [ ] Preview date confirmed from developer materials
- [x] Unit types, sizes and home counts copied from the official floor plan book (test checks them)
- [x] Official 2D plans added with the developer's notes
- [ ] Confirm agents may show the floor plans and site plan in their own adverts (Huttons/CDL project rules)
- [x] All 8 unit types: 12/12 checks passed, overlay evidence saved in `projects/wynwood-grand/validation/`
- [ ] Dave looks at each model next to its plan and sets `validation.approvedBy` (e.g. "Dave Ng, 9 Dec 2026")
- [ ] Dave looks at the site model and sun study and sets `"siteModelApproved": true` in project.json
- [ ] Written OK from CDL (or Huttons as appointed agency) to use the briefing-deck images publicly → set `developerMaterials.clearedForPublicUse: true` in project.json. Until then build with `--no-developer-images`.
- [ ] Apps Script web app deployed and its URL in `shared/agent.json` → `leadForm.sheetEndpoint` (see LEADS.md); send one test enquiry and check the sheet row and email alert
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
- [x] Automated tests pass (178/178 on 8 Dec)
- [x] Existing homepage and enquiry form untouched (test + git diff)
- [ ] `publish: true` in project.json, release build, re-run tests
- [ ] Merge to `main` (Dave's approval) → Cloudflare Pages deploys automatically
- [ ] Add a link to the new page from the homepage New Launches section (small change to index.html, after approval)
- [ ] Check the live URL on a phone; submit one test enquiry
