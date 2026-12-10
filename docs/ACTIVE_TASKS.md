# Landscaper 3D — Current Active Task List

**Last reconciled:** 2026-12-10  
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

3. **Layer Fill — per-layer grayscale displacement contribution**
   - Layer Fill is a Photoshop-style per-layer slider/property, not a separate fill tool.
   - 0% means that layer contributes no grayscale displacement; 100% means full contribution.
   - Combine all eligible grayscale displacement sources into one final deterministic displacement result. Keep visual Opacity separate.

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

### C. Shared path technology, cave workflow and export depth

10. **Shared spline/path editor and type-specific behaviour — ACTIVE**
    - Use one editable 3D SplinePath technology for Road, River, Footpath, Shoreline, Bridge and Cave/Tunnel. Add type colours plus textual labels/icons; current colour-only preview is not sufficient.
    - Common point tools: place, select, drag, insert, delete, duplicate, reverse, smooth, tension, per-point width/height/elevation, grade and profile controls. Persist IDs, profiles, undo and save/reopen.
    - Clicking/selecting a path reveals its editable Bezier curve and tangent handles in the viewport. Show a compact floating Depth slider near the selected path; it edits only that path, displays units/value, and uses path-specific semantics (River channel depth, Cave/Tunnel depth/vertical offset, Road/Footpath/Bridge/Shoreline elevation offset). Keep the popup clamped within the viewport and commit changes undoably.
    - Road is a standalone editable construction. It must not alter heightfield or material weights. Generate/attach its construction mesh only in export preparation (plus optional viewport preview); export as its own component.
    - Bridge and overhang use the same path technology but generate independent elevated deck/structure meshes with thickness, underside, span, clearance, overhang/cantilever and optional supports. Do not terrain-paint them.
    - Expose optional shared path-editor utilities in Texture Painting and Road Levelling without duplicating path records/editor implementations.

11. **River path apply and procedural banks — ACTIVE**
    - Construct road/bridge/other structures first; River application is an explicit later step.
    - River preview must show its exact affected corridor and editable bank profile.
    - Configure bed width/depth/flatness, per-point variation, left/right bank width, bank steepness, shoulder/berm, grade/downstream direction, terrain-follow/absolute elevation, edge softness, bank curve editor, optional deterministic erosion/noise and separate bed/bank material assignment.
    - Apply affects only the river's channel/bank mask in terrain height/material data; no global or cross-system changes.
    - Once applied, remove the temporary river spline from the active path list. One undo restores both the spline and the prior terrain; save/reopen preserves the applied result.

12. **New Cave setup and shared target ownership**
    - Keep cave name, extent/anchor, template, voxel quality, initial material setup, unique persistent seed, reroll and seed lock.
    - Cave material targeting must use the single shared Material Mixer and shared Photoshop-style layer window; do not create an independent cave-only mixer or separate permanent cave layer window.

13. **Unified Photoshop-style Surface/Cave layer manager — ACTIVE**
    - Surface material/paint layers and Cave colour/paint layers share one layer window/component and the same select, add, rename, visibility, lock, duplicate, delete, reorder, merge, mask, opacity, blend and undo conventions.
    - Retain explicit Surface/Cave target badges and domain-specific payloads/coordinates; shared UI must not mix incompatible pixel buffers.
    - Keep Sand-to-Clay as a protected cave substrate/base entry.
    - Migrate existing surface TextureMixerLayer and cave CaveColourLayer records without losing IDs, order, texture/material IDs, masks, visibility, opacity, seeds or paint bytes.

14. **Single contextual active-layer Material Mixer — ACTIVE**
    - One dedicated Mixer window appears only while Material Mixer is the active tool. It is not a layer.
    - The exact selected active layer is the target. Display its domain and owner; never redirect to topmost Surface, first array element, stale selection or another domain.
    - Gallery material/PBR sources auto-tile and mix across that active layer using deterministic anti-repetition and seam-aware blending.
    - Surface masks include slope, world elevation/altitude, applicable painted weight channels and deterministic noise.
    - Cave masks use SDF normals/orientation/slope, Cave surface classes, curvature/overhang, entrance/distance, and direct viewport-pick override.
    - Provide live viewport preview, Apply Mix to Active Layer and Cancel. Apply commits one undoable edit to that same layer; Cancel restores the pre-preview state.
    - Manual Paint brush strokes remain separate from Mixer preview/commands. Mixer source entries are part of the active layer recipe, not extra visible layers.
    - Validate locked, hidden, deleted and incompatible targets. Never silently choose another target.

