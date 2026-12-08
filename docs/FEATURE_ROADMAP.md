# Product roadmap and implementation sequence

**Status:** Proposed sequencing; update only after prototype evidence.

## Phase 0 — contracts and build scaffold

- [ ] Establish C++20/CMake native project structure.
- [ ] Establish coding standards, test runner, build presets, and Windows Actions.
- [ ] Define world coordinate system, units, tile coordinate mapping, and float policy.
- [ ] Define document manifest and versioning rules.
- [ ] Define deterministic edit-command API and CPU reference tests.
- [ ] Create a small heightfield fixture and an independent GLB validation fixture.
- [ ] Prototype D3D11 device creation and capability reporting.
- [x] Record current ownership boundary: browser prototype remains in `dvs-studio/earth`; future native Windows runtime is a distinct target (D-012).

**Exit gate:** native CI configures, builds, runs tests, and uploads a Windows package. No terrain renderer is required yet.

## Phase 1 — heightfield editing vertical slice

- [ ] Create a flat terrain document.
- [ ] Render a chunked terrain surface and navigate a 3D viewport.
- [ ] Implement raise, lower, flatten, and smooth with a CPU reference path.
- [ ] Implement brush radius, strength, falloff, spacing, and sample capture.
- [ ] Implement undo/redo using deterministic commands and compact tile deltas.
- [ ] Implement save, reopen, autosave, and crash recovery journal.
- [ ] Add basic chunk LOD and crack-free edge handling.
- [ ] Show tile residency, frame time, and save status.

**Exit gate:** create → sculpt → undo → redo → save → close → reopen produces the same terrain within documented numeric tolerance.

## Phase 2 — materials and interchange

- [ ] Implement terrain material definitions and weight maps.
- [ ] Add world-space triplanar albedo and normal mapping.
- [ ] Add texture scale, projection sharpness, and material preview.
- [ ] Export terrain as GLB and glTF.
- [ ] Export heightmaps with metadata describing dimensions, sample spacing, scale, and offset.
- [ ] Validate output using Khronos glTF Validator.
- [ ] Add import/export error reporting and format-version migration tests.

**Exit gate:** exported terrain opens in an independent glTF viewer with correct dimensions, axis orientation, normals, and material appearance.

## Phase 3 — authoring depth

- [ ] Terrace, noise, stamp, slope-mask, and height-range brushes.
- [ ] Layered terrain edits and non-destructive procedural source layers.
- [ ] Hydraulic and thermal erosion with low-resolution preview, cancellation, and bake.
- [ ] Spline roads, rivers, coastlines, cut/fill, and retaining-wall profiles.
- [ ] Brush and material masks with reusable modifiers.
- [ ] Scatter painting for rocks, grass, trees, and user-provided assets.

**Exit gate:** a small environment can be authored with terrain, materials, a path, and a scatter layer and exported reliably.

## Phase 4 — volumetric sculpting

- [ ] Define SDF sign convention, chunk format, and border sampling.
- [ ] Add/subtract volumetric brush operations.
- [ ] Implement fixed-resolution Surface Nets.
- [ ] Add mesh validation, normal generation, material assignment, and chunk seam tests.
- [ ] Add cave mouths and tunnel workflows.
- [ ] Prototype Dual Contouring for sharp cliffs and cut surfaces.
- [ ] Implement bridge/arch construction as a separate mesh or boundary-loop operation.

**Exit gate:** a test landscape contains a cave or tunnel with no visible chunk cracks and exports as a valid mesh.

## Phase 5 — large-world and production features

- [ ] Adaptive streaming and background chunk generation.
- [ ] Hierarchical LOD and persistent world bounds.
- [ ] GPU memory budget controls and optional virtual texturing.
- [ ] High-quality export presets, LOD generation, collision proxies, and mesh compression.
- [ ] Project recovery, validation, diagnostics, and migration tooling.
- [ ] User documentation and sample projects.

## Parallel work allowed

UI design tokens, import/export prototypes, material experiments, and browser-client scaffolding can proceed in parallel once the shared document and command contracts are stable.

## Explicitly deferred

- Direct3D 9 backend.
- GPU-driven adaptive octree terrain.
- Neural/self-supervised meshing.
- Multi-user real-time collaboration.
- Cloud asset marketplace.
- General node-based game-engine systems.

Do not promote a deferred item into the critical path without a clear user requirement and an implementation proposal.


## Current browser-prototype implementation note — 2026-12-05

