# Landscaper 3D — technical architecture

**Status:** Proposed architecture requiring prototype validation  
**Scope:** In-repository browser prototype plus planned native Windows application

## 1. Executive direction

Keep one logical terrain document and multiple rendering/execution backends.

- **Native client:** C++20, CMake, Win32 windowing, Direct3D 11 as the first native graphics backend.
- **Browser client:** current `dvs-studio/earth` source tree, using TypeScript, Vite, React for application UI, and a persistent Three.js rendering subsystem. Prefer WebGPU as an eventual path; retain WebGL 2 as a compatibility target.
- **Shared semantics:** document schema, coordinate conventions, brush command definitions, material model, chunk layout, and conformance fixtures.
- **Legacy D3D9:** not in the initial target matrix. Do not spend early engineering effort on Shader Model 3.0 limitations, half-pixel shader patching, and old driver workarounds.

The initial uploaded specification describes WebGL 2, Direct3D 9, and Direct3D 11. Its heightfield/SDF split, float-based terrain data, Surface Nets/Dual Contouring options, triplanar shading, scattering, and glTF export remain useful. The proposed backend matrix is modernised rather than copied verbatim.

## 1.1 Clean-room baseline

The supplied research document explicitly defines this blueprint as a clean-room architecture because the legacy third-party EarthSculptor source code and undocumented file formats are not available. Continue on that basis: implement from public standards and independently written code; do not copy proprietary code, assets, or undocumented behaviours. Do not promise compatibility with legacy project files unless a public format specification or lawful test corpus is obtained.

## 2. Repository organization — current owner-directed arrangement

### Active repository: dvs-studio/earth

This repository currently contains the React/TypeScript/Three.js browser prototype, the authoritative engineering documentation, shared document/edit semantics, and agent guidance. This is an explicit owner-directed consolidation for the current development stage.

### Native Windows client

The native C++20/CMake/Win32/Direct3D 11 source now exists under `native/`, including an early Win32 workspace, interactive D3D11 terrain viewport, Surface/Cave switching, Cave SDF editing, 3D Cave paint layers and path-tunnel generation. It remains an incomplete implementation stage: the Windows build, GPU runtime, input/visual parity and full path/material UI are not yet verified. Continue as a distinct runtime target while consuming the shared document and command contracts.

### Future extraction boundary

Do not move the browser prototype into a sibling repository during this task. Reconsider extraction only after the logical document, material references, brush semantics, and project persistence are stable, or when the owner explicitly requests it. Avoid premature cross-repository dependency chains.

### Contract ownership

The project format and command semantics are specified here and exercised by the current browser prototype. Future clients must implement and test the same contracts using shared fixtures.

## 3. Logical terrain document

The renderer must not own the definition of user work. The application model should expose a document containing:

- World metadata: units, origin, vertical scale, coordinate convention, and project version.
- Heightfield tiles: scalar elevation samples and per-tile resolution metadata.
- Terrain edit layers or a committed command history.
- Material definitions and weight maps.
- Optional volumetric SDF chunks.
- Spline features: roads, rivers, shorelines, retaining walls, and bridge guides.
- Scatter layers: object collection references, masks, transforms, seeds, and density rules.
- Scene metadata: camera bookmarks, lighting, water, and environment settings.
- Export settings and provenance.

The logical document is authoritative. GPU textures, vertex buffers, mesh caches, derived normals, LODs, and acceleration structures are disposable caches that can be regenerated.

### Canonical numeric policy

- Use IEEE-754 float32 for stored height samples initially; use double precision for world-space origin and large-world coordinate calculations.
- Use integer grid coordinates plus a documented transform to avoid cumulative floating-point drift.
- Define all units explicitly. The default proposal is metres, with Y-up world space.
- Reject NaN and infinity on import and at command boundaries.
- Define clamping, overflow, and quantisation behaviour in tests.

## 4. Chunked heightfield model

Start with a tile of 128 × 128 terrain cells (129 × 129 corner samples), with a one-sample or larger read halo for operations requiring neighbouring data. Treat shared borders deterministically so adjacent tiles produce identical edge values.

