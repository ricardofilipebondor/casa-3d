"""Build the house model in Blender from the traced floor plans.

Headless (renders + saves casa.blend):
  B:\\tools\\blender\\blender-5.2.4-windows-x64\\blender.exe --background --python build_house.py
Live (inside an open Blender, e.g. via MCP): exec this file; it rebuilds the scene and saves.

All plan coordinates are PIXELS traced from referinte/plan_parter.png and
referinte/plan_etaj.png, converted to metres with the scale measured from the
dimension labels. shortcut: traced from screenshots (~±10 cm); replace with real
CAD dimensions when the architect's DWG/PDF is available.
Level 0 = finished ground-floor level; terrain is PLINTH below it.
"""
import math
import os
import bmesh
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"B:\home-project"
REF = os.path.join(HERE, "referinte")
OUT = os.path.join(HERE, "randari")
os.makedirs(OUT, exist_ok=True)

# ---------------------------------------------------------------- parameters
S_G, O_G = 0.0274, (178, 216)   # ground plan: metres per pixel, origin pixel (main block top-left)
S_U, O_U = 0.0300, (218, 163)   # upper plan
WALL_H = 2.90                   # clear height ground floor (floor to slab underside)
SLAB = 0.25                     # slab thickness between floors
Z_UP = WALL_H + SLAB            # upper finished floor level (3.15 m)
WALL_H_UP = 2.90
PLINTH = 0.50                   # floor level above terrain (3 entrance steps)
FOUNDATION = 1.80               # total foundation height (part below terrain)
EXT, INT = 0.30, 0.12           # wall thicknesses
PITCH = 13.0                    # roof pitch (concept: 12-15 deg)
EAVE = 1.00                     # roof overhang
FRAME = 0.06                    # window frame width
# opening kinds: (sill, head) in metres above floor. W/G/B: user: all windows ~2.5 m tall.
KIND = {"D": (0.0, 2.10), "E": (0.0, 2.50), "S": (1.0, 2.5), "H": (1.5, 2.0), "W": (0.0, 2.50), "G": (0.0, 2.50), "B": (0.0, 2.50), "w": (1.40, 2.10)}


def G(x, y):
    return Vector(((x - O_G[0]) * S_G, -(y - O_G[1]) * S_G, 0))


def U(x, y):
    return Vector(((x - O_U[0]) * S_U, -(y - O_U[1]) * S_U, 0))


# ---------------------------------------------------------------- plan data
# wall: (p1_px, p2_px, thickness, [(a_px, b_px, kind), ...])
# a/b run along x for horizontal walls, along y for all others.
# An opening that reaches a wall end leaves that corner open (corner glazing).
GROUND_WALLS = [
    # exterior
    # living: corner window + window at the stair turn; small rooms: one 0.60 m window facing the door
    ((178, 219), (616, 219), EXT, [(191, 213, "W"), (339, 365, "W"), (428, 450, "S"), (548, 570, "S")]),
    ((616, 219), (616, 294), EXT, []),
    # garage: front and back fully open (no walls); only the east wall, with 2 high windows
    ((828, 294), (874, 577), EXT, [(361, 415, "H"), (456, 510, "H")]),
    ((616, 294), (616, 541), EXT, [(340, 394, "D")]),           # living <-> garage, stops at the entrance line
    # main entrance: ~1.1 m door with narrow sidelights, all 2.5 m tall
    ((616, 541), (397, 541), EXT, [(403, 418, "W"), (418, 458, "E"), (458, 472, "W"), (532, 560, "W")]),
    ((397, 541), (397, 580), EXT, []),
    ((397, 580), (178, 580), EXT, [(340, 376, "W"), (178, 244, "G")]),  # 1 m window + corner window (left)
    ((178, 580), (178, 541), EXT, [(547, 580, "G")]),           # corner window return (~1 m)
    ((178, 541), (72, 541), EXT, [(115, 140, "W")]),
    ((72, 541), (72, 255), EXT, [(315, 370, "W"), (425, 480, "W")]),
    ((72, 255), (178, 255), EXT, [(115, 140, "W")]),
    ((178, 255), (178, 219), EXT, []),
    # interior
    ((385, 219), (385, 327), INT, []),
    ((497, 219), (497, 327), INT, []),
    ((385, 327), (616, 327), INT, [(425, 454, "D"), (545, 574, "D")]),
    ((474, 386), (616, 386), INT, []),
    ((474, 386), (474, 541), INT, [(398, 425, "D")]),
    ((393, 438), (393, 541), INT, []),
]

