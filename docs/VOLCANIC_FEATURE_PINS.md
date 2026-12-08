# Procedural Volcanic Feature Pins

**Status:** Accepted owner direction, 2026-12-08. This is a separate procedural feature system, not a mode of the regular Cave tool.

## 1. Product boundary

Volcanic features are created by two dedicated virtual pin types. They attach to the landscape or a Cave surface as persistent editable scene objects. Their generated result merges into the exported landscape representation, but the original pins and parameters remain in the editable project after export.

Use the clay/procedural-material technology associated with the base-layer system for generated surface appearance. Internal terrain/SDF generation technology may be reused where appropriate, but the feature types, controls and interaction remain separate from normal Cave authoring. They are not cave paths, cave brushes, paint strokes or ordinary sculpting holes.

## 2. Pin Type A — Volcanic Vent & Hornito Cluster

One pin procedurally generates a cluster of **one to three** small volcanic vent/opening and hornito-like structures.

- Structure count randomises between 1 and 3 per pin.
- Structures form procedurally and create their own small openings/holes in the host terrain or Cave surface.
- The generator chooses the feature depth automatically.
- Do not expose a manual depth, depth-radius, excavation-depth or penetration slider.
- Depth and structural variation are derived internally from the pin's deterministic randomisation seed. Rerolling the seed may choose a new valid depth/shape; locking the seed preserves the result.
- Use the existing clay procedural base-material technology. Do not expose a manual paint brush, custom texture picker or per-feature manual material assignment.
- The only feature-specific manual appearance control is the blend value controlling how the generated feature transitions into its host Surface or Cave surroundings.
- Normal pin placement/repositioning and randomisation seed controls remain available.
- Do not expose ordinary Cave sculpting controls or arbitrary paint/material controls.

## 3. Pin Type B — Procedural Crater

A separate advanced object pin generates **exactly one parametric procedural crater object per pin**. It is not subject to the 1–3 Vent & Hornito cluster rule. Users create multiple craters by placing multiple independent crater pins. Keep the crater tool name, icon, data type, parameter UI and procedural generator distinct from the Vent & Hornito pin.

## 4. Shared virtual-pin behaviour

- Pins snap reliably to the nearest visible valid host surface, with a clear placement preview and normal/alignment feedback.
- Valid hosts include ordinary landscape Surface geometry and Cave surfaces. Resolve the visible hit surface, owning Cave and local attachment transform; do not snap through a visible surface to an unrelated hidden/back-facing surface.
- Pins retain stable IDs, pin type, owner/domain, local attachment transform, randomisation seed, blend value and type-specific parameters.
- Moving or rotating a pin updates generated preview deterministically. Repositioning remains possible after generation.
- Generated geometry appears in the viewport and remains selectable through the pin/outline with its own contextual controls.
- Pins remain persistent project objects. Never replace them with irreversible terrain mutations during interactive editing.
- Export evaluates generated geometry and merges/attaches the result to the exported landscape as required, without deleting or mutating the source pins.
- Repeated exports of the same project/seed do not alter or duplicate source features.
- Undo/redo covers placement, repositioning, seed changes, parameter edits and deletion.

## 5. Data and implementation constraints

Use separate serializable types with a discriminated type such as vent-hornito or crater and type-specific payloads. Each pin owns its seed and generated state. Rebuild generated geometry from pin data after save/reopen; renderer meshes are derived caches, not the source of truth.

The Vent & Hornito pin must not store a user-editable depth property. An internal cached depth may exist for reproducibility/performance only when derived from the seed and hidden from artist controls. Its manual feature-specific control is the host blend value. The crater pin uses its own parametric settings and is not constrained by the Vent & Hornito count rule.

Do not create a generic Volcano button that ambiguously chooses between both objects. The user must deliberately choose one of the two pin types.

## 6. Acceptance criteria

- The tool shelf/gallery exposes two clearly named pin types.
- A Vent & Hornito pin generates exactly one, two or three deterministic small structures/openings.
- The Vent & Hornito generator selects depth internally from its seed; there is no user depth, paint or material selection UI.
- Changing host blend changes only the transition into the host terrain/Cave surface.
- A Crater pin creates exactly one parametric crater object.
- Both pin types snap to Surface and Cave hit surfaces, persist through save/reopen and remain repositionable.
- Export includes generated geometry while the editable project retains the original pins.
- Repeated exports do not mutate or duplicate the source pins.
- Browser implementation is tested before native parity is declared.
