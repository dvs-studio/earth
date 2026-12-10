#ifdef _WIN32

#include <windows.h>
#include <DirectXMath.h>

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <memory>
#include <string>
#include <unordered_map>
#include <utility>
#include <vector>

#include "imgui.h"
#include "imgui_impl_dx11.h"
#include "imgui_impl_win32.h"

#include "assets/AssetManifest.hpp"
#include "core/TerrainDocument.hpp"
#include "render/d3d11/D3D11Device.hpp"
#include "ui/ToolDescriptors.hpp"
#include "volume/SurfaceNets.hpp"
#include "volume/CaveAndTunnel.hpp"

extern IMGUI_IMPL_API LRESULT ImGui_ImplWin32_WndProcHandler(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam);

namespace {

using landscaper::core::BrushSettings;
using landscaper::core::TerrainDocument;
using landscaper::core::TerrainTool;
using landscaper::core::PathKind;
using landscaper::core::SplinePath;
using landscaper::materials::LayerDomain;
using landscaper::materials::UnifiedMaterialLayer;

enum class EditorTool { SculptRaise, SculptLower, CaveAdd, CaveCarve, Paint };
enum class EditorDomain { Surface, Cave };

struct AppContext {
  TerrainDocument doc{landscaper::core::TerrainPreset::Alpine};
  landscaper::assets::AssetManifest manifest{};
  landscaper::render::d3d11::D3D11Device d3d11{};

