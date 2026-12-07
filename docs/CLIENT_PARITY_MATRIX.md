# Landscaper 3D — Browser / Native Windows Client Parity Matrix

**Updated:** 2026-12-06  
**Browser Client:** `src/` (Vite + React 19 + TypeScript + Three.js WebGL 2)  
**Native Windows Client:** `native/` (C++20 + CMake + Win32 + Direct3D 11)

Status vocabulary follows `AGENTS.md`: **Proposed**, **Accepted**, **Prototype**, **Implemented**, **Deferred**, **Rejected**.

| Capability / Subsystem | Browser Status | Native Windows Status | Verification Evidence & Notes |
|---|---|---|---|
| **Logical `TerrainDocument` (`129×129`, `128m × 128m`, `4×4` tiles)** | Implemented | Implemented (CPU core) | Shared grid dimensions, bilinear height sampler, finite-difference normals; verified in Node tests and `landscaper_tests` C++20 unit suite. |
| **Heightfield Sculpting (`raise`, `lower`, `flatten`, `smooth`, `terrace`, `noise`, `sample`)** | Implemented | Implemented (`raise`, `lower`, `flatten`, `smooth`, `terrace`, `noise`) | CPU kernels verified in deterministic brush & undo/redo parity tests on both clients. |
| **Undo / Redo Delta Stack & `.earth.json` Project Interchange** | Implemented | Implemented (`HistoryDelta` + project metadata) | Verified undo/redo round-trip and IndexedDB autosave (browser); Win32 stage file I/O scaffolded. |
| **Shared Grayscale Alpha Brush Mask & Tile Sampler** | Implemented | Implemented (`BrushSampler.hpp`) | Stamp/tile modes, rotation, repeat, invert, and stable stroke origin verified via unit tests. |
| **Slope & Elevation Brush Constraints** | Implemented | Implemented (`TerrainConstraints`) | Min/max height and slope filters active on height, material, SDF, and scatter brushes. |
| **Surface Nets Volumetric SDF (`49×29×49` central chunk)** | Implemented | Implemented (`native/volume/SurfaceNets.*`) | Browser CSG solid/void/smooth + stone arch verified; native CPU Surface Nets extractor included in `landscaper_core`. |
| **Spline Paths (Road/River + Editable Profile + Bake)** | Implemented | Prototype (document struct & profile parameters) | Browser supports click plotting, width/shoulder/depth sliders, and terrain bake; native UI wiring planned in Stage 5. |
| **Rule-Based & Masked Scatter (`pine`, `oak`, `rock`, `shrub`)** | Implemented | Proposed / Planned (Stage 5) | Browser includes composite multi-part `InstancedMesh` rendering for pine, oak, rock, and meadow shrub. |
| **Shared Asset Repository & Manifest v2 (`/assets/asset-manifest.json`)** | Implemented (32 assets) | Implemented (manifest reader + CMake copy to `Assets/`) | 6 AI-generated primary assets + 16 derived secondary PBR maps + 26 procedural starter PNGs verified; strictly logged in `generation-log.json`. |
| **Texture Mixer (CPU Reference + Triplanar Preview)** | Implemented | Implemented (CPU reference) / Scaffolded (HLSL) | `evaluateCpuTextureMixer` matched by `native/core/TextureMixer.cpp`; tested deterministically in C++20 and Node. |
| **Height Map Relief Preview & Undoable Bake** | Implemented | Proposed / Planned (Stage 4) | Browser supports live vertex displacement + derivative bump preview and undoable terrain bake. |
| **16-bit Grayscale PNG Export + Sidecar JSON** | Implemented | Implemented (`Png16Writer.hpp`) | Verified genuine 16-bit (`bitDepth=16`, `colorType=0`) PNG output & sidecar metadata on both Node and C++20 tests. |
| **UI Layout (`TopBar`, horizontal shelf, docked viewport bar, independent side drawers, `ToolHelpCard`)** | Implemented | Prototype (Stage 0–1 Win32 window + D3D11 host & `ToolDescriptors.hpp`) | Browser DBG-0002 floating button overlap refactored into non-overlapping docked viewport controls bar; awaits live browser screenshot run. |
| **3D Scene Viewport Renderer** | Implemented (WebGL 2 Three.js) | Scaffolded (Direct3D 11 device, swapchain, feature probe, HLSL shaders) | D3D11 COM RAII scaffold compiles cleanly on MSVC x64 (`_WIN32`); verified statically on Linux and queued for GitHub `windows-2022` CI. |


---

## Owner acceptance follow-up (2026-12-06) — not yet verified

