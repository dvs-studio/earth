# Native Windows implementation plan — AI Studio execution authority

**Status:** Owner-approved plan; native C++20 core, D3D11 device/render scaffold, HLSL shaders, Win32 app entry point and CPU tests are present in `native/` and `tests/`. Full Windows runtime, UI integration and release acceptance remain in progress; use `docs/CLIENT_PARITY_MATRIX.md` for current subsystem status.
**Coding agent:** Google AI Studio.
**Reference client:** Browser prototype in `src/`.

## Mission

Build the Windows desktop counterpart to the current browser prototype. The browser is the reference for behaviour and visual organisation. The two clients may use different rendering and UI technologies, but must share project semantics, tool names, brush settings, material behaviour, defaults, undo rules, asset IDs and acceptance fixtures. They must remain recognisably the same application.

Do not turn Windows into a reduced terrain viewer. Do not copy TypeScript directly into C++. Share specifications, JSON manifests, project fixtures and deterministic test vectors.

## Chosen implementation direction

- C++20, CMake, MSVC, Win32, Windows x64 and Direct3D 11. No D3D9.
- Keep a deterministic CPU implementation for every core terrain/material edit; D3D11 is an execution/rendering backend, not the document owner.
- Use RAII for COM resources, explicit ownership for GPU handles, feature/format detection, bounded memory and device-loss recovery.
- Use WIC for raster image decoding where practical. Generate the shared asset library as PNG for reliable native loading.
- Use Dear ImGui's docking branch as the initial native workspace framework, with a bespoke Landscaper 3D theme and controls. Do not ship the default demo appearance. Pin an immutable upstream revision and record its licence before adding it. Keep application and terrain logic independent of ImGui.
- Review every new dependency for purpose, licence, maintenance, platform support and footprint. Do not use floating dependency versions in release builds.

## Native source structure

```
CMakeLists.txt
cmake/
native/
  app/                 # WinMain and application orchestration
  core/                # document, units, commands, undo, project semantics
  terrain/             # heightfield, tile cache, CPU brush kernels, normals
  volume/              # SDF storage, volume brushes, Surface Nets
  materials/           # PBR layers, masks, texture mixer, triplanar sampling
  paths/               # spline model and road/river profiles
  scatter/             # deterministic placement and erasing
  assets/              # manifest reader, image decode, asset references
  io/                  # .earth persistence, recovery, PNG/GLB export
  render/d3d11/        # device, swapchain, terrain rendering, picking
  ui/                  # workspace, shelves, inspectors, tooltips, dialogs
  platform/win32/      # input, file dialogs, DPI, window integration
  shaders/hlsl/
tests/
  unit/
  fixtures/
  parity/
```

CMake targets: `landscaper_core`, `landscaper_d3d11`, `landscaper_ui`, `landscaper_app`, and `landscaper_tests`. Keep `core` free of Win32 and D3D headers.

## Ordered development stages

### Stage 0 — inspect and scaffold
1. Read AGENTS.md, GEMINI.md, README.md, docs/CONVERSATION_HANDOVER.md, docs/DECISIONS.md, docs/ARCHITECTURE.md, docs/PROJECT_FORMAT_AND_INTERCHANGE.md, this plan, docs/TEXTURE_LIBRARY_AND_MIXER.md, docs/CLIENT_PARITY_MATRIX.md and the native/engine/UI skills.
2. Inspect the complete browser source and run its current checks. Treat actual source behaviour, not assumptions, as the reference.
3. Create CMake skeleton, Win32 window, D3D11 device/swapchain and adapter/feature/format diagnostics.
4. Add CPU-only test target and shared project/command fixtures.
5. Pin and record the UI dependency revision/licence.
**Exit:** Windows CI configures, builds, tests, installs and uploads a non-empty package.

### Stage 1 — matching workspace and viewport
- Application bar at top.
- Contextual horizontal tool shelf immediately below it.
- Independent left hierarchy/layer panel and right inspector panel.
- Dominant central D3D11 terrain viewport.
- Bottom status/history/progress/diagnostics.
- Camera orbit, pan, zoom, perspective/orthographic and isometric presets.
- DPI-aware controls, keyboard navigation, visible focus and resettable panel layout.
**Exit:** a deterministic 129×129 heightfield fixture renders with matching bounds/orientation to the browser.

