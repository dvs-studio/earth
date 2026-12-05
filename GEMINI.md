# Gemini workspace instructions

Read AGENTS.md first. It is the controlling project instruction file.

Before code work, read README.md, docs/PROJECT_BRIEF.md, docs/DECISIONS.md, docs/ARCHITECTURE.md, docs/FEATURE_ROADMAP.md, and the focused subsystem document. Activate the matching workspace skill from .agents/skills/ when available.

This repository currently contains the active React/TypeScript/Three.js browser prototype as well as the shared project specification and agent guidance. The owner explicitly directed that browser development continue here during this stage. The native Windows C++20/CMake/Direct3D 11 client remains planned and must not be confused with the browser prototype.

Preserve the one logical terrain-document model across all renderers. Do not treat GPU textures as the only saved copy of terrain. Do not mark proposals as implemented. Check official, current documentation before adopting new dependencies or APIs.

For each task: inspect first, propose a small implementation sequence, make a minimal vertical slice, run checks, update the relevant MD files, and report actual results. Keep docs/CONVERSATION_HANDOVER.md updated at major milestones.

If running in Google AI Studio rather than Gemini CLI, make sure the current project documents and relevant SKILL.md files are actually included in the Studio context. Do not assume that AI Studio automatically discovers local workspace skills.
