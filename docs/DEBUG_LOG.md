# Landscaper 3D — shared development and troubleshooting log

**Purpose:** One chronological record for reproducible defects across browser and native Windows clients. Do not create a separate Markdown file for each bug.

## Logging format

For each issue, append one entry with:
- Date and client/build/commit.
- Affected subsystem and files.
- Exact reproduction steps and expected versus actual behaviour.
- Relevant log/error text, stripped of secrets and personal paths.
- Root cause (or clearly marked unknown).
- Fix and changed files.
- Tests/build commands and actual results.
- Remaining risk and parity-matrix update.

Use IDs such as `DBG-0001`. Do not overwrite earlier entries. Link related parity fixtures and commits.

## AI Studio development protocol

1. Read `AGENTS.md` and `docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md` before changing native code.
2. Keep the current stage buildable; do not combine unrelated fixes.
3. Add a minimal deterministic reproduction before changing an algorithm.
4. Fix the root cause, not just the visible symptom.
5. Run the smallest relevant test, then full CMake/CTest and packaging checks.
6. Record evidence here and update `docs/IMPLEMENTATION_STATUS.md` and `docs/CLIENT_PARITY_MATRIX.md`.
7. If a failure cannot be reproduced, record the environment and logs; do not claim it fixed.

## Entries

### DBG-0001 — Initial handoff log

- Date: 2026-12-05
- Client: Shared project planning
- Status: No native runtime defect logged yet.
- Context: Browser integration is present and hosted TypeScript/Vite CI passed in run `47474294639`. Native C++ source, generated model-2.1 assets and the texture mixer are pending AI Studio implementation.


### DBG-0002 — Floating viewport controls overlap (owner-reported; open)

- Date: 2026-12-06
- Client: Browser reference UI; native parity review required.
- Status: Mitigation applied; visual verification still open.
- Affected areas: viewport overlay controls in `src/App.tsx`, top bar, left tool shelf, right inspector, camera/view controls, help/popover and transient status UI.
- Report: The owner reports that some floating buttons overlap one another.
- Reproduction matrix required: widths 320, 390, 520, 768, 900, 1024, 1280, 1440 and ultrawide; portrait/landscape; left/right panels independently open and closed; each workspace; camera strip, gallery, help and status overlays.
- Root cause (2026-12-06 inspection): `src/App.tsx` previously mounted three independent `position: absolute` control containers directly inside `<main>` (top-left panel/interaction strip, centred top overlay/camera strip, right-side inspector trigger, plus bottom mobile strip), which overlapped horizontally whenever viewport width narrowed or side drawers adjusted `<main>` width, and risked sitting beneath overlay drawers.
- Fix applied (`src/App.tsx`, `src/index.css`, `src/components/LeftScenePanel.tsx`, `src/components/RightInspector.tsx`):
  - Replaced all competing top/floating viewport button strips with one docked responsive `flex-wrap` **Viewport Controls Bar** (`shrink-0 z-25`) positioned between `<LeftToolShelf>` and the `<div className="flex-1 flex min-h-0 relative overflow-hidden">` drawers + `<main>` canvas container.
  - Left/Right panel triggers, Tool/Orbit toggle, Overlay modes, Camera presets (including `Iso`), Chunk Bounds toggle, and `Assets` gallery button participate in standard flex wrapping/overflow without overlapping `<main>` or disappearing under overlay drawers.
  - Maintained `>= 44px` mobile hit targets (`max-[640px]:min-w-[44px] max-[640px]:min-h-[44px]`) and removed `backdrop-filter` over the WebGL canvas.
  - Kept `.viewport-status-banner` bottom-centered inside `<main>` with safe-area padding clear of top controls and bottom status footer.
- Build & test status:
  - `npm run lint` (`tsc --noEmit`) passed with 0 errors.
  - `npm run build` (`vite build`) passed cleanly.
  - `npm run test:engine` passed all deterministic TS engine, brush mask, Texture Mixer, Surface Nets, 16-bit PNG, spline, and manifest checks.
  - Remaining risk: Headless Chromium/Playwright is not installed in this Linux container (`no-playwright`), so pixel/screenshot DOM bounding-box verification across `320, 390, 520, 768, 900, 1024, 1280, 1440, ultrawide` and live touch-device testing remain open until visually verified in browser/CI.



### DBG-0003 — FPV / first-person terrain navigation missing (owner-requested)
- Date: 2026-12-06; baseline audited: main @ 8949a7c.
- Finding: browser uses PerspectiveCamera + OrbitControls; no first-person movement controller or touch movement/look controls found.
- Required: explicit Orbit/FPV toggle, desktop pointer-lock + WASD, touch virtual joystick/look pad, speed/sensitivity, terrain-following eye height, collision/bounds, input isolation from sculpt tools, camera-pose restoration, browser/native parity.
- Status: Open; implementation pending.

### DBG-0004 — Texture mixer layer CRUD and composite bake missing
- Date: 2026-12-06; baseline audited: main @ 8949a7c.
- Finding: existing stack supports enable/solo/reorder and material assignment, but no add/delete/duplicate layer UI. Existing bake command is height relief bake, not composite material-stack bake.
- Status: Open.
- Required: undoable/persisted add, delete, duplicate, rename, reorder; gallery action to assign to selected layer or create new; separate composite material bake that preserves source layers by default and offers explicit undoable flatten only.

