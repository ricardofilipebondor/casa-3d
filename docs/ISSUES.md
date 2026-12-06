# Open issues and uncertain measurements

Nothing here is presented as verified on site. The plans are pixel traces, not a survey.

## Measurement confidence

1. **Plan trace ±10 cm.** All coordinates come from `referinte/plan_*.png` traced in
   Homestyler; `S_G = 0.0274`, `S_U = 0.0300` m/px, origins chosen by hand. Wall lengths,
   thicknesses and opening widths are only as good as that trace. `extra`/`dims` values are
   marked `src: plan`, `conf: trasat`.
2. **Room areas differ from the plan labels by up to +18.8%.** Geometry-derived area
   (inset polygon) versus the area text on the plan:

   | Room | geometry | plan label | delta |
   |---|---|---|---|
   | Dressing | 10.57 m² | 8.90 m² | +18.8% |
   | Camera 1 | 8.39 m² | 7.55 m² | +11.1% |
   | Camera 2 | 14.86 m² | 13.70 m² | +8.5% |
   | Baie 1 | 8.17 m² | 8.64 m² | −5.4% |
   | Dormitor matrimonial | 24.29 m² | 25.76 m² | −5.7% |

   Most rooms are within ±8%. The Dressing and Camera 1 gaps are too large to be rounding;
   either the label areas are indicative, or a wall centreline in the trace is offset.
   This needs the original plan/DWG, not an assumption.
3. **Garage and open balcony have no computed area.** They are not closed loops, so no
   polygon is derived. The labels say 46.12 m² and 54.58 m² but those numbers come from the
   plan image, not from geometry.
4. **Open-plan living area (94.01 m²)** is one polygon containing Living, Kitchen, Dining and
   entrance; the plan has no separating walls, so it cannot be split geometrically. The
   plan label carries no area for it.
5. **Wall length excludes corner caps.** Dimensions use the centreline length; the rendered
   mesh extends half a thickness into each junction, so the visible wall is up to one
   thickness longer than its dimension. This is normal architectural practice but should be
   stated in any client-facing output.
6. **Generic rotated objects use axis-aligned bounding boxes.** Walls and openings are
   dimensioned on plan truth; furniture, sloped roof pieces or rotated slabs selected now
   show AABB extents, which overstate rotated parts.
7. **Garage roof, terraces, balconies and terrain** are traced approximations; no
   construction drawings were available for them.

## Geometry / model

- Duplicate vertices are expected: walls are assembled from overlapping boxes without a CSG
  weld. `verify_model.py` reports them as info, not as errors.
- 54 wall pairs overlap at corners (max 0.261 m³ = 0.3 × 0.3 × 2.9 m). These are the corner
  caps that close junctions; they are intentional.
- Four open surfaces report boundary edges: terrain and the two hidden reference planes.
  Glass balustrade/parapet sheets are single-sided by design.
- The 17 room-name text objects are exported as meshes (`Eticheta_*`) with the `Etichete`
  layer; their text is baked, not selectable text.
- No electrical, plumbing, HVAC or furniture objects exist yet. The infrastructure is
  ready: `Instalatii/<sub>` collections become layers, `meta()` assigns ids/categories, and
  any object with `px1/py1/px2/py2` probe points gets a room automatically.

## Viewer

- The all-walls dimension view is dense even after decluttering (40 visible labels of 82).
  Hiding the **Etaj** or **Parter** layer now removes that floor's dimensions too, which is
  the supported way to read one level at a time; there is no dedicated floor selector yet.
- Decluttering uses the real label size once laid out (character-count estimate on the first
  frame); a custom label with unusual styling could still be clipped.
- Dimension lines use `depthTest: false`, so they are visible through the roof and walls.
  Hide the roof layer to read plan dimensions; this is deliberate but may confuse at first.
- Switching to orthographic and back discards the orthographic zoom level.
- Walk mode intentionally clears dimension and room overlays; a user who toggles walk by
  mistake loses the selection.
- Door leaves swing on an assumed hinge: the hinge is placed on the `p1` side of the parent
  wall and the leaf is always rotated towards the house interior. Double doors open as two
  leaves. The export has no hinge/handing data, so a leaf that should open the other way, or
  into a wall, is a plausible mismatch that has not been checked on site.
- Procedural web textures approximate the Blender node materials; they are not identical.
- The `Tencuiala` layer has no objects of its own (it switches the interior plaster
  material colour) – pre-existing behaviour.
- Performance was measured on desktop Chromium (~220 draw calls, 24.5 k triangles). Real
  phone timings were not collected; the touch path disables shadows and caps pixel ratio.
- There is no unit test suite; `tests/web-smoke.cjs` is a Playwright smoke check and needs a
  local static server plus the globally installed Playwright.

## Not done / not claimed

- No DWG/PDF/survey import, no on-site verification, no construction-document output.
- No dimension persistence/export (numbers live only in the viewer session).
- No furniture or electrical layout, only the metadata/layer foundation.
- Nothing was ported to Forma; Blender remains the geometry master.
