# Path System, Construction Tools and Export Contract — Landscaper 3D

**Status:** Active owner-approved implementation contract, 2026-12-08. This document supersedes earlier generic path notes where they conflict. The common spline/path editor is a shared authoring technology; each path type has its own apply, mesh-generation and export behaviour.

## 1. Source audit: current browser behaviour

The current main source defines PathKind values for road, river, footpath, shoreline, bridge and cave-tunnel, with a shared SplinePath record. TerrainDocument.bakePathsToTerrain() currently sends roads, rivers, footpaths and shorelines through the same heightfield/material-weight bake. It excludes bridges and cave tunnels. Therefore road and river are not yet correctly separated.

A basic generateStandalonePathMesh() exists in TerrainViewportController; it creates a simple two-edge ribbon using tunnel-frame resampling. Bridge gets a thicker ribbon, but this is not yet a full road/bridge construction system with complete cross-sections, underside, supports, clearances or per-point controls. generateCaveTunnelSdf() already consumes the shared SplinePath source and subtracts a swept tunnel from the SDF. The path remains in the document after generation.

The viewport already draws type-coloured spline overlays. Preserve and formalise that useful cue; add a visible text/icon legend so colour is never the only way to distinguish a path type.

## 2. Shared path authoring technology

Keep one reusable path editor and one serialised editable spline source for every path type. Do not fork separate road, river, bridge and cave-tunnel point editors.

The common editor must support:
- 3D control-point placement; select, drag, insert, delete, duplicate, reverse and smooth.
- Stable curve interpolation/tension with explicit control over corner preservation.
- Per-point width, height, elevation/grade, bank/shoulder and cross-section parameters where relevant.
- Touch-friendly handles, hit targets, snap/precision modifiers, keyboard controls and undo/redo.
- Preview versus committed/applied state; explicit Apply, Rebuild, Disable and Delete operations appropriate to the type.
- Stable IDs, deterministic settings/seed, save/reopen, edit history and reference-safe regeneration.
- Path-type colour coding plus labels/icons: Road amber, River blue, Footpath green, Shoreline cyan, Bridge violet, Cave/Tunnel magenta-red. Add accessible labels/patterns; never rely only on colour.
- On path selection, reveal the editable Bezier curve with its control points and in/out tangent handles. The selected curve must be visually distinct from unselected paths; support smooth and corner points and direct handle manipulation.
- Show a compact floating Depth slider near the selected path. It edits only that selected path, displays its numeric value and metre units, follows the path as it moves, and is clamped within the viewport. Its type-aware semantic is River channel depth; Cave/Tunnel depth or vertical centre offset; Road/Footpath/Bridge/Shoreline deck/path elevation offset. Changes are previewed live and committed as undoable path edits.

The editable spline is authoritative source data. Meshes, river terrain edits and SDF cuts are derived products with explicit lifecycle rules below. The selected-path Bezier overlay and floating Depth control are editor affordances over this same source record; they must not create duplicate paths or transient, unpersisted geometry.

## 3. Road — independent construction, export attachment only

Road authoring must remain standalone and editable. A road spline must not silently alter terrain heights, terrain material weights, cave/SDF data or unrelated project systems.

- The road source lives as an editable path in the project.
- Generate a preview mesh only for visual feedback. The road's final construction mesh is generated/attached to the export scene during export preparation (or an explicit preview/build action); it is not baked into the terrain document.
- Conform the road deck to terrain or the editable road elevation profile without mutating the terrain.
- Provide a proper cross-section: deck width, per-side shoulder, crown/camber, surface thickness, side/edge treatment, optional kerb/verge, material/texture assignment, UV scale/flow and end caps.
- Support per-point width/elevation/grade changes, curve smoothing and safe transitions.
- Export as its own named GLB/glTF component with valid normals, UVs, material, optional collision proxy and sensible LOD. Retain the source spline and settings after export.
- Road grading/levelling is a separate optional utility. It must be explicitly invoked, previewed, undoable and scoped to the road corridor. It must never happen as a side effect of drawing or exporting a road.

## 4. Bridge — same path technology, including overhangs

Bridge is a first-class path type and uses the same spline editing, point handles, selection and profile model. A bridge is not a terrain-painted road.

