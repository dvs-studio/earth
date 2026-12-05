# Product roadmap and implementation sequence

**Status:** Proposed sequencing; update only after prototype evidence.

## Phase 0 — contracts and build scaffold

- [ ] Establish C++20/CMake native project structure.
- [ ] Establish coding standards, test runner, build presets, and Windows Actions.
- [ ] Define world coordinate system, units, tile coordinate mapping, and float policy.
- [ ] Define document manifest and versioning rules.
- [ ] Define deterministic edit-command API and CPU reference tests.
- [ ] Create a small heightfield fixture and an independent GLB validation fixture.
- [ ] Prototype D3D11 device creation and capability reporting.
- [x] Record current ownership boundary: browser prototype remains in `dvs-studio/earth`; future native Windows runtime is a distinct target (D-012).

**Exit gate:** native CI configures, builds, runs tests, and uploads a Windows package. No terrain renderer is required yet.

## Phase 1 — heightfield editing vertical slice

- [ ] Create a flat terrain document.
- [ ] Render a chunked terrain surface and navigate a 3D viewport.
- [ ] Implement raise, lower, flatten, and smooth with a CPU reference path.
- [ ] Implement brush radius, strength, falloff, spacing, and sample capture.
- [ ] Implement undo/redo using deterministic commands and compact tile deltas.
- [ ] Implement save, reopen, autosave, and crash recovery journal.
- [ ] Add basic chunk LOD and crack-free edge handling.
- [ ] Show tile residency, frame time, and save status.

**Exit gate:** create → sculpt → undo → redo → save → close → reopen produces the same terrain within documented numeric tolerance.

## Phase 2 — materials and interchange

- [ ] Implement terrain material definitions and weight maps.
- [ ] Add world-space triplanar albedo and normal mapping.
- [ ] Add texture scale, projection sharpness, and material preview.
- [ ] Export terrain as GLB and glTF.
- [ ] Export heightmaps with metadata describing dimensions, sample spacing, scale, and offset.
- [ ] Validate output using Khronos glTF Validator.
- [ ] Add import/export error reporting and format-version migration tests.

**Exit gate:** exported terrain opens in an independent glTF viewer with correct dimensions, axis orientation, normals, and material appearance.

## Phase 3 — authoring depth

- [ ] Terrace, noise, stamp, slope-mask, and height-range brushes.
- [ ] Layered terrain edits and non-destructive procedural source layers.
- [ ] Hydraulic and thermal erosion with low-resolution preview, cancellation, and bake.
- [ ] Spline roads, rivers, coastlines, cut/fill, and retaining-wall profiles.
- [ ] Brush and material masks with reusable modifiers.
- [ ] Scatter painting for rocks, grass, trees, and user-provided assets.

**Exit gate:** a small environment can be authored with terrain, materials, a path, and a scatter layer and exported reliably.

## Phase 4 — volumetric sculpting

- [ ] Define SDF sign convention, chunk format, and border sampling.
- [ ] Add/subtract volumetric brush operations.
- [ ] Implement fixed-resolution Surface Nets.
- [ ] Add mesh validation, normal generation, material assignment, and chunk seam tests.
- [ ] Add cave mouths and tunnel workflows.
- [ ] Prototype Dual Contouring for sharp cliffs and cut surfaces.
- [ ] Implement bridge/arch construction as a separate mesh or boundary-loop operation.

**Exit gate:** a test landscape contains a cave or tunnel with no visible chunk cracks and exports as a valid mesh.

## Phase 5 — large-world and production features

- [ ] Adaptive streaming and background chunk generation.
- [ ] Hierarchical LOD and persistent world bounds.
- [ ] GPU memory budget controls and optional virtual texturing.
- [ ] High-quality export presets, LOD generation, collision proxies, and mesh compression.
- [ ] Project recovery, validation, diagnostics, and migration tooling.
- [ ] User documentation and sample projects.

## Parallel work allowed

UI design tokens, import/export prototypes, material experiments, and browser-client scaffolding can proceed in parallel once the shared document and command contracts are stable.

## Explicitly deferred

- Direct3D 9 backend.
- GPU-driven adaptive octree terrain.
- Neural/self-supervised meshing.
- Multi-user real-time collaboration.
- Cloud asset marketplace.
- General node-based game-engine systems.

Do not promote a deferred item into the critical path without a clear user requirement and an implementation proposal.


## Current browser-prototype implementation note — 2026-12-05

The repository now contains a React/TypeScript/Three.js application prototype based on the 6:06 pm archive. It has a controller/document/persistence separation, chunked terrain view, Surface Nets volume meshing, independent side panels, material-weight painting, paths, scatter, autosave, and project import/export. The 6:09 pm archive was reviewed for unique UX/masking ideas; its height/slope constraint controls and isometric camera concept were incorporated without replacing the current architecture.

The following prototype-level additions are now present in source and still require build/runtime acceptance tests:
- Grayscale alpha-mask and brush-tile sampling for height, material, SDF-volume and scatter brushes.
- Terrain height/slope selection masks.
- Folder-indexed image gallery for brush masks, brush tiles, material textures and height maps.
- World-space triplanar albedo texture overlay on the selected material weight channel.
- Height-map shader preview for terrain displacement and derivative-based bump detail, plus undoable heightfield bake.
- Horizontal tool shelf below the top bar, independent side-panel triggers, mobile camera presets including isometric, and larger touch controls.
- Selectable spline paths with width, shoulder/bank and elevation/depth profile editing.
- True 16-bit grayscale PNG heightmap export with a metadata sidecar (in addition to the 8-bit preview export).

Do not mark the native C++ client, WebGPU backend, advanced SDF adaptive LOD, or production-grade texture persistence complete from these browser-prototype changes.