### Stage 2 — document and core sculpting
- Float32 height samples; double-precision world origin; explicit units and coordinate conventions.
- Raise, lower, flatten and smooth commands.
- Swept/resampled strokes with brush radius, strength, falloff, spacing and pressure where available.
- Undo/redo deltas, save/reopen, autosave and crash recovery.
- Same numerical defaults and command semantics as browser.
**Exit:** create → sculpt → undo → redo → save → close → reopen reproduces the same fixture within documented tolerance.

### Stage 3 — alpha masks, tiles and tool education
- Shared grayscale sampler: white = full influence, black = no influence, grey = partial.
- Stamp/tile mode, interpolation, rotation, repeat/scale, inversion, opacity, stable stroke anchor and preview.
- Apply same influence semantics to terrain sculpt, flatten/smooth/noise/stamp, material paint/erase, SDF add/subtract/smooth and scatter paint/erase.
- Add slope/elevation constraints where terrain samples apply.
- Add a central ToolDescriptor registry for every tool.
**Exit:** mask and stroke fixtures match browser within documented tolerance; every tool has complete help content.

### Stage 4 — assets, PBR and texture mixer
- Use `public/assets/` as the one source library. Copy it to packaged `Assets/` on Windows, preserving relative paths.
- Extend the asset manifest to v2: stable IDs, relative paths, browser URLs, type, preview, map-set membership, dimensions, bit depth, tileability and provenance.
- Browser fetches the manifest; native reads the same manifest from disk. Do not rely on directory listings.
- Native gallery mirrors browser categories and previews.
- Implement triplanar albedo/normal/roughness/height/AO, material weights, height displacement preview, bump preview and undoable displacement bake.
- Implement deterministic CPU texture mixer first, then HLSL. Follow docs/TEXTURE_LIBRARY_AND_MIXER.md.
- Persist layer settings, map references, mask rules and seeds.
**Exit:** material fixtures match across browser and D3D11; save/reopen preserves the stack.

### Stage 5 — paths, scatter and volume
Implement spline selection/editing and profiles first; then road/river influence; deterministic masked scatter; SDF add/subtract/smooth; Surface Nets and seam tests; then bridge/arch/retaining-wall geometry. Preserve common command/undo semantics.
**Exit:** a shared fixture containing a path, scatter layer and SDF chunk can be opened, edited, undone, saved/reopened and exported.

### Stage 6 — export and acceptance
- 16-bit grayscale PNG heightmap and metadata sidecar.
- GLB/glTF export validated with Khronos glTF Validator.
- Recovery, diagnostics, progress/cancel, memory-budget and low-spec checks.
- Complete docs/CLIENT_PARITY_MATRIX.md with test evidence.
- Debug and Release Windows CI, real Windows 10/11 test, low-spec GPU test.
**Exit:** owner can create, edit, save, reopen and export the same project in both clients without confusing control or file differences.

## UI parity contract

Use `.agents/skills/terrain-ui/SKILL.md` as mandatory design method. Keep the same relative layout and labels:
1. App bar: menus, project title/save state, workspace, undo/redo, help.
2. Tool shelf below bar: horizontal, scrollable and contextual.
3. Left: scene/hierarchy and terrain/material/path/scatter layers.
4. Centre: viewport, camera controls, brush cursor and overlays.
5. Right: contextual inspector.
6. Bottom: history, progress, coordinates/status and performance.

Keep left and right panel triggers independent. Do not ship default ImGui styling. Use consistent icons, readable labels, restrained geological/technical visual language and generous hit targets.

### Tooltips for every tool
Each ToolDescriptor must contain name/icon, purpose, when-to-use, a concrete example, primary controls/modifiers, brush tip/mask mode, undo/preview behaviour and shortcut if assigned.
- Mouse hover: delayed tooltip after about 450 ms.
- Keyboard focus: accessible help tooltip.
- Touch: 500–650 ms long press opens a larger help card; opening help must cancel tool activation. Normal tap selects tool.
- A visible info affordance must also open help; essential instructions are never hover-only.
- Include a small brush-tip preview where useful and avoid covering the active brush cursor.

## Image library assignment — model/version 2.1

Generate the actual starter assets with **Google Nano Banana 2.1** (the image-generation model/version 2.1) in the Google AI Studio environment. Record the exact provider/model ID exposed by the active Studio model selector; do not guess or relabel the model. Record exact provider/model ID, generation date, prompt ID/text, dimensions and post-processing in `public/assets/provenance/generation-log.json`. Do not silently substitute another model. If 2.1 is unavailable, report the exact blocker and wait for owner direction.