UPPER_WALLS = [
    # exterior
    ((218, 164), (616, 164), EXT, [(265, 332, "W"), (432, 455, "w"), (535, 557, "W")]),
    ((218, 164), (218, 196), EXT, []),
    ((122, 196), (218, 196), EXT, []),
    ((122, 196), (122, 460), EXT, [(228, 250, "W"), (330, 352, "W"), (405, 427, "W")]),  # narrow windows
    ((122, 460), (220, 460), EXT, [(158, 185, "W")]),
    ((220, 460), (220, 490), EXT, [(466, 490, "G")]),           # corner window return (~1 m)
    ((220, 490), (417, 490), EXT, [(220, 280, "G"), (370, 403, "W")]),  # corner window (left) + 1 m window
    ((417, 458), (417, 490), EXT, []),
    # set back behind the 1 m balcony; glass balcony door (1 m) above the main entrance
    ((417, 458), (616, 458), EXT, [(440, 473, "B"), (540, 570, "W")]),
    ((616, 164), (616, 458), EXT, [(252, 280, "B"), (365, 400, "B")]),   # doors to balcony
    # interior
    ((218, 196), (218, 305), INT, []),
    ((122, 305), (218, 305), INT, [(148, 176, "D")]),
    ((218, 201), (357, 201), INT, []),
    ((357, 201), (357, 292), INT, []),   # north of y=201 is the stair void corridor
    ((218, 292), (357, 292), INT, [(325, 354, "D")]),
    ((408, 164), (408, 277), INT, []),
    ((476, 164), (476, 300), INT, [(252, 276, "D"), (279, 300, "D")]),
    ((408, 277), (476, 277), INT, [(422, 447, "D")]),
    ((476, 300), (616, 300), INT, []),
    ((476, 312), (616, 312), INT, []),
    ((476, 312), (476, 458), INT, [(322, 352, "D")]),
    ((292, 333), (476, 333), INT, [(442, 472, "D")]),
    ((292, 292), (292, 490), INT, [(300, 330, "D")]),
]

GROUND_OUTLINE = [(72, 255), (178, 255), (178, 219), (616, 219), (616, 294), (828, 294), (874, 577),
                  (616, 577), (616, 541), (397, 541), (397, 580), (178, 580), (178, 541), (72, 541)]
UPPER_OUTLINE = [(122, 196), (218, 196), (218, 164), (616, 164), (616, 226), (826, 226), (858, 497),
                 (220, 497), (220, 460), (122, 460)]
# heated upper volume only (balcony excluded): decides which wall faces get interior plaster
UPPER_ENCLOSED = [(122, 196), (218, 196), (218, 164), (616, 164), (616, 458), (417, 458), (417, 490),
                  (220, 490), (220, 460), (122, 460)]
BALCONY_RAIL = [(616, 226), (826, 226), (858, 497), (417, 497), (417, 490)]
# garage beams 0.30 wide x 0.40 deep under the slab, from the house wall (x=616) to the east wall
GARAGE_BEAMS = [533,   # ~1 m behind the balcony front edge (y=577), per Homestyler
                386]   # just north of the small door into the garage
BEAM_W, BEAM_H = 0.30, 0.40
# column between dining / living / kitchen and the two beams meeting it in a T
COLUMN_PX = (178, 438)
COLUMN_W = 0.30
T_BEAMS = [((178, 255), (178, 541)),   # dining <-> living/kitchen
           ((178, 438), (393, 438))]   # living <-> kitchen, to the kitchen wall
# L stair, metres from the main block's NW corner: straight flight east along the north wall,
# landing in the corner, short flight south. shortcut: user's description (~1.5 m, ~3 m, ~1.5 m).
STAIR_X0, STAIR_RUN1, STAIR_RUN2, STAIR_W = 1.5, 3.0, 1.5, 0.9
STAIR_STEPS1, STAIR_STEPS2 = 10, 6     # treads; + landing + final riser = 18 risers
# vertical wood slat panels on the facade: (floor, wall p1, wall p2, a, b) -- a/b as for openings.
# shortcut: positions guessed from the concept board; adjust once the front photo is in referinte/.
FACADE_WOOD = [("G", (397, 580), (178, 580), 252, 332),
               ("G", (616, 541), (397, 541), 480, 528),
               ("U", (220, 490), (417, 490), 288, 362),
               ("U", (417, 458), (616, 458), 480, 530)]
PORCH_PX = (397, 616, 541, 572)   # ground plan: entrance landing x0, x1, y0, y1
STEPS = 3                         # risers from terrain to level 0
STEP_RUN = 0.32

# room names from the Homestyler project (furniture shows the use)
GROUND_ROOMS = [((280, 360), "Living"), ((285, 495), "Bucatarie"), ((440, 272), "Camera\n7.55 m2"),
                ((555, 272), "Camera\n7.55 m2"), ((545, 465), "Camera\n13.70 m2"),
                ((727, 440), "Garaj\n46.12 m2"), ((125, 400), "Dining\n3.0 x 7.5 m"),
                ((435, 515), "Intrare")]
