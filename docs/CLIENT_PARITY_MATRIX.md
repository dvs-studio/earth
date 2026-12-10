# Landscaper 3D — Browser / Native Windows Client Parity Matrix

**Updated:** 2026-12-10  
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
| **Spline Paths (Road/River/Bridge/Tunnel) — shared editor** | Partial prototype; type-specific lifecycle incomplete | Prototype (data/core only) | Shared spline records and basic drawing exist. Road/river still share generic terrain bake; bridge is a simple ribbon; tunnel boundary/depth-base aperture not verified. See docs/PATH_SYSTEM_AND_EXPORT.md. |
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
| Procedural grass/flower PNG-card authoring and template generator | Active specification / implementation pending | Planned | Owner supplied the complete authoring and output contract on 2026-12-08; no card authoring deferral remains (`DBG-0009`). |
| 65% compact tool shelf, flyouts & split Left N-panel | Implemented | Planned (Dear ImGui Stage 5) | Compact shelf (`>= 44px` hit target), double-tap flyouts, `560ms` long press & split N-panel compiled cleanly. |
| Displacement Influence Fill & Pixel export selection | Displacement Influence Fill: implementation pending; legacy `applyTextureFillBucket` is not the approved Fill. Pixel selection: implemented (`TextureSelectionModal` Rect/Lasso/Wand) | Planned | Implement scalar-only Fill with Mixer target context and highest-SDF export combination; preserve pixel selection tests separately. |
| 800ms touch brush grace, 2-finger override & polar unlock | Implemented (`TouchNavigationStateMachine`, `maxPolarAngle = PI - 0.04`) | Planned (WM_POINTER touch) | Verified state machine (`mouse` bypass, `800ms` grace, `activePointers.size === 0` restore) in `verify-engine.mjs`. |
| Path editor & independent Path Mesh / Cave Tunnel | Implemented (3D points, per-point width/height, `Generate Path Mesh`, swept-SDF `Generate SDF Tunnel`) | Implemented (`CaveAndTunnel.cpp` SDF frames & tunnel carve) | Verified tunnel carving & exclusion from `bakePathsToTerrain` in `verify-engine.mjs` and `test_core.cpp`. |
| Chunked SDF (`16³`), New Cave, 7-class Mixer, Sand-to-Clay & Cave Export | Implemented (`ChunkedSdfVolume`, `NewCaveModal`, `CaveSystem`, `CaveExportModal`) | Implemented (`CaveAndTunnel.cpp` CPU reference) | Verified chunk halo, invariant material seed, 7 classes, exact `0/1` Sand-to-Clay, layer merge & derived maps in Node + C++20. |
| Readiness-gated Preloader & rounded N-panel tokens | Implemented (`StartupPreloader.tsx`, `index.css` tokens) | Planned (Stage 5 D3D11 host) | Verified phase-gated startup state & shared rounded control styling in TS/CSS build. |

Parity must be proven with shared project fixtures, deterministic seeds, map output checks and identical control semantics. Windows MSVC x64 D3D11 builds (`windows-2022`) and headless browser screenshot sweeps remain required before full production release sign-off.

**Historical queue rule superseded 2026-12-08:** Grass-card editor/template technology is active under `DBG-0009`; Nano Banana 2.1 (`DBG-0001`) and owner GLBs (`DBG-0008`) remain external/pending.


## Owner clarification — 2026-12-07 parity requirements (updated with verified source/test evidence)