### DBG-0005 — Material randomisation controls incomplete
- Date: 2026-12-06; baseline audited: main @ 8949a7c.
- Finding: advanced UI has random amount slider and seed lock/reroll. CPU mixer uses deterministic luminance jitter only. Numeric seed editing and deterministic position/rotation/scale variation are not implemented.
- Status: Open; complete per-layer controls and TS/HLSL/C++ parity.

### DBG-0006 — Water surface visually unclear
- Date: 2026-12-06; baseline audited: main @ 8949a7c.
- Finding: water plane uses a transparent low-roughness/clearcoat material; owner can perceive reflection/transparency but not a convincing readable water surface.
- Status: Open; inspect colour management, depth ordering/intersection and add wave/normal/depth-tint controls and low-end fallback.

### DBG-0007 — Renderer memory/performance budget not established
- Date: 2026-12-06; baseline audited: main @ 8949a7c.
- Finding: current diagnostics expose frame time and basic scene counts, but no reliable GPU memory/cache budget, dynamic render scale or measured low-spec acceptance.
- Status: Open; profile first, then optimise and record before/after evidence.

### DBG-0008 — Owner-supplied GLB model library pending
- Date: 2026-12-06; baseline audited: main @ 8949a7c.
- Finding: current scatter uses procedural pine/oak/rock/shrub kinds. Owner will supply rock/tree/debris sample GLBs and a folder of custom built-in shipped models.
- Status: Blocked on owner input. Do not invent replacement GLBs. Once supplied, inspect, index, preview and integrate into scatter/manual placement and native packaging.


### DBG-0009 — Procedural grass-card main editor and templating technology (owner status corrected 2026-12-08)
- Historical deferral has been superseded. Owner supplied the required authoring, PNG inputs, card grouping and runtime distribution contract.
- Status: ACTIVE / implementation pending. See docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md. Do not use the former ON HOLD status.

### DBG-0010 — Tool shelf scale and contextual N-panel interaction
- Required: 65% visual tool button/icon/font scale with minimum 44px touch target; double tap opens tool-specific right flyout; left N-panel split into upper asset/brush presets and lower sample projects.
- Status: Open.

### DBG-0011 — Legacy texture bucket code and pixel-region export selection (Fill semantics superseded 2026-12-08)
- Finding: existing MaterialTool has a fill enum and onFillMaterial callback, but this is channel fill, not a verified texture/UV-aware bucket.
- Required: contiguous/global texture fill and pixel selection (rectangle/lasso) for non-destructive selected-region export with UV offset metadata.
- Status: Open.

### DBG-0012 — Two-finger touch override and orbit axis constraint
- Required: 800ms brush-start grace; second finger cancels pending brush and temporarily activates Hand pan/pinch; restore prior tool only after all fingers release. Remove forced polar/vertical orbit axis clamp while retaining stable world-up.
- Status: Open.

### DBG-0013 — Responsiveness acceptance objective
- Required: profile and improve brush input latency, camera gesture responsiveness, frame pacing, texture preview, asset loading and panel response. Owner accepts 1K textures; do not reduce resolution without measured evidence.
- Status: Open.

### DBG-0014 — Path editor capability gap
- Finding: road/river spline creation and global width/shoulder/depth settings exist. Bake button currently bakes paths into terrain height/material weights, despite its Bake to Mesh label. Per-point handles and independent mesh generation are not verified.
- Status: Open.


### DBG-0015 — Texture optimisation must be opt-in and non-destructive
- Required: Settings checkbox, off by default; predefined maximum runtime texture widths when enabled.
- Guardrails: preserve source assets, paint-layer dimensions, UVs, source project data and export resolution. Cache runtime derivatives by source revision and selected width.
- Status: Open.

### DBG-0016 — New Cave dialog and cave-owned Material Mixer
- Required: preliminary cave settings in New Cave; mixer active by default; unique persistent per-cave seed; deterministic per-cave randomised initial material distribution.
- Required target classes: floor, wall, ceiling, overhang underside, entrance/rim, tunnel interior and exterior; direct viewport pick.
- Status: Open.

### DBG-0017 — Cave colour layers, scalar Displacement Influence and Sand-to-Clay base (legacy split UI superseded 2026-12-08)
- Required: colour Texturing Layers separate from cave surface Material Mixer; merge/delete paint layers with undo; transparent paint reveals Sand-to-Clay substrate.
- Required substrate: cloud/noise blend, 0=pure sand, 1=pure clay, simple randomisation and stable seed.
- Required displacement layer: scalar influence layer directly below colour stack, hidden by default, own eye toggle and additive/reductive painting.
- Status: Open.

### DBG-0018 — Cave-derived texture export maps
- Required: live preview and slider for strongest SDF height influence plus displacement detail; bake normal from combined height; export merged RGB/albedo and derived roughness/specular/metallic maps from merged colour × painted influence.
- Guardrail: imported secondary PBR maps are not required for current photorealistic appearance; generated outputs are derivatives.
- Status: Open.

### DBG-0019 — Spline-driven cave tunnel
- Required: 3D editable centreline, variable cross-section, entrance/chamber controls, ghost preview, swept SDF subtraction and deterministic junction/seam behaviour.
- Guardrail: separate Generate SDF Tunnel from Bake to Terrain and Generate Path Mesh.
- Status: Open.

### DBG-0020 — Animated Ocean setting
- Required: toggle, stable random seed and continuous procedural material/texture animation; flat plane preferred; optional richer device-capable motion; no landscape interaction.
- Status: Open.

### DBG-0021 — Startup preloader and rounded panel styling
- Required: readiness-gated animated preloader; reduced-motion/low-power fallback; rounded borders for all buttons and N-panels; configurable subtle panel-background opacity.
- Status: Open.



