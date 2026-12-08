#!/usr/bin/env python3
"""
Checks a traced floor plan (geometry JSON) before it can be published.

Two kinds of check:
  1. Automatic: shapes are well formed, rooms do not overlap, openings sit on their walls,
     furniture fits inside its room, traced area is close to the official area.
  2. Human sign-off: the checklist in "validation" (room count, wall/door/window positions,
     kitchen, bathrooms, balcony, entrance, proportions, dimensions, furniture) must be marked
     "pass" by a named reviewer against the named official source page.

Only geometry whose validation.status is "validated" AND which passes every automatic check
is allowed onto a public page (tools/build_project_page.py enforces this).

Usage:
  python3 tools/validate_geometry.py projects/wynwood-grand/geometry/A1.json [--report out.md]
  python3 tools/validate_geometry.py --all projects/wynwood-grand
Exit code 0 = no errors (warnings allowed), 1 = errors.
"""
import json, math, sys, glob, os, datetime

SQFT_PER_SQM = 10.7639
CHECKLIST = [
    "room_count", "room_arrangement", "wall_positions", "door_positions", "window_positions",
    "kitchen", "bathrooms", "balcony", "main_entrance", "relative_proportions", "dimensions", "furniture_fit",
]
FURN_SIZES = {  # keep in step with shared/floor-plan-viewer/furniture.js DEFAULT_SIZES
    'bed-single': (0.95, 2.0), 'bed-super-single': (1.1, 2.0), 'bed-queen': (1.6, 2.05), 'bed-king': (1.9, 2.05),
    'wardrobe': (1.8, 0.6), 'sofa-2': (1.6, 0.85), 'sofa-3': (2.1, 0.9), 'armchair': (0.8, 0.8),
    'coffee-table': (1.0, 0.55), 'tv-console': (1.8, 0.4), 'dining-4': (1.2, 0.8), 'dining-6': (1.6, 0.9),
    'desk': (1.2, 0.6), 'kitchen-run': (2.4, 0.6), 'fridge': (0.75, 0.72), 'washer': (0.6, 0.6),
    'wc': (0.4, 0.68), 'vanity': (0.8, 0.5), 'shower': (0.9, 0.9), 'bathtub': (1.6, 0.75),
    'balcony-set': (1.2, 0.7), 'plant': (0.4, 0.4), 'rug': (1.8, 1.3), 'bedside': (0.45, 0.4), 'shoe-cabinet': (1.0, 0.35),
}
FLOOR_KINDS = {"living", "dining", "kitchen", "bedroom", "master", "bath", "study", "balcony", "yard", "utility",
               "store", "foyer", "corridor", "ledge", "planter", "other"}


def area(p):
    a = 0.0
    for i in range(len(p)):
        x1, y1 = p[i - 1]; x2, y2 = p[i]
        a += (x1 + x2) * (y1 - y2)
    return abs(a) / 2


def seg_cross(a, b, c, d):
    def o(p, q, r):
        v = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
        return 0 if abs(v) < 1e-9 else (1 if v > 0 else -1)
    return o(a, b, c) * o(a, b, d) < 0 and o(c, d, a) * o(c, d, b) < 0


def self_intersects(p):
    n = len(p)
    for i in range(n):
        for j in range(i + 2, n):
            if i == 0 and j == n - 1:
                continue
            if seg_cross(p[i], p[(i + 1) % n], p[j], p[(j + 1) % n]):
                return True
    return False


def inside(pt, poly, eps=1e-6):
    x, y = pt
    # on an edge counts as inside
    for i in range(len(poly)):
        (x1, y1), (x2, y2) = poly[i - 1], poly[i]
        if abs((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)) < eps * max(1, math.hypot(x2 - x1, y2 - y1)) and \
           min(x1, x2) - eps <= x <= max(x1, x2) + eps and min(y1, y2) - eps <= y <= max(y1, y2) + eps:
            return True
    r = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]; xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            r = not r
        j = i
    return r


def grid_overlap(a, b, step=0.1):
    """Approximate overlap area of two polygons by sampling (good enough to catch tracing mistakes)."""
    xs = [p[0] for p in a + b]; ys = [p[1] for p in a + b]
    bx0, bx1 = max(min(p[0] for p in a), min(p[0] for p in b)), min(max(p[0] for p in a), max(p[0] for p in b))
    by0, by1 = max(min(p[1] for p in a), min(p[1] for p in b)), min(max(p[1] for p in a), max(p[1] for p in b))
    if bx1 <= bx0 or by1 <= by0:
        return 0.0
    n = 0
    x = bx0 + step / 2
    while x < bx1:
        y = by0 + step / 2
        while y < by1:
            if inside((x, y), a, 0) and inside((x, y), b, 0):
                n += 1
            y += step
        x += step
    return n * step * step


