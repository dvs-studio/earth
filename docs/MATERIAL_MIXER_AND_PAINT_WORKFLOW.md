# Material Mixer, Manual Painting and Shared Layer Workflow

**Status:** Accepted owner direction, 2026-12-08. This is the controlling specification for Manual Paint, procedural Material Mixer, Layer Fill, Layer Blending, Surface/Cave domain safety and Cave–Landscape opening transitions. It supersedes earlier instructions that treated Fill as a separate scalar brush/tool, routed Surface Mixer operations to the topmost layer, or prohibited gallery-texture auto-fill.

## 1. The three layer-related activities

Landscaper 3D has three distinct activities. Keep their UI, names, data, input routing and undo commands separate.

### A. Manual Paint

Manual Paint is the deliberate brush workflow. The user chooses a brush, mask/stamp/tile, radius, strength, falloff and painting channel, then makes pointer, pen or touch strokes. Each stroke writes to the manual-paint payload of the currently selected active layer.

Manual Paint must not launch procedural auto-fill, select a gallery material implicitly, modify a Mixer recipe, change slope/elevation rules, or modify Layer Fill. The Manual Paint inspector should show brush and stroke controls only.

### B. Material Mixer — procedural material mix and auto-tile

Material Mixer is an automatic procedural material-authoring operation. The user selects one or more gallery textures/PBR material packs. The Mixer automatically tiles and distributes those sources over the selected active layer, blends them using per-source settings and terrain/cave masks, and previews the result in the viewport.

It operates **directly on the selected active layer**. It is not a layer, does not create another visible layer, and must not silently route to the first or topmost Surface layer. The selected layer in the shared layer manager is the target. Display that layer's exact name, Surface/Cave domain, owner and lock state in the Mixer panel. If the selected layer is missing, locked, deleted, incompatible or otherwise unavailable, disable Apply and explain why. Never fall back to another layer.

The operation is a procedural fill of material content over the target layer, not a contiguous pixel bucket, not a brush stroke, not a painted weight stroke and not a displacement fill tool. Use the explicit action name **Apply Mix to Active Layer**. Avoid calling the action merely “Fill”, because Layer Fill has the separate meaning in §1C.

The user must see the mixed appearance before committing:
- parameter and source changes update a live viewport preview;
- Apply commits the result/recipe to the same active layer as one undoable operation;
- Cancel restores the exact pre-preview state;
- switching tools or changing the target while preview is dirty requires an explicit Apply or Cancel decision;
- applying does not flatten the complete layer stack or rewrite source gallery files.

### C. Layer Fill — grayscale displacement contribution

**Layer Fill** is a Photoshop-style property on each layer that has applicable grayscale displacement information. It controls how much of that layer's grayscale displacement contributes to the final combined displacement.

- 0%: the layer contributes no displacement.
- 100%: the layer's grayscale displacement contributes at full configured strength.
- Intermediate values scale that layer's displacement contribution.
- All applicable grayscale displacement sources across eligible layers combine into **one final displacement result**. Do not export one independent displacement surface per layer.
- Use deterministic, documented composition rules, units, clamping and normal derivation. Prevent accidental double-counting or unbounded accumulation.
- Layer Fill changes displacement contribution only. It does not change visual/material Opacity, paint coverage, Mixer source weights or layer visibility.
- If a layer has no displacement source, disable the control or display “No displacement source”; do not invent grayscale content.

Layer Fill is not a separate brush, flood-fill algorithm, pixel bucket, RGB fill, scalar paint tool or gallery-texture operation. Existing Cave scalar displacement-detail data may be migrated as a typed grayscale displacement payload, but it does not change the meaning of the per-layer Fill slider.

## 2. Shared Photoshop-style Surface/Cave layer manager

Surface and Cave layers appear in one shared layer-management component/window. Do not keep separate competing Surface and Cave layer windows. Each row must show a readable domain label and accessible icon/badge. Example accents may be green for Surface and purple for Cave, but text/icon identity is mandatory; colour alone is insufficient.

The same layer manager provides common operations:
- select/activate, add, rename, show/hide, lock/unlock;
- duplicate, delete, reorder, mask;
- Opacity, Layer Fill where grayscale displacement is available, and Layer Blend Mode;
- compatible merge/flatten, undo and redo.

The UI is shared; the data is not interchangeable:
- Surface material/paint payloads remain associated with Surface terrain coordinates, material weights and world/heightfield sampling.
- Cave payloads remain associated with their owning Cave, SDF surface/projection data, cave-local coordinates and Cave metadata.
- Every Cave layer has an explicit owning Cave ID.
- The protected Cave Sand-to-Clay substrate remains underneath transparent Cave paint. It is not an ordinary deletable paint layer.

### Strict domain-safe blending and flattening

