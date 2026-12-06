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