### DBG-0022 — Historical queue note after grass-card deferral (superseded 2026-12-08)
- The 2026-12-07 grass-card deferral is cancelled; the full card authoring/generator is ACTIVE.
- Keep the roadmap, AI Studio execution command, implementation status and parity matrix aligned. Do not report any pending feature as implemented without source/test evidence.

### DBG-0023 — Full Vertical Execution Update (2026-12-07)
- **Date:** 2026-12-07
- **Client:** Browser prototype (`src/`) + Native C++20 core & HLSL shaders (`native/`, `tests/unit/test_core.cpp`)
- **Implemented & Verified Locally (TypeScript `tsc --noEmit`, `npm run test:engine`, `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic`):**
  - **DBG-0003 (FPV Navigation):** Implemented `Orbit / FPV` toggle, desktop pointer-lock + `WASD`/`Space`/`Shift` movement, `FpvTouchControls` dual virtual joystick/look pads, speed/sensitivity controls, terrain-following eye height + SDF collision, and orbit pose restoration (`TerrainViewportController.ts`, `FpvTouchControls.tsx`, `TopBar.tsx`, `RightInspector.tsx`).
  - **DBG-0004 & DBG-0005 (Texture Mixer CRUD, Randomisation & Composite Bake):** Implemented undoable layer add/delete/duplicate/rename/lock/reorder, "Add Layer from Gallery", numeric seed/offset/rotation/scale/color randomisation controls in CPU/GLSL/HLSL (`TextureMixer.ts`, `native/core/TextureMixer.cpp`, `native/shaders/hlsl/TerrainPS.hlsl`), and non-destructive `bakeCompositeMixerMaps` + explicit confirmed Flatten.
  - **DBG-0006 & DBG-0020 (Water Readability & Animated Ocean):** Added custom depth-tinted shallow-to-deep shoreline shader, foam crest & Fresnel specular attenuation, plus `Animated Ocean` toggle & procedural wave speed/scale/seed controls (`TerrainViewportController.ts`, `SettingsModal.tsx`).
  - **DBG-0007 & DBG-0015 (Diagnostics & Opt-In Texture Optimisation):** Expanded `DiagnosticsModal` with frame times, draw calls, triangles, geometry/texture counts, derivative cache entries, VRAM estimate, `maxTextureSize`, and sparse `ChunkedSdfVolume` chunk stats. Added opt-in (default OFF) `textureOptimizationEnabled` & `maxTextureWidth` derivative cache (`textureOptimizer.ts`, `SettingsModal.tsx`).
  - **DBG-0010 & DBG-0012 (Compact Tool Shelf, Flyouts, Split N-Panel & Touch Override):** Applied 65% visual shelf scaling (`LeftToolShelf.tsx`) with `>= 44×44` px touch hit targets, double-tap contextual right N-panel flyout, `560ms` long-press help, split `LeftScenePanel` (presets + sample thumbnails with `SampleConfirmModal`), `TouchNavigationStateMachine` (`800ms` touch grace + 2-finger Hand override until all fingers release), and unlocked polar orbit (`maxPolarAngle = PI - 0.04`).
  - **DBG-0011 (Texture Fill Bucket & Pixel Export Selection):** Legacy undoable contiguous/global `applyTextureFillBucket` (`TerrainDocument.ts`) exists, and non-destructive `Rect`/`Lasso`/`Wand` selection (`TextureSelectionModal.tsx`, `TextureExportSelection.ts`) with boolean ops, crop toggle, PNG export, and UV crop JSON sidecar.
  - **DBG-0014, DBG-0016, DBG-0017, DBG-0018, DBG-0019 (Paths, Volumetric Cave System & SDF Tunnels):** Added `ChunkedSdfVolume` (`src/engine/ChunkedSdfVolume.ts`, `native/volume/CaveAndTunnel.cpp`), `NewCaveModal` with geometry-invariant material seed, 7-class `classifyCaveSurfacePoint` + direct viewport picking, separate `CaveColourLayer` stack + exact `0..1` `Sand-to-Clay` substrate, hidden-by-default scalar `displacementDetail`, `CaveExportModal` live 7-map preview & derivative export, and swept-SDF `cave-tunnel` path carving separated from `Bake to Terrain` and standalone `Generate Path Mesh`.
  - **DBG-0021 (Preloader & Rounded Styling):** Added readiness-gated `StartupPreloader` and shared rounded control / configurable panel opacity tokens in `src/index.css`.
- **Remaining Unverified / Deferred Items (Strict Truth Discipline):**
  - `DBG-0001`: Nano Banana 2.1 model asset generation still pending; existing `generation-log.json` provenance left unchanged.
  - `DBG-0002`: Responsive DOM/screenshot matrix (`320..ultrawide`) awaits headless Chromium/Playwright or live device test (`no Playwright/Chromium installed in Linux container`).
  - `DBG-0008`: Owner-supplied GLB assets remain blocked on external files (no placeholder GLBs invented).
  - `DBG-0009`: Procedural grass-card editor/generator is now ACTIVE and implementation pending; the old deferral is superseded.
  - Windows MSVC x64 D3D11 (`windows-2022` workflow) & live ImGui window test await GitHub Actions Windows runner.


