#!/usr/bin/env python3
"""
Builds a development page from its data files, using the shared template.

  python3 tools/build_project_page.py wynwood-grand                 # review build (noindex, red banner)
  python3 tools/build_project_page.py wynwood-grand --allow-draft-3d  # review build that also shows draft 3D models
  python3 tools/build_project_page.py wynwood-grand --release       # release build: refuses to build if anything is unverified

Reads shared/agent.json, projects/<slug>/project.json and unit-types.json.
Writes <slug>/index.html (served by Cloudflare Pages at /<slug>/).

Accuracy rules enforced here:
  * facts: 'developer-confirmed' and 'official-record' (a government record, e.g. HDB/URA land sale) always shown; 'third-party' shown only on review builds (with a
    "to be confirmed" tag) or if showThirdPartyFacts is true; 'pending' never shown.
  * 3D: a unit's model is only offered if tools/validate_geometry.py says it is publishable
    (status validated + every checklist item passed + no automatic errors).
  * --release refuses to build while anything shown is unverified.
All text is HTML-escaped; JSON embedded in the page is escaped against </script> injection.
"""
import json, os, sys, html, datetime, urllib.parse
sys.path.insert(0, os.path.dirname(__file__))
from validate_geometry import validate  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
E = lambda s: html.escape(str(s), quote=True)
WA_ICON = ('<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm5.8 14.13c-.24.68-1.42 1.3-1.95 1.34-.5.05-.97.24-3.28-.68-2.78-1.1-4.54-3.96-4.68-4.14-.13-.18-1.12-1.49-1.12-2.84 0-1.35.71-2.02.96-2.29.25-.27.55-.34.73-.34l.53.01c.17 0 .4-.06.62.48.24.56.8 1.94.87 2.08.07.14.11.3.02.48-.09.18-.14.3-.27.46-.14.16-.29.36-.41.48-.14.14-.28.28-.12.55.16.27.71 1.17 1.52 1.9 1.05.93 1.93 1.22 2.2 1.36.27.14.43.11.59-.07.16-.18.68-.79.86-1.06.18-.27.36-.23.61-.14.25.09 1.58.75 1.85.88.27.14.45.2.52.32.07.11.07.66-.17 1.34Z"/></svg>')


def load(p):
    with open(os.path.join(ROOT, p)) as f:
        return json.load(f)


def wa_link(agent, project_name, unit=None):
    msg = f"Hi, I am interested in {project_name}" + (f" (unit type {unit})" if unit else "") + " and would like to find out more."
    return f"https://wa.me/{agent['whatsapp']}?text={urllib.parse.quote(msg)}"


