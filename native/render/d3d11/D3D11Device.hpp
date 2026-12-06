#pragma once

#ifdef _WIN32

#include <d3d11.h>
#include <dxgi.h>
#include <wrl/client.h>

#include <cstdint>
#include <string>

namespace landscaper::render::d3d11 {

struct D3D11Diagnostics {
  std::wstring adapterDescription;
  D3D_FEATURE_LEVEL featureLevel = D3D_FEATURE_LEVEL_11_0;
  bool initialized = false;
  bool deviceLost = false;
};

class D3D11Device {
 public:
  D3D11Device() = default;
  ~D3D11Device();

  D3D11Device(const D3D11Device&) = delete;
  D3D11Device& operator=(const D3D11Device&) = delete;

  bool initialize(HWND hwnd, uint32_t width, uint32_t height);
  void shutdown();
  bool resize(uint32_t width, uint32_t height);
  bool beginFrame(float clearR, float clearG, float clearB);
  bool endFrame();

  const D3D11Diagnostics& diagnostics() const { return diagnostics_; }
  ID3D11Device* device() const { return device_.Get(); }
  ID3D11DeviceContext* context() const { return context_.Get(); }

 private:
  bool createRenderTarget();

  HWND hwnd_ = nullptr;
  uint32_t width_ = 1280;
  uint32_t height_ = 720;
  Microsoft::WRL::ComPtr<ID3D11Device> device_;
  Microsoft::WRL::ComPtr<ID3D11DeviceContext> context_;
  Microsoft::WRL::ComPtr<IDXGISwapChain> swapChain_;
  Microsoft::WRL::ComPtr<ID3D11RenderTargetView> renderTargetView_;
  Microsoft::WRL::ComPtr<ID3D11Texture2D> depthTexture_;
  Microsoft::WRL::ComPtr<ID3D11DepthStencilView> depthStencilView_;
  D3D11Diagnostics diagnostics_{};
};

}  // namespace landscaper::render::d3d11

#endif  // _WIN32
