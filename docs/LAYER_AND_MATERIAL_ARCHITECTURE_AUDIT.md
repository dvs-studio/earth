# Shared Layer Workspace and Material Mixer Architecture — Landscaper 3D

**Status:** Active owner-approved correction, 2026-12-08. This document supersedes the earlier design that placed the cave colour stack and surface material stack in separate layer windows and treated Cave Surface Assignments as a separate mixer.

## 1. Correct product model

The landscape Surface layers and Cave paint layers must use one shared Photoshop-style layer workspace and layer-management experience. They are not two unrelated layer UIs with different behaviour. The workspace uses the same layer rows, controls, ordering interactions, visibility, lock, rename, duplicate, delete, merge, mask, opacity, blend and undo conventions.

The backing data must still retain target ownership because a surface material layer and a cave paint layer do not share identical coordinate spaces or rendering inputs. A shared UI does not mean blindly combining incompatible texture buffers or writing cave UV data into terrain material weights.

The layer window may show the current target by default and provide an All/Surface/Cave filter where useful. Make target/domain visible on each row. When switching between surface and cave editing, the same panel and operations remain in use and select the correct target stack; never show two competing layer windows.

## 2. What belongs in the shared Photoshop-style stack

- Surface paint/material layers: editable landscape surface material/texture layers.
- Cave paint/colour layers: editable cave colour/albedo paint layers, represented in the same layer window and using the same interaction model.
- Displacement Influence: a special scalar influence layer, not an ordinary RGB colour or material layer. This is the only layer/fill operation that writes displacement influence. It starts hidden by default, has its own eye/preview toggle and independent undo/redo, and must be clearly labelled as scalar data.
- Sand-to-Clay substrate: where cave painting has no painted coverage, the cave base substrate remains visible underneath. Represent it as a clearly labelled, protected base entry or base-layer control; do not let deleting an ordinary paint layer remove it.

Layer operations must be explicit, target-aware, undoable and serialised. Reorder/merge only within valid compatible target groups; do not merge Cave paint pixels into Surface material weights. A layer's source texture reference remains distinct from the composited preview.

## 3. The Material Mixer is one dedicated contextual window

Material Mixer is a tool/function, never a layer and never a second layer stack. Its dedicated mixer window/panel appears only while the Material Mixer tool is active. It must not remain as a permanent independent Cave mixer panel or as a fake layer entry.

The Mixer has a Target dropdown with only:
- Surface
- Cave

Target-selection rules:
1. When the current active layer belongs to Cave, automatically select Cave.
2. Otherwise automatically select Surface.
3. With Surface selected, always apply to the topmost Surface layer in the Surface stack, regardless of lower selected Surface layers. This is the deterministic Fill target.
4. With Cave selected, apply to the currently active Cave layer. If no Cave layer is active, require an explicit Cave layer selection; never redirect the operation silently to Surface.
5. A user may deliberately change the dropdown. Changing scope must update the visible controls and target summary immediately.
6. Switching workspaces/tools must not retain a stale target that points at a deleted, locked, hidden or incompatible layer. Validate the target before every operation.

The Mixer edits the currently resolved target layer's material-mix settings. Its Fill action writes only the scalar Displacement Influence associated with the selected Surface/Cave target; it does not fill RGB, albedo, texture pixels or material weights. It creates no colour layer, does not flatten/bake implicitly and must not route pointer events into ordinary material-weight painting.

## 4. Cave Surface Assignment is part of the shared Mixer

Cave Surface Assignment is not a separate persistent layer system and must not have a separate always-visible inspector stack.

When the Mixer target is Cave, expose cave surface classification and target selection inside the same Mixer window. The available semantic targets remain:
- floor;
- side wall;
- ceiling/roof;
- overhang underside;
- entrance/rim;
- tunnel interior;
- exterior rock surface, where applicable.

Automatic classification uses SDF surface normals, curvature/overhang information and distance to entrances/tunnel centreline. A viewport-picked surface can override automatic classification until cleared. These selections are Mixer masks/targets, not additional colour layers. Keep per-target enable/blend parameters as mixer settings owned by the active cave and selected layer.

When the Mixer target is Surface, expose the corresponding surface mask controls (height/elevation, slope, material mask, noise or other accepted surface selectors) without showing cave-only classes.

## 5. Displacement Influence and export calculation

The displacement influence is a scalar field/layer, not a colour fill and not a substitute for the Photoshop-style paint layers.

- Painting/filling this layer modifies only scalar displacement influence. It must not write albedo, RGB colour, surface material weights or cave assignment records.
- Keep it hidden by default while retaining its data.
- The live preview may visualise the influence independently.
- On cave export, combine the highest/outermost valid SDF surface-height sample in each output column with the painted displacement influence according to explicit contribution controls. The highest SDF value/surface selection must be deterministic and tested; do not average arbitrary SDF samples or select a lower internal wall by accident.
- Derive the final height from the selected SDF height plus scalar influence using documented units, scale, clamping and normal derivation. Preserve the editable SDF and influence field; export is a non-destructive derivative.
- This replaces the earlier instruction to treat the displacement detail as a separate cave-only paint window or to fold it into ordinary RGB layer operations.

