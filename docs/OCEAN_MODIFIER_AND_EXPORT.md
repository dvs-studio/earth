# Landscaper 3D — Ocean Modifier, Water Level and Export Specification

**Status:** Accepted owner requirements; implementation and visual QA pending (2026-12-07).

## 1. Separate controls by responsibility

### Water Level control window
Owns water elevation and the Ocean animation on/off toggle. This toggle is not in general Settings. Show plane level, animation state and surface preview.

### Modifier stack
Contains an **Ocean modifier** controlling surface mode, subdivision/resolution and wave distortion. Keep geometry/surface mode separate from the animation toggle: users can configure the modifier while animation is paused.

## 2. Plane mode and Ocean mode

### Plane mode
- Flat water-level plane, without wave-driven subdivision or physical-looking wave displacement.
- Retains the selected water material and configured opacity.
- If material-only animation is supported, it must not deform or subdivide the plane.

### Ocean modifier mode
- Adds controlled subdivision/resolution.
- Applies coherent wave displacement to create realistic-looking ocean motion.
- Exposes subdivision/resolution, wave scale/length, amplitude/height, direction, speed and detail, with low-spec quality limits.
- Uses deterministic seed/phase where random variation is needed.
- Avoids unbounded subdivision and respects device capability.

The Water Level animation toggle starts/stops time-dependent animation. Turning it off freezes a deterministic/current state without deleting modifier settings.

## 3. Water appearance and bounds
- Add independent opacity while preserving readable water colour, reflections and depth response.
- Add a manual numeric ocean distance-radius field. Clamp effective radius to available Landscaper distance/world bounds and display the effective limit.
- Diagnose the reported material clipping/spill beyond water edges: inspect UV range/projection, sampler wrap mode, mip/filter bleed, displacement bounds, mesh bounds and shader world-position sampling. Fix the cause rather than masking it with an arbitrary border.
- Define edge-safe sampling/fade where appropriate so the material does not continue or clip outside the intended plane.
- Keep water separate from authoritative terrain height, SDF, cave and collision data unless separately approved.

## 4. Export options
Provide independent options:
1. Export terrain height data.
2. Include the water-level plane as a separate exported surface/mesh alongside terrain height data.
3. Optionally close open terrain perimeter gaps with an extruded boundary skirt/wall extending below the configured bottom level.

For perimeter extrusion:
- Expose downward depth below bottom level.
- Expose outward extrusion distance independently.
- Preview closure and show bounds.
- Validate that the skirt joins the terrain perimeter without cracks or inverted faces.
- Preserve source terrain and water plane; export preparation must not destructively alter the document.
- Keep water plane, terrain height surface and perimeter skirt identifiable as separate export components.

The phrase “together with the head” is interpreted here as “together with the height” (terrain height data). If later corrected, update this wording without changing the independent export-component design.

## 5. Acceptance tests
1. Plane mode stays flat and creates no wave subdivisions.
2. Ocean modifier creates bounded subdivisions and coherent wave displacement.
3. Water Level toggle starts/stops animation without removing modifier parameters.
4. Opacity changes appearance without disabling the surface.
5. Manual radius is clamped to Landscaper distance and reports effective value.
6. Edge-clipping regression scene verifies no material spill/clipping outside the plane.
7. Export independently includes water plane and terrain height data.
8. Perimeter skirt closes boundary and responds independently to downward depth and outward distance.
9. Exported components have correct bounds, normals, winding and no unintended source-document mutation.
10. Save/reopen preserves water level, modifier settings, animation preference, opacity, radius and export preferences.
