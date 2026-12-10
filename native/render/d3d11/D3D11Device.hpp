#pragma once

#ifdef _WIN32

#include <d3d11.h>
#include <dxgi.h>
#include <wrl/client.h>

#include <cstdint>
#include <string>
#include <vector>

namespace landscaper::render::d3d11 {

struct TerrainRenderVertex {
  float position[3]{};
  float normal[3]{0.0f, 1.0f, 0.0f};
  float color[3]{0.35f, 0.4f, 0.3f};
};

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
  bool drawTerrain(
      const std::vector<TerrainRenderVertex>& vertices,
      const std::vector<uint32_t>& indices,
      float orbitYaw,
      float orbitPitch,
      float cameraDistance,
      float viewportX,
      float viewportY,
      float viewportWidth,
      float viewportHeight);

  const D3D11Diagnostics& diagnostics() const { return diagnostics_; }
  ID3D11Device* device() const { return device_.Get(); }
  ID3D11DeviceContext* context() const { return context_.Get(); }

 private:
  bool createRenderTarget();
  bool createTerrainPipeline();

  HWND hwnd_ = nullptr;
  uint32_t width_ = 1280;
  uint32_t height_ = 720;
  Microsoft::WRL::ComPtr<ID3D11Device> device_;
  Microsoft::WRL::ComPtr<ID3D11DeviceContext> context_;
  Microsoft::WRL::ComPtr<IDXGISwapChain> swapChain_;
  Microsoft::WRL::ComPtr<ID3D11RenderTargetView> renderTargetView_;
  Microsoft::WRL::ComPtr<ID3D11Texture2D> depthTexture_;
  Microsoft::WRL::ComPtr<ID3D11DepthStencilView> depthStencilView_;
  Microsoft::WRL::ComPtr<ID3D11VertexShader> terrainVertexShader_;
  Microsoft::WRL::ComPtr<ID3D11PixelShader> terrainPixelShader_;
  Microsoft::WRL::ComPtr<ID3D11InputLayout> terrainInputLayout_;
  Microsoft::WRL::ComPtr<ID3D11Buffer> terrainVertexBuffer_;
  Microsoft::WRL::ComPtr<ID3D11Buffer> terrainIndexBuffer_;
  Microsoft::WRL::ComPtr<ID3D11Buffer> terrainConstantBuffer_;
  Microsoft::WRL::ComPtr<ID3D11RasterizerState> terrainRasterizerState_;
  Microsoft::WRL::ComPtr<ID3D11DepthStencilState> terrainDepthState_;
  uint32_t terrainVertexCapacity_ = 0;
  uint32_t terrainIndexCapacity_ = 0;
  D3D11Diagnostics diagnostics_{};
};

}  // namespace landscaper::render::d3d11

#endif  // _WIN32
