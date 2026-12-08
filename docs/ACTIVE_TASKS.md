# Landscaper 3D — Current Active Task List

**Last reconciled:** 2026-12-08  
**Authority:** This file is the consolidated active queue for AI Studio and other implementation agents. Read it with `AGENTS.md`, `docs/AI_STUDIO_EXECUTION_COMMAND.md`, the relevant subsystem specification and `docs/FEATURE_ROADMAP.md`.

## Queue rules

- All tasks below are active and pending unless a task is explicitly marked **Implemented** with source and test evidence.
- Work in the existing repository and keep the browser prototype as the current behaviour/reference client. Preserve the staged native Windows plan and browser/native parity.
- Do not let a deferred task block the active queue.
- Do not mark documentation-only work as implementation.
- Keep the single debug log, implementation status, parity matrix and handover current.
- Texture optimisation is an explicit user setting: when off, preserve original runtime texture size; when on, use the selected predefined runtime maximum width. Never resize source assets, paint-layer dimensions, UVs or default export dimensions.
- Performance work must improve perceived responsiveness. Diagnostics support that goal; they are not the deliverable.
- Existing photorealistic colour appearance must not become dependent on mandatory imported secondary PBR maps.

## Active work queue

### A. Workspace, interaction and usability

1. **Tool shelf scale and touch targets**
   - Reduce visual button, icon and font scale to 65% of the current design.
   - Preserve minimum 44 × 44 CSS px interactive hit areas.

2. **Contextual tool panels and left N-panel**
   - Single tap selects a tool.
   - Double tap/click opens that tool's contextual right N-panel flyout.
   - Preserve 500–650 ms long-press help without activating the tool.
   - Split the left N-panel into upper 3D asset/brush preset selection and lower sample/example project presets.
   - Prevent floating controls, flyouts and panels from overlapping; support responsive layouts and independent scrolling.

3. **Texture Fill Bucket**
   - Dedicated texture-aware fill, not merely existing material-channel fill.
   - Contiguous/global modes, tolerance, opacity, selection/alpha/mask/UV-boundary awareness, replace/merge and undo.

4. **Texture export selection**
   - Non-destructive rectangle and lasso selection, add/subtract/intersect, invert/clear/select all and optional tolerance.
   - Export selected pixels with correct UV placement and alpha; preserve canvas dimensions unless explicit crop is selected and recorded.

5. **Touch camera override and orbit**
   - 800 ms touch-only brush-start grace window.
   - If a second finger arrives during the grace period, cancel pending paint and temporarily switch to Hand navigation for two-finger pan/pinch.
   - Restore the prior tool only after every finger is released; handle pointer cancellation and never resume painting mid-gesture.
   - Mouse remains immediate. Remove forced polar/vertical axis lock while preventing unstable camera inversion.

6. **Responsiveness-first performance**
   - Improve brush latency, sculpt/paint frame pacing, orbit/pan/pinch, texture preview, asset loading and panel response.
   - Profile before changing quality; retain source and paint-layer dimensions.
   - Add measurable interaction acceptance tests and low-spec-device evidence.

7. **Global workspace styling**
   - Rounded borders/radii for all buttons, tool buttons and N-panels using shared design tokens.
   - Settings control for subtle N-panel background opacity only; preserve readable foreground, focus and hit areas.

### B. Settings and application startup

8. **Settings window**
   - Texture Optimisation checkbox, off by default.
   - When enabled, predefined maximum runtime texture widths: 2048, 1024, 512 or 256 px.
   - Create cached runtime derivatives only; never mutate source assets, layer dimensions, UVs, project data or default exports.
   - Animated Ocean toggle.
   - N-panel background-opacity control.
   - Persist per-device preferences and test restart/cache invalidation.

9. **Readiness-gated animated preloader**
   - Initialise renderer/device capabilities, preferences, manifest, essential assets, project/recovery state and essential shaders before showing the main workspace.
   - Stream optional thumbnails later.
   - Show truthful phases and recoverable error/fallback states; respect reduced motion and low-power devices.

