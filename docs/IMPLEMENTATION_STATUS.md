# Landscaper 3D — implementation status

**Updated:** 2026-12-05  
**Repository:** `dvs-studio/earth`  
**Status:** Browser application prototype; changes pushed to `main`; hosted build verification pending.

## Archive comparison

| Snapshot | Assessment | Decision |
|---|---|---|
| `earth-dec-4-2026-9-06-40-pm.zip` (6:06 pm) | Clearer `TerrainViewportController`, separate `TerrainDocument`, `SurfaceNets`, IndexedDB autosave/recovery, and independent panel toggles. | Retained as the GitHub baseline. |
| `earth-dec-4-2026-9-09-33-pm.zip` (6:09 pm) | More compact/integrated application; useful height/slope masks, isometric camera, editable path profile controls, a 16-bit heightmap exporter, and extra procedural/scene modules. | Height/slope masks, isometric preset, path profiles, and 16-bit exporter integrated into the retained architecture. Existing B exporter/controller/SDF implementations were kept where they already cover A's functionality. |

## Upgrade ledger

| Area | Current result | Verification |
|---|---|---|
| Brush alpha texture | Grayscale mask sampler; radial falloff multiplied by image alpha; stamp/tile, rotation, repeat, inversion. | Standalone runtime checks passed for centre sample, stamp bounds, inversion, repeat tiling and height/slope filtering; full viewport strokes still need browser testing. |
| Brush coverage | Shared for terrain height, material weights, volumetric SDF, scatter paint and erase. | Implemented in source; needs brush stroke fixture tests. |
| Terrain constraints | Optional min/max slope and elevation filters for terrain/material/scatter operations. | Implemented in source; needs edge-case tests. |
| Asset folders | `public/assets/brush-masks`, `brush-tiles`, `textures`, `height-maps`. Contains original SVG starter assets. | Files present. |
| Asset index | `scripts/generate-asset-manifest.mjs`; generated JSON fetched by browser from `/assets/asset-manifest.json`. | Node generator executed successfully; 12 assets indexed. |
| Asset gallery | Category tabs, previews, loading/empty/error handling, select action. | Implemented in source; needs browser smoke test. |
| PBR colour | User-selected texture projected in world-space triplanar mode and weighted by the active material channel. | Implemented as shader preview; needs shader compile/runtime inspection. |
| Height/bump | Height texture drives live terrain vertex displacement and approximate derivative-based bump detail. | Implemented as shader preview; normals/artifacts need visual review. |
| Bake displacement | Commits `(heightSample - 0.5) * scale` to editable height samples and an undo history command. | Implemented in source; needs undo/redo test. |
| Workspace layout | Tool shelf below top bar as horizontal scroll shelf; independent left shelf/right inspector triggers preserved. | Implemented in source; needs responsive layout review. |
| Spline editing | Select a path and adjust width, shoulder/bank, and elevation/depth offset from the inspector; point drawing and profile edits enter the undo history. | Implemented in source; needs interaction/undo validation. |
| Scatter library | Retains pine, oak and rock instances and adds the meadow-shrub variant from the newer snapshot; mask/terrain constraints influence scatter placement and erasing. | Implemented in source; needs interaction and deterministic-seed review. |
| Heightmap export | Added true 16-bit grayscale PNG export plus scale/origin/elevation metadata sidecar. | Generated from a synthetic terrain field and decoded with Pillow as 129×129 16-bit grayscale, with 0–65535 extrema and matching sidecar metadata; browser download still needs testing. |
| Touch and views | Larger touch targets, viewport touch-action setup, phone camera presets including isometric. | Implemented in source; requires device/browser testing. |
| Persistence of external assets | URLs and in-memory image buffers are not yet a fully portable project asset contract. | Follow-up required. |

## Asset folder contract

- `public/assets/brush-masks/`: grayscale alpha masks for single brush stamps.
- `public/assets/brush-tiles/`: grayscale repeating patterns for texture-like detail strokes.
- `public/assets/textures/`: colour/albedo textures for material layer projection.
- `public/assets/height-maps/`: grayscale images used for relief preview and bake.

Static hosting is not assumed to provide directory listing. Run `npm run assets:scan` to regenerate the JSON file. `predev` and `prebuild` run the scan automatically. Browser code fetches `/assets/asset-manifest.json`.

## Build and verification limits

`npm install --offline` could not complete because required packages were absent from the local npm cache, and a regular install timed out in this environment. TypeScript transpilation parsed all 15 TS/TSX files with zero syntax diagnostics. A global `tsc` run had no non-dependency diagnostics after filtering errors caused by missing React/Three.js packages, but this is not a full semantic type-check. The Vite build and real browser validation are not yet confirmed. Do not claim those checks passed. CI should run the normal install, build and lint commands before this integration is considered verified.

## Next work

1. Confirm `npm ci`/`npm install`, TypeScript checks, Vite build and the GitHub Actions result.
2. Run browser tests for stamp and tiled masks on long/curved strokes, material weights summing to one, SDF mask behavior, and scatter selection.
3. Test displacement preview, normal quality, bake, undo, redo, save/reopen and GLB output.
4. Persist portable material/height/mask asset references and relevant brush settings in a versioned project manifest.
5. Repeat the 16-bit PNG decoder/metadata check using a real project terrain and in-browser download path.
6. Review screenshots at phone, tablet, desktop and ultrawide dimensions; verify touch gestures on at least one touch device.


## GitHub integration record

- Commit: [`e50989a6f598f9256fc34dbf00f3b25e11951eca`](https://github.com/dvs-studio/earth/commit/e50989a6f598f9256fc34dbf00f3b25e11951eca)
- Browser validation: [GitHub Actions run 47474294639](https://github.com/dvs-studio/earth/actions/runs/47474294639) was queued when recorded. Its final conclusion must be checked before considering the Vite build verified.
