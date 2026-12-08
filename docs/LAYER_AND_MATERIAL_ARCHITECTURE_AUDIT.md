# Shared Layer Workspace and Material Mixer Architecture Audit

**Updated:** 2026-12-08  
**Authority:** docs/MATERIAL_MIXER_AND_PAINT_WORKFLOW.md and Decision D-032.  
**Status:** Owner-approved architecture; browser implementation is partial; native implementation is pending. This audit supersedes prior descriptions of scalar-only Displacement Influence Fill and topmost-Surface Mixer routing.

## 1. Product architecture

Landscaper 3D has one shared Photoshop-style Surface/Cave layer manager, separate Manual Paint and Material Mixer tools, and independent layer properties.

| Concept | Meaning | Affects |
|---|---|---|
| Manual Paint | User-directed brush strokes | Active layer manual-paint payload |
| Material Mixer | Procedural gallery-texture mix and auto-tile | Active layer Mixer recipe/result |
| Opacity | Visual layer contribution | Colour/material composite |
| Layer Fill | Grayscale displacement contribution of one layer | One final combined displacement result |
| Layer Blend Mode | Photoshop-style visible compositing | Compatible layers in one domain |
| Material Source Mix | Blending gallery textures inside one recipe | Active layer material recipe |
| Cave Opening Blend | Cave-mouth transition | Derived geometry/material boundary |

Never describe Material Mixer as a paint brush, Layer Fill as a bucket, or Cave Opening Blend as a layer merge.

## 2. One shared Surface/Cave layer workspace

Surface material/paint layers and Cave colour/paint layers appear in one shared component. It may filter by All, Surface or Cave, but there must never be two competing layer windows. Each row shows a readable domain label plus an accessible icon/badge. Example colours are Surface green and Cave purple, but text and icon are required because colour alone is insufficient.

Common operations: select/activate, add, rename, visibility, lock, duplicate, delete, reorder, masks, Opacity, Layer Blend Mode, Layer Fill where grayscale displacement exists, compatible merge/flatten, undo and redo.

The panel shares interaction patterns, not payload ownership:
- Surface payloads retain terrain/world/heightfield coordinates, surface material weights and source references.
- Cave payloads retain Cave owner ID, SDF surface/projection data, cave-local coordinates and Cave metadata.
- Protected Cave Sand-to-Clay remains below transparent Cave paint and is not deletable as an ordinary paint layer.
- Preserve any existing Cave displacement-detail source as migrated grayscale data; it is not a separate Fill brush.

### Domain-safe layer blend and flatten

- Surface may blend/merge/flatten only with compatible Surface layers.
- Cave may blend/merge/flatten only with compatible Cave layers belonging to the same Cave owner.
- Surface↔Cave merge/flatten is always rejected before any mutation.
- Cross-owner Cave flatten/merge is also rejected unless a future explicit compatible conversion is specified and approved.
- A mixed-domain selection must not be silently filtered, converted or partially processed.
- Flattening within a domain produces one domain-correct result and preserves ownership, source IDs, history/undo and save/reopen behavior.

## 3. Independent layer properties

### Opacity
Opacity controls how much of the layer's visible material/colour composite appears in the rendered layer composite. It is not a displacement slider.

### Layer Fill
Layer Fill is a per-layer property for a layer with grayscale displacement content/source:
- 0% means no displacement contribution from that layer.
- 100% means full configured displacement contribution.
- Intermediate values scale that layer's contribution.
- All eligible grayscale sources across layers combine into one final deterministic displacement result.
- Define units, composition order/normalisation, clamping, numerical stability and normal derivation. Do not export one displacement surface for each source layer.
- Changing Layer Fill must not change visual Opacity, paint coverage, Mixer source weights or layer visibility.
- Do not expose Layer Fill as a painting brush, scalar fill operation, pixel bucket or a new type of layer.

### Layer Blend Mode
Layer Blend Mode controls visible compositing between compatible layers beneath it. It is separate from the Material Source Mix rules inside one active layer's Mixer recipe. Its operation does not rewrite source grayscale data.

