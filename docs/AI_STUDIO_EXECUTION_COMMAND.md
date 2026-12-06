# AI Studio execution command — Landscaper 3D

**Owner-authorised task:** reconcile the recovered browser prototype, complete the shared asset gallery with generated Nano Banana 2.1 assets, and implement the native Windows client in parity with the browser.

> Execute this task in the existing `dvs-studio/earth` repository on `main`. Do not create a replacement repository, do not move the browser source out of `src/`, and do not create routine temporary branches. Preserve user work and make small, buildable commits.

## Mandatory reading order

1. `AGENTS.md`
2. `GEMINI.md`
3. `README.md`
4. `docs/CONVERSATION_HANDOVER.md`
5. `docs/IMPLEMENTATION_STATUS.md`
6. `docs/CLIENT_PARITY_MATRIX.md`
7. `docs/DEBUG_LOG.md`
8. `docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md`
9. `docs/TEXTURE_LIBRARY_AND_MIXER.md`
10. `docs/UI_UX_DESIGN.md`
11. The matching skill files under `.agents/skills/`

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

### Procedural grass-card generator — historical scope

Historical conversation notes explicitly request a **procedural grass-card texture generator** for Landscaper 3D, but the recovered earlier notes do not contain a complete technical specification or confirmed parameter list. Do not claim it was already fully designed or implemented. Treat this as outstanding and implement an editable deterministic generator:
- Generate families of grass/foliage card textures from procedural blade silhouettes, clump composition and controlled variation; transparent RGBA/albedo-alpha output suitable for crossed/billboard vegetation cards.
- Controls: blade count/density, height/width distribution, lean, curvature, clump radius, colour gradient/season palette, edge softness, alpha threshold, random seed and output resolution.
- Support single-card atlas, multiple-variation/atlas sheets and seamless ground-cover tile output as distinct targets. Do not confuse grass-card atlases with seamless brush tiles.
- Preview a single card, crossed-card cluster and terrain scatter; inspect alpha against light/dark backgrounds.
- Deterministic seeds, transparent edges, no baked scene shadows/background, mip-safe padding/dilation. Optional normal/roughness maps only when valid.
- Integrate with shared manifest-driven asset gallery and grass scatter source selection. Record provenance and generation parameters.
- Optimise with instancing, distance LOD, billboard cross-fade and density budgets.
This is a proposed completion specification, not evidence that the original conversations already detailed every control.

### Tools shelf, contextual N-panel and left asset/sample browser

- Reduce visual size of every horizontal tool-shelf button, icon and font to **65% of current visual scale**. Keep touch hit targets at least 44×44 CSS px; reduce internal glyph/padding, not the accessible hit area.
- Single tap/click selects normally. **Double tap/double click** opens the right-side N-panel flyout directly at that tool's controls. It must not activate another tool or conflict with touch long-press help; use a touch-safe double-tap recogniser with timing/distance threshold.
- Right flyout is contextual, opens at the relevant tool section, preserves useful scroll position, and has close/pin controls.
- Divide left N-panel into two stacked regions:
  1. Upper: select active 3D asset/model or brush preset. Available brush controls/presets adapt to the asset/tool combination (terrain, texture, SDF, scatter).
  2. Lower: preset sample/example projects with thumbnail, description and load action. Loading must offer save/discard/cancel for unsaved work; never silently overwrite.
- Keep regions independently scrollable/collapsible and responsive. Prevent overlap with viewport controls and the opposite N-panel.

### Texture Fill Bucket and pixel selection/export

- Add a dedicated **Texture Fill Bucket** for material/texture painting. Fill a chosen contiguous region or the whole selected target with the selected material/texture, respecting UV/texture boundaries, optional tolerance, mask/alpha, selection and material-layer rules. Include contiguous/global modes, tolerance, fill opacity and replace/merge behaviour.
- This is distinct from existing material-channel fill; do not assume existing channel fill already provides UV/pixel-aware texture-bucket behaviour.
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
