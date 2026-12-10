# AI Studio execution command — Landscaper 3D

**Owner-authorised task:** reconcile the recovered browser prototype, complete the shared asset gallery with generated Nano Banana 2.1 assets, and implement the native Windows client in parity with the browser.

> Execute this task in the existing `dvs-studio/earth` repository on `main`. Do not create a replacement repository, do not move the browser source out of `src/`, and do not create routine temporary branches. Preserve user work and make small, buildable commits.

## Mandatory reading order

1. `AGENTS.md`
2. `GEMINI.md`
3. `README.md`
4. `docs/CONVERSATION_HANDOVER.md`
5. `docs/ACTIVE_TASKS.md`
6. `docs/IMPLEMENTATION_STATUS.md`
7. `docs/CLIENT_PARITY_MATRIX.md`
8. `docs/DEBUG_LOG.md`
9. `docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md`
10. `docs/TEXTURE_LIBRARY_AND_MIXER.md`
11. `docs/MATERIAL_MIXER_AND_PAINT_WORKFLOW.md`
12. `docs/LAYER_AND_MATERIAL_ARCHITECTURE_AUDIT.md`
13. `docs/VOLCANIC_FEATURE_PINS.md`
14. `docs/CAVE_AND_TUNNEL_WORKFLOW.md`
15. `docs/UI_UX_DESIGN.md`
16. The matching skill files under `.agents/skills/`

The browser prototype in `src/` remains in this repository and is the behaviour/layout reference. The native client is a separate C++20/CMake/Win32/Direct3D 11 implementation, not a replacement for the browser app.

## Reconciliation contract for the two December 4 ZIPs

The two source snapshots were compared previously. Preserve the stronger 6:06 pm architecture as the foundation:
- independent `TerrainDocument`, `TerrainViewportController`, `SurfaceNets` and IndexedDB autosave/recovery;
- independent left and right panel visibility;
- renderer-independent editable terrain state and undo/document flow.

Carry forward the unique useful 6:09 pm features rather than replacing the foundation:
- optional minimum/maximum height and slope filters;
- isometric camera preset;
- editable spline/path width, shoulder/bank and elevation/depth profile controls;
- true 16-bit grayscale heightmap PNG export with metadata sidecar;
- meadow shrub scatter type and its selection/placement support.

Retain the shared improvements already recorded in source and handover:
- reusable grayscale alpha brush masks with stamp and repeating-tile modes, rotation, repeat and inversion;
- shared mask influence across terrain sculpting, material painting, SDF sculpting and scatter paint/erase;
- optional terrain slope/elevation constraints;
- manifest-driven gallery for alpha masks, brush tiles, surface textures and height maps;
- triplanar surface texture preview and separate height/displacement preview/bake path;
- touch-friendly horizontal tool shelf below the application bar, independent panel triggers and camera presets.

Do not report a feature as complete merely because it appears in this list. Verify the actual implementation, add tests, and correct the parity/status records.

## Required image-library generation — Google Nano Banana 2.1

Use **Google Nano Banana 2.1**, specifically model/version 2.1 selected in the Google AI Studio image-generation environment. This is a required model choice. Record the exact provider/model ID shown in Studio. If that model is unavailable, stop the generation task and report the exact blocker; do not substitute another model or silently downgrade.

Generate and commit this minimum first batch:

| Category | Required count | Deliverables |
|---|---:|---|
| Seamless PBR materials | 8 map sets | Alpine rock, granite, sandstone, slate, compact soil, loam, moss/lichen, weathered clay or gravel |
| Alpha brush stamps | 12 | Hard round, soft round, oval, chisel, ridge, crack, chipped edge, cloud, rock cluster, grass clump, leaf cluster, speckle |
| Seamless brush tiles | 8 | Rock grain, fine cracks, gravel flecks, grass fibres, leaf noise, soil grain, erosion streaks, sparse speckles |
| Terrain height maps | 4 | Ridge, rolling hills, plateau, valley/erosion |

### Generation prompts and constraints

**PBR material prompt template**

Generate a physically plausible, seamless, top-down orthographic scan of the named natural surface material. The image must fill the frame edge-to-edge with continuous fine and medium-scale surface detail. No object silhouette, scene, horizon, perspective, camera angle, border, text, watermark, cast shadow, directional lighting, baked highlight, ambient occlusion or vignette. Use neutral, even illumination and consistent scale. Opposite edges must tile without visible seams. Generate a coordinated map set for the same exact surface sample: albedo/base colour, tangent-space normal, roughness, height and optional ambient occlusion. All maps must have identical dimensions and perfectly aligned features. Declare whether normals use OpenGL +Y or DirectX -Y and use that convention consistently. If Nano Banana 2.1 cannot produce a technically valid secondary map, create it through deterministic documented processing from the generated source and label it as derived, not model-generated.

Generate eight distinct material sets: alpine rock, granite, sandstone, slate, compact soil, loam, moss/lichen, and weathered clay or gravel. Minimum 1024×1024 per map.

**Brush stamp prompt template**

Generate one centred, isolated, black-and-white grayscale brush influence mask on a perfectly flat neutral background. White means full influence, black means no influence, grey means partial influence. The shape must have a clean useful silhouette and natural edge detail appropriate to the named stamp. No colour, text, symbols, border, shadow, perspective, texture baked into the background or watermark. Save as 8-bit grayscale PNG at 512×512 or 1024×1024. Create all twelve named stamp types in the table above.

**Brush tile prompt template**

Generate a seamless two-axis repeating grayscale surface-detail pattern for a terrain brush. The left/right and top/bottom boundaries must match continuously; no visible repeat seam, gradient, lighting, shadow, perspective, text, border or watermark. White represents stronger brush influence and black weaker influence. Save as 8-bit grayscale PNG at 512×512 or 1024×1024. Create all eight named tile types in the table above.

**Height-map prompt template**

Generate a top-down grayscale terrain elevation field with smooth continuous landform structure and no lighting, shadows, colour, texture, text, border, perspective or watermark. Black is the lowest elevation and white is the highest; avoid clipped plateaus unless the named landform requires them. Save as preferably 16-bit grayscale PNG. Create ridge, rolling hills, plateau and valley/erosion variants.

### Required repository paths

- `public/assets/textures/<material-id>/{albedo,normal,roughness,height,ao}.png`
- `public/assets/brush-masks/`
- `public/assets/brush-tiles/`
- `public/assets/height-maps/`
- `public/assets/provenance/generation-log.json`

For every generated or derived file record asset ID, material/brush name, exact model ID, date, prompt, dimensions, bit depth, normal convention where relevant, processing steps, and whether it is generated or derived. Keep SVG placeholders until replacement files pass validation.

### Validation and gallery acceptance

- Validate file integrity, dimensions, bit depth, grayscale histograms, edge/corner continuity and 3×3 repeat previews.
- Validate all five PBR maps are aligned; inspect normal orientation and roughness/height ranges. Reject mismatched or visibly tiled maps.
- Detect duplicates and empty/flat masks. Record rejected files and reasons.
- Run `npm run assets:scan`; ensure the generated manifest includes all accepted assets and stable IDs.
- Verify gallery categories, thumbnails, loading/empty/error states, selection and application to the correct tool. The gallery must show the actual generated assets, not just the starter SVGs.
- Do not claim completion until the expected asset counts are present, validated, indexed and visible in the running browser gallery.

## UI defect: floating controls overlap

