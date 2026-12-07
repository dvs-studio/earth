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


### DBG-0009 — Procedural grass-card main editor and templating technology
- Historical request exists, but owner clarification identifies missing decisions for the main editor workflow and the underlying card-template authoring/generation technology.
- Earlier blade/atlas controls remain provisional notes only; they are not an approved editor/template contract.
- Status: DEFERRED / ON HOLD — wait for owner input. Do not implement, prototype or let this block other vegetation/scatter and Landscaper 3D tasks.

### DBG-0010 — Tool shelf scale and contextual N-panel interaction
- Required: 65% visual tool button/icon/font scale with minimum 44px touch target; double tap opens tool-specific right flyout; left N-panel split into upper asset/brush presets and lower sample projects.
- Status: Open.

### DBG-0011 — Texture bucket and pixel-region export selection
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

### DBG-0017 — Separate cave colour layers, displacement detail and Sand-to-Clay base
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



### DBG-0022 — Current task queue after grass-card deferral
- Grass-card main editor and template technology are deferred pending owner specification.
- All other existing outstanding tasks remain active; no other task is paused by this decision.
- Keep the roadmap, AI Studio execution command, implementation status and parity matrix aligned. Do not report any pending feature as implemented without source/test evidence.