The current CaveSystem.deriveCaveExportMaps() already scans the SDF vertically and combines an SDF height influence with a scalar displacement-detail field. Reuse and generalise this deterministic logic rather than inventing a second unrelated formula. The current influence is cave-specific and must be integrated with the shared layer architecture.

## 6. Keep these separate from the shared layer stack

- Material Mixer: contextual operation window described above; not a layer.
- Fill: in this layer/material workflow, Fill means **Displacement Influence Fill only**. Do not implement or present a gallery-texture Material Fill / Texture Fill Bucket as this tool's Fill operation. Existing TextureFillBucket source/UI is legacy and must be reviewed/removed or repurposed so it cannot contradict this contract.
- Terrain Height/SDF geometry: authoritative geometry data, not Photoshop paint layers.
- Paths, roads, rivers, bridge structures and tunnel source splines: separate editable path/construction data.
- Water Surface/Ocean Modifier: separate surface/modifier data.
- Perimeter/depth-base geometry: export-only derived geometry, not a paint layer.
- Procedural Sand-to-Clay substrate: protected base beneath cave colour coverage, not an ordinary user paint layer.

Name the action **Displacement Influence Fill** (or **Fill Influence**) and show its scalar-only effect clearly. Do not reuse the old Material Fill gallery-bucket label for it.

## 7. Verified current source versus unfinished work

Current source observations at main commit c2cf381e20bb5086b7b64344c970328f9c0a4386:
- src/engine/types.ts has TextureMixerLayer[] for surface materials and a separate CaveColourLayer[], surfaceAssignments[] and displacementDetail in CaveDocumentData.
- src/components/RightInspector.tsx renders a Surface Material Layers accordion and surface-only Mixer controls; the Volumetric workspace separately renders Cave Surface Material Mixer, Cave Colour Layers and Displacement Detail.
- The active surface layer selection defaults to the first mixerLayers record. The Mixer has no Surface/Cave target dropdown and cannot automatically resolve the active Cave layer.
- src/engine/CaveSystem.ts already contains cave colour compositing, a scalar displacement-detail stamp function and highest-SDF-height + detail combination for derived export maps.
- The source therefore has useful foundations, but the shared Photoshop-style layer manager and single contextual Mixer have not been implemented.

## 8. Required implementation sequence

1. Define a typed shared layer envelope with id, name, visible, locked, opacity, blend mode, order, target domain, target owner ID, layer kind, mask/source reference and versioned payload reference.
2. Preserve existing project compatibility: migrate textureMixerLayers and caveData.colourLayers into the shared layer model without losing IDs, order, visibility, opacity, material IDs, blend settings, seeds, masks or paint bytes. Keep domain-specific payloads and serializers.
3. Create one Photoshop-style layer panel component reused by Surface and Cave workspaces; support add, select, rename, visibility, lock, duplicate, delete, reorder, merge and undo. Add type/target badges, thumbnails, per-layer expand/collapse, independent panel scrolling and selected-row feedback.
4. Move the scalar Displacement Influence entry into this same layer manager as a special non-RGB layer; keep it hidden by default and do not allow ordinary colour merge/delete to destroy it.
5. Replace the separate cave mixer panel and surface mixer block with one contextual Mixer window gated by the active Mixer tool.
6. Implement automatic Target dropdown resolution and explicit target validation exactly as §3. Surface fallback is the topmost Surface layer; Cave requires the active/selected Cave layer.
7. Move the seven Cave Surface Assignment controls into the Cave target section of that same Mixer window. Preserve viewport pick override and per-class data; do not render them as a separate layer accordion.
8. Route Mixer edits to the selected target layer only. Add locked/hidden/invalid target guards, undo/redo, save/reopen tests and pointer-routing tests.
9. Reuse the current highest-SDF-height + scalar influence calculation for export; expose live preview and contribution controls in the right target context.
10. Update browser/native shared project schema, migration tests, parity fixtures and handover. Do not mark the refactor complete from UI-only work.

## 9. Acceptance tests

- Surface and Cave layers appear in the same Photoshop-style component with consistent operations and no duplicate layer windows.
- Switching target context selects the correct domain without corrupting the other domain's payload.
- Mixer is visible only while its tool is active and contains exactly the Surface/Cave target dropdown.
- Cave active layer auto-selects Cave; otherwise Surface is selected. Surface Fill always targets the topmost Surface layer, regardless of lower selected Surface layers.
- Cave surface classification and direct-pick override exist only inside the Cave target section of the shared Mixer.
- No Cave Surface Assignment appears as a separate layer or separate permanent mixer workspace.
- Displacement Influence Fill modifies scalar influence only; no RGB/material weights change.
- Displacement Influence is hidden by default, independently undoable and survives colour-layer merge/reorder/delete.
- Highest valid SDF surface level + displacement influence yields deterministic export height/normal output.
- Existing projects migrate and round-trip without lost paint, material IDs, visibility, ordering, seeds or references.