  BrushSettings brush{};
  EditorTool activeTool = EditorTool::SculptRaise;
  EditorDomain activeDomain = EditorDomain::Surface;
  bool imguiReady = false;
  float brushRadius = 8.0f;
  float panelOpacity = 0.90f;
  float terrainZoom = 1.0f;
  float orbitYaw = 0.72f;
  float orbitPitch = 0.68f;
  float terrainCameraDistance = 170.0f;
  bool showGrid = false;
  bool showLayerPanel = true;
  bool showToolPanel = true;
  bool strokeActive = false;
  std::string strokeLayerId;
  float strokeLastX = 0.0f;
  float strokeLastZ = 0.0f;
  std::unordered_map<uint32_t, float> strokeTouched;
  std::unordered_map<uint32_t, float> heightTouched;
  std::unordered_map<uint32_t, float> sdfTouched;
  std::unordered_map<std::string, std::array<float, 4>> paintColorEdits;
  std::unordered_map<std::string, float> opacityEdits;
  float caveMixEdit = 0.5f;
  float caveRandomEdit = 0.4f;
  float caveScaleEdit = 4.5f;
  bool caveControlsInitialized = false;
  std::array<float, 3> cavePathStart{-18.0f, 2.0f, 0.0f};
  std::array<float, 3> cavePathMiddle{0.0f, 2.0f, 0.0f};
  std::array<float, 3> cavePathEnd{18.0f, 2.0f, 0.0f};
  float caveTunnelWidth = 5.0f;
  float caveTunnelHeight = 4.0f;
  bool caveTunnelOpenEnds = false;
  std::string selectedPathId;
  float pathDepthEdit = 0.0f;
  int newPathKind = 0;
  uint32_t nextPathSerial = 1;
  std::string pathDepthEditId;
  bool pathHandleDragging = false;
  std::string pathHandlePathId;
  size_t pathHandlePointIndex = 0;
  bool pathHandleIncoming = false;
  SplinePath pathHandleDraft;
  std::string status = "Ready";
};

constexpr std::array<ImVec4, 8> kPaintSwatches{{
    ImVec4(0.82f, 0.72f, 0.58f, 1.0f),
    ImVec4(0.66f, 0.54f, 0.40f, 1.0f),
    ImVec4(0.43f, 0.39f, 0.34f, 1.0f),
    ImVec4(0.29f, 0.40f, 0.31f, 1.0f),
    ImVec4(0.47f, 0.57f, 0.34f, 1.0f),
    ImVec4(0.34f, 0.50f, 0.52f, 1.0f),
    ImVec4(0.34f, 0.43f, 0.62f, 1.0f),
    ImVec4(0.61f, 0.43f, 0.38f, 1.0f),
}};

ImU32 colorU32(float r, float g, float b, float a = 1.0f) {
  return ImGui::ColorConvertFloat4ToU32(ImVec4(
      std::clamp(r, 0.0f, 1.0f),
      std::clamp(g, 0.0f, 1.0f),
      std::clamp(b, 0.0f, 1.0f),
      std::clamp(a, 0.0f, 1.0f)));
}

const UnifiedMaterialLayer* activeLayer(const TerrainDocument& doc) {
  const auto& layers = doc.unifiedLayers();
  const auto it = std::find_if(layers.begin(), layers.end(), [&doc](const auto& layer) {
    return layer.id == doc.activeLayerId();
  });
  return it == layers.end() ? nullptr : &*it;
}

struct CameraViewport {
  ImVec2 pos;
  ImVec2 size;
};

void computeTerrainCamera(
    float width, float height, float yaw, float pitch, float distance,
    DirectX::XMMATRIX& view, DirectX::XMMATRIX& projection) {
  using namespace DirectX;
  const XMVECTOR target = XMVectorSet(0.0f, 4.0f, 0.0f, 1.0f);
  const float safePitch = std::clamp(pitch, 0.12f, 1.25f);
  const float safeDistance = std::clamp(distance, 85.0f, 320.0f);
  const float horizontal = std::cos(safePitch) * safeDistance;
  const XMVECTOR eye = XMVectorSet(
      std::sin(yaw) * horizontal,
      4.0f + std::sin(safePitch) * safeDistance,
      std::cos(yaw) * horizontal,
      1.0f);
  view = XMMatrixLookAtLH(eye, target, XMVectorSet(0.0f, 1.0f, 0.0f, 0.0f));
  projection = XMMatrixPerspectiveFovLH(
      0.76f, std::max(0.25f, width) / std::max(0.25f, height), 0.1f, 500.0f);
}

ImVec2 projectWorldPoint(
    float x, float y, float z, float yaw, float pitch, float distance,
    const CameraViewport& viewport) {
  using namespace DirectX;
  XMMATRIX view, projection;
  computeTerrainCamera(viewport.size.x, viewport.size.y, yaw, pitch, distance, view, projection);
  const XMVECTOR world = XMVectorSet(x, y, z, 1.0f);
  const XMVECTOR screen = XMVector3Project(
      world, 0.0f, 0.0f, viewport.size.x, viewport.size.y, 0.0f, 1.0f,
      projection, view, XMMatrixIdentity());
  XMFLOAT3 out{};
  XMStoreFloat3(&out, screen);
  return ImVec2(out.x + viewport.pos.x, out.y + viewport.pos.y);
}

ImVec2 projectTerrainPoint(
    const TerrainDocument& doc, int gx, int gz, float yaw, float pitch, float distance,
    const CameraViewport& viewport) {
  return projectWorldPoint(doc.gridToWorldX(gx), doc.getHeight(gx, gz), doc.gridToWorldZ(gz),
                           yaw, pitch, distance, viewport);
}

bool screenToHorizontalPlane(
    const ImVec2& screen, float planeY,
    float yaw, float pitch, float distance,
    const CameraViewport& viewport, landscaper::core::Point3& out) {
  using namespace DirectX;
  XMMATRIX view, projection;
  computeTerrainCamera(viewport.size.x, viewport.size.y, yaw, pitch, distance, view, projection);
  const float localX = screen.x - viewport.pos.x;
  const float localY = screen.y - viewport.pos.y;
  const XMVECTOR nearPoint = XMVector3Unproject(
      XMVectorSet(localX, localY, 0.0f, 1.0f),
      0.0f, 0.0f, viewport.size.x, viewport.size.y, 0.0f, 1.0f,
      projection, view, XMMatrixIdentity());
  const XMVECTOR farPoint = XMVector3Unproject(
      XMVectorSet(localX, localY, 1.0f, 1.0f),
      0.0f, 0.0f, viewport.size.x, viewport.size.y, 0.0f, 1.0f,
      projection, view, XMMatrixIdentity());
  const XMVECTOR direction = XMVector3Normalize(farPoint - nearPoint);
  const float dy = XMVectorGetY(direction);
  if (std::abs(dy) < 1e-5f) return false;
  const float t = (planeY - XMVectorGetY(nearPoint)) / dy;
  if (t < 0.0f) return false;
  const XMVECTOR hit = nearPoint + direction * t;
  XMFLOAT3 point{};
  XMStoreFloat3(&point, hit);
  if (!std::isfinite(point.x) || !std::isfinite(point.z) ||
      std::abs(point.x) > landscaper::core::kHalfWorld * 2.0f ||
      std::abs(point.z) > landscaper::core::kHalfWorld * 2.0f) return false;
  out = {point.x, planeY, point.z};
  return true;
}

bool screenToTerrainPoint(
    const TerrainDocument& doc, const ImVec2& screen,
    float yaw, float pitch, float distance,
    const CameraViewport& viewport, float& worldX, float& worldZ) {
  using namespace DirectX;
  XMMATRIX view, projection;
  computeTerrainCamera(viewport.size.x, viewport.size.y, yaw, pitch, distance, view, projection);
  const float localX = screen.x - viewport.pos.x;
  const float localY = screen.y - viewport.pos.y;
  const XMVECTOR nearPoint = XMVector3Unproject(
      XMVectorSet(localX, localY, 0.0f, 1.0f),
      0.0f, 0.0f, viewport.size.x, viewport.size.y, 0.0f, 1.0f,
      projection, view, XMMatrixIdentity());
  const XMVECTOR farPoint = XMVector3Unproject(
      XMVectorSet(localX, localY, 1.0f, 1.0f),
      0.0f, 0.0f, viewport.size.x, viewport.size.y, 0.0f, 1.0f,
      projection, view, XMMatrixIdentity());
  const XMVECTOR ray = XMVector3Normalize(farPoint - nearPoint);

  float previousT = 0.0f;
  bool havePrevious = false;
  float previousSigned = 0.0f;
  for (float t = 0.5f; t <= 500.0f; t += 1.5f) {
    const XMVECTOR point = nearPoint + ray * t;
    XMFLOAT3 p{};
    XMStoreFloat3(&p, point);
    if (std::abs(p.x) > landscaper::core::kHalfWorld + 1.0f ||
        std::abs(p.z) > landscaper::core::kHalfWorld + 1.0f) {
      havePrevious = false;
      continue;
    }
    const float signedDistance = p.y - doc.sampleHeightBilinear(p.x, p.z);
    if (havePrevious && previousSigned > 0.0f && signedDistance <= 0.0f) {
      float low = previousT;
      float high = t;
      for (int iteration = 0; iteration < 9; ++iteration) {
        const float mid = (low + high) * 0.5f;
        const XMVECTOR midPoint = nearPoint + ray * mid;
        XMFLOAT3 m{};
        XMStoreFloat3(&m, midPoint);
        const float d = m.y - doc.sampleHeightBilinear(m.x, m.z);
        if (d > 0.0f) low = mid;
        else high = mid;
      }
      const XMVECTOR hit = nearPoint + ray * high;
      XMFLOAT3 h{};
      XMStoreFloat3(&h, hit);
      worldX = h.x;
      worldZ = h.z;
      return true;
    }
    previousT = t;
    previousSigned = signedDistance;
    havePrevious = true;
  }
  return false;
}

std::array<float, 3> getCellColor(const TerrainDocument& doc, int gx, int gz) {
  static constexpr float materialColors[4][3] = {
      {0.26f, 0.39f, 0.23f}, // grass
      {0.43f, 0.42f, 0.39f}, // rock
      {0.68f, 0.57f, 0.40f}, // sand
      {0.78f, 0.80f, 0.82f}  // snow
  };
  const size_t sample = static_cast<size_t>(gz) * landscaper::core::kGridSize + gx;
  const auto& weights = doc.weights();
  const size_t weightOffset = sample * 4;
  std::array<float, 3> color{0.12f, 0.16f, 0.18f};
  if (weightOffset + 3 < weights.size()) {
    color = {0.0f, 0.0f, 0.0f};
    float total = 0.0f;
    for (size_t c = 0; c < 4; ++c) {
      const float w = std::max(0.0f, weights[weightOffset + c]);
      total += w;
      for (size_t k = 0; k < 3; ++k) color[k] += materialColors[c][k] * w;
    }
    if (total > 1e-5f) for (float& component : color) component /= total;
  }

  for (const auto& layer : doc.unifiedLayers()) {
    if (!layer.visible || layer.domain != LayerDomain::Surface || layer.opacity <= 0.0f) continue;
    if (layer.paintWeights.size() <= sample) continue;
    const float alpha = std::clamp(layer.paintWeights[sample] * layer.opacity, 0.0f, 1.0f);
    if (alpha <= 1e-4f) continue;
    std::array<float, 3> layerColor{0.58f, 0.55f, 0.48f};
    if (layer.hasSolidColor) {
      layerColor = {layer.solidColor[0], layer.solidColor[1], layer.solidColor[2]};
    } else if (!layer.materialId.empty()) {
      if (layer.materialId.find("sand") != std::string::npos) layerColor = {0.70f, 0.59f, 0.42f};
      else if (layer.materialId.find("rock") != std::string::npos) layerColor = {0.42f, 0.43f, 0.42f};
      else if (layer.materialId.find("snow") != std::string::npos) layerColor = {0.82f, 0.84f, 0.86f};
      else if (layer.materialId.find("grass") != std::string::npos) layerColor = {0.27f, 0.42f, 0.25f};
    }
    for (size_t k = 0; k < 3; ++k) color[k] = color[k] * (1.0f - alpha) + layerColor[k] * alpha;
  }

  const auto normal = doc.sampleNormal(gx, gz);
  const float lighting = std::clamp(0.55f + normal[1] * 0.55f, 0.50f, 1.08f);
  for (float& component : color) component = std::clamp(component * lighting, 0.0f, 1.0f);
  return color;
}

float sampleCaveSdf(const TerrainDocument& doc, float x, float y, float z) {
  const float gx = std::clamp((x - landscaper::core::kSdfOrigin[0]) / landscaper::core::kSdfVoxelSize,
                              0.0f, static_cast<float>(landscaper::core::kSdfDims[0] - 1));
  const float gy = std::clamp((y - landscaper::core::kSdfOrigin[1]) / landscaper::core::kSdfVoxelSize,
                              0.0f, static_cast<float>(landscaper::core::kSdfDims[1] - 1));
  const float gz = std::clamp((z - landscaper::core::kSdfOrigin[2]) / landscaper::core::kSdfVoxelSize,
                              0.0f, static_cast<float>(landscaper::core::kSdfDims[2] - 1));
  const int x0 = static_cast<int>(std::floor(gx)), y0 = static_cast<int>(std::floor(gy)), z0 = static_cast<int>(std::floor(gz));
  const int x1 = std::min(x0 + 1, landscaper::core::kSdfDims[0] - 1);
  const int y1 = std::min(y0 + 1, landscaper::core::kSdfDims[1] - 1);
  const int z1 = std::min(z0 + 1, landscaper::core::kSdfDims[2] - 1);
  const float tx = gx - x0, ty = gy - y0, tz = gz - z0;
  const auto index = [](int ix, int iy, int iz) {
    return static_cast<size_t>((iz * landscaper::core::kSdfDims[1] + iy) *
                               landscaper::core::kSdfDims[0] + ix);
  };
  const auto& sdf = doc.sdf();
  const auto sample = [&](int ix, int iy, int iz) {
    const size_t i = index(ix, iy, iz);
    return i < sdf.size() ? sdf[i] : 1.0f;
  };
  const float c00 = sample(x0, y0, z0) * (1.0f - tx) + sample(x1, y0, z0) * tx;
  const float c10 = sample(x0, y1, z0) * (1.0f - tx) + sample(x1, y1, z0) * tx;
  const float c01 = sample(x0, y0, z1) * (1.0f - tx) + sample(x1, y0, z1) * tx;
  const float c11 = sample(x0, y1, z1) * (1.0f - tx) + sample(x1, y1, z1) * tx;
  const float c0 = c00 * (1.0f - ty) + c10 * ty;
  const float c1 = c01 * (1.0f - ty) + c11 * ty;
  return c0 * (1.0f - tz) + c1 * tz;
}

bool screenToCavePoint(
    const TerrainDocument& doc, const ImVec2& screen,
    float yaw, float pitch, float distance,
    const CameraViewport& viewport, landscaper::core::Point3& hit) {
  using namespace DirectX;
  XMMATRIX view, projection;
  computeTerrainCamera(viewport.size.x, viewport.size.y, yaw, pitch, distance, view, projection);
  const float localX = screen.x - viewport.pos.x;
  const float localY = screen.y - viewport.pos.y;
  const XMVECTOR nearPoint = XMVector3Unproject(
      XMVectorSet(localX, localY, 0.0f, 1.0f),
      0.0f, 0.0f, viewport.size.x, viewport.size.y, 0.0f, 1.0f,
      projection, view, XMMatrixIdentity());
  const XMVECTOR farPoint = XMVector3Unproject(
      XMVectorSet(localX, localY, 1.0f, 1.0f),
      0.0f, 0.0f, viewport.size.x, viewport.size.y, 0.0f, 1.0f,
      projection, view, XMMatrixIdentity());
  const XMVECTOR ray = XMVector3Normalize(farPoint - nearPoint);
  float lastT = 0.0f;
  float lastValue = sampleCaveSdf(doc,
      XMVectorGetX(nearPoint), XMVectorGetY(nearPoint), XMVectorGetZ(nearPoint));
  for (float t = 0.35f; t <= 500.0f; t += 0.5f) {
    const XMVECTOR point = nearPoint + ray * t;
    XMFLOAT3 p{};
    XMStoreFloat3(&p, point);
    if (p.x < landscaper::core::kSdfOrigin[0] || p.x > landscaper::core::kSdfOrigin[0] +
            (landscaper::core::kSdfDims[0] - 1) * landscaper::core::kSdfVoxelSize ||
        p.y < landscaper::core::kSdfOrigin[1] || p.y > landscaper::core::kSdfOrigin[1] +
            (landscaper::core::kSdfDims[1] - 1) * landscaper::core::kSdfVoxelSize ||
        p.z < landscaper::core::kSdfOrigin[2] || p.z > landscaper::core::kSdfOrigin[2] +
            (landscaper::core::kSdfDims[2] - 1) * landscaper::core::kSdfVoxelSize) {
      lastT = t;
      continue;
    }
    const float value = sampleCaveSdf(doc, p.x, p.y, p.z);
    if ((lastValue < 0.0f && value >= 0.0f) || (lastValue > 0.0f && value <= 0.0f)) {
      float low = lastT, high = t;
      float lowValue = lastValue;
      for (int iteration = 0; iteration < 10; ++iteration) {
        const float mid = (low + high) * 0.5f;
        const XMVECTOR midPoint = nearPoint + ray * mid;
        XMFLOAT3 m{};
        XMStoreFloat3(&m, midPoint);
        const float midValue = sampleCaveSdf(doc, m.x, m.y, m.z);
        if ((lowValue < 0.0f && midValue < 0.0f) || (lowValue > 0.0f && midValue > 0.0f)) {
          low = mid;
          lowValue = midValue;
        } else {
          high = mid;
        }
      }
      const XMVECTOR finalPoint = nearPoint + ray * high;
      XMFLOAT3 result{};
      XMStoreFloat3(&result, finalPoint);
      hit = {result.x, result.y, result.z};
      return true;
    }
    lastT = t;
    lastValue = value;
  }
  return false;
}

std::array<float, 3> caveMaterialColor(const std::string& materialId) {
  if (materialId.find("sand") != std::string::npos) return {0.72f, 0.58f, 0.38f};
  if (materialId.find("rock") != std::string::npos) return {0.43f, 0.40f, 0.36f};
  if (materialId.find("snow") != std::string::npos) return {0.82f, 0.84f, 0.86f};
  if (materialId.find("grass") != std::string::npos) return {0.29f, 0.43f, 0.26f};
  return {0.63f, 0.39f, 0.28f};
}

float pathVerticalShift(PathKind kind, float depthValue) {
  return (kind == PathKind::River || kind == PathKind::CaveTunnel) ? -depthValue : depthValue;
}

const char* pathKindLabel(PathKind kind) {
  switch (kind) {
    case PathKind::Road: return "Road";
    case PathKind::River: return "River";
    case PathKind::Footpath: return "Footpath";
    case PathKind::Shoreline: return "Shoreline";
    case PathKind::Bridge: return "Bridge";
    case PathKind::CaveTunnel: return "Cave / Tunnel";
    default: return "Path";
  }
}

ImU32 pathKindColor(PathKind kind) {
  switch (kind) {
    case PathKind::Road: return colorU32(0.96f, 0.64f, 0.24f);
    case PathKind::River: return colorU32(0.25f, 0.63f, 0.94f);
    case PathKind::Footpath: return colorU32(0.32f, 0.78f, 0.48f);
    case PathKind::Shoreline: return colorU32(0.22f, 0.78f, 0.84f);
    case PathKind::Bridge: return colorU32(0.68f, 0.48f, 0.92f);
    case PathKind::CaveTunnel: return colorU32(0.94f, 0.34f, 0.56f);
    default: return IM_COL32(220, 220, 220, 255);
  }
}

landscaper::core::Point3 evaluatePathBezier(
    const SplinePath& path, size_t segment, float t, float depthValue) {
  const auto& a = path.bezierPoints[segment];
  const auto& b = path.bezierPoints[segment + 1];
  const float omt = 1.0f - t;
  const float b0 = omt * omt * omt;
  const float b1 = 3.0f * omt * omt * t;
  const float b2 = 3.0f * omt * t * t;
  const float b3 = t * t * t;
  const float shift = pathVerticalShift(path.kind, depthValue);
  return {
      b0 * a.position.x + b1 * (a.position.x + a.outTangentOffset.x) +
          b2 * (b.position.x + b.inTangentOffset.x) + b3 * b.position.x,
      b0 * a.position.y + b1 * (a.position.y + a.outTangentOffset.y) +
          b2 * (b.position.y + b.inTangentOffset.y) + b3 * b.position.y + shift,
      b0 * a.position.z + b1 * (a.position.z + a.outTangentOffset.z) +
          b2 * (b.position.z + b.inTangentOffset.z) + b3 * b.position.z};
}

float distanceToSegmentSquared(const ImVec2& p, const ImVec2& a, const ImVec2& b) {
  const float dx = b.x - a.x;
  const float dy = b.y - a.y;
  const float lengthSq = dx * dx + dy * dy;
  const float t = lengthSq > 1e-5f
      ? std::clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq, 0.0f, 1.0f)
      : 0.0f;
  const float qx = a.x + dx * t;
  const float qy = a.y + dy * t;
  const float ex = p.x - qx;
  const float ey = p.y - qy;
  return ex * ex + ey * ey;
}

