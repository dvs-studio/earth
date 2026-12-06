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
- Expected: distinct non-overlapping control zones, all panel triggers reachable, no control clipped or occluded, touch targets approximately 44×44 CSS px, safe-area-aware mobile placement.
- Actual: exact overlapping pairs and viewport sizes have not yet been captured; do not invent a root cause.
- Initial mitigation applied: the wide centred overlay/camera strip now waits until the `lg` breakpoint (1024px) instead of appearing at `md` (768px); the compact camera strip remains available below 1024px; the transient status banner is raised above the compact camera strip and respects the bottom safe-area inset.
- Next action: inspect screenshots and DOM bounds at every required width/orientation and with panels/overlays open; identify any remaining overlapping pairs, fix layout ownership/zone allocation rather than shrinking controls, capture before/after screenshots, and record exact test results here.
