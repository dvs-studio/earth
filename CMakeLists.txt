cmake_minimum_required(VERSION 3.24)
project(Landscaper3D VERSION 0.1.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

include(CTest)

# Core deterministic CPU terrain, SDF, and Texture Mixer library (platform-independent)
add_library(landscaper_core STATIC
  native/core/TerrainDocument.cpp
  native/core/TextureMixer.cpp
  native/core/VegetationSystem.cpp
  native/core/VolcanicPins.cpp
  native/core/WaterAndExport.cpp
  native/volume/SurfaceNets.cpp
  native/volume/CaveAndTunnel.cpp
  native/assets/AssetManifest.cpp
)
target_include_directories(landscaper_core PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/native)
if(MSVC)
  target_compile_options(landscaper_core PRIVATE /W4 /permissive-)
else()
  target_compile_options(landscaper_core PRIVATE -Wall -Wextra -Wpedantic)
endif()

# UI-independent descriptor & workspace state library
add_library(landscaper_ui STATIC
  native/ui/ToolDescriptors.cpp
)
target_link_libraries(landscaper_ui PUBLIC landscaper_core)
target_include_directories(landscaper_ui PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/native)

# Native Windows Direct3D 11 backend and WinMain desktop host
if(WIN32)
  # Dear ImGui is the native desktop workspace layer. Pin a tagged release instead
  # of tracking master so UI/backend changes remain reviewable and reproducible.
  include(FetchContent)
  FetchContent_Declare(
    dear_imgui
    GIT_REPOSITORY https://github.com/ocornut/imgui.git
    GIT_TAG v1.93.1
    GIT_SHALLOW TRUE
  )
  FetchContent_GetProperties(dear_imgui)
  if(NOT dear_imgui_POPULATED)
    FetchContent_Populate(dear_imgui)
  endif()

  add_library(landscaper_imgui STATIC
    ${dear_imgui_SOURCE_DIR}/imgui.cpp
    ${dear_imgui_SOURCE_DIR}/imgui_draw.cpp
    ${dear_imgui_SOURCE_DIR}/imgui_tables.cpp
    ${dear_imgui_SOURCE_DIR}/imgui_widgets.cpp
    ${dear_imgui_SOURCE_DIR}/backends/imgui_impl_win32.cpp
    ${dear_imgui_SOURCE_DIR}/backends/imgui_impl_dx11.cpp
  )
  target_include_directories(landscaper_imgui PUBLIC
    ${dear_imgui_SOURCE_DIR}
    ${dear_imgui_SOURCE_DIR}/backends
  )
  target_link_libraries(landscaper_imgui PUBLIC d3d11 dxgi imm32)
  target_compile_definitions(landscaper_imgui PRIVATE UNICODE _UNICODE WIN32_LEAN_AND_MEAN NOMINMAX)

  add_library(landscaper_d3d11 STATIC
    native/render/d3d11/D3D11Device.cpp
  )
  target_link_libraries(landscaper_d3d11 PUBLIC landscaper_core d3d11 dxgi d3dcompiler)
  target_compile_definitions(landscaper_d3d11 PRIVATE UNICODE _UNICODE WIN32_LEAN_AND_MEAN NOMINMAX)
  if(MSVC)
    target_compile_options(landscaper_d3d11 PRIVATE /W4 /permissive-)
  endif()

  add_executable(landscaper_app WIN32
    native/app/main.cpp
  )
  target_link_libraries(landscaper_app PRIVATE landscaper_d3d11 landscaper_ui landscaper_imgui user32 gdi32 shell32)
  target_compile_definitions(landscaper_app PRIVATE UNICODE _UNICODE WIN32_LEAN_AND_MEAN NOMINMAX)
  if(MSVC)
    target_compile_options(landscaper_app PRIVATE /W4 /permissive-)
  endif()

  install(TARGETS landscaper_app RUNTIME DESTINATION .)
endif()

# Deterministic CPU unit tests (runs on both Windows CI and POSIX hosts)
enable_testing()
add_executable(landscaper_tests
  tests/unit/test_core.cpp
)
target_link_libraries(landscaper_tests PRIVATE landscaper_ui landscaper_core)
if(MSVC)
  target_compile_options(landscaper_tests PRIVATE /W4 /permissive-)
else()
  target_compile_options(landscaper_tests PRIVATE -Wall -Wextra -Wpedantic)
endif()

add_test(
  NAME landscaper_unit_tests
  COMMAND landscaper_tests --assets "${CMAKE_CURRENT_SOURCE_DIR}/public/assets"
)

install(DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}/public/assets/" DESTINATION Assets)
install(FILES README.md LICENSE DESTINATION . OPTIONAL)