- Surface layers may blend, merge or flatten only with compatible Surface layers.
- Cave layers may blend, merge or flatten only with compatible Cave layers belonging to the same Cave owner.
- Surface must never merge or flatten into Cave; Cave must never merge or flatten into Surface.
- If a selection contains incompatible domains or Cave owners, reject the operation before mutation and explain why. Do not silently drop layers, convert payloads, or merge only a subset.
- Flattening within Surface produces one Surface result. Flattening within one Cave owner produces one Cave result. Preserve domain identity, owner ID, material/source references, displacement result, history/undo and project serialization.

### Opacity, Layer Fill and Layer Blend are independent

- **Opacity** controls how visibly a layer's colour/material composite contributes to the rendered result.
- **Layer Fill** controls how much that layer's grayscale displacement contributes to the one final combined displacement result.
- **Layer Blend Mode** controls how the visible output composites with compatible layers beneath it in the same domain.
- **Material Source Mix** controls blending between the gallery material sources inside one active layer's Mixer recipe.
- **Cave Opening Blend** controls the separate Cave-mouth transition described in §6.

Changing Opacity must not alter grayscale displacement contribution. Changing Layer Fill must not fade visible colour/material. Changing Layer Blend Mode must not rewrite source grayscale. Changing source mix must not change the layer's domain or silently flatten other layers.

## 3. Material Mixer target, sources and procedural masks

Material Mixer appears in a contextual inspector/flyout only while the Mixer tool is active. The shared layer manager remains available for selecting the target.

### Active target resolution

1. Read the selected active row from the shared layer manager.
2. Resolve its domain and owner (Surface or a specific Cave).
3. Display that exact row as the Mixer target.
4. Update the target immediately when the user explicitly selects another row.
5. Reject missing, locked, incompatible or stale targets. Never use an implicit topmost/first-layer fallback.
6. Keep Mixer recipe changes scoped to that active layer and preserve that layer's ID.

### Gallery sources and recipe structure

- Select one or multiple gallery textures/PBR packs.
- Each source entry stores a stable material/asset ID, enabled state, contribution/mix weight, source blend rule, mask/condition settings and deterministic variation configuration.
- Source entries belong to the selected layer's Mixer recipe; they are not extra visible Photoshop layers or a second persistent layer stack.
- Gallery selection edits the active layer's recipe. It must not accidentally overwrite an unrelated row or create a new user layer unless the user separately invokes Add Layer.
- Preserve the original gallery sources and references. Mixer operations must never mutate source images in the asset library.

### Automatic tiling and seam reduction

- Automatically tile the selected source textures across the whole applicable target layer/surface region.
- Use world-space/triplanar projection where applicable, with correct orientation across flat, sloped, vertical, overhanging and Cave surfaces.
- Add deterministic seed-driven offset, rotation, scale and colour variation.
- Use neighbour-aware blending/seam suppression to reduce obvious repeated tile boundaries and grid-like repetition.
- Avoid frame-time randomness. The same source IDs, transform, target geometry, settings and seed must generate the same output in the CPU reference, viewport renderer, saved project and export.
- Expose scale/repeat and variation controls at an understandable level; put technical details in a collapsible Advanced section.

### Surface masks — slope and altitude are first-class controls

Surface Mixer sources can be distributed through a combination of:
- **Slope:** derived from the sampled surface normal/slope angle. Provide min/max or band ranges and transition softness.
- **Altitude/Elevation:** based on world-space height in documented units, not an arbitrary screen-space value. Provide min/max or band ranges and transition softness.
- **Painted weight/material channel:** where the target supports it.
- **Procedural world noise:** deterministic seed-based variation.

For each source expose enable/invert as appropriate, range/threshold, blend/feather softness, source weight/influence and mask preview. The CPU reference and renderer must agree on normalisation and boundary behavior.

### Cave masks

Cave Mixer uses Cave-aware sampling, not an assumed flat Surface heightfield. Relevant mask inputs include SDF surface normals/orientation/slope, Cave surface classes (floor, side wall, ceiling, overhang underside, entrance/rim, tunnel interior and exterior where applicable), curvature/overhang cues, local/world elevation where meaningful, and entrance/distance masks. A viewport-picked surface region may refine or override automatic classification until cleared.

Controls that are not meaningful for the active domain must be hidden, disabled or clearly relabelled; do not pretend Surface painted-weight masks are valid for every Cave region.

## 4. Separate the UI and pointer-command paths

The navigation problem identified by the owner is that it is difficult to tell what is being manually painted and what is procedurally mixed. Solve this at the tool and input level, not merely by placing two sets of controls in one dense panel.

### Manual Paint mode
- Show brush radius, strength, falloff, mask/stamp/tile, channel, brush material and stroke-specific options.
- Pointer/pen/touch strokes write only to the active layer's manual-paint payload.
- Do not display the full automatic Mixer recipe as though it were part of a brush stroke.