- Build a standalone elevated bridge deck/structure from the spline, including deck width/thickness, profile/camber, underside and edge geometry.
- Support overhang/cantilever sections beyond a bank or support point; expose span length, overhang distance, clearance, deck elevation and optional support mode.
- Provide optional abutments/piers/columns/arches as explicit structure settings. These are derived construction meshes, not terrain heightfield paint.
- Keep a continuous walkable/driveable deck through bends; generate UVs, normals, underside faces and export-safe material assignments.
- Bridge and overhang geometry must remain separate from terrain sculpting and river application. Do not let river commit modify bridge meshes or their source paths.
- Export as an independent named component and preserve the editable bridge spline.

## 5. River — local terrain operation, applied after construction

River uses the common path editor as a temporary construction guide, then becomes a terrain edit when the user explicitly applies it.

- Build and refine road/bridge/other construction paths first. River application is a later, explicit operation so it cannot unexpectedly reshape or repaint already-authored construction systems.
- Before Apply River, show the channel and bank-profile preview and the exact affected corridor.
- On Apply, change only terrain height/material data inside the river's calculated channel-and-bank mask. Do not mutate roads, bridges, cave/SDF volumes, water-level plane, vegetation rules, global materials, unrelated layers or project settings.
- Once the river operation is committed, remove its temporary curved spline from the active path list as requested. The river shape is now represented by the applied terrain result, not a lingering editable curve. Undo must restore both the pre-river terrain and the removed source spline atomically.
- Apply operations for multiple rivers must be independent and undoable; do not batch an unrelated construction edit into the river command.
- Applying one river must not re-run or overwrite other path types. Do not call a generic all-path bake that silently includes roads.

### River profile/configurator — required controls

- Channel bed width and depth, with per-point variation.
- Bank/shoulder width per side, with per-point variation.
- Bank cross-section curve editor: normalised distance from channel centre/thalweg to outer bank on X; relative height/blend on Y; editable points and tangents; reset-to-preset; smooth/linear/terraced interpolation.
- Bed flatness/concavity, bank steepness, inner/outer bank asymmetry and edge softness.
- Longitudinal grade/downstream direction and terrain-follow versus authored absolute elevation.
- Optional bank shoulder/berm and a controlled bank-noise/erosion amount with a deterministic seed.
- Material assignment for bed and bank, blend width and alpha-mask/selection support.
- Preview, affected-area overlay, Apply River, Cancel and undo/redo. Make units and parameter semantics visible.

The configurator must define exact ranges/defaults in code and docs, validate finite inputs, clamp unsafe values, and test that the bank profile is continuous at the bed and outer terrain edge.

## 6. Cave/Tunnel — same path tool, 3D SDF operation

Cave Tunnel must use the exact same shared spline editor and path model as roads/rivers/bridges. It is not a separate drawing system or a tube mesh that merely looks like a tunnel.

- Use 3D spline points, per-point width/height/chamber expansion, cross-section shape (circular, elliptical, arched or rounded-box), roof curvature, floor flatness, roll and entrance/portal profile.
- The common point editing operations apply. Keep the spline editable after SDF generation; rebuild should deterministically replace only the derived SDF contribution for that path.
- Generate a swept, resampled, stable-frame SDF void and subtract it from the solid volume. Keep the source spline as the editable authority.
- Make the tunnel interior use the same common layer stack and cave target scope; the Material Mixer is not a separate cave-only mixer.
- A path that crosses the landscape boundary creates a genuinely open-ended cave/tunnel. Do not cap the exit at the terrain boundary or at an SDF chunk edge. Extend/stream SDF coverage as needed to evaluate the full tunnel cross-section.
- An open tunnel must remain open in export even when the optional perimeter/depth-base geometry is included. Where the perimeter/depth-base mesh intersects the tunnel, subtract the matching portal aperture through the side wall and any intersected base closure. If the optional depth base is disabled, do not add a cap or a replacement closure; the tunnel still opens to the outside.
- Do not let export preparation seal an intentional opening with a perimeter cap, bottom cap, portal face or hidden collision mesh. Mark boundary openings as intentional and validate the resulting edge loops.

### Tunnel smoothness/roughness and procedural cave formations

Provide a continuous Smoothness ↔ Geological Roughness control for the tunnel/cave interior. The UI must explain the direction: smooth surfaces at one end; increasingly irregular rock surfaces at the other. The renderer and SDF generator must use a stable, deterministic interpretation.

When roughness crosses an explicit configurable threshold, reveal an optional procedural formation configurator. Do not create formations automatically without the user enabling the feature. Provide a formation-type choice including cave dike/intrusion formations and stalactites, with:
- density/spacing and clustering;
- minimum/maximum length, width/radius and taper;
- placement mask/region, orientation and allowable surface normals;
- clearance from the tunnel path and other geometry;
- deterministic seed, reroll and seed-lock;
- preview, generate, regenerate, hide and remove;
- collision/self-intersection checks and undoable generation.

