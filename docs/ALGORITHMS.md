# Terrain algorithms and implementation notes

**Status:** Recommended algorithms; each needs tests and profiling before production use.

## 1. Heightfield sculpting

Represent a brush stroke as a sequence of points in world/grid coordinates with radius, strength, falloff curve, target height where relevant, and tool identifier.

For each affected sample p:

- Compute distance d from the sample to the closest point or swept stroke segment.
- Compute normalised radius u = clamp(d / radius, 0, 1).
- Evaluate a falloff function F(u).
- Multiply by strength, pressure, and per-sample mask weight.
- Apply the tool-specific operation.

Use a swept brush or resampled stroke path so fast pointer motion does not create gaps. Resample by a fraction of brush radius and cap the number of samples per frame.

### Raise / lower

    Hnew = Hold + direction * strength * F(u) * dt_or_sample_weight

For a discrete stroke, do not make the result depend on frame rate. Accumulate from resampled path distance or use a fixed stroke sampling interval.

### Flatten

Interpolate toward a captured or sampled target height:

    Hnew = lerp(Hold, targetHeight, clamp(strength * F(u), 0, 1))

Make target capture behaviour explicit: first click, initial stroke sample, or a fixed user-entered numeric target.

### Smooth

Use a stable neighbourhood average or separable blur on a copy of the affected region. Never read and write the same sample neighbourhood in-place without a mathematically defined update order. Preserve tile halos so smoothing across tile edges matches a single continuous grid.

### Terrace

Map height to steps with configurable step height, terrace offset, and smooth transition width. Provide a preview and prevent division by zero when step height approaches zero.

### Noise and stamps

Support deterministic seeds. A noise stroke must be reproducible for undo, redo, save/load, and cross-backend comparison. Use fractal noise and optional domain warping for shape variation; do not regenerate different values on every frame.

## 2. Masks and analysis maps

Provide masks as a composable set of scalar fields, each with an explicit source and revision:

- Height range.
- Slope from height derivatives.
- Curvature.
- Aspect/orientation.
- Noise.
- Painted mask.
- Distance to spline/path.
- Flow accumulation or moisture estimate.

Combine masks through documented operations such as multiply, min/max, add-clamped, and remap. Keep mask preview visible to the user. The same mask semantics must be used by brushes, material painting, and scatter rules.

For slope, estimate the gradient using central differences where both neighbours are available. Fall back to one-sided differences at document boundaries. Use world sample spacing in the derivative calculation.

## 3. Erosion simulation

### Thermal erosion

Move material from steep local slopes to lower neighbours when the height difference exceeds a talus threshold. Use conservative mass transfer: material removed from one cell must be added to destination cells, subject to a defined boundary policy.

### Hydraulic erosion

Model the interacting fields:

- Terrain height.
- Water depth.
- Sediment concentration or carried sediment.
- Flow flux between neighbouring cells.

A stable simulation separates rain/input, water flow, capacity estimation, erosion/deposition, and evaporation. Use fixed simulation steps and bounded parameters. Track mass error and expose iteration count and resolution in the UI.

Do not run an unbounded simulation on the main thread. Provide low-resolution preview, cancellation, progress, and a final bake into an editable layer.

## 4. Chunk LOD and seam handling

A quadtree is a reasonable first candidate because it supports variable density by distance and view importance. A clipmap may be preferable for very large, mostly continuous heightfields. Prototype before selecting.

A chunk needs a stable LOD state and edge transition representation. Neighbouring chunks must agree on shared boundaries. Use:

- Fixed index-buffer variants for edge combinations, or
- Geomorphing with common edge sample positions, or
- A temporary skirt strategy while a robust stitching method is being built.

Skirts hide cracks but do not fix mismatched surface data; they should not be the final correctness mechanism.

Use conservative bounds and frustum culling. Keep collision/selection geometry separate from high-frequency render detail.

## 5. Volumetric terrain and SDF

