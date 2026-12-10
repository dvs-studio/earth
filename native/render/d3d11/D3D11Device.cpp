#ifdef _WIN32

#include "D3D11Device.hpp"

#include <algorithm>
#include <cstddef>
#include <limits>
#include <cstring>

#include <d3dcompiler.h>
#include <DirectXMath.h>

namespace landscaper::render::d3d11 {

D3D11Device::~D3D11Device() {
  shutdown();
}

bool D3D11Device::initialize(HWND hwnd, uint32_t width, uint32_t height) {
  shutdown();
  hwnd_ = hwnd;
  width_ = std::max(1u, width);
  height_ = std::max(1u, height);

  DXGI_SWAP_CHAIN_DESC scDesc{};
  scDesc.BufferCount = 2;
  scDesc.BufferDesc.Width = width_;
  scDesc.BufferDesc.Height = height_;
  scDesc.BufferDesc.Format = DXGI_FORMAT_R8G8B8A8_UNORM;
  scDesc.BufferUsage = DXGI_USAGE_RENDER_TARGET_OUTPUT;
  scDesc.OutputWindow = hwnd_;
  scDesc.SampleDesc.Count = 1;
  scDesc.Windowed = TRUE;
  scDesc.SwapEffect = DXGI_SWAP_EFFECT_DISCARD;

  UINT createFlags = D3D11_CREATE_DEVICE_BGRA_SUPPORT;
#if defined(_DEBUG)
  createFlags |= D3D11_CREATE_DEVICE_DEBUG;
#endif

  const D3D_FEATURE_LEVEL levels[] = {
      D3D_FEATURE_LEVEL_11_1,
      D3D_FEATURE_LEVEL_11_0,
      D3D_FEATURE_LEVEL_10_1,
  };

  HRESULT hr = D3D11CreateDeviceAndSwapChain(
      nullptr,
      D3D_DRIVER_TYPE_HARDWARE,
      nullptr,
      createFlags,
      levels,
      static_cast<UINT>(sizeof(levels) / sizeof(levels[0])),
      D3D11_SDK_VERSION,
      &scDesc,
      swapChain_.ReleaseAndGetAddressOf(),
      device_.ReleaseAndGetAddressOf(),
      &diagnostics_.featureLevel,
      context_.ReleaseAndGetAddressOf());

  if (FAILED(hr)) {
    hr = D3D11CreateDeviceAndSwapChain(
        nullptr,
        D3D_DRIVER_TYPE_WARP,
        nullptr,
        createFlags & ~D3D11_CREATE_DEVICE_DEBUG,
        levels,
        static_cast<UINT>(sizeof(levels) / sizeof(levels[0])),
        D3D11_SDK_VERSION,
        &scDesc,
        swapChain_.ReleaseAndGetAddressOf(),
        device_.ReleaseAndGetAddressOf(),
        &diagnostics_.featureLevel,
        context_.ReleaseAndGetAddressOf());
  }

  if (FAILED(hr)) {
    return false;
  }

  Microsoft::WRL::ComPtr<IDXGIDevice> dxgiDevice;
  if (SUCCEEDED(device_.As(&dxgiDevice))) {
    Microsoft::WRL::ComPtr<IDXGIAdapter> adapter;
    if (SUCCEEDED(dxgiDevice->GetAdapter(&adapter))) {
      DXGI_ADAPTER_DESC desc{};
      if (SUCCEEDED(adapter->GetDesc(&desc))) {
        diagnostics_.adapterDescription = desc.Description;
      }
    }
  }

  if (!createRenderTarget() || !createTerrainPipeline()) {
    shutdown();
    return false;
  }

  diagnostics_.initialized = true;
  diagnostics_.deviceLost = false;
  return true;
}

bool D3D11Device::createRenderTarget() {
  if (!swapChain_ || !device_) return false;
  renderTargetView_.Reset();
  depthStencilView_.Reset();
  depthTexture_.Reset();

  Microsoft::WRL::ComPtr<ID3D11Texture2D> backBuffer;
  HRESULT hr = swapChain_->GetBuffer(0, IID_PPV_ARGS(&backBuffer));
  if (FAILED(hr)) return false;

  hr = device_->CreateRenderTargetView(backBuffer.Get(), nullptr, renderTargetView_.ReleaseAndGetAddressOf());
  if (FAILED(hr)) return false;

  D3D11_TEXTURE2D_DESC depthDesc{};
  depthDesc.Width = width_;
  depthDesc.Height = height_;
  depthDesc.MipLevels = 1;
  depthDesc.ArraySize = 1;
  depthDesc.Format = DXGI_FORMAT_D24_UNORM_S8_UINT;
  depthDesc.SampleDesc.Count = 1;
  depthDesc.Usage = D3D11_USAGE_DEFAULT;
  depthDesc.BindFlags = D3D11_BIND_DEPTH_STENCIL;

  hr = device_->CreateTexture2D(&depthDesc, nullptr, depthTexture_.ReleaseAndGetAddressOf());
  if (FAILED(hr)) return false;

  hr = device_->CreateDepthStencilView(depthTexture_.Get(), nullptr, depthStencilView_.ReleaseAndGetAddressOf());
  return SUCCEEDED(hr);
}

bool D3D11Device::createTerrainPipeline() {
  if (!device_) return false;

  static constexpr char kVertexShader[] = R"(
    cbuffer TerrainFrame : register(b0) {
      float4x4 uViewProjection;
      float4 uSunDirection;
    };
    struct VSInput {
      float3 position : POSITION;
      float3 normal : NORMAL;
      float3 color : COLOR0;
    };
    struct VSOutput {
      float4 position : SV_POSITION;
      float3 normal : TEXCOORD0;
      float3 color : COLOR0;
    };
    VSOutput VSMain(VSInput input) {
      VSOutput output;
      output.position = mul(float4(input.position, 1.0), uViewProjection);
      output.normal = input.normal;
      output.color = input.color;
      return output;
    }
  )";

