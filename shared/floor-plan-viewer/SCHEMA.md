# Geometry file format (one file per unit type)

Units: metres. Coordinates are read off the official plan: x to the right, y downwards. Origin anywhere (usually the top-left corner of the unit).

```json
{
  "unitType": "3PS1", "bedrooms": 3, "units": "m", "wallHeight": 2.8,
  "officialAreaSqft": 883,
  "source": { "document": "Wynwood Grand floor plan book v1", "page": 12, "scaleBasis": "printed dimension 3.6 m on bedroom 2" },
  "camera": { "azimuthDeg": 35, "elevationDeg": 52, "distanceFactor": 1.0 },
  "rooms":    [{ "id": "living", "name": "Living / Dining", "kind": "living", "polygon": [[0,0],[5,0],[5,4],[0,4]], "statedAreaSqm": null, "approx": false, "labelAt": [2.5,2] }],
  "walls":    [{ "id": "ext-top", "a": [0,0], "b": [10,0], "kind": "external", "thickness": 0.2 }],
  "openings": [{ "wall": "ext-top", "kind": "door", "at": 0.3, "width": 1.0, "main": true, "swing": "left", "hinge": "end" }],
  "furniture":[{ "type": "sofa-3", "x": 2.2, "y": 6.0, "rot": 0, "room": "living" }],
  "validation": { "status": "draft", "reviewer": null, "date": null,
                  "checks": { "room_count": { "result": "pass", "note": "" } },
                  "assumptions": [], "missing": [] }
}
```

- `kind` (rooms): living, dining, kitchen, bedroom, master, bath, study, balcony, yard, utility, store, foyer, corridor, ledge, planter, other.
- `kind` (walls): external, internal, parapet (`height`, default 1.1 m).
- `kind` (openings): door, sliding, window (`sill`, default 0.9 m), opening (no leaf). `at` = distance along the wall from `a`; `head` default 2.1 m.
- Furniture types and sizes: `furniture.js` (`DEFAULT_SIZES`). `rot` is degrees clockwise on the plan; the front of each piece faces down the plan at 0°.
- `approx: true` on any room whose size was estimated rather than read from a printed dimension.
- `fictional: true` marks test layouts; they can never be published.