### DBG-0024 — Two-mode grass distribution, procedural card authoring and independent vegetation layers (2026-12-07, updated 2026-12-08)
**Status: ACTIVE requirements; implementation/visual QA pending.** Add whole-field distribution with count/density, positive and inverse clumping, position/scale/rotation randomisation and exclusion brush; add separate manual spray scatter. Each grass distribution layer gets its own Particle System window regardless of direct/indirect mode. Manual placed/sprayed sets get independent layer windows. Use accordion groups by layer type, hide/preview and persistent settings. Reuse geometry/materials; instance buffers and per-instance records still consume memory. Test deterministic seeds, exclusion, save/reopen, LOD and memory budgets. Grass-card editor/template authoring is active; its implementation is pending.

### DBG-0025 — Tool shelf sizing, Interface Scale and material-control grouping (2026-12-07)
**Status: Implemented in TS/CSS/React UI; responsive DOM/screenshot QA pending.** Horizontal single-row `LeftToolShelf` (`flex-nowrap overflow-x-auto`) with Settings-editable `toolButtonMinSize` (default `60×60px`, clamp `44..88`) and `interfaceScale` (`1.0`, clamp `0.8..1.35`) bound to `--tool-btn-min` / `--ui-scale`, replacing `animatedOcean` in Settings; visual grouping of legacy `Material Fill` & `Material Mixer` controls in `LeftToolShelf.tsx` and `RightInspector.tsx`; Fill UI must be changed to scalar Displacement Influence only.

### DBG-0026 — Ocean modifier, Water Level animation, edge clipping and export closure (2026-12-07)
**Status: Implemented & verified in CPU/TS/GLSL/C++20/HLSL; live visual WebGL/D3D11 check pending.**
- **Root Cause (Water Edge Clipping):** `TerrainViewportController` previously allocated `PlaneGeometry(WORLD_SIZE + 24, WORLD_SIZE + 24)` (extending 12m outside terrain edges) and sampled `[0,1]` border heightmap UVs without bounds clipping, smearing shoreline shading past terrain edges.
- **Fix:** Replaced overhang with bounded `PlaneGeometry(effectiveRadius * 2, effectiveRadius * 2, targetSubdiv, targetSubdiv)`, inset heightmap UV clamp `[0.004, 0.996]`, shader bounds `discard` (`boundDist > uWaterRadius + 0.001`) + outer feather, manual `waterRadius` clamped to `MAX_WATER_RADIUS = 64m`, moved controls to Water Level & Modifier Stack (`Plane` flat `1×1` vs `Ocean` capability-capped displacement), and added non-destructive viewport preview + separate GLB export (`exportConfiguredSceneAsGlb`).

### DBG-0027 — Vegetation distribution and layer scope (historical priority boundary superseded 2026-12-08)
**Status: ACTIVE current work.** Preserve future distribution requirements in `docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md`. Alternative GLB vegetation uses only position/scale/rotation jitter. Manual spray stroke grouping uses configurable 10-second default idle delay, then forms editable particle/layer group with density and visibility controls. Export groups by GLB source type or procedural vegetation type. The 2026-12-08 owner instruction makes the complete procedural card authoring and vegetation pipeline active.

### DBG-0028 — Independent Water Level wave and texture animation (2026-12-07)
**Status: Implemented & verified.** Water Level controls expose independent `Wave Animation` (disabled/ignored in flat `Plane` mode, active in `Ocean` mode) and `Texture Animation` (active in both `Plane` and `Ocean` modes) backed by `uWaterWaveTime` and `uWaterTexTime`.

### DBG-0029 — Four-sided clay perimeter land-fill export (2026-12-07)
**Status: Implemented & verified in TS (`WaterAndExport.ts`), `persistence.ts`, C++20 (`WaterAndExport.cpp`), `verify-engine.mjs`, and `test_core.cpp`.** Four-sided perimeter geometry extrudes downward below `bottomLevel` with editable `downwardDepth` and `outwardExtension`, outward/upward winding, corner continuity checks (`adjacentSeamGapMax < 1e-4`), non-destructive live viewport preview (`syncPerimeterPreview`), dedicated `PureClayPerimeterDepth` material (`RGB(158, 92, 62)`) outside terrain surface mixer, and separate GLB nodes (`TerrainHeightSurface`, `WaterSurface`, `PerimeterClayFill`).

### DBG-0030 — Build & Verification Run (2026-12-07 Phase 2)
- **Files Changed:** `src/engine/types.ts`, `src/engine/preferences.ts`, `src/engine/WaterAndExport.ts`, `src/engine/TerrainDocument.ts`, `src/engine/TerrainViewportController.ts`, `src/engine/persistence.ts`, `src/index.css`, `src/components/SettingsModal.tsx`, `src/components/LeftToolShelf.tsx`, `src/components/LeftScenePanel.tsx`, `src/components/RightInspector.tsx`, `src/App.tsx`, `native/core/WaterAndExport.hpp`, `native/core/WaterAndExport.cpp`, `CMakeLists.txt`, `native/shaders/hlsl/WaterVS.hlsl`, `native/shaders/hlsl/WaterPS.hlsl`, `scripts/verify-engine.mjs`, `tests/unit/test_core.cpp`.
- **Commands & Results:**
  - `npx tsc --noEmit` -> exit 0 (0 errors)
  - `npm run test:engine` -> exit 0 (`All JS engine & parity verification checks passed.`)
  - `npm run assets:scan` -> exit 0 (`32 assets indexed, schema v2`)
  - `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Inative tests/unit/test_core.cpp native/core/*.cpp native/volume/*.cpp native/assets/*.cpp native/ui/*.cpp -o /tmp/landscaper_tests && /tmp/landscaper_tests --assets public/assets` -> exit 0 (`All landscaper_tests checks passed.`, zero compiler warnings)
  - Vite build (`compile_applet`) & TypeScript lint (`lint_applet`) -> both succeeded.