## 4. Material Mixer applies to the selected active layer

Material Mixer appears in a contextual inspector/flyout only while the Mixer tool is active. It operates directly on the selected active row. It does not create another visible layer and has no implicit topmost-layer fallback.

The Mixer:
- selects one or more material textures/PBR packs from the shared gallery;
- creates/edits a recipe owned by the selected layer;
- automatically tiles/distributes those sources across the active target;
- uses seam-aware anti-repetition and world-space/triplanar mapping;
- mixes source materials according to their masks and weights;
- previews the complete output live;
- applies as one undoable update to the active layer or cancels to the previous state;
- preserves source texture references and allows recipe editing after Apply.

### Surface masks
Support slope/surface-normal angle, world elevation/altitude, applicable painted material weight channels and deterministic world noise. Provide range/band thresholds, transition softness/feathering, influence/weight, invert/enable where relevant, and preview.

### Cave masks
Support SDF normals/orientation/slope, Cave floor/wall/ceiling/overhang/entrance/tunnel/exterior classes, curvature/overhang, local elevation where meaningful, entrance/distance masks and direct viewport pick override. Hide/disable Surface-only selectors where their inputs are not meaningful.

### Tiling and reproducibility
Use stable world-space/triplanar mapping across flat, sloped, vertical, overhanging and Cave surfaces. Use seeded position/offset, rotation, scale and colour variation with neighbour-aware seam suppression. Identical source IDs, geometry, settings and seed must produce identical CPU-reference and renderer results. Never use per-frame randomness or mutate source gallery files.

## 5. Separate Manual Paint and Mixer UI/input

The current navigation pain comes from unclear distinction between deliberate brush painting and automatic texture mixing. Separate the tool inspectors and input commands:
- Manual Paint shows brush radius/strength/falloff, selected paint channel/material, mask/stamp/tile and stroke actions.
- Material Mixer shows selected-layer target, gallery sources, internal recipe, auto-tiling, source mix, masks, seeds/anti-repeat, preview, Apply and Cancel.
- The shared layer manager remains accessible in both modes.
- Mixer pointer movement must never dispatch a paint stroke. Manual Paint must never change Mixer recipe settings.
- A dirty Mixer preview must require Apply/Cancel before changing tools or targets.

The legacy TextureFillBucket is not the new Mixer and not Layer Fill. Retain it only if a separately named region-bucket use case is still intentionally supported. Audit old project compatibility before removing exposed UI or code.

## 6. Cave–Landscape Opening Blend

Create a dedicated, non-destructive transition at Cave mouths. Evaluate opening distance, Surface/Cave normals, curvature/overhang, slope and height difference, opening geometry/SDF, and material/texture continuity. Expose blend distance and smoothness/curve, preview and reset.

Preserve the original Cave SDF and Surface terrain. Do not close the opening, erase an overhang, collapse a wall, create colour halos or use simple blur as a substitute for geometry-aware blending. Do not merge Surface and Cave layer stacks. Make the result deterministic, undoable, recomputable across chunks and stable with multiple nearby openings.

## 7. Current source audit — main commit 627e45305cc8f7587ba648de75a08e17491e8eb7

This is a source inventory, not evidence that the full design is implemented:
- **src/engine/types.ts:** MaterialTool includes mixer, texture-fill and fill. TextureMixerLayer carries material ID, mask source, blend mode, opacity, height influence, world scale, random amount, offsets, rotation, scale/colour variation and seed state. Complete shared domain-aware layer/recipe/Fill types are not present.
- **src/engine/TextureMixer.ts:** deterministic CPU mixer supports weight-channel, slope, height and noise masks, seeded world-space anti-tiling and composite map bake. These are useful foundations.
- **src/components/RightInspector.tsx:** selected Surface Mixer record shows blend mode, mask source, mix strength/opacity and height influence. Surface layers are displayed in Materials workspace. Legacy Material Fill (Bucket) controls remain. Separate Cave surface assignments, Cave colour layers and displacement-detail controls remain under Volumetric workspace.
- **src/App.tsx:** Mixer edits update the selected Surface TextureMixerLayer; gallery selection assigns PBR pack to that record; composite bake exports separate non-destructive map files. A unified Surface/Cave selected-layer Mixer Apply/Cancel workflow was not verified.
- **src/engine/CaveSystem.ts:** Cave colour compositing/merge, scalar displacement-detail stamping and highest valid SDF surface-height plus detail combination exist as Cave-specific foundations. They do not prove unified per-layer Layer Fill.