Tile size is a prototype constant, not a permanent API. Benchmark 64, 128, and 256 cell tiles using representative machines and large test terrains. A larger tile reduces scheduling overhead but increases edit latency and memory residency.

Each tile should track:

- Integer tile coordinate and sample spacing.
- Resident data state: unloaded, loading, CPU resident, GPU resident, dirty, or evictable.
- Dirty rectangles and revision number.
- Neighbour availability and border revision.
- Bounding box and conservative min/max height.
- Derived mesh and normal cache revisions.
- Compression and checksum metadata.

Use a bounded tile cache with a priority queue. Prioritise the visible area, active brush neighbourhood, and immediate neighbours. Avoid loading the entire world into GPU memory.

## 5. Renderer and execution layers

Create interfaces rather than making the document call graphics APIs directly.

Suggested conceptual interfaces:

- TerrainDocument: persistent logical model.
- EditCommand: deterministic operation and inverse/undo data.
- TerrainScheduler: tile loading, generation, dirty tracking, cancellation.
- TerrainMesher: converts terrain fields into chunk geometry.
- MaterialSystem: maps surface weights and world-space textures.
- RenderBackend: GPU resources, rendering, picking, and capability reporting.
- ProjectSerializer: validated read/write of project data.
- ExportPipeline: mesh generation and delivery format conversion.

### Browser: WebGPU

WebGPU is the preferred high-throughput web backend because compute pipelines and storage resources are suited to terrain updates, normals, erosion kernels, and mesh processing. Use WGSL, feature detection, and resource-limit checks. Do not infer a feature from browser brand or version alone.

### Browser: WebGL 2 fallback

WebGL 2 is a deliberate compatibility path. It has no general compute stage; emulate local GPU image processing with framebuffer passes where supported, or move edits to Web Workers/CPU reference code. Check EXT_color_buffer_float before using floating-point textures as render targets. Treat linear filtering of floating-point data as a separately probed capability. Exact data reads should use integer texel reads where possible.

If float render targets are unavailable, editing must remain functional through CPU/worker updates and partial texture uploads. A reduced visual quality tier is preferable to a crash.

### Native: Direct3D 11

Use a minimum required feature level selected by prototype testing, with graceful device creation and capability negotiation. D3D11 compute shaders can accelerate brush and simulation workloads; tessellation is optional, not a required rendering architecture. Probe format support and use a ping-pong or structured-buffer fallback if a typed UAV capability is absent.

Do not require hull/domain shaders for basic terrain display. A chunk mesh renderer with consistent boundary rules is easier to share with the browser fallback and easier to test.

### Shader strategy

Do not assume one source shader can be mechanically translated into every backend without semantic differences. Start with:

- HLSL for native D3D11.
- WGSL for WebGPU.
- GLSL ES 3.00 only for WebGL 2 fallback paths where required.

Keep formulas and buffer layouts in a shared shader contract. Maintain CPU reference implementations and cross-backend golden fixtures for brush output, normal generation, and material weights. Evaluate shader transpilation only after a narrow prototype proves that it reduces maintenance rather than adding fragile build steps.

## 6. Editing and GPU synchronisation

An edit is a deterministic command in document coordinates. The command identifies the target layer or data channel, tool type, parameters, and sampled stroke path.

A practical first implementation:

1. Capture pointer/pen samples in world and terrain-grid coordinates.
2. Preview the stroke with a bounded GPU operation where supported.
3. Commit a deterministic command to the document model.
4. Record the affected tile rectangles and compact before/after deltas or replay metadata.
5. Update CPU data and mark corresponding GPU resources dirty.
6. Rebuild only affected normals, meshes, bounds, masks, and export caches.
7. Push the operation onto the undo history.

The CPU reference path must produce deterministic results. GPU previews can be accelerated, but saving and undo must never depend on an untracked GPU-only mutation.

## 7. Geometry and LOD

