# Model: geometry, identity and metadata

## Pipeline

```
referinte/plan_parter.png ─┐
referinte/plan_etaj.png  ──┼─► build_house.py ─► casa.blend ─► export_web.py ─► web/casa.glb + web/meta.json
referinte/concept_acoperis.webp ┘                                    │
                                                       verify_model.py (read-only QA)
```

- `build_house.py` is the geometry factory. Plan data (`GROUND_WALLS`, `UPPER_WALLS`,
  `GROUND_ROOMS`, `UPPER_ROOMS`, outlines) is still in pixels, converted with
  `S_G = 0.0274 m/px, O_G = (178, 216)` and `S_U = 0.0300, O_U = (218, 163)`.
- `export_web.py` writes two artefacts: `web/casa.glb` (rendering + collision) and
  `web/meta.json` (the single source of truth for every dimension in the viewer).
- `verify_model.py` is read-only and writes `randari/qa_report.json`.

Fast rebuild without preview renders:

```
$env:HOUSE_SKIP_RENDERS=1
blender --background --python build_house.py
blender --background casa.blend --python export_web.py
blender --background casa.blend --python verify_model.py
```

## Object identity

Every mesh and text object gets flat custom properties that survive `export_extras`:

| key | example | meaning |
|---|---|---|
| `oid` | `WALL_P03`, `WIN_P03_2`, `DOOR_E01_1`, `OBJ_SCARA` | stable, unique id |
| `cat` | `Arhitectura`, `Structura`, `Teren`, `Anotatie` | category |
| `type` | `Perete exterior`, `Fereastră`, `Planșeu` | human type |
| `floor` | `Parter`, `Etaj`, `Acoperiș`, `Teren` | level name |
| `src` | `plan` | measurement source |
| `conf` | `trasat` | confidence |
| `level_z`, `level_h` | `0`, `2.9` | level floor and clear height |
| `room` | `Dormitor 1` (filled later) | room association |
| `wall` | `WALL_P03` (openings only) | parent wall id |
| `extra` | JSON string | length, thickness, height, z0/z1, openings, plan pixels, p1/p2/normal |

Wall ids are `WALL_<P|E><nn>`, openings `WIN|FRM|DOOR_<P|E><wall><opening>`, rooms
`ROOM_<P|E><nn>`. Walls are one object each (41 total), so they can be selected and
dimensioned independently. Trade-off: more draw calls than one merged wall mesh, accepted
for inspection usability.

## Metadata schema (web/meta.json)

```jsonc
{
  "version": 1,
  "units": "m",
  "levels": [{ "key": "Parter", "z": 0, "height": 2.9 }, ...],
  "rooms": [{
    "id": "ROOM_P01", "name": "Living / Bucatarie / Dining / Intrare",
    "floor": "Parter", "z": 0, "height": 2.9,
    "polygon": [[x, y], ...],          // Blender plan coordinates, metres
    "area": 94.01, "perimeter": 48.39, "volume": 272.6,
    "bbox": [.., ..], "center": [.., ..],
    "walls": ["WALL_P01", ...],
    "label_area": null,                // area written on the plan label, when one exists
    "source": "geometry", "confidence": "derivat din axele pereților (±2 cm)"
  }],
  "objects": {
    "Perete_parter_01": {
      "id": "WALL_P01", "name": "Perete_parter_01",
      "category": "Arhitectura", "type": "Perete exterior",
      "floor": "Parter", "room": "Living / ...",
      "position": [x, y, z], "size": [sx, sy, sz], "rotation": [rx, ry, rz],
      "dims": { "x": .., "y": .., "z": .., "length": 12.001, "width": 0.3,
                "height": 2.9, "thickness": 0.3, "elevation": 0,
                "floorOffset": 0, "ceilingOffset": 0 },
      "source": "plan", "confidence": "trasat",
      "props": { "length": .., "z0": .., "z1": .., "openings": [...],
                 "p1": [x, y], "p2": [x, y], "normal": [nx, ny], "plan": [[px, py], ...] }
    }
  }
}
```

`position`, `size` and `props.p1/p2` are **Blender coordinates** (metres, Z up). The viewer
converts to three.js with `(x, y, z) → (x, z, -y)`.

`dims.length/width/height/thickness` use plan truth for walls and openings (defined in the
generator), otherwise the oriented bounding box. `elevation` is the bbox bottom,
`floorOffset` its distance from the level floor and `ceilingOffset` the distance to the
level ceiling.

## Rooms from geometry

`detect_rooms()` builds a planar graph of wall centrelines:

1. Wall endpoints and all pairwise intersections become graph nodes.
2. Each wall is split at nodes lying on it; the resulting edges carry half-thickness.
3. Faces are extracted by always taking the next clockwise edge at each node.
4. The face with negative signed area is the outside loop and is dropped.
5. Each face is inset per edge by its own half wall thickness (`_inset`), then area,
   perimeter and volume (`area × clear height`) come from the inset polygon.
6. The existing plan labels are assigned to whichever polygon contains them; repeated
   names on the same floor get a numeric suffix (`Camera 1`, `Camera 2`).

Results are in `rooms_report.md`. Open spaces without a closed loop (garage, open balcony)
are reported as unenclosed instead of being given an invented polygon.

## Units and QA

- Internal unit everywhere: **metre**. Blender scene unit scale 1.0, glTF metres, viewer metres.
- QA (`verify_model.py`): non-manifold edges, degenerate faces, inconsistent normals,
  empty meshes, missing metadata, floating objects, overall extents, wall-pair overlaps.
- Wall-pair bbox overlaps (54 pairs, max 0.261 m³) are the corner squares that close wall
  junctions; they are intentional, not modelling errors. Duplicate vertices come from
  assembling walls out of boxes without a CSG weld; they do not affect rendering.