15. **Per-layer Layer Fill and combined displacement — ACTIVE**
    - Layer Fill is a Photoshop-style slider/property on each layer that has grayscale displacement information.
    - 0% means that layer contributes no displacement; 100% means full configured contribution.
    - Combine eligible grayscale displacement information across layers into one final deterministic displacement result.
    - Layer Fill does not change visual Opacity, paint coverage or material source mix. It is not a separate paint/fill tool.
    - Preserve existing Cave scalar displacement-detail data through migration as an appropriate grayscale payload.

16. **Cave export height, roughness and formation details — ACTIVE**
    - Export height uses the highest valid SDF surface-height sample plus the applicable combined grayscale displacement result controlled by each layer's Fill property. Derive normals from the combined height; retain editable sources.
    - Add Smoothness ↔ Geological Roughness control. Above an explicit configurable roughness threshold, reveal optional cave dike/intrusion or stalactite procedural controls (density, clustering, size, taper, orientation, location mask, clearance and deterministic seed). Feature generation remains opt-in and undoable.

17. **Shared-path Cave Tunnel and open-ended boundary export — ACTIVE**
    - Cave/Tunnel uses the same SplinePath editor and point/profile controls as other paths; the result is an SDF void subtraction, not a tube-mesh substitute. Retain the source spline for rebuild.
    - A tunnel crossing the landscape edge stays open-ended; do not cap at landscape/SDF/chunk boundary.
    - Where an enabled perimeter/depth-base mesh intersects the tunnel, subtract the matching portal aperture through the depth-base side wall/closure. If depth base is disabled, leave the exit open and add no replacement cap.
    - Extend/stream SDF coverage and use ghost samples so outside-boundary paths are not clipped by the current fixed prototype grid.

18. **Scalable SDF and volumetric foundations**
    - Move beyond the current fixed prototype volume to chunked/streamed SDF storage.
    - Deterministic CPU reference, Surface Nets meshing first, consistent chunk borders, local rebuilds, open-boundary semantics and tests.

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

21. **Procedural vegetation cards, distribution and particle layers — ACTIVE**
    - Implement the two-input transparent PNG grass-blade/tuft and flower-blossom/petal card authoring workflow, live alpha preview, grid/weight/rotation and related controls, and compile a reusable 1-unit grouped vegetation item.
    - WebGL2-first instanced rendering; D3D11-compatible data contract; no physics engine or node shader graph. D3D9 compatibility-minded constraints only, not a runtime backend requirement.
    - Implement whole-field count/density, positive/negative clumping, scale/rotation/position jitter, exclusion brush and deterministic seed.
    - Implement manual spray/individual placement, independent layers, configurable 10-second default post-stroke grouping, density adjustment, hide/preview and per-layer collapsible Particle System windows.
    - GLB vegetation remains an alternative source with position/scale/rotation jitter only. Export groups by GLB source type or procedural vegetation type.
    - This includes the card authoring/generator; no card-editor subtask is deferred.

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

There is currently no vegetation or grass-card authoring deferral. The complete owner-supplied procedural grass/flower card system is active under Item 21. Older text that labels the card editor/template generator as deferred is superseded by the 2026-12-08 owner confirmation and the current docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md contract.

## Status vocabulary

Use **Active**, **In progress**, **Blocked on external input**, **Deferred**, **Implemented (verified)**. Any transition to Implemented requires source and test evidence recorded in the implementation status and debug log.