The repository now contains a React/TypeScript/Three.js application prototype based on the 6:06 pm archive. It has a controller/document/persistence separation, chunked terrain view, Surface Nets volume meshing, independent side panels, material-weight painting, paths, scatter, autosave, and project import/export. The 6:09 pm archive was reviewed for unique UX/masking ideas; its height/slope constraint controls and isometric camera concept were incorporated without replacing the current architecture.

The following prototype-level additions are now present in source and still require build/runtime acceptance tests:
- Grayscale alpha-mask and brush-tile sampling for height, material, SDF-volume and scatter brushes.
- Terrain height/slope selection masks.
- Folder-indexed image gallery for brush masks, brush tiles, material textures and height maps.
- World-space triplanar albedo texture overlay on the selected material weight channel.
- Height-map shader preview for terrain displacement and derivative-based bump detail, plus undoable heightfield bake.
- Horizontal tool shelf below the top bar, independent side-panel triggers, mobile camera presets including isometric, and larger touch controls.
- Selectable spline paths with width, shoulder/bank and elevation/depth profile editing.
- True 16-bit grayscale PNG heightmap export with a metadata sidecar (in addition to the 8-bit preview export).

Do not mark the native C++ client, WebGPU backend, advanced SDF adaptive LOD, or production-grade texture persistence complete from these browser-prototype changes.


## Owner-directed parallel Windows and asset programme — 2026-12-05

The browser prototype remains available for owner testing. Google AI Studio is directed to implement the native Windows client using `docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md`. The sequence is binding unless a documented blocker requires an owner decision.

- [ ] Stage 0: C++20/CMake/Win32/D3D11 scaffold, CPU test harness, shared project/command fixtures, pinned UI dependency and native CI.
- [ ] Stage 1: matching workspace, tool shelf below top bar, independent side panels, viewport/camera presets, isometric view and diagnostics.
- [ ] Stage 2: Float32 heightfield document, core sculpt brushes, deterministic stroke sampling, undo/redo, .earth save/reopen/autosave.
- [ ] Stage 3: shared alpha stamp/tile brush sampler, brush gallery, mask constraints, per-tool hover/focus/long-press tips and examples.
- [ ] Stage 4: generated PBR asset packs, recursive asset manifest v2, native gallery, triplanar PBR, texture mixer and deterministic randomisation, displacement/bump preview and undoable bake.
- [ ] Stage 5: editable spline paths, masked deterministic scatter, SDF brushes and Surface Nets parity.
- [ ] Stage 6: 16-bit heightmap export, GLB/glTF validation, recovery, diagnostics, package and owner acceptance.

### Asset-generation tasks
- [ ] Use image model/version 2.1 to generate at least 8 seamless PBR map sets, 12 grayscale brush stamp tips, 8 seamless grayscale brush tiles and 4 grayscale height-map samples.
- [ ] Save material packs under `public/assets/textures/<material-id>/`, stamps under `public/assets/brush-masks/`, tiles under `public/assets/brush-tiles/`, height sources under `public/assets/height-maps/`, and provenance under `public/assets/provenance/`.
- [ ] Validate dimensions, bit depth, seamless edge/corner repetition, map alignment, grayscale meaning, duplicates and integrity. Keep existing SVG placeholders until replacements pass.
- [ ] Upgrade `scripts/generate-asset-manifest.mjs` to recursively group PBR map packs and emit manifest v2 with stable IDs and relative paths while retaining a v1 reader during migration.
- [ ] Package the same source assets into native `Assets/`; do not fork the library.

### Texture mixer and randomisation backlog — all clients
- [ ] CPU reference for weighted material blending, height-biased blending, mask remapping and map-specific blending.
- [ ] HLSL and browser shader parity for triplanar albedo, RNM/whiteout normal blending, roughness, AO and height.
- [ ] Mask sources: painted, height, slope, curvature, noise, moisture and distance-to-path.
- [ ] Deterministic world-cell texture variation: seeded offset, rotation, scale jitter and seamless neighbour blending.
- [ ] Per-stroke deterministic brush stamp rotation/size/spacing/opacity variation.
- [ ] UI controls for blend mode, mask preview/remap, layer opacity, texture scale, height influence, randomisation amount and lock/randomise seed.
- [ ] Save/reload and undo/redo tests for layer settings and seeds; shared browser/native fixtures.

Do not mark these Windows and texture-mixer tasks implemented until native source, tests and a real Windows build prove them.