| Capability | Browser status from source audit | Native Windows status | Acceptance still required |
|---|---|---|---|
| First-person FPV navigation | Pending; OrbitControls only | Pending | Orbit/FPV toggle, desktop mouse/WASD, touch joystick/look pad, terrain collision/follow, pose restore |
| Texture mixer layer add/delete/duplicate/rename | Pending; enable/solo/reorder/assign exist | Pending | Undo/redo, persistence, add-from-gallery vs assign |
| Composite material stack bake | Pending; only height relief bake found | Pending | Preserve source stack by default; explicit flatten; GLB/output-map verification |
| Manual deterministic randomisation | Partial; amount + lock/reroll exist | Partial CPU seed/jitter | Numeric seed, offset/rotation/scale controls, spatial deterministic parity |
| Custom owner GLB model library | Blocked on owner files | Blocked on owner files | Rock/tree/debris samples and shipped model folder received, indexed and tested |
| Water surface readability | Partial; transparent reflective plane exists | Not visually verified | Visible wave/normal/depth response and quality-tier screenshots |
| Memory/performance budget | Partial diagnostics/cache exist | Partial device/CPU diagnostics | GPU memory/cache metrics, profiling, adaptive scale/LOD/culling and low-spec evidence |
| Nano Banana 2.1 asset provenance | Not verified; generation log names Gemini 4 Hydrogen | Shared asset source | Exact model ID and real generated/validated outputs |


---

## 2026-12-07 owner UI/interaction audit

| Capability | Current source finding | Status |
|---|---|---|
| Grass-card main editor and templating technology | Historical request exists; editor workflow/template technology awaits owner input | DEFERRED / ON HOLD |
| 65% compact tool shelf | Current shelf uses standard button/icon/font sizes | Pending |
| Double tap contextual right N-panel | No double-tap handler in shelf | Pending |
| Left N-panel upper asset/brush + lower sample projects | Not verified in current UI | Pending |
| Texture fill bucket | Existing channel fill only; dedicated texture bucket not verified | Pending |
| Pixel selection for texture export | Not found in inspected export workflow | Pending |
| 800ms two-finger Hand override | Current viewport pointer handlers do not implement it | Pending |
| Orbit polar-axis unlock | Current OrbitControls maxPolarAngle is clamped near horizon | Pending |
| Responsiveness-first optimisation | Basic diagnostics/cache exist; measurable interaction improvements not yet established | Pending |
| Road/river spline | Point creation, global width/shoulder/depth, list/delete and terrain bake exist | Partial |
| Independent path mesh generation | Bake to Mesh currently calls terrain height/material bake | Pending |


---

## 2026-12-07 cave, settings, texturing and ocean parity additions

| Capability | Browser current finding | Native current finding | Required acceptance |
|---|---|---|---|
| Texture optimisation preference | Not implemented/verified | Not implemented/verified | User toggle; predefined runtime max-width; source/layer/UV/export unchanged |
| New Cave setup | Not verified | Not implemented | Initial settings chosen before creation; cave mixer active by default |
| Per-cave mixer randomisation | Not verified | Not implemented | Unique persisted seed and repeatable distinct material distribution per cave |
| Cave surface targeting | Not verified | Not implemented | Floor/wall/ceiling/overhang/entrance/tunnel/exterior target selection and viewport pick |
| Texturing Layer colour stack | Not verified as separate cave system | Not implemented | Merge/delete, alpha-aware paint and undo; separate from surface mixer |
| Sand-to-Clay base | Not implemented/verified | Not implemented | Noise/cloud blend; exact 0=sand and 1=clay; shows below transparent paint |
| Procedural displacement-detail layer | Not implemented/verified | Not implemented | Hidden default, own eye, scalar add/reduce influence |
| SDF-derived export maps | Not implemented/verified | Not implemented | Viewport preview/slider, combined-height normal, RGB and derived roughness/specular/metallic |
| Cave Tunnel spline | Not implemented; path UI is road/river only | Not implemented | Editable 3D centreline, variable cross-section, swept-SDF carve and retained source spline |
| Animated Ocean | Static water plane; no verified setting | Not implemented | Seeded continuous material animation, flat fallback, no terrain edits |
| Startup preloader | Not verified | Not implemented | Essential-resource readiness gate and recoverable failure state |
| Rounded buttons/N-panels | Not verified as global tokens | Not implemented | Shared rounded style; opacity applies to panel background only |

Parity must be proven with shared project fixtures, deterministic seeds, map output checks and identical control semantics. A row remains pending until both clients have actual test evidence; documentation is not implementation.


**Queue rule (2026-12-07):** The grass-card main editor/template technology is deferred pending owner input. All other pending browser/native parity rows remain active; do not let the deferred row block their implementation or verification.
