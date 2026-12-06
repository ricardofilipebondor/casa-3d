# Changes

## Viewer: walk comfort and doors

- Walk camera: the eye height is now smoothed (exponential, 16/s) instead of copying the
  capsule top every frame, which removes the vertical scrape when the capsule climbs the
  entrance steps and stair ramps. Measured vertical step per frame dropped from ~0.09 m to
  ~0.02 m at 100 ms sampling.
- Field of view set to 50° in both inspect and walk (previously 55° desktop / 70° touch),
  closer to human vision.
- New `web/src/doors.js`: each exported `DOOR_*` leaf is re-parented to a hinge pivot and
  swings 100° inward. It starts opening when the walk camera is within 1.7 m, closes beyond
  2.5 m, and stays closed outside walk mode. Door leaves were removed from the collision
  octree, so the doorway is passable; frames and walls still collide.
- `tests/web-smoke.cjs` now checks the door list, opening angle and closing behaviour.

## Blender model (`build_house.py`)

- Walls and openings are no longer merged into seven meshes. Each wall is its own object
  (`Perete_<parter|etaj>_<nn>`, 41 total) and every opening produces up to three objects
  (glass, frame, door leaf) with stable ids: `WALL_P03`, `WIN_P03_2`, `FRM_P03_2`,
  `DOOR_E01_1`. This is what makes per-object selection and dimensioning possible.
- Every mesh/text receives `oid`, `cat`, `type`, `floor`, `src`, `conf`, `level_z`,
  `level_h`, optional `room`, and a JSON `extra` blob. Previously there was no identity.
- Wall metadata carries plan endpoints (`p1`, `p2`), outward `normal`, thickness, length,
  height, z0/z1 and the opening table; openings carry `wall`, kind, width, sill, head and
  offset along the wall.
- `tag_other_objects()` now runs after the last object is built, so facade slats, balcony,
  eave slab, roof, labels and reference planes all get metadata (8 objects were missing it).
- New `detect_rooms()`: planar graph over wall centrelines, faces extracted, inset by half
  thickness, shoelace area/perimeter/volume, labels matched by containing polygon, repeated
  names disambiguated (`Camera 1..3`, `Baie 1..2`). Results printed and written to
  `rooms_report.md`. Unclosed spaces (garage, open balcony) are reported, not invented.
- Room association for walls/openings comes from the derived rooms' wall lists, so long
  exterior walls list every room they border instead of one midpoint guess.
- `HOUSE_SKIP_RENDERS=1` skips the preview renders for fast iteration.

## Export (`export_web.py`)

- Writes `web/meta.json` next to `web/casa.glb`: levels, rooms (polygons, areas, walls),
  and one record per object (id, category, type, floor, room, position, size, rotation,
  dims, source, confidence, props).
- Still sets the `layer` extra from the top-level collection and skips reference planes and
  `Gol_` cutters, so the existing layer UI keeps working.

## Verification (`verify_model.py`, new)

- Read-only QA: duplicate vertices (reported as info – box assembly), non-manifold edges,
  degenerate faces, inconsistent normals, empty meshes, missing metadata, floating or buried
  objects, wall-pair overlaps, overall extents. Writes `randari/qa_report.json`.
- Current result: 149 meshes + 17 labels, extents 70 × 70 × 9.41 m, no missing metadata,
  no degenerate/empty meshes, only the four intentionally open surfaces (terrain, two
  reference planes) report boundary edges, 54 corner-cap overlaps max 0.261 m³.

## Web viewer (`web/index.html` + `web/src/`)

- Split the 500-line single script into modules: `app`, `model`, `player`, `dims`,
  `inspect`, `rooms`, `measure`, `textures`, `units`.
- **Inspect mode is now the default**: orbit/orthographic camera, hover outline, click
  selection, Shift+click multi-select, double-click focus, right-side info panel with
  dimensions, floor, room, openings, source/confidence badge.
- New dimension system: wall length/thickness/height on plan truth, opening width/head/
  parapet along the parent wall, world bounding box for any other object; extension lines,
  ticks and CSS2D labels in m/cm/mm.
- Dimension modes: selection only, all visible walls (82 labels: length + thickness),
  off; `U` cycles units. Wall height appears for selected walls only.
- Smart label visibility: labels off-screen, farther than 45 m, or overlapping a nearer
  label's measured screen box (real DOM size + 4 px gap) are hidden (40 of 82 shown in the
  all-walls ortho view). Dimension lines also follow layer visibility, so hiding a floor
  layer removes its dimensions (82 → 36 labels). Wall height is dimensioned only for the
  selection, since every wall on a level has the same height.
- Room inspection: room list by floor, floor polygon + outline + label, computed area,
  perimeter, clear height, volume, bbox, walls, openings, delta against the plan label.
- Orthographic/perspective toggle, fullscreen, reset camera, per-mode HUD.
- Mobile layout hardened: the info panel and its rows can wrap long values instead of
  clipping at the screen edge (checked at 390 px and 360 px width).
- Walkthrough preserved (capsule vs octree, step assist, stairs, touch joystick) and now
  clears dimension/room overlays on entry so the walk view stays clean; measure marks
  survive until cleared.
- Measurement (`C`, right click, `M`) preserved, now formatted in the selected unit.
- Fixed a latent bug where CSS2D labels were never rendered because the label renderer was
  gated on its own (empty) DOM child count.
- Temporary overlay geometries/materials are disposed on rebuild; procedural textures are
  shared; hover raycast throttled; touch shadows/pixel ratio unchanged from before.

## Docs and tooling

- `docs/MODEL.md`, `docs/DIMENSIONING.md`, `docs/ISSUES.md`, this file, updated `README.md`.
- `tests/web-smoke.cjs`: Playwright smoke check (load, selection, dims, units, rooms,
  ortho, measure, walk movement, mobile layout, console errors).
