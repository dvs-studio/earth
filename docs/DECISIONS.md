# Architecture decision record — current direction

This file records current proposals and accepted boundaries. Update it when owner decisions change.

## D-001 — Two terrain representations

**Status:** Accepted as the defining product concept, subject to implementation detail.  
Use heightfields for broad landscape shaping and SDF volumes for caves, overhangs, and truly volumetric edits. Do not try to force every terrain type into a single 2D heightmap.

## D-002 — One logical document across renderers

**Status:** Accepted.  
Document data, edit commands, undo history, and project serialization must not be coupled to one GPU API. Renderer-specific resources are derived caches.

## D-003 — Deprioritise Direct3D 9

**Status:** Proposed for owner confirmation; recommended not to implement.  
The uploaded architecture contains a detailed D3D9 compatibility design. The first product should avoid D3D9-specific shader model limits, half-pixel bytecode patching, and software vertex texture fallbacks. Use D3D11 feature detection for the Windows client.

## D-004 — Native Windows graphics backend

**Status:** Proposed.  
Use Direct3D 11 as the first native backend. Make compute acceleration optional based on the queried feature level and format support. Do not require tessellation for core terrain display.

## D-005 — Browser rendering backend

**Status:** Proposed.  
Use WebGPU where adapter/device creation and required capabilities succeed. Keep WebGL 2 for compatibility; use CPU/Web Worker edits where floating-point framebuffer capabilities are unavailable.

## D-006 — Shader sources

**Status:** Proposed.  
Maintain HLSL and WGSL implementations against a shared shader contract, with GLSL ES for WebGL 2 fallback where necessary. A universal source-to-all-targets transpiler is not assumed until a prototype demonstrates reliable semantics and lower maintenance cost.

## D-007 — Volumetric meshing sequence

**Status:** Accepted as recommended sequence.  
Start with fixed-resolution chunked Surface Nets. Add Dual Contouring for sharp-feature preservation. Defer adaptive octrees and neural meshing until a measurable need exists.

## D-008 — Project container

**Status:** Proposed.  
Use a versioned .earth container with JSON manifest and independently compressed, checksummed data chunks. Validate ZIP64/container library and Zstandard integration before finalising the format.

## D-009 — Browser client repository boundary

**Status:** Superseded by D-012 for the current development stage.  
The earlier plan called for a separate browser repository. The owner later directed that the browser prototype be integrated and continued directly in `dvs-studio/earth`; the prior boundary must not be used to block current work.

## D-010 — UI direction

**Status:** Proposed.  
Use a viewport-first creative-application workspace with dockable panels, context-sensitive tools, an inspector, scene/layer management, clear status, and touch-aware browser layout.


## D-011 — Clean-room implementation

**Status:** Accepted as a development constraint.  
Implement Landscaper 3D independently from public standards and independently written code. Do not copy proprietary source, assets, or undocumented file behaviours from the legacy third-party application. Do not claim old project-file compatibility without a documented, lawful specification and tests.


## D-012 — Keep the active browser prototype in dvs-studio/earth

**Status:** Accepted by explicit owner direction (2026-12-05).  
The React/TypeScript/Three.js browser application remains in `dvs-studio/earth` alongside the shared contracts and agent instructions for the current development stage. Preserve the existing modular viewport controller, terrain document, persistence layer, and SDF mesher while integrating the two supplied archive variants. Do not create or move to a separate browser repository unless the owner explicitly requests it. The future native Windows C++20/D3D11 client remains a separate planned implementation.

## D-013 — Texture-driven brush influence and surface relief

**Status:** Accepted as the current browser-prototype interaction model (2026-12-05).  
A grayscale alpha source may modulate terrain-height, material-weight, volumetric-SDF, and scatter brush influence. Brush masks support a single stamp or a repeatable tile, rotation, inversion, and slope/elevation selection limits where applicable. PBR colour textures use world-space triplanar projection. A grayscale height texture can drive shader-preview displacement and bump detail; baking applies its displacement to editable height samples as an undoable document command. Live shader preview settings and external asset references require explicit persistence work before being treated as fully portable project data.


## D-014 — Browser/native visual and behavioural parity

**Status:** Accepted by owner direction (2026-12-05).  
The browser prototype is the current behaviour and layout reference while the native Windows client is developed. Both clients must share project semantics, tool names, control meanings/defaults, material stack rules, asset IDs and deterministic test fixtures. They may use different renderers and UI code, but should remain recognisably the same application. Track evidence in `docs/CLIENT_PARITY_MATRIX.md`.

## D-015 — Native Windows UI implementation direction

**Status:** Accepted implementation direction (2026-12-05), subject to dependency pin/licence review.  
Use C++20, Win32 and Direct3D 11, with a customised Dear ImGui docking workspace as the initial native UI framework. Keep terrain/document logic independent of ImGui. Build a tailored Landscaper 3D visual system; do not ship the default demo appearance. Pin an immutable upstream revision and record its licence before adding the dependency. No D3D9 target.

