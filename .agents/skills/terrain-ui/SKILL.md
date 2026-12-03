---
name: terrain-ui
description: Use when designing or implementing Earth Sculptor's native or browser interface, including workspace layout, docking, tool shelves, inspectors, brush controls, responsive panels, touch input, accessibility, visual systems, and UX reviews.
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
10. Capture screenshots, critique against the brief, and revise visual mismatches.

## Avoid

- Generic admin-dashboard layouts.
- Decorative gradients that reduce terrain contrast.
- Tiny icons with no labels or accessible names.
- Hover-only essential controls.
- Panels that collapse into a cramped top-left toolbar.
- Tool settings that move unpredictably between modes.
- Colour-only status communication.

External design references are in docs/RESEARCH_AND_REFERENCES.md. Check licences before copying content.