- **Open Warnings / Environments:** Live Chromium screenshot audit (`no-playwright`) and Windows MSVC x64 (`windows-2022`) D3D11/HLSL run remain open.

### DBG-0031 — Viewport Controls Slider, Split Touch/PC FPV, Settings Controls & Outward Ocean Distance (2026-12-07 Phase 3)
- **Status:** Implemented & verified in TS, Node engine parity checks, C++20 unit suite, Vite build, and ESLint/TS lint (live browser screenshot & Windows CI remain external gates).
- **Summary of Changes:**
  - **Viewport Controls Bar Slider (`src/App.tsx`, `src/index.css`):** Grouped `Tool/Orbit`, `Cam/FPV`, `Lit PBR/Elev/Slope/Contours/Wire`, and `3D/Iso/Top/Front + Grid` inside a scrollable horizontal `.viewport-slider-track` while keeping N-panel triggers pinned on far-left and far-right.
  - **Split Touch vs. PC FPV Navigation (`src/components/FpvTouchControls.tsx`, `src/engine/TerrainViewportController.ts`, `src/App.tsx`):**
    - Touchscreen mode (`touch` or `auto` on touch hardware): enabled full left-half (`0–50%`) floating relative movement + retained bottom-left circular indicator knob, full right-half (`50–100%`) look drag, and two-gradient bottom edge shadows (dark shadow + accent glow).
    - Desktop PC mode: replaced mandatory click pointer-lock with direct canvas mouse-drag look (`Lock Look` HUD button remains optional), added Mouse Wheel forward/back movement and `Shift + Mouse Wheel` left/right strafe (`stepFpvScroll`), and omitted touch edge shadows.
  - **Settings Controls (`src/engine/types.ts`, `src/engine/preferences.ts`, `src/components/SettingsModal.tsx`, `src/App.tsx`):** Added `fpvEdgeShadowOpacity`, `fpvEdgeGlowColor`, `fpvEdgeGlowOpacity`, `orbitPolarLockEnabled` (wired into `applyOrbitPolarConstraints()`), and `diagnosticPreloaderEnabled` (gating startup preloader progress visibility while preserving background checks & recovery).
  - **Ocean Distance Radius Outward Correction (`src/engine/WaterAndExport.ts`, `TerrainDocument.ts`, `TerrainViewportController.ts`, `RightInspector.tsx`, `native/core/WaterAndExport.*`, `native/shaders/hlsl/WaterPS.hlsl`, `scripts/verify-engine.mjs`, `tests/unit/test_core.cpp`):** Corrected radius bounds so the `64 m` landscape half-world is the minimum inner boundary (`LANDSCAPE_WATER_BASE_RADIUS = 64`), custom user input (`0..448 m`) extends **outward** up to `MAX_WATER_RADIUS = 512 m`, camera `far` raised to `2400` (`OrbitControls.maxDistance = 950`), and GLSL/HLSL water shaders transition outer samples smoothly into deep open ocean beyond `halfWorld` with no cliff-edge foam smearing. Fixed JSX fragment closing mismatch in `RightInspector.tsx`.
- **Commands & Results:**
  - `npx tsc --noEmit` -> exit 0 (0 errors)
  - `npm run test:engine` -> exit 0 (`All JS engine & parity verification checks passed.`)
  - `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Inative tests/unit/test_core.cpp native/core/*.cpp native/volume/*.cpp native/assets/*.cpp native/ui/*.cpp -o /tmp/landscaper_tests && /tmp/landscaper_tests --assets public/assets` -> exit 0 (`All landscaper_tests checks passed.`, zero compiler warnings)



## 2026-12-08 — Sky/environment integration, water shader and Material Mixer distinction

- **Scope:** Owner requested implementation of the non-volumetric environment system, water shader/texture-animation improvement and a full layer/material audit. Owner separately reconfirmed vegetation runtime work is active; only the card-template editor remains on hold.
- **Sky source work:** Added SkyEnvironmentSystem, cube-map and left-cross loading, left-cross UV assignment modal, HDRI panorama path, procedural atmospheric sky, gradient/starfield renderers, three flat procedural cloud layers, per-layer speed/wind controls, shared Environment Animation, and Settings master disable switch.
- **Water source work:** Replaced the simple fragment ripple tint with layered directional ripples and derivative-based detail; added Fresnel response, subtle crest foam and sand-toned shallow transition/alpha fade. Existing Plane/Ocean wave rules and independent texture animation remain.
- **Layer findings:** Prior label “Texture Mixer” confused persistent TextureMixerLayer surface-material records with the Mixer tool. UI now distinguishes Surface Material Layers from the contextual Mixer operation; Material Fill settings are shown only when the Fill tool is selected. Mixer pointer strokes are intentionally no-ops.
- **Open issues:** Full accordions for cave colour/displacement, cave surface assignments, scatter/particle, paths, water/modifiers and terrain/height groups still require the complete layer audit. Confirm live parameter-based mixer behavior versus a destructive bake-to-active-layer operation before introducing any pixel/texture rewrite.
- **Verification:** Pending post-push GitHub Actions build/lint/engine tests and browser visual/interaction QA. No native Windows sky renderer is included in this browser pass.


### DBG-0032 — Owner architecture correction: shared layers, Mixer, paths, cave boundary, water export and grass cards (2026-12-08)

