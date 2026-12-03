# Research sources, libraries, and agent skills

**Last checked:** 2026-12-03  
**Purpose:** Curated starting points, not blanket endorsements. Re-check current releases, APIs, licensing, and platform support before adding dependencies.

## 1. Sources from the supplied architecture research

The uploaded DOCX references the following technical subjects and source material:

- Microsoft Direct3D 9 vertex texture and rasterisation constraints.
- Microsoft Direct3D 11 typed UAV access, compute shaders, and tessellation stages.
- Khronos SPIRV-Cross and SPIR-V toolchain.
- WebGL 2 floating-point texture and framebuffer capabilities.
- Dual Contouring and Hermite data.
- Triplanar normal mapping and blending.
- glTF 2.0 / GLB interchange.
- Instanced rendering.

The full list of URLs remains in the uploaded document. This repository captures selected current references below and should be updated when the design changes.

## 2. Graphics and browser API references

- WebGPU shading language, W3C Candidate Recommendation Draft dated 2026-11-26: https://www.w3.org/TR/WGSL/
- WebGPU browser support snapshot: https://caniuse.com/webgpu
- MDN WebGL 2 float render-target extension: https://developer.mozilla.org/en-US/docs/Web/API/EXT_color_buffer_float
- MDN float texture linear-filtering extension: https://developer.mozilla.org/en-US/docs/Web/API/OES_texture_float_linear
- Microsoft Direct3D feature levels: https://learn.microsoft.com/en-us/windows/win32/direct3d11/overviews-direct3d-11-devices-downlevel-intro
- Microsoft Direct3D 11 compute shader creation: https://learn.microsoft.com/en-us/windows/win32/direct3d11/direct3d-11-advanced-stages-compute-create
- Microsoft Direct3D 11 device/context model: https://learn.microsoft.com/en-us/windows/win32/direct3d11/overviews-direct3d-11-devices-intro

The current WebGPU compatibility snapshot reports broad Chrome/Edge availability but incomplete coverage in Firefox and partial support in Safari. Treat this as a point-in-time browser compatibility dataset, not a guarantee for every feature or device. Runtime feature detection remains mandatory.

MDN documents that WebGL 2 float textures and float render targets are distinct capabilities: EXT_color_buffer_float is required to make the relevant floating-point formats renderable. Floating-point linear filtering is also an independent capability. Do not conflate texture allocation, sampling, framebuffer rendering, and filtering.

## 3. Geometry and terrain libraries

### meshoptimizer

Repository: https://github.com/zeux/meshoptimizer

Useful for mesh indexing, vertex-cache optimisation, simplification, meshlet/cluster utilities, and export optimisation. It is not a terrain sculpting engine. Its current release notes include voxel remeshing and mesh optimisation improvements; review the exact release and API before adopting.

### FastNoise2

Repository: https://github.com/Auburn/FastNoise2

Potential source for fast deterministic procedural noise and fractal terrain generation. Review its API, SIMD/runtime requirements, platform support, and licence before integration. Keep deterministic seeds and version the generation parameters in project data.

### Khronos glTF validator

Repository: https://github.com/KhronosGroup/glTF-Validator  
Specification registry: https://registry.khronos.org/glTF/

Use the validator in export tests. GLB/glTF is an interchange format, not a substitute for the editable Earth project format.

### Google Dawn

Repository: https://github.com/google/dawn

A native implementation of the WebGPU API that may be useful if future work seeks a shared native/browser WebGPU execution model. Do not select it by assumption: the initial native D3D11 proposal and Dawn backend requirements must be reconciled in a separate prototype and dependency decision.

### Three.js

Repository: https://github.com/mrdoob/three.js  
Documentation: https://threejs.org/

A candidate browser scene/rendering framework. Its WebGPU renderer and evolving node system need to be checked against the chosen Three.js release and the required WebGL 2 fallback. Keep terrain-specific state and editing algorithms independent of scene-graph objects.

## 4. Meshing research

- Dual Contouring of Hermite Data, Rice University: https://www.cs.rice.edu/~jwarren/papers/dualcontour.pdf
- Surface Nets and Dual Contouring implementation notes: https://henriquegois.dev/posts/generating-mesh-from-sdfs-with-dual-contouring/
- Self-Supervised Dual Contouring research (CVPR 2024): https://cvpr.thecvf.com/virtual/2024/poster/30383

Recommended implementation order: fixed-resolution Surface Nets first; Dual Contouring for demonstrated sharp-feature needs; adaptive octrees and neural methods only as later research. A 2024 research poster is not a production library recommendation.

## 5. AI coding-agent instruction systems

### Gemini CLI Agent Skills

- Skill overview: https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/skills.md
- Skill authoring: https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/creating-skills.md

Gemini CLI supports workspace skills in .gemini/skills or the interoperable .agents/skills alias. A skill contains a SKILL.md with name and description metadata and can optionally include references, scripts, and assets. This repository uses .agents/skills.

### Google Agents CLI

Repository: https://github.com/google/agents-cli

A useful reference for agent-oriented project workflow, evaluation, and deployment skills. Adopt only the practices that match this application; do not add agent runtime infrastructure to the terrain editor itself.

### Addy Osmani Agent Skills

Repository: https://github.com/addyosmani/agent-skills

Useful skill catalogue for spec-driven development, incremental implementation, frontend engineering, testing, debugging, performance work, and code review. This repository’s local skills summarise selected project-specific practices rather than requiring every upstream skill.

### Anthropic Frontend Design Skill

Repository: https://github.com/anthropics/skills/tree/main/skills/frontend-design

Useful design method for distinct visual identity, typography, layouts, and avoiding generic interface templates. Check the repository licence and full terms before copying any content; this project records it as a reference, not bundled source.

### OpenAI Frontend App Builder

Repository: https://github.com/openai/plugins/tree/main/plugins/build-web-apps/skills/frontend-app-builder

A reference for design-first frontend implementation and visual quality review. Treat it as an optional process reference; it does not automatically integrate into AI Studio or Gemini CLI.

## 6. GitHub Actions references

- Checkout action: https://github.com/actions/checkout
- Checkout releases: https://github.com/actions/checkout/releases
- Upload artifact action: https://github.com/actions/upload-artifact
- Upload artifact releases: https://github.com/actions/upload-artifact/releases

At the time of this research, the referenced upstream release pages expose checkout v7 and upload-artifact v6. The latter is based on Node 24 and documents a minimum runner version for self-hosted environments. The workflow uses major tags for convenience; release-grade pipelines should pin reviewed full commit SHAs and review upstream security notes.

## 7. Licensing and adoption checklist

Before importing a library or skill:

1. Verify the repository and release are genuine.
2. Read the current licence and third-party notices.
3. Check whether static linking, redistribution, modification, and commercial use are permitted.
4. Check current maintenance and issue activity.
5. Check Windows x64 and web/WASM compatibility where relevant.
6. Benchmark on the target workloads.
7. Pin a tested version and document why it was selected.

Never copy a third-party SKILL.md or source implementation wholesale without checking its terms.
