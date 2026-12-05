---
name: terrain-ui
description: Use when designing or implementing Landscaper 3D's native or browser interface, including workspace layout, docking, tool shelves, inspectors, brush controls, responsive panels, touch input, accessibility, visual systems, and UX reviews.
---

# Terrain authoring UI skill

## Required context

Read docs/UI_UX_DESIGN.md, docs/PROJECT_BRIEF.md, and AGENTS.md.

## Design method

1. Identify the user's current editing task and the information needed to complete it.
2. Start with the viewport, tool flow, and panel hierarchy; do not begin by building generic cards.
3. Propose named colour, type, spacing, and panel tokens before coding.
4. Keep the terrain viewport dominant and the tool shelf predictable.
5. Show context-specific settings in a consistent inspector.
6. Make destructive actions visible, previewable, and undoable.
7. Design empty, loading, processing, error, success, and device-capability states.
8. Support keyboard use and visible focus; make touch controls intentional on browser devices.
9. Review at 320, 768, 1024, 1440, and ultrawide widths.
10. Keep the context-sensitive tool shelf below the application bar and horizontally scrollable; preserve independent left-shelf and right-inspector toggles.
11. Keep touch targets near 44 px, ensure view presets remain available on phones, and distinguish one-finger tool strokes from orbit/navigation mode.
12. Expose alpha mask and brush tile selection with preview, stamp/tile mode, repeat, rotation, inversion, and slope/elevation filters.
13. Present texture assets in a fetch-indexed gallery with loading, empty, and error feedback.
14. Make the PBR surface/height texture controls explain the difference between live shader preview and baked editable displacement.
15. Capture screenshots, critique against the brief, and revise visual mismatches.
16. Maintain a ToolDescriptor registry for every tool; each entry explains purpose, use case, a concrete example, controls/modifiers, brush tip and undo/preview behaviour.
17. Show help on delayed mouse hover and keyboard focus; on touch use a 500–650 ms long press that opens help without activating the tool. Provide a visible info affordance too.
18. Keep browser and native workspace hierarchy, labels, relative controller placement, icon meanings and control defaults aligned.
19. Use a material layer stack with clear blend/mask/randomisation controls; do not introduce a node graph before the layer workflow is proven.

## Avoid

- Generic admin-dashboard layouts.
- Decorative gradients that reduce terrain contrast.
- Tiny icons with no labels or accessible names.
- Hover-only essential controls.
- Panels that collapse into a cramped top-left toolbar.
- Tool settings that move unpredictably between modes.
- Colour-only status communication.

External design references are in docs/RESEARCH_AND_REFERENCES.md. Check licences before copying content.