Define a signed distance function consistently: negative inside solid, positive in empty space, zero at the surface. Document units and sign in the file format and shader interfaces.

Chunk the scalar volume, including ghost samples around borders. A brush updates only chunks intersecting its support region and marks affected mesh caches dirty.

### Surface Nets

Start with Surface Nets for a practical first implementation. Identify active cells whose corner values cross the isosurface, estimate edge intersections, place one representative vertex per active cell, then connect neighbouring active-cell vertices around sign-changing grid edges.

Advantages: comparatively simple, compact output, and vertices can move within cells to produce useful quad layouts. Risks: topology and non-manifold cases, plus seam coordination between volume chunks.

### Dual Contouring

Use Dual Contouring when sharp features are required. For each sign-changing grid edge, estimate a surface intersection p and normal n. For an active cell, solve the Quadratic Error Function:

    E(x) = sum_i (n_i dot (x - p_i))^2

This can be written as a least-squares system. Use a stable solver such as QR or SVD, regularise near-singular systems, and clamp or otherwise constrain solutions to cell bounds. Test nearly parallel planes, sharp corners, thin surfaces, and cells containing multiple surface sheets.

Do not start with adaptive octrees. First make fixed-resolution chunk boundaries, material assignment, and mesh validity reliable.

## 6. Spline-driven features

Represent roads, rivers, retaining walls, and bridge guides as sampled curves with width, falloff, elevation policy, and material assignment.

For a terrain heightfield, project each affected sample to the nearest spline segment and derive its distance, longitudinal coordinate, and local tangent. Use these values for cross-section profiles, shoulders, bank slopes, and material masks.

Do not use a simple heightfield-only road operation to claim that a hollow tunnel or arch has been created. Structures that cross a void require mesh or volumetric operations.

## 7. Scattering

Scattering should be deterministic and mask-driven.

- Seed candidates in tile-local coordinates using stable tile and layer identifiers.
- Reject candidates based on density, slope, height range, painted masks, and distance rules.
- Derive orientation from surface normal plus controlled random yaw.
- Store stable instance IDs so editing one tile does not reshuffle the whole world.
- Use GPU instancing for rendering and spatial bins for selection/culling.
- Support density preview before committing expensive placement.

Keep source asset references and per-instance overrides. Do not duplicate large source meshes for every placement.

## 8. Triplanar materials

For world position P and world normal N, sample the material texture along three orthogonal projections. Compute non-negative axis weights from abs(N), raise them by a sharpness parameter, then normalise the weights by their sum.

Albedo blending is straightforward. Normal maps need projection-aware axis orientation; naive tangent-space blending can flip detail on walls. Whiteout blending is the recommended first baseline. Validate it with a sphere, vertical wall, underside, and mirrored-facing surface.

Three projections cost more texture work than a conventional UV sample. Add distance-based material simplification and texture resolution tiers only after profiling.

## 9. Deterministic test fixtures

Create a compact fixture set shared by native and browser implementations:

- Single isolated raise/lower stroke.
- Flatten target over a tilted plane.
- Smooth stroke crossing a tile edge.
- Brush with non-linear falloff and a painted mask.
- Stroke interrupted and resumed.
- SDF sphere, plane, sharp box, and tunnel intersection.
- Triplanar sphere with a direction-coded normal map.
- Scatter seed stability across save/load and tile streaming.

Test numeric tolerance, topology, seams, and output hashes where exact determinism is expected. GPU floating-point paths may require a documented tolerance rather than bit-identical output.


## 10. Alpha-textured brush influence

Brush influence is the product of the radial falloff and an optional grayscale image sample:

    influence = radialFalloff(distance / radius) * alphaMask(u, v) * terrainSelectionMask