---

## Owner acceptance follow-up — 2026-12-06

- [ ] **FPV navigation:** explicit Orbit/FPV toggle; desktop pointer-lock mouse look + WASD; touch joystick + look pad; speed/sensitivity; terrain-following eye height/collision/bounds; preserve Orbit pose; keep navigation input separate from editing strokes.
- [ ] **Texture mixer stack CRUD:** add, delete, duplicate and rename layers; gallery assign-to-layer or create-new; undo/redo and persistence.
- [ ] **Composite material bake:** bake evaluated stack to output maps; preserve original source stack by default; separate explicit confirmed undoable flatten operation; distinct from height relief bake.
- [ ] **Manual material randomisation:** numeric seed, lock/reroll, deterministic position/offset, rotation and scale variation; TS/HLSL/C++ parity.
- [ ] **Owner GLB model library:** awaiting owner-provided sample rocks/trees/debris GLBs and custom shipped-model folder; then inspect, manifest, thumbnail, preview, import, scatter/manual placement, LOD/instancing and Windows packaging.
- [ ] **Water material repair:** improve visible surface normal/wave detail and depth tint while preserving transparency/reflection; add material controls and low-end fallback.
- [ ] **Performance/memory optimisation:** profile first; add GPU/CPU metrics, memory/cache budgets, adaptive render scale, texture LRU/disposal, chunk/frustum/LOD culling, scatter instancing/LOD and low-memory recovery.
- [ ] **Full historical-prompt audit:** verify terrain/SDF, erosion, brush masks/tiles, paths, scatter, PBR, asset gallery/provenance, save/recovery, export, touch UI, tool help, responsive overlays, environment/water, and native Windows parity against actual tests.
- [ ] **Nano Banana 2.1 provenance correction:** current log names Gemini 4 Hydrogen for six generated primary files; actual Nano Banana 2.1 generation is not verified. Do not relabel existing files; generate/record exact model ID and validated outputs before closing.


---

## Owner UI refinements — 2026-12-07

- [ ] ⏸ **DEFERRED — Procedural grass-card main editor and templating technology:** awaiting owner specification of the editor workflow and how card templates are authored/generated. Do not implement or prototype until supplied; this does not block unrelated vegetation/scatter work.
- [ ] Reduce tool shelf visual button/icon/font scale to 65%, preserving 44px touch hit areas.
- [ ] Double tap/click tool opens right contextual N-panel flyout; single tap selects; long-press help remains functional.
- [ ] Split left N-panel into upper asset/brush preset selector and lower sample/example project browser.
- [ ] Add material-aware Texture Fill Bucket with contiguous/global fill and tolerance.
- [ ] Add pixel/rectangle/lasso selection and non-destructive selected-region texture export.
- [ ] Remove forced orbit polar/vertical axis lock without allowing unstable camera inversion.
- [ ] Implement 800ms touch brush-start grace period and temporary two-finger Hand override for pan/pinch; restore prior tool after all fingers release.
- [ ] Optimise perceived responsiveness (brush latency, frame pacing, navigation, texture preview, asset loading, panel response); preserve source and paint-layer dimensions, with runtime texture downscaling available only through the explicit user-controlled Settings option.
- [ ] Expand path editor after interaction work: editable nodes/handles, path types/profiles, and separate terrain bake from actual path mesh generation.


---

## Owner-requested cave, texturing, settings and ocean work — 2026-12-07

