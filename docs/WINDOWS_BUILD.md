# Native Windows build and GitHub Actions

**Status:** Build contract prepared; application source has not yet been scaffolded.

## 1. Target environment

- Windows x64.
- Visual Studio 2022 C++ toolchain / MSVC.
- Windows SDK containing Direct3D 11 headers and libraries.
- CMake-based project.
- C++20 minimum language mode for the planned application core.

The first desktop backend is Direct3D 11. D3D11 is provided by the Windows SDK; do not add the legacy DirectX SDK as a build prerequisite unless a specific dependency requires it.

## 2. Developer build

From a Visual Studio Developer PowerShell or a shell where CMake and MSVC are available:

    cmake -S . -B build -G "Visual Studio 17 2022" -A x64
    cmake --build build --config Release --parallel
    ctest --test-dir build -C Release --output-on-failure

For development:

    cmake -S . -B build-debug -G "Visual Studio 17 2022" -A x64 -DCMAKE_CONFIGURATION_TYPES=Debug
    cmake --build build-debug --config Debug --parallel
    ctest --test-dir build-debug -C Debug --output-on-failure

Use an x64 build first. Add ARM64 only after the dependency and renderer matrix has been validated.

## 3. CMake project expectations

The native source scaffold must add a root CMakeLists.txt and should:

- Declare a named project and enable CXX.
- Set CMAKE_CXX_STANDARD to 20, require the standard, and disable compiler extensions.
- Use explicit target-level include directories and libraries.
- Link required Windows libraries such as d3d11, dxgi, and dxguid only where used.
- Compile shaders as a build dependency or include a documented runtime compilation strategy.
- Define application and test targets.
- Define install rules for the executable, required runtime DLLs, configuration, shaders, and assets.
- Keep warnings enabled and treat important warnings as failures in CI.
- Avoid absolute developer paths.

Do not place platform APIs in the portable document and algorithm layers.

## 4. Workflow behaviour

The repository includes .github/workflows/windows-build.yml. It uses a hosted Windows runner and current major versions of checkout and upload-artifact. It checks for CMakeLists.txt first:

- Before the native source exists, it reports that the source scaffold is not present and completes a documentation-only run without claiming a binary was built.
- Once CMakeLists.txt is added, it configures, builds, runs CTest, stages install output, archives the package, and uploads it as a workflow artifact.

The initial workflow is a scaffold and has not yet been exercised by a GitHub Actions run. After the first native source commit, verify the real workflow run and adjust it against the actual CMake targets.

## 5. Release packaging rules

- Build Release x64.
- Include only distributable runtime files.
- Stage via CMake install rules rather than copying arbitrary build-directory contents.
- Package with a versioned filename containing commit SHA and architecture.
- Upload build artifacts for testing; do not create a public Release automatically.
- Sign installers or executables only when a release-signing process exists.
- Generate checksums for published packages.

## 6. CI quality gates

- CMake configure succeeds.
- MSVC compile succeeds.
- CTest succeeds.
- Packaging stage is non-empty.
- Artifact upload succeeds.
- Build log contains no unexpected compiler errors or ignored test failures.

Later add format/lint checks, dependency scanning, static analysis, and a second configuration such as Debug. Avoid adding unverified third-party build scripts before the initial native project can compile.

## 7. Runner and action maintenance

Hosted runner images and GitHub Action major versions change. Re-check official action release pages and runner documentation before updating the workflow. If using self-hosted runners with Node 24-based Actions, ensure the runner version meets the action's stated minimum. Pin actions to reviewed commit SHAs for high-assurance release workflows.


## 8. Native implementation authority

The ordered native feature and coding plan is [docs/NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md](NATIVE_WINDOWS_IMPLEMENTATION_PLAN.md). Google AI Studio must follow its Stage 0–6 sequence, use the browser prototype as the behaviour/layout reference, and update [docs/CLIENT_PARITY_MATRIX.md](CLIENT_PARITY_MATRIX.md) after each vertical slice. The chosen native UI direction is a customised Dear ImGui docking workspace over Win32/D3D11; pin and record the reviewed revision and licence before adding it. Keep the document/algorithm core independent of the UI framework and D3D11.

The Windows install package must include the same asset source tree used by the browser: copy `public/assets/` to `Assets/` preserving relative paths. Native gallery and browser gallery consume the same generated manifest schema and stable asset IDs. No Windows-only duplicate texture set is permitted.

The native client must implement the browser reference's current tool and project semantics: Float32 heightfield, brush alpha stamp/tile influence, height/slope constraints, PBR triplanar material layers, live height displacement/bump preview, undoable displacement bake, spline profiles, masked scatter, SDF brushes, 16-bit heightmap export and project persistence. Follow the staged plan; do not attempt all features in one unbuildable change.