| Capability | Browser status | Native Windows status | Required & verified parity evidence |
|---|---|---|---|
| Whole-field grass/vegetation distribution + exclusion (`D-026`) | Active specification / implementation pending | Planned | Reactivated by owner 2026-12-08; procedural card and GLB sources, exclusion mask and deterministic distribution required. |
| Manual vegetation spray scatter (`D-026`) | Active specification / implementation pending | Planned | Manual spray strokes must consolidate after configurable 10-second idle delay, with per-layer density/hide/preview controls. |
| Vegetation Particle System and manual-placement layers (`D-026`) | Active specification / implementation pending | Planned | Instance layers and per-layer Particle System windows are active scope; keep GLB and procedural export groups distinct. |
| Tool shelf 60px minimum + Interface Scale + Displacement Influence Fill/Mixer grouping | Implemented (`SettingsModal`, `LeftToolShelf`, `RightInspector`, `preferences.ts`) | Planned (Dear ImGui Stage 5) | Default `60px` (`44..88`) & `interfaceScale 1.0` (`0.8..1.35`) verified in `verify-engine.mjs`; horizontal single-row shelf & visual Displacement Influence Fill/Mixer grouping compiled; responsive browser screenshot QA open. |
| Ocean modifier + independent Wave & Texture Animation + edge-clipping fix & outward distance | Implemented (`WaterAndExport.ts`, `TerrainViewportController.ts`, `RightInspector.tsx`) | Implemented (`native/core/WaterAndExport.*` CPU mesh + `WaterVS.hlsl`/`WaterPS.hlsl` SM 5.0) | Plane stays flat `1×1` (Texture Animation only); Ocean applies capability-capped subdivision/wave height; landscape `64m` inner floor + `0..448m` outward extension (`<= 512m`), outer open-ocean shader depth fade, bounded geometry + `[0.004, 0.996]` UVs verified in Node `verify-engine.mjs` and C++20 `test_core.cpp`. Live D3D11/WebGL visual check open. |
| Viewport Controls Bar horizontal slider + pinned N-panels + Settings Polar Lock / Preloader toggles | Implemented (`App.tsx`, `index.css`, `SettingsModal.tsx`, `preferences.ts`) | Planned (Dear ImGui Stage 5) | Single-row `.viewport-slider-track` excludes pinned left/right N-panel toggles; `orbitPolarLockEnabled` and `diagnosticPreloaderEnabled` verified in `verify-engine.mjs` and TS compile. |
| Split Touch vs. PC FPV navigation + dual-gradient edge indicators | Implemented (`FpvTouchControls.tsx`, `TerrainViewportController.ts`, `SettingsModal.tsx`) | Pending UI host (Stage 5) | Touch-only full left-half move (retained circular indicator) + right-half look + configurable 2-gradient edge shadow/glow; PC direct mouse drag-look + Mouse Wheel / `Shift+Wheel` strafe compiled & verified in TS. |
| Separated Water/Terrain/4-Sided Pure-Clay Perimeter Fill export | Implemented (`exportConfiguredSceneAsGlb`, `buildFourSidedPerimeterFillMesh`) | Implemented (`native/core/WaterAndExport.*` + `validatePerimeterFillMesh`) | Distinct `TerrainHeightSurface`, `WaterSurface`, and `PerimeterClayFill` (`PureClayPerimeterDepth` `RGB(158, 92, 62)` outside terrain mixer), downward depth + outward extension + corner continuity verified in Node `verify-engine.mjs` and C++20 `test_core.cpp`. |

**Queue rule (2026-12-08):** The complete procedural grass-card editor/authoring and vegetation runtime layers (`D-026`, `DBG-0009`, `DBG-0027`) are active. No part of the grass-card system remains ON HOLD. The sky environment and water shader work is browser-side in progress; native D3D11 parity and headless browser screenshot sweeps remain required before release sign-off.



## 2026-12-08 — New browser capabilities and parity gates