void drawTerrainViewport(AppContext& app) {
  ImGuiViewport* viewport = ImGui::GetMainViewport();
  const float shelfHeight = 62.0f;
  const float leftWidth = app.showToolPanel ? 254.0f : 0.0f;
  const float rightWidth = app.showLayerPanel ? 326.0f : 0.0f;
  const ImVec2 workPos = viewport->WorkPos;
  const ImVec2 workSize = viewport->WorkSize;

  const ImVec2 renderPos(workPos.x + leftWidth, workPos.y + shelfHeight);
  const ImVec2 renderSize(std::max(200.0f, workSize.x - leftWidth - rightWidth),
                          std::max(180.0f, workSize.y - shelfHeight));
  ImGui::SetNextWindowPos(renderPos);
  ImGui::SetNextWindowSize(renderSize);
  ImGui::SetNextWindowBgAlpha(0.0f);
  ImGui::PushStyleVar(ImGuiStyleVar_WindowPadding, ImVec2(0.0f, 0.0f));
  ImGui::Begin("Terrain Viewport", nullptr,
               ImGuiWindowFlags_NoTitleBar | ImGuiWindowFlags_NoMove |
                   ImGuiWindowFlags_NoResize | ImGuiWindowFlags_NoCollapse |
                   ImGuiWindowFlags_NoBringToFrontOnFocus | ImGuiWindowFlags_NoBackground);
  ImGui::PopStyleVar();
  const ImVec2 canvasMin = ImGui::GetCursorScreenPos();
  const ImVec2 canvasSize = ImGui::GetContentRegionAvail();
  const CameraViewport cameraViewport{canvasMin, canvasSize};
  const ImVec2 canvasMax(canvasMin.x + canvasSize.x, canvasMin.y + canvasSize.y);
  ImDrawList* draw = ImGui::GetWindowDrawList();
  draw->PushClipRect(canvasMin, canvasMax, true);
  
  const auto& doc = app.doc;
  draw->AddRect(canvasMin, canvasMax, IM_COL32(54, 72, 83, 180), 4.0f, 0, 1.0f);

  std::vector<std::pair<std::string, std::vector<ImVec2>>> screenPaths;
  screenPaths.reserve(doc.paths().size());
  for (const auto& sourcePath : doc.paths()) {
    const SplinePath* path = &sourcePath;
    if (app.pathHandleDragging && app.pathHandlePathId == sourcePath.id)
      path = &app.pathHandleDraft;
    if (path->bezierPoints.size() < 2) continue;
    const bool selected = path->id == app.selectedPathId;
    const float depthValue = selected && app.pathDepthEditId == path->id
        ? app.pathDepthEdit : path->depthOffset;
    std::vector<ImVec2> samples;
    samples.reserve((path->bezierPoints.size() - 1) * 17 + 1);
    for (size_t segment = 0; segment + 1 < path->bezierPoints.size(); ++segment) {
      for (int step = 0; step <= 16; ++step) {
        if (segment > 0 && step == 0) continue;
        const auto p = evaluatePathBezier(*path, segment, static_cast<float>(step) / 16.0f, depthValue);
        samples.push_back(projectWorldPoint(
            p.x, p.y, p.z, app.orbitYaw, app.orbitPitch, app.terrainCameraDistance, cameraViewport));
      }
    }
    if (samples.size() >= 2) {
      draw->AddPolyline(samples.data(), static_cast<int>(samples.size()), pathKindColor(path->kind),
                        0, selected ? 3.5f : 2.0f);
      screenPaths.emplace_back(path->id, samples);
    }
    if (selected) {
      const float shift = pathVerticalShift(path->kind, depthValue);
      for (size_t pointIndex = 0; pointIndex < path->bezierPoints.size(); ++pointIndex) {
        const auto& point = path->bezierPoints[pointIndex];
        const ImVec2 center = projectWorldPoint(
            point.position.x, point.position.y + shift, point.position.z,
            app.orbitYaw, app.orbitPitch, app.terrainCameraDistance, cameraViewport);
        const ImVec2 inHandle = projectWorldPoint(
            point.position.x + point.inTangentOffset.x,
            point.position.y + shift + point.inTangentOffset.y,
            point.position.z + point.inTangentOffset.z,
            app.orbitYaw, app.orbitPitch, app.terrainCameraDistance, cameraViewport);
        const ImVec2 outHandle = projectWorldPoint(
            point.position.x + point.outTangentOffset.x,
            point.position.y + shift + point.outTangentOffset.y,
            point.position.z + point.outTangentOffset.z,
            app.orbitYaw, app.orbitPitch, app.terrainCameraDistance, cameraViewport);
        draw->AddLine(center, inHandle, IM_COL32(140, 205, 224, 210), 1.5f);
        draw->AddLine(center, outHandle, IM_COL32(140, 205, 224, 210), 1.5f);
        draw->AddCircleFilled(center, 5.5f, IM_COL32(246, 221, 171, 255), 16);
        draw->AddCircleFilled(inHandle, 4.0f, IM_COL32(96, 194, 220, 255), 12);
        draw->AddCircleFilled(outHandle, 4.0f, IM_COL32(96, 194, 220, 255), 12);
      }
    }
  }

  if (app.doc.environment().waterEnabled) {
    draw->AddText(ImVec2(canvasMin.x + 14.0f, canvasMin.y + 12.0f),
                  IM_COL32(130, 186, 205, 220), "SURFACE / ORBIT EDIT VIEW");
  } else {
    draw->AddText(ImVec2(canvasMin.x + 14.0f, canvasMin.y + 12.0f),
                  IM_COL32(160, 174, 184, 220), "TERRAIN EDIT VIEW");
  }

  const bool hovered = ImGui::IsWindowHovered();
  ImGuiIO& io = ImGui::GetIO();
  if (hovered && !io.WantCaptureMouse) {
    if (ImGui::IsMouseDragging(ImGuiMouseButton_Right, 0.0f)) {
      app.orbitYaw -= io.MouseDelta.x * 0.006f;
      app.orbitPitch = std::clamp(app.orbitPitch + io.MouseDelta.y * 0.0045f, 0.12f, 1.25f);
    }
    if (std::abs(io.MouseWheel) > 1e-4f) {
      app.terrainCameraDistance = std::clamp(
          app.terrainCameraDistance * std::pow(0.88f, io.MouseWheel), 85.0f, 320.0f);
      app.terrainZoom = std::clamp(170.0f / app.terrainCameraDistance, 0.55f, 1.7f);
    }
  }
  const ImVec2 mouse = io.MousePos;
  float worldX = 0.0f, worldZ = 0.0f;
  float worldY = 0.0f;
  landscaper::core::Point3 caveHit{};
  bool onTerrain = false;
  if (hovered) {
    if (app.activeDomain == EditorDomain::Surface) {
      onTerrain = screenToTerrainPoint(
          doc, mouse, app.orbitYaw, app.orbitPitch, app.terrainCameraDistance,
          cameraViewport, worldX, worldZ);
      if (onTerrain) worldY = doc.sampleHeightBilinear(worldX, worldZ);
    } else {
      onTerrain = screenToCavePoint(
          doc, mouse, app.orbitYaw, app.orbitPitch, app.terrainCameraDistance,
          cameraViewport, caveHit);
      if (onTerrain) {
        worldX = caveHit.x;
        worldY = caveHit.y;
        worldZ = caveHit.z;
      }
    }
  }
  bool pathSelectionClick = false;
  if (hovered && ImGui::IsMouseClicked(ImGuiMouseButton_Left) && !io.WantCaptureMouse) {
    // Tangent handles take precedence over the curve hit target.
    const auto* selectedPath = doc.findPath(app.selectedPathId);
    if (selectedPath && !app.pathHandleDragging) {
      const float depthValue = app.pathDepthEditId == selectedPath->id
          ? app.pathDepthEdit : selectedPath->depthOffset;
      const float shift = pathVerticalShift(selectedPath->kind, depthValue);
      for (size_t pointIndex = 0; pointIndex < selectedPath->bezierPoints.size() && !pathSelectionClick; ++pointIndex) {
        const auto& point = selectedPath->bezierPoints[pointIndex];
        const ImVec2 center = projectWorldPoint(
            point.position.x, point.position.y + shift, point.position.z,
            app.orbitYaw, app.orbitPitch, app.terrainCameraDistance, cameraViewport);
        const ImVec2 handles[] = {
            projectWorldPoint(point.position.x + point.inTangentOffset.x,
                point.position.y + shift + point.inTangentOffset.y,
                point.position.z + point.inTangentOffset.z,
                app.orbitYaw, app.orbitPitch, app.terrainCameraDistance, cameraViewport),
            projectWorldPoint(point.position.x + point.outTangentOffset.x,
                point.position.y + shift + point.outTangentOffset.y,
                point.position.z + point.outTangentOffset.z,
                app.orbitYaw, app.orbitPitch, app.terrainCameraDistance, cameraViewport)};
        for (int handleIndex = 0; handleIndex < 2; ++handleIndex) {
          const float dx = mouse.x - handles[handleIndex].x;
          const float dy = mouse.y - handles[handleIndex].y;
          if (dx * dx + dy * dy <= 100.0f) {
            app.pathHandleDragging = true;
            app.pathHandlePathId = selectedPath->id;
            app.pathHandlePointIndex = pointIndex;
            app.pathHandleIncoming = handleIndex == 0;
            app.pathHandleDraft = *selectedPath;
            pathSelectionClick = true;
            break;
          }
        }
        (void)center;
      }
    }
    if (!pathSelectionClick) {
      float nearestSq = 144.0f;
      std::string nearestPathId;
      for (const auto& [pathId, samples] : screenPaths) {
        for (size_t i = 1; i < samples.size(); ++i) {
          const float distanceSq = distanceToSegmentSquared(mouse, samples[i - 1], samples[i]);
          if (distanceSq < nearestSq) {
            nearestSq = distanceSq;
            nearestPathId = pathId;
          }
        }
      }
      if (!nearestPathId.empty()) {
        app.selectedPathId = nearestPathId;
        const auto* path = doc.findPath(nearestPathId);
        app.pathDepthEditId = nearestPathId;
        app.pathDepthEdit = path ? path->depthOffset : 0.0f;
        if (path && path->kind == PathKind::CaveTunnel) app.activeDomain = EditorDomain::Cave;
        else app.activeDomain = EditorDomain::Surface;
        app.status = std::string(path ? pathKindLabel(path->kind) : "Path") + " selected · Bezier controls revealed";
        pathSelectionClick = true;
      } else {
        app.selectedPathId.clear();
        app.pathDepthEditId.clear();
      }
    }
  }

  if (app.pathHandleDragging && ImGui::IsMouseDown(ImGuiMouseButton_Left)) {
    auto& draft = app.pathHandleDraft;
    if (app.pathHandlePointIndex < draft.bezierPoints.size()) {
      auto& point = draft.bezierPoints[app.pathHandlePointIndex];
      const float shift = pathVerticalShift(draft.kind, app.pathDepthEdit);
      const landscaper::core::Point3 currentOffset = app.pathHandleIncoming
          ? point.inTangentOffset : point.outTangentOffset;
      const float handlePlaneY = point.position.y + shift + currentOffset.y;
      landscaper::core::Point3 hit{};
      if (screenToHorizontalPlane(
              mouse, handlePlaneY, app.orbitYaw, app.orbitPitch,
              app.terrainCameraDistance, cameraViewport, hit)) {
        const landscaper::core::Point3 offset{
            hit.x - point.position.x, currentOffset.y, hit.z - point.position.z};
        if (app.pathHandleIncoming) {
          point.inTangentOffset = offset;
          if (point.smooth) point.outTangentOffset = {-offset.x, -offset.y, -offset.z};
        } else {
          point.outTangentOffset = offset;
          if (point.smooth) point.inTangentOffset = {-offset.x, -offset.y, -offset.z};
        }
      }
    }
  }
  if (app.pathHandleDragging && ImGui::IsMouseReleased(ImGuiMouseButton_Left)) {
    app.doc.upsertPath(app.pathHandleDraft);
    app.selectedPathId = app.pathHandlePathId;
    app.pathDepthEditId = app.pathHandlePathId;
    if (const auto* path = app.doc.findPath(app.selectedPathId)) app.pathDepthEdit = path->depthOffset;
    app.pathHandleDragging = false;
    app.pathHandlePathId.clear();
    app.status = "Bezier tangent updated · undo available";
  }

  const auto* selectedLayer = activeLayer(doc);
  const bool selectedDomainMatches = selectedLayer &&
      ((app.activeDomain == EditorDomain::Surface && selectedLayer->domain == LayerDomain::Surface) ||
       (app.activeDomain == EditorDomain::Cave && selectedLayer->domain == LayerDomain::Cave));
  if (onTerrain && ((app.activeTool == EditorTool::Paint && selectedDomainMatches) ||
                    app.activeTool == EditorTool::CaveAdd || app.activeTool == EditorTool::CaveCarve)) {
    const ImVec2 brushCenter = projectWorldPoint(
        worldX, worldY, worldZ,
        app.orbitYaw, app.orbitPitch, app.terrainCameraDistance, cameraViewport);
    const float pixelRadius = std::clamp(app.brush.radius * viewport.size.y /
        app.terrainCameraDistance, 4.0f, 70.0f);
    draw->AddCircle(brushCenter, pixelRadius, IM_COL32(235, 213, 160, 220), 40, 1.5f);
  }

  if (onTerrain && ImGui::IsMouseClicked(ImGuiMouseButton_Left) && !pathSelectionClick &&
      !app.pathHandleDragging && (app.activeTool != EditorTool::Paint || selectedDomainMatches)) {
    app.strokeActive = true;
    app.strokeLayerId = app.doc.activeLayerId();
    app.strokeLastX = worldX;
    app.strokeLastZ = worldZ;
    app.strokeTouched.clear();
    app.heightTouched.clear();
    app.sdfTouched.clear();
  }
  if (app.strokeActive && ImGui::IsMouseDown(ImGuiMouseButton_Left) && onTerrain) {
    if (app.activeTool == EditorTool::Paint) {
      if (app.activeDomain == EditorDomain::Surface) {
        app.doc.applySurfaceLayerPaintSegment(
            app.strokeLayerId, app.strokeLastX, app.strokeLastZ, worldX, worldZ,
            app.brush, nullptr, &app.strokeTouched);
      } else {
        app.doc.applyCaveLayerPaintSphere(
            app.strokeLayerId, {worldX, worldY, worldZ},
            app.brush.radius, app.brush.strength, app.brush.eraseMode,
            &app.strokeTouched);
      }
    } else if (app.activeDomain == EditorDomain::Cave &&
               (app.activeTool == EditorTool::CaveAdd || app.activeTool == EditorTool::CaveCarve)) {
      app.doc.applyVolumetricBrush(
          app.activeTool == EditorTool::CaveAdd ? landscaper::core::VolumetricTool::AddSolid
                                                : landscaper::core::VolumetricTool::CarveVoid,
          {worldX, worldY, worldZ}, app.brush.radius, app.brush.strength,
          app.brush, nullptr, &app.sdfTouched);
    } else if (app.activeDomain == EditorDomain::Surface) {
      const TerrainTool tool = app.activeTool == EditorTool::SculptLower ? TerrainTool::Lower : TerrainTool::Raise;
      app.doc.applyHeightBrushSegment(
          tool, app.strokeLastX, app.strokeLastZ, worldX, worldZ, app.brush,
          nullptr, &app.heightTouched, app.strokeLastX, app.strokeLastZ, true);
    }
    app.strokeLastX = worldX;
    app.strokeLastZ = worldZ;
  }
  if (app.strokeActive && ImGui::IsMouseReleased(ImGuiMouseButton_Left)) {
    if (app.activeTool == EditorTool::Paint) {
      app.doc.commitSurfaceLayerPaintStroke(
          app.strokeLayerId, app.brush.eraseMode ? "Erase Layer Paint" : "Paint Layer", app.strokeTouched);
    } else if (app.activeDomain == EditorDomain::Cave) {
      app.doc.commitSdfStroke(
          app.activeTool == EditorTool::CaveAdd ? "Add Cave Solid" : "Carve Cave Void", app.sdfTouched);
    } else {
      app.doc.commitHeightStroke(
          app.activeTool == EditorTool::SculptLower ? "Lower Terrain" : "Raise Terrain", app.heightTouched);
    }
    app.strokeActive = false;
    app.strokeTouched.clear();
    app.heightTouched.clear();
    app.sdfTouched.clear();
    app.status = "Stroke committed to undo history";
  }

  if (!app.selectedPathId.empty() && !app.pathHandleDragging) {
    const auto* selectedPath = doc.findPath(app.selectedPathId);
    if (selectedPath && selectedPath->bezierPoints.size() >= 2) {
      const auto anchorPoint = evaluatePathBezier(
          *selectedPath, (selectedPath->bezierPoints.size() - 2) / 2, 0.5f,
          app.pathDepthEditId == selectedPath->id ? app.pathDepthEdit : selectedPath->depthOffset);
      const ImVec2 anchor = projectWorldPoint(
          anchorPoint.x, anchorPoint.y, anchorPoint.z,
          app.orbitYaw, app.orbitPitch, app.terrainCameraDistance, cameraViewport);
      const float popupWidth = 236.0f;
      const float popupHeight = 82.0f;
      const ImVec2 popupPos(
          std::clamp(anchor.x + 14.0f, canvasMin.x + 8.0f, std::max(canvasMin.x + 8.0f, canvasMax.x - popupWidth - 8.0f)),
          std::clamp(anchor.y + 14.0f, canvasMin.y + 8.0f, std::max(canvasMin.y + 8.0f, canvasMax.y - popupHeight - 8.0f)));
      ImGui::SetNextWindowPos(popupPos, ImGuiCond_Always);
      ImGui::SetNextWindowSize(ImVec2(popupWidth, popupHeight), ImGuiCond_Always);
      ImGui::SetNextWindowBgAlpha(std::clamp(app.panelOpacity, 0.20f, 0.99f));
      ImGui::PushStyleVar(ImGuiStyleVar_WindowPadding, ImVec2(10.0f, 8.0f));
      const ImGuiWindowFlags popupFlags = ImGuiWindowFlags_NoTitleBar | ImGuiWindowFlags_NoResize |
          ImGuiWindowFlags_NoMove | ImGuiWindowFlags_NoSavedSettings | ImGuiWindowFlags_NoDocking |
          ImGuiWindowFlags_NoFocusOnAppearing;
      if (ImGui::Begin("##SelectedPathDepth", nullptr, popupFlags)) {
        ImGui::Text("%s  ·  Depth", pathKindLabel(selectedPath->kind));
        ImGui::SetNextItemWidth(-1.0f);
        ImGui::SliderFloat("##PathDepthValue", &app.pathDepthEdit, -32.0f, 32.0f, "%.2f m");
        if (ImGui::IsItemDeactivatedAfterEdit()) {
          app.doc.setPathDepth(app.selectedPathId, app.pathDepthEdit);
          app.status = "Selected path depth updated · undo available";
        }
        ImGui::SetItemTooltip(
            selectedPath->kind == PathKind::River ? "Channel depth; positive values move the channel down."
            : selectedPath->kind == PathKind::CaveTunnel ? "Tunnel centre depth; positive values move the source path down. Rebuild the tunnel in the Cave/Tunnel panel to apply the new source to the SDF."
            : "Path or deck elevation offset; positive values move it upward.");
      }
      ImGui::End();
      ImGui::PopStyleVar();
    }
  }

  draw->PopClipRect();
  ImGui::End();
}

