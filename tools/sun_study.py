#!/usr/bin/env python3
"""
Pre-computes the sun study for a development's site model.

  python3 tools/sun_study.py projects/wynwood-grand/site/site.json

For every stack, finds its outer walls (edges not touching another unit or a lift core),
then for the 21st of each month, every 15 minutes from 7:00 to 19:00, checks for each wall
at low, middle and high storeys whether the sun is in front of it and not blocked by any block
of the development (blocks treated as plain prisms of their full height).

Writes <site folder>/sun.json:
  stacks[stack] = { faces: [[azimuth, length m], ...],
                    floors: { "1"|"mid"|"top": [12 strings of 49 digits] } }
  digit = share of the stack's outer wall length in direct sun at that moment (0-9 = 0-90%+).
Indicative only: trees, nearby buildings outside the site, balconies and ledges are ignored.
"""
import json, math, os, sys
from shapely.geometry import Polygon, LineString, Point
from shapely.geometry.polygon import orient
from shapely.strtree import STRtree


def sun_pos(lat, lon, tz, month, day, minutes):
    """NOAA solar position (accurate to well under a degree). Returns altitude, azimuth (deg, clockwise from north)."""
    doy = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334][month] + day
    g = 2 * math.pi / 365 * (doy - 1 + (minutes / 60 - 12) / 24)
    eqt = 229.18 * (0.000075 + 0.001868 * math.cos(g) - 0.032077 * math.sin(g) - 0.014615 * math.cos(2 * g) - 0.040849 * math.sin(2 * g))
    dec = (0.006918 - 0.399912 * math.cos(g) + 0.070257 * math.sin(g) - 0.006758 * math.cos(2 * g) + 0.000907 * math.sin(2 * g)
           - 0.002697 * math.cos(3 * g) + 0.00148 * math.sin(3 * g))
    tst = minutes + eqt + 4 * lon - 60 * tz
    ha = math.radians(tst / 4 - 180)
    la = math.radians(lat)
    cz = math.sin(la) * math.sin(dec) + math.cos(la) * math.cos(dec) * math.cos(ha)
    z = math.acos(max(-1, min(1, cz)))
    az = math.degrees(math.atan2(math.sin(ha), math.cos(ha) * math.sin(la) - math.tan(dec) * math.cos(la))) + 180
    return 90 - math.degrees(z), az % 360


def main(path):
    site = json.load(open(path))
    north = site["northDeg"]
    H = site["storeys"] * site["storeyHeight"] + site.get("roofExtra", 0)
    polys = {s["stack"]: orient(Polygon(s["polygon"]).buffer(0), 1.0) for s in site["stacks"]}
    cores = [Polygon(c["polygon"]).buffer(0) for c in site["cores"]]
    obstacles = list(polys.values()) + cores
    tree = STRtree(obstacles)
    occupied = [p.buffer(0.15) for p in obstacles]
    occ_tree = STRtree(occupied)
    floors = {"1": 1, "mid": math.ceil(site["storeys"] / 2), "top": site["storeys"]}
    slots = [7 * 60 + 15 * k for k in range(49)]  # 7:00 .. 19:00
    out = {"note": "Share of each stack's outer wall length in direct sun, 21st of each month, every 15 min from 7:00 to 19:00, at storey 1, middle and top. Digits 0-9.",
           "slots": [f"{m // 60}:{m % 60:02d}" for m in slots], "floors": list(floors), "stacks": {}}
    for sid, P in polys.items():
        cs = list(P.exterior.coords)[:-1]
        faces = []
        for i in range(len(cs)):
            a, b = cs[i], cs[(i + 1) % len(cs)]
            L = math.dist(a, b)
            if L < 0.8:
                continue
            # polygon is counter-clockwise in maths axes, but the page y axis points down,
            # so the outward normal is to the left of a->b in page coordinates
            dx, dy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
            nx, ny = dy, -dx
            mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            probe = Point(mid[0] + nx * 0.6, mid[1] + ny * 0.6)
            if P.contains(probe):
                nx, ny = -nx, -ny
                probe = Point(mid[0] + nx * 0.6, mid[1] + ny * 0.6)
            if any(occupied[j].contains(probe) for j in occ_tree.query(probe)):
                continue  # touches another unit or a core: not an outside wall
            theta = math.degrees(math.atan2(nx, -ny))      # clockwise from page-up
            az = (theta - north) % 360                     # page-up is north rotated by -northDeg
            faces.append({"mid": (mid[0] + nx * 0.3, mid[1] + ny * 0.3), "n": (nx, ny), "len": L, "az": az})
        total = sum(f["len"] for f in faces) or 1
        res = {}
        for fname, fl in floors.items():
            h0 = (fl - 0.5) * site["storeyHeight"]
            months = []
            for m in range(12):
                row = ""
                for t in slots:
                    alt, az = sun_pos(site["lat"], site["lon"], site["tz"], m, 21, t)
                    lit = 0.0
                    if alt > 2:
                        th = math.radians(az + north)
                        sx, sy = math.sin(th), -math.cos(th)    # horizontal direction to the sun, page coords
                        reach = min(400.0, (H - h0) / math.tan(math.radians(alt))) if H > h0 else 0
                        for f in faces:
                            cosi = f["n"][0] * sx + f["n"][1] * sy
                            if cosi <= 0.05:
                                continue
                            if reach > 0:
                                ray = LineString([f["mid"], (f["mid"][0] + sx * reach, f["mid"][1] + sy * reach)])
                                blocked = False
                                for j in tree.query(ray):
                                    if obstacles[j].intersects(ray):
                                        d = obstacles[j].exterior.distance(Point(f["mid"])) if not obstacles[j].contains(Point(f["mid"])) else 0
                                        hit = ray.intersection(obstacles[j])
                                        d = Point(f["mid"]).distance(hit)
                                        if h0 + d * math.tan(math.radians(alt)) < H:
                                            blocked = True
                                            break
                                if blocked:
                                    continue
                            lit += f["len"]
                    row += str(min(9, int(10 * lit / total)))
                months.append(row)
            res[fname] = months
        out["stacks"][sid] = {"faces": [[round(f["az"]), round(f["len"], 1)] for f in faces], "floors": res}
        print(sid, "faces", len(faces), "outer wall", round(total, 1), "m")
    json.dump(out, open(os.path.join(os.path.dirname(path), "sun.json"), "w"), separators=(",", ":"))


if __name__ == "__main__":
    main(sys.argv[1])
