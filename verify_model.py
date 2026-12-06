"""Read-only QA pass over casa.blend: topology, normals, overlaps, metadata, scale.

    blender --background casa.blend --python verify_model.py

Writes randari/qa_report.json and prints a short summary. Nothing is modified.
"""
import json
import os
from itertools import combinations

import bmesh
import bpy
from mathutils import Vector

HERE = os.path.dirname(bpy.data.filepath)
OUT = os.path.join(HERE, "randari", "qa_report.json")
DG = bpy.context.evaluated_depsgraph_get()

# single-sided glass panels are allowed to be open surfaces; text labels are open too
OPEN_OK = {"Balustrade_scara", "Balcon_parapet_sticla", "Teren", "Ref_parter", "Ref_etaj"}
WALL_PREFIX = "Perete_"


def world_bbox(ob):
    pts = [ob.matrix_world @ Vector(p) for p in ob.bound_box]
    return (Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))),
            Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts))))


report = {"objects": 0, "meshes": 0, "fonts": 0, "issues": {}, "details": []}


def add(issue, ob, **kw):
    report["issues"][issue] = report["issues"].get(issue, 0) + 1
    report["details"].append({"issue": issue, "object": ob.name, **kw})


walls = []
for ob in bpy.context.scene.objects:
    report["objects"] += 1
    if ob.type == "FONT":
        report["fonts"] += 1
        continue
    if ob.type != "MESH":
        continue
    report["meshes"] += 1
    if "oid" not in ob:
        add("missing_metadata", ob)
    if ob.name.startswith(WALL_PREFIX):
        walls.append(ob)

    me = ob.evaluated_get(DG).to_mesh()
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()

    dup = 0
    seen = {}
    for v in bm.verts:
        key = (round(v.co.x, 4), round(v.co.y, 4), round(v.co.z, 4))
        if key in seen:
            dup += 1
        seen[key] = True
    if dup:
        # expected: walls are assembled from overlapping boxes without a CSG weld
        report["duplicate_verts"] = report.get("duplicate_verts", 0) + dup

    nonman = 0
    for e in bm.edges:
        if len(e.link_faces) != 2:
            nonman += 1
    if nonman and ob.name not in OPEN_OK:
        add("non_manifold_edges", ob, count=nonman)

    degen = sum(1 for f in bm.faces if f.calc_area() < 1e-9)
    if degen:
        add("degenerate_faces", ob, count=degen)

    if ob.name not in OPEN_OK:
        flipped = 0
        for f in bm.faces:
            before = f.normal.copy()
            bmesh.ops.recalc_face_normals(bm, faces=[f])
            if before.dot(f.normal) < -0.5:
                flipped += 1
        if flipped > len(bm.faces) * 0.05:
            add("inconsistent_normals", ob, count=flipped)

    if not bm.faces:
        add("empty_mesh", ob)
    bm.free()
    ob.evaluated_get(DG).to_mesh_clear()

    lo, hi = world_bbox(ob)
    if ob.name not in {"Teren"} and lo.z > 3.15 + 2.9 + 0.5:
        add("floating_high", ob, z=round(lo.z, 2))
    if hi.z < -0.55:
        add("below_terrain", ob, z=round(hi.z, 2))

# wall pair overlaps (corner caps overlap by design; report the real total)
overlaps = 0
worst = []
for a, b in combinations(walls, 2):
    la, ha = world_bbox(a)
    lb, hb = world_bbox(b)
    dx = min(ha.x, hb.x) - max(la.x, lb.x)
    dy = min(ha.y, hb.y) - max(la.y, lb.y)
    dz = min(ha.z, hb.z) - max(la.z, lb.z)
    if dx > 0.005 and dy > 0.005 and dz > 0.005:
        overlaps += 1
        worst.append((round(dx * dy * dz, 4), a.name, b.name))
report["wall_overlaps"] = {"pairs": overlaps, "max_volume": sorted(worst, reverse=True)[:5]}

# overall extents, for the scale/unit check
xs, ys, zs = [], [], []
for ob in bpy.context.scene.objects:
    if ob.type != "MESH":
        continue
    lo, hi = world_bbox(ob)
    xs += [lo.x, hi.x]
    ys += [lo.y, hi.y]
    zs += [lo.z, hi.z]
report["extents"] = {"x": round(max(xs) - min(xs), 2), "y": round(max(ys) - min(ys), 2),
                     "z": round(max(zs) - min(zs), 2)}

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8") as fh:
    json.dump(report, fh, ensure_ascii=False, indent=1)

print(f"QA: {report['meshes']} meshes, {report['fonts']} labels, extents "
      f"{report['extents']['x']} x {report['extents']['y']} x {report['extents']['z']} m")
for k, v in sorted(report["issues"].items()):
    print(f"  {k}: {v}")
print(f"  wall overlaps: {overlaps} pairs, max {worst and max(worst)[0]} m3")
print(f"  report: {OUT}")
