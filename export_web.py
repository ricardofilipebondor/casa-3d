"""Export casa.blend to web/casa.glb for the walkthrough app.
blender --background casa.blend --python export_web.py
Each object gets an extras property "layer" = the name of its top-level collection
(Parter, Etaj, Acoperis, Teren, Instalatii/<sub>), which the web app uses for layer toggles.
"""
import os
import bpy

HERE = os.path.dirname(bpy.data.filepath)
OUT = os.path.join(HERE, "web", "casa.glb")
os.makedirs(os.path.dirname(OUT), exist_ok=True)

SKIP = {"Referinte_planuri"}


def walk(coll, top):
    for ob in coll.objects:
        ob["layer"] = top
    for ch in coll.children:
        walk(ch, top if top != "Instalatii" else ch.name)


for c in bpy.context.scene.collection.children:
    walk(c, c.name)

# labels (text curves) become meshes in the export; reference planes and cutters stay out
bpy.ops.object.select_all(action="DESELECT")
for ob in bpy.context.scene.objects:
    top = ob.get("layer", "")
    keep = top not in SKIP and ob.type in {"MESH", "FONT"} and not ob.name.startswith("Gol_")
    ob.hide_set(False)
    ob.select_set(keep)

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_apply=True,
                          export_extras=True, export_yup=True)
print("exported", OUT, os.path.getsize(OUT) // 1024, "KB")