### C. Terrain paths and volumetric cave authoring

10. **Existing path editor improvements**
    - Editable path points/handles, insertion/deletion/reordering, smoothing/tension and useful per-point controls.
    - Expand path types and cross-sections as specified.
    - Separate Bake to Terrain from Generate Path Mesh; do not mislabel heightfield baking as mesh generation.
    - Preserve editable spline sources and undoability.

11. **New Cave setup**
    - New Cave dialog decides initial template, extent, voxel quality and material choices.
    - Cave-owned Material Mixer active by default.
    - Every cave gets a unique persistent seed and repeatable but distinct initial material distribution; geometry is not randomly changed by the material seed.

12. **Cave Surface Material Mixer**
    - Separate from colour Texturing Layers.
    - Target floor, side walls, ceiling, overhang underside, entrance/rim, tunnel interior and exterior.
    - Automatic normal/curvature/entrance classification plus direct viewport surface picking.
    - Cave-owned material assignments and deterministic randomisation.

13. **Cave colour Texturing Layers and Sand-to-Clay base**
    - Colour paint stack supports visibility, opacity, reorder, merge and delete with undo.
    - Fully transparent paint reveals Sand-to-Clay, not checkerboard.
    - Procedural cloud/noise mix has exact endpoints: 0 = pure sand; 1 = pure clay.
    - Simple randomisation and persistent seed; base included in merged colour export.

14. **Procedural displacement-detail influence layer**
    - Separate scalar influence layer directly beneath the colour stack.
    - Hidden by default with its own eye toggle.
    - Painting increments or reduces influence; independent undo and visibility.
    - Do not merge it into ordinary colour-layer operations.

15. **Cave export influence and map derivation**
    - Live viewport preview of strongest valid SDF height influence and displacement-detail influence.
    - Contribution slider(s) and influence visualisation before bake.
    - Bake normal from combined height.
    - Export RGB/albedo from merged colour layers over Sand-to-Clay.
    - Derive roughness, specular and metallic outputs from merged colour × painted influence with deterministic remapping.
    - Preserve editable source data and label generated maps as derivatives, not mandatory source maps.

16. **Cave Tunnel path type**
    - Editable 3D spline centreline, variable circular/elliptical/arched cross-section, chambers and entrance profile.
    - Live ghost tunnel envelope and terrain-intersection preview.
    - Generate a swept SDF void by subtracting it from solid volume.
    - Retain editable spline source; support branches, chunk streaming and ghost-voxel seam tests.
    - Keep Generate SDF Tunnel distinct from Bake to Terrain and Generate Path Mesh.

17. **Scalable SDF and volumetric foundations**
    - Move beyond the current fixed prototype volume to chunked/streamed SDF storage.
    - Deterministic CPU reference, Surface Nets first, consistent chunk borders, local rebuilds and tests.

### D. Environment, assets and materials

18. **Animated Ocean**
    - Settings toggle, stable random seed and continuous animation.
    - Preferred implementation keeps the plane flat and animates the existing water material/texture while preserving its current visual design.
    - Optional richer motion is capability-gated and decorative only; no terrain, cave, collision or landscape-document interaction.
    - Static appearance remains when disabled.

19. **Shared asset library and generated material assets**
    - Keep `public/assets/` authoritative for browser and native packaging.
    - Maintain manifest, previews, stable IDs and provenance.
    - Verify Nano Banana 2.1 generation using exact model identity; do not relabel existing Gemini-generated files.
    - Validate texture dimensions, maps, seams, bit depth, alignment and provenance before replacing placeholders.

20. **Owner-provided 3D asset integration**
    - Remain blocked only on receipt of the actual owner GLB/model files.
    - Do not invent replacements. When supplied, catalogue, preview, integrate into scatter/manual placement and package for native.

