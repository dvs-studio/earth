# Vegetation Cards, Distribution and Particle Layers — Landscaper 3D

**Status:** ACTIVE implementation scope (owner reconfirmed 2026-12-08). The procedural grass/flower card generator, runtime distribution systems, manual spray workflow and GLB vegetation alternatives all proceed. No part of this previously supplied card-system brief remains deferred.

## 1. Purpose and rendering constraints

Replace the existing assumption that grass must be represented by imported GLB meshes with a transparent PNG-card authoring and instanced vegetation system. Retain imported GLB vegetation as an alternative source type for trees, shrubs and other suitable models.

- Browser renderer: WebGL 2 first.
- Native target: Direct3D 11; retain compatibility-minded shader/data design for D3D9 constraints where practical, without creating a D3D9 runtime backend requirement.
- No physics engine.
- No node-based shader graph.
- Use deterministic CPU-side generation and compact per-instance data; render with GPU instancing/batching.
- Vegetation preview, hiding and LOD must not duplicate source textures or full geometry per instance.

## 2. PNG card inputs and authoring window

Provide two explicit PNG image input dialogs:
1. Grass Blade / Tuft PNG — transparent RGBA source for blade/tuft shapes.
2. Flower Blossom / Petal PNG — transparent RGBA source for blossoms/petals.

Each picker must validate PNG dimensions, alpha channel, colour mode and file size. Display a live alpha preview against both light and dark checker/background options. Show invalid/opaque-background warnings and allow crop/fit/rotation inside the card bounds without destructively altering the original.

The procedural authoring window combines these inputs into a reusable 1 m vegetation grouping/template. It must include:
- grid/card layout and blade/tuft count;
- weight/density distribution;
- rotation and directional variation;
- height/width variation and lean;
- clump radius and grouping;
- grass-to-flower proportion and blossom placement;
- colour/season variation where the source permits;
- alpha threshold/softness and mip-safe edge padding/dilation;
- deterministic seed, reroll and seed lock;
- preview of a single card, crossed-card unit group and terrain-scale placement.

Compile the authored card set into a 1-unit grouped vegetation item with a stable source ID and reusable transparent texture references. Do not bake background colour or scene shadows into the alpha cards. Keep source PNGs and generation parameters recoverable.

## 3. Two distribution workflows

### A. Whole-field distribution

Fill the chosen landscape or selection with instances of a reusable procedural grass/flower group or a GLB vegetation source. Controls:
- exact target count or target density with explicit units/area semantics;
- positive clumping and negative/inverse clumping for more even spacing/repulsion;
- deterministic seed and regenerate;
- random position, scale and rotation;
- exclusion brush/mask and non-destructive preview;
- region constraints such as slope/elevation where applicable;
- density adjustment after creation.

Distinguish exact count from target density. When exclusions are added to an exact-count field, redistribute eligible instances only within the remaining valid area.

### B. Manual spray scatter and individual placement

Reuse the familiar rock/GLB spray interaction:
- spray selected procedural grass/flower groups or GLB vegetation along a brush stroke;
- support individual placement where appropriate;
- use shared brush alpha masks and slope/elevation constraints;
- deterministic per-stroke seed plus position/scale/rotation jitter;
- manual sets remain separate from whole-field layers.

After spray input ends, wait for a configurable idle delay of 10 seconds by default before consolidating the completed stroke into its own particle/layer group. Continued brushing resets the timer. Show pending/settling state. Provide explicit Force Group/Commit and undo support. Each completed spray stroke becomes its own editable layer/window rather than merging into an unrelated field layer.

## 4. Particle System windows and layer organization

Each whole-field distribution and each manually sprayed/placed set owns its own collapsible Particle System window. Use accordion groups such as Procedural Grass & Flowers, GLB Vegetation, Whole-Field Distribution and Manual Spray/Placement.

Every layer supports:
- visibility eye and independent preview;
- name, select, collapse/expand, reorder within valid groups, duplicate where safe and undoable delete;
- density/count controls and regenerate where meaningful;
- source/type badge and stable source ID;
- edit source settings without losing placed instance transforms.

Hidden means not rendered; it does not delete the layer, source asset, seed, mask or instance records. Preview is non-destructive and visibly distinguished from committed content.

## 5. Instancing, memory and device performance

Instances reference shared source card textures or GLB mesh/material assets and store only compact transforms, variation and flags. Do not claim zero memory use: instance arrays, GPU buffers, spatial indices, LODs and caches consume memory.

Use instanced draws, spatial chunking, frustum/distance culling, LOD and density budgets. Avoid rebuilding unchanged buffers. Release unused GPU cache entries without destroying editable project data. Expose useful instance/source memory diagnostics. Keep WebGL 2 fallbacks robust and port the same source/instance semantics to D3D11.

## 6. GLB vegetation alternative and export grouping

Imported GLB models remain valid vegetation sources. For GLB instances expose only:
- position/offset jitter;
- scale jitter;
- rotation/yaw jitter.

Do not expose procedural card deformation, blade/tuft layout or blossom parameters for GLB sources.

Export groups instances by source vegetation type only:
1. Each compatible GLB source type in its own group.
2. Each procedural card/template type in its own group.

Do not create a separate export group per instance and do not mix GLB and procedural-card sources into one group. Preserve per-instance transforms and the source manifest references needed for stable project reopen.

## 7. Verified current implementation gap

The audited main source contains basic rule-based scatter, scatter instances and grass material-weight calculations. It includes a grass-clump brush-mask asset and grass-fibre brush tile, but no evidence was found for the PNG blade/blossom authoring dialog, 1-unit card-group compiler, whole-field particle layers, manual spray 10-second grouping or source-type vegetation export pipeline. The task is therefore active and not implemented; existing grass weights/assets are not evidence that the procedural vegetation system exists.

## 8. Implementation sequence

1. Add versioned procedural vegetation source/template types and manifest IDs.
2. Implement the two PNG input dialogs, alpha validation/preview and 1-unit grouped-card authoring.
3. Implement deterministic card composition and CPU reference tests.
4. Add WebGL2 instanced card rendering with alpha/mip handling and D3D11-compatible data contract.
5. Implement whole-field distribution, count/density, clumping, jitter and exclusion masks.
6. Implement manual spray and per-stroke 10-second idle grouping with cancel/reset/force-commit.
7. Add a reusable Particle System inspector window per distribution/manual set and collapsible layer categories.
8. Add GLB alternative source selection with only position/scale/rotation jitter.
9. Implement source-type export grouping and round-trip save/reopen.
10. Profile instancing, visibility, memory and low-end fallbacks; bring native parity forward after browser reference tests.

## 9. Acceptance tests

- PNG pickers accept valid transparent RGBA inputs and reject/flag invalid alpha/dimensions safely.
- Alpha preview matches actual render and works on light/dark backgrounds.
- Fixed card inputs and seed produce identical 1-unit card groups.
- Whole-field positive versus inverse clumping produces distinguishable repeatable distributions.
- Exclusion brush is respected and undoable.
- Manual spray consolidates after 10 seconds idle; continued input resets the timer; force-group is undoable.
- Each distribution/manual group has its own collapsible Particle System window and layer visibility.
- Hide/preview/density edits do not delete sources or duplicate full textures per instance.
- GLB variations expose only position/scale/rotation jitter.
- Export groups by source type, preserves transforms, and save/reopen preserves all parameters and instance sets.
