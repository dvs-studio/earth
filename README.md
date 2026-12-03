# Earth Sculptor

**Earth Sculptor** is a proposed cross-platform terrain-authoring application for building, sculpting, texturing, populating, and exporting large natural and designed environments.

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

The current plan separates the deliverables:

- **dvs-studio/earth (this repository):** product definition, engineering specification, shared contracts, AI-agent guidance, Windows desktop build instructions, and project planning for the native application.
- **A separate web-client repository:** browser implementation and browser-specific deployment. It must not be silently folded into this repository. The intended repository name and initial scaffold are not yet established.
- **Shared contracts:** document formats, terrain semantics, command behaviour, material definitions, export expectations, and test fixtures should be versioned so the native and web applications can exchange projects consistently.

The repository is currently documentation-first. No application source code or CMake project was present when this foundation was prepared. The Windows workflow therefore contains a deliberate source-not-yet-created guard; it will compile and package the app once the native CMake project is added.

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

See [docs/PROJECT_BRIEF.md](docs/PROJECT_BRIEF.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and [docs/FEATURE_ROADMAP.md](docs/FEATURE_ROADMAP.md).

## Status

| Area | Status |
|---|---|
| Product concept | Defined at briefing level |
| Technical architecture | Proposed; requires prototype validation |
| Feature roadmap | Initial proposal |
| Native Windows source | Not started |
| Browser client source | Separate repository not yet established |
| CI build workflow | Prepared; waits for CMake source scaffold |
| Agent skills and project instructions | Foundation created in this repository |

## Start here

1. Read [AGENTS.md](AGENTS.md) before making repository changes.
2. Read [docs/PROJECT_BRIEF.md](docs/PROJECT_BRIEF.md) for the product vision and scope.
3. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before choosing or changing engine technology.
4. Read [docs/FEATURE_ROADMAP.md](docs/FEATURE_ROADMAP.md) before implementing features.
5. Use the relevant skill under [.agents/skills/](.agents/skills/) when performing specialised work.
6. Use [docs/WINDOWS_BUILD.md](docs/WINDOWS_BUILD.md) and .github/workflows/windows-build.yml for the native Windows build path.

## Important status language

This repository is a specification and planning foundation, not evidence that the described systems have already been implemented. Documents use **Proposed**, **Prototype**, **Accepted**, and **Implemented** to distinguish design from tested software. Do not describe a proposed feature as working code.

## Licence

No software licence has been selected yet. Do not assume that the repository is open-source licensed until the owner adds an explicit LICENSE file.