- Decode the source image to linear grayscale and multiply by its alpha channel.
- In **stamp** mode, map the image once across the brush footprint.
- In **tile** mode, repeat the pattern across the stroke using a stable stroke origin so neighbouring pointer samples do not restart the texture.
- Apply rotation before sampling and support optional inversion.
- The same alpha influence must be used by heightfield sculpting, material-weight painting, volumetric SDF brushes, scatter painting, and scatter erasing.
- Height/slope selection limits are applicable to heightfield, material, and scatter operations. They are not silently interpreted as volumetric SDF constraints.
- The selected mask is an editor brush setting; it must not be baked into the source terrain data as a hidden renderer-only change.

Image assets are indexed from predefined folders by `scripts/generate-asset-manifest.mjs`. The browser fetches the generated `/assets/asset-manifest.json`; static hosting does not guarantee directory-listing support. `npm run dev` and `npm run build` regenerate the index.

## 11. Texture-driven displacement and bump detail

PBR material colour uses world-space triplanar projections, blended by absolute world-normal components. A user-selected grayscale height map can be used in two distinct ways:

1. **Live displacement preview:** sample the height field in the terrain vertex shader and offset terrain vertices around the neutral midpoint (0.5). This is a GPU preview and does not modify the authoritative document samples.
2. **Bump preview:** use local height variation to perturb shading normals. The current browser implementation is a lightweight derivative-based preview, not a full tangent-space normal-map pipeline.
3. **Bake displacement:** sample the grayscale height map over the document grid, apply `(sample - 0.5) * scale`, clamp to the valid elevation range, and commit before/after height samples to the undo history.

The authoritative baked result is the edited heightfield. Shader textures and preview settings are derived resources and must be recoverable from project asset references before they can be treated as portable project state.


## 10. Stroke continuity and scatter masks

For repeating brush tiles, sample texture coordinates relative to a stroke's initial anchor rather than re-centering the tile at every pointer event. This prevents visible pattern resets as a stroke is segmented into many updates. Stamp masks remain centred on the closest point of the swept stroke segment. Scatter paint uses the mask as an acceptance probability; scatter erase uses the same mask as a removal probability. On pointer cancellation, close the active edit stroke and commit its accumulated undo delta exactly as on pointer release.


## 12. Layered PBR texture mixer and deterministic variation

Implement the mixer as a deterministic CPU reference before shader code. A material layer references aligned albedo, normal, roughness, height and optional AO maps; its mask, opacity, world scale, triplanar sharpness, blend mode, height influence, randomisation settings and seed are document data.

For normal weighted blending, compute raw influence `q_i = max(0, opacity_i * mask_i)`, then normalise `w_i = q_i / sum(q)`. If the sum is near zero, use the base material. Blend albedo in linear light, scalar maps by weighted scalar blend, and decoded normal vectors with a documented Whiteout or RNM operation followed by renormalisation. Never average encoded normal RGB as ordinary colour.

For height-biased blending, compute `h_i = sampledHeight_i * heightInfluence_i + heightBias_i`, find `h_max`, and form `q_i = opacity_i * mask_i * smoothstep(h_max - transitionWidth, h_max, h_i)`. Normalise with epsilon/fallback handling. Expose transition width, height influence and contrast.

Mask values are remapped with explicit low/high bounds and contrast before composition. Sources include painted mask, brush alpha, elevation, slope, curvature, noise, moisture and distance-to-path. Composition operations include multiply, min, max, add-clamped, replace and invert. Keep mask preview visible and CPU semantics common to both clients.

For anti-tiling randomisation, partition world space into texture cells; hash integer cell coordinates with a persistent per-layer seed; derive stable translation, rotation and scale jitter; sample transformed coordinates and smoothly blend neighbouring cell contributions. Randomisation must be identical across frames and deterministic after save/reload. A randomise-seed action changes the stored seed as an undoable material-setting edit. Per-stroke brush jitter uses a separate stroke seed and must replay identically on undo/redo.

See `docs/TEXTURE_LIBRARY_AND_MIXER.md` for map conventions, generation requirements, asset structure, controls and fixtures.