21. **Vegetation distribution and layers — ACTIVE**
    - IMPLEMENT in the active queue: procedural grass/flower cards, GLB alternatives (position/scale/rotation jitter only), whole-field and manual spray modes, configurable 10-second default post-stroke idle grouping, per-layer Particle System controls, visibility/density/preview and export grouping by source type.
    - Only the separate grass-card template-authoring/editor technology remains ON HOLD pending owner input.

### E. Native Windows and release-quality parity

22. **Native Windows staged implementation**
    - Follow `docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md` in order.
    - Keep C++20/CMake/MSVC/Win32/D3D11 architecture and core/backend separation.
    - Do not claim native implementation exists until source and builds verify it.

23. **Browser/native parity**
    - Shared project semantics, controls, defaults, seeds, undo/redo and asset IDs.
    - Shared deterministic fixtures for SDF, cave tunnel generation, material mixing and export maps.
    - Verify save/reopen, error recovery, export integrity and device capability fallbacks.

24. **Continuous verification and handover**
    - Run current browser and native CI/build/tests for the actual commit.
    - Test narrow, medium and wide layouts, touch and mouse, low-spec settings and relevant GPU fallbacks.
    - Update implementation status, debug log, parity matrix and handover with evidence.
    - Never mark a task complete from documentation alone.

## Deferred / on hold — do not schedule

### Procedural grass-card main editor and templating technology

The historical request for procedural grass cards is confirmed, but the owner has identified missing information for the **main editor workflow** and the **card-templating technology**. The editor/generator is on hold until the owner provides those decisions.

- Do not implement or prototype the editor.
- Do not invent the template format, template authoring workflow, generation technology or editor UX.
- Earlier blade, atlas, palette, alpha and output notes are provisional discussion context only, not an accepted implementation contract.
- Vegetation runtime distribution is active under Item 21; only the separate procedural card-template editor remains on hold.

## Status vocabulary

Use **Active**, **In progress**, **Blocked on external input**, **Deferred**, **Implemented (verified)**. Any transition to Implemented requires source and test evidence recorded in the implementation status and debug log.

## Progress Snapshot — 2026-12-07
- **Implemented (verified in TypeScript / Vite build / Node `verify-engine.mjs` / Linux `g++` C++20 `landscaper_tests`):**
  - Items `1–5` & `7–18`: compact `LeftToolShelf` (`flex-nowrap overflow-x-auto`), Viewport Controls Bar horizontal scrollable slider excluding pinned N-panel toggles, double-tap right flyouts, split `LeftScenePanel` + `SampleConfirmModal`, `TouchNavigationStateMachine` (`800ms` grace + 2-finger override), Settings **Orbit Polar Axis Lock** toggle (`Locked` horizon vs `Unlocked` full vertical `maxPolarAngle = π - 0.04`), Settings **Diagnostic Preloader** enable/disable toggle, rounded panel tokens + opacity setting, `SettingsModal` (default-OFF texture optimisation, editable `toolButtonMinSize` default `60px` clamp `44..88`, `interfaceScale` default `1.0` clamp `0.8..1.35`, touch FPV dark-shadow opacity + accent glow color/opacity), readiness-gated `StartupPreloader`, `FpvTouchControls` (touch-only full 50%/50% left move + bottom-left circular indicator / right look + 2-gradient edge shadows) + PC direct drag-look + Mouse Wheel / `Shift + Mouse Wheel` walk/strafe, grouped `Material Fill (Bucket)` & `Texture Mixer` CRUD/spatial randomisation/composite bake + `TextureFillBucket` + `TextureSelectionModal`, Water Level Controls (independent `Wave Animation` & `Texture Animation`, opacity, outward-extended `waterRadius = 64 + added` up to `512m` from the `64m` landscape minimum floor, bounded edge-clipping & deep open-ocean shader fix), `Modifier Stack · Ocean Modifier` (`Plane` `1×1` flat vs `Ocean` capability-capped displacement), `exportConfiguredSceneAsGlb` separating `TerrainHeightSurface`, `WaterSurface`, and `PerimeterClayFill` (`PureClayPerimeterDepth` isolated four-sided closure + viewport preview), `ChunkedSdfVolume`, `NewCaveModal`, 7-class Cave Surface Mixer + picking, separate Cave Colour Stack + `Sand-to-Clay` (`0..1`), hidden-by-default `displacementDetail`, `CaveExportModal`, and swept-SDF `CaveTunnel` carving & `Generate Path Mesh`.
