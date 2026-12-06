#ifdef _WIN32

#include "D3D11Device.hpp"

#include <algorithm>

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

  if (!createRenderTarget()) {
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
  diagnostics_.initialized = false;
}

}  // namespace landscaper::render::d3d11

#endif  // _WIN32