### Material Mixer mode
- Show active target identity, gallery source selection, internal recipe entries, auto-tiling and seam-reduction controls, Surface slope/altitude masks or Cave-aware masks, source weights/blend, deterministic randomisation, live preview, Apply and Cancel.
- Do not show brush radius/strength as though those controls were used to paint the automatic full-layer material mixture.
- Mixer viewport movement may support target picking and preview navigation but must never dispatch the normal brush-paint command.
- Manual Paint must never mutate Mixer sources, auto-tile settings, slope/elevation thresholds or Layer Fill.

Keep the shared layer manager accessible in both modes. Use distinct tool names, icons, help cards, keyboard hints and status messages. When leaving a dirty Mixer preview, require Apply or Cancel; never discard preview changes silently.

The old contiguous/global TextureFillBucket is not the Material Mixer. Retain it only if a separate pixel/region-bucket workflow remains intentionally supported under a distinct name and distinct semantics. Otherwise retire its exposed UI only after auditing project compatibility and consumers. Never repurpose its RGB writes into Layer Fill.

## 5. Keep the three kinds of blending separate

1. **Material Source Mix:** gallery texture sources blended inside a single active layer's Mixer recipe.
2. **Layer Blend Mode:** Photoshop-style visual compositing between compatible layers inside one domain.
3. **Cave Opening Blend:** non-destructive transition between Cave geometry/material and surrounding Surface terrain near a cave mouth.

Avoid generic “Blend” labels without context. Use “Source Mix”, “Layer Blend Mode” and “Cave Opening Blend”.

## 6. Cave–Landscape automatic opening blend

Implement a dedicated non-destructive boundary-transition subsystem for cave mouths/openings. Preserve the actual Cave geometry; do not fake a blend by simply blurring the boundary or fusing Surface and Cave paint layers.

Evaluate a configurable transition band using:
- distance from the entrance/opening/rim;
- terrain and Cave surface normals/orientation;
- local curvature and overhang shape;
- local slope and height difference;
- opening geometry and nearby SDF samples;
- material/texture continuity and compatible mask values.

Expose blend distance, smoothness/curve, live preview and reset. The result must be deterministic, undoable and recomputable across chunk boundaries and multiple nearby openings. Do not close the cave mouth, thin the walls, erase overhangs, create a colour halo or change layer ownership. Keep the original heightfield, Cave SDF and source layers intact.

## 7. Source audit — browser implementation inspected at main commit 627e45305cc8f7587ba648de75a08e17491e8eb7

The following are source findings, not claims that the complete owner-approved design is implemented:

- **src/engine/types.ts:** MaterialTool includes mixer, texture-fill and fill; TextureMixerLayer stores material ID, source mask, blend mode, opacity, height influence, world scale, random amount, offsets, rotation, scale/colour variation and seed state. The type model does not yet express the complete shared domain-aware layer, separate paint payload, active Cave Mixer recipe and per-layer grayscale Fill contract.
- **src/engine/TextureMixer.ts:** deterministic CPU mixer already supports painted weight-channel, slope, height and deterministic noise masks, source blending, seeded world-space anti-tiling variation and composite map baking. These are useful foundations, not proof of full auto-fill onto active Surface/Cave layers.
- **src/components/RightInspector.tsx:** a selected Surface Mixer record exposes blend mode, mask source, Mix Strength/opacity and height influence. The Surface layer accordion appears in the Materials workspace. A legacy Material Fill (Bucket) panel remains. Separate Cave surface assignment, Cave colour layer and displacement-detail controls remain in the Volumetric workspace.
- **src/App.tsx:** Mixer changes are committed to the selected persistent Surface TextureMixerLayer; gallery selection assigns the chosen PBR pack to that record. Composite map baking creates non-destructive output files. This is not yet a unified Surface/Cave active-layer Apply/Cancel workflow.
- **src/engine/CaveSystem.ts:** Cave colour compositing/merge, a scalar displacement-detail stamp function and highest valid SDF surface-height plus detail combination exist as Cave-specific foundations. They have not yet been unified with per-layer Layer Fill across the shared layer model.
- **Still pending/partial:** one shared Surface/Cave layer manager, lossless versioned migration, exact active-layer Mixer targeting for both domains, internal multi-source recipe, seam-aware auto-tile live preview/Apply/Cancel, clean Manual Paint/Mixer input separation, unified per-layer Fill, independent Layer Blend and domain-safe flattening, Cave–Landscape opening blend and the two volcanic pin types.
- Browser source does not prove native Windows parity. Record native status separately.

Reinspect current source before implementation; do not treat this dated audit as a permanent substitute for code inspection.

## 8. Required coding sequence