The owner specifically reported overlapping floating buttons. Treat this as a defect to fix before UI acceptance. Audit the top-left panel/mode controls, centred view/camera strip, right inspector trigger, compact mobile camera strip, status/brush feedback, popovers and tool-help cards. Establish non-overlapping responsive zones; keep independent left/right triggers accessible; use wrap/secondary rows or controlled horizontal scrolling when space is insufficient; preserve 44px touch targets; respect safe-area insets and dynamic viewport height. Do not merely shrink controls or hide required actions.

Required screenshot widths: 320, 390, 520, 768, 900, 1024, 1280, 1440 and ultrawide. Test portrait and landscape, each workspace, each panel state, and combinations with gallery/help/status overlays. Verify no collision, clipping, occlusion or unreachable control. Record exact reproductions and screenshots in `docs/DEBUG_LOG.md`; update `docs/UI_UX_DESIGN.md` and `docs/CLIENT_PARITY_MATRIX.md`.

## Execution sequence

1. **Recovery audit:** compare current `main` against the supplied backup and the documented 6:06/6:09 merge. Restore useful missing files without overwriting newer correct work.
2. **Browser foundation:** ensure `npm run assets:scan`, `predev` and `prebuild` exist; run asset indexing, TypeScript, Vite build and browser smoke tests.
3. **Asset generation:** generate, validate, index and preview the Nano Banana 2.1 starter library.
4. **UI repair:** fix the overlay collisions and capture the responsive acceptance screenshots.
5. **Native Stage 0:** C++20/CMake/MSVC/Win32/D3D11 scaffold, tests, pinned dependency revisions/licences and Windows CI.
6. **Native Stage 1 onward:** follow the ordered stages in `docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md`; do not skip the CPU mixer reference or parity gates.
7. **Parity and handover:** update implementation status, parity matrix, conversation handover and the single debug log at each milestone.

## Required first response from the coding agent

Report:
- current branch and commit;
- exact missing/retained files found in the backup comparison;
- current asset counts by category and how many are genuine Nano Banana 2.1 outputs versus placeholders/derived maps;
- exact model ID shown in Studio;
- native project tree and pinned dependency/licence decisions;
- UI overlap reproduction matrix and screenshots;
- exact build/test commands and results;
- blockers and next vertical slice.

Keep all work on the agreed mainline unless the owner explicitly changes that instruction. Never invent generated files, test passes, model IDs or parity evidence.


---

## Owner-requested follow-up programme — 2026-12-06 (highest-priority browser acceptance)

The owner has tested the newer programme and identified additional gaps. Implement the following in the browser client first, then carry matching semantics into native Windows. This is an execution requirement, not optional design discussion.

### A. First-person / FPV terrain navigation

The current browser controller creates a Three.js PerspectiveCamera with OrbitControls; it does not implement a true first-person walking camera. Add a separate, explicit FPV / Walk camera mode without removing Orbit mode or confusing camera navigation with the existing Tool/Orbit sculpt-interaction mode.

Requirements:
- Camera-mode toggle: Orbit / FPV, with clear active-state indication and a reliable return to the previous orbit pose.
- Desktop profile: click-to-capture pointer lock, mouse-look, WASD movement, vertical look clamp, configurable walk speed, optional run modifier, Escape to release pointer lock, and no camera movement while a text field or UI control has focus.
- Touch profile: visible left virtual movement joystick and right look pad/drag region, adjustable sensitivity and an explicit Mouse/Keyboard versus Touch control selector. Support portrait and landscape layouts and 44px minimum touch targets.
- Terrain-aware movement: sample terrain height continuously, maintain configurable eye height, prevent walking through terrain/solid collision bounds, clamp to project/world limits, and handle slopes/steps without camera jitter. Define safe behaviour around SDF caves/tunnels and unloaded chunks.
- FPV is navigation-only: disable sculpt/material/path/scatter pointer strokes while walking; do not let UI overlay interaction leak into camera input.
- Preserve orbit camera position/target when switching back. Add speed/sensitivity controls and reset/recenter.
- Add tests for movement vectors, terrain-following, collision, pitch limits, pointer-lock loss, touch input and mode transitions. Add browser/device acceptance and native Stage 1 parity.

### B. Texture mixer layer management and baking

The current RightInspector has a stack renderer, per-layer enable/solo, reorder, blend/mask selectors, opacity/world-scale controls and advanced controls. It has no add-layer or delete-layer action. Do not report full stack editing as complete.

Implement:
- Add Layer (blank/default material layer), Delete Layer per row, Duplicate Layer, rename, reorder, enable/disable, solo and optional lock. Deleting/duplicating/reordering must be undoable and persisted.
- Picking a material from the gallery must support both assigning to the selected layer and creating a new layer from that material; do not silently overwrite an existing layer when the user intends to add.
- Add an explicit Bake Composite Material operation distinct from Bake Relief to Terrain. Bake the evaluated stack to a documented set of output maps (at minimum albedo; include normal/roughness/AO/height where supported), with resolution, world bounds/scale, progress, cancellation, validation and export/GLB assignment.
- Baking preserves the original editable stack by default. Store the baked composite as a separate generated output/layer/reference. Offer destructive flatten/replace only as a separate explicit, confirmed, undoable operation.
- Ensure GPU preview, CPU reference, saved project, reopened project and exported GLB use consistent material results. Never confuse shader preview, relief bake and composite material bake.

### C. Manual material randomisation controls

The current UI already contains an advanced Anti-Tiling Random amount slider plus seed lock and randomise-seed button. The current CPU reference uses deterministic luminance jitter from randomAmount and seed; it does not yet expose or implement the complete planned spatial variation workflow.

Add visible, editable per-layer controls for:
- randomisation amount;
- numeric seed entry, reroll and seed lock;
- position/UV offset variation;
- rotation variation;
- scale variation;
- optional per-channel/colour variation and repeat/anti-tiling controls where supported.
Use deterministic world-cell hashing and stable neighbouring-cell blending; never use per-frame randomness. Provide a manual deterministic seed and reproducible randomise action. Persist and undo every setting. Match TypeScript, HLSL and C++20 CPU behaviour with shared fixtures.

### D. Owner-supplied GLB model library — awaiting owner files

Add this as a blocked/pending owner-input task, not as a request to generate replacement models. The owner will supply sample GLB assets for rocks, trees and debris, plus a folder containing the custom-built, built-in 3D models intended to ship with Landscaper 3D.

When the owner supplies the sample GLBs and model folder:
- inspect file structure, meshes, materials, textures, scale, origins/pivots, bounding boxes, animation and licence/provenance;
- define a stable model manifest with IDs, category, preview/thumbnail, relative path, bounds, default scale, variants and scatter suitability;
- integrate a shipped-model browser/gallery and preview/import workflow;
- make assets selectable by scatter paint, erase, rule-based distribution and manual placement;
- support per-instance scale, rotation, slope/elevation constraints, density and deterministic seed;
- use instancing or merged LOD-aware batches where appropriate;
- preserve missing-model warnings and graceful project reopen when an asset is unavailable;
- package the same model library for browser and Windows clients without duplicating or silently modifying source models.
Do not close this task until the owner-provided files have actually been received and tested.

### E. Performance and memory optimisation

Profile before changing quality. Add diagnostics for CPU frame time, GPU frame time where available, draw calls, triangles, renderer geometry/texture counts, estimated texture memory, resident/dirty terrain chunks, scatter instances, cache usage and selected quality tier.