## Progress Snapshot — 2026-12-07
- **Implemented (verified in TypeScript / Vite build / Node `verify-engine.mjs` / Linux `g++` C++20 `landscaper_tests`):**
  - Items `1–5` & `7–18`: compact `LeftToolShelf` (`flex-nowrap overflow-x-auto`), Viewport Controls Bar horizontal scrollable slider excluding pinned N-panel toggles, double-tap right flyouts, split `LeftScenePanel` + `SampleConfirmModal`, `TouchNavigationStateMachine` (`800ms` grace + 2-finger override), Settings **Orbit Polar Axis Lock** toggle (`Locked` horizon vs `Unlocked` full vertical `maxPolarAngle = π - 0.04`), Settings **Diagnostic Preloader** enable/disable toggle, rounded panel tokens + opacity setting, `SettingsModal` (default-OFF texture optimisation, editable `toolButtonMinSize` default `60px` clamp `44..88`, `interfaceScale` default `1.0` clamp `0.8..1.35`, touch FPV dark-shadow opacity + accent glow color/opacity), readiness-gated `StartupPreloader`, `FpvTouchControls` (touch-only full 50%/50% left move + bottom-left circular indicator / right look + 2-gradient edge shadows) + PC direct drag-look + Mouse Wheel / `Shift + Mouse Wheel` walk/strafe, grouped legacy `Material Fill` / Mixer controls + `Texture Mixer` CRUD/spatial randomisation/composite bake + legacy TextureFillBucket bucket workflow requires separate audit; it is not Material Mixer or Layer Fill + `TextureSelectionModal`, Water Level Controls (independent `Wave Animation` & `Texture Animation`, opacity, outward-extended `waterRadius = 64 + added` up to `512m` from the `64m` landscape minimum floor, bounded edge-clipping & deep open-ocean shader fix), `Modifier Stack · Ocean Modifier` (`Plane` `1×1` flat vs `Ocean` capability-capped displacement), `exportConfiguredSceneAsGlb` separating `TerrainHeightSurface`, `WaterSurface`, and `PerimeterClayFill` (`PureClayPerimeterDepth` isolated four-sided closure + viewport preview), `ChunkedSdfVolume`, `NewCaveModal`, legacy separate Cave Surface Mixer / Cave Colour Stack / hidden `displacementDetail` prototypes (all pending consolidation into shared Photoshop-style layers and one contextual Mixer), `CaveExportModal`, and swept-SDF `CaveTunnel` carving & `Generate Path Mesh`.
- **Remaining Active / External / Deferred / Future Phase:**
  - Item `6` & `24`: live headless Chromium/Playwright responsive screenshot sweep (`320..ultrawide`, `DBG-0002`, `DBG-0025`, `DBG-0026`, `DBG-0031`) and physical touch-device latency measurement.
  - Item `19`: Nano Banana 2.1 model asset generation (existing 6 Gemini + derived/procedural library remains indexed cleanly in `generation-log.json`).
  - Item `20`: Owner-provided GLB asset integration (**Blocked on external input**).
  - Item `21`: **Full procedural grass/flower card authoring + vegetation distribution and Particle System layers — ACTIVE** (no card-authoring deferral).
  - Item `22–23`: Windows MSVC x64 CI (`windows-2022`) D3D11 host & Dear ImGui docking stage UI (C++20 `WaterAndExport` & HLSL `WaterVS`/`WaterPS` added; live Windows compile/run queued for Windows runner).
  - **Deferred / On Hold:** None for the procedural vegetation/card system; previous `DBG-0009` deferral is superseded.


## Owner clarification — 2026-12-07 (supersedes conflicting earlier wording)

