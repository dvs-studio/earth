# Workspace agent skills

These skills use the Agent Skills directory convention: one folder per capability with a SKILL.md containing YAML frontmatter fields named name and description.

## Included project skills

- landscaper-3d — short project router and mandatory context.
- terrain-engine — terrain representation, sculpting, meshing, LOD, and simulation.
- terrain-ui — creative-tool workspace design and interaction.
- native-windows-build — C++20, CMake, MSVC, Direct3D 11, and GitHub Actions.
- web-terrain-client — the in-repository browser prototype, WebGPU/WebGL 2, workers, assets, and responsive UI.
- research-validation — source verification, algorithm comparison, and dependency review.

## Gemini CLI

Gemini CLI documents workspace skill discovery in .agents/skills and .gemini/skills. Use the project skill folder from the repository root and verify discovery with the CLI's skills command. See:

https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/skills.md

## Google AI Studio

Do not assume the browser-based AI Studio interface automatically discovers local repository skills. For a session in AI Studio, attach or paste AGENTS.md, the relevant architecture/specification documents, and the relevant SKILL.md files into the project context. Keep GEMINI.md as a concise entry point, but use the actual project docs as the source of truth.

## Skill maintenance

Keep each skill focused, action-oriented, and short enough to load only when relevant. Put long algorithm notes and API references in docs/ and link them from the skill instead of duplicating them.