Investigate and implement measured improvements:
- adaptive device-pixel ratio/render scale and configurable antialiasing;
- quality-tier shadow-map sizing and shadow distance;
- bounded LRU texture cache, duplicate-load prevention and explicit disposal of replaced/unreferenced GPU resources;
- mipmaps, anisotropy caps and optional GPU-friendly compressed texture formats (KTX2/Basis where support and packaging justify them);
- frustum/chunk culling, distance-based terrain LOD and scatter LOD/instancing;
- avoid rebuilding unchanged terrain/material meshes and avoid unnecessary continuous render loops;
- background/worker execution for expensive CPU generation, erosion, asset decoding and baking where safe;
- memory budgets, cache purge and low-memory recovery.
Measure baseline and after-state on at least a low-spec integrated GPU and a stronger device. Do not lower all quality or remove visual features as a substitute for optimisation.

### F. Water material visibility and appearance

The current browser controller creates a water plane with a simple transparent, low-roughness, clearcoat material. The owner can see reflections and transparency but cannot clearly perceive the water surface/material. Treat this as an open visual defect.

Inspect colour management, tone mapping, environment reflections, depth sorting, terrain intersection, water plane height/extent and environment quality settings. Add a visible water material inspector with colour/depth tint, opacity, roughness, reflection strength, normal/wave scale and speed, and optional shoreline/foam controls. Implement readable surface response (normal detail/waves and depth-aware tint/refraction approximation as supported by WebGL 2); ensure water is visible under daylight and low-angle lighting without losing transparency/reflections. Add a water diagnostic overlay/test scene and screenshots for multiple quality tiers. Keep a lightweight fallback for software/low-end GPUs. Carry the same material parameters into native HLSL parity.

### G. Re-audit all earlier project requirements

Reconcile the full conversation history, the two December 4 ZIPs, current source, this command, all agentic MD files and the user's new requests. Maintain a single owner-facing checklist covering:
- heightfield sculpting, SDF/Surface Nets, erosion and terrain stamps/noise;
- alpha masks and repeat tiles across terrain/material/SDF/scatter tools;
- slope/elevation filters;
- paths/roads/rivers and editable profiles;
- rock/tree/shrub/debris scatter and the pending owner GLB library;
- PBR triplanar materials, height/displacement preview and undoable relief bake;
- material layer CRUD, composite material bake and full deterministic randomisation;
- texture/brush/height-map galleries and genuine asset provenance;
- save/reopen/autosave/recovery, undo/redo and portable external asset references;
- GLB/glTF and 16-bit heightmap export;
- responsive touch-friendly tool shelf, independent panels, tool help and non-overlapping controls;
- water, sky/fog/environment, FPV/Orbit navigation and performance diagnostics;
- native Windows C++20/CMake/Win32/D3D11 parity and browser/native fixtures.
For every item, label Implemented, Partial, Pending, Blocked on owner input, or Verified. Do not equate code presence with visual/device acceptance.

### H. Critical asset provenance correction

The current public/assets/provenance/generation-log.json identifies its six AI-generated primary files as AI Studio generate_image (Gemini 4 Hydrogen session; 6-call turn cap). It does not identify Nano Banana 2.1. Therefore the Nano Banana 2.1 requirement is not verified as fulfilled. Keep this provenance truthful; do not relabel these assets. Generate/replace the required assets with Nano Banana 2.1 only when the exact model ID is actually available and recorded. The 8 PBR sets, 12 masks, 8 tiles and 4 height maps are present as an indexed library, but many are derived or procedural starter assets, not genuine Nano Banana 2.1 outputs.

Execution order: FPV navigation; mixer layer add/delete/duplicate and composite bake; complete manual deterministic randomisation; water visibility; profiling-led performance optimisation; owner GLB pipeline preparation; owner-input integration when files arrive; full browser/native parity and acceptance.


---

## Owner UI / interaction refinement — 2026-12-07

### Procedural grass-card generator — ACTIVE owner-approved scope (2026-12-08)

The full grass/flower PNG-card authoring workflow is now specified and active. Implement the two transparent PNG inputs (grass blade/tuft and flower blossom/petal), live alpha preview, grid/weight/rotation and related card controls, reusable 1-unit grouped output, WebGL2 instanced rendering, whole-field distribution, manual spray, per-layer Particle System windows, 10-second default idle grouping, GLB alternatives and type-based export grouping. Read docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md for the complete implementation contract. Do not retain the former card-editor deferral.
- Generate families of grass/foliage card textures from procedural blade silhouettes, clump composition and controlled variation; transparent RGBA/albedo-alpha output suitable for crossed/billboard vegetation cards.
- Controls: blade count/density, height/width distribution, lean, curvature, clump radius, colour gradient/season palette, edge softness, alpha threshold, random seed and output resolution.
- Support single-card atlas, multiple-variation/atlas sheets and seamless ground-cover tile output as distinct targets. Do not confuse grass-card atlases with seamless brush tiles.
- Preview a single card, crossed-card cluster and terrain scatter; inspect alpha against light/dark backgrounds.
- Deterministic seeds, transparent edges, no baked scene shadows/background, mip-safe padding/dilation. Optional normal/roughness maps only when valid.
- Integrate with shared manifest-driven asset gallery and grass scatter source selection. Record provenance and generation parameters.
- Optimise with instancing, distance LOD, billboard cross-fade and density budgets.
These are accepted implementation inputs. The complete control and runtime requirements are defined in docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md; do not omit the card authoring stage.

### Tools shelf, contextual N-panel and left asset/sample browser

- Reduce visual size of every horizontal tool-shelf button, icon and font to **65% of current visual scale**. Keep touch hit targets at least 44×44 CSS px; reduce internal glyph/padding, not the accessible hit area.
- Single tap/click selects normally. **Double tap/double click** opens the right-side N-panel flyout directly at that tool's controls. It must not activate another tool or conflict with touch long-press help; use a touch-safe double-tap recogniser with timing/distance threshold.
- Right flyout is contextual, opens at the relevant tool section, preserves useful scroll position, and has close/pin controls.
- Divide left N-panel into two stacked regions:
  1. Upper: select active 3D asset/model or brush preset. Available brush controls/presets adapt to the asset/tool combination (terrain, texture, SDF, scatter).
  2. Lower: preset sample/example projects with thumbnail, description and load action. Loading must offer save/discard/cancel for unsaved work; never silently overwrite.
- Keep regions independently scrollable/collapsible and responsive. Prevent overlap with viewport controls and the opposite N-panel.

### Per-layer Layer Fill and pixel selection/export

- Layer Fill is a Photoshop-style slider/property on each layer with grayscale displacement content. Zero percent means no displacement contribution from that layer; 100 percent means full configured contribution.
- All applicable grayscale displacement information across eligible layers combines into one deterministic final displacement result. Do not generate one independent displacement surface per layer.
- Layer Fill is not a brush, flood-fill, scalar-paint tool, RGB bucket or gallery-texture operation. Keep visual Opacity independent.
- Material Mixer is a separate contextual procedural operation: select gallery textures/PBR sources, auto-tile and mix them over the exact selected active layer, use slope/world altitude/elevation/paint-weight/noise masks for Surface and SDF/classification masks for Cave, preview live, then Apply/Cancel.
- Do not repurpose legacy TextureFillBucket RGB writes as Layer Fill. Audit its consumers/project compatibility before retaining or removing that separate legacy region operation.
- Add pixel selection to texture/export workflow: rectangle and freeform/lasso selection, add/subtract/intersect, invert/clear, optional alpha/colour-tolerance selection, visible marching-ants overlay, and export selected pixels/region with correct UV placement and alpha. Support select-all and partial-region export.
- Preserve original canvas dimensions/UV layout or explicitly crop to selection with recorded offset/size. Never crop silently. Selection should be non-destructive.

### Two-finger navigation, brush delay and temporary Hand tool

