---
name: web-terrain-client
description: Use when creating or modifying the Landscaper 3D browser prototype in dvs-studio/earth, WebGPU or WebGL 2 terrain rendering, WGSL, Three.js integration, browser workers, local project storage, mobile input, or web deployment.
---

# Browser terrain client skill

## Required context

Read docs/WEB_CLIENT_SPEC.md, docs/ARCHITECTURE.md, docs/PROJECT_FORMAT_AND_INTERCHANGE.md, docs/UI_UX_DESIGN.md, and AGENTS.md.

## Implementation rules

1. Work in the current owner-directed browser prototype at dvs-studio/earth; do not extract it without owner direction.
2. Use TypeScript and keep the renderer separate from React's component lifecycle.
3. Feature-detect WebGPU adapter/device availability and required limits.
4. Maintain a WebGL 2 path and CPU/worker editing fallback.
5. Probe floating-point render-target and filtering support independently.
6. Keep project and command semantics aligned with the native client.
7. Use workers for large CPU jobs and discard stale results by revision.
8. Avoid SharedArrayBuffer as a hard requirement.
9. Build the local asset index from the predefined public/assets folders, then fetch /assets/asset-manifest.json in the UI; do not assume static hosting supports directory listing.
10. Use a shared grayscale alpha sampler for stamp/tile mask influence across terrain, material, volume and scatter tools.
11. Keep live height-map shader displacement distinct from undoable document-height baking; label preview and bake separately.
12. Support pointer, pen, touch, browser resizing, tab suspension, and device loss.
13. Verify project round-trip and deterministic fixtures before deployment.

Never rely solely on user-agent checks to choose a renderer.
