# Landscaper 3D — implementation status

**Updated:** 2026-12-10  
**Repository:** `dvs-studio/earth`  
**Status:** Browser application prototype plus native C++20/D3D11 source and CPU core present; owner acceptance gaps and verification limits are recorded below and in `docs/CLIENT_PARITY_MATRIX.md`.

## Archive comparison

| Snapshot | Assessment | Decision |
|---|---|---|
| `earth-dec-4-2026-9-06-40-pm.zip` (6:06 pm) | Clearer `TerrainViewportController`, separate `TerrainDocument`, `SurfaceNets`, IndexedDB autosave/recovery, and independent panel toggles. | Retained as the GitHub baseline. |
| `earth-dec-4-2026-9-09-33-pm.zip` (6:09 pm) | More compact/integrated application; useful height/slope masks, isometric camera, editable path profile controls, a 16-bit heightmap exporter, and extra procedural/scene modules. | Height/slope masks, isometric preset, path profiles, and 16-bit exporter integrated into the retained architecture. Existing B exporter/controller/SDF implementations were kept where they already cover A's functionality. |

## Upgrade ledger

| Area | Current result | Verification |
|---|---|---|
| Brush alpha texture | Grayscale mask sampler; radial falloff multiplied by image alpha; stamp/tile, rotation, repeat, inversion. | Standalone runtime checks passed for centre sample, stamp bounds, inversion, repeat tiling and height/slope filtering; full viewport strokes still need browser testing. |
| Brush coverage | Shared for terrain height, material weights, volumetric SDF, scatter paint and erase. | Implemented in source; needs brush stroke fixture tests. |
| Terrain constraints | Optional min/max slope and elevation filters for terrain/material/scatter operations. | Implemented in source; needs edge-case tests. |
| Asset folders | `public/assets/brush-masks`, `brush-tiles`, `textures`, `height-maps`. Contains original SVG starter assets. | Files present. |
| Asset index | `scripts/generate-asset-manifest.mjs`; generated JSON fetched by browser from `/assets/asset-manifest.json`. | Node generator executed successfully; 12 assets indexed. |
| Asset gallery | Category tabs, previews, loading/empty/error handling, select action. | Implemented in source; needs browser smoke test. |
| PBR colour | User-selected texture projected in world-space triplanar mode and weighted by the active material channel. | Implemented as shader preview; needs shader compile/runtime inspection. |
| Height/bump | Height texture drives live terrain vertex displacement and approximate derivative-based bump detail. | Implemented as shader preview; normals/artifacts need visual review. |
| Bake displacement | Commits `(heightSample - 0.5) * scale` to editable height samples and an undo history command. | Implemented in source; needs undo/redo test. |
| Workspace layout | Tool shelf below top bar as horizontal scroll shelf; independent left shelf/right inspector triggers preserved. | Implemented in source; needs responsive layout review. |
| Spline editing | Select a path and adjust width, shoulder/bank, and elevation/depth offset from the inspector; point drawing and profile edits enter the undo history. | Implemented in source; needs interaction/undo validation. |
| Scatter library | Retains pine, oak and rock instances and adds the meadow-shrub variant from the newer snapshot; mask/terrain constraints influence scatter placement and erasing. | Implemented in source; needs interaction and deterministic-seed review. |
| Heightmap export | Added true 16-bit grayscale PNG export plus scale/origin/elevation metadata sidecar. | Generated from a synthetic terrain field and decoded with Pillow as 129×129 16-bit grayscale, with 0–65535 extrema and matching sidecar metadata; browser download still needs testing. |
| Touch and views | Larger touch targets, viewport touch-action setup, phone camera presets including isometric. | Implemented in source; requires device/browser testing. |
| Persistence of external assets | URLs and in-memory image buffers are not yet a fully portable project asset contract. | Follow-up required. |

## Asset folder contract

- `public/assets/brush-masks/`: grayscale alpha masks for single brush stamps.
- `public/assets/brush-tiles/`: grayscale repeating patterns for texture-like detail strokes.
- `public/assets/textures/`: colour/albedo textures for material layer projection.
- `public/assets/height-maps/`: grayscale images used for relief preview and bake.

Static hosting is not assumed to provide directory listing. Run `npm run assets:scan` to regenerate the JSON file. `predev` and `prebuild` run the scan automatically. Browser code fetches `/assets/asset-manifest.json`.

## Build and verification limits

`npm install --offline` could not complete because required packages were absent from the local npm cache, and a regular install timed out in this environment. Local TypeScript transpilation parsed all 15 TS/TSX files with zero syntax diagnostics; local dependency-backed semantic checking was unavailable. Hosted GitHub Actions run `47474294639` subsequently passed dependency installation, asset-index validation, the full TypeScript type-check, the Vite production build, and build-artifact upload. Manual interaction, mobile-device and visual shader validation remain outstanding.

## Next work

1. Confirm `npm ci`/`npm install`, TypeScript checks, Vite build and the GitHub Actions result.
2. Run browser tests for stamp and tiled masks on long/curved strokes, material weights summing to one, SDF mask behavior, and scatter selection.
3. Test displacement preview, normal quality, bake, undo, redo, save/reopen and GLB output.
4. Persist portable material/height/mask asset references and relevant brush settings in a versioned project manifest.
5. Repeat the 16-bit PNG decoder/metadata check using a real project terrain and in-browser download path.
6. Review screenshots at phone, tablet, desktop and ultrawide dimensions; verify touch gestures on at least one touch device.


## GitHub integration record

