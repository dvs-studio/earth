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

**Status:** Accepted boundary; target repository name pending.  
The browser application is to be built in its own repository. This repository holds shared contracts and the native application plan/source. The browser repository has not been created or linked yet.

## D-010 — UI direction

**Status:** Proposed.  
Use a viewport-first creative-application workspace with dockable panels, context-sensitive tools, an inspector, scene/layer management, clear status, and touch-aware browser layout.


## D-011 — Clean-room implementation

**Status:** Accepted as a development constraint.  
Implement Earth Sculptor independently from public standards and independently written code. Do not copy proprietary source, assets, or undocumented file behaviours from the legacy third-party application. Do not claim old project-file compatibility without a documented, lawful specification and tests.