Minimum batch:
- 8 seamless PBR material map sets: alpine rock, granite, sandstone, slate, compact soil, loam, moss/lichen, weathered clay or gravel.
- 12 black/white brush-tip stamp masks: hard/soft round, oval, chisel, ridge, crack, chipped edge, cloud, rock cluster, grass clump, leaf cluster, speckle.
- 8 seamless grayscale brush tiles: rock grain, fine cracks, gravel flecks, grass fibres, leaf noise, soil grain, erosion streaks, sparse speckles.
- 4 grayscale height maps: ridge, rolling hills, plateau, valley/erosion.

Material pack layout: `public/assets/textures/<material-id>/{albedo,normal,roughness,height,ao}.png`. Brush stamps go in `public/assets/brush-masks/`; repeating tiles in `public/assets/brush-tiles/`; terrain relief maps in `public/assets/height-maps/`.

Generation constraints:
- Material maps: 1024×1024 or larger; true top-down orthographic surface samples; seamless opposite edges; neutral even illumination; no perspective, object silhouettes, borders, text, watermarks, cast shadows or baked highlights.
- Albedo, normal, roughness, height and optional AO must share dimensions and spatial alignment. Declare normal convention (OpenGL +Y or DirectX -Y) and convert consistently.
- Brush stamps: 512×512 or 1024×1024 8-bit grayscale PNG; centred shape; white = full influence, black = none, grey = partial; no text or decorative framing.
- Brush tiles: 512×512 or 1024×1024 seamless 8-bit grayscale PNG, both axes.
- Height maps: grayscale PNG, preferably 16-bit.
- Validate dimensions, bit depth, grayscale histograms, 3×3 seam previews, all four edges/corners, normal orientation, map alignment, integrity and near-duplicates. Keep existing SVG placeholders until replacements pass.
- If the model cannot create valid secondary PBR maps, derive them with documented deterministic image processing and mark them as derived, not AI-generated.

## Texture mixer and randomisation

Follow docs/TEXTURE_LIBRARY_AND_MIXER.md. Required layer controls: material/map set, world scale, triplanar sharpness, opacity, mask source/remap, blend mode, height influence/transition, randomisation amount, rotation/scale/offset variation, persistent seed, enable/solo/reorder/duplicate/remove.

Required masks: painted, brush alpha, height, slope, curvature, noise, moisture and distance-to-path. Blend modes: normal weighted, height-biased, multiply and add-clamped. Keep the first implementation as a layer stack, not a node graph.

Randomisation must be deterministic from world coordinates and stored seeds. Never generate new variation every frame. Include lock-seed and randomise-seed actions; seed changes are undoable. Per-stroke brush jitter uses a separate stroke seed and must replay identically after undo/redo and reload.

## AI Studio working rules

AI Studio is authorised to execute this plan and decide internal code details within these boundaries. It must not change the architecture, project schema, UI hierarchy or feature order without documenting the reason in docs/DECISIONS.md and requesting owner approval for user-visible changes.

For each stage:
1. Write a brief task note: goal, files/modules, risks and acceptance tests.
2. Implement one vertical slice at a time; keep it buildable.
3. Add CPU tests before GPU shader acceleration.
4. Run CMake configure/build, CTest, static checks and package validation. Report exact commands/results.
5. Update docs/IMPLEMENTATION_STATUS.md, docs/CLIENT_PARITY_MATRIX.md and docs/CONVERSATION_HANDOVER.md.
6. Use the agreed branch; do not create multiple temporary branches for routine work.
7. Keep one docs/DEBUG_LOG.md for reproducible defects: symptom, reproduction, root cause, fix and test evidence.
8. Stop and report blockers; never silently drop features or substitute an unapproved design.

The owner will test the browser while AI Studio develops Windows. Do not block native scaffolding on browser acceptance, but do not claim parity until both clients have been tested.

## First AI Studio task

Start with Stage 0 and model-2.1 asset generation. In parallel prepare the Stage 1 design tokens and ToolDescriptor registry. Do not start SDF or GPU texture-mixer acceleration until the native scaffold, test harness and CPU mixer reference exist.

First report: native project tree, pinned dependency revisions/licences, Windows CI result, actual image model ID, asset counts by category, rejected-asset report and current parity matrix.


## Owner-requested gallery generation and UI repair gate (2026-12-06)

The required generator is explicitly **Google Nano Banana 2.1**. The image-library assignment above is a deliverable, not an optional research prompt. The agent must generate and commit the actual files, regenerate the manifest, validate the images, and show the populated gallery. SVG starter placeholders do not satisfy the generated-asset task.