- Commit: [`e50989a6f598f9256fc34dbf00f3b25e11951eca`](https://github.com/dvs-studio/earth/commit/e50989a6f598f9256fc34dbf00f3b25e11951eca)
- Browser validation: [GitHub Actions run 47474294639](https://github.com/dvs-studio/earth/actions/runs/47474294639) completed successfully: dependency install, asset-index validation, TypeScript type-check, Vite production build and artifact upload passed.


## 2026-12-05 — Windows parity and asset-generation plan

**Status:** Planning and agent handoff only. No native Windows source or generated 2.1 texture pack has been created by this documentation update.

- The browser prototype remains the reference client; its hosted TypeScript check, asset-index validation, Vite build and artifact upload passed in run `47474294639`.
- Google AI Studio is assigned the native C++20/Win32/Direct3D 11 implementation using `docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md` as its execution authority.
- The selected native UI direction is a customised Dear ImGui docking workspace, subject to pinning a reviewed revision and recording its licence.
- The native application must reproduce the browser's workspace hierarchy and current tool semantics, then follow the Stage 0–6 implementation order.
- Image model/version 2.1 generation is pending: minimum 8 PBR map sets, 12 alpha brush stamps, 8 seamless brush tiles and 4 height maps. Outputs and provenance are not yet present.
- The texture mixer is a design contract only. CPU reference, HLSL/browser shaders, seeded randomisation, manifest v2 and material persistence remain to be implemented.
- The same `public/assets/` tree is the source for browser and Windows; Windows packaging copies it to `Assets/`.

Next owner-facing acceptance: owner tests the browser prototype; AI Studio independently scaffolds and develops Windows; both update `docs/CLIENT_PARITY_MATRIX.md` as evidence accumulates.


## 2026-12-06 — post-force-push reconciliation

- The owner force-pushed the repository after AI Studio could not pull the previous result.
- Restored the pre-force-push project guidance and architecture documents from baseline commit `3756cf35985e1d53ef730b828fbb03a2ca24a940` while retaining the current AI Studio application/source changes.
- Restored 19 Markdown guidance/specification files, including `AGENTS.md`, `GEMINI.md`, `README.md`, architecture, roadmap, decision, UI, native build and skill documents. The dedicated native implementation plan, texture mixer specification, parity matrix, debug log and implementation status remain in place.
- Retained current application source, package configuration, asset files, manifest generator and GitHub workflow rather than replacing them with the older snapshot.
- Reconciliation commit: `37d0f99d7564c40445c65bb9e1ab1ea8f8164d8e`.
- The current source tree still contains the browser prototype under `src/`. Native Windows source/build completion and generated model-2.1 assets must be reported only after their presence and tests are verified.
- No workflow run was returned for the documentation reconciliation commit at the time of this update. Do not treat the documentation commit as a new passing build.


## 2026-12-06 — owner-downloaded recovery archive audit

**Archive inspected:** `earth-3756cf35985e1d53ef730b828fbb03a2ca24a940.zip`, rooted at commit `3756cf35985e1d53ef730b828fbb03a2ca24a940`.

### Confirmed feature merge contract

The prior 6:06 pm architecture remains the foundation; the unique 6:09 pm features remain required integrations: height/slope filters, isometric camera, editable spline profiles, 16-bit heightmap PNG plus metadata, and meadow shrub scatter. Shared alpha stamp/tile masking, brush rotation/repeat/invert, terrain constraints, triplanar texture/height preview and manifest gallery remain part of the merged browser reference. See `docs/AI_STUDIO_EXECUTION_COMMAND.md` for the exact checklist.

### Actual archive contents versus generated-asset requirement

The supplied archive contains the manifest/gallery code and 12 SVG starter assets: 4 brush masks, 3 brush tiles, 3 surface textures and 2 height maps. It does **not** contain the required Nano Banana 2.1 outputs, complete PBR map sets, or generation provenance log. The SVGs are placeholders and must not be counted as generated deliverables.

Required Nano Banana 2.1 batch remains: 8 PBR map sets, 12 alpha stamps, 8 seamless brush tiles and 4 height maps. This is still pending until the files are generated, validated, committed and visible in the gallery.

### Recovered live integration gaps

- Restored the responsive workspace and asset-gallery CSS rules from the supplied archive into `src/index.css`; the live version had only the base styling.
- Reconnected the existing asset-manifest generator through `assets:scan`, `predev` and `prebuild` package scripts.
- Added `docs/AI_STUDIO_EXECUTION_COMMAND.md` as the consolidated agentic execution prompt and linked it from `AGENTS.md` and `GEMINI.md`.
- Made Google Nano Banana 2.1 explicit in the native implementation plan and documented the owner-reported floating viewport button collision as a required UI defect/acceptance gate.

### Verification status

These are repository/documentation/source integration changes only. No Nano Banana 2.1 images were generated in this update. No browser build or screenshot-based overlay QA has yet been run for this update. Trigger and inspect the browser workflow before treating the restored package/CSS integration as verified.


### Floating-control collision mitigation (not yet visually verified)

- Moved the centred view/camera toolbar breakpoint from 768px to 1024px so it no longer competes for the same narrow top row as the left and right viewport controls on tablet widths.
- Kept compact camera presets available below 1024px.
- Raised the transient status banner above the compact camera strip on touch-sized layouts and accounted for the bottom safe-area inset.
- This is an initial mitigation only. Screenshot/DOM-bound QA at the full responsive matrix remains required; do not mark DBG-0002 closed yet.

---

## 2026-12-06 — Generated Assets, Texture Mixer, DBG-0002 Refactor & Native C++20 Foundation

### Completed & Verified Locally
- **Asset Library (`public/assets/` & `asset-manifest.json` schema v2):**
  - 32 indexed assets (`npm run assets:scan`): `8` PBR 5-map sets (`albedo`, `normal`, `roughness`, `height`, `ao`), `12` brush masks, `8` seamless brush tiles, and `4` height maps.
  - `public/assets/provenance/generation-log.json` truthfully logs 6 AI-generated primary assets (from AI Studio `generate_image`), 16 deterministically derived secondary PBR maps, and 26 procedural-starter PNGs.
- **Browser Client (`src/`):**
  - Integrated layered Texture Mixer stack UI + deterministic CPU reference (`src/engine/TextureMixer.ts`) + GPU world-space 4-channel triplanar blend and live height displacement/bump shader preview (`src/engine/TerrainViewportController.ts`).
  - Wired shared `BrushMaskSampler` (`stamp`/`tile`, rotation, repeat, invert, stable stroke origin) and `TerrainConstraints` across terrain sculpt, material paint, SDF volumetric sculpt, and scatter paint/erase (`src/engine/TerrainDocument.ts`).
  - Added `ToolDescriptor` registry (`src/engine/toolDescriptors.ts`) + `ToolHelpCard` supporting 450 ms hover, keyboard focus, 560 ms touch long-press (without activating the tool), and explicit `(i)` help button.
  - Verified 6:09 ZIP feature parity: `iso` camera preset, editable spline profiles + undo, true 16-bit grayscale PNG export (`encodeHeightmap16BitPng`) + sidecar metadata, and `shrub` (Meadow Shrub) scatter variant.
  - Refactored `DBG-0002` floating viewport button collisions into a non-overlapping docked `flex-wrap` Viewport Controls Bar in `src/App.tsx`.
  - Passed `npm run lint`, `npm run build`, and `npm run test:engine`.
- **Native Windows Client (`CMakeLists.txt`, `native/`, `tests/`):**
  - Implemented `landscaper_core` (`TerrainDocument`, `TextureMixer`, `BrushSampler`, `Png16Writer`, `SurfaceNets`, `AssetManifest`), `landscaper_ui` (`ToolDescriptors`), HLSL SM 5.0 shaders (`TerrainVS.hlsl`, `TerrainPS.hlsl`), `landscaper_d3d11` (`D3D11Device` with COM `ComPtr` RAII, WARP fallback, device-lost hooks), `native/app/main.cpp`, and `tests/unit/test_core.cpp`.
  - Compiled and passed all CPU unit tests locally via `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic` (`All landscaper_tests checks passed.`).

### Verification Limits (Honest Gaps)
- Headless Chromium/Playwright is unavailable in this Linux container (`no-playwright`), so responsive screenshot/DOM-bound inspection for `DBG-0002` across `320..ultrawide` widths and live WebGL pixel checks have not yet been executed in a headless browser.
- Windows MSVC x64 CMake build (`windows-2022`), live Direct3D 11 window execution, and pinned Dear ImGui docking integration remain queued for Windows CI / local Windows testing.
- `DBG-0001` (Nano Banana 2.1 generated asset replacement), `DBG-0008` (Owner GLB model pack), and `DBG-0009` (procedural grass-card editor/templating) is **ACTIVE and pending implementation**; all previous deferral wording is superseded by the 2026-12-08 owner confirmation.

## 2026-12-07 — Browser UX, FPV, Texture Mixer/Selection, Water Shader, Cave/Tunnel System & Native C++20 Core Parity

- **Implemented & Verified in TypeScript (`src/`) & C++20 Core (`native/`, `tests/unit/test_core.cpp`):**
  - Shared rounded panel/button tokens, configurable N-panel background opacity, readiness-gated `StartupPreloader`, and persistent `SettingsModal` (`textureOptimizationEnabled` default OFF, `animatedOcean`, FPV/touch navigation preferences).
  - Compact 65% visual `LeftToolShelf` preserving `>= 44×44` px touch hit targets, double-tap contextual right N-panel flyout (`Pin` / `Close`), `560ms` long-press help, split `LeftScenePanel` (upper brush/tool presets + lower sample templates with `SampleConfirmModal`), `TouchNavigationStateMachine` (`800ms` brush-start grace + 2-finger Hand override), and unlocked polar orbit.
  - First-person `Orbit / FPV` mode with pointer-lock + `WASD`/`Space`/`Shift`, dual touch pads (`FpvTouchControls`), terrain-following eye height + SDF collision, and orbit pose restoration.
  - Complete `TextureMixer` CRUD (add/delete/duplicate/rename/lock/reorder), gallery `Add as New Layer`, manual numeric seed/offset/rotation/scale/color randomisation across TS/GLSL/C++20/`TerrainPS.hlsl`, non-destructive `bakeCompositeMixerMaps`, confirmed Flatten, legacy undoable `applyTextureFillBucket` implementation (not the currently approved Fill action), and non-destructive `TextureSelectionModal` (`Rect`/`Lasso`/`Wand` + crop + UV metadata).
  - Depth-tinted shoreline water readability shader + decorative `Animated Ocean` time/seed controls, and expanded GPU/cache `DiagnosticsModal`.
  - Sparse `ChunkedSdfVolume` (`16³` blocks with 1-voxel ghost border halo), `NewCaveModal` (geometry-invariant material seed), 7-class cave surface mixer + viewport pick, separate `CaveColourLayer` stack + exact `0..1` `Sand-to-Clay` substrate, hidden-by-default `displacementDetail`, `CaveExportModal` 7-map live preview & derivative export, and swept-SDF `cave-tunnel` carving separated from `Bake to Terrain` and standalone `Generate Path Mesh`.
- **Verification Executed:**
  - `npx tsc --noEmit` (0 errors)
  - `npm run test:engine` (`scripts/verify-engine.mjs` passed all TS engine & parity assertions)
  - `npm run assets:scan` (`public/assets/asset-manifest.json` 32 assets schema v2)
  - `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic` on `tests/unit/test_core.cpp --assets public/assets` (`All landscaper_tests checks passed.`, zero warnings)



---

## 2026-12-06 — owner test feedback and source audit (main @ 8949a7c)

### Verified source findings

- Browser camera: TerrainViewportController creates a Three.js PerspectiveCamera and OrbitControls. No first-person controller, pointer-lock movement, WASD movement or touch joystick/look-pad implementation was found. Existing Tool/Orbit interaction mode is not FPV navigation.
- Mixer UI: RightInspector renders the existing stack with enable/solo, reorder, Pick PBR, blend/mask, opacity/world-scale and advanced controls. No add-layer, delete-layer or duplicate-layer action was found.
- Randomisation: the advanced UI already has an Anti-Tiling Random slider, seed display, seed lock and randomise-seed button. The CPU mixer currently applies deterministic luminance jitter using randomAmount and seed; manual numeric seed and spatial offset/rotation/scale variation remain absent.
- Bake: current explicit operation is Bake Relief to Terrain (height samples). A separate composite material-stack bake/flatten operation was not found. Add one while preserving the editable source stack by default.
- Water: the controller creates WaterSurface using a transparent, low-roughness, metallic/clearcoat material. Owner reports reflections/transparency are visible but surface identity is not. Needs visual diagnosis and richer water shading/controls.
- Performance: renderer diagnostics currently expose renderer name, software-WebGL status, anisotropy, chunks, vertices, SDF triangles, scatter count and frame time. Pixel ratio can reach 2; non-software shadow maps are 2048²; loaded textures are cached. A measured GPU/CPU memory budget, texture-cache budget/LRU, dynamic render scale and broad LOD/culling acceptance are not established by this audit.
- Custom models: scatter currently has procedural kinds pine, oak, rock and shrub; no owner-provided GLB model folder has been received or integrated.

### Asset provenance correction

The current generation log reports 6 AI-generated primary files under model note AI Studio generate_image (Gemini 4 Hydrogen session; 6-call turn cap), 16 derived secondary PBR maps and 26 procedural starter entries. This is not evidence of Nano Banana 2.1 generation. Do not relabel the existing assets. Nano Banana 2.1 compliance remains unverified/pending until exact model identity and outputs are recorded.

### New owner-requested task status

| Task | Status |
|---|---|
| FPV camera with desktop mouse/keyboard and touch controls | Pending |
| Preserve Orbit pose and toggle between Orbit / FPV | Pending |
| Mixer layer add/delete/duplicate/rename with undo and persistence | Pending |
| Composite material bake, keeping source stack intact by default | Pending |
| Full manual deterministic randomisation controls | Partial (amount + random seed/lock exist; spatial controls absent) |
| Owner-supplied rock/tree/debris sample GLBs and shipped model folder | Blocked on owner input; prepare pipeline only |
| Scatter integration for custom GLB assets | Pending |
| Water surface appearance/material controls | Partial; reflections/transparency visible, surface readability defective |
| Profiling-led memory/performance optimisation | Pending |
| Re-audit historical prompts and parity acceptance | In progress; consolidated into AI Studio execution command |

### Do not misstate completion

The repository has substantial new browser and native C++20 source, and the parity document records engine/mixer work. However, source presence and CPU tests do not establish full Windows release readiness, touch-device acceptance, visual water quality, FPV navigation or completed model-2.1 provenance. Re-run and record current commit-specific browser/Windows CI and real device evidence before closing tasks.


---

## 2026-12-07 — additional owner UI and workflow requirements

- Historical grass-card request is confirmed. The detailed blade/atlas notes are provisional only. Historical interpretation superseded 2026-12-08: the owner has supplied the card workflow contract and the complete editor/generator is ACTIVE; no implementation is claimed in this status entry.
- Tool shelf: requested visual size 65% of current buttons/icons/fonts; keep 44px touch hit area.
- Tool interaction: single tap selects; double tap opens the right tool-specific N-panel; long-press help remains available.
- Left N-panel: upper 3D asset/brush preset selector; lower sample/example project preset browser.
- Historical Fill interpretation superseded 2026-12-08: Layer Fill is a per-layer grayscale-displacement contribution property. Material Mixer is the automatic gallery-texture auto-tile/mix operation applied to the selected active layer. Existing bucket code is a separate legacy path and must not be repurposed as Layer Fill.
- Texture export: pixel/rectangle/lasso selection and selected-region export with UV offset/crop metadata remain pending.
- Touch navigation: requested 800ms brush-start grace period; second finger within grace cancels pending stroke and temporarily switches to Hand for two-finger pan/pinch; restore previous tool only after all fingers release.
- Orbit: remove forced polar/vertical axis lock (source currently clamps OrbitControls.maxPolarAngle near horizon); retain world-up and avoid camera inversion only if required.
- Performance intent: faster perceived interaction is the goal, not diagnostics alone. Keep accepted 1K texture resolution unless measured evidence identifies it as a bottleneck.
- Path source audit: road/river spline types only; point placement by viewport clicks; global width, shoulder/bank and depth offset controls; delete/select/new spline; Bake to Mesh label currently calls bakePathsToTerrain() and changes heightfield/material weights with undo. It is not an independent path-mesh generator. See execution command for limitations and extension plan.


---

## Owner-requested cave, texturing, settings and ocean requirements — 2026-12-07

**Status note:** The following entries are specification/documentation updates only. The features remain pending implementation and verification unless a later source/test entry explicitly changes their status.

- **Texture optimisation setting:** Not implemented/verified. Required explicit checkbox, off by default; when enabled choose a predefined maximum runtime texture width (2048/1024/512/256). Must create cached runtime derivatives only. No source, paint-layer, UV or export downscaling.
- **New Cave dialog:** Not verified. Initial cave template/extent/quality/material settings must be decided before creation. The shared contextual Material Mixer is active by default for a new Cave context and automatically targets Cave when a Cave layer is active.
- **Per-cave randomisation:** Not verified. Every new cave gets a unique persistent seed and reproducibly randomised initial material distribution; geometry does not randomly change unless a future explicit geometry option is added.
- **Historical split-mixer design superseded 2026-12-08:** cave surface classes (floor, side wall, ceiling, overhang underside, entrance/rim, tunnel interior, exterior) now belong inside the Cave target of the one contextual Material Mixer, with direct viewport pick support.
- **Texturing Layers:** Separate colour-paint layer stack. Merge/delete with undo. Fully transparent paint must reveal the procedural Sand-to-Clay substrate rather than a checkerboard.
- **Sand-to-Clay base:** Not implemented/verified. Deterministic cloud/noise blend with absolute endpoints 0=pure sand and 1=pure clay; simple randomisation; included in merged export.
- **Layer Fill:** Not implemented/verified with the current owner-approved semantics. It is a per-layer grayscale-displacement contribution slider, not a separate scalar painting layer/tool; eligible grayscale sources combine into one final displacement output.
- **Cave export maps:** Not implemented/verified. Live SDF-height/detail influence preview and contribution slider, combined-height normal bake, RGB/albedo composite, and derived roughness/specular/metallic from merged colour multiplied by painted influence. No requirement for imported normal/etc source maps.
- **Cave Tunnel path:** Not implemented/verified. Existing path tool is road/river only. Required editable 3D centreline, variable swept cross-section, ghost preview and SDF void subtraction; preserve source spline and separate from heightfield bake or mesh-only generation.
- **Animated Ocean:** Not implemented/verified. Settings toggle, continuously animated seeded material/texture, flat plane preferred, optional richer device-capable motion, decorative only and no terrain interaction.
- **Startup preloader:** Not implemented/verified. Must gate entry on essential renderer, preferences, manifest/assets, project/recovery and scene readiness; optional gallery assets may stream later.
- **Rounded controls/N-panels:** Not verified. Apply shared rounded visual tokens to all buttons and N-panels; configurable subtle background opacity without reducing foreground readability.
- **Grass-card main editor and templating technology:** ACTIVE following owner confirmation 2026-12-08. Implement the two transparent PNG inputs, alpha preview, reusable 1-unit card-group output and full authored generator specified in docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md.



---

## 2026-12-07 — current queue clarification

Historical 2026-12-07 queue interpretation superseded by owner confirmation on 2026-12-08: grass-card authoring/template generation is now active and fully specified in docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md.

All other outstanding roadmap and execution-command items remain active and pending their own implementation/verification evidence. This includes the UI interaction tasks, per-layer Layer Fill and pixel selection, camera/touch controls, responsiveness, path work, Settings, cave creation/material/texturing/export, Cave Tunnel generation, Animated Ocean, startup preloader, rounded controls/N-panel opacity, asset work, browser/native parity and CI/device acceptance. This status entry changes priority only; it does not mark those tasks complete.


---

## 2026-12-07 — vegetation distribution, workspace sizing and ocean modifier clarification

**Status: Accepted requirements documented; implementation and visual verification not established by this documentation update.**

- Grass has two separately specified modes: whole-field procedural distribution (count/density, positive and inverse clumping, position/scale/rotation variation, exclusion brush) and manual spray scatter.
- Each grass distribution layer has its own Particle System window, direct or indirect. Manual placement layers are independent. Layer types use collapsible accordion groups; layers support hide/preview and preserve source assets/settings.
- Instance data references shared geometry/materials rather than duplicating assets. Instance records and GPU buffers still consume memory and must be budgeted.
- Tool shelf remains horizontal and scrollable. Minimum button size defaults to 60px and is configurable; Interface Scale is added to Settings. Manual Paint and Material Mixer are clearly separated tool modes; Layer Fill remains a per-layer grayscale-displacement property.
- Ocean animation toggle moves to Water Level controls. Ocean modifier in modifier stack controls subdivision and wave deformation; Plane mode remains flat without wave subdivision. Add opacity, manually entered radius capped by Landscaper distance, edge-clipping repair, water-plane/height export and optional perimeter extrusion with editable depth/distance.

No source implementation or visual verification is claimed. The full grass-card editor/template technology is ACTIVE; the earlier hold is superseded.


## 2026-12-07 — vegetation future scope and water export correction

**Status: Requirements clarified; source implementation not changed or verified in this documentation update.**

- **Historical scope note superseded on 2026-12-08:** Vegetation distribution/runtime layers are active current work. Retain the GLB/procedural, whole-field/manual spray, 10-second grouping, Particle System and source-type export requirements. Grass-card template/editor authoring is also ACTIVE.
- Water Level has separate Wave Animation and Texture Animation controls. Plane mode is flat and supports texture animation only. Ocean mode supports independent wave and texture animation.
- Export closure is a four-sided perimeter land-fill/depth component. It uses pure-clay base texture as a dedicated material for extruded depth only, outside the landscape surface-material environment. Downward depth is editable; outward extension is separately controllable. Water plane, terrain height and clay fill remain distinct export components.
- The earlier “head” wording was a typo for terrain “height”; the clay perimeter fill is an additional separate output.

---

## 2026-12-07 — Workspace Sizing, Horizontal Shelf, Material Grouping, Ocean Modifier & 4-Sided Pure-Clay Perimeter Export (Implemented & Verified)

- **Browser Client (`src/`):**
  - Removed `Animated Ocean` from `SettingsModal.tsx` / `AppPreferences` (`types.ts`, `preferences.ts`) and added editable `toolButtonMinSize` (default `60` CSS px, clamp `44..88`) and `interfaceScale` (default `1.0`, clamp `0.8..1.35`) bound to `--tool-btn-min` / `--ui-scale` (`index.css`, `LeftToolShelf.tsx`, `LeftScenePanel.tsx`, `RightInspector.tsx`).
  - Enforced horizontal single-row scrollable `LeftToolShelf` (`flex-nowrap overflow-x-auto`) with `>=60×60` default hit sizing and legacy Material Fill bucket and Mixer controls are both present in the inspected UI and still need refactoring into distinct Manual Paint and Material Mixer experiences; do not relabel the bucket as Layer Fill.
  - Refactored water into `src/engine/WaterAndExport.ts` + `TerrainViewportController.ts`: moved controls into **Water Level Controls** with independent `Wave Animation` (active in Ocean mode, disabled in Plane mode) & `Texture Animation` (runs in both Plane and Ocean modes), independent opacity, manual `waterRadius` clamped to `MAX_WATER_RADIUS = 64m`, bounded `PlaneGeometry(effectiveRadius * 2, ...)` + inset `[0.004, 0.996]` UVs + shader bounds discard (`DBG-0026` edge-clipping fix), and added **Modifier Stack · Ocean Modifier** (`Plane` flat `1×1` vs `Ocean` capability-capped subdivision & wave displacement).
  - Implemented `exportConfiguredSceneAsGlb` (`src/engine/persistence.ts`) with separate export checkboxes (`TerrainHeightSurface`, `WaterSurface`, `PerimeterClayFill`), live viewport perimeter preview (`syncPerimeterPreview`), isolated `PureClayPerimeterDepth` material (`RGB(158, 92, 62)` outside terrain mixer stack), independent `bottomLevel`, `downwardDepth`, and `outwardExtension`, and `validatePerimeterFillMesh`.
- **Native Windows C++20 & HLSL (`native/`, `CMakeLists.txt`, `tests/unit/test_core.cpp`):**
  - Added `native/core/WaterAndExport.hpp` & `native/core/WaterAndExport.cpp` registered in `CMakeLists.txt`, plus `native/shaders/hlsl/WaterVS.hlsl` & `WaterPS.hlsl` matching Ocean displacement, bounded edge clipping, and pure-clay four-sided perimeter closure.
- **Verification Executed (Truthful Scope):**
  - `npx tsc --noEmit` (0 errors)
  - `npm run test:engine` (`scripts/verify-engine.mjs` all checks including section 11 sizing/ocean/bounds/clay-fill passed)
  - `npm run assets:scan` (32 assets indexed, schema v2)
  - `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic` on `tests/unit/test_core.cpp --assets public/assets` (`All landscaper_tests checks passed.`, zero warnings)
  - `compile_applet` (`vite build` succeeded) & `lint_applet` (`tsc --noEmit` succeeded)
  - **Open Gates:** Headless Chromium responsive screenshot sweep (`no-playwright` in Linux container), Windows MSVC x64 D3D11 compilation/HLSL verification, Nano Banana 2.1 (`DBG-0001`), owner GLBs (`DBG-0008`), active grass-card editor/generator (`DBG-0009`, implementation pending), and active vegetation runtime distribution (`DBG-0027`, implementation pending).

---

## 2026-12-07 — Viewport Controls Slider, Split Touch/PC FPV, Settings Toggles & Outward Ocean Distance (Implemented & Verified)

- **Browser Client (`src/`):**
  - Grouped **Tool / Orbit**, **Cam / FPV**, **Lit PBR / Elev / Slope / Contours / Wire**, and **3D / Iso / Top / Front + Chunk Bounds Grid** into a horizontal scrollable `.viewport-slider-track` (`src/App.tsx`, `src/index.css`) while keeping Left/Right N-panel and Assets drawer triggers pinned outside the slider.
  - Restricted touch half-viewport FPV controls (left `0–50%` floating movement + retained bottom-left circular indicator knob; right `50–100%` camera look) and bottom-edge **2-gradient shadows** (black outer shadow + configurable accent glow) strictly to touchscreen FPV mode (`src/components/FpvTouchControls.tsx`, `src/App.tsx`).
  - Enabled direct mouse-drag camera look on PC FPV (`TerrainViewportController.ts`, keeping explicit optional Lock Look button), plus Mouse Wheel forward/back and `Shift + Mouse Wheel` left/right strafing (`stepFpvScroll`), alongside `WASD`/Arrows.
  - Added Settings controls (`src/engine/types.ts`, `src/engine/preferences.ts`, `src/components/SettingsModal.tsx`) for Touch FPV Dark Shadow Opacity, Accent Glow Color & Opacity, **Orbit Polar Axis Lock** toggle (`orbitPolarLockEnabled`), and **Diagnostic Preloader** toggle (`diagnosticPreloaderEnabled`).
  - Corrected Ocean Distance Radius (`src/engine/WaterAndExport.ts`, `TerrainDocument.ts`, `TerrainViewportController.ts`, `RightInspector.tsx`): `LANDSCAPE_WATER_BASE_RADIUS = 64 m` is the inner minimum boundary and custom distance (`0..448 m`) extends **outward** up to `512 m`, with raised camera `far = 2400` / `OrbitControls.maxDistance = 950` and smooth outer open-ocean shader depth transition beyond `halfWorld` eliminating cliff-edge foam smearing.
- **Native Windows C++20 & HLSL (`native/`, `tests/unit/test_core.cpp`):**
  - Updated `native/core/WaterAndExport.hpp` / `.cpp` (`kLandscapeWaterBaseRadius = 64.0f`, `kMaxAddedOceanDistance = 448.0f`, `kMaxWaterRadius = 512.0f`, `resolveOceanAddedDistance`) and `native/shaders/hlsl/WaterPS.hlsl` outer deep-ocean transition.
- **Verification Executed (Truthful Scope):**
  - `npx tsc --noEmit` (0 errors)
  - `npm run test:engine` (`scripts/verify-engine.mjs` passed including outward ocean bounds and new preference bounds)
  - `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic` on `tests/unit/test_core.cpp --assets public/assets` (`All landscaper_tests checks passed.`, zero warnings)
  - **Open Gates:** Headless Chromium responsive screenshot sweep (`no-playwright` in Linux container), Windows MSVC x64 D3D11 compilation/HLSL verification, Nano Banana 2.1 (`DBG-0001`), owner GLBs (`DBG-0008`), active grass-card editor/generator (`DBG-0009`, implementation pending), and active vegetation runtime distribution (`DBG-0027`, implementation pending).



## 2026-12-08 — Sky, water and layer architecture source update

**Source work added to the pending GitHub change set (not yet build-verified):**
- Added src/engine/EnvironmentSystem.ts with mutually exclusive cube/left-cross/HDRI/procedural/gradient/space background modes, a browser sky renderer, layered flat procedural cloud planes, environment sun direction, and cloud/sun animation updates.
- Added src/components/CubeCrossAssignmentModal.tsx for left-cross image fit, right-click face assignment, 90° rotation and missing/duplicate validation.
- Added environment data types/defaults and the Settings master skySystemEnabled toggle; wired sky lifecycle into TerrainViewportController.
- Improved the browser water fragment shader with layered directional ripples, micro-normal detail, Fresnel response, subtle wave-crest foam and shallow-water fade; added Texture Flow Speed and Detail Scale controls while preserving independent Wave Animation and Texture Animation.
- Added a Mixer tool selection and descriptor. Material Mixer controls now target a selected persistent Surface Material Layer, its viewport input is not routed through paint-weight strokes, and legacy Material Fill controls remain a separate old bucket path and must be audited; the approved Material Mixer should auto-tile gallery sources on the selected layer, and Layer Fill is a per-layer displacement property. The surface-material stack has been renamed and made collapsible.
- Corrected the owner-approved vegetation distribution/layer scope back to **ACTIVE** in task and feature documentation. The complete grass-card template/editor authoring system is ACTIVE.

**Not yet verified:** TypeScript/Vite build, engine verification, runtime import/face orientation, sky/cloud visual quality, low-power performance, water edge regressions, material tool interaction tests and browser responsive UI. Native Windows sky parity and water-shader parity remain pending. Do not mark the sky/water/layer work fully implemented until these gates pass.


---

## 2026-12-08 — Current architecture audit and active implementation gaps

**Audit basis:** The browser source files were inspected at source commit `c2cf381e20bb5086b7b64344c970328f9c0a4386`; subsequent commits in this documentation reconciliation update Markdown only. No application source implementation is claimed by this section.

### Correct architecture now required

1. **One Photoshop-style Surface/Cave layer manager — ACTIVE, not implemented.**
   - Current source has separate `TextureMixerLayer[]` and `CaveColourLayer[]`; RightInspector renders separate Surface and Cave stacks.
   - Implement one shared layer-manager component and Photoshop-style operations; retain domain-specific payloads/coordinates and target badges.
   - Migrate old projects without losing IDs, order, visibility, lock, opacity, material references, masks, seeds or paint bytes.
2. **One contextual Material Mixer — ACTIVE, partial legacy UI only.**
   - Current source has surface-only Mixer controls and separate Cave Surface Material Mixer controls; no Surface/Cave dropdown or automatic active-Cave target.
   - Show one dedicated Mixer window only while active. It applies to the exact selected active layer (Surface or Cave) and never falls back to topmost Surface. Manual Paint input is separate; Layer Fill remains a per-layer grayscale displacement contribution slider.
   - Cave surface classes and direct picking are controls within this same Mixer window, not a separate mixer or layer group.
3. **Displacement Influence — ACTIVE, partial legacy cave scalar foundation only.**
   - Reuse the existing cave scalar displacement stamp and highest-valid-SDF-height export calculation.
   - Add a special scalar-only layer/fill to the shared layer manager, hidden by default; it must not write RGB/albedo/material weights. Export combines it with the highest valid SDF surface level.
4. **Shared spline/path technology — ACTIVE, partial prototype.**
   - Current source has shared path kinds and 3D control points, but the path bake currently changes terrain height/material weights for road, river, footpath and shoreline together.
   - Road must not terrain-bake; keep the spline editable and create/attach its construction mesh only during export preparation.
   - Bridge/overhang must create independent structure meshes; current standalone path mesh is only a simple ribbon.
   - River must have its own preview/apply command and profile curve, modify only its corridor, then remove its temporary guide spline; one undo restores both path and terrain.
   - Cave/Tunnel uses the same path editor but performs an SDF void subtraction.
5. **Open-ended tunnels and depth-base — ACTIVE, missing boundary integration.**
   - The previous perimeter/depth-base specification already defines editable four-sided extrusion and pure-clay material.
   - No verified source logic was found for a tunnel aperture through intersected depth-base geometry or for open exits outside the fixed SDF bounds. Implement and test both, with no exit cap when depth base is disabled.
6. **Water plane export — ACTIVE, export correction required.**
   - Preview may use Ocean wave geometry; export must always build a flat water-level plane with export-compatible transparent/alpha-blended material, regardless of preview mode/time.
7. **Procedural grass/flower cards and distribution — ACTIVE, implementation pending.**
   - Existing code has basic rule-based scatter/grass weight fields and grass brush assets only. No PNG blade/blossom authoring dialog, 1-unit card-group generator, whole-field particle layers, 10-second manual spray grouping or source-type vegetation export pipeline was found.

### Current verification status

These are documentation/instruction updates only. No source code was changed by the 2026-12-08 architecture reconciliation, and no new tests/builds were run for these tasks. The shared layer refactor, path type behaviours, open-ended tunnel/depth-base integration, flat transparent water export and full procedural vegetation system remain **Active / implementation pending**. Browser visual QA and native parity are also pending where specified in the relevant subsystem documents.


### Fill semantics correction — 2026-12-08

The existing source contains `applyTextureFillBucket` and an old Material Fill tool. These are legacy implementation artefacts and do **not** satisfy the current owner-approved Fill requirement. The Fill action alongside Material Mixer must write scalar Displacement Influence only, under the Mixer Surface/Cave target context. It must not fill RGB/albedo/texture pixels or terrain material weights. The code/UI must be audited, removed or repurposed without confusing old project data or other texture-paint functionality. Implementation and tests for this scalar Fill remain pending.


## 2026-12-08 — source audit correction: active-layer Material Mixer and Layer Fill

**Audit base:** main at 627e45305cc8f7587ba648de75a08e17491e8eb7. This entry records source inspection; it does not report new source changes or tests.

### Verified existing foundations
- src/engine/TextureMixer.ts has a deterministic CPU mixer with weight-channel, slope, height and noise masks, seeded world-space anti-tiling and composite-map bake helpers.
- src/engine/types.ts has persistent Surface TextureMixerLayer settings for material IDs, source mask, blend mode, opacity, height influence, scale, transform variation and deterministic seed state.
- src/components/RightInspector.tsx exposes a selected Surface Mixer record with Blend Mode, Mask Source, Mix Strength/Opacity and Height Influence. The current Surface Material Layers accordion is in the Materials workspace. A legacy Material Fill (Bucket) panel remains.
- src/App.tsx applies Mixer parameter changes to a selected persistent Surface record and assigns gallery PBR packs to a selected record. Composite bake creates non-destructive output files.
- src/engine/CaveSystem.ts has Cave colour compositing/merge and scalar displacement-detail plus highest-SDF-height export foundations.

### Not yet verified as implemented
- One shared Surface/Cave layer component and lossless migration.
- Material Mixer auto-tile/fill on the exact selected active Surface or Cave layer, with live preview and Apply/Cancel.
- Clear Manual Paint versus Mixer inspector and pointer-command separation.
- Cave domain mixer support using SDF classes/orientation and active Cave layer selection.
- Photoshop-style per-layer Layer Fill controlling grayscale displacement contribution to one combined output.
- Independent Opacity, Layer Fill and Layer Blend Mode; compatible-only flattening and cross-domain rejection.
- Non-destructive Cave–Landscape Opening Blend.
- The two procedural Volcanic virtual-pin types.

**Correction:** Earlier D-031 instructions that called the only product Fill a separate scalar Displacement Influence Fill tool are historical and superseded by D-032. Use docs/MATERIAL_MIXER_AND_PAINT_WORKFLOW.md for current definitions. Existing legacy bucket code must be audited without losing useful data or silently changing old project semantics.

No app source changed in this documentation reconciliation. No build, unit test, browser screenshot test or native Windows build was run.

---

## 2026-12-09 — Water Shader Fix & Slices 1–5 Execution (Verified in TS / Vite / Node / Linux C++20)

### Implemented & Verified
- **Water Shader & Flat Transparent Water Export (`TerrainViewportController.ts`, `WaterAndExport.ts`):** Audited custom `MeshPhysicalMaterial` injection (`uWaterSurfaceMode` in `<common>`, Fresnel/directional ripples/micro-normals in `#include <normal_fragment_maps>`, `DoubleSide`, `renderOrder = 2`, `customProgramCacheKey = 'landscaper-water-shader-v2'`). Verified flat transparent alpha-blended `WaterSurface` GLB export separated from animated `Ocean` preview, `TerrainHeightSurface`, and four-sided `PerimeterClayFill`.
- **Sky & Cloud Environment (`EnvironmentSystem.ts`, `CubeCrossAssignmentModal.tsx`):** Implemented exclusive cubebox, left-cross, HDRI, procedural atmosphere, gradient, and starfield modes, 3 flat procedural cloud layers, shared Animation Controls, and Settings `skySystemEnabled` toggle.
- **Unified Surface/Cave Layer Manager, Contextual Active-Layer Material Mixer, Layer Fill & Cave Opening Blend (`RightInspector.tsx`, `TerrainDocument.ts`, `TextureMixer.ts`, `CaveSystem.ts`):** Unified Photoshop-style Surface/Cave layer window with domain badges, lossless migration, domain/owner-safe compositing and flatten guards, contextual active-layer Material Mixer (live preview + `Apply` / `Cancel`, Surface slope/altitude/weight/noise masks, Cave SDF/7-class/viewport-pick masks), independent `Opacity`, `Layer Blend Mode`, and per-layer grayscale `Layer Fill` (`0..100%`), plus non-destructive `CaveOpeningBlend`.
- **Shared Spline Paths & Open-Ended Cave Tunnels (`TerrainDocument.ts`, `CaveSystem.ts`, `WaterAndExport.ts`, `native/volume/CaveAndTunnel.cpp`):** Separated standalone Road and elevated Bridge/Overhang meshes from terrain baking; added scoped River Apply with editable corridor/bank profile curves and 1-step atomic Undo restoring both terrain and guide spline; wired shared Paint Path Guide; implemented open-ended `CaveTunnel` SDF subtraction cutting matching `PerimeterClayFill` portal apertures (no cap when disabled); and added opt-in roughness-thresholded cave formations.
- **Procedural Volcanic Virtual Pins (`VolcanicPins.hpp/.cpp`, TS pin runtime, `CMakeLists.txt`):** Implemented `vent-hornito` (1–3 seeded structures with internally generated depth, clay procedural base material, and only host blend + seed controls) and `crater` (1 parametric crater per pin), snapping to Surface/Cave and exporting cleanly while keeping source pins editable.
- **Procedural Vegetation Cards & Particle Layers (`VegetationSystem.ts`, `VegetationCardAuthoringModal.tsx`, `VegetationParticlePanel.tsx`, `TerrainViewportController.ts`, `App.tsx`, `native/core/VegetationSystem.hpp/.cpp`, `CMakeLists.txt`):** Implemented two-input transparent PNG grass-blade/tuft & blossom/petal card authoring (`validatePngCardBuffer`), live alpha preview, reusable 1-unit `compileProceduralCardCluster` atlas (`DataTexture` `flipY = false` orientation, seam-safe grass/flower U coords), whole-field distribution with positive/inverse clumping (`computeNearestNeighborStats`), `paintExclusionMaskAt` + `exact-count` redistribution, `spray-vegetation` preview with configurable 10s idle grouping (`Group Now` / `Discard` / auto-flush), collapsible per-layer Particle System panels, GLB seeded jitter isolation, and source-type `groupVegetationForExport`.
- **Verification Executed:**
  - `npx tsc --noEmit` -> exit 0
  - `npm run test:engine` -> exit 0 (`All JS engine & parity verification checks passed.`, including Section 16 vegetation parity)
  - `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Inative tests/unit/test_core.cpp native/core/*.cpp native/volume/*.cpp native/assets/*.cpp native/ui/*.cpp -o /tmp/landscaper_tests && /tmp/landscaper_tests --assets public/assets` -> exit 0 (`All landscaper_tests checks passed.`, including `testSlice5VegetationParity`, zero warnings)
  - `compile_applet` (`vite build`) & `lint_applet` (`tsc --noEmit`) -> both succeeded
  - `restart_dev_server` -> dev server running on port 3000

### Remaining External Gates & Honest Blockers
- `DBG-0001` (Nano Banana 2.1 assets): `public/assets/provenance/generation-log.json` retains honest `Gemini 4 Hydrogen session` provenance; the AI Studio `generate_image` tool exposes no Nano Banana `2.1` model selector, and repository rules prohibit model substitution.
- `DBG-0008` (Owner GLB library): Blocked on owner-supplied GLB files (no placeholder GLBs created).
- `DBG-0002` (Responsive Playwright screenshot audit across `320..ultrawide`) & physical touch-device latency test: Blocked in Linux container (`no-playwright`).
- Native Windows MSVC x64 CMake/D3D11/Dear ImGui live GPU build & visual execution (`windows-2022` CI runner pending; C++20 CPU reference modules and HLSL sources updated).

## 2026-12-10 — Browser repair implementation snapshot

**Source updates committed; not yet build- or runtime-verified.**

| Area | Source implementation | Verification state |
|---|---|---|
| Blank Surface paint source | New Surface layer creation no longer assigns a default PBR asset; empty source recipes survive legacy/unified synchronization. Per-layer solid colour swatches/custom colour and gallery texture assignment are exposed. | Regression fixture authored; not run by owner instruction. Existing four-channel material-weight model retained. |
| Paint / Eraser | Visible mode toggle routes erasing to Surface material weights and Cave colour alpha. Surface eraser redistributes removed channel weight instead of normalizing a pure channel back to itself. | Regression fixture authored; not run. Browser interaction/undo acceptance pending. |
| Collapsible layer stack | Each Surface/Cave card can collapse to its header; cards start compact. Protected Cave base selector is independently collapsible. | Source review only; no visual DOM/screenshot pass. |
| Cave protected base | Cave data supports `sand-to-clay` and `clay-only`. Path tunnel generation switches to clay-only in the same undo/redo command. | Deterministic output and history regression fixtures authored; not run. |
| N-panel transparency | Opacity range expanded to 20–99%; nested left/right docker cards use alpha-aware surfaces. | Preference fixture authored; not run. Responsive visual acceptance pending. |
| FPV depth of field | Three.js Bokeh post-process is limited to FPV and skipped on software GL; orbit/normal view renders without a DOF pass. | No shader compile, performance, or device testing run. |
| Cloud-plane boundary | UV edge alpha feather added to cloud shader. | Source review only; visual tuning pending. |
| Tool shelf | Increased vertical breathing room, horizontal spacing and touch scrolling while respecting configurable button minimum size. | Source review only; responsive screenshots not run. |

**Verification deferral:** Older pass results above/below this section apply to earlier snapshots, not the commits in this 2026-12-10 repair batch. Per the owner's execution order, do not run web build/tests or GitHub Actions yet; finish browser implementation, then complete native Windows work, then run the checks.


## 2026-12-10 — Native Windows implementation progress (source-only, unverified)

**Repository:** `dvs-studio/earth`, branch `main`. This entry records source commits only. The owner explicitly deferred Windows builds, Actions, and native runtime checks until the native implementation is further developed.

### Native source work now present
- Win32/Dear ImGui workspace and collapsible layer rows.
- Direct3D 11 terrain viewport with lit Surface rendering and Surface/Cave domain switching.
- Cave surface-net mesh rendering and SDF ray hit testing for the Cave viewport.
- Cave paint coverage stored as a 3D voxel buffer, with paint/erase brush routing and undo/redo support.
- Cave SDF Add and Carve tools with stroke history.
- Path-tunnel controls for editable start/middle/end points, width/height and open-boundary selection; tunnel generation assigns the protected Clay-only Cave base in the same undoable operation.
- D3D viewport scissor/viewport, camera aspect and cursor-ray projection aligned to the central workspace between dockers.
- Cave redo coverage sizing corrected to retain 3D voxel dimensions; the regression fixture now targets a wall voxel and covers redo.

### Relevant source commits
- `e3f9f5d` protected Clay-only Cave base data and bake.
- `77ba0a2` native Clay-only base export setting.
- `0814d1f` native tunnel generation with Clay base and undo.
- `1c425d3` native paint/layer/base/tunnel regression fixture.
- `95f4e41`, `71d2288`, `6cd1461` 3D Cave paint coverage and brush API.
- `86c5dde`, `ebfd390` Cave mesh viewport, ray interaction and path controls.
- `b387545` Cave SDF Add/Carve tools.
- `e712cb6`, `272760c`, `ddce3f2`, `9c117b2`, `7ca23dc` central viewport clipping, D3D layout, camera and cursor projection alignment.
- `807ee88`, `fc4fff5` Cave paint regression correction and 3D redo coverage fix.

### Not yet implemented or verified
- Native build, CTest, Windows Actions, MSVC/D3D11 runtime and visual UI checks have not been run.
- Native shared path editor is now partially source-implemented: six path kinds, Bezier control records, selected-curve overlay, tangent handles/dragging and floating type-aware Depth slider are present. Native path save/reopen and live path-specific Cave SDF rebuild remain incomplete.
- Native Surface/Cave shared layer-panel feature parity, full paint colour/texture swatch workflow, complete Material Mixer, and all browser repairs still need a source audit and implementation pass.
- The browser repair batch's authored tests and responsive visual acceptance checks remain unexecuted.
- Owner-supplied vegetation GLB files remain pending; do not generate substitute assets.

### Verification
- No native compilation, CTest, browser build, TypeScript check, Actions run or Windows build was executed for this source-only progress entry. Do not treat source presence as verified functionality.


## 2026-12-10 — Native Bezier path editor and floating Depth slider (source-only)

### Implemented in source
- `native/core/TerrainDocument.hpp/.cpp`: six shared path kinds, Bezier control-point records with relative in/out handles, path CRUD, per-path depth/offset and path-snapshot undo/redo.
- `native/volume/CaveAndTunnel.hpp/.cpp`: optional Bezier handles on tunnel control points; tunnel frame resampling evaluates the cubic curve when handles are supplied, retaining Catmull-Rom compatibility for older fixtures.
- `native/app/main.cpp`: shared path creation/list, type-coloured viewport curves, selected control points/tangent handles, path hit testing, tangent dragging, and a compact floating Depth slider anchored near the selected curve and clamped to the viewport. Type-aware values are channel/tunnel depth (positive downward) or path/deck elevation offset (positive upward).
- `tests/unit/test_core.cpp`: regression fixtures for path add/delete/depth undo/redo, Bezier tangent persistence and Bezier-driven tunnel resampling.

### Verification and limitations
- Source commits are present on `main`; no compiler, CTest, Windows build, Actions or runtime visual checks have been run.
- Native project save/reopen persistence is still pending.
- A depth edit changes the path source and visible curve. A generated Cave/Tunnel SDF needs a path-specific replace/rebuild lifecycle; repeated generation currently does not yet remove the prior path's SDF contribution. Do not claim live SDF depth updates until that is implemented.
- Tangent dragging is constrained to the handle's world-space horizontal plane; a dedicated vertical tangent-edit modifier and selected-point smooth/corner UI remain follow-up refinements.