void drawToolShelf(AppContext& app) {
  ImGuiViewport* viewport = ImGui::GetMainViewport();
  const float leftWidth = app.showToolPanel ? 254.0f : 0.0f;
  const float rightWidth = app.showLayerPanel ? 326.0f : 0.0f;
  const float width = std::max(300.0f, viewport->WorkSize.x - leftWidth - rightWidth);
  ImGui::SetNextWindowPos(ImVec2(viewport->WorkPos.x + leftWidth, viewport->WorkPos.y));
  ImGui::SetNextWindowSize(ImVec2(width, 62.0f));
  ImGui::SetNextWindowBgAlpha(0.94f);
  ImGui::Begin("##NativeToolShelf", nullptr,
               ImGuiWindowFlags_NoTitleBar | ImGuiWindowFlags_NoMove | ImGuiWindowFlags_NoResize |
                   ImGuiWindowFlags_NoCollapse | ImGuiWindowFlags_NoSavedSettings |
                   ImGuiWindowFlags_HorizontalScrollbar);
  ImGui::SetCursorPosY(10.0f);
  const auto toolButton = [](const char* label, bool active) {
    if (active) ImGui::PushStyleColor(ImGuiCol_Button, ImVec4(0.12f, 0.30f, 0.39f, 1.0f));
    const bool pressed = ImGui::Button(label, ImVec2(92.0f, 40.0f));
    if (active) ImGui::PopStyleColor();
    return pressed;
  };
  if (toolButton("Surface", app.activeDomain == EditorDomain::Surface)) {
    app.activeDomain = EditorDomain::Surface;
    if (app.activeTool == EditorTool::CaveAdd || app.activeTool == EditorTool::CaveCarve) app.activeTool = EditorTool::SculptRaise;
    for (auto it = app.doc.unifiedLayers().rbegin(); it != app.doc.unifiedLayers().rend(); ++it) {
      if (it->domain == LayerDomain::Surface) { app.doc.activateUnifiedLayer(it->id); break; }
    }
  }
  ImGui::SameLine();
  if (toolButton("Cave", app.activeDomain == EditorDomain::Cave)) {
    app.activeDomain = EditorDomain::Cave;
    if (app.activeTool == EditorTool::SculptRaise || app.activeTool == EditorTool::SculptLower) app.activeTool = EditorTool::Paint;
    bool foundCave = false;
    for (auto it = app.doc.unifiedLayers().rbegin(); it != app.doc.unifiedLayers().rend(); ++it) {
      if (it->domain == LayerDomain::Cave) { app.doc.activateUnifiedLayer(it->id); foundCave = true; break; }
    }
    if (!foundCave) app.doc.addUnifiedLayer(LayerDomain::Cave);
  }
  ImGui::SameLine();
  if (app.activeDomain == EditorDomain::Surface) {
    if (toolButton("Raise", app.activeTool == EditorTool::SculptRaise)) app.activeTool = EditorTool::SculptRaise;
    ImGui::SameLine();
    if (toolButton("Lower", app.activeTool == EditorTool::SculptLower)) app.activeTool = EditorTool::SculptLower;
  } else {
    if (toolButton("SDF Add", app.activeTool == EditorTool::CaveAdd)) app.activeTool = EditorTool::CaveAdd;
    ImGui::SameLine();
    if (toolButton("SDF Carve", app.activeTool == EditorTool::CaveCarve)) app.activeTool = EditorTool::CaveCarve;
  }
  ImGui::SameLine();
  if (toolButton("Paint", app.activeTool == EditorTool::Paint && !app.brush.eraseMode)) {
    app.activeTool = EditorTool::Paint;
    app.brush.eraseMode = false;
  }
  ImGui::SameLine();
  if (toolButton("Eraser", app.activeTool == EditorTool::Paint && app.brush.eraseMode)) {
    app.activeTool = EditorTool::Paint;
    app.brush.eraseMode = true;
  }
  ImGui::SameLine();
  ImGui::SetCursorPosX(ImGui::GetCursorPosX() + 14.0f);
  if (ImGui::Button("+ Surface", ImVec2(100.0f, 40.0f))) {
    app.doc.addUnifiedLayer(LayerDomain::Surface);
    app.activeDomain = EditorDomain::Surface;
    app.status = "Blank Surface paint layer created";
  }
  ImGui::SameLine();
  if (ImGui::Button("+ Cave", ImVec2(88.0f, 40.0f))) {
    app.doc.addUnifiedLayer(LayerDomain::Cave);
    app.activeDomain = EditorDomain::Cave;
    app.status = "Blank Cave paint layer created";
  }
  ImGui::SameLine();
  if (ImGui::Button("Undo", ImVec2(64.0f, 40.0f))) app.doc.undo();
  ImGui::SameLine();
  if (ImGui::Button("Redo", ImVec2(64.0f, 40.0f))) app.doc.redo();
  ImGui::End();
}