- Remove forced polar/vertical axis-lock behaviour in orbit navigation (current OrbitControls setup clamps maxPolarAngle near the horizon). Do not snap/lock camera to a pillar/axis. Preserve predictable world-up and prevent pathological camera inversion only if technically required; document why.
- On touch devices, use an **800 ms brush-start grace window** to distinguish deliberate single-finger brush stroke from two-finger pan/zoom. If a second finger arrives within that window, cancel pending brush and temporarily switch to Hand/navigation; two-finger pan and pinch zoom must work together. When all fingers are released, automatically restore the previously selected tool/mode. This is a temporary gesture override, not a persistent tool selection.
- If only one finger remains after a two-finger gesture, do not resume painting mid-gesture; wait for all touches to end, then restore prior tool. Handle pointercancel, lost capture and browser gesture cancellation.
- Mouse behaviour remains immediate. Default the touch grace window to requested 800ms.
- Test one-finger brush, two-finger pan, pinch zoom, second-finger arrival during grace, release/restore, interrupted gestures and no accidental paint.

### Performance objective clarification

The reason for optimisation is specifically to make the application feel faster and more responsive while sculpting, painting, navigating, loading assets and opening panels—not merely to populate a diagnostics dashboard. Prioritise lower input-to-visible-response latency, smooth camera gestures, faster brush updates, faster texture/material preview and reduced UI stalls. Preserve visual quality and source data. The owner accepts 1K textures; do not treat 1K resolution itself as a bug or automatically downgrade textures. Profile actual bottlenecks before changing texture resolution or quality.

### Existing path tool — current implementation facts and known limits

The browser currently exposes only two path tools: **Plot Road Spline** and **Plot River Channel**. SplinePath stores kind, width, shoulderWidth, depthOffset and a list of 3D control points. Clicking the viewport adds points to the active path. The inspector lists paths, selects/deletes them, starts a new spline, and exposes width, shoulder/bank and elevation/depth offset sliders. The UI's Bake to Mesh currently calls TerrainDocument.bakePathsToTerrain(); despite the label, this operation modifies the heightfield and material weights (road uses rock channel; river uses sand channel) and records undo history. It is not a fully independent editable road/river mesh generator.

Known limitations:
- Road and river only; no generic footpath/trail/shoreline/bridge-guide mode.
- Global width, shoulder/bank and depth offset only; no per-point handles, curve tension, cross-section editor, variable width, slope/grade constraints or editable bank shape.
- Point creation is click-to-add; robust touch-friendly point dragging/insertion/deletion and tangent/handle editing are not exposed.
- Baking modifies terrain height/material weights; it does not create a standalone road/river mesh with thickness, side walls, collision, UVs and export LOD.
- Do not promise tunnels, arches or overhangs from a heightfield path; those require SDF/volumetric or separate mesh geometry.

Next path improvements after current interaction priorities:
- Add footpath/trail, shoreline/coastline and bridge-guide types.
- Add touch-friendly point select/drag/insert/delete/duplicate/reverse/close-loop.
- Add per-point width/elevation/grade controls and curve smoothing/tension.
- Provide cross-sections: road crown/camber, shoulder, ditch, river bed, bank/berm, retaining-wall profile.
- Add cut/fill, slope limits, terrain-follow/absolute elevation, bank material and deterministic material assignment.
- Separate **Bake to Terrain** from **Generate Path Mesh**. Mesh generation should support thickness, UVs, side faces, collision proxy, LOD and GLB export.
- Keep spline source editable after either operation; output is non-destructive by default.


---

## Owner-requested cave material, texturing, settings, ocean and startup programme — 2026-12-07

**Authority:** This section records the owner's latest product decisions. Implement in the browser reference first and carry the same document semantics and controls into the native Windows client. Keep domain-specific backing data and payloads, but use the one shared Photoshop-style Surface/Cave layer workspace and one contextual Surface/Cave Material Mixer defined in the 2026-12-08 authority section below.

### 1. Settings window: opt-in texture-size optimisation

Add a proper application Settings window/dialog with a Graphics & Performance section.

- Add an explicit **Texture optimisation** checkbox. It is a user-controlled preference, not an automatic quality downgrade.
- When unchecked, load textures at their original/source resolution, subject only to actual hardware format limits. This is the default for existing projects and must preserve the accepted 1K artwork.
- When checked, reveal a fixed-choice **Maximum texture width** selector with predefined widths such as 2048, 1024, 512 and 256 px. Use the selected width as the maximum width of the runtime texture copy; preserve aspect ratio and calculate height proportionally. Never upscale a source image.
- This setting is a per-device/application rendering preference. It must not resize, rewrite or destructively replace source image files; must not alter a texturing layer's dimensions, UV coordinates, layer bounds, paint resolution, SDF voxel size or project-document data; and must not silently reduce export resolution.
- Prefer cached runtime downsampled derivatives, keyed by source asset ID/revision plus selected maximum width. Keep the original asset reference and invalidate the derivative cache when the source changes. Exports use original or explicitly chosen export resolution unless the user explicitly chooses an optimised export.
- Show the active setting clearly. If a renderer has a lower hard texture limit, report that limit rather than silently changing the saved preference.
- Persist the setting locally per device and test restart, source preservation, aspect ratio, cache invalidation, and export independence.
- Do not present this control as "layer size". It controls runtime texture sampling/loading only.

Do not reinterpret the previous instruction to retain 1K textures as a ban on optimisation. The owner's actual decision is: keep source and paint-layer resolution intact; provide an opt-in setting that creates smaller runtime copies for weaker devices.

### 2. New Cave workflow and cave-owned Material Mixer

Create a dedicated **New Cave** dialog before adding a cave volume. This is where the initial cave settings are decided. Include cave name, location/extent, voxel-quality preset, initial chamber/tunnel template, and initial material choices. Make the cave's **Material Mixer active by default**.

Every newly created cave receives its own unique random seed. Use that seed to generate a reproducible, varied material distribution for that cave, with the mixer enabled. The randomisation should affect the initial material blend/masks and their spatial variation, not unexpectedly distort the cave's shape. Provide a visible reroll action and seed lock/edit control; after save, the seed and generated distribution must remain stable on reopen. New caves must not all receive an identical material pattern.

Cave-target mixer settings and material references remain cave/domain-aware, but the user interacts with one contextual Mixer window and the shared Photoshop-style layer manager. Never overwrite another domain's layer payload.

#### Cave surface targeting

The cave Material Mixer must let the user select exactly which cave surface regions receive a material or blend. Provide selectable targets for:
- cave floor;
- side walls;
- roof/ceiling;
- underside of overhangs;
- entrance/rim;
- tunnel interior;
- exterior rock surface, where the same SDF object exposes it.

Allow multiple targets, per-target enable/disable, and direct viewport surface picking. Region classification should use SDF surface normals relative to world-up, local curvature/overhang information and distance to cave entrances/tunnel centreline. Do not classify an overhang solely by height. A viewport-picked region must override automatic classification until cleared.

The mixer should expose selected material packs, blend amount/weight, procedural mask scale, edge softness and the cave seed/randomisation controls. Its job is to distribute and blend material sources across selected cave surface regions. It is not the paint-layer editor.

### 3. Shared Surface/Cave layers, active-layer Material Mixer and per-layer Layer Fill

