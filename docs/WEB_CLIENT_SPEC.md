# Earth Sculptor — separate browser client specification

**Status:** Proposed architecture  
**Repository boundary:** Browser source is to be developed in its own GitHub repository.

## 1. Purpose

The browser client should make terrain creation available without requiring the native desktop installation. It should share project semantics and editing behaviour with the native client, but use browser-appropriate storage, rendering, input, and deployment systems.

Do not put its application source, package.json, Vite configuration, or browser deployment workflow in dvs-studio/earth.

## 2. Proposed stack

- TypeScript for application and worker code.
- Vite for development/build tooling.
- React for application panels, commands, and stateful UI.
- Three.js for scene graph, camera, picking, material presentation, and asset import/export integration.
- WebGPU as the preferred GPU backend; explicit WebGL 2 backend for compatibility.
- Web Workers for CPU terrain operations, compression, generation, and export preparation.
- IndexedDB for project metadata and autosave; evaluate OPFS for large local chunk stores.
- Local file import/export using standard file input/download flows, with File System Access API as a progressive enhancement where supported.

Keep the render loop and terrain GPU resources outside frequent React component rerenders. React should own application UI state; the renderer should own scene state and frame scheduling.

The stack is a proposal, not a package lock. Confirm current releases, licensing, framework compatibility, and mobile behaviour when the web repository is created.

## 3. Rendering fallback

At startup:

1. Check whether a WebGPU adapter and device can be obtained.
2. Query required limits and optional features.
3. Attempt the WebGPU renderer only if the application requirements are met.
4. Otherwise create the WebGL 2 renderer.
5. Query WebGL extensions such as EXT_color_buffer_float and anisotropic filtering.
6. If float render targets are unavailable, preserve CPU/worker editing and upload changed terrain textures/meshes.
7. Surface the active backend and any limitations in diagnostics.

Do not identify capability from user-agent strings. Feature detection and a small runtime capability report are the source of truth.

WebGL 2 has no compute stage. Use ping-pong framebuffer passes for eligible operations or CPU/worker computation with partial GPU uploads. Float sampling, float render-target support, and float linear filtering are separate capability questions.

## 4. CPU and GPU data flow

- Use a CPU document model and deterministic command implementation.
- Use workers for tile generation, compression, mesh building, and long simulations.
- Transfer buffers instead of copying large typed arrays repeatedly.
- Use SharedArrayBuffer only as an optional fast path behind cross-origin isolation.
- Maintain document and tile revision IDs; discard stale worker results.
- Never let a GPU preview become an untracked saved edit.
- Allow browser tab suspension and device loss; recover GPU caches from the project model.

## 5. Touch and responsive design

The browser client must support desktop and tablet layouts. Phone layout should be deliberately simplified rather than shrinking the desktop interface.

- Pointer Events for mouse, pen, and touch.
- Touch-friendly brush-size and orbit controls.
- Configurable one-finger/two-finger navigation.
- Avoid requiring hover to reveal essential controls.
- Respect device pixel ratio, but cap render resolution based on GPU and memory budgets.
- Provide a compact panel mode with a clear viewport-first layout.
- Avoid long-running synchronous work on the UI thread.

## 6. Offline behaviour

The editor should remain usable from a locally served or deployed browser application after initial load where browser security rules permit. A service worker can cache static application assets; local project persistence must not depend on service-worker availability. Provide explicit project download/export so the user's work is not trapped in origin storage.

## 7. Shared acceptance tests

The browser client must consume the same fixture documents and edit-command cases as the native application. At minimum compare brush output, tile boundaries, normal generation, material weights, SDF sign convention, and project save/load behaviour.

## 8. Repository creation checklist

When the browser repository is created:

- Add its own README, AGENTS.md, GEMINI.md, skill directory, test commands, and Actions.
- Link to this repository as the source of shared architecture and project-format contracts.
- Pin Node/package manager versions and dependencies.
- Include a WebGPU diagnostic page and a WebGL 2 compatibility test.
- Add automated tests for project round-trip and deterministic edit fixtures.
- Keep deployment secrets out of source control.
