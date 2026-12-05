---
name: terrain-engine
description: Use when designing or implementing heightfields, terrain tiles, brushes, sculpt commands, undo/redo, erosion, SDF volumes, Surface Nets, Dual Contouring, chunk LOD, triplanar materials, scattering, or terrain export.
---

# Terrain engine skill

## Required context

Read docs/ARCHITECTURE.md, docs/ALGORITHMS.md, docs/PROJECT_FORMAT_AND_INTERCHANGE.md, docs/DECISIONS.md, and the relevant roadmap phase.

## Engineering method

1. Define the data representation, units, coordinate convention, and boundary conditions before writing a kernel.
2. Implement a deterministic CPU reference and fixtures first.
3. Treat each edit as a command with affected tile bounds, parameters, revision, and undo data.
4. Keep saved document state separate from GPU resources.
5. Process only affected chunks and derived caches.
6. Use halos/ghost samples for neighbourhood operations and define border ownership explicitly.
7. Compare the backend output with CPU fixtures using documented tolerance.
8. Add cancellation, stale-result rejection, and bounded memory to background work.

## Algorithm order

- Heightfield raise/lower, flatten, smooth.
- Terrace, noise, stamps, masks.
- Chunk LOD and seam tests.
- Thermal and hydraulic erosion.
- Fixed-resolution SDF with Surface Nets.
- Dual Contouring for sharp features.
- Adaptive volumetric LOD only when test cases justify it.

## Common failure traps

- In-place neighbourhood smoothing with order-dependent results.
- Brush gaps from unsampled fast pointer motion.
- Non-deterministic noise that changes after reload.
- Cracked tile borders caused by inconsistent sampling or LOD.
- GPU-only edits that are absent from undo and serialization.
- NaN/Inf propagation and unbounded allocation on imported files.
- Treating a heightfield road as a hollow tunnel.

Use docs/ALGORITHMS.md as the primary algorithm reference.


## PBR texture mixer

Read `docs/TEXTURE_LIBRARY_AND_MIXER.md`. Implement the CPU reference first, then backend shaders. Preserve map-specific blending (linear albedo, scalar roughness/AO/height, decoded and renormalised normals), mask remapping/composition, height-biased blending and deterministic world-cell randomisation. Store seeds and layer settings in the document; never randomise per frame. Add shared fixtures for CPU/browser/D3D11 parity.