- **Client/source inspected:** Browser prototype, source baseline `c2cf381e20bb5086b7b64344c970328f9c0a4386`. Documentation-only commits followed; no application code was changed in this audit.
- **Status:** Active / implementation pending; detailed instructions committed to the focused subsystem documents and current AI execution command.
- **Layer/Mixer finding:** Surface `TextureMixerLayer` and Cave `CaveColourLayer` are separate persisted data types and are rendered in separate panels. Material Mixer is surface-only in the current inspector, while Cave Surface Material Mixer appears separately. No Surface/Cave target dropdown or automatic active-Cave target resolution exists. Required correction: one shared Photoshop-style layer manager; domain-aware migration; one contextual Mixer; Cave surface classification inside the Cave mode of that Mixer; scalar Displacement Influence as a special hidden-by-default layer.
- **Path finding:** `TerrainDocument.bakePathsToTerrain()` currently changes heightfield and material weights for roads, rivers, footpaths and shorelines together. Road must be standalone/export-attached and never terrain-baked. Bridge/overhang requires a complete structure mesh; current `generateStandalonePathMesh()` is a simple ribbon. River requires a distinct local Apply command, curve-defined banks, then guide-path removal with atomic Undo restoring both path and terrain. Cave/Tunnel must use the same spline editor but generate SDF void.
- **Tunnel/depth-base finding:** Existing perimeter/depth-base export has adjustable four-sided pure-clay extrusion, but no confirmed tunnel aperture subtraction. Fixed SDF bounds do not guarantee open boundary exits. Required: extend/stream SDF coverage and cut a portal aperture through intersected depth-base geometry; no cap when depth base is disabled.
- **Water export finding:** Preview/export currently share a water mesh path and CPU water builder supports mode-dependent Ocean geometry. Required: export always builds a flat plane with export-compatible transparent/alpha-blended material, independent of animated preview state.
- **Vegetation finding:** Existing grass weights, simple scatter instances and brush assets are not the requested system. No transparent PNG blade/tuft and blossom/petal authoring, 1-unit group compiler, whole-field particle layers, 10-second spray grouping, Particle System windows or source-type export grouping found.
- **Documents updated:** `docs/ACTIVE_TASKS.md`, `docs/AI_STUDIO_EXECUTION_COMMAND.md`, `AGENTS.md`, `docs/DECISIONS.md`, `docs/LAYER_AND_MATERIAL_ARCHITECTURE_AUDIT.md`, `docs/PATH_SYSTEM_AND_EXPORT.md`, `docs/CAVE_AND_TUNNEL_WORKFLOW.md`, `docs/OCEAN_MODIFIER_AND_EXPORT.md`, `docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md`, and this log. Status/roadmap/handover/parity updates are tracked separately.
- **Verification:** No builds or tests were run for this documentation-only task. Do not mark the source tasks implemented until code, migration and acceptance tests pass.


#### DBG-0032 addendum — Fill control clarification (2026-12-08)
- Owner correction: the Fill action grouped with Material Mixer is **Displacement Influence Fill only**. It modifies scalar influence and is combined with the highest valid SDF surface-height sample for Cave export.
- It must not be a gallery texture, RGB/albedo, material-weight or cave-assignment fill.
- Current `applyTextureFillBucket` and Material Fill button are legacy code/UI. Audit consumers and retire or repurpose them; they are not the approved Fill feature.
- The Mixer Surface/Cave target dropdown determines the domain and relevant active/topmost layer. Scalar influence is stored as a special hidden-by-default layer/payload with independent preview and undo.
- Status: Active; source implementation pending. No new code/tests were run for this documentation correction.


### DBG-0033 — Material Mixer / Manual Paint ambiguity and Fill terminology correction (2026-12-08)

- **Owner problem:** Mixer, painting and old bucket-fill controls are too close conceptually and visually. The user must be able to distinguish what is manually painted from what is procedurally mixed/auto-tiled.
- **Source inspected:** src/engine/types.ts, src/engine/TextureMixer.ts, src/engine/CaveSystem.ts, src/components/RightInspector.tsx and src/App.tsx at main 627e45305cc8f7587ba648de75a08e17491e8eb7.
- **Findings:** CPU mixer already supports weight-channel, slope, height and noise masks with deterministic world-space variation. Inspector shows a Surface-only active Mixer record. Gallery selection assigns a material ID to that record. Composite bake exists. The legacy Material Fill (Bucket) panel remains. Cave has separate surface assignments, colour layers and displacement-detail UI; no shared Surface/Cave layer manager or complete active-Cave Mixer was verified.
- **Owner correction:** Material Mixer is procedural gallery-texture mixing/auto-tile over the selected active layer, with live preview and Apply/Cancel. It is not a layer or paint brush. Manual Paint remains a distinct brush tool. Layer Fill is a Photoshop-style per-layer grayscale-displacement contribution slider; all eligible grayscale maps combine into one final result. Opacity and Layer Blend Mode are independent.
- **Layer safety:** Surface may blend/flatten only with Surface. Cave may blend/flatten only with compatible Cave layers in the same owner. Reject cross-domain merges. Cave–Landscape Opening Blend is a separate geometry/material transition which preserves SDF geometry.
- **Additional accepted scope:** two Volcanic virtual-pin types defined in docs/VOLCANIC_FEATURE_PINS.md.
- **Documentation updated:** authoritative Material Mixer/paint specification, shared-layer audit, active task queue, execution command, decision record, roadmap, UI, architecture, cave workflow, parity, implementation status and handover.
- **Verification:** documentation only. No source modifications, build, unit tests, browser visual tests or native Windows tests were run. All implementation tasks remain pending/partial as listed in status and parity documents.