def build(slug, release=False, allow_draft_3d=False, projects_dir="projects", out_root=None, allow_fixture=False, no_developer_images=False):
    agent = load("shared/agent.json")
    proj = load(f"{projects_dir}/{slug}/project.json")
    if no_developer_images:   # leave out every image taken from the developer's confidential briefing deck
        if "/images/developer/" in str((proj.get("hero") or {}).get("image")):
            proj["hero"]["image"] = None
        if proj.get("facilities"):
            proj["facilities"].pop("images", None); proj["facilities"].pop("groupImages", None)
        if proj.get("location") and "location-map" not in ((proj.get("developerMaterials") or {}).get("publicUse") or []):
            proj["location"].pop("map", None)
        proj.pop("interiors", None)
    units = load(f"{projects_dir}/{slug}/unit-types.json").get("types", [])
    url_base = "/" + projects_dir.strip("/") + "/" + slug
    if release and (allow_fixture or projects_dir != "projects"):
        print("RELEASE BLOCKED: test fixtures cannot be released"); return 1
    problems = []
    show_tp = (not release) or proj.get("showThirdPartyFacts", False)
    if release and allow_draft_3d:
        problems.append("--allow-draft-3d cannot be used for a release build")

    # ---- facts ----
    facts_html, any_tp = [], False
    for f in proj.get("facts", []):
        if not f.get("value") or f["status"] == "pending":
            continue
        if f["status"] not in ("developer-confirmed", "official-record", "third-party"):
            problems.append(f"fact '{f['label']}' has an unknown status '{f['status']}'"); continue
        if f["status"] == "third-party":
            if not show_tp:
                continue
            any_tp = True
            if release:
                problems.append(f"fact '{f['label']}' is third-party, not developer-confirmed")
        tag = ' <span class="tag-tbc" title="Reported by third parties; to be confirmed against developer materials">To be confirmed</span>' if f["status"] == "third-party" else ""
        facts_html.append(f'<div class="nl-fact"><dt>{E(f["label"])}</dt><dd>{E(f["value"])}{tag}</dd></div>')
    legend = ('<p class="nl-legend"><span class="tag-tbc">To be confirmed</span> Reported by property portals and news; '
              'We are checking these against the developer\'s official materials and government records.</p>') if any_tp else ""

    # ---- preview ----
    pv = proj.get("preview") or {}
    ok_pv = ("developer-confirmed", "agent-confirmed")   # agent-confirmed: the marketing agent has confirmed it (recorded with name and date)
    if pv.get("text") and (pv.get("status") in ok_pv or (pv.get("status") == "third-party" and show_tp)):
        if pv["status"] not in ok_pv and release:
            problems.append("preview date is not confirmed")
        if pv["status"] == "agent-confirmed" and not pv.get("confirmedBy"):
            problems.append("preview date marked agent-confirmed without confirmedBy")
        tbc = ' <span class="tag-tbc">To be confirmed</span>' if pv["status"] not in ok_pv else ""
        preview = f'<p class="nl-preview"><b>{E(pv["text"])}</b>{tbc}</p>'
    else:
        preview = '<p class="nl-preview"><b>Preview dates to be announced.</b> Register to be told first.</p>'

    # ---- guide prices (only when the agent has supplied them, with a date) ----
    pr = proj.get("prices") or {}
    prices_html = ""
    if pr.get("items") and pr.get("asOf") and pr.get("source"):
        def money(v):
            return f"S${v/1e6:.3f}m".replace(".000m", "m")
        rows = "".join(
            f'<tr><th scope="row">{E(i["type"])}<span class="nl-pr-code">{E(i["code"])}</span></th><td class="nl-pr-size">{i["sqft"]:,} sq ft</td>'
            f'<td class="nl-pr-from">from <b>{money(i["from"])}</b></td><td class="nl-pr-psf">S${i["psf"]:,} psf</td></tr>' for i in pr["items"])
        prices_html = (f'<section class="nl-sec" id="prices" aria-labelledby="pr-h"><div class="wrap nl-reveal">'
                       f'<p class="nl-kicker">Guide prices</p><h2 class="nl-h2" id="pr-h">Prices from</h2>'
                       f'<div class="nl-pr-wrap"><table class="nl-pr"><thead><tr><th scope="col">Unit type</th><th scope="col">Size</th>'
                       f'<th scope="col">Guide price</th><th scope="col">Price psf</th></tr></thead><tbody>{rows}</tbody></table></div>'
                       f'<p class="nl-pr-note">{E(proj["disclosures"]["prices"])}</p>'
                       f'<p class="nl-pr-cta"><a class="btn btn-gold" href="#enquire" data-track="prices_ask_click">Ask for the latest price list</a></p>'
                       f'</div></section>')

    # ---- unit types + 3D gate ----
    types_out, chips_by_bed = [], {}
    for u in units:
        if u.get("status") != "developer-confirmed":
            problems.append(f"unit type {u.get('code')} is not developer-confirmed") if release else None
        t = {k: u.get(k) for k in ("code", "bedrooms", "bathrooms", "study", "balcony", "areaSqft", "areaSqm", "features", "source")}
        t["plan"] = f"{url_base}/{u['plan']}" if u.get("plan") else None
        t["planCredit"] = u.get("planCredit") or "Developer's floor plan. Not to scale."
        t["name"], t["homes"] = u.get("name"), u.get("homes")
        t["model"], t["modelStatus"] = None, None
        if u.get("geometry"):
            gpath = os.path.join(ROOT, projects_dir, slug, u["geometry"])
            geo = json.load(open(gpath))
            res = validate(geo)
            if res["publishable"]:
                t["model"], t["modelStatus"] = f"{url_base}/{u['geometry']}", "validated"
                if release and not geo.get("validation", {}).get("approvedBy"):
                    problems.append(f"3D model {u['code']} has passed checks but is not yet approved by the agent (validation.approvedBy)")
            elif (allow_draft_3d and not geo.get("fictional")) or (allow_fixture and geo.get("fictional")):
                t["model"], t["modelStatus"] = f"{url_base}/{u['geometry']}", "draft"
            print(f"  3D {u['code']}: status={res['status']} publishable={res['publishable']} errors={len(res['errors'])}")
        types_out.append(t)
        chips_by_bed.setdefault(u.get("bedrooms"), []).append(t)

    if types_out:
        groups = []
        for bed in sorted(chips_by_bed, key=lambda b: (b is None, b)):
            chips = "".join(
                f'<button class="fp-chip" type="button" data-unit="{E(t["code"])}" aria-pressed="false"><b>Type {E(t["code"])}'
                + ('<span class="fp-3d">3D</span>' if t["model"] else "") + '</b>'
                + f'<span>{(format(int(t["areaSqft"]), ",") + " sq ft") if t.get("areaSqft") else ""}</span></button>' for t in chips_by_bed[bed])
            groups.append(f'<div><p class="fp-gh">{E(bed)}-bedroom</p><div class="fp-chips">{chips}</div></div>')
        floor = (f'<div class="fp"><div class="fp-side"><div class="fp-groups" role="group" aria-label="Unit types">{"".join(groups)}</div></div>'
                 '<div class="fp-card" id="fp-card" aria-live="polite"></div></div>'
                 '<dialog class="fp-zoom" id="fp-zoom" aria-label="Floor plan, enlarged"><button type="button" data-close>Close</button><img alt=""></dialog>')
        if types_out and all(t["model"] for t in types_out):
            intro = ("Pick a unit type to walk around it in 3D, then switch to the developer's official plan. "
                     "Every model is checked room by room against that plan.")
        elif any(t["model"] for t in types_out):
            intro = ("Pick a unit type to see the developer's official plan. Types marked 3D can also be explored as an "
                     "interactive model, checked room by room against the official plan.")
        else:
            intro = "Pick a unit type to see the developer's official plan, its size and its rooms."
    else:
        floor = ('<div class="fp-empty nl-reveal"><div><h3>Official floor plans are released with the preview</h3>'
                 '<p>The developer publishes the unit types and floor plans at the preview. We will send them to you as soon as they are out.</p>'
                 '<ul><li>The full set of official floor plans</li><li>Sizes for each unit type</li><li>Notes on how each layout works for different households</li></ul>'
                 '<p style="font-size:13px">Selected layouts will also be added here as interactive 3D models, each one checked against the official plan before it goes up.</p></div>'
                 f'<div class="nl-cta"><a class="btn btn-wa" data-wa data-intent-wa="floorplans" data-track="floor_plan_enquiry_click" href="{E(wa_link(agent, proj["name"]))}" target="_blank" rel="noopener">{WA_ICON}<span>Send me the floor plans</span></a>'
                 '<a class="btn btn-ghost" href="#enquire" data-intent="floorplans" data-track="floor_plan_enquiry_click">Request by email</a></div></div>')
        intro = "Floor plans, sizes and unit types are published by the developer at the preview."

    unit_opts = "".join(f'<option value="{E(t["code"])}">Type {E(t["code"])} ({E(t["bedrooms"])}-bedroom)</option>' for t in types_out)

    # ---- site plan + facilities (only official, with credit) ----
    sp, fac = proj.get("sitePlan"), proj.get("facilities")
    site_plan = ""
    if sp and sp.get("image") and sp.get("status") == "developer-confirmed":
        groups = ""
        if fac and fac.get("status") == "developer-confirmed":
            imgs, gimgs = fac.get("images", {}), fac.get("groupImages", {})
            def fac_item(i):
                im = imgs.get(i)
                if not im:
                    return f"<li>{E(i)}</li>"
                return (f'<li><button class="nl-fac-btn" type="button" data-ai="{E(im["src"])}" data-thumb="{E(im["thumb"])}" data-cap="{E(i)}">'
                        f'{E(i)}<span class="nl-fac-cam" aria-hidden="true"></span><span class="sr-only"> (view artist\'s impression)</span></button></li>')
            def group_head(g):
                im = gimgs.get(g["name"])
                pic = (f'<button class="nl-fac-card" type="button" data-ai="{E(im["src"])}" data-thumb="{E(im["thumb"])}" data-cap="{E(g["name"])}">'
                       f'<img src="{E(im["thumb"])}" alt="Artist\'s impression: {E(g["name"])}" loading="lazy" width="480" height="260"></button>') if im else ""
                return f'{pic}<p class="fp-gh">{E(g["name"])}</p>'
            groups = ('<p class="nl-fac-tip">Facilities with a camera icon have an artist\'s impression: point at one for a preview, tap or click to open it.</p>'
                      '<div class="nl-fac">' + "".join(
                f'<div>{group_head(g)}<ul>' + "".join(fac_item(i) for i in g["items"]) + "</ul></div>"
                for g in fac["groups"]) + "</div>"
                      + (f'<p class="fp-credit">{E(fac["imageCredit"])}</p>' if fac.get("imageCredit") and imgs else ""))
            if imgs and release and not (proj.get("developerMaterials") or {}).get("clearedForPublicUse"):
                problems.append("artist's impressions from the developer's confidential briefing deck are not cleared for public use")
        site_plan = (f'<section class="nl-sec" id="site-plan" aria-labelledby="sp-h"><div class="wrap nl-reveal"><p class="nl-kicker">Site plan &amp; facilities</p>'
                     f'<h2 class="nl-h2" id="sp-h">{E(sum(len(g["items"]) for g in fac["groups"]) if fac else "")} facilities across five zones</h2>'
                     f'<p class="nl-intro">Fourteen low-rise blocks set around a 50 m lap pool and gardens, between Woodlands Drive 17 and the Woodlands park connector.</p>'
                     f'<figure class="nl-site"><img src="{E(sp["image"])}" alt="{E(proj["name"])} site plan showing the 14 blocks, pools and facilities" loading="lazy" width="{E(sp.get("width", 2382))}" height="{E(sp.get("height", 1684))}" data-zoom>'
                     f'<figcaption class="fp-credit">{E(sp.get("credit", "Developer site plan."))}</figcaption></figure>{groups}</div></section>')
        if not fac:
            site_plan = site_plan.replace("None facilities across five zones", "Site plan")

    # ---- location map from the developer (pan, zoom, rotate) ----
    lm = (proj.get("location") or {}).get("map")
    loc_map = ""
    emb = (proj.get("location") or {}).get("mapEmbed")
    if emb:   # live Google map (satellite) of the site: zoom and drag
        loc_map += (f'<div class="nl-gmap"><iframe src="{E(emb)}" title="Satellite map of {E(proj["location"].get("mapQuery", proj["name"]))}" '
                    'loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div>')
    if lm:
        legend_html = "".join(f'<div><p class="fp-gh">{E(g)}</p><ul>' + "".join(f"<li>{E(i)}</li>" for i in items) + "</ul></div>" for g, items in lm.get("legend", []))
        loc_map += (f'<div class="nl-lmap-wrap"><div class="nl-lmap" id="nl-lmap" tabindex="0" aria-label="Location map. Drag to move, scroll or pinch to zoom, use the buttons to rotate.">'
                   f'<img src="{E(lm["image"])}" alt="Map of Woodlands showing {E(proj["name"])}, MRT stations, schools, parks and shopping nearby" width="{E(lm["width"])}" height="{E(lm["height"])}" draggable="false" loading="lazy"></div>'
                   '<div class="nl-lmap-tools" role="toolbar" aria-label="Map controls">'
                   '<button class="fp-tool" type="button" data-lm="in" aria-label="Zoom in">＋</button><button class="fp-tool" type="button" data-lm="out" aria-label="Zoom out">－</button>'
                   '<button class="fp-tool" type="button" data-lm="left" aria-label="Rotate left">⟲ Rotate</button><button class="fp-tool" type="button" data-lm="right" aria-label="Rotate right">Rotate ⟳</button>'
                   '<button class="fp-tool" type="button" data-lm="reset">Reset</button><button class="fp-tool" type="button" data-lm="full">Full screen</button>'
                   '<span class="st-hint">Drag to move · scroll or pinch to zoom · two-finger twist to rotate</span></div>'
                   f'<p class="fp-credit">{E(lm.get("note", ""))}</p></div>'
                   + (f'<p class="nl-mrtline"><b>By train:</b> {E(lm["mrtLine"])}</p>' if lm.get("mrtLine") else "")
                   + f'<div class="nl-fac nl-lmap-legend">{legend_html}</div>')
        if release and not (proj.get("developerMaterials") or {}).get("clearedForPublicUse") and "location-map" not in ((proj.get("developerMaterials") or {}).get("publicUse") or []):
            problems.append("location map from the developer's confidential briefing deck is not cleared for public use")
    interiors = ""
    it = proj.get("interiors")
    if it and it.get("items"):
        cards = "".join(f'<button class="nl-int-card" type="button" data-ai="{E(x["src"])}" data-cap="{E(x["caption"])}"><img src="{E(x["thumb"])}" alt="{E(x["caption"])} (artist\'s impression)" loading="lazy" width="480" height="220"><span>{E(x["caption"])}</span></button>' for x in it["items"])
        prov = "".join(f"<li>{E(x)}</li>" for x in it.get("provisions", []))
        interiors = (f'<div class="nl-int nl-reveal"><p class="fp-gh" style="margin-top:34px">{E(it["title"])}</p>'
                     '<p class="nl-intro" style="max-width:none">The finishes in the 3D models and walk-through follow the developer\'s interior design: warm grey wood-grain kitchen cabinets with quartz tops, grey marble-look bathrooms with wall-hung vanities, pale grey sliding wardrobes, stone-look tiles in the living areas and timber-look floors in the bedrooms.</p>'
                     f'<div class="nl-int-grid">{cards}</div>' + (f'<ul class="nl-int-prov">{prov}</ul>' if prov else "")
                     + f'<p class="fp-credit">{E(it.get("credit", ""))}</p></div>')
        if release and not (proj.get("developerMaterials") or {}).get("clearedForPublicUse"):
            problems.append("interior images from the developer's confidential briefing deck are not cleared for public use")

    # ---- hero image (only approved images, with credit) ----
    hero = proj.get("hero", {})
    hero_img = ""
    if hero.get("image"):
        credit = hero.get("imageCredit") or "Artist's impression"
        hero_img = f'<img class="nl-hero-img" src="{E(hero["image"])}" alt="" fetchpriority="high"><span class="nl-hero-credit">{E(credit)}</span>'
        if not hero.get("imageCredit"):
            problems.append("hero image has no credit/approval note") if release else None
        if release and "/images/developer/" in hero["image"] and not (proj.get("developerMaterials") or {}).get("clearedForPublicUse"):
            problems.append("hero image from the developer's confidential briefing deck is not cleared for public use")

    # ---- 3D site model + sun study (only if the site model exists) ----
    site_3d, site_data = "", None
    site_json = os.path.join(ROOT, projects_dir, slug, "site", "site.json")
    if os.path.exists(site_json):
        sj = json.load(open(site_json))
        site_data = {"base": f"{url_base}/site/", "storeys": sj["storeys"]}
        st_legend = ('<div class="st-legend" id="st-legend-type">' + "".join(f'<span><i style="background:{c}"></i>{E(n)}</span>' for n, c in (
            ("3-Bedroom Deluxe", "#eeb54f"), ("3-Bedroom Premium + Study", "#dc7552"), ("4-Bedroom Premium", "#3f9f9a"),
            ("4-Bedroom Premium + Study", "#4d74b3"), ("5-Bedroom Premium", "#8a64b4"))) + '</div>'
                  '<div class="st-legend st-legend-sun" id="st-legend-sun" hidden><span><i style="background:#ffc93c"></i>storey in direct sun now</span>'
                  '<span><i style="background:#aa9a5a"></i>partly in sun</span><span><i style="background:#5d6676"></i>in shade</span></div>')
        site_3d = (f'<section class="nl-sec" id="site-3d" aria-labelledby="st-h"><div class="wrap">'
                   f'<p class="nl-kicker">Blocks, stacks &amp; sun</p><h2 class="nl-h2" id="st-h">See every stack, and where the sun falls</h2>'
                   f'<p class="nl-intro">All {len(sj["blocks"])} blocks and {len(sj["stacks"])} stacks in 3D. Pick a month and time to see the sun and shadows, or tap a stack for its sun pattern through the year.</p>'
                   '<div class="st"><div class="st-stage-wrap"><div class="st-stage fpv-stage" id="st-stage"><div class="fp-loading">The 3D site model loads as you scroll here…</div></div>'
                   '<div class="st-nav" role="toolbar" aria-label="Site model controls">'
                   '<button class="fp-tool" type="button" data-st-nav="in" aria-label="Zoom in">＋</button>'
                   '<button class="fp-tool" type="button" data-st-nav="out" aria-label="Zoom out">－</button>'
                   '<button class="fp-tool" type="button" data-st-nav="left" aria-label="Turn left">⟲ Turn</button>'
                   '<button class="fp-tool" type="button" data-st-nav="right" aria-label="Turn right">Turn ⟳</button>'
                   '<button class="fp-tool" type="button" data-st-nav="top">Top view</button>'
                   '<button class="fp-tool" type="button" data-st-nav="home">Reset</button>'
                   '<span class="st-hint">Drag to turn · scroll or pinch to zoom · right-drag or two fingers to move</span></div>'
                   '<div class="st-mode" role="group" aria-label="Colour the blocks by"><span>Colour by</span>'
                   '<button class="fp-tool" type="button" data-st-colour="type" aria-pressed="true">Unit type</button>'
                   '<button class="fp-tool" type="button" data-st-colour="sun" aria-pressed="false">Sun on each floor now</button></div>'
                   '<div class="st-bar"><label class="sr-only" for="st-month">Month</label><select id="st-month"></select>'
                   '<button class="fp-tool" type="button" id="st-play" aria-pressed="false">Play the day</button>'
                   '<label class="sr-only" for="st-time">Time of day</label><input type="range" id="st-time" min="420" max="1140" step="15" value="900">'
                   '<span class="st-time" id="st-time-l">3:00 pm</span><span class="st-sunpos" id="st-sunpos"></span></div>'
                   f'<div class="st-legends">{st_legend}</div></div>'
                   '<div class="st-panel" id="st-panel" aria-live="polite"><h3>Tap a stack</h3><p class="st-sub">Or choose a block:</p><div class="st-blocks" id="st-blocks"></div>'
                   '<p class="st-sub" style="margin-top:14px">Tip: switch <b>Colour by</b> to <b>Sun on each floor now</b> and press <b>Play the day</b> to watch which floors catch the morning (east) and afternoon (west) sun.</p></div></div>'
                   f'<p class="fp-disc">Heights assume {sj["storeys"]} storeys of about {sj["storeyHeight"]} m. Sun positions are calculated for Woodlands Drive 17 on the 21st of each month; trees, balconies, ledges and buildings outside the site are not modelled. '
                   'Actual sunlight in each unit depends on its windows, balcony and surroundings. Refer to official developer documents.</p></div></section>')
        if release and not proj.get("siteModelApproved"):
            problems.append("site model and sun study not yet approved by the agent (project.json siteModelApproved)")

    # ---- intro flyover video ----
    intro_video = ""
    vid = os.path.join(ROOT, projects_dir, slug, "marketing", "flyover.mp4")
    if os.path.exists(vid):
        intro_video = (f'<section class="nl-intro-video" aria-label="Introduction video"><div class="wrap">'
                 f'<video id="nl-video" src="{url_base}/marketing/flyover.mp4" poster="{url_base}/marketing/flyover-poster.jpg" muted loop playsinline controls preload="none"></video>'
                 f'<p>Flyover of the indicative 3D site model, built from the developer\'s site plan. Not an artist\'s impression; blocks are shown as simple shapes.</p></div></section>')

    if release:
        if not proj.get("publish"):
            problems.append("project.json publish is false")
        if agent.get("_toConfirm"):
            problems.append("shared/agent.json still has items in _toConfirm")
    if problems and release:
        print("RELEASE BLOCKED:\n  - " + "\n  - ".join(problems))
        return 1

    # ---- data for page.js ----
    data = {
        "slug": slug, "name": proj["name"], "build": datetime.datetime.now().strftime("%Y%m%d%H%M"),
        "agent": {k: agent[k] for k in ("name", "whatsapp", "phoneDisplay", "email")},
        "lead": {k: v for k, v in agent.get("leadForm", {}).items() if k in ("sheetEndpoint", "fallback")}, "types": types_out, "site": site_data,
        "disclosures": proj.get("disclosures", {}), "review": not release,
    }
    data_json = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    loc = next((f for f in proj.get("facts", []) if f["key"] == "location" and f.get("value") and (f["status"] == "developer-confirmed" or show_tp)), None)
    jsonld = {"@context": "https://schema.org", "@type": "WebPage", "name": proj["seo"]["title"], "url": proj["canonical"],
              "description": proj["seo"]["description"],
              "about": {"@type": "ApartmentComplex", "name": proj["name"], **({"address": {"@type": "PostalAddress", "streetAddress": loc["value"].split(",")[0], "addressCountry": "SG"}} if loc else {})},
              "author": {"@type": "RealEstateAgent", "name": agent["name"], "telephone": agent["phoneE164"], "url": agent["website"],
                         "parentOrganization": {"@type": "Organization", "name": agent["agency"]}}}

    agency_short = agent["agency"].replace(" Pte Ltd", "")
    slots = {
        "TITLE": E(proj["seo"]["title"]), "DESCRIPTION": E(proj["seo"]["description"]), "CANONICAL": E(proj["canonical"]),
        "ROBOTS": "index,follow" if (release and proj.get("publish")) else "noindex,nofollow",
        "OG_IMAGE": f'<meta property="og:image" content="{E(proj["seo"]["ogImage"])}">' if proj["seo"].get("ogImage") else "",
        "BUILD": data["build"], "JSONLD": json.dumps(jsonld, ensure_ascii=False).replace("</", "<\\/"),
        "REVIEW_BANNER": "" if release else '<div class="nl-review">REVIEW BUILD: not published. Items tagged "To be confirmed" must be verified before release.</div>',
        "AGENT_NAME": E(agent["name"]), "AGENT_FIRST": E(agent["name"].split()[0]), "AGENCY": E(agent["agency"]), "AGENCY_SHORT": E(agency_short),
        "CEA": E(agent["ceaRegistration"]), "LICENCE": E(agent["agencyLicence"]), "PHONE": E(agent["phoneDisplay"]),
        "PHONE_E164": E(agent["phoneE164"]), "EMAIL": E(agent["email"]), "AGENT_PHOTO": E(agent["photo"]), "AGENT_AVATAR": E(agent.get("avatar", agent["photo"])),
        "SITE_3D": site_3d, "INTRO_VIDEO": intro_video,
        "WA_LINK": E(wa_link(agent, proj["name"])), "WA_ICON": WA_ICON,
        "HERO_IMAGE": hero_img, "EYEBROW": E(hero.get("eyebrow", proj["type"])), "NAME": E(proj["name"]),
        "HEADLINE": E(hero.get("headline", "")), "SUB": E(hero.get("sub", "")), "PREVIEW": preview,
        "PRICES_NOTE": E(proj["disclosures"]["prices"]), "PRICES": prices_html,
        "PRICES_NAV": '<a class="nl-link" href="#prices">Prices</a>' if prices_html else "",
        "VIS_NOTE": E(proj["disclosures"]["visualisation"]),
        "FACTS": "".join(facts_html), "FACTS_LEGEND": legend, "FP_INTRO": E(intro), "FLOOR_PLANS": floor,
        "UNIT_OPTIONS": unit_opts, "SITE_PLAN": site_plan, "LOCATION_MAP": loc_map, "INTERIORS": interiors,
        "LOCATION_TITLE": E(f"{proj['name']} on the map"),
        "LOCATION_INTRO": E("Woodlands Drive 17, near Woodlands South MRT station on the Thomson-East Coast Line. "
                            "Ask us for walking routes, schools and amenities nearby." if loc else "Ask us about transport, schools and amenities nearby."),
        "MAP_EMBED": E(proj["location"]["mapEmbed"]),
        "MAP_LINK": E("https://www.google.com/maps/search/?api=1&query=" + urllib.parse.quote(proj["location"]["mapQuery"])),
        "UPDATED": datetime.date.today().strftime("%-d %B %Y"), "DATA": data_json,
    }
    tpl = open(os.path.join(ROOT, "shared/new-launch/template.html")).read()
    for k, v in slots.items():
        tpl = tpl.replace("{{" + k + "}}", v)
    left = [p for p in tpl.split("{{")[1:] if "}}" in p]
    if left:
        print("unfilled slots:", [p.split("}}")[0] for p in left]); return 1
    out_dir = os.path.join(ROOT, out_root or "", slug)
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "index.html"), "w") as f:
        f.write(tpl)
    # the page a visitor lands on after sending the enquiry form (relative links, so it works under any path or domain)
    ty = (f'''<!doctype html>
<html lang="en-SG"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Thank you | {E(proj["name"])}</title><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#0a101b">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Playfair+Display:wght@600;700&display=swap">
<link rel="stylesheet" href="../../shared/new-launch/page.css?v={data["build"]}">
<style>.nl-ty{{min-height:100vh;display:flex;flex-direction:column}}.nl-ty main{{flex:1;display:flex;align-items:center}}.nl-ty h1{{font-size:clamp(40px,7vw,72px);margin:.1em 0 .25em}}.nl-ty p.lead{{font-size:20px;max-width:34em}}.nl-ty .nl-btns{{margin-top:28px;display:flex;gap:12px;flex-wrap:wrap}}</style>
</head><body class="nl-ty">
<main class="nl-hero"><div class="wrap"><p class="nl-eyebrow">{E(proj["name"])}</p><h1>Thank you</h1>
<p class="lead">We have received your enquiry and will contact you shortly.</p>
<p>If it is urgent, message us on WhatsApp at {E(agent["phoneDisplay"])}.</p>
<div class="nl-btns"><a class="btn btn-gold" href="../">Back to {E(proj["name"])}</a>
<a class="btn btn-wa" href="{E(wa_link(agent, proj["name"]))}" target="_blank" rel="noopener">{WA_ICON} WhatsApp us</a></div></div></main>
<footer class="nl-foot"><div class="wrap"><p class="nl-foot-who">Marketed by <strong>{E(agent["name"])}</strong> (CEA Registration No. {E(agent["ceaRegistration"])}) of <strong>{E(agent["agency"])}</strong> (Estate Agent Licence No. {E(agent["agencyLicence"])}).</p></div></footer>
</body></html>
''')
    os.makedirs(os.path.join(out_dir, "thank-you"), exist_ok=True)
    with open(os.path.join(out_dir, "thank-you", "index.html"), "w") as f:
        f.write(ty)
    print(f"built {slug}/index.html ({'RELEASE' if release else 'review'}; {len(types_out)} unit types; "
          f"{sum(1 for t in types_out if t['model'])} with 3D; third-party facts shown: {any_tp})")
    if problems and not release:
        print("  would block release:\n   - " + "\n   - ".join(problems))
    return 0


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a:
        print(__doc__); sys.exit(2)
    opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
    sys.exit(build(a[0], release="--release" in a, allow_draft_3d="--allow-draft-3d" in a,
                   projects_dir=opt("--projects-dir", "projects"), out_root=opt("--out"), allow_fixture="--test-fixture" in a,
                   no_developer_images="--no-developer-images" in a))
