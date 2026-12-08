# Agent instructions — Landscaper 3D

## Mandatory reading

Before implementing or changing anything, read this file and the relevant project documents in full:

1. README.md
2. docs/PROJECT_BRIEF.md
3. docs/DECISIONS.md
4. docs/ARCHITECTURE.md
5. docs/FEATURE_ROADMAP.md
6. docs/ACTIVE_TASKS.md (current consolidated active queue and deferred items)
7. The focused specification for the subsystem being changed
8. The relevant skill under .agents/skills/

When a task crosses several systems, read every affected specification. Do not assume that an old conversation summary overrides current repository documents.

## Product boundaries

- Landscaper 3D is a focused terrain-authoring application, not a general-purpose game engine.
- This repository currently contains the active browser prototype plus shared contracts, agent guidance, and native Windows planning.
- The owner has explicitly directed that the browser prototype remain in `dvs-studio/earth` during this development stage. Do not split it into another repository unless the owner asks or the boundary is explicitly revised.
- The native Windows client is the next implementation target for Google AI Studio. It remains planned until native source and builds exist; do not imply it exists because its plan is detailed.
- Follow `docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md` in order. Do not independently redesign the native architecture or skip parity gates.
- Treat the browser prototype as the current behaviour/layout reference. Keep tool names, defaults, project semantics, material controls and workspace hierarchy aligned.
- Keep browser and future native clients aligned through documented terrain semantics, project-file versions, edit-command behaviour, and shared test fixtures.
- Preserve offline-first local authoring. Do not make login, a remote service, or a network connection mandatory for core editing.

## Truth and status discipline

Use these labels consistently:

- **Proposed:** a design recommendation that has not been accepted.
- **Accepted:** an owner-approved decision.
- **Prototype:** a working experiment that is not yet a production guarantee.
- **Implemented:** present in source and verified by tests or reproducible manual checks.
- **Deferred:** deliberately postponed.
- **Rejected:** considered and not selected; retain the reason.

A document is not proof that a feature exists. Do not claim a build succeeded without running it. Do not claim browser, GPU, or device compatibility without testing the relevant environment.

## Engineering rules

1. Inspect the current repository and recent commits before editing.
2. Verify current API and dependency behaviour against official documentation and source repositories. For fast-moving libraries, record the date checked and avoid unpinned floating dependencies in release builds.
3. Keep the editable terrain document independent of the renderer. A GPU resource is a cache or execution target, not the only copy of user work.
4. Give terrain algorithms a deterministic CPU reference implementation and tests before relying on backend-specific shader implementations.
5. Keep browser WebGPU, browser WebGL 2, and native Direct3D 11 capabilities behind explicit backend interfaces. Do not assume identical GPU features.
6. Treat GPU allocations, chunk residency, and background jobs as budgeted resources. Cancellation and device-loss recovery are required behaviours.
7. Make edits undoable, serialisable, and replayable. Use explicit edit commands rather than hidden mutations.
8. Avoid large one-shot changes. Implement and verify small vertical slices.
9. Preserve existing work. Never delete user data, assets, project files, or decisions merely to simplify the implementation.
10. Do not add a dependency until its purpose, licence, maintenance, platform support, and footprint have been reviewed.
11. Use RAII for native resources, explicit ownership for GPU handles, and checked arithmetic for file sizes and allocations.
12. Validate all imported file sizes, dimensions, offsets, indices, compression ratios, and path names before allocating or parsing.
13. Implement the CPU texture-mixer reference and deterministic randomisation before shader acceleration; use `docs/TEXTURE_LIBRARY_AND_MIXER.md` as the contract.
14. Use `public/assets/` as the shared source library; native install copies it to `Assets/` with relative paths intact.
15. AI-generated library assets must use image model/version 2.1 with exact provenance recorded. Do not silently substitute another generator.

## UI and interaction rules

- Design for terrain workspaces: persistent viewport, tool shelf, layer/scene controls, contextual inspector, and status/performance feedback.
- Keep the main viewport visually dominant. Panels may dock, collapse, resize, and remember their layout.
- Distinguish destructive operations and provide preview, undo, and clear feedback.
- Use consistent names for tools, commands, and their confirmation messages.
- Support mouse, keyboard, pen pressure where available, and touch in the browser client.
- Provide keyboard navigation, visible focus, scalable text, sufficient contrast, and status text that is not communicated by colour alone.
- Do not use generic dashboard cards as a substitute for a coherent creative application interface.
- Every tool button needs a ToolDescriptor-backed help tip: purpose, use case, short example, controls, modifiers and undo/preview behaviour. Support delayed hover, keyboard focus and 500–650 ms touch long press; opening help must not activate the tool.
- Keep the application bar, horizontal shelf below it, independent left/right panels, central viewport, right inspector and bottom status/history recognisably aligned across clients.

## Verification gates

For every code change, report:

- Files changed and the reason.
- Build command and actual result.
- Tests run and actual result.
- Any warnings or unsupported environments.
- Whether documentation, format versions, or shared contracts changed.

For renderer or algorithm work, compare at least one deterministic test fixture between the CPU reference and the target backend. For UI work, review screenshots at narrow, medium, and wide sizes and test keyboard and pointer interaction.

