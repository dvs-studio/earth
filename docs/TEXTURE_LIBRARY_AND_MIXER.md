# Texture library, PBR mixer and deterministic randomisation

**Status:** Owner-approved design contract; implementation pending.
**Asset source:** `public/assets/`. **Native package:** `Assets/` with identical relative paths.

## 1. Asset library

```
public/assets/
  asset-manifest.json
  brush-masks/       # single alpha stamps, white = full influence
  brush-tiles/       # seamless grayscale repeated detail
  textures/
    alpine-rock/
      albedo.png
      normal.png
      roughness.png
      height.png
      ao.png           # optional
  height-maps/
  provenance/
    generation-log.json
```

Update `scripts/generate-asset-manifest.mjs` to recursively discover supported raster assets and group texture maps into one material pack. Manifest v2 includes stable ID, display name, kind, relative path, browser URL, map-set membership, dimensions, bit depth, tileability and provenance. Retain a v1 reader while migrating. Gallery shows one thumbnail per material pack, not a separate entry for each map. Browser fetches `/assets/asset-manifest.json`; Windows reads the packaged manifest. No runtime directory listing.

## 2. Model 2.1 generation assignment

Use image-generation model/version **2.1** exactly. Record provider/model ID, date, prompt, output dimensions and post-processing in `provenance/generation-log.json`. If unavailable, stop and report; do not silently substitute.

Generate minimum 8 PBR map sets, 12 grayscale alpha brush stamps, 8 seamless grayscale brush tiles and 4 grayscale height maps. See the native implementation plan for the detailed categories and image constraints.

Material maps must be aligned and share dimensions: albedo, normal, roughness, height and optional AO. Choose and document one tangent-space normal convention. If secondary maps are derived with image processing, record the method and mark them as derived.

Brush stamp semantics: white = full brush influence, black = no influence, grey = partial. Use centred 512/1024 8-bit grayscale PNG. Brush tiles are seamless in both axes. Height maps should be grayscale, preferably 16-bit. Keep existing SVG placeholders until replacements pass validation.

## 3. Asset validation

Check file integrity, dimensions, bit depth, grayscale histograms, map alignment and normal orientation. Preview seamless textures in a 3×3 repetition grid and inspect all edges/corners. Reject seams, labels, watermarks, borders, baked shadows/highlights, perspective, malformed maps and near-duplicates. Record validation in provenance.

## 4. Material layer data

Each material layer stores stable material-pack ID, map references, world scale, triplanar sharpness, opacity, enable/solo, mask source/remap/composition, blend mode, height influence/transition, randomisation parameters and persistent seed. Project files store relative asset references and settings, never GPU handles or absolute paths. Missing maps produce explicit fallback warnings.

## 5. Mask composition

Each mask is in [0,1]. Remap with explicit low/high values:
`r = clamp((m - low) / max(high - low, epsilon), 0, 1)`
then apply smooth transition and positive contrast. Sources: painted mask, alpha brush, height, slope, curvature, noise, moisture and distance-to-path. Operations: multiply, min, max, add-clamped, replace, invert. Preview and CPU semantics must match both clients.

## 6. Texture mixer algorithm

Implement deterministic CPU reference first, then HLSL and browser shader paths.

### Normal weighted blend
For layer i:
`q_i = max(0, opacity_i * mask_i)`
`w_i = q_i / sum(q_j)`
If the sum is near zero, use the base material. Blend albedo in linear light. Blend roughness, metallic, AO and height as scalar channels with documented meanings. Do not normalise gamma-encoded sRGB values.

### Height-biased blend
`h_i = sampledHeight_i * heightInfluence_i + heightBias_i`
`h_max = max(h_i)`
`q_i = opacity_i * mask_i * smoothstep(h_max - transitionWidth, h_max, h_i)`
Normalise q with epsilon/fallback handling. Expose transition width, height influence and contrast.

### Map-specific blending
- Albedo: linear-light weighted blend, then encode for display.
- Roughness/metallic/AO: weighted scalar blend.
- Height: weighted or height-biased blend.
- Normals: decode to signed vectors, combine with Whiteout or RNM, then renormalise. Never average encoded RGB normals as ordinary colours.
- Triplanar: evaluate X/Y/Z projections using absolute world-normal components raised to a sharpness exponent, then blend. Projection scale is independent of terrain displacement scale.

## 7. Deterministic randomisation

Partition world space into texture cells based on material world scale. Hash integer cell coordinates with a persistent layer seed. Derive stable translation, quarter-turn or bounded arbitrary rotation, and scale variation. Sample transformed local coordinates and smoothly blend neighbouring cell contributions to avoid hard cell borders. Results must remain stable across frames, reloads, CPU/GPU backends and clients.

Expose amount, rotation variation, scale variation, offset jitter and seed. Include lock-seed and randomise-seed actions. Changing seed is an undoable material-setting edit; never regenerate it each frame.

Brush stamp/tile randomisation is separate: optional per-stroke seed, rotation/size/spacing/opacity jitter, deterministic sampling along the stroke, and exact replay after undo/redo/reload.

## 8. UI controls

Use a simple material layer stack, not a node graph. Each row shows material thumbnail and map completeness. Expose blend mode, mask source/preview, opacity, texture scale, height influence, randomisation, seed, enable/solo/reorder/duplicate/remove. Keep advanced remap, triplanar sharpness and map controls collapsible. Match names, ranges and defaults across clients.

## 9. Shared test fixtures

Test two-layer weighted blend, height-biased blend, normal orientation under known lighting, triplanar projection on horizontal/vertical/diagonal faces, fixed-seed cell hashing, seamless tile sampling and brush-randomisation replay. Compare CPU reference with browser and D3D11 within documented tolerances.