UPPER_ROOMS = [((170, 250), "Baie\n8.64 m2"), ((287, 247), "Dressing\n8.90 m2"), ((441, 222), "Baie\n5.67 m2"),
               ((545, 232), "Dormitor\n14.53 m2"), ((420, 314), "Hol + scara"),
               ((210, 390), "Dormitor matrimonial\n25.76 m2"), ((380, 410), "Dormitor copii\n21.47 m2"),
               ((545, 385), "Dormitor\n15.91 m2"), ((735, 365), "Balcon deschis\n54.58 m2")]


# ---------------------------------------------------------------- helpers
def reset_scene():
    """Remove all scene data without a factory reset (keeps add-ons/prefs in a live session)."""
    for coll in (bpy.data.objects, bpy.data.meshes, bpy.data.curves, bpy.data.lights, bpy.data.cameras,
                 bpy.data.materials, bpy.data.images, bpy.data.worlds, bpy.data.collections):
        if len(coll):
            bpy.data.batch_remove(list(coll))


def collection(name, parent=None):
    c = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(c)
    return c


def _new_mat(name):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except AttributeError:
        pass
    return m, next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def material(name, color, rough=0.6, alpha=1.0, metal=0.0):
    m, bsdf = _new_mat(name)
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if alpha < 1:
        bsdf.inputs["Alpha"].default_value = alpha
    m.diffuse_color = (*color, alpha)
    return m