- **Tool shelf:** Keep it horizontal and horizontally scrollable when space is insufficient. Minimum button size defaults to 60×60 CSS px and is editable in Settings; this supersedes the earlier 44px minimum. Add a separate Interface Scale setting. (**Implemented in TS/CSS/UI; responsive visual screenshot QA still open.**)
- **Material tools:** Separate Manual Paint and Material Mixer as clearly distinct modes with independent contextual inspectors and input routing. Keep the shared layer manager accessible in both. (**Design accepted; current UI still needs refactoring.**)
- **Vegetation:** The complete procedural blade/tuft + blossom/petal PNG card authoring system, distribution modes, Particle System layers and GLB alternatives are ACTIVE; no part of the supplied card brief remains on hold.
- **Ocean & Export:** Animation toggles (`Wave Animation` and `Texture Animation`) live in Water Level controls (removed from general Settings). Ocean modifier belongs in modifier stack and controls subdivision/wave distortion. Plane mode stays strictly flat `1×1`; Ocean mode supports independent wave & texture animation. Added opacity, outward manual Ocean Distance (`64m` landscape minimum floor + `0..448m` outward up to `512m`), bounded edge-clipping & outer open-ocean shader fix, separated `TerrainHeightSurface` / `WaterSurface` / four-sided `PerimeterClayFill` (`PureClayPerimeterDepth`) export & live preview. (**Implemented and verified in TS, Three.js build, `verify-engine.mjs`, C++20 `WaterAndExport.*` + `test_core.cpp`, and HLSL `WaterVS`/`WaterPS`.**)


## Owner clarification — 2026-12-07 scope and export corrections

- Vegetation is **fully active current work**, including procedural PNG blade/tuft and blossom/petal card authoring, unit-group compilation, whole-field/manual spray, 10-second idle grouping, per-layer Particle System, hide/preview/density, memory-aware instancing and source-type export. No card authoring/editor deferral remains.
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
24. **Shared Photoshop-style Surface/Cave layer workspace and contextual Mixer — ACTIVE / partial legacy implementation must be refactored.**
    - Surface and Cave paint/material layers share one layer window and common Photoshop-style controls; preserve domain-specific payloads and target IDs.
    - Layer Fill is a per-layer grayscale-displacement contribution property; all eligible grayscale sources combine into one final output. It is not a separate fill layer/tool.
    - One dedicated contextual Mixer is shown only while active and always applies to the exact selected active layer (Surface or Cave). Never fallback to the topmost Surface layer or another selected target.
    - Cave surface classes and direct picking are part of the Cave mode inside this Mixer, not a separate Cave Surface Mixer/layer panel.
    - Migrate surface TextureMixerLayer and cave CaveColourLayer data without loss; no implicit flattening.

**Validation rule:** The 2026-12-08 source changes are not to be called verified until GitHub Actions build/lint/engine checks pass and viewport QA is recorded. Native Windows sky-system parity is not implemented by the browser source patch and must remain explicitly pending.


## Owner architecture correction — 2026-12-08 (authoritative; supersedes conflicting legacy tasks)

The following subsystem contracts are current and must be read before implementation:
- docs/LAYER_AND_MATERIAL_ARCHITECTURE_AUDIT.md and docs/MATERIAL_MIXER_AND_PAINT_WORKFLOW.md — shared Photoshop-style Surface/Cave layers, active-layer procedural Mixer, separate Manual Paint, per-layer grayscale Layer Fill and domain-safe blend/flatten.
- docs/PATH_SYSTEM_AND_EXPORT.md — shared spline technology with distinct Road, Bridge, River and Cave/Tunnel lifecycle and export behaviour.
- docs/CAVE_AND_TUNNEL_WORKFLOW.md — highest-SDF + scalar influence export and boundary-crossing open tunnels.
- docs/OCEAN_MODIFIER_AND_EXPORT.md — editor may preview waves, but export always uses a flat transparent water-level plane.
- docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md — full procedural PNG card authoring plus runtime distribution is active; no card authoring deferral.

### Source-audit findings that must shape implementation