| Feature | Browser status | Native Windows status | Notes |
|---|---|---|---|
| Non-volumetric sky modes (cube/left-cross/HDRI/procedural/gradient/space) | Source implementation added; CI/visual QA pending | Not implemented | Keep modes mutually exclusive; no volumetric cloud path. |
| Flat procedural cloud layers + shared environment animation | Source implementation added; CI/visual QA pending | Not implemented | Per-layer speed/wind/coverage/altitude; Animation master/sub-toggles. |
| Settings master sky/environment disable | Source implementation added; CI pending | Not implemented | Must suppress visible background/cloud/sun environment without disabling terrain/material rendering. |
| Water shader Fresnel/ripple/shallow-fade refinement | Source implementation added; CI/visual QA pending | Existing HLSL baseline; parity pending | Browser changes do not imply native HLSL implementation. |
| Single Surface/Cave Material Mixer with automatic target dropdown | Legacy partial browser UI; required shared-target refactor pending | Not implemented | Current code is Surface-only and separate Cave panel remains; one contextual Mixer is required, with Cave classes inside its Cave target. |
| Shared Photoshop-style Surface/Cave layer workspace | Not implemented; legacy split stacks remain | Not implemented | Versioned migration required for TextureMixerLayer and CaveColourLayer payloads; scalar Displacement Influence is special hidden-by-default layer. |
| Full procedural grass/flower cards + vegetation distribution/runtime | Active specification; implementation pending | Planned | Two transparent PNG inputs, 1-unit group authoring, whole-field/manual spray, 10-second idle grouping, per-layer Particle System and GLB/procedural source-type export. No card-editor deferral. |


## 2026-12-08 — Corrected layer, path, cave, water and vegetation parity gates

| Capability | Browser status | Native Windows status | Required acceptance evidence |
|---|---|---|---|
| Shared Photoshop-style Surface/Cave layer manager | Active specification; not implemented as one shared component | Not implemented | Migrate both legacy layer data owners, preserve payloads, and verify CRUD, ordering, visibility, merge/delete, undo and save/reopen. |
| Contextual Material Mixer with Surface/Cave target | Legacy Surface-only Mixer + separate Cave Mixer UI; refactor pending | Not implemented | Auto-select Cave for active Cave layer; otherwise Surface; Surface fallback topmost; Cave routes only to active Cave layer. Cave surface classes and viewport picking stay inside Mixer. |
| Scalar Displacement Influence Fill | Partial cave scalar data/export math exists; shared special layer and fill integration pending | Pending | Fill changes scalar data only; highest valid SDF height + scalar influence exports deterministically; hidden by default and independent from colour merges. |
| Road construction and export attachment | Incorrectly included in generic terrain path bake; type-specific refactor pending | Pending | Road drawing/export never changes terrain height/material weights; generated road is a distinct export node; source path remains editable. |
| Bridge/overhang construction | Basic ribbon helper only; full structure generation pending | Pending | Deck/underside/edge geometry, spans, overhang, clearance and optional supports; separate export component. |
| River Apply and bank profile | Shared path bake currently changes height/material for river and other path types; refactor pending | Pending | Preview curve/profile; Apply only corridor after construction work; remove guide path; one undo restores both path and terrain. |
| Shared path authoring | Prototype spline records/path tools exist | Partial prototype | All six path kinds use one editor with common point controls; type labels and colour legend; save/reopen and undo. |
| Open-ended Cave/Tunnel + depth-base aperture | SDF carve exists, boundary/depth-base aperture not verified | Pending | Crossing landscape edge stays open; cut aperture through enabled depth-base; disabled depth-base never results in a cap. |
| Cave roughness and formations | Not implemented/verified | Not implemented | Smoothness/roughness threshold reveals opt-in dike/intrusion or stalactite generation with seed, collision/clearance and undo. |
| Water export | Preview water mesh exists; export path correction pending | Native water baseline exists; transparent flat export pending | Always export flat water-level plane with alpha-blended transparent material, independent from Ocean preview animation. |
| Grass/flower PNG card authoring | Not implemented | Not implemented | Transparent blade/tuft and blossom/petal inputs, live alpha preview, 1-unit grouped item, deterministic authoring and export source IDs. |
| Vegetation distribution and Particle System layers | Basic scatter only; requested whole-field/manual particle systems not implemented | Not implemented | Whole-field/exclusion/clumping, manual spray 10-second grouping, separate per-layer controls, GLB alternatives and type-based grouped export. |