Use one Photoshop-style layer manager for Surface material/paint layers and Cave colour/paint layers. Preserve domain-specific payloads, coordinates and Cave owner IDs. The exact selected active layer is the Material Mixer target. The Mixer automatically tiles and mixes gallery materials over that layer using Surface slope/altitude/weight/noise masks or Cave SDF/classification/curvature/entrance masks. Provide live preview and Apply/Cancel. This is separate from Manual Paint and must not dispatch brush strokes. Layer Fill is a per-layer grayscale-displacement contribution slider; all eligible grayscale maps combine into one final displacement output. Opacity and Layer Blend Mode remain independent. Surface layers merge only with Surface; Cave layers only with compatible Cave layers in the same owner. Cave surface classes and viewport-picked overrides belong in the Cave mode of the shared Mixer.
- Supports create, select, reorder, hide/show, opacity, merge and delete. Merge and delete must be undoable. Deleting a layer must not corrupt cave mixer assignments or the displacement-detail layer.
- Erasing lowers the paint layer's alpha/opacity. When every paint layer is fully transparent at a texel, show the procedural Sand-to-Clay base underneath, not a checkerboard. A checkerboard is only an editor transparency diagnostic when explicitly requested; it is not the cave's default substrate.
- Preserve the existing photorealistic colour appearance. Do not make normal, roughness, metallic or specular source maps mandatory inputs to achieve the current live appearance.

**B. Per-layer grayscale displacement and Layer Fill**
- Store grayscale displacement data as a typed payload/source associated with the applicable layer; do not require a separate hidden-by-default scalar paint layer.
- Each eligible layer exposes its own Layer Fill slider. Zero percent means no displacement contribution from that layer; 100 percent means full configured contribution.
- Combine all eligible grayscale sources into one final deterministic displacement result. Document units, combination/normalisation, clamping and normal derivation; do not output separate displacement surfaces per layer.
- Layer Fill must not write or fade RGB/albedo and must not change the visual Opacity property.
- Preserve legacy Cave displacement-detail data through a versioned migration, undo and save/reopen.

#### Procedural Sand-to-Clay base

Place a generated, tileable Sand-to-Clay surface as the bottom colour substrate for cave texturing. It appears anywhere the overlying colour layers have zero total alpha/opacity, including areas cleared by the eraser.

Keep its controls deliberately simple:
- one randomisation amount/strength control and a reproducible per-cave seed/reroll;
- one absolute Sand-to-Clay mixer from 0 to 1;
- a cloud/noise procedural mask that spatially blends sand and clay.

The endpoint behaviour is strict: 0.0 means only sand; 1.0 means only clay; intermediate values blend the two. Randomisation changes the spatial pattern, not the meaning of the endpoints. The base is covered by opaque paint and is included in the evaluated/merged colour output on export. Persist the seed and settings with the cave.

### 4. Cave texture export and derived map workflow

Add a cave-aware texture export panel. It must display a live viewport preview of the evaluated result and an influence preview before baking.

1. Evaluate the highest/strongest valid SDF-derived height influence for each exported texel from the selected cave volume(s). Resolve overlapping SDF sources deterministically; do not sum arbitrary volumes in a way that causes uncontrolled height inflation.
2. Combine that SDF height influence with the final grayscale displacement result generated from eligible layers and their individual Layer Fill settings. Changing any Layer Fill updates the viewport preview without modifying source grayscale maps or the source SDF.
3. Show a dedicated influence visualisation (grayscale/false colour) and a normal-lit preview. The artist must be able to judge the amount of relief before committing the bake.
4. On bake, derive a tangent-space normal map from the combined height field using finite differences at the chosen export resolution. Declare and preserve the normal convention. The normal map is an export derivative, not a required source material input.
5. Produce an RGB/albedo texture from the evaluated colour stack: merge visible colour layers by their alpha/opacity over the Sand-to-Clay substrate. Never export a checkerboard as the base colour.
6. Produce separate standard grayscale roughness, specular and metallic outputs using the actual merged colour signal multiplied by the merged painted influence/coverage. Provide deterministic channel/luminance selection and remap controls for each generated map; label them as derived-from-colour/influence maps rather than scanned source PBR maps. Do not invent map detail unrelated to the evaluated colour and influence.
7. Where the target material format supports it, also pack the appropriate channels into its standard packed texture while retaining the requested separate files. Do not silently discard the specular output just because a target format does not use a standalone specular map.
8. Export the merged RGB/albedo and generated maps with documented resolution, UV origin, dimensions, normal convention, SDF contribution, detail contribution, seed and derivation metadata. Preserve the editable Cave, shared Surface/Cave layers, all grayscale displacement sources and the editable Mixer recipe by default.

The live photorealistic colour pipeline remains valid without external normal/roughness/etc. assets. The generated export maps are optional derived outputs from the cave's own SDF/paint influence; they are not a new mandatory dependency for every material pack.

### 5. Path tool: generate editable cave tunnels

Extend the current road/river spline system with a **Cave Tunnel** path type. It must be a true volumetric tunnel operation, not a heightfield road bake.

- Draw a 3D tunnel centreline through/under the terrain. Support placing and editing control points, moving points in 3D, inserting/deleting points, tangent/smoothing controls, close/open path, reverse, and undo/redo.
- Expose an editable cross-section profile: circular, elliptical, arched/rounded, and user-adjustable width, height, roof curvature and floor shape. Support per-point width/height, variable radius, roll where useful, entrance/exit treatment, and grade/slope limits.
- Provide a live ghost/preview of the swept tunnel before committing. The preview must show the tunnel envelope and expected terrain intersections.
- Build the void by sweeping the selected cross-section along a resampled spline and evaluating a continuous signed-distance field; subtract that void from the solid terrain SDF using the documented sign convention. Smooth joins at bends and between connected segments. Do not make a sequence of overlapping round brush dents.
- Keep the path as editable source data after tunnel generation. The generated SDF is a derived result that can be rebuilt from the path and settings; provide explicit update/rebuild and remove operations.
- Allow multiple tunnel branches and junctions with deterministic blending, and prevent self-intersections or warn before commit.
- Support a chamber/room expansion at selected control points so a path can design a tunnel with wider cave rooms. Expose an entrance opening and portal/rim profile.
- Connect cave Material Mixer surface targeting to the generated tunnel interior, walls, roof and overhang underside.
- Keep **Bake to Terrain**, **Generate Path Mesh**, and **Generate SDF Tunnel** as separate commands. A path that creates a tunnel must not be represented as a mesh-only tube or a heightfield depression.
- Upgrade the current fixed small SDF bounds into chunked/streamed volume coverage for paths that exceed the current prototype volume. Preserve border/ghost-voxel consistency and chunk seam tests.

The browser path editor and native path editor must use the same spline/profile semantics and deterministic SDF test fixtures. See the new detailed design in docs/CAVE_AND_TUNNEL_WORKFLOW.md.

### 6. Animated ocean preference

Add an **Animated Ocean** toggle in Settings. No user-facing ocean modifier stack or large set of wave parameters is requested.

- When enabled, replace the static flat-water appearance with a visibly animated ocean presentation while preserving the current water material's overall colour/reflection/transparency character.
- For a flat-ocean presentation, keep the plane geometry flat and animate the existing material appearance using a continuously advancing procedural ocean texture/normal pattern. This is the preferred minimal mode.
- If the richer animated-ocean presentation is supported on a capable device, it may add subtle visible surface wave motion, but must remain decorative and must not deform or edit the landscape, terrain heightfield, cave SDF, paths or collision document.
- Generate a stable random seed once per project/session for the ocean pattern, then animate continuously from time plus that seed. Do not rerandomise every frame.
- The option may be unavailable or automatically use a low-cost fallback on devices that cannot sustain it. It must never make the landscape editor unresponsive. Respect the user's explicit off state.
- No interaction with sculpting/material tools, no water physics, no shoreline terrain edits and no ocean modifier controls are required.
- When disabled, retain the existing static water appearance. When enabled in flat mode, animate only the material/texture; do not add expensive geometry displacement.