  static constexpr char kPixelShader[] = R"(
    cbuffer TerrainFrame : register(b0) {
      float4x4 uViewProjection;
      float4 uSunDirection;
    };
    struct PSInput {
      float4 position : SV_POSITION;
      float3 normal : TEXCOORD0;
      float3 color : COLOR0;
    };
    float4 PSMain(PSInput input) : SV_TARGET {
      float3 n = normalize(input.normal);
      float3 lightDir = normalize(-uSunDirection.xyz);
      float diffuse = saturate(dot(n, lightDir));
      float hemispheric = saturate(n.y) * 0.18;
      float lighting = 0.30 + diffuse * 0.70 + hemispheric;
      float3 albedo = input.color;
      float3 lit = albedo * lighting;
      return float4(saturate(lit), 1.0);
    }
  )";

  Microsoft::WRL::ComPtr<ID3DBlob> vertexBlob;
  Microsoft::WRL::ComPtr<ID3DBlob> pixelBlob;
  Microsoft::WRL::ComPtr<ID3DBlob> errors;
  UINT compileFlags = D3DCOMPILE_ENABLE_STRICTNESS;
#if defined(_DEBUG)
  compileFlags |= D3DCOMPILE_DEBUG | D3DCOMPILE_SKIP_OPTIMIZATION;