**Truth rule:** The table describes architecture and remaining parity work, not a declaration that these features have shipped. No native parity is inferred from browser specifications or documentation.


### Fill clarification — 2026-12-08

The prior Texture Fill Bucket parity row described a legacy code path, not the current approved Fill operation. Fill is scalar Displacement Influence only. The Mixer Surface/Cave target determines the domain; Cave export combines the influence with the highest valid SDF surface-height sample. RGB/texture bucket filling is not part of this Fill tool. See D-031 and docs/LAYER_AND_MATERIAL_ARCHITECTURE_AUDIT.md.


## 2026-12-08 — latest owner correction: active-layer Mixer and per-layer Fill

This section supersedes prior parity text saying Surface Mixer always targets the topmost layer or scalar Displacement Influence Fill is the only Fill operation.

| Capability | Browser status at source audit | Native Windows status | Required acceptance evidence |
|---|---|---|---|
| Shared Surface/Cave layer manager | Not implemented as one shared component; separate Surface TextureMixerLayer and Cave CaveColourLayer UI/data remain | Not implemented | One shared panel, lossless migration, domain badges, common row operations, active-layer selection, save/reopen and undo/redo. |
| Manual Paint / Material Mixer separation | Partial foundation; surface mixer controls and manual paint paths exist, separation is incomplete | Not implemented | Separate tools/inspectors/commands; Mixer pointer movement cannot paint and Paint cannot change Mixer recipes. |
| Material Mixer active-layer auto-tile | Partial foundation: CPU mixer, slope/height/weight/noise masks, selected Surface Mixer record and composite bake exist; complete live active-layer auto-fill and Cave target are not verified | Not implemented | Gallery source(s), seam-aware auto-tile, active Surface/Cave target, domain-aware masks, live preview, Apply/Cancel and one undoable edit to exact active layer. |
| Per-layer Layer Fill | Not implemented with approved semantics; Cave scalar displacement-detail foundation exists | Not implemented | Per-layer 0–100% contribution; 0 means no displacement; all grayscale sources combine to one final displacement result; Opacity independent. |
| Layer Blend and domain-safe flatten | Partial Cave colour merge exists; shared manager and complete Surface/Cave merge guards not verified | Not implemented | Surface-only and same-Cave-owner merges; cross-domain and cross-owner requests rejected; visible and displacement composites preserved. |
| Cave–Landscape Opening Blend | Not implemented/verified | Not implemented | Smooth adjustable opening transition based on distance, normals/curvature, slope/height and material continuity; preserve original SDF. |
| Volcanic Vent & Hornito / Crater pins | Not implemented | Not implemented | Two pin types as specified in docs/VOLCANIC_FEATURE_PINS.md; 1–3 cluster structures for Vent/Hornito and exactly one crater per crater pin; snap/retain editability/export correctly. |

**Source audit reference:** main commit 627e45305cc8f7587ba648de75a08e17491e8eb7, inspected src/engine/types.ts, src/engine/TextureMixer.ts, src/engine/CaveSystem.ts, src/components/RightInspector.tsx and src/App.tsx. This is a source inventory, not a test pass. Documentation-only changes do not alter implementation status.


---

## 2026-12-09 — Browser Reference & C++20 CPU Parity Update (Water Shader Fix & Slices 1–5 Verified)

