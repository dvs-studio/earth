# Cave and Tunnel Workflow — Landscaper 3D

**Status:** Owner-requested design and implementation specification, 2026-12-07. This document does not claim the complete workflow is implemented.

## 1. What exists in the browser prototype today

The current browser source already has a volumetric workspace and a small SDF prototype:

- The terrain document stores an SDF array with dimensions 49 × 29 × 49, voxel spacing 1 metre and origin (-24, -4, -24). This is a fixed prototype volume, not an indefinitely scalable cave volume.
- Volumetric brush operations include Add Solid SDF, Carve Cave / Void and Smooth Volume. The SDF sign convention is negative inside solid, positive in empty space and zero at the surface.
- The document has a Generate Volumetric Stone Arch operation. It constructs an organic stone arch with a passable tunnel-like opening below it, using a procedural noise term.
- The viewport rebuilds a mesh from the SDF zero isosurface using the deterministic Surface Nets implementation.
- The path shelf currently exposes road and river splines. The present path bake changes heightfield elevations and material weights; it does not create an SDF tunnel.

This is a usable starting point for volumetric experiments, but not a complete cave design system. In particular, the prototype does not yet provide a general New Cave dialog, a cave-owned surface mixer, a colour texturing stack with substrate, displacement-detail painting, export map derivation or a path-driven tunnel builder.

## 2. How the cave representation works

An SDF stores a signed distance value at each 3D sample. The sign tells the mesher which samples are solid and which are empty. A brush or procedural generator changes those scalar values; Surface Nets then examines neighbouring sample cells, locates where the field crosses zero, places surface vertices and connects them into a mesh.

For a carve operation, the tool combines the current solid field with a negative-space shape so the empty region is cut out of the solid. For add-solid, it unions a solid shape into the field. Smooth-SDF relaxes neighbouring values to soften rough transitions. These operations change the underlying volume, not just the visible triangle mesh.

The current prototype's fixed grid is small. The production cave system must use chunked SDF storage, ghost samples at chunk boundaries, local dirty-chunk rebuilds and consistent voxel spacing so long tunnels, branches and large rooms do not stop at the prototype bounds or develop visible seams.

## 3. New Cave dialog

The New Cave dialog owns the initial cave setup:
- Name and optional location/anchor in the terrain project.
- Template: natural chamber, tunnel, chamber plus tunnel, arch/overhang study, or empty SDF volume.
- Initial bounds/extent and voxel-quality preset.
- Optional entrance count/placement where the chosen template supports it.
- Initial material packs and material distribution settings.
- Cave-specific random seed, reroll and lock.
- Material Mixer enabled by default.

The random seed is generated once when the cave is created and then saved. It creates a unique, reproducible starting distribution of the cave's material masks and micro-variation. It must not silently randomise the cave's geometry. A separate explicit shape-generation option may be considered later, but must not be coupled to the material seed.

## 4. Cave Surface Material Mixer

The mixer assigns material sources to semantic cave surface regions. It is not the Texturing Layer stack.

Target classes:
1. Floor.
2. Side wall.
3. Ceiling/roof.
4. Overhang underside.
5. Entrance/rim.
6. Tunnel interior.
7. Exterior rock.

Automatic classification combines:
- Surface normal relative to world-up.
- Local curvature/overhang information.
- Distance to entrances and tunnel centreline.
- Cave-region membership.

Provide a direct viewport pick override so the user can select the exact side or overhang face to fill, even when automatic classification is ambiguous. A target may have multiple enabled material sources and a blend mask. Keep every assignment editable and cave-owned. Test that overhang undersides are not accidentally treated as ordinary floors or exterior top surfaces.

## 5. Colour texturing and Sand-to-Clay substrate

The Texturing Layer stack stores colour paint and alpha/coverage. It supports add, reorder, opacity, visibility, merge and delete with undo. It is conceptually separate from the cave Material Mixer.

At the bottom, place a procedural Sand-to-Clay substrate. A cloud/noise mask spatially blends sand and clay:
- 0.0 = pure sand.
- 1.0 = pure clay.
- Intermediate values = a continuous mixture.
- A simple randomisation amount and persistent seed vary the spatial pattern without changing the meaning of either endpoint.

Painted colour layers cover the substrate according to their composited alpha. If all visible paint layers have zero alpha at a texel, the substrate is revealed. The actual cave surface must not show a transparency checkerboard in this case. A checkerboard can exist only as an optional editor diagnostic overlay.

Colour-layer merge/delete affects only the colour stack. It must preserve the cave Material Mixer, substrate configuration and displacement-detail layer.

## 6. Procedural displacement-detail influence