For heightfields, use chunk meshes with a quadtree or clipmap-style LOD strategy. Compare both using the target camera and expected world sizes. Prevent cracks with one documented method: shared edge-resolution rules and transition index patterns, geomorphing, or skirts as a temporary fallback. Never let neighbouring chunks independently choose incompatible edge sampling.

For volumetric chunks, begin with fixed-resolution Surface Nets. Introduce Dual Contouring only when preserving sharp cliffs, cut planes, or architectural features becomes a demonstrated requirement. Adaptive octree transitions and crack stitching are a later milestone.

## 8. Materials and surface shading

Use world-space triplanar sampling for terrain materials so cliffs and volumetric surfaces do not require hand-authored UVs. Blend material layers through normalised weight maps. For each texel, weights should be finite, non-negative, and normalised to a sum of one within a documented tolerance.

A baseline triplanar normal approach should use Whiteout blending with correct axis orientation. Reoriented Normal Mapping may be tested later for higher fidelity, but benchmark it and compare with reference images before adopting.

Keep material data separate from the renderer. Texture paging, virtual texturing, texture arrays, and UDIM-like approaches are future implementation options, not initial requirements.

## 9. Async work and thread ownership

- Main/UI thread: input, window events, editor state, and presentation.
- Worker pool: tile IO, compression, procedural generation, CPU meshing, erosion, and export preparation.
- GPU submission thread or controlled backend queue: device/context operations.
- Browser workers: CPU terrain jobs; use transferable ArrayBuffers by default. SharedArrayBuffer requires cross-origin isolation and must be an optional enhancement.

Every background job needs a cancellation token, a generation/revision identifier, and a bounded memory budget. Discard stale results when a tile has changed since the job began. On device loss, rebuild GPU caches from document data.

## 10. Capability tiers

Define capability tiers from queried runtime limits, not device marketing names.

- **Basic:** CPU edits, low-resolution chunks, basic materials, static lighting.
- **Standard:** GPU brush acceleration, higher terrain resolution, shadows, texture blending, moderate scatter.
- **Advanced:** compute erosion, high-density materials, volumetric sculpting, larger LOD budgets.
- **Diagnostic:** exposes format support, resource limits, backend selection, tile residency, and performance counters.

Users must be able to lower quality manually. Do not silently reduce terrain data precision or overwrite project settings to match a lower tier.


## 11. Native/browser implementation parity

The browser source is the current interaction reference. The native C++20/Win32/D3D11 client is a separate runtime target in this repository and must implement the same logical terrain document, edit-command semantics, material stack, brush influence, project persistence and export expectations. Use `docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md` for the fixed development order and `docs/CLIENT_PARITY_MATRIX.md` for acceptance evidence. The initial native UI direction is a customised Dear ImGui docking workspace; keep UI state separate from core terrain/document logic.

The asset source of truth is `public/assets/`. The browser fetches its generated manifest; the Windows installer copies the same directory tree into `Assets/` and loads the same stable IDs and relative paths. Do not create a second hand-maintained Windows texture library.


## 12. Active-layer material workflow and domain-safe layers

Use docs/MATERIAL_MIXER_AND_PAINT_WORKFLOW.md as the controlling material/layer contract. The logical layer model separates manual-paint payloads, procedural Material Mixer recipes and optional grayscale displacement payloads. Material Mixer applies its previewed gallery-texture auto-tile/mix to the selected active layer; it is not a layer and never routes into brush paint. Surface masks use world slope/elevation and applicable weights/noise; Cave masks use SDF orientation/classes/curvature/distance.

Opacity, per-layer grayscale-displacement Fill and layer-to-layer Blend Mode are independent properties. All eligible grayscale displacement sources combine into one deterministic output. Surface and Cave share a layer-panel component but retain distinct data owners and coordinate systems. Layer compositing and flattening are domain-limited: Surface with Surface, Cave with compatible Cave of the same owner; never Surface with Cave. Cave-mouth transition blending is a separate derived boundary subsystem, not a cross-domain layer operation. Keep semantics in renderer-independent document commands and shared test fixtures for browser/native parity.