| Capability | Browser Status | Native Windows Status | Verification Evidence & Remaining External Gates |
|---|---|---|---|
| Non-volumetric skybox/left-cross/HDRI/atmospheric/gradient/space + 3 flat cloud layers + `skySystemEnabled` | Implemented (`EnvironmentSystem.ts`, `CubeCrossAssignmentModal.tsx`, `TerrainViewportController.ts`) | Not implemented (Planned D3D11 host) | Verified in `tsc --noEmit`, `vite build`, and engine tests; live visual WebGL QA & native sky renderer pending. |
| Water shader fix (`uWaterSurfaceMode`, Fresnel/ripples/micro-normal) & flat transparent `WaterSurface` GLB export | Implemented (`TerrainViewportController.ts`, `WaterAndExport.ts`) | Implemented (`WaterAndExport.cpp` CPU flat export + `WaterVS.hlsl`/`WaterPS.hlsl` HLSL shaders) | Verified against Three.js `meshphysical.glsl.js`, `verify-engine.mjs`, `landscaper_tests`, and `vite build`; live D3D11/WebGL screenshot check open. |
| Shared Photoshop-style Surface/Cave layer manager, lossless migration & domain-safe flatten | Implemented (`RightInspector.tsx`, `TerrainDocument.ts`, `TextureMixer.ts`, `CaveSystem.ts`) | Implemented (CPU document/mixer/cave foundations) / UI Planned (Dear ImGui Stage 5) | Verified domain/owner flatten rejection, payload isolation, undo/redo, and save/reopen in `verify-engine.mjs` & `landscaper_tests`. |
| Contextual active-layer Material Mixer (live preview, `Apply`/`Cancel`), Manual Paint isolation & per-layer `Layer Fill` (`0..100%`) | Implemented (`RightInspector.tsx`, `TextureMixer.ts`, `CaveSystem.ts`) | Implemented (CPU TextureMixer / Cave surface classification) / UI Planned | Verified active-layer target routing (Surface masks + Cave SDF/7-class/viewport pick), independent `Opacity`/`Layer Fill`/`Layer Blend Mode`, and single combined displacement in `verify-engine.mjs` & `landscaper_tests`. |
| Cave–Landscape Opening Blend (`CaveOpeningBlend`) | Implemented (`CaveSystem.ts`, `TerrainDocument.ts`) | Implemented (`CaveAndTunnel.cpp` CPU reference) | Non-destructive transition preserving source SDF & separate Surface/Cave ownership verified in `verify-engine.mjs`. |
| Shared Spline Paths: Standalone Road/Bridge meshes, scoped River Apply (1-step atomic Undo), & Open-Ended `CaveTunnel` + `PerimeterClayFill` aperture | Implemented (`TerrainDocument.ts`, `WaterAndExport.ts`, `CaveSystem.ts`) | Implemented (`CaveAndTunnel.cpp`, `WaterAndExport.cpp`) | Verified non-baked standalone Road/Bridge export nodes, River Apply + atomic Undo, open-boundary tunnel SDF carving + depth-base portal subtraction (no cap when disabled), and opt-in formations in `verify-engine.mjs` & `landscaper_tests`. |
| Volcanic Virtual Pins (`vent-hornito` 1–3 cluster w/ internal depth & `crater` 1:1) | Implemented (`TerrainDocument.ts`, `TerrainViewportController.ts`, `RightInspector.tsx`) | Implemented (`native/core/VolcanicPins.cpp` in `CMakeLists.txt`) | Verified seeded 1–3 cluster count, internal depth (no manual depth/paint/material controls on Vent/Hornito), Surface/Cave snap, and export merging in `verify-engine.mjs` & `landscaper_tests`. |
| Procedural PNG Vegetation Cards, Whole-Field Clumping, Exclusion Brush, 10s Spray Grouping, Particle System Windows & Grouped Export | Implemented (`VegetationSystem.ts`, `VegetationCardAuthoringModal.tsx`, `VegetationParticlePanel.tsx`, `TerrainViewportController.ts`, `App.tsx`) | Implemented (`native/core/VegetationSystem.cpp` CPU reference in `CMakeLists.txt`) / GPU Instancing Planned (Stage 5) | Verified PNG alpha validation, 1-unit cluster compilation, positive vs. inverse clumping, `exact-count` exclusion redistribution, source-type export grouping, GLB jitter isolation, and undo/manifest round-trip in `verify-engine.mjs` Section 16 & C++20 `testSlice5VegetationParity`. |
| Nano Banana `2.1` assets (`DBG-0001`) & Owner GLBs (`DBG-0008`) | Blocked on external generator / owner files | Shared asset source (`public/assets/`) | `asset-manifest.json` (32 assets) & truthful `generation-log.json` preserved without model substitution or placeholder GLBs. |

