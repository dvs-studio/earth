# Landscaper 3D — Vegetation Distribution and Layer Specification

**Status:** **ACTIVE CURRENT DEVELOPMENT SCOPE** (owner reconfirmed 2026-12-08). Procedural vegetation cards, flowering cards, GLB alternatives, whole-field distribution, manual spray scatter, per-layer Particle System controls and grouped export are active work. Only the separate card-template authoring/editor technology remains **ON HOLD** pending owner input.  
**Scope boundary:** The procedural grass-card editor and its template-authoring/generation technology remain separately **DEFERRED / ON HOLD** pending owner input.

## 1. Two grass distribution workflows

### A. Whole-field distribution
Fill the selected landscape or region with instances of a reusable vegetation source. Support both procedural vegetation assets (when their editor is authorised and defined) and alternative GLB vegetation models.

Controls:
- Target count and/or density with explicit units and area semantics.
- Positive clumping to increase local clustering.
- Negative/inverse clumping to produce more even spacing or repulsion.
- Position/offset jitter, deterministic seed and repeatable regenerate.
- Per-instance scale and rotation variation.
- For GLB vegetation alternatives, restrict per-instance variation to **position, scale and rotation jitter**; do not expose procedural card deformation/weight controls for GLB sources.
- Exclusion brush/mask to prevent generation or remove evaluated instances in selected areas.
- Preview, commit and undoable edits.

Clearly distinguish exact count from target density. If exact count is requested, redistribute eligible instances into the remaining allowed area after exclusions; otherwise label it target density.

### B. Manual spray scatter / placement
Behave like the existing rock/GLB scatter workflow:
- Paint/spray reusable grass or vegetation assets along a stroke; support individual placement where the placement model permits.
- Reuse shared brush masks and applicable slope/elevation constraints.
- Apply position, scale and rotation jitter with deterministic stroke seeds.
- Keep manually sprayed/placed content independent from whole-field distribution layers.
- After brush input ends, wait for an **idle grouping delay of 10 seconds by default** before consolidating the completed spray stroke into its own particle/layer group. Make this delay configurable in Settings or the scatter tool.
- Before the delay expires, allow continued brushing to extend/reset the pending group. Show a clear pending/settling state.
- Once grouped, the layer remains editable: density can be increased/decreased where supported, and the layer can be hidden, previewed, selected and managed without deleting its source asset.
- Explicit user action may force immediate grouping/commit; undo must restore the pre-group stroke state.

## 2. Layer and Particle System windows
- Every whole-field grass/vegetation distribution layer owns its own Particle System window.
- Every manually sprayed or individually placed vegetation set owns its own layer/window; each completed spray stroke is consolidated after the configured idle delay.
- Organise layer types into collapsible accordion groups (for example Procedural Vegetation, GLB Vegetation, Manual Spray and Whole-Field Distribution).
- Each layer supports visibility, preview, selection, rename, reorder within valid groups, duplicate where safe and undoable removal.
- Hiding suppresses rendering without deleting distribution definition, seed, exclusion data or instance records.
- Preview is non-destructive and visibly distinguished from committed state.
- Save/reopen preserves parameters, seed, exclusions, transforms, source asset IDs, pending grouping state where applicable and layer order.

## 3. Instancing and memory model
Instances reference shared source mesh/material/texture assets plus compact per-instance data (transform, scale, rotation, seed/variation and required flags). Do not clone full mesh or texture payloads per placement.

Do not describe instances as consuming zero memory: transforms, metadata, GPU buffers, spatial indices and caches consume memory. Use bounded buffers, chunk/region partitioning, frustum/distance culling, LOD, batching, visibility filtering and diagnostics. Hiding avoids rendering; cache reclamation must not destroy editable project data.

## 4. Vegetation export grouping
On export, group vegetation instances by **source vegetation type only**:
1. GLB vegetation instance type (group compatible instances by their referenced GLB source type).
2. Procedural vegetation type (group compatible instances by their procedural source type).

Do not create a separate export group for every individual instance or mix GLB and procedural vegetation into one type group. Preserve per-instance transforms and required variation data inside each type group.

## 5. Deferred editor boundary
The main procedural grass-card editor and its template-authoring/generation technology remain **DEFERRED / ON HOLD** pending owner input. Do not invent or implement its workflow, template format or generator. This is separate from the future distribution requirements above.

## 6. Future-phase acceptance tests
1. Whole-field distribution fills eligible regions and respects target count/density.
2. Positive clumping produces clustered results; inverse clumping produces more even spacing.
3. Position, scale and rotation jitter are deterministic for a fixed seed.
4. GLB vegetation exposes only position/scale/rotation jitter, not procedural card controls.
5. Exclusion prevents/removes placements only in marked regions and is undoable.
6. Whole-field and manual spray layers have independent Particle System/layer windows.
7. A spray stroke consolidates after 10 seconds of configurable idle time; continued input resets the timer.
8. Grouped spray layers remain density-adjustable, hideable and previewable.
9. Accordion groups collapse/expand without losing state.
10. Save/reopen restores parameters, seeds, masks, layer order and instances.
11. Export groups GLB and procedural vegetation separately by source type.
12. Diagnostics account for instance data and shared assets; culling/LOD reduce rendered work.
