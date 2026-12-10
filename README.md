# Landscaper 3D

**Landscaper 3D** is a terrain-authoring application prototype for building, sculpting, texturing, populating, and exporting large natural and designed environments.

The project is intended to grow beyond a conventional heightmap editor. Its central idea is to combine a fast two-dimensional elevation-field workflow with optional three-dimensional volumetric terrain, while keeping one coherent editing experience and a portable project format.

## Project ideology

1. **Terrain first, not a game engine.** The application exists to author terrain and environment assets. It should remain focused, understandable, and useful without becoming a general-purpose game engine.
2. **One editable world model.** The project state, edit commands, undo history, materials, and saved data must not be duplicated for each renderer.
3. **Progressive complexity.** Ship reliable heightfield sculpting before caves, adaptive volumetric meshing, erosion simulation, and advanced scattering.
4. **Low-spec awareness.** Use chunking, bounded GPU memory, asynchronous compilation, predictable quality tiers, and graceful fallbacks. Do not assume every device has the same GPU features.
5. **Artist control with technical depth.** Tools should be discoverable and visual, while advanced parameters, masks, curves, and numerical controls remain available.
6. **Interoperable output.** Make glTF/GLB the main 3D exchange format, while preserving useful heightmap, texture, and project-data exports.
7. **Offline-friendly authoring.** Core editing and local project files should work without a cloud account or a permanent network connection.
8. **AI-assisted development, human-owned decisions.** Agents must read the project instructions, preserve decisions, test changes, and clearly distinguish implemented code from proposed architecture.

## Intended application family

The current deliverables are organised as follows:

- **dvs-studio/earth (this repository):** the active browser application prototype, product and engineering specifications, shared terrain contracts, agent guidance, asset library, and validation workflows.
- **Native Windows client:** C++20/CMake/Win32/Direct3D 11 source and an early interactive viewport/Cave editor are now present in this repository. Native implementation is in progress and has not yet passed a Windows build or runtime verification.
- **Shared contracts:** document formats, terrain semantics, edit-command behaviour, material definitions, export expectations, and test fixtures keep the browser prototype aligned with the future native client.

The repository contains an active browser prototype under `src/`, built with React, TypeScript, and Three.js, plus an in-progress native C++20/CMake/Win32/Direct3D 11 client under `native/`. The browser remains the behaviour and visual reference; native source is incomplete and unverified until the deferred Windows build and runtime checks are run (D-012).

## Architecture direction

The uploaded research specification proposes:

- 32-bit floating-point heightfields as the authoritative elevation representation.
- Chunked 3D signed-distance fields (SDFs) for caves, tunnels, and overhangs.
- GPU-assisted brush updates and terrain rendering.
- Surface Nets as an approachable first volumetric mesher, with Dual Contouring as a later sharp-feature option.
- World-space triplanar PBR shading.
- Instanced vegetation, rocks, and scene props.
- glTF 2.0 / GLB export.

The updated engineering direction retains those ideas but treats **WebGPU as the preferred browser GPU path when available, WebGL 2 as a compatibility renderer, and Direct3D 11 as the first native Windows renderer**. Direct3D 9 is not a target for the initial product. Renderer capabilities must be detected at runtime, rather than assumed.

See [docs/PROJECT_BRIEF.md](docs/PROJECT_BRIEF.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/ACTIVE_TASKS.md](docs/ACTIVE_TASKS.md), [docs/FEATURE_ROADMAP.md](docs/FEATURE_ROADMAP.md), [docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md](docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md), [docs/TEXTURE_LIBRARY_AND_MIXER.md](docs/TEXTURE_LIBRARY_AND_MIXER.md), [docs/CAVE_AND_TUNNEL_WORKFLOW.md](docs/CAVE_AND_TUNNEL_WORKFLOW.md), [docs/CLIENT_PARITY_MATRIX.md](docs/CLIENT_PARITY_MATRIX.md), and [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md).

## Status

| Area | Status |
|---|---|
| Product concept | Defined at briefing level |
| Technical architecture | Proposed; requires prototype validation |
| Feature roadmap | Initial proposal |
| Native Windows source | Scaffold and early viewport/Cave editing source present; implementation incomplete and unverified |
| Browser client source | Prototype is present in this repository |
| Browser CI workflow | TypeScript, asset-index validation and Vite production build passed in run 47474294639 |
| Native Windows CI | Prepared; waits for CMake source scaffold |
| Agent skills and project instructions | Established and updated alongside prototype work |

## AI Studio native development

Native Windows development should follow [docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md](docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md) as its execution authority. The browser prototype is the reference for behaviour and layout; shared asset, project and command semantics are defined in the texture-mixer and client-parity documents. Early native source exists, but the complete client and Windows verification are still outstanding.

## Start here

1. Read [AGENTS.md](AGENTS.md) before making repository changes.
2. Read [docs/ACTIVE_TASKS.md](docs/ACTIVE_TASKS.md) for the consolidated active queue and deferred items.
3. Read [docs/PROJECT_BRIEF.md](docs/PROJECT_BRIEF.md) for the product vision and scope.
4. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before choosing or changing engine technology.
5. Read [docs/FEATURE_ROADMAP.md](docs/FEATURE_ROADMAP.md) before implementing features.
6. Use the relevant skill under [.agents/skills/](.agents/skills/) when performing specialised work.
7. Review [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) for the latest prototype ledger and known verification gaps.
8. Use [docs/WINDOWS_BUILD.md](docs/WINDOWS_BUILD.md) and .github/workflows/windows-build.yml for the native Windows build path. Use `.github/workflows/web-check.yml` for browser CI.

## Important status language

The browser application is an early prototype; individual features still require build and runtime acceptance tests. Native C++ source and a verified Windows binary are not present. Documents use **Proposed**, **Prototype**, **Accepted**, and **Implemented** to distinguish design from tested software. Do not describe a proposed feature as production-ready code.

## Licence

No software licence has been selected yet. Do not assume that the repository is open-source licensed until the owner adds an explicit LICENSE file.

## Browser prototype commands

Run `npm install`, then `npm run dev` for local development. `npm run assets:scan` rebuilds the image gallery index from the predefined `public/assets/` folders. `npm run lint` and `npm run build` run TypeScript validation and the Vite production build.


## Current subsystem specifications

- [Active task queue](docs/ACTIVE_TASKS.md)
- [Vegetation distribution and layer systems](docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md)
- [Ocean modifier, Water Level and export](docs/OCEAN_MODIFIER_AND_EXPORT.md)
- [AI Studio execution command](docs/AI_STUDIO_EXECUTION_COMMAND.md)
- [Material Mixer and Manual Paint workflow](docs/MATERIAL_MIXER_AND_PAINT_WORKFLOW.md)
- [Volcanic feature pins](docs/VOLCANIC_FEATURE_PINS.md)
- [Shared Surface/Cave layer architecture audit](docs/LAYER_AND_MATERIAL_ARCHITECTURE_AUDIT.md)