#endif

  HRESULT hr = D3DCompile(
      kVertexShader, sizeof(kVertexShader) - 1, "LandscaperTerrainVS", nullptr, nullptr,
      "VSMain", "vs_4_0", compileFlags, 0,
      vertexBlob.ReleaseAndGetAddressOf(), errors.ReleaseAndGetAddressOf());
  if (FAILED(hr)) {
    if (errors) OutputDebugStringA(static_cast<const char*>(errors->GetBufferPointer()));
    return false;
  }

  errors.Reset();
  hr = D3DCompile(
      kPixelShader, sizeof(kPixelShader) - 1, "LandscaperTerrainPS", nullptr, nullptr,
      "PSMain", "ps_4_0", compileFlags, 0,
      pixelBlob.ReleaseAndGetAddressOf(), errors.ReleaseAndGetAddressOf());
  if (FAILED(hr)) {
    if (errors) OutputDebugStringA(static_cast<const char*>(errors->GetBufferPointer()));
    return false;
  }

  hr = device_->CreateVertexShader(
      vertexBlob->GetBufferPointer(), vertexBlob->GetBufferSize(), nullptr,
      terrainVertexShader_.ReleaseAndGetAddressOf());
  if (FAILED(hr)) return false;

  hr = device_->CreatePixelShader(
      pixelBlob->GetBufferPointer(), pixelBlob->GetBufferSize(), nullptr,
      terrainPixelShader_.ReleaseAndGetAddressOf());
  if (FAILED(hr)) return false;

  const D3D11_INPUT_ELEMENT_DESC layout[] = {
      {"POSITION", 0, DXGI_FORMAT_R32G32B32_FLOAT, 0,
       static_cast<UINT>(offsetof(TerrainRenderVertex, position)), D3D11_INPUT_PER_VERTEX_DATA, 0},
      {"NORMAL", 0, DXGI_FORMAT_R32G32B32_FLOAT, 0,
       static_cast<UINT>(offsetof(TerrainRenderVertex, normal)), D3D11_INPUT_PER_VERTEX_DATA, 0},
      {"COLOR", 0, DXGI_FORMAT_R32G32B32_FLOAT, 0,
       static_cast<UINT>(offsetof(TerrainRenderVertex, color)), D3D11_INPUT_PER_VERTEX_DATA, 0},
  };
  hr = device_->CreateInputLayout(
      layout, static_cast<UINT>(sizeof(layout) / sizeof(layout[0])),
      vertexBlob->GetBufferPointer(), vertexBlob->GetBufferSize(),
      terrainInputLayout_.ReleaseAndGetAddressOf());
  if (FAILED(hr)) return false;

  D3D11_BUFFER_DESC constantDesc{};
  constantDesc.ByteWidth = sizeof(float) * 20;
  constantDesc.Usage = D3D11_USAGE_DEFAULT;
  constantDesc.BindFlags = D3D11_BIND_CONSTANT_BUFFER;
  hr = device_->CreateBuffer(&constantDesc, nullptr, terrainConstantBuffer_.ReleaseAndGetAddressOf());
  if (FAILED(hr)) return false;

  D3D11_RASTERIZER_DESC rasterDesc{};
  rasterDesc.FillMode = D3D11_FILL_SOLID;
  rasterDesc.CullMode = D3D11_CULL_NONE;
  rasterDesc.DepthClipEnable = TRUE;
  rasterDesc.ScissorEnable = TRUE;
  hr = device_->CreateRasterizerState(&rasterDesc, terrainRasterizerState_.ReleaseAndGetAddressOf());
  if (FAILED(hr)) return false;

  D3D11_DEPTH_STENCIL_DESC depthDesc{};
  depthDesc.DepthEnable = TRUE;
  depthDesc.DepthWriteMask = D3D11_DEPTH_WRITE_MASK_ALL;
  depthDesc.DepthFunc = D3D11_COMPARISON_LESS_EQUAL;
  depthDesc.StencilEnable = FALSE;
  hr = device_->CreateDepthStencilState(&depthDesc, terrainDepthState_.ReleaseAndGetAddressOf());
  return SUCCEEDED(hr);
}