void drawToolPanel(AppContext& app) {
  if (!app.showToolPanel) return;
  ImGuiViewport* viewport = ImGui::GetMainViewport();
  ImGui::SetNextWindowPos(ImVec2(viewport->WorkPos.x, viewport->WorkPos.y + 62.0f));
  ImGui::SetNextWindowSize(ImVec2(254.0f, std::max(180.0f, viewport->WorkSize.y - 62.0f)));
  ImGui::SetNextWindowBgAlpha(app.panelOpacity);
  ImGui::Begin("Tools & Settings", &app.showToolPanel,
               ImGuiWindowFlags_NoMove | ImGuiWindowFlags_NoResize | ImGuiWindowFlags_NoCollapse);
  ImGui::TextDisabled("BRUSH");
  ImGui::SliderFloat("Radius", &app.brush.radius, 0.8f, 24.0f, "%.1f m");
  ImGui::SliderFloat("Strength", &app.brush.strength, 0.01f, 1.0f, "%.2f");
  if (ImGui::CollapsingHeader("Brush Response", ImGuiTreeNodeFlags_DefaultClosed)) {
    const char* falloffs[] = {"Smooth", "Linear", "Sharp", "Plateau"};
    int falloff = static_cast<int>(app.brush.falloff);
    if (ImGui::Combo("Falloff", &falloff, falloffs, IM_ARRAYSIZE(falloffs)))
      app.brush.falloff = static_cast<landscaper::core::FalloffCurve>(std::clamp(falloff, 0, 3));
    ImGui::Checkbox("Erase material weight", &app.brush.eraseMode);
    ImGui::Checkbox("Show terrain grid", &app.showGrid);
  }
  ImGui::Separator();
  ImGui::TextDisabled("WORKSPACE");
  ImGui::SliderFloat("Docker opacity", &app.panelOpacity, 0.20f, 0.99f, "%.0f%%", ImGuiSliderFlags_AlwaysClamp);
  ImGui::SetItemTooltip("Changes the panel background only; labels and controls stay fully opaque.");
  ImGui::SliderFloat("Viewport zoom", &app.terrainZoom, 0.55f, 1.7f, "%.2fx");
  app.terrainCameraDistance = std::clamp(170.0f / app.terrainZoom, 85.0f, 320.0f);
  ImGui::TextDisabled("Orbit: right-drag  ·  Zoom: mouse wheel");
  ImGui::TextWrapped("Drag on the terrain to sculpt or paint. Layer cards and advanced settings stay collapsed until opened.");
  ImGui::End();
}