def footprint(item):
    w, d = FURN_SIZES.get(item["type"], (0.6, 0.6))
    w = item.get("w", w); d = item.get("d", d)
    r = math.radians(item.get("rot", 0))
    ux, uy = math.cos(r), math.sin(r)       # local x on plan
    vx, vy = -math.sin(r), math.cos(r)      # local z (front) on plan
    pts = []
    for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        pts.append((item["x"] + ux * w / 2 * sx + vx * d / 2 * sz, item["y"] + uy * w / 2 * sx + vy * d / 2 * sz))
    return pts


def validate(geo):
    errors, warnings, info = [], [], []
    rooms, walls, openings = geo.get("rooms", []), geo.get("walls", []), geo.get("openings", [])
    if geo.get("units") != "m":
        errors.append("units must be 'm' (metres)")
    if not rooms:
        errors.append("no rooms")
    ids = set()
    for r in rooms:
        rid = r.get("id")
        if rid in ids:
            errors.append(f"duplicate room id {rid}")
        ids.add(rid)
        if r.get("kind") not in FLOOR_KINDS:
            errors.append(f"room {rid}: unknown kind {r.get('kind')}")
        p = r.get("polygon", [])
        if len(p) < 3:
            errors.append(f"room {rid}: polygon needs 3+ points"); continue
        if self_intersects(p):
            errors.append(f"room {rid}: polygon crosses itself")
        a = area(p)
        r["_area"] = a
        if a < 0.3:
            warnings.append(f"room {rid}: very small ({a:.2f} m2)")
        if "statedAreaSqm" in r and r["statedAreaSqm"]:
            diff = abs(a - r["statedAreaSqm"]) / r["statedAreaSqm"]
            (errors if diff > 0.05 else info).append(f"room {rid}: traced {a:.2f} m2 vs stated {r['statedAreaSqm']} m2 ({diff:.1%})")
    for i, r1 in enumerate(rooms):
        for r2 in rooms[i + 1:]:
            ov = grid_overlap(r1["polygon"], r2["polygon"])
            if ov > 0.05:
                errors.append(f"rooms {r1['id']} and {r2['id']} overlap by about {ov:.2f} m2")
    wall_by = {}
    for i, w in enumerate(walls):
        L = math.dist(w["a"], w["b"])
        if L < 0.05:
            errors.append(f"wall {w.get('id', i)}: zero length")
        wall_by[i] = (w, L)
        if "id" in w:
            wall_by[w["id"]] = (w, L)
    spans = {}
    for o in openings:
        key = o.get("wall")
        if key not in wall_by:
            errors.append(f"opening on unknown wall {key}"); continue
        w, L = wall_by[key]
        if o["at"] < -1e-6 or o["at"] + o["width"] > L + 1e-6:
            errors.append(f"opening on wall {key} runs past the wall end ({o['at']}+{o['width']} > {L:.2f})")
        if o.get("kind") not in ("door", "sliding", "window", "opening"):
            errors.append(f"opening on wall {key}: unknown kind {o.get('kind')}")
        wid = w.get("id", key)
        for (s, e) in spans.get(wid, []):
            if o["at"] < e - 1e-6 and o["at"] + o["width"] > s + 1e-6:
                errors.append(f"openings overlap on wall {wid}")
        spans.setdefault(wid, []).append((o["at"], o["at"] + o["width"]))
    for i, gp in enumerate(geo.get("gaps", [])):
        if gp.get("kind") not in ("door", "sliding", "window", "opening", "parapet"):
            errors.append(f"gap {i}: unknown kind {gp.get('kind')}")
        if math.dist(gp["a"], gp["b"]) < 0.2:
            errors.append(f"gap {i}: shorter than 0.2 m")
    for i, sd in enumerate(geo.get("solids", [])):
        if len(sd.get("polygon", [])) < 3 or self_intersects(sd["polygon"]):
            errors.append(f"wall shape {i}: not a simple polygon")
    if not any(o.get("main") for o in openings + geo.get("gaps", [])):
        warnings.append("no opening marked as the main entrance (main: true)")
    room_by = {r["id"]: r for r in rooms}
    for f in geo.get("furniture", []):
        if f["type"] not in FURN_SIZES:
            errors.append(f"furniture type {f['type']} unknown"); continue
        r = room_by.get(f.get("room"))
        if not r:
            warnings.append(f"furniture {f['type']} at ({f['x']},{f['y']}) has no room"); continue
        bad = [p for p in footprint(f) if not inside(p, r["polygon"], 0.02)]
        if bad:
            errors.append(f"furniture {f['type']} in {r['id']} does not fit inside the room")
    # official strata area excludes A/C and RC ledges and voids, so leave those out of the comparison
    traced = sum(r["_area"] for r in rooms if r.get("kind") != "ledge" and r.get("strata", True))
    info.append(f"traced strata floor area (rooms only, excl. walls, ledges, voids): {traced:.1f} m2 = {traced * SQFT_PER_SQM:.0f} sqft")
    off = geo.get("officialAreaSqft")
    if off:
        # official strata area includes walls, so the traced internal area should be a little smaller
        ratio = traced * SQFT_PER_SQM / off
        msg = f"traced internal area is {ratio:.1%} of the official {off} sqft"
        (info if 0.82 <= ratio <= 1.0 else errors).append(msg + ("" if 0.82 <= ratio <= 1.0 else " (expected 82-100%; check scale)"))
    v = geo.get("validation", {})
    status = v.get("status", "draft")
    checks = v.get("checks", {})
    missing = [c for c in CHECKLIST if (checks.get(c) or {}).get("result") != "pass"]
    publishable = status == "validated" and not errors and not missing and v.get("reviewer") and v.get("date") and geo.get("source", {}).get("document")
    if status == "validated" and missing:
        errors.append("marked validated but these checks are not 'pass': " + ", ".join(missing))
    if geo.get("fictional"):
        publishable = False
    return {"errors": errors, "warnings": warnings, "info": info, "status": status,
            "missingChecks": missing, "publishable": bool(publishable)}