Stalactites must attach to valid overhead surfaces and point downward; dike/intrusion forms must follow the selected cave-wall/strata rule. These are generated cave details, not scatter-tree instances. Keep generated features reproducible for a fixed seed and preserve their settings on save/reopen.

## 7. Optional path-tool utilities in other workspaces

Expose optional entry points to the same path editor from:
- Texture Painting: select/reuse a path as a stroke/mask guide for texture painting, with path-width falloff and texture-flow/tiling controls.
- Road Levelling: select/reuse a road path to preview and perform explicit corridor grading/flattening.

These are context-specific utilities over the same source path and edit-command implementation. Do not create duplicate path records or a second spline editor. Keep each operation's effects scoped and undoable.

## 8. Required implementation sequence and file ownership

1. Correct shared types and project serialization: src/engine/types.ts, migrations and persistence. Add explicit per-point/profile data and typed path settings without breaking old project files.
2. Refactor TerrainDocument.bakePathsToTerrain() into type-specific commands. River Apply must be isolated and consume the guide path; Road and Bridge must not be sent through terrain bake.
3. Extend the shared path editor/inspector in src/components/RightInspector.tsx and drawing/selection in src/engine/TerrainViewportController.ts.
4. Replace the ribbon-only mesh builder with profile-specific road and bridge mesh builders, export attachment and validation.
5. Connect Cave Tunnel to the common path editor and make SDF coverage/boundary behaviour robust in src/engine/ChunkedSdfVolume.ts and src/engine/TerrainDocument.ts.
6. Add tunnel roughness and seeded cave formation generation to the cave/SDF source model, not as transient renderer-only effects.
7. Add shared path-tool entry points in Texture Painting and Road Levelling without duplicating path data.
8. Keep browser/native command semantics aligned; update C++20 equivalents only after the browser CPU reference and fixtures pass.

## 9. Acceptance tests

- Drawing/editing any path type uses the same point-editing commands and persists its type/profile.
- Clicking a path reveals its Bezier curve and editable tangent handles; deselection hides the overlay without changing the source path.
- Selecting a path shows one floating Depth/vertical-offset slider, clamped within the viewport, with type-correct semantics and metre units. Editing affects only that path and is undoable/saveable.
- Road draw/edit/export never changes terrain height or material weights.
- Bridge and overhang generate continuous independent structures with valid underside/edge faces and never paint terrain.
- River preview shows only its corridor; Apply changes only that corridor, removes the path guide, and one undo restores both guide and terrain.
- River bank curve is continuous, deterministic and stable across save/reopen.
- Texture Paint and Road Levelling reuse the selected path without creating duplicate path sources.
- Cave Tunnel uses the common path editor, produces a true SDF subtraction and remains editable/rebuildable.
- Crossing the landscape boundary produces an open exit without a cap; the opening cuts through enabled perimeter/depth-base geometry and remains open when that geometry is disabled.
- Roughness threshold reveals procedural formation controls; disabled controls create no detail; fixed seed reproduces formations.
- Export contains separately named road/bridge structures and preserves open tunnel apertures.
- Tests verify no cross-system mutation of water, vegetation, cave, materials or unrelated construction objects.


## 10. Native selected-path editor implementation checkpoint — 2026-12-10

Native source now includes:
- Shared `PathKind` records for Road, River, Footpath, Shoreline, Bridge and Cave/Tunnel.
- Per-point cubic Bezier positions and relative in/out tangent handles, smooth-handle state, width/height fields, path type, and a type-aware depth/vertical-offset value.
- Undoable path add/update/delete/depth changes in the native `TerrainDocument`.
- Viewport path overlays with type-specific colours, selected-curve emphasis, visible control points and tangent handles, screen hit-testing, handle dragging, and a compact floating Depth slider clamped inside the viewport.
- Cave tunnel generation receives the same Bezier handles used by the visible path curve.

This is **source implemented, not verified**. Native build, CTest, Windows Actions and runtime UI checks remain deferred. Native path save/reopen persistence is not yet implemented by the current native project workflow. Changing the depth of an already-generated Cave/Tunnel path updates the editable source/overlay; a path-specific non-destructive SDF rebuild lifecycle is still required before treating that as a live tunnel geometry edit. See D-033 and DBG-0036.