## Repository workflow

- Keep commits focused and descriptive.
- Keep README and relevant documents current after architectural decisions.
- Record material architectural decisions in docs/DECISIONS.md.
- Add or update tests when fixing a defect.
- Update the handover when a new AI engine or development session needs context.
- Do not invent branches, repositories, issue numbers, API capabilities, or test results.


## Current owner-directed execution command

Before starting the next AI Studio implementation session, read `docs/ACTIVE_TASKS.md` and execute `docs/AI_STUDIO_EXECUTION_COMMAND.md`. It is the current consolidated command for the two-ZIP feature reconciliation, Google Nano Banana 2.1 gallery generation, responsive floating-control collision repair, browser verification and native Windows stages. The model requirement is specifically Google Nano Banana 2.1; do not substitute another generator.


## Current active subsystem contracts

The complete procedural grass/flower PNG-card authoring and vegetation runtime system is ACTIVE. The earlier grass-card editor/template deferral is cancelled by the owner's 2026-12-08 clarification. Read `docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md` before implementing vegetation.

Before changing layers/materials, read `docs/LAYER_AND_MATERIAL_ARCHITECTURE_AUDIT.md`, `docs/MATERIAL_MIXER_AND_PAINT_WORKFLOW.md` and `docs/TEXTURE_LIBRARY_AND_MIXER.md`. Surface and Cave use one shared domain-aware Photoshop-style layer manager. Manual Paint and Material Mixer are separate tools/input paths. Material Mixer procedurally auto-tiles/mixes gallery materials and applies the previewed result directly to the selected active layer. Layer Fill is a per-layer grayscale-displacement contribution slider, not a brush or bucket tool. Surface and Cave layers may blend/flatten only within their own domain.

Before changing roads, rivers, bridges, tunnels or construction export, read `docs/PATH_SYSTEM_AND_EXPORT.md` and `docs/CAVE_AND_TUNNEL_WORKFLOW.md`. These use one shared spline editor but different type-specific apply/export lifecycles. Before changing cave-mouth transitions or volcanic vents/craters, also read `docs/MATERIAL_MIXER_AND_PAINT_WORKFLOW.md` and `docs/VOLCANIC_FEATURE_PINS.md`.

Before changing water export, read `docs/OCEAN_MODIFIER_AND_EXPORT.md`. Ocean may animate in preview, but exported water is always a flat transparent water-level plane.

All items in `docs/ACTIVE_TASKS.md` are active and pending unless explicitly marked Implemented (verified) with source and test evidence. Previous deferral text in older handovers is superseded by these current owner instructions.


## Additional subsystem specifications — 2026-12-07

When changing vegetation card authoring, distribution, particle systems, manual scatter layers or instance memory, read docs/VEGETATION_DISTRIBUTION_AND_LAYERS.md. When changing the water plane, Ocean modifier, Water Level controls, water material bounds or water export, read docs/OCEAN_MODIFIER_AND_EXPORT.md. When changing layers/material mixing, read docs/LAYER_AND_MATERIAL_ARCHITECTURE_AUDIT.md. When changing roads, rivers, bridges or tunnels, read docs/PATH_SYSTEM_AND_EXPORT.md and docs/CAVE_AND_TUNNEL_WORKFLOW.md. These are all active owner-approved requirements.

The current owner UI decisions supersede earlier sizing guidance: horizontal shelf with horizontal scrolling; 60×60 CSS px default minimum tool-button size configurable in Settings; independent Interface Scale setting. The Ocean animation toggle belongs in Water Level controls, not general Settings.

## Authoritative owner corrections — active-layer Mixer, Layer Fill and volcanic pins (2026-12-08)

The latest dated owner clarification and the focused specs below override all older conflicting task text.
- Manual Paint is brush/stroke-driven and writes only the selected layer's paint payload.
- Material Mixer is procedural gallery-texture auto-tiling and source mixing on the exact selected active layer. It uses Surface slope/elevation/weight/noise or Cave SDF/classification masks, previews live and has Apply/Cancel. It is not a layer or a paint brush.
- Layer Fill is a per-layer grayscale-displacement contribution slider. 0% means no contribution; 100% means full contribution. All eligible grayscale sources combine into one final displacement output. It is not a separate Fill tool.
- Opacity, Layer Fill, Layer Blend Mode, Material Source Mix and Cave Opening Blend are distinct properties/operations.
- Surface layers blend/flatten only with Surface; Cave layers only with compatible Cave layers in the same Cave owner. Never cross-merge.
- Cave–Landscape Opening Blend is a separate geometry/material transition that preserves actual Cave geometry.
- Read docs/VOLCANIC_FEATURE_PINS.md for two different virtual pins: Vent & Hornito Cluster (1–3 seeded structures with generated internal depth and no manual depth/material/paint controls) and Procedural Crater (one crater per pin). Both snap to Surface/Cave, remain editable/repositionable and merge only in export output.
- Older statements naming “Displacement Influence Fill only”, routing Surface Mixer to the topmost layer, or prohibiting gallery-texture auto-fill are superseded. Do not use them as current coding instructions.
