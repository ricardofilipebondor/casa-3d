# Casa 3D

3D model of the house (Blender) and a browser walkthrough with collision, stairs, wall dimensions and layer toggles.

- `build_house.py` – builds `casa.blend` from the traced floor plans (`referinte/`).
- `export_web.py` – exports `web/casa.glb` for the web app.
- `web/` – the walkthrough (three.js, static). Run locally with `porneste_casa_3d.cmd`, deployed on Vercel.

Rebuild after a plan change:

```
blender --background --python build_house.py
blender --background casa.blend --python export_web.py
```