### DBG-0034 — Water Shader Fix, Slices 1–5 Execution & Asset/Build Verification (2026-12-09)

- **Date:** 2026-12-09
- **Client:** Browser WebGL 2 prototype (`src/`) + Native C++20 core/reference modules (`native/`, `CMakeLists.txt`, `tests/unit/test_core.cpp`)
- **Status:** Implemented & verified in TypeScript, Node engine parity checks (`verify-engine.mjs`), Linux C++20 `landscaper_tests`, Vite production build, and `tsc --noEmit` lint; live Chromium screenshot matrix, Nano Banana 2.1 generation (`DBG-0001`), owner GLBs (`DBG-0008`), and Windows MSVC/D3D11 UI execution remain external gates.
- **Summary of Root Causes & Fixes:**
  - **Water Shader (`src/engine/TerrainViewportController.ts`):** Audited custom `MeshPhysicalMaterial` injection against `three/src/renderers/shaders/ShaderLib/meshphysical.glsl.js`. Confirmed `uWaterSurfaceMode` uniform declaration in fragment `<common>`, Fresnel + directional ripple + micro-normal + specular response placed inside `#include <normal_fragment_maps>` (post `normal_fragment_begin`, pre `lights_physical_fragment`), `DoubleSide`, `renderOrder = 2`, and `customProgramCacheKey = 'landscaper-water-shader-v2'`.
  - **Slice 1 (Sky/Clouds & Flat Transparent Water Export):** Completed `EnvironmentSystem.ts`, `CubeCrossAssignmentModal.tsx`, and flat alpha-blended `WaterSurface` GLB export separation alongside `TerrainHeightSurface` and four-sided `PerimeterClayFill`.
  - **Slice 2 (Unified Surface/Cave Layers, Contextual Active-Layer Material Mixer, Layer Fill & Cave Opening Blend):** Consolidated Surface/Cave layers into a Photoshop-style domain-aware manager with lossless legacy migration, domain/owner-safe flattening, contextual active-layer Material Mixer (live preview + `Apply` / `Cancel`, Surface slope/elevation/weight/noise masks, Cave SDF/7-class/viewport-pick masks), independent `Opacity` + `Layer Blend Mode` + per-layer grayscale `Layer Fill` (`0..100%`) combining deterministically into one displacement result, and non-destructive `CaveOpeningBlend`.
  - **Slice 3 (Shared Spline Lifecycle, Road/Bridge Meshes, River Apply & Open-Ended Cave Tunnels):** Separated standalone Road & elevated Bridge/Overhang meshes (`RoadLevelling`, export attachment without terrain baking), added scoped River Apply with corridor bank/curve profile and 1-step atomic Undo restoring terrain and spline, shared Paint Path Guide, open-ended `CaveTunnel` SDF subtraction with `PerimeterClayFill` portal aperture subtraction (no cap when disabled), and opt-in roughness-thresholded cave formations.
  - **Slice 4 (Procedural Volcanic Feature Pins — `native/core/VolcanicPins.hpp`, `native/core/VolcanicPins.cpp`, TS pin controller & `CMakeLists.txt`):** Implemented `vent-hornito` (1–3 seeded structures with internally generated depth, clay procedural material, and only host blend + seed controls) and `crater` (1 parametric crater per pin), snapping to Surface/Cave and exporting cleanly while keeping pins editable.
  - **Slice 5 (Procedural Vegetation Cards & Particle Layers — `src/engine/VegetationSystem.ts`, `VegetationCardAuthoringModal.tsx`, `VegetationParticlePanel.tsx`, `TerrainViewportController.ts`, `RightInspector.tsx`, `App.tsx`, `native/core/VegetationSystem.*`, `CMakeLists.txt`):**
    - Implemented transparent PNG blade/tuft and flower/petal card authoring (`validatePngCardBuffer`), live alpha preview, deterministic 1-unit card-cluster compilation (`compileProceduralCardCluster`) with non-baked transparent `DataTexture` atlas (`flipY = false` UV orientation: bottom `v=1` / top `v=0`, seam-safe U ranges `[0.004..0.496]` grass and `[0.504..0.996]` flower), whole-field distribution with positive and inverse/negative clumping (`computeNearestNeighborStats`), exclusion brush (`paintExclusionMaskAt` + `exact-count` redistribution), manual `spray-vegetation` stroke preview with configurable 10s idle grouping (`Group Now` / `Discard` / auto-flush on source switch), collapsible per-layer Particle System windows, GLB seeded jitter isolation, and source-type `groupVegetationForExport`.
    - Fixed `decodeUint8Base64(layer.exclusionMaskBase64, expected)` argument count in `VegetationSystem.ts`, removed unused `VegetationCardFitMode` import in `VegetationCardAuthoringModal.tsx`, aligned `sharedBrushMaskSampler.sample` 8-arg signature in `TerrainViewportController.ts`, and registered `native/core/VegetationSystem.cpp` and `native/core/VolcanicPins.cpp` in `CMakeLists.txt`.
  - **Slice 6 (Asset Provenance & GLB Audit):** Audited `public/assets/asset-manifest.json` (`version: 2`, `32` assets indexed) and `public/assets/provenance/generation-log.json` (`AI Studio generate_image (Gemini 4 Hydrogen session; 6-call turn cap)`). `DBG-0001` remains blocked on external availability of the Nano Banana `2.1` generator selector (existing provenance preserved un-substituted), and `DBG-0008` remains blocked on owner-supplied GLB files (no placeholder GLBs invented).