Add a separate scalar displacement-detail layer immediately below the colour texturing stack and above the Sand-to-Clay base. It has its own visibility toggle and starts hidden.

The layer stores signed or normalised influence, not RGB colour. A paint stroke increases the existing influence; an erase/reduce stroke decreases it. The increment is modulated by brush strength, radial falloff, alpha mask and relevant opacity. Clamp values and preserve the source field for undo/redo. Its eye toggles its viewport overlay/relief preview, not whether the data exists.

Do not use this detail layer to replace the main SDF shape. It is a fine-detail channel that can be combined during an explicit texture-map export.

## 7. Cave texture export

Before baking, show:
- the merged colour composite;
- the SDF-derived height influence;
- the displacement-detail influence;
- the combined height result;
- a normal-lit preview.

The user can adjust an SDF-height contribution slider and, where useful, a separate detail-strength slider. The preview must update live. Resolve the strongest/highest-priority SDF height influence per texel deterministically if multiple SDF sources overlap.

On bake:
- RGB/albedo = visible colour layers composited over Sand-to-Clay.
- Combined height = neutral/base height plus the selected SDF-derived contribution and painted displacement-detail contribution, clamped and documented.
- Normal = tangent-space normal derived from finite differences of the combined height; declare the convention.
- Roughness, specular and metallic = independent grayscale maps derived from merged RGB multiplied by merged paint influence/coverage, then mapped through explicit channel/luminance and remap settings. Label these as derived estimates, not scanned physical measurements.
- Retain separate maps and provide any required packed format for the target exporter.
- Preserve original editable layers and cave data by default. A separate explicit destructive flatten command, if ever offered, must be confirmed and undoable.

The live photorealistic appearance must not be made dependent on imported normal, roughness, metallic or specular maps. The export pipeline derives optional maps from the cave's own data.

## 8. Cave Tunnel path workflow

Add Cave Tunnel as a distinct path type, not a road style. The user draws a 3D centreline through the landscape and edits its points and profile.

Required controls:
- 3D control point placement, move, insert, delete, duplicate, reverse and smooth.
- Width and height, per-point profile variation, circular/elliptical/arched/rounded cross-section.
- Roof curvature, floor shape, roll where useful, entrance portal/rim profile and grade/slope constraints.
- Optional chamber expansion at selected points.
- Live tunnel-envelope and terrain-intersection preview.
- Rebuild, commit, disable and remove operations.

Generation algorithm:
1. Resample the spline by arc length so spacing is stable through bends.
2. Compute a stable local frame along the path; avoid sudden frame flips at nearly parallel tangents.
3. Interpolate cross-section dimensions and shape along the path.
4. Evaluate the swept cross-section as a continuous signed-distance void field.
5. Subtract the swept void from the existing solid SDF using the agreed sign convention.
6. Blend junctions/chambers smoothly and detect or warn about self-intersections.
7. Mark only affected volume chunks dirty, rebuild Surface Nets in those chunks and stitch borders using ghost samples.
8. Retain the source spline and settings so the SDF result can be regenerated.

The source path remains editable. Generated SDF data is a derived result. Keep three operations distinct:
- Bake to Terrain: modifies heightfield and terrain material weights.
- Generate Path Mesh: creates a separate solid path mesh.
- Generate SDF Tunnel: subtracts a tunnel void from volumetric terrain.

Do not label one operation as another. Do not implement a cave tunnel as a shallow heightfield trench or as a visible tube mesh that leaves the underlying rock uncut.

## 9. Acceptance tests

- New Cave defaults to active Material Mixer and persists unique seed through save/reopen.
- Two new caves receive different initial seeds/distributions; the same seed produces the same distribution.
- Surface targeting independently selects floor, wall, ceiling, overhang underside, entrance/rim and tunnel interior.
- Direct viewport picking overrides automatic surface classification.
- Erasing all colour paint reveals Sand-to-Clay; exact mixer endpoints produce pure sand and pure clay.
- Colour-layer merge/delete is undoable and does not alter the mixer or displacement data.
- Displacement detail starts hidden, has independent visibility and supports incremental/reductive strokes with undo/redo.
- SDF-height slider updates viewport preview without mutating project data until bake.
- Normal/RGB/roughness/specular/metallic outputs are deterministic for identical source/settings and include metadata.
- Straight, curved, steep and branching paths generate a continuous tunnel with no chunk seams or accidental uncut sections.
- Editing the source spline and rebuilding updates the derived SDF predictably.
- Save/reopen preserves cave, spline, mixer, seed, texturing layers, substrate and displacement detail.
- Browser and native clients pass the same path-to-SDF and map-bake fixtures.