void drawLayerPanel(AppContext& app) {
  if (!app.showLayerPanel) return;
  ImGuiViewport* viewport = ImGui::GetMainViewport();
  ImGui::SetNextWindowPos(ImVec2(viewport->WorkPos.x + viewport->WorkSize.x - 326.0f,
                                 viewport->WorkPos.y + 62.0f));
  ImGui::SetNextWindowSize(ImVec2(326.0f, std::max(180.0f, viewport->WorkSize.y - 62.0f)));
  ImGui::SetNextWindowBgAlpha(app.panelOpacity);
  ImGui::Begin("Layers & Materials", &app.showLayerPanel,
               ImGuiWindowFlags_NoMove | ImGuiWindowFlags_NoResize | ImGuiWindowFlags_NoCollapse);
  ImGui::TextDisabled("UNIFIED LAYER STACK");
  if (ImGui::Button("+ Surface Layer", ImVec2(136.0f, 34.0f))) {
    app.doc.addUnifiedLayer(LayerDomain::Surface);
    app.activeDomain = EditorDomain::Surface;
  }
  ImGui::SameLine();
  if (ImGui::Button("+ Cave Layer", ImVec2(136.0f, 34.0f))) {
    app.doc.addUnifiedLayer(LayerDomain::Cave);
    app.activeDomain = EditorDomain::Cave;
  }

  const auto layersSnapshot = app.doc.unifiedLayers();
  for (const auto& layerSnapshot : layersSnapshot) {
    ImGui::PushID(layerSnapshot.id.c_str());
    const bool isActive = layerSnapshot.id == app.doc.activeLayerId();
    ImGuiTreeNodeFlags flags = ImGuiTreeNodeFlags_DefaultClosed;
    if (isActive) flags |= ImGuiTreeNodeFlags_Selected;
    const std::string header = (layerSnapshot.domain == LayerDomain::Surface ? "Surface  ·  " : "Cave  ·  ") +
                               layerSnapshot.name + "##" + layerSnapshot.id;
    const bool expanded = ImGui::CollapsingHeader(header.c_str(), flags);
    ImGui::SameLine();
    if (ImGui::SmallButton(isActive ? "Active" : "Use")) {
      app.doc.activateUnifiedLayer(layerSnapshot.id);
      app.activeDomain = layerSnapshot.domain == LayerDomain::Surface
          ? EditorDomain::Surface : EditorDomain::Cave;
    }
    const auto currentIt = std::find_if(app.doc.unifiedLayers().begin(), app.doc.unifiedLayers().end(),
        [&layerSnapshot](const auto& value) { return value.id == layerSnapshot.id; });
    if (currentIt == app.doc.unifiedLayers().end()) {
      ImGui::PopID();
      continue;
    }
    const auto& current = *currentIt;
    if (expanded) {
      bool visible = current.visible;
      if (ImGui::Checkbox("Visible", &visible)) app.doc.setUnifiedLayerVisible(current.id, visible);
      ImGui::SameLine();
      ImGui::TextDisabled("%s", current.materialId.empty() ? (current.hasSolidColor ? "Solid colour" : "Blank") : current.materialId.c_str());

      auto [opacityIt, opacityInserted] = app.opacityEdits.try_emplace(current.id, current.opacity);
      (void)opacityInserted;
      float& opacityEdit = opacityIt->second;
      ImGui::SliderFloat("Opacity", &opacityEdit, 0.0f, 1.0f, "%.0f%%");
      if (ImGui::IsItemDeactivatedAfterEdit()) app.doc.setUnifiedLayerOpacity(current.id, opacityEdit);

      ImGui::TextDisabled("Manual paint colour");
      auto [colorIt, colorInserted] = app.paintColorEdits.try_emplace(current.id, current.solidColor);
      (void)colorInserted;
      auto& editColor = colorIt->second;
      ImGui::ColorEdit4("Layer colour", editColor.data(), ImGuiColorEditFlags_NoInputs);
      if (ImGui::IsItemDeactivatedAfterEdit())
        app.doc.setUnifiedLayerColor(current.id, editColor);
      if (ImGui::IsItemDeactivatedAfterEdit()) app.doc.setUnifiedLayerColor(current.id, editColor);

      ImGui::BeginGroup();
      for (size_t i = 0; i < kPaintSwatches.size(); ++i) {
        if (i > 0) ImGui::SameLine();
        if (ImGui::ColorButton(("##swatch" + std::to_string(i)).c_str(), kPaintSwatches[i],
                               ImGuiColorEditFlags_NoTooltip, ImVec2(23.0f, 23.0f))) {
          app.doc.setUnifiedLayerColor(current.id,
              {kPaintSwatches[i].x, kPaintSwatches[i].y, kPaintSwatches[i].z, 1.0f});
          editColor = {kPaintSwatches[i].x, kPaintSwatches[i].y, kPaintSwatches[i].z, 1.0f};
        }
      }
      ImGui::EndGroup();

      if (ImGui::BeginCombo("Texture source", current.materialId.empty() ? "None (blank layer)" : current.materialId.c_str())) {
        if (ImGui::Selectable("None (blank layer)", current.materialId.empty())) {
          app.doc.setUnifiedLayerMaterial(current.id, "");
          app.paintColorEdits.erase(current.id);
        }
        for (const auto& texture : app.manifest.textures) {
          const bool selected = texture.id == current.materialId;
          if (ImGui::Selectable(texture.name.c_str(), selected)) {
            app.doc.setUnifiedLayerMaterial(current.id, texture.id);
            app.paintColorEdits.erase(current.id);
          }
        }
        ImGui::EndCombo();
      }
      ImGui::TextDisabled("Coverage map: %d x %d", current.paintWidth, current.paintHeight);
      if (ImGui::Button("Delete layer", ImVec2(120.0f, 30.0f))) {
        app.doc.removeUnifiedLayer(current.id);
        app.status = "Layer removed";
        ImGui::PopID();
        break;
      }
    }
    ImGui::PopID();
  }

  ImGui::Separator();
  if (ImGui::CollapsingHeader("Shared Paths", ImGuiTreeNodeFlags_DefaultClosed)) {
    static const char* pathKindNames[] = {"Road", "River", "Footpath", "Shoreline", "Bridge", "Cave / Tunnel"};
    ImGui::Combo("Path type", &app.newPathKind, pathKindNames, IM_ARRAYSIZE(pathKindNames));
    if (ImGui::Button("+ Create Path", ImVec2(-1.0f, 34.0f))) {
      SplinePath path;
      const uint32_t serial = app.nextPathSerial++;
      path.id = "native-path-" + std::to_string(serial);
      path.kind = static_cast<PathKind>(std::clamp(app.newPathKind, 0, 5));
      path.name = std::string(pathKindNames[app.newPathKind]) + " " + std::to_string(serial);
      path.width = path.kind == PathKind::River ? 5.0f : 4.0f;
      const float x0 = -18.0f, x1 = 0.0f, x2 = 18.0f;
      const float y0 = path.kind == PathKind::CaveTunnel ? 4.0f : app.doc.sampleHeightBilinear(x0, 0.0f) + 0.15f;
      const float y1 = path.kind == PathKind::CaveTunnel ? 4.0f : app.doc.sampleHeightBilinear(x1, 0.0f) + 0.15f;
      const float y2 = path.kind == PathKind::CaveTunnel ? 4.0f : app.doc.sampleHeightBilinear(x2, 0.0f) + 0.15f;
      path.points = {{x0, y0, 0.0f}, {x1, y1, 0.0f}, {x2, y2, 0.0f}};
      if (app.doc.upsertPath(path)) {
        app.selectedPathId = path.id;
        app.pathDepthEditId = path.id;
        app.pathDepthEdit = path.depthOffset;
        app.activeDomain = path.kind == PathKind::CaveTunnel ? EditorDomain::Cave : EditorDomain::Surface;
        app.status = path.name + " created · click curve to select";
      }
    }
    const auto pathSnapshot = app.doc.paths();
    if (pathSnapshot.empty()) {
      ImGui::TextDisabled("No paths yet. Create one to reveal its curve in the viewport.");
    }
    for (const auto& path : pathSnapshot) {
      ImGui::PushID(path.id.c_str());
      const bool selected = path.id == app.selectedPathId;
      const char* typeName = pathKindNames[static_cast<int>(path.kind)];
      const std::string label = std::string(typeName) + "  ·  " + path.name;
      if (ImGui::Selectable(label.c_str(), selected)) {
        app.selectedPathId = path.id;
        app.pathDepthEditId = path.id;
        app.pathDepthEdit = path.depthOffset;
        app.activeDomain = path.kind == PathKind::CaveTunnel ? EditorDomain::Cave : EditorDomain::Surface;
      }
      ImGui::PopID();
    }
    if (!app.selectedPathId.empty() && ImGui::Button("Delete Selected Path", ImVec2(-1.0f, 30.0f))) {
      app.doc.removePath(app.selectedPathId);
      app.selectedPathId.clear();
      app.pathDepthEditId.clear();
      app.status = "Selected path deleted";
    }
  }
  ImGui::Separator();
  if (ImGui::CollapsingHeader("Path Cave / Tunnel", ImGuiTreeNodeFlags_DefaultClosed)) {
    ImGui::DragFloat3("Start", app.cavePathStart.data(), 0.25f, -24.0f, 24.0f, "%.2f m");
    ImGui::DragFloat3("Middle", app.cavePathMiddle.data(), 0.25f, -24.0f, 24.0f, "%.2f m");
    ImGui::DragFloat3("End", app.cavePathEnd.data(), 0.25f, -24.0f, 24.0f, "%.2f m");
    ImGui::SliderFloat("Tunnel width", &app.caveTunnelWidth, 2.0f, 10.0f, "%.1f m");
    ImGui::SliderFloat("Tunnel height", &app.caveTunnelHeight, 2.0f, 9.0f, "%.1f m");
    ImGui::Checkbox("Open boundary ends", &app.caveTunnelOpenEnds);
    if (ImGui::Button("Generate / update tunnel", ImVec2(-1.0f, 36.0f))) {
      const bool hasCaveLayer = std::any_of(app.doc.unifiedLayers().begin(), app.doc.unifiedLayers().end(),
          [](const auto& layer) { return layer.domain == LayerDomain::Cave; });
      if (!hasCaveLayer) app.doc.addUnifiedLayer(LayerDomain::Cave);
      SplinePath pathRecord;
      const auto* selectedRecord = app.doc.findPath(app.selectedPathId);
      if (selectedRecord && selectedRecord->kind == PathKind::CaveTunnel) {
        pathRecord = *selectedRecord;
      } else {
        pathRecord.id = "native-cave-path";
        pathRecord.name = "Cave Tunnel";
        pathRecord.kind = PathKind::CaveTunnel;
        pathRecord.points = {
            {app.cavePathStart[0], app.cavePathStart[1], app.cavePathStart[2]},
            {app.cavePathMiddle[0], app.cavePathMiddle[1], app.cavePathMiddle[2]},
            {app.cavePathEnd[0], app.cavePathEnd[1], app.cavePathEnd[2]},
        };
      }
      pathRecord.width = app.caveTunnelWidth;
      pathRecord.depthOffset = app.pathDepthEditId == pathRecord.id ? app.pathDepthEdit : pathRecord.depthOffset;
      app.doc.upsertPath(pathRecord);
      const auto* storedPath = app.doc.findPath(pathRecord.id);
      landscaper::volume::TunnelPathSpec path;
      path.id = pathRecord.id;
      path.width = app.caveTunnelWidth;
      path.height = app.caveTunnelHeight;
      path.tension = pathRecord.tension;
      path.openBoundaryAllowed = app.caveTunnelOpenEnds;
      if (storedPath) {
        for (const auto& point : storedPath->bezierPoints) {
          landscaper::volume::TunnelControlPoint control;
          control.x = point.position.x;
          control.y = point.position.y - storedPath->depthOffset;
          control.z = point.position.z;
          control.width = point.width;
          control.height = point.height;
          control.inTangentOffset = {point.inTangentOffset.x, point.inTangentOffset.y, point.inTangentOffset.z};
          control.outTangentOffset = {point.outTangentOffset.x, point.outTangentOffset.y, point.outTangentOffset.z};
          control.hasBezierHandles = true;
          path.points.push_back(control);
        }
      }
      const auto report = app.doc.generateCaveTunnel(path);
      app.selectedPathId = pathRecord.id;
      app.pathDepthEditId = pathRecord.id;
      app.pathDepthEdit = pathRecord.depthOffset;
      app.activeDomain = EditorDomain::Cave;
      for (auto it = app.doc.unifiedLayers().rbegin(); it != app.doc.unifiedLayers().rend(); ++it) {
        if (it->domain == LayerDomain::Cave) { app.doc.activateUnifiedLayer(it->id); break; }
      }
      app.status = report.modifiedVoxels > 0
          ? "Cave tunnel generated · Clay-only base assigned"
          : "Tunnel path did not intersect the current SDF volume";
    }
    ImGui::TextWrapped("A path tunnel is an SDF subtraction. Its protected base switches to Clay-only in the same undo step.");
  }
  if (ImGui::CollapsingHeader("Protected Cave Base", ImGuiTreeNodeFlags_DefaultClosed)) {
    int mode = app.doc.caveSubstrate().mode == landscaper::core::CaveSubstrateMode::ClayOnly ? 1 : 0;
    const char* modes[] = {"Procedural Sand-to-Clay", "Clay only"};
    if (ImGui::Combo("Base type", &mode, modes, IM_ARRAYSIZE(modes))) {
      app.doc.setCaveSubstrateMode(mode == 1 ? landscaper::core::CaveSubstrateMode::ClayOnly
                                             : landscaper::core::CaveSubstrateMode::SandToClay);
    }
    if (!app.caveControlsInitialized) {
      app.caveMixEdit = app.doc.caveSubstrate().mixAmount;
      app.caveRandomEdit = app.doc.caveSubstrate().randomAmount;
      app.caveScaleEdit = app.doc.caveSubstrate().scale;
      app.caveControlsInitialized = true;
    }
    if (mode == 0) {
      bool commitBaseSettings = false;
      ImGui::SliderFloat("Sand / Clay", &app.caveMixEdit, 0.0f, 1.0f, "%.0f%% clay");
      commitBaseSettings = commitBaseSettings || ImGui::IsItemDeactivatedAfterEdit();
      ImGui::SliderFloat("Variation", &app.caveRandomEdit, 0.0f, 1.0f, "%.2f");
      commitBaseSettings = commitBaseSettings || ImGui::IsItemDeactivatedAfterEdit();
      ImGui::SliderFloat("Pattern scale", &app.caveScaleEdit, 0.25f, 16.0f, "%.2f");
      commitBaseSettings = commitBaseSettings || ImGui::IsItemDeactivatedAfterEdit();
      if (commitBaseSettings)
        app.doc.setCaveSandToClay(app.caveMixEdit, app.caveRandomEdit,
                                  app.doc.caveSubstrate().seed, app.caveScaleEdit);
    } else {
      ImGui::TextWrapped("Uniform clay foundation. Cave paint layers remain separate and editable above this base.");
    }
  }
  ImGui::End();
}

