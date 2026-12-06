---
name: native-windows-build
description: Use when creating or debugging Landscaper 3D's native Windows application, C++20 code, CMake targets, MSVC builds, Direct3D 11 resources, shader compilation, Windows packaging, or GitHub Actions workflows.
---

# Native Windows build skill

## Required context

Read docs/WINDOWS_BUILD.md, docs/ARCHITECTURE.md, AGENTS.md, and the current workflow.

## Build sequence

1. Inspect the root CMake project and all install/test targets.
2. Configure with Visual Studio 2022 x64.
3. Build Release and Debug as relevant.
4. Run CTest and record actual output.
5. Check that CMake install stages all required runtime files, shaders, and assets.
6. Create and inspect the portable ZIP.
7. Verify the GitHub Actions artifact on a real workflow run.

## Direct3D 11 rules

- Probe device creation and feature level.
- Query format support before binding typed UAV resources.
- Keep compute and tessellation optional when the target feature set does not support them.
- Use explicit COM ownership and release resources through RAII.
- Handle device removal/reset and recreate disposable GPU caches from document data.
- Avoid requiring the legacy DirectX SDK for standard D3D11 application builds.

## GitHub Actions rules

- Use least-privilege workflow permissions.
- Keep secrets out of workflow logs.
- Review action release notes and pin full commit SHAs for production releases.
- Keep the source-not-yet-created guard only while the native app has no CMakeLists.txt.
- Once source exists, fail on an empty staged install package.


## Required project-specific plan

Before native coding, read `docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md`, `docs/CLIENT_PARITY_MATRIX.md`, `docs/TEXTURE_LIBRARY_AND_MIXER.md`, `docs/PROJECT_FORMAT_AND_INTERCHANGE.md`, and inspect the browser source. Follow the plan's Stage 0–6 sequence. Use the browser app as the behaviour/layout reference. Keep C++ core independent of Win32, D3D11 and ImGui. The selected initial UI direction is a customised Dear ImGui docking workspace; pin and record the dependency revision/licence.

For each vertical slice, add shared fixture tests, update the parity matrix and implementation ledger, run Debug/Release builds and CTest, and inspect the installed ZIP. The native installer must copy `public/assets/` to `Assets/` with relative paths intact. Do not mark browser/native parity without matching fixture and manual interaction evidence.
