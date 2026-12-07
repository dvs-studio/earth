# Landscaper 3D — Vegetation Distribution and Layer Specification

**Status:** Accepted owner requirements; implementation and visual QA pending (2026-12-07).  
**Scope:** Distribution, instance placement, layer management and UI. This document does not specify the deferred grass-card editor or its template-authoring technology.

## 1. Two distinct grass distribution workflows

### A. Whole-field distribution
Fill the selected landscape or region with instances of a reusable grass asset/group. Controls:
- Target count and/or density, with clear units and landscape-area semantics.
- Positive clumping to increase local clustering.
- Negative/inverse clumping to produce more even spacing or repulsion; define its meaning clearly rather than treating a negative slider value ambiguously.
- Position/offset spread and deterministic seed.
- Per-instance scale and rotation variation.
- Preview, commit and repeatable regenerate/reroll.
- Exclusion brush/mask to prevent generation or remove evaluated instances in selected areas. Exclusion edits are undoable and must not erase the source asset or unrelated distribution settings.

Define whether count is exact or approximate when exclusion/clumping is active. If exact count is requested, redistribute eligible instances into the remaining allowed region; otherwise label it target density.

### B. Manual spray scatter / placement
Behave like the existing rock/GLB scatter workflow:
- Paint/spray reusable grass assets along a stroke.
- Support single placement where the scatter placement model permits.
- Reuse shared brush masks, slope/elevation constraints where applicable, scale/rotation variation and deterministic stroke seed.
- Provide erase/select/preview and undo/redo.
- Keep manually placed content independent from whole-field distribution layers.

## 2. Layer and Particle System windows
- Every grass distribution layer owns its own Particle System window, whether distribution is direct or indirect.
- Each manually sprayed or manually placed asset set owns a separate layer/window.
- Organise layer types into collapsible accordion groups (for example Grass Distribution Systems, Manual Scatter/Placement, Rocks, Trees/Shrubs and other asset categories).
- Each layer supports visibility, preview, selection, rename, reorder within valid groups, duplicate where safe and undoable removal.
- Hiding suppresses rendering without deleting distribution definition, seed, exclusion data or instance records.
- Preview is non-destructive and visibly distinguished from committed state.
- Save/reopen preserves parameters, seed, exclusions, transforms, source asset IDs and layer order.

## 3. Instancing and memory model
Instances reference shared source mesh/material/texture assets plus compact per-instance data (transform, scale, rotation, seed/variation and required flags). Do not clone full mesh or texture payloads per placement.

Do not describe instances as consuming zero memory: instance transforms, metadata, GPU buffers, spatial indices and caches consume memory. Use bounded buffers, chunk/region partitioning, frustum/distance culling, LOD, batching, visibility filtering and diagnostics. Hiding avoids rendering; cache reclamation must not destroy editable project data.

The source asset remains independently reusable. The distribution layer owns placement data and settings, not a private duplicated geometry copy.

## 4. Performance and determinism
- Identical project data and seed reproduce the same placements; never use frame-time randomness.
- Update only affected regions after exclusion or parameter edits where practical.
- Partition instances spatially for culling and incremental rebuild.
- Report total/visible instances, batch/draw-call count and estimated instance-buffer memory.
- Provide low-spec fallback and density/LOD controls without silently deleting user instances.

## 5. Grass-card editor boundary
The main procedural grass-card editor and its template-authoring/generation technology remain **DEFERRED / ON HOLD** pending owner input. Do not invent or implement its workflow, template format or generator. These distribution modes can use existing/provided grass assets and remain active independently.

## 6. Acceptance tests
1. Whole-field distribution fills eligible regions and respects target count/density.
2. Positive clumping produces clustered results; inverse clumping produces more even spacing.
3. Position, scale and rotation randomisation are deterministic for a fixed seed.
4. Exclusion prevents/removes placements only in marked regions and is undoable.
5. Direct and indirect grass systems each have independent Particle System windows and layer state.
6. Manual spray creates a separate layer and does not mutate whole-field distribution.
7. Accordion groups collapse/expand without losing state.
8. Hide/preview does not delete source assets or distribution data.
9. Save/reopen restores parameters, seeds, masks, layer order and instances.
10. Diagnostics account for instance data and shared assets; culling/LOD reduce rendered work.