Still pending/partial: shared layer component and lossless migration; active Cave Mixer; exact selected-layer application for both domains; multi-source recipe; seamless auto-tile preview/Apply/Cancel; Manual Paint/Mixer input isolation; per-layer displacement Fill; independent Layer Blend; compatible-only flattening; Cave–Landscape Opening Blend; both volcanic pin types. Native Windows parity is separately pending.

Reinspect current source before coding. Do not reuse this dated audit as a substitute for verifying current files.

## 8. Required implementation order

1. Audit schema, history, serializers, project persistence, rendering and current input routing.
2. Define versioned shared layer envelope: stable ID, name, domain, owner ID, payload kind, manual-paint data, Mixer recipe, optional grayscale displacement source, visibility, lock, Opacity, Layer Fill, Layer Blend Mode, masks and stack order.
3. Migrate Surface TextureMixerLayer, Cave CaveColourLayer, Sand-to-Clay and Cave displacement-detail data without losing IDs, paint bytes, mask/seed/texture refs, owner, opacity, visibility or order. Preserve old readers.
4. Build one domain-aware layer component and explicit active selection.
5. Separate Manual Paint and Mixer inspectors, tool descriptors, commands and pointer routing.
6. Make Mixer gallery entries part of active layer recipe; implement deterministic auto-tiling and seam reduction.
7. Implement Surface slope/elevation/weight/noise and Cave SDF/classification/curvature/entrance masks with CPU reference tests.
8. Implement live preview, Apply/Cancel, undo and persistence.
9. Implement independent Opacity, per-layer Fill and Layer Blend Mode. Combine eligible grayscale sources into one deterministic displacement result.
10. Implement same-domain layer blend/flatten; reject Surface/Cave and incompatible Cave-owner operations before mutation.
11. Implement Cave–Landscape Opening Blend as a separate geometry/material transition.
12. Verify deterministic CPU fixtures, browser viewport visuals, save/reopen, undo/redo and migrations. Then implement native parity.

## 9. Acceptance checklist

- [ ] One shared layer manager displays Surface and Cave rows with text/icon/domain badge.
- [ ] Selected active row is always the exact Material Mixer target.
- [ ] Mixer never falls back to topmost Surface or first array item.
- [ ] Manual Paint has independent input and payload; Mixer pointer movement does not paint.
- [ ] Mixer selects gallery sources, auto-tiles/mixes active layer and previews live.
- [ ] Apply is one undoable active-layer edit; Cancel restores the prior state.
- [ ] Slope/altitude masks are deterministic and previewable; Cave SDF/class masks work.
- [ ] Internal source recipes do not appear as extra user layers.
- [ ] Opacity and Layer Fill are independent; Layer Fill scales only grayscale displacement contribution.
- [ ] All eligible grayscale sources combine into one final displacement result.
- [ ] Surface-only and Cave-owner-only layer blend/flatten work; cross-domain merges are rejected.
- [ ] Cave–Landscape Opening Blend preserves SDF geometry and does not merge layer domains.
- [ ] Save/reopen, undo/redo, migration, locked/hidden-target and export tests pass.

Related specifications: docs/MATERIAL_MIXER_AND_PAINT_WORKFLOW.md, docs/TEXTURE_LIBRARY_AND_MIXER.md, docs/VOLCANIC_FEATURE_PINS.md.