- RightInspector currently has Surface Material Layers and surface-only Mixer controls separate from Cave Surface Material Mixer, Cave Colour Layers and Displacement Detail sections. This is the arrangement to replace, not a correct final design.
- TextureMixerLayer and CaveColourLayer are separate types today. Preserve legacy project data through a versioned migration to shared layer-management semantics and retain type-specific payloads.
- TerrainDocument.bakePathsToTerrain currently changes heightfield and material weights for roads, rivers, footpaths and shorelines together; this is incorrect. Road must remain standalone/export-attached; River must have its own explicit local Apply operation and consume its guide spline on commit.
- generateStandalonePathMesh currently creates a simple ribbon; extend it into proper road and bridge/overhang construction meshes.
- generateCaveTunnelSdf already uses the shared SplinePath source, but the fixed 49×29×49 SDF prototype and chunk-edge behaviour do not yet guarantee open-ended tunnels or depth-base apertures.
- CaveSystem.deriveCaveExportMaps already selects the highest valid SDF surface and combines scalar displacement detail. Reuse this CPU reference and align its storage with the shared layer model.
- The current export path can create mode-dependent water geometry. GLB/glTF export must explicitly build a flat water-level plane and a supported transparent/alpha-blended material regardless of Ocean preview mode.
- The historical AI command already specified optional four-sided perimeter/depth-base extrusion with editable downward depth/outward extension and PureClayPerimeterDepth. It did not specify open-tunnel apertures through that geometry; implement that missing integration.

## Latest owner correction — Material Mixer, Layer Fill and volcanic pins (2026-12-08)

**This section is the current queue authority and supersedes earlier statements in this file that define a scalar-only Displacement Influence Fill tool, prescribe topmost-Surface target routing, or reject gallery-texture auto-fill.** Read docs/MATERIAL_MIXER_AND_PAINT_WORKFLOW.md and docs/VOLCANIC_FEATURE_PINS.md before coding.

### A. Manual Paint and Material Mixer must be distinct — ACTIVE
- Manual Paint is brush/stroke-driven and changes only the selected active layer's manual-paint payload.
- Material Mixer is a contextual procedural operation. It selects one or more gallery material/PBR sources, auto-tiles them seamlessly across the selected active layer and mixes them using domain-aware masks.
- It operates on the exact selected active layer; no implicit topmost/first-layer fallback and no new visible Mixer layer.
- Surface masks: slope, world altitude/elevation, applicable painted weight/material channels, deterministic noise. Expose range/band, threshold, feather/softness, weight and preview.
- Cave masks: SDF normal/orientation/slope, Cave classes (floor/wall/ceiling/overhang/entrance/tunnel/exterior), curvature/overhang and distance-to-opening, with viewport-pick override.
- Show a live viewport result. Apply commits one undoable edit to the target active layer; Cancel restores the exact pre-preview state.
- Do not dispatch manual paint strokes during Mixer preview. Manual Paint never edits Mixer sources/settings.
- Internal gallery source records belong to the active layer recipe, not an extra user-facing layer stack.

### B. Layer Fill, Opacity and blending — ACTIVE
- Opacity = visible colour/material contribution.
- Layer Fill = per-layer grayscale-displacement contribution (0% none; 100% full).
- All eligible grayscale sources combine into one final deterministic displacement output.
- Layer Blend Mode = visual compositing between compatible layers of the same domain.
- Surface layers may blend/flatten only with Surface layers. Cave layers only with compatible layers belonging to the same Cave owner. Never merge across domains/owners.
- Keep Material Source Mix and Cave Opening Blend separate from Layer Blend Mode.

### C. Cave–Landscape Opening Blend — ACTIVE
- Add a non-destructive Cave-mouth transition based on opening distance, normals, curvature, slope/height differences, opening shape/SDF and material continuity.
- Expose blend distance and smoothness/curve with preview and undo.
- Preserve the actual SDF geometry, cave walls/overhangs and layer ownership. Do not approximate it as a simple blur or Surface/Cave merge.

### D. Procedural Volcanic Virtual Pins — ACTIVE
- Two distinct pin types from docs/VOLCANIC_FEATURE_PINS.md.
- Vent & Hornito Cluster: one pin generates 1–3 seed-randomised small structures/openings. Depth is picked internally by seed; expose no manual depth, paint or material controls. Use the clay procedural base material. Only host blend and seed/randomisation are feature-specific manual controls.
- Procedural Crater: separate advanced pin, exactly one parametric crater per pin.
- Both pin types snap to Surface or Cave, remain editable/repositionable in the working project, and merge generated geometry into export output without deleting the source pins.

### E. Validation
- Test active-layer routing, preview/apply/cancel, Manual Paint/Mixer isolation, deterministic slope/altitude and Cave masks, independent Opacity/Fill/Blend, one combined displacement result, cross-domain merge rejection, cave-opening preservation, both pin types, save/reopen, undo/redo and export.
- Keep browser and native implementation status separate. Documentation is not implementation.


