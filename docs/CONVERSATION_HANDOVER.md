# Conversation handover — Gemini → ChatGPT → AI Studio

**Project:** Landscaper 3D  
**Repository:** https://github.com/dvs-studio/earth  
**Prepared:** 2026-12-10

## 1. Purpose

This file is the durable project handover for moving work between Gemini research, ChatGPT planning, and Google AI Studio or other coding agents. Update it after important decisions and implementation milestones.

## 2. Source materials received

### Uploaded technical document

The file named **Landscaper 3D Web D3D Architecture.docx** was available in this conversation and its extracted 12-page content was reviewed. It describes the terrain representation, browser and Direct3D backends, shader pipeline, SDF meshing, triplanar materials, scattering, export, and development checklist.

The key architectural concept is one terrain state containing heightfield tiles, optional SDF chunks, material masks, and edit history, consumed by different graphics backends.

### Gemini shared conversation

User-provided URL:

https://share.gemini.google/zy3IVlyrWl96

The URL could not be retrieved using the available browser access in this session. Therefore the full Gemini conversation has **not** been read or backed up here. The uploaded DOCX is not a substitute for the full conversation transcript.

When the user supplies a downloadable export or a newly accessible share URL, append the actual conversation content or a clearly sourced summary here. Preserve dates, original terminology, unresolved questions, and source references.

## 3. ChatGPT research and recommendations

- Retain heightfields for fast broad terrain shaping and SDFs for caves/overhangs.
- Use deterministic edit commands and a renderer-independent document model.
- Prioritise native Windows Direct3D 11; do not target D3D9 in the first release.
- Prefer WebGPU in the separate browser client, while preserving WebGL 2 and CPU/worker fallback paths.
- Maintain HLSL/WGSL/GLSL ES implementations against common semantics instead of assuming a universal transpilation pipeline.
- Build heightfield editing, undo/redo, save/load, and export before volumetric sculpting.
- Start with fixed-resolution Surface Nets; add Dual Contouring for sharp-feature cases.
- Keep native and web source repositories separate and align them through format and command contracts.

## 4. Current repository state at handover

The repository was empty when inspected. The first commit established README.md. This documentation batch adds product, architecture, algorithms, roadmap, project-format, UI, research, build, and agent guidance documents, plus an initial Windows Actions workflow and workspace skills.

No application source files or CMake project were present at the time of preparation. No Windows binary has been produced or tested by this documentation work.

## 5. Current open decisions

1. Confirm the permanent browser repository name, likely a sibling repository under dvs-studio.
2. Confirm the UI technology for native production use after a small docking/panel prototype.
3. Validate D3D11 compute format and feature-level requirements on target hardware.
4. Prototype WebGPU and WebGL 2 fallback behaviour on desktop and mobile browsers.
5. Benchmark terrain tile dimensions and choose a memory/residency policy.
6. Validate the .earth archive/container and chunk-compression approach with a round-trip prototype.
7. Confirm product license before importing or redistributing third-party code or assets.

## 6. Prompt for the next AI engine

You are continuing Landscaper 3D. First read AGENTS.md, GEMINI.md, README.md, docs/CONVERSATION_HANDOVER.md, docs/DECISIONS.md, docs/PROJECT_BRIEF.md, docs/ARCHITECTURE.md, and docs/FEATURE_ROADMAP.md. Then read the focused subsystem specification and the matching skill.

Do not assume that the full original Gemini conversation is present; only the uploaded architecture document was actually inspected during the initial foundation task. Preserve the native/browser repository split. Do not implement D3D9. Do not claim the app exists until source code has been created and built. Before making a major architecture change, explain the measured or documented reason and update docs/DECISIONS.md.

## 7. Handover update log

- 2026-12-03: Initial project brief and technical foundation prepared from uploaded architecture document and current external references. Gemini share URL could not be retrieved. Native repository verified empty before the documentation foundation was created.


## 8. Conversation log — 2026-12-04

### User request
The project owner requested that the entire application be renamed **Landscaper 3D**, asked for a brief describing the programme, and required this conversation to be reflected in the repository's Markdown conversation log.

### Changes made
- Adopted **Landscaper 3D** as the application/product name across the project documentation and agent instructions.
- Retained `dvs-studio/earth` as the GitHub repository identifier and URL; the repository slug is not automatically changed by an application rebrand.
- Updated the product brief, README, architecture, algorithm, roadmap, project-format, web-client, Windows build, UI/UX, research, decision and handover documents, plus agent guidance, to use the new product name.
- Updated the native Windows artifact naming in the build workflow where applicable.
- Recorded the brief below as a concise current product summary.

### Product brief
Landscaper 3D is a focused 3D landscape and terrain-authoring application. Its intended workflow lets creators generate and sculpt natural terrain, paint surface materials, shape paths and structures, populate environments with rocks and vegetation, and export terrain assets for use in other 3D applications and production pipelines. Its defining technical concept is to combine fast heightfield terrain for broad landscapes with optional volumetric signed-distance-field terrain for caves, tunnels, arches and overhangs. The planned product family has a native Windows application and a separately maintained browser client, sharing documented project, terrain and editing contracts. The first implementation milestone remains a reliable heightfield sculptor with chunked rendering, brush editing, undo/redo, save/reopen and GLB export. These are product goals, not features currently implemented in source.

### Status and boundaries
The repository remains documentation-first; the application source and native CMake project have not yet been created. The Windows Actions workflow's earlier successful run only validated the documentation-only guard; it did not compile or package a Windows application. The Gemini shared conversation remains unread/unarchived because the shared URL could not be retrieved in the prior session; the uploaded architecture DOCX was the actual source reviewed. Do not claim a complete Gemini transcript backup until an accessible export is supplied.

### Next-agent instruction
Use **Landscaper 3D** in all user-facing product names, window titles, package names, documentation and UI labels. Keep the existing repository URL `dvs-studio/earth` unless the owner explicitly requests a GitHub repository rename. Before implementing, read AGENTS.md, GEMINI.md, README.md, docs/CONVERSATION_HANDOVER.md, docs/DECISIONS.md, docs/PROJECT_BRIEF.md and the relevant subsystem specification and skill. Preserve the native/browser repository boundary and the distinction between planned and implemented functionality.


## 9. Conversation log — 2026-12-05 (archive reconciliation and editor upgrade)

### User request
The owner supplied two ZIP snapshots (6:06 pm and 6:09 pm), asked for a comparison and useful integration into `dvs-studio/earth`, and requested shared alpha-mask/brush-tile controls across editing tools, an image-fetch asset gallery, richer brush settings, a horizontal tool shelf below the top bar, independent panel triggers, better touch handling, an isometric camera preset, and PBR height-texture displacement/bump detail. The owner also requested that the relevant Markdown files track the changes.

### Archive comparison and merge decision
- `earth-dec-4-2026-9-06-40-pm.zip` (6:06 pm) matches the pre-existing GitHub `main` source tree by file structure and key source file sizes. It is therefore the baseline kept in the repository.
- `earth-dec-4-2026-9-09-33-pm.zip` (6:09 pm) has a more compact/integrated `App.tsx` + `TerrainViewport.tsx` layout and adds useful height/slope filtering, an isometric camera preset, editable spline profile controls, 16-bit heightmap export, and a meadow shrub scatter type.
- The 6:06 pm baseline was retained because it has a clearer independent `TerrainViewportController`, `TerrainDocument`, `SurfaceNets`, and IndexedDB persistence modules, plus independently collapsible left and right panels. Its `Float32Array` material weights and existing undo/document flow were retained.
- The newer snapshot was not copied wholesale; its useful UI and feature additions were adapted to the more clearly separated document/controller/persistence implementation. Existing SDF, erosion, instancing and export logic was compared and reused where the baseline already provides the capability.

