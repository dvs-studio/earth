# Landscaper 3D — technical briefing

**Prepared:** 2026-12-03  
**Basis:** Uploaded Landscaper 3D Technical Architecture and Development Specification, current repository inspection, and external technical references listed in docs/RESEARCH_AND_REFERENCES.md.

## Product in one sentence

Landscaper 3D should be a terrain-authoring application that combines fast heightfield sculpting with optional volumetric terrain, material painting, spline-based environment features, asset scattering, and portable scene export.

## What the supplied research already contributes

The uploaded specification explicitly frames the blueprint as a clean-room design because the legacy third-party application's source and undocumented file formats are unavailable. The new product should therefore implement its own documented model and must not imply legacy file compatibility without evidence.

The uploaded specification offers a detailed initial architecture: R32F-style heightfields, chunked SDFs, GPU brush passes, WebGL 2, D3D11 and a legacy D3D9 tier, shader translation through SPIR-V, Surface Nets and Dual Contouring, Bridge Edge Loops, triplanar normal blending, instanced scatter, and glTF/GLB output.

The strongest ideas to preserve are the heightfield/SDF pairing, the shared logical terrain state, a staged Surface Nets → Dual Contouring route, world-space triplanar materials, and GLB as a convenient delivery format.

## Main engineering corrections

1. **Do not make D3D9 a first-release backend.** It introduces a large compatibility burden and should not constrain the core design.
2. **WebGPU cannot yet be the only web path.** The current compatibility snapshot shows incomplete browser coverage. Keep WebGL 2 and CPU/worker fallbacks.
3. **Do not overstate shader portability.** HLSL, WGSL, and GLSL ES have different language and API contracts. Share algorithms and buffer layouts, then verify backend implementations against CPU fixtures.
4. **Treat GPU data as a cache.** Saving, undo/redo, and project portability must be driven by the document model and edit-command history.
5. **Do not make D3D11 tessellation mandatory.** Chunk meshes and deterministic seam handling work across more backends. Use tessellation only as an optional optimization.
6. **Build heightfields first.** The first vertical slice should include brush edits, undo/redo, chunk boundaries, save/load, and export before volumetric terrain is attempted.
7. **Keep runtime boundaries explicit, not repo boundaries accidental.** The owner has directed that the active browser prototype remain in `dvs-studio/earth` for the current stage. Keep native C++/D3D11 code as a distinct runtime target and share document/command contracts.

## Feature opportunities worth planning

- Layered sculpting with editable procedural generators.
- Height, slope, curvature, aspect, and flow masks.
- Stamps and spline-controlled roads, rivers, shorelines, and retaining walls.
- Hydraulic and thermal erosion with preview/cancel/bake.
- SDF cave carving, archways, overhangs, and bridge construction.
- Material weight painting and UV-free triplanar shading.
- Deterministic rock/vegetation scattering.
- Chunk LOD, large-world streaming, and bounded GPU residency.
- GLB/glTF, heightmap, and later GIS data interchange.
- Performance diagnostics, project validation, autosave, and crash recovery.

## Recommended build order

1. Contracts, CI, and a C++/CMake skeleton.
2. CPU reference heightfield model and deterministic brush tests.
3. Native viewport and chunked terrain mesh.
4. Undo/redo, project saving, and recovery.
5. Materials and glTF export.
6. Procedural tools, masks, erosion, paths, and scatter.
7. Fixed-resolution SDF and Surface Nets.
8. Dual Contouring and advanced LOD only after real test cases justify the complexity.

## Current repository result

This briefing records the initial planning stage (2026-12-03). Since then, a React/TypeScript/Three.js browser prototype has been committed under `src/` and the owner has directed that it remain in this repository. Native C++/CMake source is still absent; the Windows Actions workflow remains a source-guarded scaffold and has not produced a native Windows binary. The current browser prototype ledger is in `docs/IMPLEMENTATION_STATUS.md`.

## Gemini conversation limitation

The supplied Gemini share URL could not be opened by the available browser retrieval path. The uploaded DOCX was inspected and is the research source used here. The conversation handover document records this limitation and provides a place to incorporate a full Gemini export later; it does not pretend to contain unread Gemini messages.
