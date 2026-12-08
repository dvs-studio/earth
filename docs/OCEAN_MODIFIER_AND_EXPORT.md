# Water Level, Ocean Preview and Export Contract — Landscaper 3D

**Status:** Active owner-approved clarification, 2026-12-08. Water preview and water export have different requirements: the editor may preview an Ocean modifier, but exported water remains a flat water-level plane with transparent material response.

## 1. Water preview behaviour

Water is an independent surface at the configured water level. It is not part of terrain height, cave SDF, collision or perimeter/depth-base geometry.

- Plane mode is a flat water-level surface. Texture Animation may animate its material/detail only.
- Ocean preview mode may use bounded subdivision and wave displacement, plus independently controlled texture animation.
- Wave Animation is unavailable in Plane mode; Ocean mode exposes independent Wave Animation and Texture Animation toggles.
- Preserve Water Level controls for opacity, tint, roughness/reflection, texture flow speed/detail scale, level and outward extent.
- Preserve the existing modifier-stack location and avoid moving animation toggles into general Settings.

## 2. Export water is always a plane

Regardless of whether the editor viewport currently shows Plane or Ocean preview mode, exported water must be a **flat plane at the configured water level**.

- Do not export the Ocean preview's wave-displaced vertices, subdivided wave geometry or time-dependent deformation.
- Do not export a tessellated ocean mesh as a substitute for the plane.
- Export the selected water extent/radius as one separate, flat WaterSurface component.
- Assign a transparent water material/shader with a supported opacity/alpha blend path. Preserve the chosen water tint, opacity and material response where the GLB/glTF format supports it.
- For GLB/glTF, use an export-compatible transparent material representation (for example alpha blending with explicit base-colour alpha and supported physical material properties). Do not rely on a custom runtime-only ShaderMaterial that the exporter cannot represent; provide an export material adapter and document any feature fallback.
- The water component must remain separately selectable from terrain and the optional depth base. Disabling water export omits only this water component.
- Export is deterministic and independent of animation time, frame rate or current wave phase.

The current source creates a water mesh in the export root, and WaterAndExport.buildWaterPlaneExportMesh() can generate Ocean-mode displacement geometry. The export path must explicitly request a flat plane rather than reusing the animated preview geometry. Verify the actual GLB material alpha in an independent viewer.

## 3. Preview shader and animation

Keep preview-only ocean detail separate from export geometry:
- Wave Animation drives Ocean-mode vertex displacement only.
- Texture Animation advances the layered material/ripple signal in Plane and Ocean modes.
- Use deterministic seed/phase for repeatability; time progression is preview state, not persistent terrain data.
- Keep the existing water detail, micro-normal, Fresnel/reflection and shallow/deep tint controls. Avoid the rejected bright white shoreline highlight.
- Ensure plane mode remains geometrically flat even when Texture Animation is enabled.
- Capability-cap subdivision and wave work for weak/software renderers; preserve a visible transparent surface response.

## 4. Water extent and edge handling

- Landscape base radius remains 64 m and is the minimum inner extent.
- User-added outward distance is 0–448 m, for a maximum 512 m total radius.
- Never shrink water inside the landscape perimeter.
- Prevent material spill/clipping at the plane edge; use stable edge-safe sampling and transition exterior samples to deep open water rather than smearing terrain-edge foam.
- Water extension does not alter landscape bounds or terrain/SDF data.

## 5. Optional perimeter/depth-base export

Retain the existing optional four-sided land-fill/depth-base geometry:
- Generate the closure from terrain perimeter samples and extrude it down below the configured bottom level.
- Keep downward depth and outward extension independently editable.
- Use the dedicated PureClayPerimeterDepth material only on the extruded perimeter/depth-base geometry; do not blend it into the terrain Surface Material Layers or cave paint layers.
- Keep the preview optional and export non-destructive.
- Validate four sides, corner joins, normals, winding, gaps and bottom closure.

A cave/tunnel opening that crosses the landscape boundary must cut through any intersected enabled perimeter/depth-base wall or closure geometry. The export must preserve an intentional open tunnel exit; the depth base must not cap it. When depth base is disabled, no replacement cap may be added. See docs/CAVE_AND_TUNNEL_WORKFLOW.md and docs/PATH_SYSTEM_AND_EXPORT.md.

## 6. Required implementation sequence

1. Keep Ocean displacement/texture animation in the editor preview path.
2. Add an export-only flat-plane builder or normalisation path and ensure it is used for every GLB/glTF export mode.
3. Add a glTF-compatible transparent material adapter with explicit alpha-mode and opacity.
4. Confirm the preview scene and export scene do not share mutable wave-deformed geometry.
5. Integrate the open-tunnel aperture with perimeter/depth-base geometry without closing the tunnel.
6. Verify GLB in an independent viewer and compare Plane/Ocean preview exports.

## 7. Acceptance tests

- Plane preview remains flat; texture animation changes only material detail.
- Ocean preview can animate waves and texture independently.
- Export is flat and deterministic even when preview is in animated Ocean mode.
- Exported water is a separate WaterSurface component with supported transparency/alpha blending and configured opacity.
- Disabling water export removes only the water plane.
- Water radius respects the 64–512 m bounds without changing terrain bounds.
- Optional pure-clay perimeter/depth-base is separate from Surface/Cave layers.
- An open tunnel cuts through enabled depth-base geometry and remains open when depth base is disabled.
- Save/reopen preserves water level, preview modifier settings, animation toggles, opacity, radius and export preferences.