def pattern_material(name, c1, c2, mortar, width, height, mortar_size, rough, bump=0.3, vertical_rows=True):
    """Procedural panel/tile pattern. Coordinates: (x+y, z) for walls, (x+y, z) also works on low roofs."""
    m, bsdf = _new_mat(name)
    nt = m.node_tree
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    add = nt.nodes.new("ShaderNodeMath")
    add.operation = "ADD"
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    brick = nt.nodes.new("ShaderNodeTexBrick")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    bmp = nt.nodes.new("ShaderNodeBump")
    nt.links.new(geo.outputs["Position"], sep.inputs[0])
    nt.links.new(sep.outputs["X"], add.inputs[0])
    nt.links.new(sep.outputs["Y"], add.inputs[1])
    nt.links.new(add.outputs[0], comb.inputs["X"])
    nt.links.new(sep.outputs["Z"], comb.inputs["Y"])
    nt.links.new(comb.outputs[0], brick.inputs["Vector"])
    nt.links.new(comb.outputs[0], noise.inputs["Vector"])
    brick.inputs["Scale"].default_value = 1.0
    brick.inputs["Brick Width"].default_value = width
    brick.inputs["Row Height"].default_value = height
    brick.inputs["Mortar Size"].default_value = mortar_size
    brick.inputs["Color1"].default_value = (*c1, 1)
    brick.inputs["Color2"].default_value = (*c2, 1)
    brick.inputs["Mortar"].default_value = (*mortar, 1)
    noise.inputs["Scale"].default_value = 6.0
    mix.inputs["Factor"].default_value = 0.12
    nt.links.new(brick.outputs["Color"], mix.inputs["A"])
    nt.links.new(noise.outputs["Color"], mix.inputs["B"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(brick.outputs["Fac"], bmp.inputs["Height"])
    bmp.inputs["Strength"].default_value = bump
    bmp.invert = True
    nt.links.new(bmp.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = rough
    m.diffuse_color = (*c1, 1)
    return m


def mesh_object(name, bm, coll, mat):
    # add_box winds faces inward; outward normals matter for culling and for web collision push-out
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(mat)
    coll.objects.link(ob)
    return ob


def add_box(bm, p1, p2, thick, z0, z1, extend=0.0):
    """Box along segment p1->p2 (XY), thickness across, from z0 to z1."""
    d = (p2 - p1)
    d.z = 0
    if d.length < 1e-6 or z1 - z0 < 1e-6:
        return
    d.normalize()
    n = Vector((-d.y, d.x, 0)) * (thick / 2)
    a, b = p1 - d * extend, p2 + d * extend
    corners = [a - n, b - n, b + n, a + n]
    vs = [bm.verts.new((c.x, c.y, z0)) for c in corners] + [bm.verts.new((c.x, c.y, z1)) for c in corners]
    for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
        bm.faces.new([vs[i] for i in f])


def point_on_wall(p1px, p2px, a, conv):
    if p1px[1] == p2px[1]:
        return conv(a, p1px[1])
    t = (a - p1px[1]) / (p2px[1] - p1px[1])
    return conv(p1px[0] + t * (p2px[0] - p1px[0]), a)


def build_walls(walls, conv, z_floor, height, coll, mats, tag):
    bms = {k: bmesh.new() for k in ("ext", "int", "glass", "frame", "door_ext", "door_int", "door_glass")}
    eps = 0.02
    for p1px, p2px, thick, openings in walls:
        p1, p2 = conv(*p1px), conv(*p2px)
        d = (p2 - p1).normalized()
        length = (p2 - p1).length
        half = thick / 2
        cuts = []
        for a, b, kind in openings:
            pa, pb = point_on_wall(p1px, p2px, a, conv), point_on_wall(p1px, p2px, b, conv)
            u0, u1 = sorted(((pa - p1).dot(d), (pb - p1).dot(d)))
            cuts.append((max(u0, 0.0), min(u1, length), kind))
        cuts.sort()
        open_start = bool(cuts) and cuts[0][0] <= eps
        open_end = bool(cuts) and cuts[-1][1] >= length - eps
        bm = bms["ext" if thick == EXT else "int"]
        top = z_floor + height
        at = lambda u: p1 + d * u  # noqa: E731
        # corner caps (closed ends get a full-height half-thickness extension)
        if not open_start:
            add_box(bm, at(-half), at(0), thick, z_floor, top)
        if not open_end:
            add_box(bm, at(length), at(length + half), thick, z_floor, top)
        u = 0.0
        for u0, u1, kind in cuts:
            sill, head = KIND[kind]
            # an opening reaching a wall end also spans the corner square
            c0 = -half if u0 <= eps else u0
            c1 = length + half if u1 >= length - eps else u1
            add_box(bm, at(u), at(u0), thick, z_floor, top)
            add_box(bm, at(c0), at(c1), thick, z_floor, z_floor + sill)
            add_box(bm, at(c0), at(c1), thick, z_floor + head, top)
            zs, zh = z_floor + sill, z_floor + head
            if kind in ("D", "E", "B"):
                add_box(bms["frame"], at(u0), at(u0 + FRAME), thick + 0.02, zs, zh)
                add_box(bms["frame"], at(u1 - FRAME), at(u1), thick + 0.02, zs, zh)
                add_box(bms["frame"], at(u0), at(u1), thick + 0.02, zh - FRAME, zh)
                leaf = "door_glass" if kind == "B" else ("door_ext" if thick == EXT else "door_int")
                add_box(bms[leaf], at(u0 + FRAME), at(u1 - FRAME), 0.04, zs, zh - FRAME)
            else:
                add_box(bms["glass"], at(c0), at(c1), 0.02, zs, zh)
                add_box(bms["frame"], at(c0), at(c1), 0.08, zs, zs + FRAME)
                add_box(bms["frame"], at(c0), at(c1), 0.08, zh - FRAME, zh)
                if u0 > eps:
                    add_box(bms["frame"], at(u0), at(u0 + FRAME), 0.08, zs, zh)
                if u1 < length - eps:
                    add_box(bms["frame"], at(u1 - FRAME), at(u1), 0.08, zs, zh)
                if u1 - u0 > 2.4:   # mullions on wide glazing
                    n = int((u1 - u0) // 1.6)
                    for i in range(1, n + 1):
                        um = u0 + i * (u1 - u0) / (n + 1)
                        add_box(bms["frame"], at(um - FRAME / 2), at(um + FRAME / 2), 0.08, zs, zh)
            u = u1
        add_box(bm, at(u), at(length), thick, z_floor, top)
    names = {"ext": "Pereti_exteriori", "int": "Pereti_interiori", "glass": "Geamuri", "frame": "Tamplarie",
             "door_ext": "Usi_exterioare", "door_int": "Usi_interioare", "door_glass": "Usi_sticla"}
    outline = [conv(*p) for p in (GROUND_OUTLINE if tag == "parter" else UPPER_ENCLOSED)]
    for k, bm in bms.items():
        if k == "ext":
            plaster_inside(bm, outline)
        ob = mesh_object(f"{names[k]}_{tag}", bm, coll, mats[k])
        if k == "ext":
            ob.data.materials.append(mats["int"])   # slot 1: interior plaster


def inside(p, poly):
    """Even-odd point-in-polygon test in XY."""
    res, j = False, len(poly) - 1
    for i in range(len(poly)):
        a, b = poly[i], poly[j]
        if (a.y > p.y) != (b.y > p.y) and p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x:
            res = not res
        j = i
    return res


def plaster_inside(bm, outline):
    """Faces of exterior walls that look into the house get material slot 1 (plaster)."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    for f in bm.faces:
        if abs(f.normal.z) < 0.5 and inside(f.calc_center_median() + f.normal * 0.05, outline):
            f.material_index = 1


def slab(name, outline_px, conv, z0, z1, coll, mat):
    bm = bmesh.new()
    vs = [bm.verts.new((p.x, p.y, z0)) for p in (conv(*q) for q in outline_px)]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, 0, z1 - z0), verts=[e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_object(name, bm, coll, mat)


def label(text, pos, z, coll, size=0.32):
    cu = bpy.data.curves.new("eticheta", "FONT")
    cu.body = text
    cu.size = size
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    ob = bpy.data.objects.new(f"Eticheta_{text.splitlines()[0]}", cu)
    ob.location = (pos.x, pos.y, z)
    coll.objects.link(ob)
    return ob


def hip_roof(name, x0, x1, y0, y1, z, pitch, coll, mat):
    """Hip roof over rectangle; ridge along the longer (X) side."""
    dpt = y1 - y0
    h = (dpt / 2) * math.tan(math.radians(pitch))
    cy = (y0 + y1) / 2
    inset = dpt / 2
    bm = bmesh.new()
    a, b, c, d = (bm.verts.new(v) for v in ((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)))
    r1, r2 = bm.verts.new((x0 + inset, cy, z + h)), bm.verts.new((x1 - inset, cy, z + h))
    for f in ((a, b, r2, r1), (b, c, r2), (c, d, r1, r2), (d, a, r1)):
        bm.faces.new(f)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_object(name, bm, coll, mat)
    sol = ob.modifiers.new("grosime", "SOLIDIFY")
    sol.thickness = 0.15
    return ob, h


def ref_plane(name, img_file, size_px, conv, scale, z, coll):
    img = bpy.data.images.load(os.path.join(REF, img_file))
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except AttributeError:
        pass
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    em = nt.nodes.new("ShaderNodeEmission")
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    nt.links.new(tex.outputs["Color"], em.inputs["Color"])
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    w, h = size_px[0] * scale, size_px[1] * scale
    tl = conv(0, 0)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    vs = [bm.verts.new((tl.x + dx, tl.y + dy, z)) for dx, dy in ((0, -h), (w, -h), (w, 0), (0, 0))]
    f = bm.faces.new(vs)
    for loop, co in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop[uv].uv = co
    return mesh_object(name, bm, coll, m)


# ---------------------------------------------------------------- build
def build():
    reset_scene()
    sc = bpy.context.scene
    sc.unit_settings.system = "METRIC"

    # exterior finishes after the concept board: large grey stone panels, dark tile roof, anthracite
    # stone cladding in staggered rectangles (concept board): 0.60 x 0.30 m, strong tone variation
    m_ext = pattern_material("Placaj_piatra", (0.20, 0.20, 0.19), (0.40, 0.40, 0.38), (0.10, 0.10, 0.10),
                             width=0.60, height=0.30, mortar_size=0.006, rough=0.9, bump=0.5)
    brick = next(n for n in m_ext.node_tree.nodes if n.type == "TEX_BRICK")
    brick.offset = 0.5
    next(n for n in m_ext.node_tree.nodes if n.type == "MIX").inputs["Factor"].default_value = 0.25
    m_roof = pattern_material("Tigla_antracit", (0.07, 0.07, 0.08), (0.10, 0.10, 0.11), (0.03, 0.03, 0.03),
                              width=0.30, height=0.08, mortar_size=0.004, rough=0.6, bump=0.5)
    m_fence = pattern_material("Lamele_antracit", (0.05, 0.05, 0.06), (0.06, 0.06, 0.07), (0.01, 0.01, 0.01),
                               width=0.12, height=50.0, mortar_size=0.01, rough=0.45, bump=0.6)
    m_wood = pattern_material("Lamele_lemn", (0.42, 0.25, 0.12), (0.36, 0.21, 0.10), (0.10, 0.06, 0.03),
                              width=0.07, height=50.0, mortar_size=0.012, rough=0.55, bump=0.8)
    m_int = material("Perete_interior", (0.92, 0.91, 0.88), 0.9)
    m_floor = material("Pardoseala", (0.55, 0.38, 0.22), 0.5)
    m_slab = material("Beton", (0.62, 0.62, 0.60), 0.9)
    m_plinth = material("Soclu", (0.20, 0.20, 0.21), 0.8)
    m_glass = material("Sticla", (0.30, 0.40, 0.48), 0.03, alpha=0.30)
    m_frame = material("Tamplarie_neagra", (0.02, 0.02, 0.02), 0.35, metal=0.6)
    m_door_ext = material("Usa_exterioara", (0.04, 0.04, 0.045), 0.4, metal=0.3)
    m_door_int = material("Usa_interioara", (0.85, 0.83, 0.79), 0.5)
    m_ground = material("Teren", (0.22, 0.30, 0.15), 1.0)
    m_text = material("Text", (0.05, 0.05, 0.4), 0.5)
    mats = {"ext": m_ext, "int": m_int, "glass": m_glass, "frame": m_frame,
            "door_ext": m_door_ext, "door_int": m_door_int, "door_glass": m_glass}

    c_teren = collection("Teren")
    c_parter = collection("Parter")
    c_etaj = collection("Etaj")
    c_acop = collection("Acoperis")
    c_ref = collection("Referinte_planuri")
    # empty collections ready for the installation layers
    c_inst = collection("Instalatii")
    for n in ("Electric_prize", "Electric_iluminat", "Electric_tablou", "Sanitare_apa", "Canalizare",
              "Incalzire", "Ventilatie"):
        collection(n, c_inst)

    # terrain + fence along the plot boundary (from the ground plan)
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=35)
    bmesh.ops.translate(bm, vec=(9, -5, -PLINTH), verts=bm.verts)
    mesh_object("Teren", bm, c_teren, m_ground)
    bm = bmesh.new()
    fence = [G(38, 48), G(814, 48), G(832, 292)]
    for a, b in zip(fence, fence[1:]):
        add_box(bm, a, b, 0.20, -PLINTH, -PLINTH + 1.80, extend=0.1)
    mesh_object("Gard", bm, c_teren, m_fence)

    # foundation (top 0.50 m visible as plinth) + ground floor finish
    slab("Fundatie_soclu", GROUND_OUTLINE, G, -FOUNDATION, -0.02, c_parter, m_plinth)
    slab("Pardoseala_parter", GROUND_OUTLINE, G, -0.02, 0.0, c_parter, m_floor)
    # entrance landing at level 0 and 3 risers down to terrain
    px0, px1, py0, py1 = PORCH_PX
    a, b = G(px0, 0), G(px1, 0)
    y_land0, y_land1 = G(0, py0).y, G(0, py1).y
    bm = bmesh.new()
    mid = lambda y: (Vector((a.x, y, 0)), Vector((b.x, y, 0)))  # noqa: E731
    add_box(bm, *mid((y_land0 + y_land1) / 2), y_land0 - y_land1, -PLINTH, 0.0)
    rise = PLINTH / STEPS
    for i in range(1, STEPS):
        y_front = y_land1 - i * STEP_RUN
        add_box(bm, *mid(y_front + STEP_RUN / 2), STEP_RUN, -PLINTH, -i * rise)
    mesh_object("Podest_si_trepte_intrare", bm, c_parter, m_plinth)
    build_walls(GROUND_WALLS, G, 0.0, WALL_H, c_parter, mats, "parter")

    # garage beams (house wall -> slanted east wall)
    east_a, east_b = (828, 294), (874, 577)
    bm = bmesh.new()
    for y in GARAGE_BEAMS:
        x_end = east_a[0] + (y - east_a[1]) / (east_b[1] - east_a[1]) * (east_b[0] - east_a[0])
        add_box(bm, G(616, y), G(x_end, y), BEAM_W, WALL_H - BEAM_H, WALL_H)
    mesh_object("Grinzi_garaj", bm, c_parter, m_slab)

    # column + T beams between dining, living and kitchen
    bm = bmesh.new()
    c = G(*COLUMN_PX)
    add_box(bm, c - Vector((COLUMN_W / 2, 0, 0)), c + Vector((COLUMN_W / 2, 0, 0)), COLUMN_W, 0.0, WALL_H)
    for p1px, p2px in T_BEAMS:
        add_box(bm, G(*p1px), G(*p2px), 0.25, WALL_H - BEAM_H, WALL_H)
    mesh_object("Stalp_si_grinzi_T", bm, c_parter, m_slab)

    # L stair: flight 1 east along the north wall, corner landing, flight 2 south
    rise = Z_UP / (STAIR_STEPS1 + STAIR_STEPS2 + 2)
    y_n = G(0, 219).y - EXT / 2              # interior face of the north wall
    y_s = y_n - STAIR_W
    x_land = STAIR_X0 + STAIR_RUN1
    xm = x_land + STAIR_W / 2
    t1, t2 = STAIR_RUN1 / STAIR_STEPS1, STAIR_RUN2 / STAIR_STEPS2
    bm = bmesh.new()
    ym = (y_n + y_s) / 2
    for i in range(STAIR_STEPS1):
        x = STAIR_X0 + i * t1
        add_box(bm, Vector((x, ym, 0)), Vector((x + t1, ym, 0)), STAIR_W, 0.0, (i + 1) * rise)
    add_box(bm, Vector((x_land, ym, 0)), Vector((x_land + STAIR_W, ym, 0)), STAIR_W, 0.0,
            (STAIR_STEPS1 + 1) * rise)
    for i in range(STAIR_STEPS2):
        y = y_s - i * t2
        add_box(bm, Vector((xm, y, 0)), Vector((xm, y - t2, 0)), STAIR_W, 0.0, (STAIR_STEPS1 + 2 + i) * rise)
    mesh_object("Scara", bm, c_parter, m_slab)
    # invisible collision ramps over the flights (web walkthrough walks these instead of the steps)
    bm = bmesh.new()
    z_land = (STAIR_STEPS1 + 1) * rise

    def ramp(quad_lo, quad_hi):
        vs = [bm.verts.new(v) for v in quad_lo + quad_hi]
        bm.faces.new([vs[0], vs[1], vs[2], vs[3]])                  # sloped top
        for a, b in ((0, 1), (1, 2), (2, 3), (3, 0)):
            bm.faces.new([vs[a], vs[b], vs[4 + b], vs[4 + a]])       # skirt down to the floor
        bm.faces.new([vs[7], vs[6], vs[5], vs[4]])                  # bottom: closed solid, so normals resolve outward
    ramp([(STAIR_X0, y_n, 0), (x_land, y_n, z_land), (x_land, y_s, z_land), (STAIR_X0, y_s, 0)],
         [(STAIR_X0, y_n, -0.01), (x_land, y_n, -0.01), (x_land, y_s, -0.01), (STAIR_X0, y_s, -0.01)])
    y_top = y_s - STAIR_RUN2
    ramp([(x_land, y_s, z_land), (x_land + STAIR_W, y_s, z_land), (x_land + STAIR_W, y_top, Z_UP), (x_land, y_top, Z_UP)],
         [(x_land, y_s, -0.01), (x_land + STAIR_W, y_s, -0.01), (x_land + STAIR_W, y_top, -0.01), (x_land, y_top, -0.01)])
    add_box(bm, Vector((x_land, ym, 0)), Vector((x_land + STAIR_W, ym, 0)), STAIR_W, z_land - 0.1, z_land)  # landing
    col = mesh_object("Coliziune_scara", bm, c_parter, m_slab)
    col.hide_render = True
    col.display_type = "WIRE"

    # glass balustrades: open sides of both flights + around the stair void upstairs
    bm = bmesh.new()
    H = 0.95
    for quad in ([(STAIR_X0, y_s, 0), (x_land, y_s, z_land), (x_land, y_s, z_land + H), (STAIR_X0, y_s, H)],
                 [(x_land, y_s, z_land), (x_land, y_top, Z_UP), (x_land, y_top, Z_UP + H), (x_land, y_s, z_land + H)]):
        bm.faces.new([bm.verts.new(v) for v in quad])
    for p1, p2 in (((STAIR_X0, y_n), (STAIR_X0, y_s)),                     # west end of the void strip
                   ((x_land, y_s), (x_land, y_top)),                       # void edge on the hall side
                   ((x_land + STAIR_W, y_n), (x_land + STAIR_W, y_top))):  # void edge towards the bath wall
        add_box(bm, Vector((*p1, 0)), Vector((*p2, 0)), 0.02, Z_UP, Z_UP + H)
    mesh_object("Balustrade_scara", bm, c_parter, m_glass)
    assert x_land + STAIR_W < G(385, 0).x - INT / 2, "stair hits the small rooms' wall"

    # slab between floors (also the balcony floor), with the stair void over both flights
    floor_up = slab("Placa_etaj", UPPER_OUTLINE, U, WALL_H, Z_UP - 0.02, c_etaj, m_plinth)  # dark fascia edge
    finish_up = slab("Pardoseala_etaj", UPPER_OUTLINE, U, Z_UP - 0.02, Z_UP, c_etaj, m_floor)
    # one box per cutter: a single cutter made of two overlapping boxes makes the Exact boolean return nothing
    cut_boxes = [(Vector((STAIR_X0, ym, 0)), Vector((x_land + STAIR_W, ym, 0))),
                 (Vector((xm, y_s + 0.05, 0)), Vector((xm, y_s - STAIR_RUN2, 0)))]
    for i, (a, b) in enumerate(cut_boxes):
        bm = bmesh.new()
        add_box(bm, a, b, STAIR_W, WALL_H - 0.1, Z_UP + 0.1)
        cutter = mesh_object(f"Gol_scara_{i + 1}", bm, c_etaj, m_slab)
        cutter.hide_render = True
        cutter.hide_set(True)
        cutter.display_type = "WIRE"
        for ob in (floor_up, finish_up):
            bo = ob.modifiers.new(f"gol_scara_{i + 1}", "BOOLEAN")
            bo.operation = "DIFFERENCE"
            bo.object = cutter
    dg = bpy.context.evaluated_depsgraph_get()
    assert len(floor_up.evaluated_get(dg).to_mesh().polygons) > 0, "stair void boolean emptied the slab"

    build_walls(UPPER_WALLS, U, Z_UP, WALL_H_UP, c_etaj, mats, "etaj")

    # wood slat panels on the exterior face of the walls
    bm_w = {"G": bmesh.new(), "U": bmesh.new()}
    for flr, p1px, p2px, a, b in FACADE_WOOD:
        conv, z0, h = (G, 0.0, WALL_H) if flr == "G" else (U, Z_UP, WALL_H_UP)
        p1, p2 = conv(*p1px), conv(*p2px)
        pa, pb = point_on_wall(p1px, p2px, a, conv), point_on_wall(p1px, p2px, b, conv)
        d = (p2 - p1).normalized()
        n = Vector((-d.y, d.x, 0))
        center, mid = conv(400, 330), (pa + pb) / 2
        if (mid + n - center).length < (mid - n - center).length:
            n = -n
        off = n * (EXT / 2 + 0.025)
        add_box(bm_w[flr], pa + off, pb + off, 0.05, z0, z0 + h)
    mesh_object("Lamele_lemn_parter", bm_w["G"], c_parter, m_wood)
    mesh_object("Lamele_lemn_etaj", bm_w["U"], c_etaj, m_wood)

    # balcony: glass railing on a short dark upstand
    bm_r, bm_g = bmesh.new(), bmesh.new()
    pts = [U(*p) for p in BALCONY_RAIL]
    for a, b in zip(pts, pts[1:]):
        add_box(bm_r, a, b, 0.20, Z_UP, Z_UP + 0.15, extend=0.1)
        add_box(bm_g, a, b, 0.03, Z_UP + 0.15, Z_UP + 1.10)
    mesh_object("Balcon_atic", bm_r, c_etaj, m_frame)
    mesh_object("Balcon_parapet_sticla", bm_g, c_etaj, m_glass)

    # roof: hip roof over the main volume (balcony stays open), concrete eave slab
    top = Z_UP + WALL_H_UP
    xs = [U(*p).x for p in UPPER_OUTLINE[:4] + UPPER_OUTLINE[-2:]]
    rx0, rx1 = min(xs) - EAVE, U(616, 0).x + EAVE
    ry0, ry1 = U(0, 490).y - EAVE, U(0, 164).y + EAVE
    bm = bmesh.new()
    add_box(bm, Vector((rx0, (ry0 + ry1) / 2, 0)), Vector((rx1, (ry0 + ry1) / 2, 0)), ry1 - ry0, top, top + 0.20)
    mesh_object("Placa_streasina", bm, c_acop, m_slab)
    _, ridge_h = hip_roof("Acoperis_4_ape", rx0, rx1, ry0, ry1, top + 0.20, PITCH, c_acop, m_roof)

    # room labels
    c_et_p, c_et_e = collection("Etichete_parter", c_parter), collection("Etichete_etaj", c_etaj)
    for (px, txt) in GROUND_ROOMS:
        label(txt, G(*px), 0.02, c_et_p).data.materials.append(m_text)
    for (px, txt) in UPPER_ROOMS:
        label(txt, U(*px), Z_UP + 0.02, c_et_e).data.materials.append(m_text)

    # reference images (hidden by default, toggle the collection to check the trace)
    ref_plane("Ref_parter", "plan_parter.png", (992, 662), G, S_G, 0.01, c_ref)
    ref_plane("Ref_etaj", "plan_etaj.png", (1002, 631), U, S_U, Z_UP + 0.01, c_ref)

    # light, world, camera
    sun = bpy.data.objects.new("Soare", bpy.data.lights.new("Soare", "SUN"))
    sun.data.energy = 3.5
    sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(-35))
    sc.collection.objects.link(sun)
    world = bpy.data.worlds.new("Cer")
    sc.world = world
    try:
        world.use_nodes = True
    except AttributeError:
        pass
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.75, 0.82, 0.92, 1)
    bg.inputs["Strength"].default_value = 0.9
    cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    sc.collection.objects.link(cam)
    sc.camera = cam

    for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try:
            sc.render.engine = eng
            break
        except TypeError:
            continue
    sc.render.resolution_x, sc.render.resolution_y = 1600, 1000
    sc.render.film_transparent = False
    set_visible("Referinte_planuri", False)
    look_at(cam, (-9, -30, 9), (9, -5, 2.5))
    print(f"ridge height above eave: {ridge_h:.2f} m")
    return cam


def look_at(cam, loc, target):
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


def set_visible(name, visible):
    bpy.context.view_layer.layer_collection.children[name].exclude = not visible


def render(path):
    bpy.context.scene.render.filepath = os.path.join(OUT, path)
    bpy.ops.render.render(write_still=True)
    print("rendered", path)


def top_view(cam):
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 25
    cam.location = (8.0, -5.0, 40)
    cam.rotation_euler = (0, 0, 0)


def render_previews(cam):
    cam.data.type = "PERSP"
    cam.data.lens = 28
    look_at(cam, (-9, -30, 9), (9, -5, 2.5))
    render("exterior_sud_vest.png")
    look_at(cam, (32, -26, 11), (10, -5, 2.5))
    render("exterior_sud_est.png")
    top_view(cam)
    for n in ("Etaj", "Acoperis"):
        set_visible(n, False)
    render("plan_parter_3d.png")
    set_visible("Etaj", True)
    render("plan_etaj_3d.png")
    set_visible("Acoperis", True)
    cam.data.type = "PERSP"
    look_at(cam, (-9, -30, 9), (9, -5, 2.5))


if __name__ == "__main__":
    cam = build()
    if bpy.app.background:
        render_previews(cam)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "casa.blend"))
    print("saved casa.blend")
