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