bool D3D11Device::drawTerrain(
    const std::vector<TerrainRenderVertex>& vertices,
    const std::vector<uint32_t>& indices,
    float orbitYaw,
    float orbitPitch,
    float cameraDistance,
    float viewportX,
    float viewportY,
    float viewportWidth,
    float viewportHeight) {
  if (!context_ || !device_ || !terrainVertexShader_ || vertices.empty() || indices.empty()) return false;
  if (vertices.size() > std::numeric_limits<UINT>::max() / sizeof(TerrainRenderVertex) ||
      indices.size() > std::numeric_limits<UINT>::max() / sizeof(uint32_t)) return false;

  const UINT vertexBytes = static_cast<UINT>(vertices.size() * sizeof(TerrainRenderVertex));
  if (!terrainVertexBuffer_ || vertexBytes > terrainVertexCapacity_) {
    terrainVertexBuffer_.Reset();
    D3D11_BUFFER_DESC desc{};
    desc.ByteWidth = std::max<UINT>(vertexBytes, 4096u);
    desc.Usage = D3D11_USAGE_DYNAMIC;
    desc.BindFlags = D3D11_BIND_VERTEX_BUFFER;
    desc.CPUAccessFlags = D3D11_CPU_ACCESS_WRITE;
    if (FAILED(device_->CreateBuffer(&desc, nullptr, terrainVertexBuffer_.ReleaseAndGetAddressOf())))
      return false;
    terrainVertexCapacity_ = desc.ByteWidth;
  }

  const UINT indexBytes = static_cast<UINT>(indices.size() * sizeof(uint32_t));
  if (!terrainIndexBuffer_ || indexBytes > terrainIndexCapacity_) {
    terrainIndexBuffer_.Reset();
    D3D11_BUFFER_DESC desc{};
    desc.ByteWidth = std::max<UINT>(indexBytes, 4096u);
    desc.Usage = D3D11_USAGE_DYNAMIC;
    desc.BindFlags = D3D11_BIND_INDEX_BUFFER;
    desc.CPUAccessFlags = D3D11_CPU_ACCESS_WRITE;
    if (FAILED(device_->CreateBuffer(&desc, nullptr, terrainIndexBuffer_.ReleaseAndGetAddressOf())))
      return false;
    terrainIndexCapacity_ = desc.ByteWidth;
  }

  D3D11_MAPPED_SUBRESOURCE mapped{};
  if (FAILED(context_->Map(terrainVertexBuffer_.Get(), 0, D3D11_MAP_WRITE_DISCARD, 0, &mapped)))
    return false;
  std::memcpy(mapped.pData, vertices.data(), vertexBytes);
  context_->Unmap(terrainVertexBuffer_.Get(), 0);

  D3D11_MAPPED_SUBRESOURCE mappedIndices{};
  if (FAILED(context_->Map(terrainIndexBuffer_.Get(), 0, D3D11_MAP_WRITE_DISCARD, 0, &mappedIndices)))
    return false;
  std::memcpy(mappedIndices.pData, indices.data(), indexBytes);
  context_->Unmap(terrainIndexBuffer_.Get(), 0);

  using namespace DirectX;
  const XMVECTOR target = XMVectorSet(0.0f, 4.0f, 0.0f, 1.0f);
  const float pitch = std::clamp(orbitPitch, 0.12f, 1.25f);
  const float distance = std::clamp(cameraDistance, 85.0f, 320.0f);
  const float horizontal = std::cos(pitch) * distance;
  const XMVECTOR eye = XMVectorSet(
      std::sin(orbitYaw) * horizontal,
      4.0f + std::sin(pitch) * distance,
      std::cos(orbitYaw) * horizontal,
      1.0f);
  const XMMATRIX view = XMMatrixLookAtLH(eye, target, XMVectorSet(0.0f, 1.0f, 0.0f, 0.0f));
  const float safeViewportWidth = std::max(1.0f, viewportWidth);
  const float safeViewportHeight = std::max(1.0f, viewportHeight);
  const float aspect = safeViewportWidth / safeViewportHeight;
  const XMMATRIX projection = XMMatrixPerspectiveFovLH(0.76f, aspect, 0.1f, 500.0f);
  const XMMATRIX viewProjection = XMMatrixTranspose(view * projection);

  struct alignas(16) TerrainFrameConstants {
    XMFLOAT4X4 viewProjection;
    XMFLOAT4 sunDirection;
  } constants{};
  XMStoreFloat4x4(&constants.viewProjection, viewProjection);
  constants.sunDirection = XMFLOAT4(-0.45f, -0.85f, -0.32f, 1.0f);
  context_->UpdateSubresource(terrainConstantBuffer_.Get(), 0, nullptr, &constants, 0, 0);

  constexpr UINT stride = sizeof(TerrainRenderVertex);
  constexpr UINT offset = 0;
  ID3D11Buffer* vertexBuffers[] = {terrainVertexBuffer_.Get()};
  ID3D11Buffer* constantBuffers[] = {terrainConstantBuffer_.Get()};
  context_->IASetInputLayout(terrainInputLayout_.Get());
  context_->IASetVertexBuffers(0, 1, vertexBuffers, &stride, &offset);
  context_->IASetIndexBuffer(terrainIndexBuffer_.Get(), DXGI_FORMAT_R32_UINT, 0);
  context_->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
  context_->VSSetShader(terrainVertexShader_.Get(), nullptr, 0);
  context_->VSSetConstantBuffers(0, 1, constantBuffers);
  context_->PSSetShader(terrainPixelShader_.Get(), nullptr, 0);
  context_->PSSetConstantBuffers(0, 1, constantBuffers);
  D3D11_VIEWPORT terrainViewport{};
  terrainViewport.TopLeftX = std::clamp(viewportX, 0.0f, static_cast<float>(width_));
  terrainViewport.TopLeftY = std::clamp(viewportY, 0.0f, static_cast<float>(height_));
  terrainViewport.Width = std::min(safeViewportWidth, static_cast<float>(width_) - terrainViewport.TopLeftX);
  terrainViewport.Height = std::min(safeViewportHeight, static_cast<float>(height_) - terrainViewport.TopLeftY);
  terrainViewport.MinDepth = 0.0f;
  terrainViewport.MaxDepth = 1.0f;
  if (terrainViewport.Width <= 0.0f || terrainViewport.Height <= 0.0f) return false;
  context_->RSSetViewports(1, &terrainViewport);
  D3D11_RECT terrainScissor{
      static_cast<LONG>(terrainViewport.TopLeftX),
      static_cast<LONG>(terrainViewport.TopLeftY),
      static_cast<LONG>(terrainViewport.TopLeftX + terrainViewport.Width),
      static_cast<LONG>(terrainViewport.TopLeftY + terrainViewport.Height)};
  context_->RSSetScissorRects(1, &terrainScissor);
  context_->RSSetState(terrainRasterizerState_.Get());
  context_->OMSetDepthStencilState(terrainDepthState_.Get(), 0);
  context_->DrawIndexed(static_cast<UINT>(indices.size()), 0, 0);
  return true;
}