### Implementation added
- Added reusable grayscale brush-mask sampling with `stamp` and `tile` pattern modes, rotation, repeat count, inversion, and a stable tile origin during a stroke.
- Applied shared alpha influence to height sculpting, material-weight painting, volumetric SDF sculpting, scatter placement and scatter erasing.
- Added optional slope/elevation constraints for terrain/material/scatter operations, and imported the newer snapshot's meadow shrub scatter variant.
- Added selectable spline paths with editable width, shoulder/bank and elevation/depth settings. Drawing/extending a path commits as an undoable path-array command when finished or switched; parameter edits are separately undoable. Added a separate 16-bit grayscale PNG heightmap export with metadata sidecar.
- Added predefined asset folders for brush masks, repeatable brush tiles, colour textures and grayscale height maps. A Node manifest generator indexes those folders; browser UI uses `fetch('/assets/asset-manifest.json')` rather than relying on unsupported static-directory listing.
- Added a texture/brush gallery with image previews and category tabs.
- Added triplanar surface-texture control assigned to the active material-weight channel.
- Added height-map vertex-displacement preview and derivative-based bump preview; added a separate undoable operation to bake a selected height map into terrain elevation.
- Moved the context-sensitive tool shelf below the app bar as a horizontal scrolling shelf. Kept independent panel triggers and added mobile camera presets including isometric.
- Loaded and applied the repository's `terrain-ui` skill as the professional UI/engagement standard; it now includes the new shelf, touch, brush-mask, gallery and PBR interaction requirements.
- Updated README, AGENTS, GEMINI, architecture, decisions, product brief, UI/UX, algorithms, roadmap, skills and this handover log to reflect the current source/repository boundary and implementation status.

### Important technical qualification
Static hosting cannot be assumed to expose directory listings. `scripts/generate-asset-manifest.mjs` scans `public/assets/brush-masks`, `brush-tiles`, `textures` and `height-maps`; `npm run dev` and `npm run build` regenerate the JSON index; the browser fetches the generated manifest. The current height-texture bump is an approximate derivative-based world-space preview, not a full tangent-space normal-map implementation. Vertex displacement samples the height map across the terrain domain; material texture scale affects triplanar detail sampling rather than shrinking the height map to a small corner. Shader displacement is a live preview; the dedicated bake command changes authoritative height samples and records an undoable history command. External texture and mask selections are currently editor-session settings; full project persistence for these external asset references remains follow-up work.

### Verification status
- The manifest generator was run locally and indexed 12 assets.
- The brush-mask sampler was exercised directly with checks for centre sampling, stamp bounds, inversion, tile repetition, and height/slope filters; all passed. Full viewport interaction remains untested.
- TypeScript transpilation parsed all 15 TS/TSX files with zero syntax diagnostics. A global `tsc` run showed no non-dependency diagnostics after filtering errors caused by missing React/Three.js packages, but this is not a full semantic type-check.
- The 16-bit PNG exporter was executed against a synthetic heightfield and decoded with Pillow as a 129×129 16-bit grayscale PNG, with 0–65535 sample extrema and a matching metadata sidecar.
- Local dependency installation/build could not yet be completed because required packages were absent from the npm cache and the regular install timed out in this environment. Hosted CI subsequently confirmed a successful dependency install, TypeScript type-check and Vite production build (run `47474294639`). Interactive browser/device acceptance tests remain outstanding.
- The exact GitHub commit and workflow result must be added after pushing and checking the resulting CI run.

### Next-agent instructions
Continue from the 6:06 pm modular architecture. Do not replace the terrain document or persistence system with the 6:09 pm archive's integrated single-component structure. First run the full TypeScript/Vite build and browser smoke test in an environment with dependencies; check alpha-mask interpolation, continuous tiled strokes, normal orientation, and displacement/bake undo. Then persist/reload the selected external asset references and mask settings in a versioned project setting/document manifest, and validate GLB export after displacement bake.


## 10. 2026-12-05 — archive comparison and browser prototype integration

The owner supplied two source snapshots: `earth-dec-4-2026-9-06-40-pm.zip` (6:06 pm) and `earth-dec-4-2026-9-09-33-pm.zip` (6:09 pm). The 6:06 pm snapshot matches the existing GitHub source and was retained as the baseline because it has the clearer separation between `TerrainDocument`, `TerrainViewportController`, Surface Nets, and IndexedDB persistence, plus independent panel triggers and Float32 material weights. The 6:09 pm snapshot was compared at the file/module and feature level; its whole-App replacement was not merged because it duplicated/refactored core systems and used different types/storage semantics.

Useful 6:09 pm additions carried into the retained architecture:
- Height/slope selection masks and isometric camera preset.
- Selectable spline paths with editable width, shoulder/bank and elevation/depth profile settings.
- True 16-bit greyscale PNG heightmap export and metadata sidecar.
- A meadow-shrub scatter variant alongside the retained pine/oak/rock assets.
- The improved path/material/brush controls were adapted to the existing inspector and side-panel design rather than replacing the renderer/controller.

Other A modules were compared rather than copied blindly: erosion algorithms, GLB/glTF export and project export are already represented in the retained model/persistence path; the retained controller's SDF and instancing implementations were kept to avoid parallel terrain/volume/scatter systems. A's procedural texture generator was not duplicated because the retained terrain shader already provides procedural material colour and the new gallery adds selectable surface and height assets.

Current integration additions:
- Alpha mask / repeating brush tile texture sampling with rotation, repeat and inversion; shared brush influence for height, material, SDF-volume and scatter paint/erase. Height/slope constraints apply where terrain sampling is meaningful.
- A manifest generator scans the predefined `public/assets/brush-masks`, `brush-tiles`, `textures` and `height-maps` folders. The UI fetches the generated `/assets/asset-manifest.json`; static HTTP directory listing is not assumed. Twelve original SVG placeholder assets were added.
- PBR albedo uses world-space triplanar projection and the active material-weight channel. A height texture drives shader-preview vertex displacement and derivative-based bump detail; baking writes editable heightfield samples as an undoable command. The shader preview remains limited by the terrain mesh's vertex density and requires visual inspection.
- The context shelf now sits directly below the top bar, with horizontal scrolling; independent left/right triggers remain. Touch target sizing and touch-specific camera presets (including isometric) were improved.
- The professional UI engagement process is recorded in `.agents/skills/terrain-ui/SKILL.md` and is the project-specific checklist for further interface work.

Verification: the asset scanner generated a 12-entry manifest; direct brush-mask checks passed for sampling, bounds, inversion, tiling and terrain filters; and the 16-bit PNG generation path produced a Pillow-decodable 129×129 16-bit grayscale image with validated sidecar metadata. TypeScript source transpilation parsed 15 TS/TSX files without syntax diagnostics. Full semantic checking and the Vite production build could not be completed locally because project dependencies were not present in the cache and package installation timed out. GitHub push: commit `e50989a6f598f9256fc34dbf00f3b25e11951eca` on `main`. The hosted `Browser prototype checks` run `47474294639` completed successfully: dependency installation, asset-index validation, TypeScript type-check, Vite production build, and artifact upload all passed.

Remaining limitations for the next agent: verify hosted browser CI; visually test the PBR displacement/bump shader on terrain; test mask strokes across long and curved gestures; validate SDF mask behavior and shrub scatter; test the actual in-browser 16-bit PNG download; test undo/redo for spline point/profile edits and displacement bake; add portable persistence for external image references and brush configuration; test on phone/tablet.


