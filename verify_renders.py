"""Render check images from casa.blend: model over the reference plans + stair view.
blender --background casa.blend --python verify_renders.py
"""
import os
import bpy
from mathutils import Vector

OUT = os.path.join(os.path.dirname(bpy.data.filepath), "randari")
sc = bpy.context.scene
cam = sc.camera
vl = bpy.context.view_layer.layer_collection.children


def show(name, on):
    vl[name].exclude = not on


def look_at(loc, target, lens=24):
    cam.data.type = "PERSP"
    cam.data.lens = lens
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


def render(name):
    sc.render.filepath = os.path.join(OUT, name)
    bpy.ops.render.render(write_still=True)


cam.data.type = "ORTHO"
cam.data.ortho_scale = 25
cam.location, cam.rotation_euler = (8.0, -5.0, 40), (0, 0, 0)
show("Referinte_planuri", True)
for n in ("Etaj", "Acoperis"):
    show(n, False)
bpy.data.objects["Ref_etaj"].hide_render = True
bpy.data.objects["Pardoseala_parter"].hide_render = True
render("verificare_parter_peste_plan.png")
bpy.data.objects["Pardoseala_parter"].hide_render = False
bpy.data.objects["Ref_etaj"].hide_render = False
show("Etaj", True)
bpy.data.objects["Ref_parter"].hide_render = True
for n in ("Placa_etaj", "Pardoseala_etaj"):
    bpy.data.objects[n].hide_render = True
render("verificare_etaj_peste_plan.png")
for n in ("Placa_etaj", "Pardoseala_etaj"):
    bpy.data.objects[n].hide_render = False
show("Referinte_planuri", False)
# stair + column seen from inside the living room, upper floor and roof hidden
show("Etaj", False)
show("Acoperis", False)
look_at((6.5, -6.5, 4.5), (3.0, -1.2, 1.0))
render("interior_scara_stalp.png")