Note: Linux `g++` C++20 unit parity (`All landscaper_tests checks passed.`) and Web Vite/TypeScript builds are verified; Windows `windows-2022` MSVC x64 D3D11/HLSL/Dear ImGui UI execution and headless Playwright Chromium responsive screenshot sweeps (`DBG-0002`) remain open external verification gates.

## 2026-12-10 Browser repair pass — parity status

| Capability | Browser status | Native Windows status | Evidence / limitation |
|---|---|---|---|
| Manual Surface paint source and swatches | Implemented in source on the existing four-channel material-weight layer model | Pending | Blank Surface source recipes, per-layer colour swatches/custom colour and gallery texture assignment committed. Independent unlimited RGBA Surface canvases are not introduced by this pass. Regression fixture authored, not executed. |
| Visible Paint/Eraser mode | Implemented in source | Pending | UI toggle drives Surface weight erasing and Cave colour alpha erasing; Surface eraser reassigns removed weight. Regression fixture authored, not executed. |
| Collapsible Surface/Cave layer rows | Implemented in source | Pending | Each row is individually collapsible and defaults compact; no responsive screenshot/interaction QA yet. |
| Protected Cave Sand-to-Clay / Clay-only base | Implemented in source | Pending | Path tunnel generation switches to Clay-only; base mode included in undo/redo. Regression fixtures authored, not executed. |
| Left/right N-panel opacity | Implemented in source | Pending | 20–99% preference applied to nested docker surfaces. No visual opacity sweep yet. |
| FPV depth of field / orbit cloud-edge feather | Implemented in source | Pending | Bokeh pass only runs in FPV on non-software GL; orbit remains sharp; cloud-plane edge alpha feather. No runtime/performance verification yet. |
| Tool shelf spacing and touch scroll | Implemented in source | Pending | Spacing/padding updated; responsive visual QA outstanding. |

The 2026-12-10 browser repair commits have not been tested or built. No Actions or Windows checks were run for this batch, following the owner's requested sequence.


## 2026-12-10 — Native source implementation checkpoint (not build-verified)

| Capability | Browser reference | Native Windows source | Evidence / outstanding gate |
|---|---|---|---|
| Win32/Dear ImGui workspace and collapsible layer rows | Reference UI present | Source present | No Windows build or runtime check yet. |
| D3D11 Surface viewport and Cave SDF viewport | Three.js viewport and Cave volume | Source present; Surface/Cave render paths and Cave SDF raycast added | D3D11 render clipping and central camera projection corrected in source; not compiled or visually checked. |
| Cave 3D paint and eraser | Browser Cave colour painting | 3D voxel paint coverage and eraser API/UI routing present | Undo/redo regression fixture authored; not executed. |
| Cave SDF Add/Carve | Browser volumetric tools | Native SDF Add/Carve tool routing present | Source-only; no C++ build or stroke QA. |
| Path-generated Cave tunnel and Clay-only base | Browser shared spline CaveTunnel | Native basic 3-point tunnel controls and Clay-only base assignment present | Full shared path editor, Bezier handles and floating Depth control remain pending. |
| Selected-path Bezier overlay + floating Depth slider | Required by D-033 | Source partially implemented | Native six-kind path records, curve overlay, tangent handles/dragging and viewport-clamped type-aware Depth slider are committed; regression fixtures authored but not run. Native save/reopen and path-specific Cave SDF rebuild remain pending. |

**Gate:** Windows/MSVC/Direct3D 11 checks remain intentionally deferred until the native source implementation stage is complete. Browser regression tests and responsive UI acceptance are also still pending from the 2026-12-10 repair batch.