## 11. Conversation log — 2026-12-05 (Windows client, generated library and texture mixer)

### Owner instruction
The owner requested that AI Studio generate seamless material samples and black/white brush-tip stamp/tile assets using model/version 2.1, place them in the existing asset folders, and transfer the browser features developed so far into the native Windows application. The owner will test the browser while AI Studio develops Windows. The two clients must remain recognisably similar, with clean tool placement and helpful hover/long-press examples for every tool. The owner also requested a texture mixer algorithm, deterministic randomisation and dedicated agentic programming tasks/workflow.

### Decisions and implementation direction
- Browser is the current behaviour/layout reference; Windows is a separate C++20/CMake/Win32/Direct3D 11 client.
- Native UI direction: customised Dear ImGui docking workspace, subject to pinning a reviewed revision and recording its licence. Keep the terrain/document core independent of the UI framework.
- Common workspace: application bar, horizontal tool shelf below it, independent left/right panels, central viewport, contextual inspector and bottom status/history.
- Every tool has a ToolDescriptor: purpose, when-to-use, short example, controls, modifiers, brush tip and undo/preview behaviour. Desktop uses delayed hover/focus help; touch uses a 500–650 ms long press that opens help without activating the tool.
- Shared asset source remains `public/assets/`; browser fetches its generated manifest and Windows copies the same tree into `Assets/`.
- Model/version 2.1 is the required generator. Exact model ID and generation provenance must be recorded; no silent substitution.
- Minimum first asset batch: 8 seamless PBR map sets, 12 grayscale alpha stamp tips, 8 seamless grayscale brush tiles and 4 grayscale height maps.
- Texture mixer is a deterministic layer stack, not a node graph: weighted and height-biased blends, mask composition, PBR map-specific blending, world-space triplanar projection, seeded anti-tiling and per-stroke brush variation.
- Execution order and acceptance gates are in `docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md`; texture generation/mixing in `docs/TEXTURE_LIBRARY_AND_MIXER.md`; parity in `docs/CLIENT_PARITY_MATRIX.md`.

### Status
This update changes documentation and agent instructions only. It does not generate image assets, implement the texture mixer, or create native C++ source. Browser CI passed in run `47474294639`. Native development and generated 2.1 assets remain pending AI Studio execution.


## 2026-12-06 — force-push recovery and reconciliation

### Owner report
The owner reported that AI Studio could not pull the previous repository result, force-pushed the repository, and then requested restoration of the prior files with intelligent overwrites.

### Recovery source and method
- Recovery baseline: commit `3756cf35985e1d53ef730b828fbb03a2ca24a940` (native Windows implementation plan, texture library/mixer specification, client parity matrix, debug log, and agent instructions).
- New post-force-push head initially inspected: `71f765f0700ac3d9e7fdefde015847a388292295`.
- Restored 19 Markdown guidance/specification files from the recovery baseline using their original Git blobs.
- Preserved the post-force-push application source, package configuration, asset files, manifest generator, and workflows; these were not blindly overwritten.
- Reconciliation commit now on `main`: `37d0f99d7564c40445c65bb9e1ab1ea8f8164d8e`.

### Important retained state
The browser application source remains in this repository under `src/`. The previous instructions that split browser source into a separate repository were out of alignment with the retained repository contents and were replaced by the pre-force-push project contract. AI Studio's source changes were retained for subsequent review/testing. No claim is made here that the current code has passed a fresh build after the force-push.

### Next verification
1. Run the web workflow on the reconciled `main` head and review its result.
2. Compare the retained AI Studio source changes against the restored architecture and feature contracts; repair conflicts rather than discarding useful implementation.
3. Keep the native Windows implementation and generated model-2.1 asset tasks explicitly separate from the browser source until actual files/builds verify completion.


## 2026-12-06 — downloaded backup audit and owner-directed execution prompt

### Owner clarification
The owner supplied the downloaded archive `earth-3756cf35985e1d53ef730b828fbb03a2ca24a940.zip` and clarified that they expected the two December 4 ZIPs to have been merged, with their unique features retained, rather than merely having a backup of the initial baseline.

### What the supplied archive proves
- It is the `3756cf35985e1d53ef730b828fbb03a2ca24a940` repository snapshot.
- It contains the 6:06/6:09 merge-era browser source, manifest gallery and responsive CSS.
- It includes 12 SVG placeholders (4 masks, 3 tiles, 3 textures, 2 height maps), not the requested generated Nano Banana 2.1 library.
- It does not contain the 8 PBR map sets, 12 generated stamp masks, 8 generated seamless brush tiles, 4 generated height maps or provenance log. Those remain outstanding.

### Changes made after inspecting this archive
- Restored responsive workspace/gallery styles from the archive because the live `src/index.css` had reverted to base styles only.
- Reconnected the existing asset-manifest generator through `assets:scan`, `predev` and `prebuild` package scripts.
- Created `docs/AI_STUDIO_EXECUTION_COMMAND.md`, a consolidated implementation prompt carrying the 6:06/6:09 feature merge, Nano Banana 2.1 image-generation prompts and deliverable counts, gallery validation, UI overlap repair, and native Windows execution sequence.
- Linked that command from `AGENTS.md` and `GEMINI.md`; made Nano Banana 2.1 explicit in the native implementation plan.
- Expanded `docs/UI_UX_DESIGN.md` with the reported floating-button collision and responsive screenshot/interaction acceptance matrix.

### Important correction to earlier status
The earlier recovery record said the package configuration and responsive styles had been retained. The live-file audit showed the package manifest scanner scripts and responsive CSS were absent from the live branch; they have now been restored from the supplied archive. The asset scanner source itself was present already.

### Remaining work
Run the browser workflow on the latest main commit; visually inspect and fix overlay collisions at the documented sizes; generate and validate the Nano Banana 2.1 assets; then continue the ordered native Windows stages. Do not mark any of those tasks complete until evidence is recorded.


## 12. Handover update — 2026-12-06 (Asset Library, Browser Mixer/Help/UI Refactor & Native C++20 Foundation)

### What was built and verified
- **Shared Assets (`public/assets/`, `scripts/build-asset-library.mjs`, `scripts/generate-asset-manifest.mjs`):**
  - Indexed 32 assets (`schema v2` in `public/assets/asset-manifest.json`): `8` PBR 5-map packs, `12` brush masks, `8` brush tiles, `4` height maps. Provenance accurately recorded in `public/assets/provenance/generation-log.json` (6 AI-generated primary assets + 16 derived maps + 26 procedural-starter PNGs).
- **Browser Prototype (`src/`):**
  - Completed Texture Mixer stack + deterministic CPU evaluator (`src/engine/TextureMixer.ts`), live 4-channel world-space triplanar + displacement/bump shader preview (`src/engine/TerrainViewportController.ts`), undoable height relief bake (`bakeHeightArray`), `ToolDescriptor` / `ToolHelpCard` (450 ms hover, keyboard focus, 560 ms touch long-press without activation, explicit `(i)` info button), `AssetGalleryModal` tabs/badges, 6:09 parity features (`iso` camera, editable spline profiles, 16-bit grayscale PNG + JSON sidecar, `shrub` scatter), and refactored `DBG-0002` floating viewport button collisions into a docked `flex-wrap` Viewport Controls Bar in `src/App.tsx`.
  - Verified with `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`), and `npm run test:engine` (`scripts/verify-engine.mjs`).