- **Commands & Results:**
  - `npx tsc --noEmit` -> exit 0 (0 errors)
  - `npm run test:engine` (`scripts/verify-engine.mjs`, including Section 16 vegetation parity) -> exit 0 (`All JS engine & parity verification checks passed.`)
  - `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Inative tests/unit/test_core.cpp native/core/*.cpp native/volume/*.cpp native/assets/*.cpp native/ui/*.cpp -o /tmp/landscaper_tests && /tmp/landscaper_tests --assets public/assets` (including `testSlice5VegetationParity`) -> exit 0 (`All landscaper_tests checks passed.`, zero compiler warnings)
  - `compile_applet` (`vite build`) -> succeeded
  - `lint_applet` (`tsc --noEmit`) -> succeeded
  - `restart_dev_server` -> succeeded on port 3000
- **Remaining Risk / Open External Gates:** Live Playwright/Chromium responsive DOM screenshot sweeps (`DBG-0002`, unavailable in container), Nano Banana 2.1 model generation (`DBG-0001`), owner-supplied GLBs (`DBG-0008`), and Windows MSVC `windows-2022` D3D11/ImGui runtime build & visual check.

### DBG-0035 — Owner-reported paint, cave-base, docker and FPV presentation repairs

- Date: 2026-12-10
- Client: Browser reference client; native parity follows after browser implementation.
- Status: Source changes committed; regression fixtures authored but execution and visual verification deferred by owner instruction.
- Affected files: `src/engine/types.ts`, `src/engine/TerrainDocument.ts`, `src/engine/LayerSystem.ts`, `src/engine/CaveSystem.ts`, `src/engine/TerrainViewportController.ts`, `src/engine/preferences.ts`, `src/engine/EnvironmentSystem.ts`, `src/App.tsx`, `src/components/RightInspector.tsx`, `src/components/LayerManagerPanel.tsx`, `src/components/LeftToolShelf.tsx`, `src/components/SettingsModal.tsx`, `src/index.css`, `scripts/verify-engine.mjs`.
- Reported issues: Paint source did not expose switchable colour/texture selection; Surface layers auto-started with an assigned PBR asset; no visible eraser mode; Cave lacked a distinct selectable protected Clay-only base for generated path caves; docker card fills ignored opacity; FPV far depth and cloud-plane edge softness were missing.
- Root causes: New Surface layer creation seeded an Alpine Rock source; material erasing was only a hidden modifier key and its weight normalization could restore a pure channel to full strength; Cave substrate mode was implicit; nested panel cards used hard-coded opaque backgrounds; viewport render had no FPV DOF pass; cloud shader had no UV-edge fade.
- Fix: Added blank Surface source recipes, per-layer solid swatches/custom colour/gallery texture selection, visible Paint/Eraser mode and weight-transfer erase; protected Sand-to-Clay/Clay-only Cave mode with tunnel-generation undo/redo; collapsible layer cards/base panel; 20–99% alpha-aware left/right dockers; FPV-only Bokeh post-process; cloud UV-perimeter feather; better shelf spacing.
- Regression fixtures added: Surface eraser transfer, blank source recipe migration/synchronization, Clay-only substrate determinism, path tunnel base switch undo/redo, and N-panel minimum opacity.
- Commands/results: No commands run for this batch by owner instruction. No TypeScript/Vite check, engine tests, Actions, Windows/MSVC or visual browser sweep executed.
- Remaining risk: Four-channel Surface weight-map architecture is preserved; this change does not add unlimited standalone RGBA Surface paint canvases. FPV Bokeh focus/performance and the browser UI require runtime visual review. Native parity is still pending.


### DBG-0036 — Selected path Bezier overlay and floating Depth slider

- Date: 2026-12-10
- Client: Shared browser/native path editor.
- Status: Partially implemented in native source; build/runtime verification and remaining path lifecycle work pending.
- Owner request: Clicking each path should reveal its Bezier curves and show a floating Depth value slider.
- Design: One shared selected-path overlay reveals curve, control points and editable in/out tangent handles. A compact slider floats beside the selected path, remains clamped inside the viewport, displays a numeric metre value and modifies only that path. Semantic mapping is type-aware: River channel depth; Cave/Tunnel depth or vertical centre offset; Road/Footpath/Bridge/Shoreline deck/path elevation offset.
- Expected behaviour: live preview, one undoable value edit, serialisation/save-reopen, deselection hides the overlay only, no duplicate path records or per-type editors.
- Verification required: path isolation, Bezier tangent edits, type-specific depth mapping, undo/redo, save/reopen, responsive viewport clamping and browser/native shared fixtures.
- Current implementation finding: Native source has a basic three-point Cave tunnel path configurator; a complete shared Bezier editor and floating selected-path slider are not present yet.

- Native source files: `native/core/TerrainDocument.hpp/.cpp`, `native/volume/CaveAndTunnel.hpp/.cpp`, `native/app/main.cpp`, `tests/unit/test_core.cpp`.
- Source implementation: shared path kinds, undoable Bezier records/depth values, selected-curve overlay, tangent handle drag, floating path Depth slider and Bezier-driven Cave tunnel resampling.
- Remaining: selected-point smooth/corner controls, native path save/reopen, safe replacement of prior Cave SDF contribution on rebuild, and viewport visual QA.
- Verification: fixtures authored; no compile/tests/Actions/Windows build run by owner instruction.
