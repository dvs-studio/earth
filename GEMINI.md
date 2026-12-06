# Gemini workspace instructions

Read AGENTS.md first. It is the controlling project instruction file.

Before code work, read README.md, docs/PROJECT_BRIEF.md, docs/DECISIONS.md, docs/ARCHITECTURE.md, docs/FEATURE_ROADMAP.md, and the focused subsystem document. Activate the matching workspace skill from .agents/skills/ when available.

This repository currently contains the active React/TypeScript/Three.js browser prototype as well as the shared project specification and agent guidance. The owner explicitly directed that browser development continue here during this stage. The native Windows C++20/CMake/Direct3D 11 client remains planned and must not be confused with the browser prototype.

Preserve the one logical terrain-document model across all renderers. Do not treat GPU textures as the only saved copy of terrain. Do not mark proposals as implemented. Check official, current documentation before adopting new dependencies or APIs.

For each task: inspect first, propose a small implementation sequence, make a minimal vertical slice, run checks, update the relevant MD files, and report actual results. Keep docs/CONVERSATION_HANDOVER.md updated at major milestones.

If running in Google AI Studio rather than Gemini CLI, make sure the current project documents and relevant SKILL.md files are actually included in the Studio context. Do not assume that AI Studio automatically discovers local workspace skills.


## Google AI Studio native-client assignment

Treat `docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md` as the ordered development authority and `docs/CLIENT_PARITY_MATRIX.md` as the parity ledger. Read `docs/TEXTURE_LIBRARY_AND_MIXER.md` before material work. Use the browser application as behaviour and visual reference, not as code to copy into C++. Build the native C++20/Win32/Direct3D 11 client in ordered, buildable vertical slices. The plan selects a customised Dear ImGui docking workspace as the initial native UI framework; pin and record the reviewed revision/licence. Do not replace the plan with a different toolkit or architecture without a documented decision.

Generate the starter texture library with image model/version 2.1 exactly as directed in the native plan. Record model provenance, validate seamless edges and PBR map alignment, and place outputs in the specified `public/assets/` folders. Native packaging copies the same assets to `Assets/`. If model 2.1 is unavailable, report the blocker instead of substituting another model.

The owner will test the browser client while AI Studio develops Windows. Preserve matching tool names, workspace placement, tooltip examples, brush controls, project semantics and shared fixtures. Update `docs/IMPLEMENTATION_STATUS.md`, `docs/CLIENT_PARITY_MATRIX.md`, `docs/CONVERSATION_HANDOVER.md` and the single `docs/DEBUG_LOG.md` at milestones.

## Current owner-directed execution command

For the next implementation run, follow `docs/AI_STUDIO_EXECUTION_COMMAND.md` in full. It consolidates the previously agreed 6:06/6:09 ZIP merge, shared brush/terrain features, required Google Nano Banana 2.1 image-generation deliverables, asset validation/gallery population, and the reported floating-button overlap defect. Do not claim generated assets or UI parity until files and tests prove them.