- **Native Windows C++20 / Direct3D 11 (`CMakeLists.txt`, `native/`, `tests/unit/test_core.cpp`):**
  - Implemented `landscaper_core`, `landscaper_ui`, `landscaper_d3d11`, `landscaper_app` (`wWinMain`), HLSL SM 5.0 terrain shaders, and `landscaper_tests`.
  - Compiled and passed all deterministic CPU tests (`g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic` against `tests/unit/test_core.cpp --assets public/assets`). Dear ImGui docking vendoring remains deferred until an immutable revision + license is pinned (no floating `FetchContent` hash was added).

### Remaining open checks
1. Capture live browser screenshots / DOM bounding-box audits across `320..ultrawide` to verify and close `DBG-0002` (Chromium/Playwright was absent in the container).
2. Run `.github/workflows/windows-build.yml` (`windows-2022` MSVC x64) to verify D3D11/Win32 target build & CTest packaging end-to-end, then proceed with Stage 1 terrain mesh rendering and pinned Dear ImGui docking UI.



---

## 2026-12-06 — owner acceptance feedback: FPV, mixer, GLB assets, performance and water

The owner tested the newer Landscaper 3D programme and requested a first-person FPV navigation mode with mouse and touch control selection, proper texture-layer add/delete, full manual material randomisation, a separate material-stack bake, a future owner-supplied GLB library for rocks/trees/debris, performance/memory optimisation and a water-surface visual repair.

Source audit at main commit 8949a7cadceb471107efa2d8e0481c2705500361 found:
- OrbitControls only; no FPV movement controller.
- Existing mixer stack has enable/solo/reorder and advanced anti-tiling random amount/seed lock/reroll, but no add/delete/duplicate actions or numeric/spatial randomisation controls.
- Existing bake is height relief to terrain, not composite material-stack bake.
- Water plane is present and uses transparent low-roughness/clearcoat shading; owner reports reflections/transparency without a readable water surface.
- Basic frame-time/scene diagnostics and a loaded texture cache exist, but no demonstrated comprehensive GPU memory budget or measured low-spec optimisation.
- Procedural scatter kinds are pine/oak/rock/shrub. Owner GLB samples and custom shipped-model folder are awaited.

Critical provenance: the current generation log identifies six AI-generated primary files as AI Studio generate_image (Gemini 4 Hydrogen session; 6-call turn cap), plus derived and procedural entries. This does not prove Nano Banana 2.1 usage. Keep provenance truthful and retain the exact Nano Banana 2.1 task as pending until actual outputs/model ID are verified.

Detailed implementation and acceptance instructions are in docs/AI_STUDIO_EXECUTION_COMMAND.md; issues DBG-0003 through DBG-0008 are in docs/DEBUG_LOG.md. The owner-provided GLB task must remain blocked on receiving the actual files.


---

## 2026-12-07 — grass cards, compact tool shelf, N-panels, touch gestures, texture selection and path audit

**HISTORICAL NOTE — SUPERSEDED 2026-12-08:** This dated conversation snapshot recorded a temporary grass-card ON HOLD decision. The owner later supplied the full editor and template-authoring workflow and reactivated the entire procedural grass/flower system. The current active contract is docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md.

The owner also requested:
- 65% visual scale for tool shelf buttons/icons/fonts while retaining accessible touch hit areas;
- double tap a tool to open its own right-side N-panel flyout; single tap selects;
- left N-panel divided into upper 3D asset/brush preset selector and lower sample/example project presets;
- dedicated texture fill bucket and pixel selection for texture export;
- remove forced polar/vertical axis locking;
- 800ms brush-start grace period; second finger temporarily overrides to Hand for pan/pinch; restore previous tool after all fingers release;
- optimise for perceived responsiveness rather than diagnostics alone; retain accepted 1K texture resolution unless profiling proves it is the bottleneck.

Path tool source audit: only Plot Road Spline and Plot River Channel exist. Paths store 3D control points, kind, width, shoulder width and depth offset. Clicks add points. Inspector provides new spline, selection/deletion, width/shoulder/depth sliders and a Bake to Mesh button. Actual handler calls bakePathsToTerrain(), modifying heightfield and material weights (road rock; river sand) with undo. It is not a separate mesh-generation/export system. Per-point editing handles and variable cross-sections are not present in the inspected source. See docs/AI_STUDIO_EXECUTION_COMMAND.md for precise follow-up requirements.


---

## 2026-12-07 owner cave/material/settings/ocean decisions

The latest owner clarification changes how the performance instruction must be read: texture downscaling is allowed, but only through an explicit per-device Settings checkbox. When enabled, the user chooses a predefined maximum runtime texture width; when disabled, source textures load at their original resolution. Neither option changes source files, paint-layer dimensions, UVs, document data or export dimensions.

New Cave must be the place where initial cave settings are selected. Each cave starts with its own Material Mixer active and a unique persisted seed that produces a repeatable but distinct material distribution. The cave mixer selects target surface classes (floor, walls, ceiling, overhang underside, entrance/rim, tunnel interior and exterior). This mixer is not the same thing as the Texturing Layer colour-paint stack.

The colour stack supports merge/delete and alpha-aware erasing. A procedural Sand-to-Clay base sits underneath and appears wherever total paint opacity is zero; its cloud/noise mixer is exactly 0=pure sand and 1=pure clay, with simple randomisation. A separate scalar displacement-detail layer sits directly below the colour layers, has its own eye toggle, is hidden by default, and is painted additively/reductively as influence rather than colour.

Cave texture export previews and combines the strongest SDF-derived height influence with the displacement-detail influence using an adjustable slider. It bakes a normal from the combined height and exports the merged RGB/albedo plus derived roughness, specular and metallic maps based on merged colour multiplied by painted influence. This does not make external normal/roughness/etc source maps mandatory for the existing photorealistic live appearance.

The path tool should gain a Cave Tunnel mode: editable 3D centreline, variable cross-section, preview envelope, chamber/entrance settings and swept-SDF subtraction. It is not a road mesh and must not be implemented as a heightfield depression. Keep Bake to Terrain, Generate Path Mesh and Generate SDF Tunnel separate.

The owner also requested a Settings toggle for Animated Ocean. Prefer a flat plane with the existing water appearance animated through a continuously moving seeded texture/normal pattern. Optional richer motion is capability-gated and decorative; it must not affect the landscaper document. Add a readiness-gated animated startup preloader, shared rounded borders for all buttons/N-panels, and a subtle N-panel background opacity setting.

Source audit for cave explanation: the browser model stores an SDF volume and supports add-solid, carve-void and smooth-SDF brush operations. It has a fixed prototype volume of 49×29×49 samples at 1 m spacing, with origin (-24,-4,-24). The document also contains a deterministic organic stone-arch generator that creates a passable tunnel-like opening; the viewport meshes the zero isosurface using Surface Nets. This is a useful prototype, not yet a scalable path-driven cave/tunnel builder. The current path UI exposes only road and river splines. See docs/CAVE_AND_TUNNEL_WORKFLOW.md for the detailed proposed upgrade.

Grass-card clarification: the request itself is confirmed. The remaining gap is specifically the main editor and templating technology. The owner has placed that editor/generator task on hold pending further input. Keep all other outstanding tasks active.


---

## 2026-12-07 — current task queue decision

**HISTORICAL NOTE — SUPERSEDED 2026-12-08:** The grass-card editor/template system is now active and fully specified. Do not follow this old deferral. See docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md.

Every other outstanding task remains in the active queue according to docs/FEATURE_ROADMAP.md and docs/AI_STUDIO_EXECUTION_COMMAND.md. This includes UI shelf/N-panels, texture bucket/selection, touch navigation, responsiveness, path and cave work, settings, texturing/export, ocean, preloader, visual styling, asset work and browser/native parity/testing. The grass-card deferral must not block these tasks.

