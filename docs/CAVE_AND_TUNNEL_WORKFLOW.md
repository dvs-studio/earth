# Cave, SDF Tunnel and Export Workflow — Landscaper 3D

**Status:** Active owner-approved implementation contract, corrected 2026-12-08. This document supersedes the earlier split cave-mixer / cave-colour-stack design. Read it with docs/LAYER_AND_MATERIAL_ARCHITECTURE_AUDIT.md and docs/PATH_SYSTEM_AND_EXPORT.md.

## 1. Verified prototype baseline

At the audited main commit:
- Terrain document contains a fixed dense SDF prototype with a 49 × 29 × 49 grid, 1 m spacing and origin near (-24, -4, -24), plus a chunked-SDF synchronisation layer. It is not yet a freely extending cave volume.
- Add Solid, Carve Void and Smooth SDF operations and deterministic Surface Nets meshing exist.
- Cave data currently stores separate surfaceAssignments, colourLayers, displacementDetail, Sand-to-Clay settings and cave mixer enable state.
- Cave colour compositing and displacement stamps exist. deriveCaveExportMaps() scans vertically for the highest valid SDF solid surface and combines that with scalar displacement detail.
- A shared SplinePath record and cave-tunnel path kind exist. generateCaveTunnelSdf() sweeps the path into the SDF. The curve remains editable.
- The right inspector still renders cave surface mixer assignments, cave colour layers and displacement detail as separate sections. This is legacy UI, not the approved architecture.

## 2. Shared Photoshop-style layer workspace

Cave colour paint and landscape surface material layers must use the same Photoshop-style layer manager and interaction model. There is one layer window/component, not a separate cave-only layer stack and surface-only layer stack. Each layer retains a target-domain badge and domain-specific source payload so the same UI does not mix incompatible texture coordinates or material data.

The shared layer-manager contract, layer migration and acceptance tests are defined in docs/LAYER_AND_MATERIAL_ARCHITECTURE_AUDIT.md. A cave layer remains a normal editable layer in that shared panel. The cave base Sand-to-Clay substrate is protected beneath its colour coverage.

## 3. One Material Mixer with target selection

There is one contextual Material Mixer window, shown only while the Material Mixer tool is active. Its Target dropdown chooses Surface or Cave.

- An active Cave layer automatically selects Cave.
- Otherwise the dropdown defaults to Surface.
- The exact selected active layer is the target, whether Surface or Cave. Never fall back to the topmost Surface layer or silently redirect to a different layer.
- Cave applies to the active/selected Cave layer; never silently redirect a missing Cave target to Surface.
- Cave surface assignment (floor, wall, ceiling, overhang underside, entrance/rim, tunnel interior, exterior) lives inside this same Mixer window as classification/selection masks. Direct viewport picking overrides automatic classification until cleared.
- Cave surface assignment is not an independent persistent layer list or a second cave mixer window.

See the full target-routing rules in docs/LAYER_AND_MATERIAL_ARCHITECTURE_AUDIT.md.

## 4. Per-layer Layer Fill and combined displacement

Layer Fill is a Photoshop-style property on every layer that has applicable grayscale displacement information. It is not a separate scalar layer, brush or fill operation.

- 0% means that layer contributes no displacement.
- 100% means that layer contributes its full configured grayscale displacement.
- Intermediate values scale only that layer's displacement contribution.
- All eligible grayscale displacement sources combine into one final deterministic displacement result. Do not export one independent displacement surface per layer.
- Layer Fill does not change visual Opacity, paint coverage or material source mix.
- Preserve existing Cave displacement-detail data as a migratable grayscale payload where appropriate; it must not force a separate user-facing scalar paint tool.
- For Cave export, resolve the highest valid SDF surface height and combine it with the one final grayscale displacement result using documented units and contribution rules. Derive normals from the combined result.

CaveSystem.deriveCaveExportMaps() is only a partial Cave-specific foundation. Verify the unified layer result, deterministic surface selection and migration with tests.

## 5. New Cave setup and surface classification

Keep New Cave setup for name, anchor/extent, template and voxel quality, initial material choices, unique seed, reroll and seed lock. The seed controls reproducible material distribution and procedural surface variation; it must not unexpectedly randomise cave geometry.

Cave classification uses SDF normals, curvature/overhang data, entrance distance and tunnel-centreline distance. A direct viewport pick is an override until cleared. The seven semantic classes are target masks within the Cave mode of the shared Mixer:
1. Floor.
2. Side wall.
3. Ceiling/roof.
4. Overhang underside.
5. Entrance/rim.
6. Tunnel interior.
7. Exterior rock surface where the same SDF object exposes it.

## 6. Smoothness-to-roughness and cave formations