def report_md(path, geo, res):
    v = geo.get("validation", {})
    src = geo.get("source", {})
    lines = [f"# Floor plan validation: {geo.get('unitType', '?')} ({os.path.basename(path)})", "",
             f"- Generated: {datetime.date.today().isoformat()} by tools/validate_geometry.py",
             f"- Source: {src.get('document', 'MISSING')} page {src.get('page', '?')} (scale basis: {src.get('scaleBasis', '?')})",
             f"- Status: **{res['status']}** - publishable: **{'yes' if res['publishable'] else 'no'}**",
             f"- Reviewer: {v.get('reviewer', '-')} on {v.get('date', '-')}", "", "## Checklist (human sign-off)", "",
             "| Check | Result | Note |", "|---|---|---|"]
    for c in CHECKLIST:
        x = (v.get("checks") or {}).get(c) or {}
        lines.append(f"| {c.replace('_', ' ')} | {x.get('result', 'not done')} | {x.get('note', '')} |")
    lines += ["", "## Automatic checks", ""]
    lines += [f"- ERROR: {e}" for e in res["errors"]] or ["- No errors."]
    lines += [f"- Warning: {w}" for w in res["warnings"]]
    lines += [f"- {i}" for i in res["info"]]
    approx = [r["id"] for r in geo.get("rooms", []) if r.get("approx")]
    lines += ["", "## Approximate geometry", "", ("- " + ", ".join(approx)) if approx else "- None flagged."]
    lines += ["", "## Assumptions and missing information", ""] + [f"- {a}" for a in v.get("assumptions", [])] + \
             [f"- Missing: {m}" for m in v.get("missing", [])]
    return "\n".join(lines) + "\n"


def main(argv):
    if not argv:
        print(__doc__); return 2
    files, report = [], None
    if argv[0] == "--all":
        files = sorted(glob.glob(os.path.join(argv[1], "geometry", "*.json")))
    else:
        files = [argv[0]]
        if "--report" in argv:
            report = argv[argv.index("--report") + 1]
    bad = 0
    for f in files:
        geo = json.load(open(f))
        res = validate(geo)
        print(f"{f}: status={res['status']} publishable={res['publishable']} errors={len(res['errors'])} warnings={len(res['warnings'])}")
        for e in res["errors"]:
            print("  ERROR", e)
        for w in res["warnings"]:
            print("  warn ", w)
        for i in res["info"]:
            print("  info ", i)
        if res["errors"]:
            bad += 1
        out = report or (os.path.join(os.path.dirname(os.path.dirname(f)), "validation", os.path.basename(f).replace(".json", ".md")) if argv[0] == "--all" else None)
        if out:
            os.makedirs(os.path.dirname(out), exist_ok=True)
            open(out, "w").write(report_md(f, geo, res))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