void drawStatusBar(const AppContext& app) {
  ImGuiViewport* viewport = ImGui::GetMainViewport();
  ImGui::SetNextWindowPos(ImVec2(viewport->WorkPos.x, viewport->WorkPos.y + viewport->WorkSize.y - 25.0f));
  ImGui::SetNextWindowSize(ImVec2(viewport->WorkSize.x, 25.0f));
  ImGui::SetNextWindowBgAlpha(0.96f);
  ImGui::Begin("##Status", nullptr,
               ImGuiWindowFlags_NoTitleBar | ImGuiWindowFlags_NoMove | ImGuiWindowFlags_NoResize |
                   ImGuiWindowFlags_NoSavedSettings | ImGuiWindowFlags_NoScrollbar);
  ImGui::Text("%s", app.status.c_str());
  ImGui::SameLine();
  ImGui::SetCursorPosX(std::max(ImGui::GetCursorPosX(), viewport->WorkSize.x - 190.0f));
  ImGui::TextDisabled("Undo: %zu   Redo: %zu", app.doc.undoDepth(), app.doc.redoDepth());
  ImGui::End();
}

void drawMainMenu(AppContext& app) {
  if (ImGui::BeginMainMenuBar()) {
    if (ImGui::BeginMenu("File")) {
      ImGui::MenuItem("New project", nullptr, false, false);
      ImGui::MenuItem("Save project", "Ctrl+S", false, false);
      ImGui::MenuItem("Export", nullptr, false, false);
      ImGui::EndMenu();
    }
    if (ImGui::BeginMenu("Edit")) {
      if (ImGui::MenuItem("Undo", "Ctrl+Z")) app.doc.undo();
      if (ImGui::MenuItem("Redo", "Ctrl+Y")) app.doc.redo();
      ImGui::EndMenu();
    }
    if (ImGui::BeginMenu("Workspace")) {
      ImGui::MenuItem("Tools panel", nullptr, &app.showToolPanel);
      ImGui::MenuItem("Layer panel", nullptr, &app.showLayerPanel);
      ImGui::EndMenu();
    }
    ImGui::EndMainMenuBar();
  }
}

void buildTerrainMesh(
    const TerrainDocument& doc,
    std::vector<landscaper::render::d3d11::TerrainRenderVertex>& vertices,
    std::vector<uint32_t>& indices) {
  using landscaper::render::d3d11::TerrainRenderVertex;
  const int gridSize = landscaper::core::kGridSize;
  vertices.resize(static_cast<size_t>(gridSize) * gridSize);
  for (int gz = 0; gz < gridSize; ++gz) {
    for (int gx = 0; gx < gridSize; ++gx) {
      const size_t index = static_cast<size_t>(gz) * gridSize + gx;
      TerrainRenderVertex vertex{};
      vertex.position[0] = doc.gridToWorldX(gx);
      vertex.position[1] = doc.getHeight(gx, gz);
      vertex.position[2] = doc.gridToWorldZ(gz);
      const auto normal = doc.sampleNormal(gx, gz);
      for (size_t component = 0; component < 3; ++component)
        vertex.normal[component] = normal[component];
      const auto color = getCellColor(doc, gx, gz);
      for (size_t component = 0; component < 3; ++component)
        vertex.color[component] = color[component];
      vertices[index] = vertex;
    }
  }

  if (indices.empty()) {
    indices.reserve(static_cast<size_t>(gridSize - 1) * (gridSize - 1) * 6);
    for (int gz = 0; gz < gridSize - 1; ++gz) {
      for (int gx = 0; gx < gridSize - 1; ++gx) {
        const uint32_t p00 = static_cast<uint32_t>(gz * gridSize + gx);
        const uint32_t p10 = p00 + 1;
        const uint32_t p01 = p00 + static_cast<uint32_t>(gridSize);
        const uint32_t p11 = p01 + 1;
        indices.insert(indices.end(), {p00, p01, p10, p10, p01, p11});
      }
    }
  }
}