- [ ] Settings window with explicit opt-in runtime texture optimisation and predefined maximum texture widths; preserve source assets, paint-layer dimensions, UVs and export resolution.
- [ ] Settings toggle for Animated Ocean and subtle N-panel background opacity.
- [ ] Animated startup preloader with renderer, preferences, essential assets, project/recovery and shader readiness gates.
- [ ] Rounded border treatment for all buttons and N-panels, preserving accessible hit targets and the 65% tool-shelf visual scale request.
- [ ] New Cave dialog with preliminary template/extent/quality/material choices and unique persistent per-cave seed.
- [ ] Cave-owned Material Mixer enabled by default; each new cave generates its own deterministic randomised starting material distribution.
- [ ] Cave Material Mixer surface targeting: floor, walls, ceiling, overhang underside, entrance/rim, tunnel interior and exterior; support direct viewport picks.
- [ ] Keep cave Material Mixer separate from the colour Texturing Layer stack.
- [ ] Texturing Layers: alpha-aware paint, merge/delete with undo, and Sand-to-Clay substrate visible underneath all-transparent paint.
- [ ] Procedural Sand-to-Clay base with cloud/noise blend control (0=sand, 1=clay), simple randomisation and stable seed.
- [ ] Separate procedural displacement-detail layer directly beneath colour layers, hidden by default, with additive/reductive influence painting.
- [ ] Cave texture export preview and slider to combine strongest SDF-derived height influence with displacement-detail influence.
- [ ] Bake normal from combined height and export RGB/albedo plus derived roughness/specular/metallic maps from merged colour × painted influence; keep source maps optional.
- [ ] Cave Tunnel path type: editable 3D spline, variable cross-section, preview and non-destructive swept-SDF subtraction; not a heightfield path bake.
- [ ] Animated Ocean flat-material mode with continuous seeded texture/normal animation and low-cost/device fallback; optional richer motion remains decorative only.
- [ ] ⏸ Grass-card main editor and template-generation technology remain on hold pending owner input; provisional feature notes are not an implementation contract.
- [ ] Browser/native parity, project persistence, undo/redo, deterministic fixtures and measured device testing for every item above.



---

## Current active to-do status — 2026-12-07 owner clarification

All unchecked roadmap items remain active unless explicitly marked **DEFERRED / ON HOLD**. The only task explicitly paused by this clarification is the procedural grass-card main editor and its templating technology, pending owner input. Do not let it block the compact shelf/N-panels, texture fill/selection, touch navigation, responsiveness, path/cave, settings, material/texturing, ocean, startup, asset integration, native parity or verification tasks. Keep source assets and paint-layer sizes intact; the opt-in runtime texture-width setting remains active work.


**Current queue:** See [ACTIVE_TASKS.md](ACTIVE_TASKS.md) for the consolidated active queue and deferred-item rules. The grass-card main editor/template technology is deferred; other outstanding roadmap work remains active.


## Owner clarification — vegetation distribution, workspace and ocean export (2026-12-07)

Active requirements now include whole-field grass distribution with positive/inverse clumping and exclusion brush; manual spray scatter; independent per-distribution Particle System windows; separate manual-placement layers; accordion layer groups; hide/preview; and shared-asset instance memory budgeting. The grass-card editor/template technology remains deferred and does not block these tasks.

Workspace refinements: horizontal scrolling shelf; configurable 60px default button size; Interface Scale in Settings; Material Mixer and Material Fill grouped visually but operationally distinct.

Ocean refinements: animation toggle in Water Level controls; Ocean modifier in modifier stack for subdivision/wave distortion; flat non-subdivided Plane mode; opacity; manual radius capped by Landscaper distance; material edge-clipping repair; water-plane + terrain-height export; optional perimeter extrusion with editable depth/distance. See focused specifications.


## 2026-12-07 — owner scope correction

**Historical scope note superseded on 2026-12-08:** The owner reactivated vegetation distribution/layers as active scope. Implement the preserved GLB/procedural, whole-field/manual spray, 10-second grouping, Particle System and source-type export requirements. Only the standalone grass-card template/editor authoring remains on hold.

Ocean Water Level controls have two independent toggles: Wave Animation and Texture Animation. Flat Plane mode supports texture animation only; Ocean modifier mode supports both independently. Export closure is an optional four-sided land-fill extrusion below landscape bottom level, using pure-clay base texture as a dedicated depth-only material separate from the landscape surface environment. Downward depth and outward extension are separately adjustable; water plane, terrain height and clay fill remain separate outputs.


## 2026-12-08 — Current owner execution update

The non-volumetric sky/environment system is now a current browser implementation task: mutually exclusive cube, left-cross, HDRI, procedural atmosphere, gradient and space modes; layered flat-plane clouds; shared environment animation; and a Settings master disable switch. Volumetric clouds are explicitly excluded.

Water shader enhancement and the full layer/material audit are also active. Existing Plane/Ocean and independent wave/texture toggles are preserved. Material Mixer is a contextual operation on the selected Surface Material Layer, never a layer itself; Material Fill remains the separate gallery-texture bucket tool.

Vegetation distribution/layers are **active again** following the owner's 2026-12-08 clarification. The procedural grass/flower and GLB distribution runtime remains active; only the standalone card-template authoring/editor stays ON HOLD. See docs/ACTIVE_TASKS.md, docs/DECISIONS.md, and docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md.