Add the Smoothness ↔ Geological Roughness control to cave/tunnel path profiles. When the roughness exceeds an explicit, configurable threshold, show an optional cave-formation configurator. It supports cave dike/intrusion forms or stalactites with deterministic seed, density, clustering, dimensions, taper, orientation, location masks, clearance, preview, generate/regenerate, hide and remove. Feature creation is opt-in and undoable; high roughness must not force generation. Stalactites attach to overhead surfaces and point downward. Prevent self-intersection and tunnel blockage.

## 7. Open-ended tunnels and depth-base export

A 3D cave-tunnel spline that crosses the landscape boundary is intentionally open-ended. The output must not be capped at the landscape edge, fixed dense-SDF edge or chunk boundary.

The owner-approved perimeter/depth-base export already exists as a separate optional four-sided extrusion with editable bottom level, downward depth and outward extension, using the pure-clay material on the extrusion only. Preserve that option. Add this missing tunnel integration:
- Determine where the tunnel swept cross-section intersects the landscape perimeter/depth-base geometry.
- Subtract the aperture from the depth-base side wall and any intersected closure face so the tunnel remains continuous to the outside.
- Keep the exit open when the depth-base option is disabled; do not create a replacement cap.
- When the depth-base option is enabled, do not leave a clay wall or bottom cap blocking the cave exit.
- Mark intentional openings in export validation and distinguish them from accidental mesh holes.

This behaviour is required independently of whether the user includes the optional depth base. The presence/absence of the base must never change the cave source path or SDF.

## 8. Export maps and scene components

- Cave albedo/colour is the composited Cave paint stack over its Sand-to-Clay substrate.
- Displacement height combines the highest valid SDF surface-height sample with the single final grayscale displacement result derived from eligible layers and their Layer Fill values.
- Derive normals from finite differences of that combined height using documented normal convention.
- Derived roughness/specular/metallic are labelled estimates with explicit remapping; never claim they are scanned measurements.
- Export preserves the editable path source, SDF and layers in the project. Generated meshes/maps are non-destructive outputs.
- Water-level plane, terrain height surface, optional perimeter/depth-base and road/bridge structures remain distinct scene components.

## 9. Required implementation/test sequence

1. Extend SDF storage beyond the current fixed prototype bounds using streamed chunks and ghost samples. Keep deterministic CPU reference and seam tests.
2. Route Cave Tunnel through the shared path editor/profile model; preserve stable path IDs and edit/rebuild/undo behaviour.
3. Implement open-boundary and depth-base aperture geometry with regression fixtures for side exit, downward exit, both ends outside and crossing a chunk boundary.
4. Implement smoothness/roughness and seeded formations without blocking the tunnel or changing unrelated terrain.
5. Complete shared layer migration and Material Mixer target routing per the layer architecture audit.
6. Integrate per-layer grayscale Layer Fill with highest-SDF export, preview and save/reopen.
7. Validate GLB topology, intended open boundaries, normals, materials and browser/native parity.

## 10. Acceptance tests

- Same path source controls road, bridge, river and cave tunnel.
- A cave layer is managed by the same Photoshop-style layer window as Surface layers.
- The single Mixer auto-selects Cave when a Cave layer is active and otherwise Surface.
- Cave surface target classes are controlled inside that Mixer only.
- Per-layer Layer Fill scales grayscale displacement contribution; all eligible data combines into one final result with the highest valid SDF surface height.
- A tunnel exits the landscape without a cap and cuts through an enabled depth base.
- Disabling depth base does not cause the tunnel exit to become capped.
- Rebuild/undo/save/reopen preserve source splines, SDF, influence and generated formations.


## Current owner additions — Cave/Surface boundary and volcanic pins (2026-12-08)

### Cave–Landscape Opening Blend
Implement a dedicated adjustable transition between cave openings/interiors and the surrounding landscape. It is not a merge of Surface and Cave layers. Preserve the original Cave SDF and Surface terrain. Evaluate opening distance, terrain/Cave normals, curvature/overhang, local slope and height difference, opening shape/SDF and material/texture continuity. Expose blend distance and smoothness/curve with preview/reset. The result must not close the opening, erase overhangs, collapse walls or simply blur geometry. Keep it deterministic, undoable and recomputable across chunks and multiple nearby openings.

### Volcanic features are not ordinary Cave tools
Do not route Volcanic Vent & Hornito Cluster or Procedural Crater pins through the regular Cave brush/path UI. These are separate virtual-pin objects with procedural generation and export-time geometry merge. Read docs/VOLCANIC_FEATURE_PINS.md for exact restrictions: Vent & Hornito produces one to three structures per pin, depth is chosen internally by seed with no manual depth/material/paint controls, and Crater is one independent parametric object per pin. Both snap to Surface or Cave, remain editable/repositionable in the working project and are preserved as pins after export.