### 7. Animated startup preloader

Add an application startup preloader before entering the main workspace. It must be a genuine readiness gate rather than a decorative delay.

- Show the Landscaper 3D identity, a restrained looping animation, progress phases and a readable loading state.
- Initialise device/renderer capabilities, load per-device preferences, validate/read the asset manifest, load essential UI and initial workspace assets, open the selected project or recovery state, prepare required scene resources and compile essential shaders/materials.
- Enter the main window when all essential readiness checks complete. Do not wait for every optional gallery thumbnail or every nonessential texture; those can stream after startup.
- Show meaningful phases/progress without pretending to know exact percentages when work is indeterminate.
- Provide recoverable error states for unavailable GPU features, failed assets and corrupt project data, with retry/fallback/open-recovery actions as appropriate.
- Respect reduced-motion preferences and low-power devices with a static/simpler preloader. Avoid a blank window or an infinite loading animation.
- Measure startup time and ensure the preloader does not hide a deadlock or postpone actionable error reporting.

### 8. Workspace visual language

- Apply a consistent rounded border/radius to every button, tool button and N-panel surface, including nested action buttons and panel triggers. Use shared design tokens rather than individually inconsistent values.
- Add a subtle N-panel background-opacity control in Settings, with a sensible restrained default and a range that never sacrifices readable text, borders, focus indicators or touch hit areas.
- Persist the selected panel opacity per device. Apply it to the panel background only; keep text, icons, controls, active states and tooltips fully legible.
- Preserve 44×44 CSS px minimum interactive hit areas even where the tool shelf's visual button/icon/font scale is 65% of its previous size.
- Test all visual states with both light and dark viewport content behind translucent panels, including overlapping popovers and mobile safe areas.

### 9. Procedural grass/flower card authoring and vegetation runtime — ACTIVE

The complete procedural card authoring workflow is owner-approved. Implement two transparent PNG inputs (grass blade/tuft and flower blossom/petal), live alpha preview, grid/weight/rotation and related card controls, reusable 1-unit grouped output, WebGL2 instanced rendering, whole-field distribution, manual spray and per-layer Particle System windows. Use the full detailed contract in docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md. Do not defer the editor or templating stage.

### 10. Delivery order and required verification

1. Shared Photoshop-style Surface/Cave layer manager with versioned project migration and common CRUD/undo.
2. One contextual Material Mixer with automatic Surface/Cave target resolution and Cave surface-class controls inside the same window.
3. Scalar Displacement Influence layer/fill with highest-SDF-height + scalar influence export.
4. Shared spline editor and type-specific road, bridge, river and cave/tunnel operations.
5. Open-ended tunnel SDF coverage and optional perimeter/depth-base aperture geometry.
6. Flat transparent water-plane GLB/glTF export independent of animated Ocean preview.
7. Complete PNG procedural grass/flower card authoring and 1-unit grouped source output.
8. Whole-field and manual-spray vegetation, 10-second default idle grouping and per-layer Particle System controls.
9. Remaining settings, startup, asset provenance, native parity, save/reopen, undo/redo, export validation and device acceptance.

**Vegetation status:** The complete procedural card authoring/editor/generator and runtime distribution pipeline are ACTIVE.

For each task add tests before marking complete. Update docs/IMPLEMENTATION_STATUS.md, docs/CLIENT_PARITY_MATRIX.md, docs/DEBUG_LOG.md and docs/CONVERSATION_HANDOVER.md with actual evidence. Do not claim any of these features is implemented merely because this document specifies them.


---

## Current execution status — owner clarification, 2026-12-07

**Active:** All existing accepted and pending Landscaper 3D work in this execution command and the linked roadmap/specifications remains in the active queue, including the compact tool shelf/N-panels, per-layer Layer Fill and pixel export selection, touch navigation/camera changes, responsiveness work, road/path improvements, Settings and runtime texture optimisation, New Cave and cave-owned mixer, separate colour/displacement/base layers, SDF export maps, Cave Tunnel path generation, Animated Ocean, startup preloader, visual styling, asset/provenance work, browser/native parity and verification.

**No vegetation deferral:** the procedural grass/flower card editor, template generation, whole-field distribution, manual spray and Particle System layers are active. The 2026-12-08 owner confirmation supersedes every earlier hold note.

Do not reintroduce the superseded grass-card deferral. See the 2026-12-08 owner architecture correction at the end of this file.


**Current queue authority:** Read `docs/ACTIVE_TASKS.md` before selecting work. It is the consolidated current active to-do list. The full procedural card authoring and vegetation pipeline are active.


## Owner-requested vegetation distribution, UI sizing and ocean modifier — 2026-12-07

**Historical scope correction from 2026-12-07, superseded by the owner's 2026-12-08 clarification:** At that time, vegetation distribution was marked as a future phase. It is now active current work. Implement procedural and GLB sources (GLB jitter limited to position/scale/rotation), whole-field and manual spray modes, configurable 10-second idle grouping, per-layer Particle System controls, density/hide/preview and export grouping by source type. The grass-card editor/template-authoring technology is also ACTIVE.

Keep the shelf horizontal and horizontally scrollable. Minimum button size defaults to 60×60 CSS px and is editable in Settings; add Interface Scale. This supersedes the previous 44px minimum. Keep Manual Paint and Material Mixer as distinctly labelled modes; show only the relevant contextual controls in each mode while keeping the shared layer panel accessible.

For Ocean, use two independent animation controls in Water Level: Wave Animation and Texture Animation. Plane mode remains flat and permits texture animation only; Ocean modifier mode supports bounded subdivision and wave displacement, with wave and texture animation independently toggleable. Add opacity, manually entered distance radius capped by Landscaper distance, and repair material/UV edge clipping.

Export may include the water-level plane alongside terrain height data. Optional four-sided perimeter land-fill is extruded below the configured bottom level with editable depth (and outward extension if needed). Assign the existing pure-clay base texture as a dedicated material for this extruded depth alone, separate from the landscape surface-material environment. Keep terrain height, water plane and clay perimeter fill as separate export components.

Verify shelf scrolling/sizing, Interface Scale, mixer/fill grouping, Plane/Ocean geometry modes, independent Water Level animation toggles, opacity, radius cap, edge regression and exported water/height/clay-fill bounds. Vegetation distribution/runtime requirements are now active acceptance scope as of 2026-12-08; card authoring/editor work is active. Documentation alone is not implementation.


## Owner-authorised current work — 2026-12-08 (supersedes the 2026-12-07 vegetation deferral)

