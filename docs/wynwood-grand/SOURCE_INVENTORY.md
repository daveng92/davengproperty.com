# Wynwood Grand: source inventory

Updated 8 Dec 2026 (developer documents received). Rule: only **developer-confirmed** information goes on the released page.

## Developer documents received 8 Dec 2026

| Document | What it confirms |
|---|---|
| **Brochure Plans** (`2026_1127 - Brochure Plans- Final.pdf`, 8 pages, AutoCAD vector) | 8 unit types with sizes, every unit number per type → **430 homes**, **14 blocks** (21–47), **8 storeys**; mix 160 three-bed / 248 four-bed / 22 five-bed; room layouts, mirror-image (*) and glass railing (^) stacks; developer's area and SPA notes |
| **Site Plan** (Building Plan CX ES No. ES20260521-50017-CG01, 30 Oct 2026) | "Luxury Executive Condominium", Woodlands Drive 17, Woodlands South MRT station, Woodlands Healing Garden, park connector, SLE; 47 facilities in 5 zones; block positions |

Unit types: 3D1 829 sq ft (24 homes) · 3PS1 883 (120) · 3PS2 915 (16) · 4P1 1,066 (32) · 4P2 1,076 (104) · 4PS1 1,163 (32) · 4PS2 1,173 (80) · 5P1 1,313 (22).

Still not in any developer document: developer name, tenure, site area, district, preview/booking dates, expected TOP, showflat address, prices. These stay "to be confirmed" on review builds and are **hidden** on the release build.

## Earlier inventory (7 Dec)

| Item | Status | Source | Reliability | Usage rights |
|---|---|---|---|---|
| Agent details (name, CEA R069350A, Huttons Asia Pte Ltd, L3008899K, WhatsApp 8370 5070, email) | Have | Existing davengproperty.com + `shared/agent.json` | Own details | Own. **Confirm 8370 5070 is the CEA-registered number.** |
| Agent photo | Have | Extracted from the About page of the existing site → `images/agent-dave-ng.jpg` | Own | Own |
| Reference artifact (Thomson Reserve by Hugo, copy) | Inspected | Dave's copy in Claude | n/a | Belongs to its author; **not reused** (see ARTIFACT_ASSESSMENT.md) |
| Development facts (developer, location, tenure, ~430 homes, site area, nearest MRT, unit mix) | Third-party only | EdgeProp, PropertyInsider, agent microsites, URA tender as quoted by portals | Medium: consistent across sources but not from CDL | Facts, fine to state once confirmed |
| Preview / e-application 11–27 Dec 2026; price release 14–15 Jan 2027; booking 16 Jan 2027 | Third-party only | thelistingcolony.com, wynwood-grand.sg, propertyinsider.sg | Medium; some sites still say 1Q 2027 | Confirm with CDL/Huttons project briefing |
| Unit types (reported: 3D1 3-bed 829 sq ft, 3PS1 3-bed + study 883 sq ft show unit, 4PS2 show unit, up to 5-bed) | Third-party only (as of 8 Dec) | thelistingcolony.com | Medium | **Floor plan images are the developer's copyright. Use only official plans supplied to agents with permission to advertise.** |

## Missing (needed from Dave)

1. ~~Official floor plan book~~ received 8 Dec.
2. **Official e-brochure / fact sheet**: still needed for developer name, tenure, dates.
3. **Confirmation that agents may use the floor plans and artist's impressions in their own adverts** (Huttons project marketing briefing / CDL rules) and any required credit line.
4. **Approved hero image** (artist's impression) and its credit.
5. Site plan + facilities list (official).
6. Showflat address, opening hours, appointment process.
7. Unit distribution / balance chart (optional, P2).

## Conflicts found

- Blocks: **resolved** by the site plan: 14 blocks, 8 storeys.
- Preview: "11 Dec 2026" vs "1Q 2027" on older pages. Shown as *to be confirmed* on review builds only.
- Bedroom range: some sites say 2–5 bedrooms, others 3–5. Page says "3-, 4- and 5-bedroom" tagged *to be confirmed*.
- Distance to Woodlands South MRT: 290 m to 460 m quoted. No distance or walking time shown.
- Expected TOP: EdgeProp estimates Q1 2030. Hidden.

## Can / cannot be verified

- Can be verified from the developer kit: everything in the table above.
- URA land sale page can verify site area, tenure and EC type.
- Cannot verify here: views, stack orientation, availability, prices. **Never shown.**

## Check of 8 Dec 2026 (requested by Dave)

| Source | What it is | Used for |
|---|---|---|
| woodlandsdrive-ec.com | **Not the developer's site.** Footer: "All Rights Reserved by 99.co"; logo file named "Unofficial-Logo"; no CEA licence number; its own disclaimer says figures are illustrative | Nothing confirmed from it. Its dates (showflat opens 11 Dec 2026, e-applications 11–27 Dec 2026, booking 16 Jan 2027), District 25 and TOP 2030–2031 are recorded as third-party and stay "To be confirmed" |
| HDB, list of EC sites sold (hdb.gov.sg/-/media/doc/PLG/EC-Sites-Sold-26-Sep-2025.pdf) | Government record of the land sale | **Confirmed** (status `official-record`): successful tenderer CDL Divine Pte. Ltd.; lease 99 years; land area 25,207.2 sq m (≈ 271,328 sq ft); parcel Woodlands E8; awarded 26 Aug 2025 |

Still to confirm from CDL's own launch materials (e-brochure, registration or e-application page): district/postal code, expected TOP, showflat address and opening date, e-application and booking dates, prices.


## Developer briefing deck (received 8 Dec 2026)

"Wynwood Grand – Virtual Brief For JMA" (59 pages). **Every page is marked "Strictly private and confidential … Not for circulation and sales purposes."**

Used for facts (now `developer-confirmed`): developer CDL Divine Pte Ltd (wholly owned by City Developments Limited); District 25; Blk 21–47 (odd) Woodlands Drive 17 (the deck lists "42"; its own site plan shows Blk 43); 99-year lease from 24 Nov 2025; land 25,207.2 sq m / 271,330 sq ft; expected vacant possession 28 Feb 2032 (replaces the 2030–2031 TOP from a 99.co page); 352 car park lots (4 EV, 6 accessible, 2 ECDC); unit mix (matches); 84% north-south facing; Green Mark Platinum SLE; consultants; show units 3PS1 and 4PS2; interior provisions.

Images taken from it (`projects/wynwood-grand/images/developer/`, **not committed to git**): location map (p.11), artist's impressions (pp.23–28, 41–46), interior design (pp.49–52). They appear only in builds without `--no-developer-images`; a release build is blocked until `developerMaterials.clearedForPublicUse` is true. The public preview is built with `--no-developer-images`.

Not used anywhere: the payment account details (p.58).
