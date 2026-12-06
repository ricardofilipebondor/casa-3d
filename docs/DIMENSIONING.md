# Dimensioning and inspection

## Modes

| Mode | Camera | Purpose |
|---|---|---|
| **Inspecție** (default) | orbit / orthographic | select objects, read dimensions, inspect rooms |
| **Plimbare** | first person, pointer lock / touch | walk the house; dimension overlays are cleared |

Switching to walk clears selection, dimension lines and room highlight, so the walkthrough
stays clean. Measurement marks are kept until `X` / „Șterge măsurătorile”.

## What gets dimensioned

1. **Walls** – plan centreline length, thickness at the far end, height vertical at the far
   end. Lines sit outside the wall on its outward side (sign chosen away from the house
   centroid), with extension lines and ticks.
2. **Openings** (windows, doors, glazing) – width along the parent wall, head height from
   the floor, and parapet height when the sill is above the floor. The wall id stored on
   the opening (`extra.wall`) links it to the wall geometry.
3. **Anything else** – the three extents of its world bounding box (X, Y vertical, Z), drawn
   at the bottom-front corner. Rotated pieces therefore report their axis-aligned extents;
   walls and openings use plan truth instead.

## Units

`m` (default, 2 decimals), `cm`, `mm` – switch in the panel or with `U`. Areas stay in m²
and volumes in m³, the usual architectural convention. Changing units rebuilds the current
dimension set and the open room panel.

## Interaction

| Action | Desktop | Touch |
|---|---|---|
| select | click | tap |
| add to selection | Shift + click | – |
| focus object | double click | – |
| hover outline | mouse move | – |
| orbit / pan / zoom | OrbitControls | one / two fingers |
| surface width × height | `C`, right click, or „Cotă suprafață” | „Cotă” |
| measure two points | `M`, then two clicks | „Măsoară”, tap, tap |
| clear measurements | `X` | „Șterge” |
| reset camera / player | `R` | „Resetează camera” |
| units | `U` | buttons |
| orthographic / perspective | `O` | „Ortogonal” |
| fullscreen | – | „Ecran complet” |
| open doors | automatic within 1.7 m in walk mode | automatic |

Dimension display mode: **Selectat** (only the selection), **Toți pereții** (all 82 wall
dimensions: length and thickness for every visible wall), **Fără**. `Shift+click` builds a
multi-selection; every selected object gets its own dimension set and an outline box, and a
selected wall also shows its height.

## Readability

- Labels are CSS2D, fixed screen size, so they stay readable at every zoom.
- `dims.updateVisibility()` projects every label to screen space each frame and hides any
  that is off-screen, farther than 45 m, or whose measured screen box (real DOM size plus a
  4 px gap) overlaps an already placed nearer label. In the orthographic all-walls view this
  keeps ~40 of 82 labels visible and removes the stacking that would otherwise cover the
  plan. Wall height is only dimensioned for the current selection: in the all-walls plan
  view every wall on a level shares the same height, so the repeated `H` labels were pure
  clutter.
- Dimension lines follow layer visibility: hiding the **Etaj** layer in “Toți pereții” mode
  also removes the upper-floor dimensions (82 → 36 labels), so one floor can be read at a
  time without the two levels stacking in a top view.
- Dimension lines are drawn with `depthTest: false` at high render order: in inspection the
  measurement is the point, and it must not disappear inside a wall. Hide the roof layer
  to read wall dimensions in plan.
- Labels are hidden when their group is cleared or the mode changes; geometries and
  materials are disposed on every rebuild.

## Metadata is the source of truth

The viewer never guesses a wall length from a mesh. It reads `meta.json`; the mesh is only
used to place generic-object extents (world bounding box). Walls and openings use the
generator's plan values (`props.length`, `thickness`, `height`, `width`, `sill`, `head`),
so the numbers shown are exactly the numbers the house was built from.

## Confidence badges

- `trasat din plan · ±10 cm` – geometry comes from the pixel-traced Homestyler plans.
- `derivat din geometrie · ±2 cm` – room areas, perimeters, bounding boxes computed from
  the built geometry.
- Nothing is presented as measured on site. No survey file exists yet.

## Performance notes

- Hover raycast is throttled to ~18 Hz; click and measure raycasts are on demand.
- Only visible, pickable meshes (166) are tested; labels, collision ramps and reference
  planes are excluded.
- Procedural textures are shared across materials and projected in world space, 5 textures
  total; shadows are disabled on touch devices; pixel ratio is capped at 1.5 / 2.
- Render load for the full house: ~220 draw calls, ~24.5 k triangles (including the shadow
  pass). Geometries and materials of temporary overlays are disposed when replaced.