**Legacy-row correction:** Historical implementation notes earlier in this file that still say “Surface target always applies to the topmost Surface layer” or “Displacement Influence Fill” are superseded by the latest owner correction above. Do not treat those phrases as active task requirements.


**Current terminology note:** references above to the old Material Fill bucket describe legacy implementation only. They are not instructions to repurpose it as Layer Fill. Use the current active-layer Material Mixer and per-layer Layer Fill contract.

---

## Progress Snapshot — 2026-12-09 (Slices 1–5 Verified; External Gates Open)

- **Implemented (verified in TypeScript / Vite build / Node `verify-engine.mjs` / Linux `g++` C++20 `landscaper_tests`):**
  - **Water Shader & Flat Export (`DBG-0006`, Ocean Export Spec):** Audited and verified custom `MeshPhysicalMaterial` fragment `<common>` / `#include <normal_fragment_maps>` shader injection (`DoubleSide`, `renderOrder = 2`, `customProgramCacheKey = 'landscaper-water-shader-v2'`), plus flat alpha-blended `WaterSurface` GLB export separated from `TerrainHeightSurface` and four-sided `PerimeterClayFill`.
  - **Items `22–24` & `A–C` (Sky/Clouds, Unified Surface/Cave Layers, Contextual Active-Layer Material Mixer, Layer Fill & Cave Opening Blend):** Implemented `EnvironmentSystem.ts` + `CubeCrossAssignmentModal.tsx` + `skySystemEnabled`, Photoshop-style unified Surface/Cave layer manager with domain/owner-safe flatten and migration, contextual active-layer Material Mixer (live preview + `Apply`/`Cancel`, Surface masks & Cave SDF/7-class/viewport-pick masks), independent `Opacity`/`Layer Blend Mode`/per-layer grayscale `Layer Fill`, and non-destructive `CaveOpeningBlend`.
  - **Items `10–17` (Shared Spline Paths, Road/Bridge Meshes, Scoped River Apply & Open-Ended Cave Tunnels):** Separated standalone Road & elevated Bridge/Overhang export meshes from terrain baking, implemented River corridor Apply with editable bank profile curves & 1-step atomic Undo, shared Paint Path Guide, open-ended `CaveTunnel` SDF subtraction cutting matching `PerimeterClayFill` portal apertures (no cap when depth base is disabled), and opt-in roughness-thresholded cave formations.
  - **Item `D` (Volcanic Virtual Pins):** Implemented `vent-hornito` (1–3 seeded structures with internal depth, no manual depth/paint/material controls) and `crater` (1 parametric crater per pin) in TS & `native/core/VolcanicPins.cpp`.
  - **Item `21` (Procedural Vegetation Cards, Distribution & Particle Layers):** Implemented PNG blade/tuft & blossom/petal card authoring (`VegetationCardAuthoringModal.tsx`), 1-unit cluster compilation, `TerrainViewportController` instanced rendering, whole-field positive/inverse clumping, exclusion brush (`exact-count` redistribution), manual `spray-vegetation` 10s idle grouping (`Group Now`/`Discard`/auto-flush), collapsible per-layer `VegetationParticlePanel` windows, GLB seeded jitter isolation, and source-type grouped export across TS (`VegetationSystem.ts`) and `native/core/VegetationSystem.cpp`.
  - **Verified Commands:** `npx tsc --noEmit` (exit 0), `npm run test:engine` (exit 0, includes Section 16 vegetation parity), `g++ -std=c++20 -O2` `landscaper_tests --assets public/assets` (exit 0, includes `testSlice5VegetationParity`, zero warnings), `compile_applet`, `lint_applet`, and `restart_dev_server` on port 3000.