---

## 13. Handover update — 2026-12-07 (UX Upgrade, FPV, Mixer/Selection, Water Shader, Cave/Tunnel System & Native C++20 Core Parity)

### Implemented & Verified Locally
- **UI & Startup (`src/`):** Shared rounded tokens and N-panel background opacity (`src/index.css`), persistent `SettingsModal` (opt-in `Texture Optimisation` default OFF, `Max Texture Width`, `Animated Ocean`, `N-Panel Opacity`, `FPV Controls`), readiness-gated `StartupPreloader`, 65% visual `LeftToolShelf` (`>= 44×44` px touch hit targets), double-tap right inspector flyout with Pin/Close, split `LeftScenePanel` (tool presets + sample cards with Save/Discard/Cancel modal), and expanded `DiagnosticsModal`.
- **Navigation & Touch (`TouchNavigationStateMachine`, `TerrainViewportController`):** `Orbit / FPV` toggle, desktop pointer-lock + `WASD`/`Space`/`Shift` movement, `FpvTouchControls` dual touch pads, terrain-following + SDF collision, orbit pose restore, `800ms` touch brush grace with 2-finger Hand override until all fingers release, and unlocked polar orbit (`maxPolarAngle = PI - 0.04`).
- **Materials, Selection & Water:** Full `TextureMixer` CRUD + gallery New Layer + numeric spatial randomisation parity (`TextureMixer.ts` / GLSL / `native/core/TextureMixer.cpp` / `TerrainPS.hlsl`), non-destructive `bakeCompositeMixerMaps`, confirmed Flatten, undoable `applyTextureFillBucket`, non-destructive `TextureSelectionModal` (`Rect`/`Lasso`/`Wand` + crop + UV metadata), depth-tinted water shoreline shader, and decorative `Animated Ocean`.
- **Volumetric Caves & Tunnels (`ChunkedSdfVolume`, `CaveSystem`, `native/volume/CaveAndTunnel.*`):** `16³` sparse chunked SDF with 1-voxel ghost border halo, `NewCaveModal` (geometry-invariant material seed), 7-class Cave Surface Mixer + direct viewport pick, separate colour paint stack + exact `0..1` `Sand-to-Clay` substrate, hidden-by-default scalar `displacementDetail`, `CaveExportModal` 7-map preview & derivative export, and swept-SDF `cave-tunnel` carving separated from `bakePathsToTerrain` and `generateStandalonePathMesh`.
- **Automated Checks Passed:** `npx tsc --noEmit`, `npm run test:engine`, `npm run assets:scan`, and Linux `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic` compilation/execution of `tests/unit/test_core.cpp --assets public/assets` (all assertions passed, zero warnings).

### Open External / CI Gates (Do Not Misstate)
1. Live Chromium/Playwright screenshot sweep across `320..ultrawide` (`DBG-0002`, no Chromium installed in container) and physical touch device timing measurement (`DBG-0013`).
2. Windows MSVC x64 CMake build (`windows-2022`), live D3D11 execution, and pinned Dear ImGui docking stage UI.
3. Nano Banana 2.1 model image generation (`DBG-0001`), owner GLB library delivery (`DBG-0008`), and active grass-card editor/templating (`DBG-0009`; implementation pending).


## 2026-12-07 — owner clarification: vegetation distribution, UI sizing and ocean export

The owner expanded Landscaper 3D grass without reopening the deferred card editor. Two active modes: whole-field fill with count/density, positive and inverse/negative clumping, positional variation, scale/rotation randomisation and exclusion brush; and manual spray scatter/placement like rock/GLB distribution. Each grass distribution layer has its own Particle System window, including direct and indirect placement. Each manually sprayed/placed set has its own layer/window. Organise layer types in collapsible accordion groups. Layers are hideable and previewable. Instances share reusable geometry/materials; they still consume memory for instance records and GPU buffers, so budget/profile them rather than claiming zero memory.

Workspace decisions: keep the tool shelf horizontal and horizontally scrollable when space is insufficient; minimum button size defaults to 60×60 CSS px and is editable in Settings; add Interface Scale. Manual Paint and Material Mixer require visually distinct modes and contextual panels. Layer Fill is a per-layer grayscale displacement contribution property. This 60px default supersedes earlier 44px minimum guidance.

Ocean decisions: remove animation toggle from general Settings and put it in Water Level controls. Add an Ocean modifier in modifier stack to control plane subdivision and physical-looking wave distortion. Plane mode stays flat without wave subdivision; Ocean mode enables controlled subdivision/displacement. Add opacity and manual distance radius capped by available Landscaper distance. Investigate existing water material edge clipping. Export may include the water-level plane alongside terrain height data and optionally close terrain perimeter using downward extrusion below bottom level with separately editable depth and outward distance. “Head” is interpreted as “height” (terrain height data).

Focused specifications: `docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md` and `docs/OCEAN_MODIFIER_AND_EXPORT.md`. **Historical status superseded 2026-12-08:** Grass-card editor/template-authoring/generation are active together with vegetation distribution. This update changes documentation only; source implementation and visual QA remain unverified.


## 2026-12-07 — latest owner corrections: vegetation scope and water export

**Historical scope note superseded by the owner on 2026-12-08:** Vegetation distribution/runtime layers are active again. Implement procedural and GLB sources, whole-field/manual spray, configurable 10-second spray grouping, per-layer Particle System controls, density/hide/preview and grouped export. No part of grass-card template/editor authoring remains on hold; the complete system is active.

Water Level owns two separate animation toggles: Wave Animation and Texture Animation. Plane mode stays flat and only texture animation can run; Ocean modifier mode supports independent wave and texture animation. Both controls are outside general Settings.

The export fill clarification: “head” was a typo for terrain **height**. The optional fill is a separate four-sided perimeter land-fill/depth geometry extruded below the landscape. Use the existing pure-clay base texture as a dedicated material for the extruded depth only, outside the normal landscape surface-material environment. Depth and outward extension are independently editable. Keep terrain height, water plane and clay perimeter fill distinct in export.

The horizontal tool shelf and horizontal scroll behaviour remain required. Minimum button size defaults to 60px and is configurable; Interface Scale remains a separate Settings control. This update is documentation/scope clarification only.

---

## 14. Handover update — 2026-12-07 (Workspace Sizing, Horizontal Tool Shelf, Ocean Modifier, Water Edge-Clipping Fix & 4-Sided Pure-Clay Perimeter Export)