Before declaring the workspace UI complete, audit every floating/viewport overlay in the browser reference and its native counterpart. In particular check the top-left panel/mode controls, centred overlay/camera strip, right inspector trigger, phone camera strip, brush/status feedback and any contextual popovers. Prevent collisions, clipping, occlusion of the viewport's active editing area, and controls becoming unreachable behind open panels. See the acceptance checklist in `docs/UI_UX_DESIGN.md` and the runnable handoff command in `docs/AI_STUDIO_EXECUTION_COMMAND.md`.


---

## Owner-requested navigation, material and performance parity additions — 2026-12-06

Extend the browser reference with FPV first, then implement equivalent native camera modes: Orbit/FPV toggle, mouse-look + WASD, touch/gamepad-compatible navigation where applicable, terrain-following eye height, collision/bounds, speed/sensitivity and input separation from editing tools.

Native Texture Mixer must include undoable/persisted add/delete/duplicate/rename/reorder, a separate composite material bake that preserves the source stack by default, explicit flatten, and deterministic manual seed/offset/rotation/scale variation matching the browser CPU fixtures and HLSL.

Prepare a manifest-driven shipped GLB model library for rocks, trees and debris. The owner will provide sample GLBs and a custom built-in model folder later; mark integration blocked on those files and do not fabricate substitute models.

Extend D3D11/browser diagnostics and acceptance with GPU memory estimates, texture/cache budgets, draw calls, frame time, chunk/scatter residency, adaptive quality and low-memory recovery. Profile before changing defaults. Fix water surface readability in both clients while preserving reflection/transparency and provide a low-end fallback.


---

## Owner-requested cave, texture-setting and ocean extensions — 2026-12-07

Carry the following semantics into the native C++20/D3D11 client after the browser reference has a tested vertical slice. Keep the browser and native project schema, map derivation, seed behaviour and user-facing labels aligned.

### Settings and startup
- Add a per-device Settings model with explicit texture-optimisation enable/disable and a predefined maximum runtime texture width selector (2048/1024/512/256).
- Runtime derivatives must not mutate source assets, paint-layer dimensions, UVs, document values or exports.
- Add Animated Ocean toggle, capability-aware fallback and N-panel background opacity.
- Add a readiness-gated animated preloader; respect reduced motion and low-power mode.

### Cave-owned systems
- Add New Cave initial settings and per-cave persistent random seed; cave Material Mixer starts enabled.
- Keep cave surface material assignment distinct from colour Texturing Layers and the scalar displacement-detail layer.
- Add surface classification/picking for floor, walls, ceiling, overhang underside, entrance/rim, tunnel interior and exterior.
- Add Sand-to-Clay base with exact 0/1 endpoints, colour-layer merge/delete and alpha-aware substrate reveal.
- Add hidden-by-default displacement influence painting and the same SDF-height/detail preview and export derivation contract as browser.

### Cave Tunnel path
Add 3D spline control points and cross-section profiles to native core path semantics. Generate a continuous swept SDF void, not a heightfield depression or mesh-only tube. Keep the source spline editable and store the generated volume as a rebuildable derived result. Support variable width/height, chambers, entrances, smoothing, junctions and chunk ghost samples. Use shared deterministic path-to-SDF fixtures.

### Ocean
The flat-ocean implementation animates the existing water material/texture with a stable random seed and continuous time. Optional richer surface motion is decorative and capability-gated. The ocean must never modify the terrain/SDF document or interfere with editing commands.

### Native acceptance
Settings persist per device; cave-specific mixer/paint/displacement data persists per project; export map hashes are stable for identical source/settings; undo/redo and save/reopen match browser semantics; tunnel path generation passes SDF sign, chunk-seam, branch/junction and collision/viewport preview tests.


---

## Native path-editor progress — 2026-12-10

A first source slice is present for shared Road/River/Footpath/Shoreline/Bridge/Cave-Tunnel records, cubic Bezier control handles, path/depth undo history, selected path overlays, tangent dragging, and the floating type-aware Depth slider. Cave tunnel resampling can consume those Bezier handles. This does not complete Stage 5 or native acceptance: path save/reopen, point insertion/deletion/drag, smooth/corner editing, path-specific tunnel SDF replacement, full path-type construction lifecycles, compilation and runtime QA remain outstanding. Follow docs/PATH_SYSTEM_AND_EXPORT.md and D-033. Keep Windows build/Actions deferred until the owner-approved native implementation stage is complete.