## D-016 — Shared texture library and layered texture mixer

**Status:** Accepted design contract (2026-12-05); implementation pending.  
Use `public/assets/` as the source library for both clients. Browser uses the generated fetch manifest; native packages the same tree as `Assets/`. Generate PBR material packs, alpha stamp masks, repeatable grayscale brush tiles and height maps using image model/version 2.1, with provenance and quality validation. Implement a deterministic CPU texture mixer first, then browser/HLSL shader paths. Support weighted and height-biased blending, mask composition, PBR map-specific blending, and seeded world-space anti-tiling randomisation. See `docs/TEXTURE_LIBRARY_AND_MIXER.md`.


## D-017 — Two-mode vegetation distribution and independent layers

**Status:** Accepted owner direction (2026-12-07); implementation pending.  
Grass distribution has two distinct modes: whole-field procedural distribution with density/count, positive and inverse clumping, positional variation, scale/rotation randomisation and exclusion brush; and manual spray scatter/placement analogous to rock/GLB scatter. Each grass distribution is independently managed through its own Particle System window, direct or indirect. Manually placed/sprayed sets have separate layer windows. Layer types are grouped in collapsible accordions and support visibility/preview. Instances reference shared assets; instance records and GPU buffers still consume memory and must be budgeted. This decision is historical; the complete grass-card editor/template technology was reactivated by the owner on 2026-12-08.

## D-018 — Workspace sizing and horizontal tool shelf

**Status:** Accepted owner direction (2026-12-07); implementation pending.  
Keep the tool shelf horizontal with horizontal scrolling when width is insufficient. Minimum button size defaults to 60×60 CSS px and is user-editable in Settings. Add a separate Interface Scale setting. This supersedes prior 44px minimum guidance. Show Manual Paint and Material Mixer as clearly distinct contextual modes; Layer Fill is a per-layer grayscale-displacement contribution property.

## D-019 — Ocean modifier, Water Level animation and export

**Status:** Accepted owner direction (2026-12-07); implementation pending.  
Ocean animation on/off belongs in Water Level controls, not general Settings. The Ocean modifier belongs in the modifier stack and controls wave-driven subdivision and physical-looking surface displacement. Plane mode remains flat without wave subdivision. Add opacity and manually entered distance radius capped by Landscaper distance; repair water material edge clipping. Export can include the water-level plane with terrain height data and optionally close terrain perimeter gaps using an extruded skirt below bottom level with editable downward depth and outward distance. Keep source terrain and water settings non-destructive.


## D-020 — Vegetation is a future phase, not current scope

**Status:** Accepted owner clarification (2026-12-07).  
**Historical status superseded 2026-12-08:** The complete procedural grass-card editor, card templating, whole-field distribution, manual spray, Particle System layers and GLB alternatives are active current tasks. Use docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md as the current implementation contract; no vegetation authoring component remains deferred.

## D-021 — Independent Water Level animation toggles

**Status:** Accepted owner clarification (2026-12-07).  
Water Level controls contain separate Wave Animation and Texture Animation toggles. Plane mode remains flat and supports texture animation only. Ocean modifier mode supports independent wave and texture animation. Neither toggle belongs in general Settings.

## D-022 — Four-sided clay perimeter fill export

**Status:** Accepted owner clarification (2026-12-07).  
The optional perimeter closure is a separate four-sided land-fill/depth geometry extruded below the landscape. Use the pure-clay base texture as a dedicated material for this extruded depth alone, outside the landscape surface-material environment. Downward depth and outward extension are independently adjustable. Export terrain height, water plane and clay perimeter fill as separate components.

## D-023 — Viewport controls horizontal slider, dual-device FPV navigation, settings controls, and outward ocean distance

**Status:** Accepted owner direction & implemented locally (2026-12-07).  
Arrange the Viewport Controls Bar groups (`Tool/Orbit`, `Cam/FPV`, `Lit PBR/Elev/Slope/Contours/Wire`, and `3D/Iso/Top/Front + Chunk Bounds Grid`) inside a horizontal single-row scrollable slider excluding the pinned N-panel toggle buttons. Restrict automatic half-viewport FPV touch control (left 0–50% floating move + retained bottom-left circular indicator knob; right 50–100% look) and two-gradient bottom-edge shadow/glow indicators exclusively to touchscreen mode; on PC mouse mode, enable direct canvas drag-to-look alongside Mouse Wheel forward/backward and `Shift + Mouse Wheel` left/right strafing. Add Settings controls for touch dark-shadow opacity, accent glow color + opacity, Orbit Polar Axis Lock toggle, and Diagnostic Preloader toggle. Correct Ocean Distance Radius so the `64 m` landscape half-world is the minimum inner radius floor and custom user additions (`0..448 m`) extend outward up to `512 m`, fading smoothly into open ocean beyond the terrain border in GLSL and HLSL.