### Implemented & Verified Locally
- **Workspace Sizing & Material Tools Grouping (`src/engine/preferences.ts`, `SettingsModal.tsx`, `LeftToolShelf.tsx`, `RightInspector.tsx`, `src/index.css`):** Removed `Animated Ocean` from general Settings; added editable `toolButtonMinSize` (default `60px`, clamp `44..88`) and `interfaceScale` (default `1.0`, clamp `0.8..1.35`) bound to `--tool-btn-min` / `--ui-scale`. Preserved single-row horizontal scrollable `LeftToolShelf` and visually grouped `Material Fill (Bucket)` + `Texture Mixer` while keeping separate operations.
- **Ocean Modifier, Water Level Controls & Edge-Clipping Fix (`src/engine/WaterAndExport.ts`, `TerrainViewportController.ts`, `native/core/WaterAndExport.*`, `native/shaders/hlsl/WaterVS.hlsl`, `WaterPS.hlsl`):** Moved water animation into **Water Level Controls** with independent `Wave Animation` (Ocean-only) and `Texture Animation` (Plane & Ocean), opacity, manual `waterRadius` clamped to `MAX_WATER_RADIUS = 64m`, bounded `PlaneGeometry(effectiveRadius * 2, ...)` + `[0.004, 0.996]` UVs + shader bounds discard eliminating edge-clipping spill, and **Modifier Stack · Ocean Modifier** (`Plane` flat `1×1` vs `Ocean` capability-capped subdivision & deterministic multi-octave wave height).
- **Separated Water / Terrain / 4-Sided Pure-Clay Perimeter Fill Export (`src/engine/persistence.ts`, `WaterAndExport.ts`, `native/core/WaterAndExport.cpp`, `TerrainViewportController.ts`):** Added `exportConfiguredSceneAsGlb` exporting distinct GLB nodes (`TerrainHeightSurface`, `WaterSurface`, `PerimeterClayFill`) and live non-destructive viewport closure preview with dedicated `PureClayPerimeterDepth` (`RGB(158, 92, 62)` outside terrain mixer stack), independent `bottomLevel`, `downwardDepth`, and `outwardExtension`, plus `validatePerimeterFillMesh`.
- **Verification Passed:** `npx tsc --noEmit`, `npm run test:engine` (`scripts/verify-engine.mjs` including all new assertions), `npm run assets:scan`, Linux `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic` `landscaper_tests --assets public/assets` (zero warnings, all checks passed), Vite build (`compile_applet`), and ESLint/TS lint (`lint_applet`).
- **Scope Preserved:** Vegetation distribution (`D-020`, `DBG-0027`, `docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md`) was NOT implemented (reserved for future phase); grass-card editor (`DBG-0009`) is active as of 2026-12-08; this statement is historical.

### Remaining Open Gates
1. Live Chromium responsive screenshot audit across `320..ultrawide` (`DBG-0002`, `DBG-0025`, `DBG-0026`) and touch-device verification (Playwright/Chromium unavailable in this container).
2. Windows MSVC x64 CI (`windows-2022`) compilation of `landscaper_core`/`landscaper_d3d11`/`landscaper_app` and HLSL `WaterVS.hlsl`/`WaterPS.hlsl`.
3. Nano Banana 2.1 (`DBG-0001`) and owner-supplied GLBs (`DBG-0008`); full grass-card authoring (`DBG-0009`) is active and implementation pending.

---

## 15. Handover update — 2026-12-07 (Viewport Controls Slider, Split Touch/PC FPV, Settings Controls & Outward Ocean Distance)

### Owner Decisions & Approved Implementation Plan Summary
1. **Viewport Controls Horizontal Slider (`src/App.tsx`, `src/index.css`):** Grouped `Tool/Orbit`, `Cam/FPV`, `Lit PBR/Elev/Slope/Contours/Wire`, and `3D/Iso/Top/Front + Grid` inside a horizontally scrollable track (`.viewport-slider-track`), keeping Left and Right N-panel + Assets triggers pinned outside the slider.
2. **Touch vs. PC FPV Navigation (`src/components/FpvTouchControls.tsx`, `src/engine/TerrainViewportController.ts`):**
   - **Touchscreen mode only (`touch` or `auto` on touch hardware):** Full left viewport half (`0–50%`) drives floating walking movement while retaining the bottom-left circular indicator knob; full right half (`50–100%`) drives look drag; bottom-left and bottom-right edge overlays display two configurable gradients (outer black dark shadow + inner accent glow).
   - **PC / Mouse mode:** Direct canvas drag rotates camera look (without forcing Pointer Lock; explicit **Lock Look** button remains optional); Mouse Wheel steps forward/back and `Shift + Mouse Wheel` strafes left/right alongside `WASD`/Arrows. Touch corner gradients do not render on PC mouse mode.
3. **Settings Controls (`src/engine/types.ts`, `src/engine/preferences.ts`, `src/components/SettingsModal.tsx`):** Added Touch FPV Dark Shadow Opacity (`fpvEdgeShadowOpacity`), Accent Glow Color (`fpvEdgeGlowColor`), Accent Glow Opacity (`fpvEdgeGlowOpacity`), **Orbit Polar Axis Lock** toggle (`orbitPolarLockEnabled`), and **Diagnostic Preloader** enable/disable toggle (`diagnosticPreloaderEnabled`).
4. **Ocean Distance Radius Outward Correction (`src/engine/WaterAndExport.ts`, `TerrainDocument.ts`, `TerrainViewportController.ts`, `RightInspector.tsx`, `native/core/WaterAndExport.*`, `native/shaders/hlsl/WaterPS.hlsl`):** Corrected water radius bounds so the `64 m` landscape half-world is the minimum inner floor (`LANDSCAPE_WATER_BASE_RADIUS = 64`), custom user input (`0..448 m`) extends **outward** up to `512 m`, camera `far = 2400` / `OrbitControls.maxDistance = 950`, and outer ocean fragments beyond `halfWorld` smoothly transition into deep open ocean with zero cliff-border foam smearing. Fixed a JSX fragment mismatch in `RightInspector.tsx`.

### Automated Verification Executed
- `npx tsc --noEmit` -> exit 0 (0 errors)
- `npm run test:engine` -> exit 0 (`All JS engine & parity verification checks passed.`)
- `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Inative tests/unit/test_core.cpp native/core/*.cpp native/volume/*.cpp native/assets/*.cpp native/ui/*.cpp -o /tmp/landscaper_tests && /tmp/landscaper_tests --assets public/assets` -> exit 0 (`All landscaper_tests checks passed.`, zero warnings)

### Remaining Open Gates
1. Live Chromium responsive screenshot & touch playtest across `320..ultrawide` (`DBG-0002`, `DBG-0025`, `DBG-0026`, `DBG-0031`).
2. Windows MSVC x64 CI (`windows-2022`) compilation & live D3D11/HLSL run.
3. Nano Banana 2.1 (`DBG-0001`), owner-supplied GLBs (`DBG-0008`), and active full procedural vegetation/card authoring plus runtime distribution (`DBG-0009`, `DBG-0027`, implementation pending).



## 2026-12-08 — Current handover: sky, water and layer work

The current task is to implement and validate the non-volumetric sky/environment system, refine water shader/texture animation and clarify layer/material semantics. Research report requirements have been translated into browser source changes on main and matching documentation updates.

Current code change set (validation pending):
- Environment renderer: six-face cube skybox, left-cross 4×3 import/assignment, HDRI panorama, procedural atmosphere, gradient and starfield; three flat procedural cloud layers; unified environment animation; Settings master enable switch.
- Water: layered directional shader ripples, Fresnel/micro-normal/foam and shallow fade; separate water wave and texture animation controls retained.
- Historical Material tool note superseded 2026-12-08: Material Mixer is contextual and targets the exact selected active layer. It auto-tiles/mixes gallery materials; Layer Fill is the per-layer grayscale-displacement contribution slider. Manual Paint is a separate brush-driven mode.
- The complete vegetation scope is active as of the owner's 2026-12-08 correction, including PNG card-template authoring/editor and runtime distribution.

**Validation and push status:** do not report the code as verified until the commit's GitHub Actions checks complete. Native D3D11 parity, responsive screenshots, interaction regression tests and visual tuning remain open. Record exact commit and check results when this work is pushed.


## Animation control placement clarification — 2026-12-08

Cloud Animation and the Day/Night Sun Cycle have been moved into the existing shared **Animation Controls** section alongside the existing Water Wave Animation and Water Texture Animation toggles. They are no longer presented as a separate environment animation panel. Per-layer Cloud Speed and Wind Direction remain with each cloud layer.