**Execution order:**
1. Complete/validate browser non-volumetric Sky & Cloud environment system. Support mutually exclusive six-face cube, Blender 4×3 left-cross, HDRI/equirectangular panorama, procedural atmospheric, gradient and space backgrounds. Left-cross importer must support auto-fit, manual grid fit, right-click face assignment, face rotation and missing/duplicate validation. Add flat procedural cloud layers only; no volumetric clouds. Integrate cloud speed and sun/day-night cycle into Environment Animation. Add Settings master disable switch.
2. Finish water shader and texture-flow rework without changing Plane/Ocean contract. Plane remains flat and supports Texture Animation only. Ocean supports independent Wave Animation and Texture Animation. Improve directional wave detail, Fresnel/reflection and shallow-edge fade; do not produce a white shoreline. Keep Texture Flow Speed/Detail Scale independent from Ocean modifier wave speed/amplitude.
3. Continue the full layer/material audit. TextureMixerLayer is legacy persistent Surface layer data, not a Mixer layer. Material Mixer is a contextual procedural gallery-texture auto-tile/mix operation over the exact selected active layer. Do not silently use topmost Surface fallback. Manual Paint must use a separate brush command path. Layer Fill is a per-layer grayscale-displacement contribution slider and all eligible grayscale sources combine into one final output. Migrate Surface and Cave payloads into a shared domain-aware layer model without cross-domain merges.
4. Maintain distinct data ownership for Terrain/Height, the shared Surface/Cave Photoshop-style layer workspace (including scalar Displacement Influence), Scatter/Particle, Paths/Construction, Water/Ocean and export-only perimeter/depth base. Cave Surface Assignment belongs inside the Cave mode of the shared Mixer; do not expose it as a separate layer/mixer subsystem.
5. Vegetation distribution/runtime layers are **ACTIVE**, following the owner's 2026-12-08 correction. Implement procedural grass/flower cards, alternative GLB vegetation, whole-field generation, manual spray with configurable 10-second idle grouping, per-layer Particle System windows, hide/preview/density, memory-aware instancing and export grouped by source type. The complete grass-card template/editor authoring technology is ACTIVE; no card-authoring deferral remains.

**Verification discipline:** documentation does not equal implementation. Run TypeScript/Vite build, lint, npm run test:engine, interaction tests, screenshot QA, and relevant Windows C++/D3D11 checks. State clearly which platform is implemented, which checks ran, and which remain open. Do not claim native parity based only on browser code.



---

## Owner architecture correction — 2026-12-08 (highest authority; supersedes conflicting earlier sections)

This section is the current implementation contract for the layer, mixer, path, cave/tunnel, water-export and vegetation systems. Where an earlier paragraph in this command or another document disagrees, follow this correction and the focused specifications linked below. Do not revive old split-layer, cave-only mixer, path-bake or grass deferral behaviour.

### 1. Mandatory focused documents

Read these documents in full before changing the corresponding source:
- docs/LAYER_AND_MATERIAL_ARCHITECTURE_AUDIT.md
- docs/PATH_SYSTEM_AND_EXPORT.md
- docs/CAVE_AND_TUNNEL_WORKFLOW.md
- docs/OCEAN_MODIFIER_AND_EXPORT.md
- docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md
- docs/ACTIVE_TASKS.md

### 2. Shared Photoshop-style Surface/Cave layer manager

The Surface paint/material layers and Cave paint/colour layers must share one Photoshop-style layer window and common row operations. This is one layer-management experience, not two independent windows. Keep target-domain metadata and domain-specific payloads/coordinates so the shared UI does not corrupt or naïvely merge unrelated Surface/Cave buffers. Preserve legacy project data through a versioned migration.

The shared stack contains Surface layers, Cave paint layers, a protected Sand-to-Clay substrate/base entry where applicable, and a special scalar Displacement Influence layer. The Displacement Influence layer is not RGB paint and starts hidden by default. It remains independent of ordinary colour-layer merge/delete.

### 3. One contextual Material Mixer

Material Mixer is a dedicated contextual window shown only while the Mixer tool is active. It is not a layer. Its Target dropdown has Surface and Cave:
- If the active layer belongs to Cave, auto-select Cave.
- Otherwise auto-select Surface.
- The exact selected active layer is the target; never silently redirect to a topmost or first Surface layer.
- Cave applies to the active/selected Cave layer. Never silently reroute a missing Cave target to Surface.
- Cave surface classification (floor, side wall, ceiling, overhang underside, entrance/rim, tunnel interior, exterior) and direct viewport pick override belong inside this same Mixer window. Do not render a separate Cave Surface Mixer panel/list.
- Layer Fill scales only the grayscale displacement contribution of that layer. It is not a separate fill layer/tool.
- Material Mixer auto-tiles gallery textures and mixes them directly onto the selected active layer. Audit legacy TextureFillBucket separately; do not repurpose its RGB writes as Layer Fill.

Use docs/LAYER_AND_MATERIAL_ARCHITECTURE_AUDIT.md as the source of truth for data migration, target resolution, undo, persistence and acceptance tests.

### 4. Shared path tool with type-specific execution

Use one common 3D spline/path editor for Road, River, Footpath, Shoreline, Bridge and Cave/Tunnel. Add type colours plus textual labels/icons. Do not create isolated path editors.

- Road is standalone and editable; it must not bake terrain height/material weights. Build/attach the road construction mesh during export preparation, with an optional non-authoritative viewport preview.
- Bridge and overhang use the same path editor but generate separate elevated structure meshes, including deck, underside, span, clearance, overhang/cantilever and optional supports.
- River is a deliberate local terrain operation applied after road/bridge/construction authoring. Preview the bank/channel profile, Apply only to the corridor, then remove the temporary spline. One undo restores both path and pre-river terrain. Do not use the generic all-path bake.
- River controls must include bed width/depth/flatness, per-point variation, per-side bank width, bank curve profile editor, slope/grade, shoulder/berm, smoothness, asymmetry and deterministic noise/erosion options.
- Cave/Tunnel uses the same path source and point editor but generates an SDF void. Keep it editable and rebuildable.
- Optional path-tool entry points in Texture Painting and Road Levelling reuse the same path source; do not duplicate data/editors.

Read docs/PATH_SYSTEM_AND_EXPORT.md for full controls, operation boundaries and acceptance tests.

### 5. Cave path roughness and procedural formations

Add a Smoothness ↔ Geological Roughness control to tunnel/cave profiles. When the roughness exceeds an explicit configurable threshold, reveal optional procedural formation controls for cave dikes/intrusions or stalactites. Controls include density, clustering, dimensions, taper, orientation, location mask, clearance and deterministic seed. Generation is opt-in, previewable, undoable and must not block the tunnel.

### 6. Open-ended cave/tunnel and perimeter depth-base

A Cave/Tunnel path crossing the landscape edge must become a real open-ended cave/tunnel. Do not cap the path at the landscape bounds, fixed SDF grid or chunk boundary.

The historical export specification already includes an optional four-sided perimeter/depth-base extrusion with editable downward depth/outward extension and PureClayPerimeterDepth material. The missing rule is now explicit: when the tunnel intersects enabled depth-base geometry, subtract the matching aperture through the side/depth closure so the tunnel remains open. If depth base is disabled, leave the exit open and do not add a cap. Export validation must recognise these intentional openings.

### 7. Water preview versus water export

The viewport may show Plane or animated Ocean preview. GLB/glTF export must always use a flat water-level plane at the configured height, with a transparent export-compatible alpha-blended water material/shader, regardless of Ocean preview mode. Do not export preview wave displacement or time-dependent geometry. Keep water separate from terrain, cave and optional perimeter/depth-base components. See docs/OCEAN_MODIFIER_AND_EXPORT.md.

### 8. Required source audit and implementation facts

The current main source has these known gaps:
- RightInspector has separate Surface Material Layers, surface-only Mixer controls, Cave Surface Material Mixer, Cave Colour Layers and Displacement Detail sections. This is legacy UI and must be replaced with the single shared layer window and contextual Mixer.
- types.ts currently stores TextureMixerLayer and CaveColourLayer separately. Add shared layer-management semantics and a migration; preserve domain payloads.
- TerrainDocument.bakePathsToTerrain currently changes heightfield and material weights for road, river, footpath and shoreline together. Refactor into type-specific commands.
- generateStandalonePathMesh currently creates a simple ribbon, not production road/bridge/overhang geometry.
- generateCaveTunnelSdf already reuses SplinePath, but the fixed 49×29×49 SDF prototype and chunk clipping do not guarantee an open tunnel outside the landscape.
- CaveSystem.deriveCaveExportMaps already selects the highest valid SDF surface and combines scalar displacement detail. Reuse this CPU reference and align it with the shared layer model.
- WaterAndExport can build mode-dependent Ocean preview geometry. Export must explicitly construct a flat plane and supported transparent/alpha-blended GLTF material.

