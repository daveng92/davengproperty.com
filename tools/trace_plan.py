#!/usr/bin/env python3
"""
Helps trace one floor plan page of a developer's PDF (vector plans exported from CAD).

  python3 tools/trace_plan.py <plans.pdf> <page number> <out folder> [--crop x0,y0,x1,y1]

What it does:
  1. Finds the printed scale bar ticks (0 .. 5M) and works out metres per PDF point.
  2. Lifts the grey-hatched (structural) walls straight out of the drawing and merges them into
     clean outlines, in metres -> <out>/walls.json (ready for the geometry file's "solids").
  3. Renders the plan with a 0.25 m / 1 m grid in the same metre coordinates -> <out>/grid.png,
     so partitions, doors, windows and rooms can be read off precisely.
  4. overlay(): draws a finished geometry file back over the official plan -> evidence for validation.

Needs: pip install pymupdf shapely pillow. The PDF stays on your computer; only results go in the repo.
"""
import io, json, math, os, sys

GREY = 0.85  # hatch colour the developer uses for "wall not allowed to be hacked or altered"


def _pm():
    import pymupdf
    return pymupdf


def scale_bar(page):
    """Returns points per metre from the 0-5M scale bar ticks (vertical strokes on one horizontal bar)."""
    words = page.get_text("words")
    five = next((w for w in words if w[4] in ("5M", "5m")), None)
    if not five:
        raise SystemExit("no 5M scale bar label found")
    ticks = []
    for d in page.get_drawings():
        for it in d["items"]:
            if it[0] == "l" and abs(it[1].x - it[2].x) < 0.01 and five[3] < max(it[1].y, it[2].y) < five[3] + 15 and five[0] - 170 < it[1].x < five[2] + 2:
                ticks.append(it[1].x)
    ticks = sorted(set(round(t, 2) for t in ticks))
    if len(ticks) < 2:
        raise SystemExit("scale bar ticks not found")
    return (ticks[-1] - ticks[0]) / 5.0, ticks


def walls(page, crop=None):
    from shapely.geometry import Polygon, box
    from shapely.ops import unary_union
    shapes = []
    for d in page.get_drawings():
        if not (d["type"] == "fs" and d["fill"] and abs(d["fill"][0] - GREY) < 0.02 and abs(d["fill"][1] - GREY) < 0.02):
            continue
        cur = []
        for it in d["items"]:
            if it[0] == "l":
                a, b = (it[1].x, it[1].y), (it[2].x, it[2].y)
                if cur and math.dist(cur[-1], a) > 1e-3:
                    if len(cur) >= 3:
                        shapes.append(cur)
                    cur = []
                if not cur:
                    cur = [a]
                cur.append(b)
            elif it[0] == "re":
                R = it[1]
                shapes.append([(R.x0, R.y0), (R.x1, R.y0), (R.x1, R.y1), (R.x0, R.y1)])
        if len(cur) >= 3:
            shapes.append(cur)
    polys = [q for q in (Polygon(s).buffer(0) for s in shapes) if q.area > 1e-3]
    U = unary_union([q.buffer(0.1, join_style=2) for q in polys]).buffer(-0.1, join_style=2)
    if crop:
        U = U.intersection(box(*crop))
    return U