- **Remaining Active / External / Deferred / Future Phase:**
  - Item `6` & `24`: live headless Chromium/Playwright responsive screenshot sweep (`320..ultrawide`, `DBG-0002`, `DBG-0025`, `DBG-0026`, `DBG-0031`) and physical touch-device latency measurement.
  - Item `19`: Nano Banana 2.1 model asset generation (existing 6 Gemini + derived/procedural library remains indexed cleanly in `generation-log.json`).
  - Item `20`: Owner-provided GLB asset integration (**Blocked on external input**).
  - Item `21`: **Vegetation distribution and layers (`DBG-0027`, `D-026`) — ACTIVE** (runtime distribution and particle layers; card-template editor remains ON HOLD).
  - Item `22–23`: Windows MSVC x64 CI (`windows-2022`) D3D11 host & Dear ImGui docking stage UI (C++20 `WaterAndExport` & HLSL `WaterVS`/`WaterPS` added; live Windows compile/run queued for Windows runner).
  - **Deferred / On Hold:** Procedural grass-card main editor & templating technology (`DBG-0009`).


## Owner clarification — 2026-12-07 (supersedes conflicting earlier wording)

- **Tool shelf:** Keep it horizontal and horizontally scrollable when space is insufficient. Minimum button size defaults to 60×60 CSS px and is editable in Settings; this supersedes the earlier 44px minimum. Add a separate Interface Scale setting. (**Implemented in TS/CSS/UI; responsive visual screenshot QA still open.**)
- **Material tools:** Place Material Mixer and Material Fill together visually while retaining separate operations. (**Implemented in `LeftToolShelf` & `RightInspector`.**)
- **Vegetation:** Active current scope (docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md). Procedural card distribution, flowering cards, alternative GLB vegetation, whole-field distribution and manual spray systems proceed; only separate template/editor authoring remains ON HOLD.
- **Ocean & Export:** Animation toggles (`Wave Animation` and `Texture Animation`) live in Water Level controls (removed from general Settings). Ocean modifier belongs in modifier stack and controls subdivision/wave distortion. Plane mode stays strictly flat `1×1`; Ocean mode supports independent wave & texture animation. Added opacity, outward manual Ocean Distance (`64m` landscape minimum floor + `0..448m` outward up to `512m`), bounded edge-clipping & outer open-ocean shader fix, separated `TerrainHeightSurface` / `WaterSurface` / four-sided `PerimeterClayFill` (`PureClayPerimeterDepth`) export & live preview. (**Implemented and verified in TS, Three.js build, `verify-engine.mjs`, C++20 `WaterAndExport.*` + `test_core.cpp`, and HLSL `WaterVS`/`WaterPS`.**)


## Owner clarification — 2026-12-07 scope and export corrections