1. Audit project schema, history commands, serializers, persistence, rendering and current paint input paths.
2. Define versioned shared layer types: stable ID, display name, domain, domain owner, payload kind, manual-paint payload, Mixer recipe/source records, optional grayscale displacement source, visibility, lock, Opacity, Layer Fill, Layer Blend Mode, masks and ordering.
3. Add lossless migration for Surface TextureMixerLayer, Cave CaveColourLayer, Sand-to-Clay substrate and Cave scalar displacement-detail data. Preserve old format readers. Do not drop IDs, paint bytes, material references, visibility, opacity, seeds, offsets, masks or owning Cave.
4. Build the shared layer component and domain-owner validation before removing legacy controls.
5. Split Manual Paint and Material Mixer inspectors, tool descriptors and pointer-command dispatch. Add tests proving mutual isolation.
6. Implement selected-active-layer Mixer source recipe and gallery binding. Reject stale, locked and missing targets.
7. Implement deterministic auto-tile and anti-repetition using a CPU reference first. Add Surface slope/altitude/weight/noise masks, followed by Cave SDF/classification/distance masks.
8. Add live preview, Apply/Cancel and undo/persistence. Apply commits only to the selected layer; Cancel restores byte-equivalent pre-preview payload/recipe.
9. Add independent Opacity, Layer Fill and Layer Blend Mode. Define the grayscale displacement composition rule and combine eligible source maps into one final output.
10. Add compatible-only layer blend/flatten with cross-domain and cross-Cave-owner rejection.
11. Implement Cave–Landscape Opening Blend as a separate derived geometry/material transition.
12. Verify deterministic CPU fixtures, browser viewport visuals, save/reopen, undo/redo and migration. Then implement native parity using the same semantic fixtures.

## 9. Required acceptance tests

### Manual Paint / Mixer isolation
- Manual Paint stroke modifies only the selected active layer's manual-paint data.
- Mixer preview movement does not create paint strokes or material-weight brush writes.
- Manual Paint does not change Mixer recipe sources, masks, randomisation or Layer Fill.
- Tool switching with an uncommitted Mixer preview prompts Apply or Cancel.

### Active-layer Material Mixer
- Selecting a Surface layer and opening Mixer identifies that exact layer and applies only to it.
- Selecting a Cave layer identifies that exact Cave layer and applies only to its owner/payload.
- Mixer never falls back to topmost Surface, first array element, stale selection or another domain.
- Gallery source selection changes the selected layer's internal Mixer recipe, not an unrelated layer or new visible layer.
- Multiple sources can be auto-tiled and mixed across the active target; recipe remains editable.
- Slope and altitude masks produce the expected deterministic distribution at the configured thresholds.
- Cave SDF/classification masks and viewport-pick overrides target the intended Cave faces.
- Auto-tile preview covers the target and reduces visible repetition/seams; equal seeds/settings produce equal output.
- Live preview is visible; Apply is one undoable active-layer operation; Cancel leaves layer data equivalent to its previous state.
- Composite material bake remains distinct from applying Mixer to active layer and from Bake Relief to Terrain.

### Layer Fill, Opacity and Layer Blend
- Opacity affects visible layer contribution only.
- Layer Fill 0% removes that layer's displacement effect; 100% uses its full configured contribution; intermediate values scale predictably.
- All eligible grayscale layer sources combine into one final displacement output with documented deterministic rules.
- Changing Layer Fill does not change visible opacity or paint coverage.
- Layer Blend Mode changes visual compositing only and does not rewrite source grayscale.
- Surface layers blend/flatten only with compatible Surface layers.
- Cave layers blend/flatten only with compatible layers in the same Cave owner.
- Cross-domain or cross-owner flatten/merge is rejected before mutation.
- Undo/redo, save/reopen and legacy migration preserve identity, order, owner and data.

### Cave Opening Blend
- Opening transition is adjustable, previewable and deterministic.
- Original SDF opening geometry, overhangs and walls remain valid.
- No Surface/Cave layer merge occurs; layer owners and payloads remain distinct.
- Multiple openings and chunk-boundary transitions remain stable.

### Volcanic pins
- The two pin types meet all acceptance requirements in docs/VOLCANIC_FEATURE_PINS.md.

## 10. Explicit prohibitions

- Do not implement Layer Fill as a separate brush, bucket or scalar-fill tool.
- Do not use “Displacement Influence Fill” as the only product Fill operation.
- Do not route Mixer to the topmost Surface layer when another layer is selected.
- Do not interpret Mixer as a paint brush or persistent layer.
- Do not keep the full Mixer recipe panel visible while Manual Paint is the active tool.
- Do not dispatch Manual Paint commands during Mixer preview/apply.
- Do not display Mixer source records as extra Photoshop layers.
- Do not merge Surface and Cave layers or flatten across domains/Cave owners.
- Do not modify source gallery images when applying a Mixer recipe.
- Do not claim implementation from documentation or static code alone.
