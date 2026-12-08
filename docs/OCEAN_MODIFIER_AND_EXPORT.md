# Landscaper 3D — Ocean Modifier, Water Level and Export Specification

**Status:** Accepted owner requirements; implementation and visual QA pending (2026-12-07).

## 1. Separate controls by responsibility

### Water Level control window
Owns water elevation and two distinct animation controls:
- **Wave Animation:** animates Ocean modifier wave displacement when Ocean mode is active.
- **Texture Animation:** animates the water material/texture independently.

In Ocean mode, users can enable/disable wave animation and texture animation independently. In flat Plane mode, wave animation is unavailable/inactive; the Texture Animation toggle remains available and animates only the plane's water-level material. Neither toggle belongs in general Settings.

### Modifier stack
Contains an **Ocean modifier** controlling surface mode, subdivision/resolution and wave distortion. Keep geometry/surface mode separate from animation toggles: users can configure the modifier while either animation is paused.

## 2. Plane mode and Ocean mode

### Plane mode
- Flat water-level plane, without wave-driven subdivision or geometric displacement.
- Retains the selected water material and configured opacity.
- Texture Animation may animate the plane material/texture only; it must not deform or subdivide the plane.
- Wave Animation is disabled or unavailable in Plane mode.

### Ocean modifier mode
- Adds bounded, capability-aware subdivision/resolution.
- Applies coherent wave displacement to create realistic-looking ocean motion.
- Exposes subdivision/resolution, wave scale/length, amplitude/height, direction, speed and detail, with low-spec quality limits.
- Wave Animation controls time progression of the wave deformation; Texture Animation independently controls material/texture motion.
- Uses deterministic seed/phase where random variation is needed and avoids unbounded subdivision.

## 3. Water appearance and bounds
- Add independent opacity while preserving readable water colour, reflections and depth response.
- Add a manual numeric ocean distance-radius field where the **landscape itself (`LANDSCAPE_WATER_BASE_RADIUS = 64 m`) is the minimum inner radius floor**. Custom added distance (`0..448 m`) extends **outward** past the landscape perimeter (`effective = clamp(64 + added, 64, 512)`), never shrinking water inside the terrain; display both the landscape base and total effective radius.
- Diagnose the reported material clipping/spill beyond water edges: inspect UV range/projection, sampler wrap mode, mip/filter bleed, displacement bounds, mesh bounds and shader world-position sampling. Fix the cause rather than masking it with an arbitrary border. Smoothly transition terrain-border depth sampling outside `halfWorld` into deep open ocean (`smoothstep(0, 4, boundDist - halfWorld)`) so extended outward oceans never smear cliff-edge shoreline foam, while raising camera `far` (`2400`) and `OrbitControls.maxDistance` (`950`).
- Define edge-safe sampling/fade where appropriate so the material does not continue or clip outside the intended plane.
- Keep water separate from authoritative terrain height, SDF, cave and collision data unless separately approved.

## 4. Export options

### Water export
1. Export terrain height data.
2. Optionally include the water-level plane as a separate exported surface/mesh alongside terrain height data.

### Four-sided perimeter land-fill / depth material
Provide an optional export-only land-fill closure around the **four sides of the landscape perimeter**:
- Generate side/fill geometry from the terrain perimeter and extrude it downward below the configured bottom level.
- Expose editable downward extrusion depth. Keep outward distance/extension independently editable if needed to close the perimeter cleanly.
- Use the existing **pure-clay base texture** as a dedicated perimeter-depth material. This is a separate material assignment for the extruded fill alone; do not blend it into the landscape's ordinary surface material environment or paint-layer stack.
- Keep the clay fill material and its texture assignment independently identifiable from terrain surface materials and water.
- Preview the four-sided closure and show bounds before export.
- Validate joins at corners, no gaps/cracks, normals and winding; support uneven terrain perimeter heights.
- Preserve source terrain, cave and water data. Export preparation must not destructively alter the document.
- Keep terrain height surface, water plane and clay perimeter fill as distinct export components/material assignments.

The earlier phrase “head” was a typo. The intended companion export is terrain **height** data; the separate clay perimeter fill is an additional optional export component.

## 5. Acceptance tests
1. Plane mode stays flat and creates no wave subdivisions.
2. Plane Texture Animation moves only the water material/texture; no geometry deformation occurs.
3. Wave Animation is unavailable in Plane mode.
4. Ocean modifier creates bounded subdivisions and coherent wave displacement.
5. Ocean Wave Animation and Texture Animation can be toggled independently.
6. Opacity changes appearance without disabling the surface.
7. Manual ocean distance uses the `64 m` landscape perimeter as its inner floor and extends outward up to `512 m` (`64 + 448 m`), reporting effective radius cleanly with no terrain-edge foam smearing.
8. Edge-clipping regression scene verifies no material spill/clipping outside the plane.
9. Export independently includes water plane and terrain height data.
10. Optional four-sided perimeter fill uses pure-clay base texture as a dedicated depth-only material, separate from the landscape surface environment.
11. Perimeter extrusion responds to editable downward depth and outward extension; corner joins and bounds are valid.
12. Save/reopen preserves water level, modifier settings, both animation states, opacity, radius and export preferences.


## 2026-12-08 — Water shader refinement

The existing independent Water Level toggles remain authoritative:
- **Wave Animation** only drives Ocean-mode vertex displacement.
- **Texture Animation** independently advances shader texture/ripple detail in Plane and Ocean modes.

Browser shader refinement now adds a multi-direction layered ripple signal, derivative-based micro-normal variation, view-angle Fresnel contribution, subtle Ocean crest foam, sand-toned shallow transition and shallow alpha fade. The white shallow-edge highlight is deliberately removed. The Water Level inspector adds independent **Texture Flow Speed** and **Texture Detail Scale** controls; these do not replace the Ocean Modifier's wave speed, amplitude or subdivision controls.

**Status:** source changes staged for the 2026-12-08 commit; visual regression, GLSL compile and performance verification remain pending. Native HLSL parity is not included in this browser pass and must be tracked separately. Keep the water surface separate from sky background, terrain height and clay perimeter export.