### 9. Vegetation is fully active

The prior procedural grass-card deferral is cancelled by the owner's 2026-12-08 confirmation. Implement the transparent PNG grass-blade/tuft and blossom/petal authoring workflow, 1-unit grouped source output, whole-field and manual spray distribution, 10-second default idle grouping, independent collapsible Particle System windows, hide/preview/density, WebGL2 instancing, GLB alternatives with transform jitter only, and export grouping by source vegetation type. No grass-card authoring stage remains deferred.

### 10. Execute and report

Implement all items above as active pending work. Keep browser source as the reference first, add deterministic CPU tests and project migrations, then bring native C++20/D3D11 parity across. Update docs/ACTIVE_TASKS.md, docs/IMPLEMENTATION_STATUS.md, docs/DEBUG_LOG.md, docs/CLIENT_PARITY_MATRIX.md and docs/CONVERSATION_HANDOVER.md as evidence changes. Documentation is not implementation; do not mark any task complete without source and test evidence.

## Highest-priority owner correction — Material Mixer, Manual Paint, Layer Fill and Volcanic Pins (2026-12-08)

**This section overrides every earlier conflicting Material Fill, Displacement Influence Fill, active-layer routing, and Surface/Cave merge instruction in this command.** The controlling coding contract is docs/MATERIAL_MIXER_AND_PAINT_WORKFLOW.md; the separate volcanic system is defined in docs/VOLCANIC_FEATURE_PINS.md.

### Required conceptual split
1. **Manual Paint:** deliberate brush strokes on the selected active layer.
2. **Material Mixer:** a contextual procedural operation that selects gallery textures/PBR packs, auto-tiles and mixes them over the selected active layer, uses Surface slope/elevation/paint-weight/noise or Cave SDF/classification masks, previews live, then applies to that same layer as one undoable update. Mixer is not a layer and not a paint brush.
3. **Layer Fill:** a Photoshop-style per-layer slider controlling how much that layer's grayscale displacement contributes to the one combined final displacement result. 0% = no contribution; 100% = full contribution. It is not a stand-alone Fill brush or bucket.

### Coding injection — prevent the AI from collapsing these concepts
- Model and name each operation separately in serializable types, discriminated edit commands, tool descriptors, inspectors, status banners and help text.
- Manual Paint pointer events may write only the active layer's manual-paint payload.
- Mixer pointer movement may preview/pick the surface, but must never dispatch the ordinary paint-brush command.
- Mixer gallery picks must update the recipe of the actual selected active layer. Never silently target the topmost Surface layer, first array item, stale selection or another domain.
- Apply commits one undoable update to that active layer. Cancel restores the exact pre-preview state. Do not flatten the stack or mutate gallery source files.
- Mixer source entries are records inside the active layer's recipe, not additional user-facing Photoshop layers.
- Surface and Cave share one layer manager but preserve domain, owner IDs, coordinate spaces and payload schemas.
- Surface blend/flatten is Surface-only. Cave blend/flatten is Cave-only and same-Cave-owner only. Reject incompatible operations before mutation.
- Opacity controls visible material/colour coverage. Layer Fill controls grayscale displacement contribution. Layer Blend Mode controls layer compositing. Material Source Mix controls source texture blending inside one layer. Cave Opening Blend controls the cave-mouth transition. Never reuse one property/slider for two meanings.
- All eligible grayscale displacement sources combine into one deterministic final displacement output with documented units, clamping, ordering/normalisation and normal derivation.
- Use deterministic CPU reference fixtures before shader acceleration; make shared tests for Surface/Cave masks, seam suppression, source mixing and displacement aggregation.
- Preserve project migration compatibility: IDs, source texture refs, paint bytes, masks, visibility, locks, opacity, seeds, offsets, rotation, scale variation, Cave owner and displacement payloads.
- Read docs/VOLCANIC_FEATURE_PINS.md: Vent & Hornito Cluster creates 1–3 seed-randomised structures, chooses depth internally with no user depth/material/paint controls and exposes host blend plus seed; Procedural Crater creates exactly one parametric crater per pin. Both snap to Surface/Cave, remain editable/repositionable and merge only in export output.
- Cave–Landscape Opening Blend is a separate non-destructive geometry/material transition. Preserve source SDF and terrain; never merge layer domains or approximate the blend with a simple blur.

### Implementation sequence and gates
1. Audit current browser source and report existing behavior separately from missing behavior.
2. Define/migrate shared layer and Mixer recipe types before replacing the UI.
3. Implement exact active-layer target resolution and domain/owner safety.
4. Separate Manual Paint and Mixer panels, commands and input routing.
5. Implement deterministic auto-tiling, source mixing, masks and live preview/Apply/Cancel for Surface, then Cave.
6. Implement Opacity, Layer Fill, Layer Blend Mode, compatible flattening and the single combined displacement result.
7. Implement Cave–Landscape Opening Blend and the two volcanic pin types.
8. Add automated tests, migration fixtures and browser visual interaction checks; then implement native parity against shared fixtures.

Do not declare completion from documentation, static source presence or shader code alone. Report the exact source files, tests, build results, migration fixture results and visual/device gaps. Native Windows remains pending until its own source and Windows build/test evidence exist.


## Owner execution order update — 2026-12-10

For the active repair batch, finish the browser implementation first (paint/layer workflow, protected Cave base, docker opacity, FPV DOF/cloud edge and shelf/layout review). Then continue native Windows development to feature parity. Do not start Windows build testing or GitHub Actions checks before the native Windows implementation stage is complete. Do not claim a build/test pass for source changes that have not been checked. The owner will supply vegetation GLB assets separately; leave those source slots ready and do not invent replacement GLBs.


### Selected path overlay and floating Depth control — owner-approved 2026-12-10
- When the user clicks/selects any Road, River, Footpath, Shoreline, Bridge or Cave/Tunnel path, reveal its Bezier curve, control points and editable in/out tangent handles in the viewport.
- Show a compact floating Depth slider anchored near that selected path. Keep it clamped inside the viewport; show numeric value and metres; update the selected path only; preview live and commit one undoable edit.
- Use type-aware semantics: River channel depth; Cave/Tunnel depth or vertical centre offset; Road/Footpath/Bridge/Shoreline deck/path elevation offset. Do not apply a global depth value or create a second path editor.
- Keep the source spline and Bezier handles serialised, undoable and stable across save/reopen. Deselecting hides the overlay and slider only.
- Add deterministic tests for per-path isolation, type-specific value mapping, undo/redo and save/reopen. Add browser/native parity fixtures before declaring the path interaction complete.


### Native path editor source progress — 2026-12-10
The first native path-editor source slice is now committed: shared six-kind path records, Bezier handles, undoable path/depth edits, selected-curve overlay, tangent handles/dragging, and floating type-aware Depth slider. Cave tunnel meshing uses those Bezier handles. Continue by adding selected control-point editing and a path-specific, non-destructive SDF rebuild lifecycle; then complete native project persistence and full browser/native path parity. Do not run build, CTest, Windows Actions or runtime checks until the native implementation stage is complete, as directed by the owner.
