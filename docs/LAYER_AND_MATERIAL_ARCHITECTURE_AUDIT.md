# Landscaper 3D — Layer & Material Architecture Audit

**Owner status:** Active investigation and UI correction (2026-12-08).  
**Audit result:** The project currently has several distinct persistent data owners, but the Material Mixer name and inspector layout blur tools and layers. This document defines their separation and the remaining refactor requirements.

## 1. Source findings

### Terrain height data
Terrain heights/chunks and their undo deltas are core terrain document data. They are not paint layers and should not be presented as generic texture layers.

### Surface Material Layers
The persistent doc.textureMixerLayers array is a stack of TextureMixerLayer records. It stores material assignments and composition parameters used by the surface shader and composite export. These are real persistent material layers. The former inspector label "Texture Mixer" made them look like an instance of the Mixer tool. The current UI patch renames this stack "Surface Material Layers", adds an active-target selection and places it in a collapsible accordion.

### Material Mixer tool
The Mixer is a contextual tool selected from the material toolbar. Its controls should appear only while that tool is active. It edits mix parameters on the selected Surface Material Layer; it is not itself a persistent layer and must not be serialized as one. Viewport pointer events while Mixer is selected must not fall through to ordinary material weight painting. The initial browser UI patch implements this tool-only separation and routes Mixer viewport input to a no-op.

The initial operation UI targets an existing layer's blend mode, mask source, opacity and height influence. It does not create an additional TextureMixerLayer. The actual texture/weight blending remains performed by the existing surface material pipeline. The separate composite bake/flatten operations remain explicit actions and are not implicit Mixer behavior.

### Material Fill tool
Material Fill is a separate gallery-texture bucket operation. Its options and controls should appear only while Material Fill is selected. It must remain distinct from Paint Weight and from Material Mixer. Keep the Material Fill and Material Mixer buttons adjacent in the material toolbar.

### Cave and volumetric data
The cave system includes:
- Cave Surface Assignments / surface classification and target selection.
- Cave Colour Layers, which paint albedo/colour data.
- Cave Displacement Detail, a separate scalar height-influence layer.
- Cave SDF geometry and tunnel/path source data.

These systems must not be collapsed into one generic mixer stack. Their visibility and editability controls should be in separate labelled accordions.

### Scatter and vegetation
The document has scatter instances and rule-based scatter settings. Procedural grass/flower distribution, whole-field distribution and manual spray sets are active requirements. Each distribution layer/manual placed set requires its own Particle System controls and independent visibility/density/preview. GLB source variation is limited to position/scale/rotation jitter. Group export by GLB source type or procedural vegetation type. Instance data still consumes memory even when source assets are shared.

### Paths and water
Paths are persistent spline sources (road, river and cave tunnel kinds), not texture paint layers. Water is its own surface with a Plane/Ocean mode and Ocean modifier parameters; it must not be blended into the terrain material stack. The four-sided pure-clay perimeter extrusion is export closure geometry, not a paint layer.

## 2. Required inspector accordion taxonomy

Use independently collapsible sections with unambiguous ownership:

1. **Terrain & Height** — heightfield/chunk operations and displacement preview.
2. **Surface Material Layers** — persistent landscape texture/material composition.
3. **Cave Surface Assignments** — surface-class target selection and mixer controls for cave surfaces.
4. **Cave Colour Layers** — albedo painting stack.
5. **Cave Displacement Detail** — scalar height influence, visibility and bake preview.
6. **Scatter & Vegetation** — rule-based scatter, GLB/procedural distribution layers and manual placement layers.
7. **Paths & Structures** — roads, rivers and cave tunnel splines/meshes.
8. **Water Surface & Ocean Modifier** — independent water surface, animation and modifier controls.
9. **Export Components** — terrain height, water plane and optional clay perimeter closure.

Do not display unrelated categories as one flat sequence of collapsible cards. Keep each data owner editable from its natural workspace while making the category name and layer count visible.

## 3. Behaviour contract for Material Mixer and Material Fill

- Mixer and Fill are toolbar tools, not layer types.
- Their control panels are contextual and hidden when their respective tool is inactive.
- Selecting Mixer requires an active Surface Material Layer target; clearly highlight the selected target.
- Mixer changes only the target layer's composition parameters; it does not create a new layer or silently flatten the stack.
- Mixer must not route pointer strokes into Paint Weight.
- Fill uses the selected gallery texture/material and the existing bucket options. It must not be confused with the Mixer.
- The explicit Bake Composite and Flatten Mixer Stack actions remain distinct, named, undoable operations.
- Save/reopen preserves all true layer records and their layer order/visibility/lock state. No Mixer tool-state object is serialized as a layer.

## 4. Remaining engineering work

- Finish the accordion taxonomy across cave, scatter/vegetation, paths and water workspaces; the current source patch only establishes the Surface Material Layers accordion and contextual Mixer/Fill controls.
- Audit serialization, undo commands, visibility, reorder rules and export behavior for every actual layer owner.
- Confirm whether future Mixer controls should additionally support an explicit "Apply/Bake to active layer" destructive operation. Do not add a destructive bake or overwrite source textures without explicit owner approval.
- Test Mixer active/inactive state, active target changes, locked target behavior, pointer no-op behavior, and undo/redo of each composition parameter.
- Keep vegetation runtime requirements active; the separate grass-card template/editor authoring technology alone remains ON HOLD.

## 5. Verification status

The browser source change separates Mixer from the persistent Surface Material Layers stack, adds a target selector and gates Fill settings by active tool. It is **not yet fully verified**. Full accordion reorganization for all layer categories is still pending. Native Windows layer UI parity remains pending.