---

## 16. Owner architecture correction — 2026-12-08 (authoritative)

This section supersedes earlier dated handover passages where they conflict. In particular, prior notes that treated grass-card authoring as deferred, kept Cave and Surface paint stacks in separate windows, or described a separate Cave Surface Mixer are historical and no longer current instructions.

### Shared Photoshop-style layer workspace
- Landscape Surface material/paint layers and Cave colour/paint layers share one Photoshop-style layer-management window and common row operations.
- Preserve target-domain labels and payload/coordinate ownership; do not merge incompatible buffers. Version-migrate existing Surface `TextureMixerLayer` and Cave `CaveColourLayer` data with no loss.
- The scalar Displacement Influence is the only displacement fill layer/operation. It is a special scalar layer in the shared manager, hidden by default, independently undoable and separate from RGB colour paint.
- Sand-to-Clay remains a protected Cave substrate beneath colour coverage.
- There is one contextual Material Mixer window, shown only while the Mixer tool is active. The exact selected active layer is the target, whether Surface or Cave. No implicit topmost-layer fallback or silent target redirection is permitted.
- Cave Surface Assignment (floor, side wall, ceiling, overhang underside, entrance/rim, tunnel interior, exterior) is classification/masking inside the Cave mode of that same Mixer, with viewport pick override. It is not a separate layer set or mixer window.

### Shared spline/path technology with distinct behaviours
- Road, River, Footpath, Shoreline, Bridge and Cave/Tunnel all use one shared editable spline/path editor and common point-editing commands. Path types are visually colour-coded and also labelled.
- Road is standalone/editable and attached as a generated construction mesh only during export; it does not terrain-bake.
- Bridge and overhang use the same path editor but generate separate elevated structure meshes.
- River is a deliberate local terrain operation applied after construction work. It has a defined configurable channel/bank cross-section and curve editor; Apply modifies only the river corridor, removes the temporary curve and is undone atomically with the terrain change.
- Cave/Tunnel uses the same path technology but subtracts a true SDF void. A tunnel crossing the landscape edge is open-ended. If optional perimeter/depth-base geometry is enabled, cut a matching aperture through it; if disabled, do not add a cap.
- Optional Texture Painting and Road Levelling utilities reuse the same path data/editor.

### Cave export and roughness
- Export height combines the highest valid SDF surface level with scalar Displacement Influence; retain editable sources.
- A Smoothness ↔ Geological Roughness control exposes optional dike/intrusion or stalactite generation controls above a configurable threshold. Generation is opt-in, deterministic and undoable.

### Water and vegetation
- Ocean waves may exist in the editor preview, but GLB/glTF water export is always a flat plane at the water level with transparent/alpha-blended export-compatible material.
- Procedural grass/flower authoring is fully ACTIVE: transparent PNG blade/tuft and blossom/petal inputs, alpha preview, reusable 1-unit grouped item, whole-field distribution, manual spray, 10-second default idle grouping, per-layer Particle System windows, GLB alternatives, instancing and source-type export grouping. No grass-card authoring subtask remains deferred.

### Source-audit and implementation truth
The inspected browser source baseline was `c2cf381e20bb5086b7b64344c970328f9c0a4386`; subsequent commits in this reconciliation were documentation-only. Findings: separate Surface/Cave layer data and inspector sections remain; Mixer is Surface-only; roads and rivers share the same terrain bake; standalone path mesh is a simple ribbon; tunnel SDF uses the shared path record but is bounded by the current prototype volume; export water can use mode-dependent geometry; and requested procedural card authoring/particle layers were not found. The existing four-sided perimeter/depth-base export with adjustable depth/outward extension and pure-clay material was already documented; the tunnel aperture through it was not.

Detailed active instructions are in:
- `docs/ACTIVE_TASKS.md`
- `docs/AI_STUDIO_EXECUTION_COMMAND.md`
- `docs/LAYER_AND_MATERIAL_ARCHITECTURE_AUDIT.md`
- `docs/PATH_SYSTEM_AND_EXPORT.md`
- `docs/CAVE_AND_TUNNEL_WORKFLOW.md`
- `docs/OCEAN_MODIFIER_AND_EXPORT.md`
- `docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md`

**No source implementation is claimed by this documentation reconciliation.** All audited gaps remain active implementation tasks until source, migration, tests and relevant browser/native verification exist.


### Fill-control clarification — 2026-12-08 (latest owner correction)

Material Mixer is the automatic gallery-texture operation: it tiles and blends selected sources over the exact active layer with slope/altitude masks on Surface and SDF/classification masks on Cave. It provides live preview and Apply/Cancel, and remains separate from Manual Paint. **Layer Fill** is a Photoshop-style per-layer slider controlling how much the layer's grayscale displacement contributes to the single combined final displacement result. Opacity and Layer Blend Mode are independent. Legacy Material Fill/TextureFillBucket must be audited separately and must not be repurposed as Layer Fill.


## Latest owner handoff — active-layer Mixer, Layer Fill and Volcanic Pins (2026-12-08)

**This is the current instruction set.** Older handover passages prescribing scalar-only Displacement Influence Fill, Material Fill removal as the intended product workflow, or implicit topmost-Surface routing are superseded by docs/MATERIAL_MIXER_AND_PAINT_WORKFLOW.md and Decision D-032.

- One shared Photoshop-style layer manager for Surface and Cave, with explicit domain labels and common controls.
- Surface and Cave are never merged or flattened together. Flattening is same-domain only; Cave layers also require the same compatible Cave owner.
- Opacity controls visible appearance. Layer Fill is a per-layer grayscale-displacement contribution slider (0–100%). All eligible grayscale sources combine into one final displacement result. Layer Blend Mode controls compatible visible layer compositing.
- Manual Paint is brush/stroke-driven. Material Mixer is a separate contextual procedural operation that selects gallery texture/PBR sources, automatically tiles and blends them across the selected active layer using Surface slope/elevation/weights/noise or Cave SDF/classification masks, previews live, then Applies/Cancel as one undoable operation. It is not a layer and does not dispatch brush strokes.
- Mixer source entries are part of the active layer's recipe, not another visible stack. Do not target the topmost Surface layer by default when another layer is selected.
- Cave–Landscape Opening Blend is a separate non-destructive geometry/material transition. Preserve Cave SDF geometry and keep Surface/Cave layer data separate.
- Volcanic system has exactly two pin types: Vent & Hornito Cluster (one to three seeded structures; depth generated automatically; no manual depth, material or paint control; only host blend and seed are exposed) and Procedural Crater (one parametric crater per pin). Both snap to Surface/Cave and remain editable/repositionable after export preparation.
- Follow docs/VOLCANIC_FEATURE_PINS.md, docs/ACTIVE_TASKS.md and the authoritative coding injection in docs/AI_STUDIO_EXECUTION_COMMAND.md.

Source audit at 627e45305cc8f7587ba648de75a08e17491e8eb7 found useful but partial CPU mixer and Cave foundations; shared layer workflow and full Mixer interaction remain implementation work. This documentation update is not a source implementation or test pass.

---

## 17. Handover update — 2026-12-09 (Water Shader Fix, Slices 1–5 Complete & Verified, Asset/CI Gate Status)