## D-024 — Non-volumetric sky and cloud environment

**Status:** Accepted owner direction (2026-12-08); browser source implementation in progress and validation pending.  
Provide mutually exclusive primary background modes: six-face cube map, Blender-style 4×3 left-cross cube map, equirectangular HDRI/panorama, procedural atmospheric sky, gradient and space/starfield. Flat procedural cloud planes may be layered and animated independently, but **do not implement volumetric clouds**. Cloud and sun motion belong in the shared Environment Animation controls. A Settings master switch disables the full visible sky/cloud environment system. Imported environment assets remain part of project data and must be size-validated.

## D-025 — Material Mixer is a tool operation, not a layer (HISTORICAL — superseded by D-032)

**Historical interim interpretation (superseded by D-032):** This correctly retained the boundary that Material Mixer is a contextual tool and not a layer, but incorrectly routed Surface to the topmost Surface layer and defined Fill as a scalar-only separate operation. The current tool operates on the selected active layer; Layer Fill is a per-layer grayscale-displacement contribution property. See D-032.

## D-026 — Vegetation runtime scope reactivated

**Status:** Accepted owner clarification (2026-12-08).  
Vegetation distribution and layers are active current development scope, including procedural grass/flower cards, GLB alternatives, whole-field distribution, manual spray grouping, per-layer Particle System controls and source-type export. The complete procedural card-template/editor authoring technology is active; no part of the vegetation system remains on hold.


## D-031 — Fill means scalar Displacement Influence only (HISTORICAL — superseded by D-032)

**Historical interim interpretation (superseded by D-032):** This decision temporarily described Fill as scalar Displacement Influence Fill and Surface Mixer targeting as topmost-layer routing. Both meanings have been corrected by the owner. The active-layer Material Mixer auto-tiles and mixes gallery materials; Layer Fill is a per-layer grayscale-displacement contribution slider. See D-032.


## D-032 — Active-layer Material Mixer, per-layer Fill and Surface/Cave domain safety

**Status:** Accepted owner direction (2026-12-08); implementation pending or partial until verified against source and tests.

Manual Paint and Material Mixer are distinct tools. Manual Paint applies brush strokes to the selected layer's manual-paint payload. Material Mixer is a contextual procedural operation that selects gallery textures/PBR packs, automatically tiles and mixes them over the currently selected active layer using domain-aware masks, previews the result, and commits it to that same layer as one undoable operation. Mixer is not a layer and must never create an extra visible layer or route through the paint-brush command. It never silently targets the topmost Surface layer.

Surface masks include slope, world elevation/altitude, applicable painted weight channels and deterministic noise. Cave masks use SDF normals/orientation/slope, Cave surface classes, curvature/overhang and entrance/distance masks, plus direct viewport pick overrides. Auto-tiling uses stable world-space/triplanar sampling, seam-aware neighbour blending and seed-controlled anti-repetition. The active layer retains an editable Mixer recipe.

Layer Fill is a Photoshop-style per-layer slider that scales that layer's grayscale displacement contribution. Zero means no contribution; 100% means full contribution. All eligible grayscale displacement data combines into one deterministic final displacement result. Layer Fill does not modify visible opacity or paint coverage and is not a separate Fill tool.

Opacity controls visual layer contribution. Layer Blend Mode controls compositing between compatible layers. Material Source Mix blends gallery sources inside one active layer's recipe. These are independent controls.

Surface and Cave share one layer-management UI but never merge across domains. Surface layers may blend/flatten only with Surface layers; Cave layers only with compatible layers in the same Cave owner. A dedicated Cave–Landscape Opening Blend smooths the geometric/material transition at cave mouths without merging layer domains or destroying original SDF geometry.

The complete implementation contract is docs/MATERIAL_MIXER_AND_PAINT_WORKFLOW.md. The two procedural virtual-pin types—Vent & Hornito Cluster and Procedural Crater—are defined in docs/VOLCANIC_FEATURE_PINS.md.

## D-033 — Selected-path depth control and visible Bezier editing

**Status:** Accepted by owner direction (2026-12-10).

Selecting/clicking a path in the shared viewport reveals its editable curve and control geometry, including visible Bezier tangent handles. A compact floating depth/vertical-offset slider is anchored near the selected path and clamped inside the viewport; it edits that selected path only. The slider's meaning follows the path type: channel depth for River, tunnel depth/vertical centre offset for Cave/Tunnel, and deck/path elevation offset for Road, Footpath, Bridge and Shoreline. Display the numeric value and units, commit edits undoably, and keep the path source editable/persistent. Deselecting or closing the path overlay hides the floating control without deleting or applying the path. This is a shared path-editor behaviour, not a separate editor per path type.
