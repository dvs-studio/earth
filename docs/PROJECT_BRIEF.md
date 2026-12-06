# Landscaper 3D — product brief

**Status:** Proposed product definition  
**Repository:** dvs-studio/earth  
**Prepared:** 2026-12-03

## 1. Product definition

Landscaper 3D is a terrain and environment authoring tool. Its primary job is to let an artist build a landscape from a blank field, sculpt its shape, create material regions, add roads and structural features, populate it with vegetation and props, and export usable 3D assets.

It should be useful for concept environments, game and simulation assets, architectural context, visualisation, and general 3D scene creation. These are target use cases, not implemented product capabilities.

The defining technical ambition is to support both:

- **Heightfield terrain:** fast, predictable, large-area landscape shaping.
- **Volumetric terrain:** caves, tunnels, arches, overhangs, cut-ins, and other forms a heightfield cannot represent.

The two approaches should appear as parts of one authoring workflow, not as unrelated applications.

## 2. Product principles

### Artist-led and technically deep

Most common operations should be discoverable without reading an engineering manual. Advanced users must still be able to control numerical brush settings, masks, curves, material weights, world scale, resolution, simulation settings, and export options.

### Progressive capability

A small, polished heightfield workflow is more valuable than a large incomplete feature list. Volumetric terrain, hydraulic erosion, road systems, scattering, and advanced export are layered on top of stable document and edit-command systems.

### Low-spec and predictable

The editor must support quality tiers and device capability detection. Chunking, culling, LOD, asynchronous work, bounded memory, and cancellation are core architectural features rather than later optimisations.

### Portable, local-first projects

Projects should be locally editable, autosaved, versioned, and portable. Network features may be added later but must not be required for normal creation.

### Interoperability

GLB is the convenient single-file 3D export. glTF with external buffers and textures remains available for inspection and pipeline work. Heightfield and material data should also have domain-appropriate exports.

## 3. Main users and workflows

1. **Landscape artist:** create terrain, sculpt hills and valleys, paint materials, and export a mesh.
2. **Environment artist:** compose terrain with roads, cliffs, water, rocks, trees, and scattered assets.
3. **Technical artist:** tune precision, masks, material weights, meshing, LOD, collision proxies, and export settings.
4. **Beginner creator:** start from a preset or noise-based landscape, then use direct manipulation and understandable controls.

## 4. Core workspace concept

The interface should centre on one large perspective viewport and a consistent set of editing spaces:

- **Terrain:** elevation sculpting, stamps, smoothing, flattening, terraces, noise, and terrain layers.
- **Materials:** surface layers, PBR texture assignment, blend masks, world-space triplanar projection, and material preview.
- **Texture-driven relief:** grayscale height textures can preview vertex displacement and bump detail, then be baked into editable heightfield elevations.
- **Volumetric:** add/remove solid, carve caves, sculpt cliffs, remesh, and inspect density.
- **Paths and structures:** roads, rivers, retaining walls, bridges, archways, and spline-driven features.
- **Scatter:** paint density, select object collections, control slope/height masks, and preview instances.
- **Environment:** water, sky, lighting, fog, and scene presentation.
- **Export:** format, scale, axis convention, chunking, textures, collision, and LOD settings.

Panels should adapt to the active workspace without hiding the scene hierarchy, layer stack, undo, save state, or viewport navigation.

## 5. Feature inventory

### Essential first release

- Create/open/save local projects.
- Heightfield generation from a flat plane, preset, or imported elevation image.
- Raise, lower, flatten, smooth, and height-sample tools.
- Brush size, strength, falloff, spacing, and pressure response where supported.
- Image-based alpha masks and repeatable brush tiles shared across terrain, material, volumetric, and scatter editing.
- Optional height/slope selection masks and a fetch-indexed local library for brush masks, tiles, surface textures, and height maps.
- Undo/redo and reliable autosave.
- Chunked terrain rendering, camera navigation, and quality controls.
- Basic material layers and world-space texture mapping.
- GLB export and heightmap export.

### Strong follow-up features

- Terrace, stamp, slope, noise, and mask-driven brushes.
- Non-destructive terrain layers and reusable procedural generators.
- Hydraulic and thermal erosion with preview and bake.
- Roads, rivers, spline ribbons, retaining walls, and cut/fill.
- Rock and vegetation scatter with deterministic seeds.
- Surface Nets volumetric chunks, then Dual Contouring where sharp surfaces matter.
- Bridge-edge-loop construction for selected mesh boundaries.
- Terrain analysis: slope, height, curvature, flow accumulation, and material masks.

### Advanced / research

- Adaptive volumetric octrees.
- Large-world streaming and virtual texturing.
- Satellite/DEM imports with georeferencing.
- GPU-assisted procedural generation and material baking.
- Collaborative review or remote asset libraries. These must remain optional services.

## 6. Scope boundaries

Landscaper 3D is not initially expected to be a full GIS package, CAD modeller, game engine, node-based general-purpose compositor, vegetation growth simulator, or replacement for Blender. Interoperability is preferred over recreating every downstream modelling feature.

Do not introduce a complex plugin ecosystem before the document format, edit commands, and core workspace are stable.

## 7. Success criteria

The first meaningful prototype should demonstrate:

- An artist can create a terrain, perform a stroke, undo it, redo it, save, close, and reopen without losing the result.
- Camera movement and terrain editing remain responsive while off-screen chunks are processed.
- Chunk boundaries do not show cracks or shading seams.
- Project size and memory use can be measured and bounded.
- A terrain can be exported to GLB and opened in an independent glTF viewer.
- The interface makes the current tool, active layer, brush settings, and save state clear.
- A low-capability renderer has a documented fallback rather than failing silently.

These criteria should become automated or repeatable acceptance tests when implementation begins.


## Shared browser and Windows product experience

The browser prototype is the current behaviour and visual reference while the native Windows client is developed. Both clients should present the same viewport-first workspace, tool shelf placement, independent side panels, contextual inspector, tool descriptions, brush-mask and brush-tile controls, PBR material layer workflow, texture mixer, displacement preview/bake semantics, paths, scatter and volumetric tools. They may use different platform UI/rendering code, but must preserve shared project semantics, asset IDs, control names/defaults and deterministic acceptance fixtures. See `docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md` and `docs/CLIENT_PARITY_MATRIX.md`.

The material workflow is intended to go beyond a single painted texture: it includes triplanar PBR map sets, layered mask-driven blending, height-biased mixing, and deterministic world-space texture randomisation to reduce visible repetition. This is a design/implementation target; do not mark it complete until both clients have matching tests and owner acceptance.