void buildCaveMesh(
    const TerrainDocument& doc,
    std::vector<landscaper::render::d3d11::TerrainRenderVertex>& vertices,
    std::vector<uint32_t>& indices) {
  const auto mesh = landscaper::volume::buildSurfaceNetsMesh(
      doc.sdf(), landscaper::core::kSdfDims,
      landscaper::core::kSdfOrigin, landscaper::core::kSdfVoxelSize);
  vertices.clear();
  indices = mesh.indices;
  const size_t count = mesh.positions.size() / 3;
  vertices.reserve(count);

  landscaper::volume::CaveSandToClaySettings base;
  base.mixAmount = doc.caveSubstrate().mixAmount;
  base.randomAmount = doc.caveSubstrate().randomAmount;
  base.seed = doc.caveSubstrate().seed;
  base.scale = doc.caveSubstrate().scale;
  base.clayOnly = doc.caveSubstrate().mode == landscaper::core::CaveSubstrateMode::ClayOnly;

  for (size_t i = 0; i < count; ++i) {
    const float x = mesh.positions[i * 3];
    const float y = mesh.positions[i * 3 + 1];
    const float z = mesh.positions[i * 3 + 2];
    const float u = std::clamp((x - landscaper::core::kSdfOrigin[0]) /
        ((landscaper::core::kSdfDims[0] - 1) * landscaper::core::kSdfVoxelSize), 0.0f, 1.0f);
    const float v = std::clamp((z - landscaper::core::kSdfOrigin[2]) /
        ((landscaper::core::kSdfDims[2] - 1) * landscaper::core::kSdfVoxelSize), 0.0f, 1.0f);
    const auto substrate = landscaper::volume::evaluateSandToClaySubstrate(u, v, base);
    std::array<float, 3> color{
        substrate.r / 255.0f, substrate.g / 255.0f, substrate.b / 255.0f};

    const int gx = std::clamp(static_cast<int>(std::round((x - landscaper::core::kSdfOrigin[0]) /
        landscaper::core::kSdfVoxelSize)), 0, landscaper::core::kSdfDims[0] - 1);
    const int gy = std::clamp(static_cast<int>(std::round((y - landscaper::core::kSdfOrigin[1]) /
        landscaper::core::kSdfVoxelSize)), 0, landscaper::core::kSdfDims[1] - 1);
    const int gz = std::clamp(static_cast<int>(std::round((z - landscaper::core::kSdfOrigin[2]) /
        landscaper::core::kSdfVoxelSize)), 0, landscaper::core::kSdfDims[2] - 1);
    const size_t sample = static_cast<size_t>((gz * landscaper::core::kSdfDims[1] + gy) *
        landscaper::core::kSdfDims[0] + gx);
    for (const auto& layer : doc.unifiedLayers()) {
      if (!layer.visible || layer.domain != LayerDomain::Cave ||
          layer.opacity <= 0.0f || sample >= layer.paintWeights.size()) continue;
      const float alpha = std::clamp(layer.paintWeights[sample] * layer.opacity, 0.0f, 1.0f);
      if (alpha <= 1e-4f) continue;
      std::array<float, 3> source = layer.hasSolidColor
          ? std::array<float, 3>{layer.solidColor[0], layer.solidColor[1], layer.solidColor[2]}
          : caveMaterialColor(layer.materialId);
      for (size_t c = 0; c < 3; ++c) color[c] = color[c] * (1.0f - alpha) + source[c] * alpha;
    }

    landscaper::render::d3d11::TerrainRenderVertex vertex{};
    vertex.position[0] = x;
    vertex.position[1] = y;
    vertex.position[2] = z;
    for (size_t c = 0; c < 3; ++c) {
      vertex.normal[c] = mesh.normals[i * 3 + c];
      vertex.color[c] = color[c];
    }
    vertices.push_back(vertex);
  }
}

void drawWorkspace(AppContext& app) {
  drawMainMenu(app);
  drawToolShelf(app);
  drawToolPanel(app);
  drawLayerPanel(app);
  drawTerrainViewport(app);
  drawStatusBar(app);
}

LRESULT CALLBACK WindowProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
  auto* ctx = reinterpret_cast<AppContext*>(GetWindowLongPtrW(hwnd, GWLP_USERDATA));
  if (ctx && ctx->imguiReady && ImGui_ImplWin32_WndProcHandler(hwnd, msg, wParam, lParam)) return TRUE;
  switch (msg) {
    case WM_SIZE:
      if (ctx && wParam != SIZE_MINIMIZED) {
        const uint32_t width = static_cast<uint32_t>(LOWORD(lParam));
        const uint32_t height = static_cast<uint32_t>(HIWORD(lParam));
        if (width > 0 && height > 0 && !ctx->d3d11.resize(width, height) &&
            ctx->d3d11.diagnostics().deviceLost) {
          ctx->d3d11.initialize(hwnd, width, height);
          if (ctx->imguiReady) ImGui_ImplDX11_InvalidateDeviceObjects();
        }
      }
      return 0;
    case WM_KEYDOWN:
      if (ctx && (!ctx->imguiReady || !ImGui::GetIO().WantCaptureKeyboard)) {
        const bool ctrl = (GetKeyState(VK_CONTROL) & 0x8000) != 0;
        if (ctrl && wParam == 'Z') ctx->doc.undo();
        else if (ctrl && wParam == 'Y') ctx->doc.redo();
        else if (wParam == VK_OEM_4) ctx->brush.radius = std::max(0.8f, ctx->brush.radius - 1.0f);
        else if (wParam == VK_OEM_6) ctx->brush.radius = std::min(24.0f, ctx->brush.radius + 1.0f);
      }
      return 0;
    case WM_DESTROY:
      PostQuitMessage(0);
      return 0;
    default:
      return DefWindowProcW(hwnd, msg, wParam, lParam);
  }
}

void styleNativeWorkspace() {
  ImGui::StyleColorsDark();
  ImGuiStyle& style = ImGui::GetStyle();
  style.WindowRounding = 7.0f;
  style.ChildRounding = 6.0f;
  style.FrameRounding = 5.0f;
  style.PopupRounding = 6.0f;
  style.ScrollbarRounding = 8.0f;
  style.WindowPadding = ImVec2(12.0f, 10.0f);
  style.FramePadding = ImVec2(9.0f, 7.0f);
  style.ItemSpacing = ImVec2(8.0f, 8.0f);
  style.Colors[ImGuiCol_WindowBg] = ImVec4(0.07f, 0.09f, 0.11f, 0.94f);
  style.Colors[ImGuiCol_ChildBg] = ImVec4(0.055f, 0.07f, 0.085f, 0.80f);
  style.Colors[ImGuiCol_FrameBg] = ImVec4(0.13f, 0.16f, 0.19f, 1.0f);
  style.Colors[ImGuiCol_FrameBgHovered] = ImVec4(0.17f, 0.22f, 0.26f, 1.0f);
  style.Colors[ImGuiCol_Button] = ImVec4(0.12f, 0.16f, 0.19f, 1.0f);
  style.Colors[ImGuiCol_ButtonHovered] = ImVec4(0.17f, 0.27f, 0.32f, 1.0f);
  style.Colors[ImGuiCol_Header] = ImVec4(0.13f, 0.22f, 0.27f, 1.0f);
  style.Colors[ImGuiCol_HeaderHovered] = ImVec4(0.17f, 0.31f, 0.36f, 1.0f);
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

  HWND hwnd = CreateWindowExW(
      0, wc.lpszClassName, L"Landscaper 3D",
      WS_OVERLAPPEDWINDOW, CW_USEDEFAULT, CW_USEDEFAULT, 1440, 900,
      nullptr, nullptr, hInstance, nullptr);
  if (!hwnd) return 1;
  SetWindowLongPtrW(hwnd, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(app.get()));

  RECT rc{};
  GetClientRect(hwnd, &rc);
  const uint32_t initWidth = static_cast<uint32_t>(rc.right - rc.left);
  const uint32_t initHeight = static_cast<uint32_t>(rc.bottom - rc.top);
  if (!app->d3d11.initialize(hwnd, initWidth, initHeight)) {
    DestroyWindow(hwnd);
    return 1;
  }

  IMGUI_CHECKVERSION();
  ImGui::CreateContext();
  ImGuiIO& io = ImGui::GetIO();
  io.ConfigFlags |= ImGuiConfigFlags_NavEnableKeyboard;
  io.IniFilename = "landscaper3d-ui.ini";
  styleNativeWorkspace();
  if (!ImGui_ImplWin32_Init(hwnd) ||
      !ImGui_ImplDX11_Init(app->d3d11.device(), app->d3d11.context())) {
    ImGui::DestroyContext();
    app->d3d11.shutdown();
    DestroyWindow(hwnd);
    return 1;
  }
  app->imguiReady = true;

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

    ImGui_ImplDX11_NewFrame();
    ImGui_ImplWin32_NewFrame();
    ImGui::NewFrame();
    drawWorkspace(*app);
    ImGui::Render();

    if (app->d3d11.beginFrame(0.045f, 0.060f, 0.075f)) {
      static std::vector<landscaper::render::d3d11::TerrainRenderVertex> surfaceVertices;
      static std::vector<uint32_t> surfaceIndices;
      static std::vector<landscaper::render::d3d11::TerrainRenderVertex> caveVertices;
      static std::vector<uint32_t> caveIndices;
      ImGuiViewport* mainViewport = ImGui::GetMainViewport();
      const float shelfHeight = 62.0f;
      const float leftWidth = app->showToolPanel ? 254.0f : 0.0f;
      const float rightWidth = app->showLayerPanel ? 326.0f : 0.0f;
      const float renderX = mainViewport->WorkPos.x + leftWidth;
      const float renderY = mainViewport->WorkPos.y + shelfHeight;
      const float renderWidth = std::max(200.0f, mainViewport->WorkSize.x - leftWidth - rightWidth);
      const float renderHeight = std::max(180.0f, mainViewport->WorkSize.y - shelfHeight);
      if (app->activeDomain == EditorDomain::Surface) {
        buildTerrainMesh(app->doc, surfaceVertices, surfaceIndices);
        app->d3d11.drawTerrain(
            surfaceVertices, surfaceIndices,
            app->orbitYaw, app->orbitPitch, app->terrainCameraDistance,
            renderX, renderY, renderWidth, renderHeight);
      } else {
        buildCaveMesh(app->doc, caveVertices, caveIndices);
        app->d3d11.drawTerrain(
            caveVertices, caveIndices,
            app->orbitYaw, app->orbitPitch, app->terrainCameraDistance,
            renderX, renderY, renderWidth, renderHeight);
      }
      ImGui_ImplDX11_RenderDrawData(ImGui::GetDrawData());
      if (!app->d3d11.endFrame() && app->d3d11.diagnostics().deviceLost) {
        GetClientRect(hwnd, &rc);
        app->d3d11.initialize(hwnd, static_cast<uint32_t>(rc.right - rc.left),
                              static_cast<uint32_t>(rc.bottom - rc.top));
        ImGui_ImplDX11_InvalidateDeviceObjects();
      }
    }
  }

  if (app->imguiReady) {
    ImGui_ImplDX11_Shutdown();
    ImGui_ImplWin32_Shutdown();
    app->imguiReady = false;
  }
  ImGui::DestroyContext();
  app->d3d11.shutdown();
  return static_cast<int>(msg.wParam);
}

#endif  // _WIN32
