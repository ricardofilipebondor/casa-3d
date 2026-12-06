"""Export casa.blend to web/casa.glb + web/meta.json for the walkthrough app.

    blender --background casa.blend --python export_web.py

Every object gets:
  - extras "layer" = its top-level collection (Parter, Etaj, Acoperis, Teren,
    Instalatii/<sub>), used by the web layer toggles;
  - an entry in meta.json with id, category, type, room, size, dims, source and
    confidence. meta.json is the single source of truth for the dimension UI, so the
    viewer never has to guess a measurement from a mesh.
"""
import json
import os

import bpy
from mathutils import Vector

HERE = os.path.dirname(bpy.data.filepath)
OUT = os.path.join(HERE, "web", "casa.glb")
META = os.path.join(HERE, "web", "meta.json")
SKIP = {"Referinte_planuri"}

DG = bpy.context.evaluated_depsgraph_get()


def walk(coll, top):
    for ob in coll.objects:
        ob["layer"] = top
    for ch in coll.children:
        walk(ch, top if top != "Instalatii" else ch.name)


for c in bpy.context.scene.collection.children:
    walk(c, c.name)


def bbox(ob):
    ev = ob.evaluated_get(DG)
    pts = [ev.matrix_world @ Vector(p) for p in ev.bound_box]
    return ([min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)],
            [max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)])


def round3(v):
    return [round(v[0], 3), round(v[1], 3), round(v[2], 3)]


# ---------------------------------------------------------------- metadata
objects = {}
levels = {}
for ob in bpy.context.scene.objects:
    if ob.type not in {"MESH", "FONT"} or "oid" not in ob:
        continue
    lo, hi = bbox(ob)
    size = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]]
    extra = {}
    try:
        extra = json.loads(ob.get("extra", "{}"))
    except (TypeError, ValueError):
        pass
    level_z = float(ob.get("level_z", 0.0))
    level_h = float(ob.get("level_h", 0.0))
    floor = ob.get("floor", "")
    if floor and floor not in levels:
        levels[floor] = {"key": floor, "z": round(level_z, 3), "height": round(level_h, 3)}

    sx, sy, sz = size
    dims = {
        "x": round(sx, 3), "y": round(sy, 3), "z": round(sz, 3),
        "length": round(max(sx, sy), 3), "width": round(min(sx, sy), 3),
        "height": round(sz, 3), "thickness": round(min(sx, sy, sz), 3),
        "elevation": round(lo[2], 3),
        "floorOffset": round(lo[2] - level_z, 3),
        "ceilingOffset": round((level_z + level_h) - hi[2], 3) if level_h else None,
    }
    if "length" in extra:            # walls and openings carry plan-truth values
        for k in ("length", "thickness", "height"):
            if k in extra:
                dims[k] = extra[k]
        dims["width"] = extra.get("thickness", dims["width"])
    objects[ob.name] = {
        "id": ob.get("oid", ""),
        "name": ob.name,
        "category": ob.get("cat", ""),
        "type": ob.get("type", ""),
        "floor": floor,
        "room": ob.get("room", ""),
        "position": round3([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]),
        "size": round3(size),
        "rotation": [round(v, 4) for v in ob.rotation_euler],
        "dims": dims,
        "source": ob.get("src", ""),
        "confidence": ob.get("conf", ""),
        "props": extra,
    }

rooms = []
try:
    rooms = json.loads(bpy.context.scene.get("rooms_json", "[]"))
except (TypeError, ValueError):
    pass
for r in rooms:
    xs = [p[0] for p in r["polygon"]]
    ys = [p[1] for p in r["polygon"]]
    r["bbox"] = [round(max(xs) - min(xs), 3), round(max(ys) - min(ys), 3)]
    r["center"] = [round((max(xs) + min(xs)) / 2, 3), round((max(ys) + min(ys)) / 2, 3)]

meta = {
    "version": 1,
    "units": "m",
    "levels": sorted(levels.values(), key=lambda l: l["z"]),
    "rooms": rooms,
    "objects": objects,
}
with open(META, "w", encoding="utf-8") as fh:
    json.dump(meta, fh, ensure_ascii=False, indent=1)

# ---------------------------------------------------------------- glb
# labels (text curves) become meshes in the export; reference planes and cutters stay out
bpy.ops.object.select_all(action="DESELECT")
for ob in bpy.context.scene.objects:
    top = ob.get("layer", "")
    keep = top not in SKIP and ob.type in {"MESH", "FONT"} and not ob.name.startswith("Gol_")
    ob.hide_set(False)
    ob.select_set(keep)

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_apply=True,
                          export_extras=True, export_yup=True)
print(f"exported {OUT} ({os.path.getsize(OUT) // 1024} KB), meta.json: "
      f"{len(objects)} objects, {len(rooms)} rooms")