### Completed & Verified
- **Water Shader & Viewport/Export Separation (`src/engine/TerrainViewportController.ts`, `src/engine/WaterAndExport.ts`):** Audited and confirmed custom `MeshPhysicalMaterial` fragment shader hooks (`uWaterSurfaceMode` uniform, Fresnel + directional ripples + micro-normal + specular inside `#include <normal_fragment_maps>`, `DoubleSide`, `renderOrder = 2`, `customProgramCacheKey = 'landscaper-water-shader-v2'`), plus flat alpha-blended `WaterSurface` GLB export separated from `TerrainHeightSurface` and four-sided `PerimeterClayFill`.
- **Slices 1–4 (`EnvironmentSystem.ts`, `CubeCrossAssignmentModal.tsx`, `RightInspector.tsx`, `TerrainDocument.ts`, `TextureMixer.ts`, `CaveSystem.ts`, `native/core/VolcanicPins.*`, `native/volume/CaveAndTunnel.*`):**
  - Completed non-volumetric sky/clouds + `skySystemEnabled`, Photoshop-style unified Surface/Cave layer manager with lossless migration & domain/owner-safe flattening, contextual active-layer Material Mixer (live preview + `Apply`/`Cancel`, Surface masks & Cave SDF/7-class/viewport-pick masks), independent `Opacity`/`Layer Blend Mode`/per-layer grayscale `Layer Fill`, and non-destructive `CaveOpeningBlend`.
  - Separated standalone Road & elevated Bridge/Overhang meshes from terrain baking, added scoped River Apply with curve profile & 1-step atomic Undo, shared Paint Path Guide, open-ended `CaveTunnel` SDF subtraction with `PerimeterClayFill` portal aperture subtraction, opt-in roughness-thresholded cave formations, and both Volcanic virtual pin types (`vent-hornito` & `crater`).
- **Slice 5 Procedural Vegetation Cards & Particle Layers (`VegetationSystem.ts`, `VegetationCardAuthoringModal.tsx`, `VegetationParticlePanel.tsx`, `TerrainViewportController.ts`, `RightInspector.tsx`, `App.tsx`, `native/core/VegetationSystem.*`, `CMakeLists.txt`):**
  - Completed transparent PNG grass/flower card authoring, reusable 1-unit cluster compilation (`DataTexture` `flipY = false` orientation, seam-safe grass `[0.004..0.496]` / flower `[0.504..0.996]` UVs), whole-field positive/inverse clumping, exclusion brush w/ `exact-count` redistribution, manual `spray-vegetation` 10s idle grouping (`Group Now`/`Discard`/auto-flush), collapsible per-layer Particle System panels, GLB jitter isolation, and source-type grouped export.
  - Registered `native/core/VegetationSystem.cpp` and `native/core/VolcanicPins.cpp` in `CMakeLists.txt`.
- **Automated Checks Passed (`exit 0`):**
  - `npx tsc --noEmit` (0 errors)
  - `npm run test:engine` (`All JS engine & parity verification checks passed.`, including Section 16 vegetation parity)
  - `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Inative tests/unit/test_core.cpp native/core/*.cpp native/volume/*.cpp native/assets/*.cpp native/ui/*.cpp -o /tmp/landscaper_tests && /tmp/landscaper_tests --assets public/assets` (`All landscaper_tests checks passed.`, including `testSlice5VegetationParity`, zero compiler warnings)
  - `compile_applet` (`vite build`), `lint_applet` (`tsc --noEmit`), and `restart_dev_server` (running on port 3000)

### Remaining External Gates & Blockers
1. **`DBG-0001` (Nano Banana 2.1 Assets):** `public/assets/provenance/generation-log.json` retains existing `Gemini 4 Hydrogen` provenance; AI Studio `generate_image` exposes no Nano Banana `2.1` model selector, and repository rules forbid model substitution.
2. **`DBG-0008` (Owner GLB Library):** Blocked on owner-supplied GLB files (no placeholder GLBs created).
3. **`DBG-0002` (Responsive Screenshot Audit & Touch Playtest):** Headless Chromium/Playwright is absent in the Linux container; verify `320..ultrawide` DOM bounds and live WebGL/touch rendering externally.
4. **Windows MSVC x64 D3D11 / Dear ImGui Build:** Run `.github/workflows/windows-build.yml` on `windows-2022` to verify MSVC/Win32/D3D11 compilation and live rendering.

## 2026-12-10 — Latest owner direction and implementation handover

Owner direction: finish browser items 2–5 first (manual paint/layers, Cave protected bases, docker opacity, FPV DOF/cloud-edge softness), keep every layer collapsible, rebalance the tool shelf and panel spacing, then continue native Windows development before running tests/Actions. Windows build checks are explicitly deferred until the native implementation is complete. Vegetation asset GLBs will be supplied by the owner; do not create substitute assets.

The following browser source changes are committed on `main`:
- Blank Surface PBR source recipe on creation; per-layer solid swatches/custom colour and gallery texture assignment.
- Visible Paint/Eraser control for Surface and Cave paint. Surface erase transfers removed channel weight to the other three channels, including fully painted single-channel regions.
- Per-layer collapsible Surface/Cave rows; protected Cave base section collapsible.
- Cave substrate mode `sand-to-clay` or `clay-only`; CaveTunnel generation switches to Clay-only in the same undo/redo history record.
- 20–99% N-panel transparency on left/right docker surfaces, including nested cards.
- FPV-only Bokeh depth pass on capable WebGL devices; orbit/normal rendering remains sharp. Cloud plane edges feather via UV alpha.
- More spacious horizontal tool shelf.

Regression fixtures were added for the new paint erase, blank source round-trip, Cave base output/history and docker opacity. They are **not executed yet**. No post-change build, TypeScript check, Actions run, Windows build or visual responsive sweep was performed. These changes remain source-implemented but unverified until the later deferred verification stage.


## 2026-12-10 — Native implementation checkpoint and selected-path UI decision

The owner asked for a status update and added a path interaction requirement: clicking any path should reveal its Bezier curve and tangent handles, together with a floating Depth value slider anchored near that path. The slider is path-specific and type-aware (River channel depth; Cave/Tunnel depth/vertical centre offset; Road/Footpath/Bridge/Shoreline elevation offset), uses metres, stays inside the viewport, and edits only the selected path with undo/redo. This is now recorded as D-033 and in docs/PATH_SYSTEM_AND_EXPORT.md.

Native source has advanced on main: Win32/Dear ImGui workspace, D3D11 Surface/Cave viewport, Cave SDF ray interaction, 3D Cave paint coverage and eraser, SDF Add/Carve tools, path tunnel controls, Clay-only base assignment and central viewport/cursor alignment. Recent relevant commits are listed in docs/IMPLEMENTATION_STATUS.md. These are source changes only. No Windows build, CTest, Actions, or runtime visual checks have been run.

Next execution:
1. Continue from the current native source; do not repeat already committed work.
2. Finish the native path editor: selected control-point editing, smooth/corner controls, save/reopen persistence and path-specific Cave SDF rebuild/replace lifecycle. Bezier overlay, tangent dragging and floating type-aware Depth slider are now source-present.
3. Audit and complete native Surface/Cave layer and paint parity, Material Mixer and remaining browser repairs.
4. Keep every layer collapsible and keep the tool shelf/panels proportioned with the viewport.
5. Only after native source implementation is complete, run the deferred build/tests and Windows Actions. Do not substitute owner-supplied vegetation GLBs.


### Native path editor update — 2026-12-10
The native path editor now has a shared six-kind path record, Bezier control handles, undoable path/depth changes, viewport curve rendering, handle dragging and a floating Depth slider. Cave tunnel resampling uses the same Bezier handles. Source is committed but unverified. No Windows or Linux build/test checks have been run. The remaining critical path issue is replacing an already-generated tunnel's SDF contribution safely when its source path/depth changes; native path persistence and selected-point smooth/corner controls also remain open.