bool D3D11Device::resize(uint32_t width, uint32_t height) {
  if (!swapChain_) return false;
  width_ = std::max(1u, width);
  height_ = std::max(1u, height);
  if (context_) context_->OMSetRenderTargets(0, nullptr, nullptr);
  renderTargetView_.Reset();
  depthStencilView_.Reset();
  depthTexture_.Reset();

  const HRESULT hr = swapChain_->ResizeBuffers(0, width_, height_, DXGI_FORMAT_UNKNOWN, 0);
  if (hr == DXGI_ERROR_DEVICE_REMOVED || hr == DXGI_ERROR_DEVICE_RESET) {
    diagnostics_.deviceLost = true;
    return false;
  }
  if (FAILED(hr)) return false;
  return createRenderTarget();
}

bool D3D11Device::beginFrame(float clearR, float clearG, float clearB) {
  if (!context_ || !renderTargetView_ || !depthStencilView_) return false;
  ID3D11RenderTargetView* rtvs[] = {renderTargetView_.Get()};
  context_->OMSetRenderTargets(1, rtvs, depthStencilView_.Get());

  D3D11_VIEWPORT vp{};
  vp.TopLeftX = 0.0f;
  vp.TopLeftY = 0.0f;
  vp.Width = static_cast<float>(width_);
  vp.Height = static_cast<float>(height_);
  vp.MinDepth = 0.0f;
  vp.MaxDepth = 1.0f;
  context_->RSSetViewports(1, &vp);

  const float clearColor[4] = {clearR, clearG, clearB, 1.0f};
  context_->ClearRenderTargetView(renderTargetView_.Get(), clearColor);
  context_->ClearDepthStencilView(depthStencilView_.Get(), D3D11_CLEAR_DEPTH | D3D11_CLEAR_STENCIL, 1.0f, 0);
  return true;
}

bool D3D11Device::endFrame() {
  if (!swapChain_) return false;
  const HRESULT hr = swapChain_->Present(1, 0);
  if (hr == DXGI_ERROR_DEVICE_REMOVED || hr == DXGI_ERROR_DEVICE_RESET) {
    diagnostics_.deviceLost = true;
    return false;
  }
  return SUCCEEDED(hr);
}

void D3D11Device::shutdown() {
  if (context_) {
    context_->ClearState();
  }
  depthStencilView_.Reset();
  depthTexture_.Reset();
  renderTargetView_.Reset();
  swapChain_.Reset();
  context_.Reset();
  device_.Reset();
  terrainVertexShader_.Reset();
  terrainPixelShader_.Reset();
  terrainInputLayout_.Reset();
  terrainVertexBuffer_.Reset();
  terrainIndexBuffer_.Reset();
  terrainConstantBuffer_.Reset();
  terrainRasterizerState_.Reset();
  terrainDepthState_.Reset();
  terrainVertexCapacity_ = 0;
  terrainIndexCapacity_ = 0;
  diagnostics_.initialized = false;
}

}  // namespace landscaper::render::d3d11

#endif  // _WIN32