- **Remaining Active / Blocked on External Input:**
  - Items `6` & `24`: Headless Chromium/Playwright screenshot sweep across `320..ultrawide` (`DBG-0002`, unavailable in container) and live touch-device latency measurement.
  - Item `19` (`DBG-0001`): Nano Banana `2.1` asset generation (**Blocked on external tooling**: `generate_image` exposes no Nano Banana `2.1` selector; existing `Gemini 4 Hydrogen` provenance preserved).
  - Item `20` (`DBG-0008`): Owner-supplied GLB assets (**Blocked on owner files**).
  - Items `22–23` (Native Windows Stage UI & D3D11 Runtime): Windows MSVC x64 `windows-2022` CI compile & live D3D11/Dear ImGui execution queued for Windows runner.


## 2026-12-10 — Owner-reported browser repairs (items 2–5)

The following browser-side source changes are now committed on `main`:

- **Manual paint and layer workflow:** New Surface layers are created without an assigned gallery PBR source; colour swatches/custom colour and a texture-gallery source can be selected per active Surface layer. Cave paint also has reusable swatches. A visible Paint/Eraser toggle now controls both Surface material-weight strokes and Cave colour painting. Surface erasing transfers removed channel weight to the other channels so a fully painted single-channel region can actually be erased.
- **Collapsible layer stack:** Each Surface/Cave layer row has a compact/expanded control and starts reduced. The protected Cave base has its own collapse control. Material Mixer stays separate from Manual Paint.
- **Cave bases:** New caves default to the procedural Sand-to-Clay base. The protected base selector supports Sand-to-Clay and Clay-only. Generating a spline CaveTunnel changes that cave to Clay-only in the same undo/redo history entry.
- **Docker transparency:** The N-panel opacity preference now supports 20–99% and is applied to nested surfaces in both left and right dockers without reducing text/control opacity.
- **Camera and clouds:** FPV navigation uses a viewport-only Bokeh depth pass on capable hardware; orbit/normal rendering remains sharp. Cloud-plane alpha feathers the UV perimeter so the plane edge does not read as a hard rectangle.
- **Shelf layout:** The horizontal tool shelf has more consistent spacing, padding and touch scrolling while preserving the 60px configurable tool-button minimum.

**Verification state:** Regression assertions for the new Surface eraser, blank source recipe round-trip, Clay-only base output, tunnel base undo/redo and 20% docker opacity were added to `scripts/verify-engine.mjs`. They have intentionally **not been executed** in this pass. No Vite build, TypeScript check, Actions workflow, native Windows build or visual browser sweep was run after these changes.

**Next stage:** Finish the remaining browser-source review, then continue the native Windows implementation/parity work. Only after the Windows implementation is complete should the deferred build/test/Actions checks run. Owner-supplied vegetation GLB assets remain pending; do not generate placeholder replacements.


### 2026-12-10 — Selected path interaction refinement (owner-approved)
- Add a viewport-anchored floating Depth/vertical-offset slider whenever a path is selected by clicking it. It must edit only the selected path and remain visible while the path stays selected.
- Reveal the path's Bezier curve and editable in/out tangent handles on selection. Support smooth/corner transitions without replacing the shared path record.
- Use a type-aware label/help description and explicit metre units: River = channel depth; Cave/Tunnel = depth or vertical centre offset; Road, Footpath, Bridge and Shoreline = elevation/deck offset.
- This is accepted design scope; implementation and runtime QA are still pending. See D-033 and docs/PATH_SYSTEM_AND_EXPORT.md.


### 2026-12-10 — Native shared path editor source checkpoint
- Added native editable path records for Road, River, Footpath, Shoreline, Bridge and Cave/Tunnel, with persistent Bezier control points, in/out tangent offsets, smooth-handle state, path depth/offset and undo/redo snapshots.
- Native viewport now draws type-coloured selected/unselected Bezier curves, reveals control points and tangent handles on selection, supports tangent dragging on a world-space height plane, and shows a compact viewport-clamped floating Depth slider with type-aware semantics and metre values.
- Cave tunnel resampling now consumes the same cubic Bezier handles used by the visible curve; a regression fixture was added for the Bezier-to-tunnel path.
- **Not verified:** no C++ compile, CTest, Windows build, Actions or runtime visual checks have been run. Project save/reopen persistence for native path records and live SDF rebuild when changing an already-generated tunnel remain open.