- Vegetation distribution is **active current work**. Keep the procedural/GLB, whole-field/manual spray, 10-second configurable idle grouping, per-layer Particle System, hide/preview/density, memory-aware instancing and source-type export requirements in docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md. Do not defer the vegetation runtime pipeline; only the separate card-template authoring/editor technology remains ON HOLD.
- The ocean Water Level window has separate **Wave Animation** and **Texture Animation** toggles. Plane mode stays geometrically flat; only Texture Animation can run there. Ocean mode supports independently toggled wave and texture animation.
- Export perimeter closure is four-sided land-fill geometry with editable downward depth and outward extension, using the pure-clay base texture (`PureClayPerimeterDepth`) as a dedicated material for the extruded depth only, outside the landscape surface-material environment. Water plane, terrain height and clay perimeter fill remain separate export components.
- **Viewport Controls Bar, Touch/PC FPV, Settings Toggles & Outward Ocean Distance (`DBG-0031`):** Viewport toolbar buttons (`Tool/Orbit`, `Cam/FPV`, `Lit PBR/...`, `3D/Iso/Top/Front + Grid`) sit in a horizontal scrollable slider excluding pinned N-panel toggles; Touch-only FPV uses full left-half move (retaining bottom-left circular indicator knob) and full right-half look with dual-gradient configurable edge shadows/glow; PC FPV uses canvas mouse-drag look + Mouse Wheel (`Shift+Wheel` strafe); Settings adds touch shadow/glow opacity & color, Orbit Polar Axis Lock toggle, and Diagnostic Preloader toggle; Ocean Distance uses the `64m` landscape as inner minimum and extends outward up to `512m`.



## Owner task update — 2026-12-08 (current execution)

### Current implementation focus

22. **Sky & cloud environment system (non-volumetric) — ACTIVE / source implementation added; validation pending.**
    - Exclusive primary background modes: six-face cube skybox; Blender-style 4×3 left-cross cube map with face assignment modal; HDRI/equirectangular panorama; procedural atmospheric sky; custom gradient; space/starfield.
    - Flat procedural cloud layers only: no volumetric clouds. Layer controls include type, visibility, coverage, opacity, scale, softness, altitude, speed and wind direction.
    - Cloud motion and sun/day-night motion share the Environment Animation group.
    - Master skySystemEnabled switch in Settings disables the sky, skybox, clouds and environment sun light without disabling terrain/material rendering.
    - Build, viewport visual QA, save/reopen, device-performance and import orientation validation remain open.
23. **Water shader realism and texture-flow algorithm — ACTIVE / source changes added; validation pending.**
    - Preserve Plane/Ocean semantics and separate Wave Animation vs Texture Animation toggles. Plane remains flat and permits texture movement only.
    - Improve shader detail with layered directional ripples, micro-normal perturbation, Fresnel response, subtle crest foam and shallow-water fade toward the sand/base tint. Do not reintroduce a bright white shoreline.
    - Expose Texture Flow Speed and Texture Detail Scale while keeping Ocean wave speed and amplitude independent.
    - Validate GLSL compilation, edge transitions, alpha, reflections and performance; native HLSL parity remains a follow-up.
24. **Layer/material architecture clarification — ACTIVE / partial UI changes added; full audit and validation pending.**
    - Persistent TextureMixerLayer records are the real Surface Material Layers; rename the accordion accordingly and retain each layer's persistence, visibility, ordering, masks and texture data.
    - Material Mixer is a tool, not a layer. It appears only when the Mixer tool is active, targets the selected Surface Material Layer, and never creates a mixer layer or paints viewport weights.
    - Material Fill remains a separate gallery-texture bucket tool and its controls are visible only while Material Fill is selected.
    - Continue the full category audit: Terrain/Height data; Surface Material Layers; Cave Surface Assignments; Cave Colour Layers; Cave Displacement Detail; Scatter/Particle layers (including active vegetation); Paths/Road/River/Tunnel; Water/Ocean surface and modifier; export-only perimeter closure. Each category must have a clear accordion and correct ownership/persistence/undo/export semantics.
    - Confirm whether Mixer apply should stay as live per-layer blend parameters or become an explicit destructive bake-to-layer operation. Do not silently flatten or overwrite source layers.

**Validation rule:** The 2026-12-08 source changes are not to be called verified until GitHub Actions build/lint/engine checks pass and viewport QA is recorded. Native Windows sky-system parity is not implemented by the browser source patch and must remain explicitly pending.
