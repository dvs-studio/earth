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
