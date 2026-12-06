# Casa 3D

Blender model of the house plus a browser viewer for **inspection, dimensioning and
walkthrough**. The geometry is built from the traced plans in `referinte/`; every number
shown in the viewer is read from metadata produced by the same generator.

## Layout

| path | role |
|---|---|
| `build_house.py` | parametric generator: walls, openings, stairs, roof, rooms, metadata |
| `casa.blend` | generated Blender project |
| `export_web.py` | exports `web/casa.glb` + `web/meta.json` |
| `verify_model.py` | read-only QA, writes `randari/qa_report.json` |
| `web/index.html` | viewer shell (UI, CSS, import map) |
| `web/src/` | viewer modules: app, model, player, dims, inspect, rooms, measure, textures, units |
| `web/casa.glb` | rendered model and walk collision |
| `web/meta.json` | object/room metadata, the source of truth for dimensions |
| `docs/` | model, dimensioning, changes and open issues |
| `tests/web-smoke.cjs` | Playwright smoke check |
| `randari/` | preview renders, QA report, viewer screenshots |

## Build

```
blender --background --python build_house.py
blender --background casa.blend --python export_web.py
blender --background casa.blend --python verify_model.py
```

Fast iteration without preview renders (PowerShell):

```
$env:HOUSE_SKIP_RENDERS=1
blender --background --python build_house.py
blender --background casa.blend --python export_web.py
```

Blender used here: `B:\tools\blender\blender-5.2.4-windows-x64\blender.exe`.
`meta.json` and `casa.glb` must always be regenerated together and deployed together.

## Viewer

Run locally with `porneste_casa_3d.cmd` (or any static server in `web/`). Live site:
<https://casa-3d-dusky.vercel.app> (Vercel project `casa-3d`, team
`bondor-ricardo-filipe-s-projects`). No build step, no bundler; three.js 0.170 is loaded
through an import map from jsDelivr.

- **Inspecție** (default): click any object for an info panel and dimensions, hover outline,
  Shift+click multi-select, double-click focus. Dimension modes: selected / all walls / off;
  units m / cm / mm; orthographic / perspective; fullscreen; reset camera.
- **Camere**: rooms derived from the wall-centreline planar graph, with area, perimeter,
  clear height, volume, walls and openings. Differences against the plan labels are shown.
- **Plimbare**: first-person walkthrough preserved (collision, stairs, touch joystick,
  pointer lock, 50° field of view). Dimensions are cleared on entry so the walk stays clean;
  door leaves swing open automatically within 1.7 m and close again once you walk away.
- **Măsurători**: surface width × height (`C` / right click) and two-point distance (`M`).

Keys: `C` surface dimension, `M` measure, `X` clear measurements, `R` reset, `U` units,
`O` orthographic, `I` inspect, `Esc` release the mouse.

## Verification

```
# terminal 1
python -m http.server 8123 --bind 127.0.0.1   # from web/
# terminal 2
$env:NODE_PATH='C:\Users\<you>\AppData\Roaming\npm\node_modules'
node tests/web-smoke.cjs
```

The smoke test checks model/meta loading, selection, dimension labels, unit switching,
room panel, orthographic camera, measure mode, walk movement, automatic door swing, mobile
layout and console errors. Screenshots go to `randari/web-*.png`.

## Accuracy

The plans are pixel traces (±10 cm), not a survey. Walls/openings are `trasat din plan`;
room areas are `derivat din geometrie` (±2 cm). Nothing is marked as verified on site.
See `docs/ISSUES.md` before using any number for construction.
