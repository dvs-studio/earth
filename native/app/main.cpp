#ifdef _WIN32

#include <windows.h>

#include <memory>
#include <string>

#include "assets/AssetManifest.hpp"
#include "core/TerrainDocument.hpp"
#include "render/d3d11/D3D11Device.hpp"
#include "ui/ToolDescriptors.hpp"
#include "volume/SurfaceNets.hpp"

namespace {

struct AppContext {
  landscaper::core::TerrainDocument doc{landscaper::core::TerrainPreset::Alpine};
  landscaper::assets::AssetManifest manifest{};
  landscaper::render::d3d11::D3D11Device d3d11{};
  float brushRadius = 8.0f;
};

LRESULT CALLBACK WindowProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
  auto* ctx = reinterpret_cast<AppContext*>(GetWindowLongPtrW(hwnd, GWLP_USERDATA));
  switch (msg) {
    case WM_SIZE:
      if (ctx && wParam != SIZE_MINIMIZED) {
        const uint32_t w = static_cast<uint32_t>(LOWORD(lParam));
        const uint32_t h = static_cast<uint32_t>(HIWORD(lParam));
        if (!ctx->d3d11.resize(w, h) && ctx->d3d11.diagnostics().deviceLost) {
          ctx->d3d11.initialize(hwnd, w, h);
        }
      }
      return 0;
    case WM_KEYDOWN:
      if (ctx) {
        const bool ctrl = (GetKeyState(VK_CONTROL) & 0x8000) != 0;
        if (ctrl && wParam == 'Z') {
          ctx->doc.undo();
        } else if (ctrl && wParam == 'Y') {
          ctx->doc.redo();
        } else if (wParam == VK_OEM_4) {
          ctx->brushRadius = ctx->brushRadius > 2.0f ? ctx->brushRadius - 1.0f : 1.0f;
        } else if (wParam == VK_OEM_6) {
          ctx->brushRadius = ctx->brushRadius < 32.0f ? ctx->brushRadius + 1.0f : 32.0f;
        }
      }
      return 0;
    case WM_DESTROY:
      PostQuitMessage(0);
      return 0;
    default:
      return DefWindowProcW(hwnd, msg, wParam, lParam);
  }
}

}  // namespace

int WINAPI wWinMain(HINSTANCE hInstance, HINSTANCE, PWSTR, int nCmdShow) {
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);

  WNDCLASSEXW wc{};
  wc.cbSize = sizeof(wc);
  wc.style = CS_HREDRAW | CS_VREDRAW;
  wc.lpfnWndProc = WindowProc;
  wc.hInstance = hInstance;
  wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
  wc.lpszClassName = L"Landscaper3DWindowClass";
  RegisterClassExW(&wc);

  auto app = std::make_unique<AppContext>();
  landscaper::assets::AssetManifest::loadFromFile("Assets/asset-manifest.json", app->manifest);
  (void)landscaper::ui::getToolDescriptors();
  (void)landscaper::volume::buildSurfaceNetsMesh(
      app->doc.sdf(),
      landscaper::core::kSdfDims,
      landscaper::core::kSdfOrigin,
      landscaper::core::kSdfVoxelSize);

  HWND hwnd = CreateWindowExW(
      0,
      wc.lpszClassName,
      L"Landscaper 3D — Native Windows Direct3D 11",
      WS_OVERLAPPEDWINDOW,
      CW_USEDEFAULT,
      CW_USEDEFAULT,
      1280,
      760,
      nullptr,
      nullptr,
      hInstance,
      nullptr);

  if (!hwnd) return 1;
  SetWindowLongPtrW(hwnd, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(app.get()));

  RECT rc{};
  GetClientRect(hwnd, &rc);
  const uint32_t initW = static_cast<uint32_t>(rc.right - rc.left);
  const uint32_t initH = static_cast<uint32_t>(rc.bottom - rc.top);

  if (!app->d3d11.initialize(hwnd, initW, initH)) {
    DestroyWindow(hwnd);
    return 1;
  }

  ShowWindow(hwnd, nCmdShow);
  UpdateWindow(hwnd);

  MSG msg{};
  bool running = true;
  while (running) {
    while (PeekMessageW(&msg, nullptr, 0, 0, PM_REMOVE)) {
      if (msg.message == WM_QUIT) {
        running = false;
        break;
      }
      TranslateMessage(&msg);
      DispatchMessageW(&msg);
    }
    if (!running) break;

    if (app->d3d11.beginFrame(0.08f, 0.11f, 0.14f)) {
      if (!app->d3d11.endFrame() && app->d3d11.diagnostics().deviceLost) {
        GetClientRect(hwnd, &rc);
        app->d3d11.initialize(hwnd, static_cast<uint32_t>(rc.right - rc.left), static_cast<uint32_t>(rc.bottom - rc.top));
      }
    }
  }

  app->d3d11.shutdown();
  return static_cast<int>(msg.wParam);
}

#endif  // _WIN32