def main(pdf, page_no, out, crop=None):
    pm = _pm()
    from PIL import Image, ImageDraw
    from shapely.affinity import affine_transform
    os.makedirs(out, exist_ok=True)
    page = pm.open(pdf)[page_no - 1]
    S, ticks = scale_bar(page)
    U = walls(page, crop)
    x0, y0, x1, y1 = U.bounds
    to_m = lambda g: affine_transform(g, [1 / S, 0, 0, 1 / S, -x0 / S, -y0 / S])
    M = to_m(U)
    R = lambda cs: [[round(x, 3), round(y, 3)] for x, y in list(cs)[:-1]]
    solids = []
    for g in (M.geoms if hasattr(M, "geoms") else [M]):
        g = g.simplify(0.008)
        if g.area < 0.005:
            continue
        solids.append({"kind": "structural", "polygon": R(g.exterior.coords), **({"holes": [R(h.coords) for h in g.interiors]} if g.interiors else {})})
    json.dump({"pointsPerMetre": S, "originPt": [x0, y0], "solids": solids}, open(os.path.join(out, "walls.json"), "w"))
    Z = 12
    clip = pm.Rect(x0 - 20, y0 - 30, x1 + 20, y1 + 20)
    im = Image.open(io.BytesIO(page.get_pixmap(matrix=pm.Matrix(Z, Z), clip=clip, alpha=False).tobytes("png"))).convert("RGB")
    d = ImageDraw.Draw(im, "RGBA")
    px = lambda mx, my: ((x0 + mx * S - clip.x0) * Z, (y0 + my * S - clip.y0) * Z)
    W, H = (x1 - x0) / S, (y1 - y0) / S
    for k in range(-2, int(W * 4) + 4):
        m = k / 4; X, _ = px(m, 0); major = k % 4 == 0
        d.line([(X, 0), (X, im.height)], fill=(0, 120, 255, 140 if major else 60), width=3 if major else 1)
        if major: d.text((X + 4, 4), f"{m:g}", fill=(0, 80, 220))
    for k in range(-2, int(H * 4) + 4):
        m = k / 4; _, Y = px(0, m); major = k % 4 == 0
        d.line([(0, Y), (im.width, Y)], fill=(255, 0, 90, 140 if major else 60), width=3 if major else 1)
        if major: d.text((4, Y + 4), f"{m:g}", fill=(200, 0, 70))
    im.save(os.path.join(out, "grid.png"))
    print(f"scale: 1 m = {S:.3f} pt (ticks {ticks}); walls: {len(solids)} outlines, {M.area:.2f} sq m; size {W:.2f} x {H:.2f} m")


def overlay(pdf, page_no, walls_json, geometry_json, out_png):
    """Draws a geometry file over the official plan, in the same coordinates, for side-by-side checking."""
    pm = _pm()
    from PIL import Image, ImageDraw
    page = pm.open(pdf)[page_no - 1]
    w = json.load(open(walls_json)); S = w["pointsPerMetre"]; x0, y0 = w["originPt"]
    g = json.load(open(geometry_json)); Z = 6
    pts = [q for s_ in g.get("solids", []) for q in s_["polygon"]] + [q for r in g["rooms"] for q in r["polygon"]]
    xmax = max([12.8] + [q[0] + 0.3 for q in pts]); ymax = max([11.8] + [q[1] + 0.3 for q in pts])
    clip = pm.Rect(x0 - 25, y0 - 35, x0 + xmax * S, y0 + ymax * S)
    im = Image.open(io.BytesIO(page.get_pixmap(matrix=pm.Matrix(Z, Z), clip=clip, alpha=False).tobytes("png"))).convert("RGB")
    im = Image.blend(im, Image.new("RGB", im.size, "white"), 0.35)
    d = ImageDraw.Draw(im, "RGBA")
    P = lambda q: ((x0 + q[0] * S - clip.x0) * Z, (y0 + q[1] * S - clip.y0) * Z)
    for r in g["rooms"]:
        d.polygon([P(q) for q in r["polygon"]], fill=(70, 130, 255, 45), outline=(40, 90, 220, 255), width=3)
    for sd in g.get("solids", []):
        d.polygon([P(q) for q in sd["polygon"]], outline=(220, 0, 0, 255) if sd["kind"] == "structural" else (255, 0, 170, 255), width=2)
    for gp in g.get("gaps", []):
        c = {"door": (0, 90, 255), "window": (0, 200, 255), "sliding": (0, 200, 255), "opening": (120, 120, 120), "parapet": (60, 160, 60)}[gp["kind"]]
        d.line([P(gp["a"]), P(gp["b"])], fill=c + (255,), width=7)
    sys.path.insert(0, os.path.dirname(__file__))
    from validate_geometry import footprint
    for f in g.get("furniture", []):
        d.polygon([P(q) for q in footprint(f)], outline=(130, 60, 0, 255), width=3)
    im.save(out_png)
    print("overlay written:", out_png)


if __name__ == "__main__":
    a = sys.argv[1:]
    if len(a) < 3:
        print(__doc__); sys.exit(2)
    if a[0] == "overlay":
        overlay(a[1], int(a[2]), a[3], a[4], a[5]); sys.exit(0)
    crop = [float(v) for v in a[a.index("--crop") + 1].split(",")] if "--crop" in a else None
    main(a[0], int(a[1]), a[2], crop)
