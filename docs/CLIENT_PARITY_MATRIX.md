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

## Owner acceptance follow-up & 2026-12-07 parity status

| Capability | Browser status | Native Windows status | Verification evidence & remaining gates |
|---|---|---|---|
| First-person FPV navigation | Implemented (`Orbit / FPV`, pointer-lock WASD + touch pads, SDF/terrain follow, pose restore) | Pending UI host (Stage 5) | Browser TypeScript compile & controller wiring verified; live browser viewport/device playtest open. |
| Texture mixer layer CRUD & composite bake | Implemented (add/del/dup/rename/lock, gallery new-layer, non-destructive `bakeCompositeMixerMaps`, Flatten confirm) | Implemented (`TextureMixer.cpp` composite bake) | Deterministic bake & undo/redo verified in Node `verify-engine.mjs` and C++20 `test_core.cpp`. |
| Manual deterministic randomisation | Implemented (seed, offset X/Y, rotation, scale/color variance) | Implemented (`TextureMixer.cpp` + `TerrainPS.hlsl`) | Verified in CPU parity tests (`verify-engine.mjs`, `test_core.cpp`) and HLSL/GLSL shaders. |
| Custom owner GLB model library | Blocked on owner files | Blocked on owner files | Owner rock/tree/debris samples and shipped model folder awaited; no placeholder GLBs invented. |
| Water surface readability & Animated Ocean | Implemented (depth-tinted shoreline shader + optional `Animated Ocean` toggle/seed) | Planned (Stage 5 HLSL water pass) | Browser shader & Settings preference verified statically; live WebGL visual screenshots open. |
| Opt-in Texture Optimisation & Diagnostics | Implemented (`SettingsModal`, `textureOptimizer.ts` LRU cache, `DiagnosticsModal` stats) | Planned (D3D11 SRV mip cache) |Verified in `verify-engine.mjs` (default OFF preserves native size; ON downsamples preserving aspect ratio). |
| Nano Banana 2.1 asset provenance | Pending (not relabelled) | Shared asset source | Existing 6 Gemini primary + derived/procedural PNGs remain indexed; Nano Banana 2.1 batch pending. |
| Grass-card main editor and templating | DEFERRED / ON HOLD | DEFERRED / ON HOLD | Strictly held pending owner editor workflow and template-generation decisions (`DBG-0009`). |
| 65% compact tool shelf, flyouts & split Left N-panel | Implemented | Planned (Dear ImGui Stage 5) | Compact shelf (`>= 44px` hit target), double-tap flyouts, `560ms` long press & split N-panel compiled cleanly. |
| Texture fill bucket & Pixel export selection | Implemented (`applyTextureFillBucket` contiguous/global + `TextureSelectionModal` Rect/Lasso/Wand) | Planned (Stage 5 tool panel) | Verified undo/redo flood-fill & crop/UV metadata selection math in `verify-engine.mjs`. |
| 800ms touch brush grace, 2-finger override & polar unlock | Implemented (`TouchNavigationStateMachine`, `maxPolarAngle = PI - 0.04`) | Planned (WM_POINTER touch) | Verified state machine (`mouse` bypass, `800ms` grace, `activePointers.size === 0` restore) in `verify-engine.mjs`. |
| Path editor & independent Path Mesh / Cave Tunnel | Implemented (3D points, per-point width/height, `Generate Path Mesh`, swept-SDF `Generate SDF Tunnel`) | Implemented (`CaveAndTunnel.cpp` SDF frames & tunnel carve) | Verified tunnel carving & exclusion from `bakePathsToTerrain` in `verify-engine.mjs` and `test_core.cpp`. |
| Chunked SDF (`16³`), New Cave, 7-class Mixer, Sand-to-Clay & Cave Export | Implemented (`ChunkedSdfVolume`, `NewCaveModal`, `CaveSystem`, `CaveExportModal`) | Implemented (`CaveAndTunnel.cpp` CPU reference) | Verified chunk halo, invariant material seed, 7 classes, exact `0/1` Sand-to-Clay, layer merge & derived maps in Node + C++20. |
| Readiness-gated Preloader & rounded N-panel tokens | Implemented (`StartupPreloader.tsx`, `index.css` tokens) | Planned (Stage 5 D3D11 host) | Verified phase-gated startup state & shared rounded control styling in TS/CSS build. |

Parity must be proven with shared project fixtures, deterministic seeds, map output checks and identical control semantics. Windows MSVC x64 D3D11 builds (`windows-2022`) and headless browser screenshot sweeps remain required before full production release sign-off.

**Queue rule (2026-12-07):** The grass-card main editor/template technology (`DBG-0009`) remains deferred pending owner input; Nano Banana 2.1 (`DBG-0001`) and owner GLBs (`DBG-0008`) remain external/pending.


## Owner clarification — 2026-12-07 parity requirements (implementation pending verification)

| Capability | Browser status | Native Windows status | Required parity evidence |
|---|---|---|---|
| Whole-field grass distribution + exclusion | Accepted / pending audit | Planned | Same density/count, positive/inverse clumping, position/scale/rotation variation, exclusion mask and deterministic seed semantics. |
| Manual grass spray scatter | Existing scatter foundation; expanded workflow pending audit | Planned | Matching brush/placement behaviour, transforms, undo/redo and asset IDs. |
| Vegetation Particle System and manual-placement layers | Pending audit | Planned | Independent per-grass-system windows, separate manual-placement layers, accordion grouping, hide/preview, save/reopen. |
| Tool shelf 60px minimum + Interface Scale | Existing shelf; new settings pending | Planned | Configurable 60px default, horizontal overflow scrolling, global interface scale and responsive screenshot/touch checks. |
| Ocean modifier + Water Level animation | Existing water shader; expanded modifier/UI pending | Planned | Plane flat/no subdivision; Ocean subdivision/displacement; Water Level animation toggle; opacity and capped radius. |
| Water export and perimeter extrusion | Pending | Planned | Shared water-plane/height data, editable extrusion depth/distance and matching exported bounds. |

These are requirements, not implementation claims. Grass-card editor/template technology remains deferred independently of grass distribution. The 60px button default supersedes the former 44px minimum.


## 2026-12-07 — owner scope correction

Vegetation rows above describe **future requirements only** and are excluded from the current implementation phase. Preserve the future specification but do not count vegetation as current parity work until the owner reactivates it. Future parity includes GLB source variants (position/scale/rotation jitter only), 10-second configurable spray-idle grouping, density/hide/preview controls, and export grouping by GLB source type or procedural vegetation type.

Ocean parity must include separate Water Level Wave Animation and Texture Animation toggles. Plane mode is flat and supports texture animation only; Ocean modifier mode supports independent wave and texture animation. Export parity includes separate terrain-height, water-plane and four-sided clay perimeter-fill components; the fill uses pure-clay base texture as a depth-only material outside the landscape surface environment, with independent downward depth and outward extension.
