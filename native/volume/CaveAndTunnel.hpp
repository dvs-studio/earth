#pragma once

#include <array>
#include <cstdint>
#include <functional>
#include <string>
#include <unordered_map>
#include <vector>

namespace landscaper::volume {

constexpr int kSdfChunkSize = 16;
constexpr float kSdfBgValue = 10.0f;

struct Vec3 {
  float x = 0.0f;
  float y = 0.0f;
  float z = 0.0f;
};

struct SdfChunkBlock {
  std::string key;
  int cx = 0;
  int cy = 0;
  int cz = 0;
  bool dirty = true;
  uint32_t revision = 1;
  std::vector<float> data;
};

class ChunkedSdfVolume {
 public:
  explicit ChunkedSdfVolume(float voxelSize = 1.0f);

  static std::string keyOf(int cx, int cy, int cz);

  float getVoxel(int vx, int vy, int vz) const;
  void setVoxel(int vx, int vy, int vz, float val);

  std::vector<float> sampleChunkWithGhostBorder(int cx, int cy, int cz) const;

  void syncFromDenseArray(
      const std::vector<float>& dense,
      const std::array<int, 3>& dims,
      const std::array<float, 3>& origin,
      float voxelSize = 1.0f);

  void exportToDenseArray(
      std::vector<float>& dense,
      const std::array<int, 3>& dims,
      const std::array<float, 3>& origin,
      float voxelSize = 1.0f) const;

  size_t chunkCount() const { return chunks_.size(); }
  size_t dirtyCount() const;

 private:
  float voxelSize_;
  std::unordered_map<std::string, SdfChunkBlock> chunks_;
};

enum class TunnelProfileShape { Circular, Arched, RoundedBox, Elliptical };

struct TunnelControlPoint {
  float x = 0.0f;
  float y = 0.0f;
  float z = 0.0f;
  float width = -1.0f;   // < 0 uses path default
  float height = -1.0f;  // < 0 uses path default
  float chamberScale = 1.0f;
  Vec3 inTangentOffset{};
  Vec3 outTangentOffset{};
  bool hasBezierHandles = false;
};

struct TunnelPathSpec {
  std::string id;
  float width = 4.0f;
  float height = 3.4f;
  float tension = 0.35f;
  float rollDeg = 0.0f;
  float portalRadius = 1.25f;
  TunnelProfileShape profileShape = TunnelProfileShape::Arched;
  float roofCurvature = 0.75f;
  float floorFlatness = 0.65f;
  float smoothnessRoughness = 0.18f;
  bool openBoundaryAllowed = true;
  std::vector<TunnelControlPoint> points;
};

struct TunnelFrameSample {
  Vec3 position;
  Vec3 tangent;
  Vec3 right;
  Vec3 up;
  float arcDist = 0.0f;
  float t = 0.0f;
  float halfWidth = 2.0f;
  float halfHeight = 1.7f;
  float chamberScale = 1.0f;
};

struct TunnelGenerationReport {
  int modifiedVoxels = 0;
  std::vector<std::string> touchedChunkKeys;
  int selfIntersectionCount = 0;
  int resampledPoints = 0;
  std::vector<std::string> intentionalBoundaryOpenings;
};

std::vector<TunnelFrameSample> buildResampledTunnelFrames(
    const TunnelPathSpec& path, float stepMetres = 0.85f);

float evalTunnelCrossSectionSdf(
    float localX,
    float localY,
    float halfW,
    float halfH,
    TunnelProfileShape shape = TunnelProfileShape::Arched,
    float roofCurvature = 0.75f,
    float floorFlatness = 0.65f);

TunnelGenerationReport applyCaveTunnelToDenseSdf(
    std::vector<float>& sdf,
    const std::array<int, 3>& dims,
    const std::array<float, 3>& origin,
    float voxelSize,
    const TunnelPathSpec& path);

enum class CaveSurfaceClass {
  Floor,
  SideWall,
  Ceiling,
  OverhangUnderside,
  EntranceRim,
  TunnelInterior,
  Exterior
};

CaveSurfaceClass classifyCaveSurfacePoint(
    const Vec3& pos,
    const Vec3& normal,
    const std::function<float(float, float, float)>& sampleSdfAt,
    const std::vector<TunnelPathSpec>& tunnelPaths = {},
    const std::vector<Vec3>& entranceCenters = {});

struct CaveSandToClaySettings {
  float mixAmount = 0.5f;
  float randomAmount = 0.4f;
  uint32_t seed = 101;
  float scale = 4.5f;
  bool clayOnly = false;
};

struct SandToClaySample {
  uint8_t r = 214;
  uint8_t g = 192;
  uint8_t b = 148;
  float clayFactor = 0.0f;
};

SandToClaySample evaluateSandToClaySubstrate(
    float u, float v, const CaveSandToClaySettings& settings);

struct CaveColourLayerCpu {
  bool visible = true;
  float opacity = 1.0f;
  bool multiplyBlend = false;
  std::vector<uint8_t> rgba;
};

struct CaveDerivedMapsResult {
  int size = 64;
  std::vector<uint8_t> albedoRgba;
  std::vector<uint8_t> sdfInfluenceGray;
  std::vector<uint8_t> detailInfluenceGray;
  std::vector<uint8_t> combinedHeightGray;
  std::vector<uint8_t> normalRgba;
  std::vector<uint8_t> roughnessGray;
  std::vector<uint8_t> packedOrmRgba;
};

CaveDerivedMapsResult deriveCaveExportMaps(
    int textureSize,
    const CaveSandToClaySettings& sandToClay,
    const std::vector<CaveColourLayerCpu>& colourLayers,
    const std::vector<float>& displacementDetail,
    float sdfHeightContribution,
    float detailContribution,
    const std::vector<float>& sdf,
    const std::array<int, 3>& sdfDims);

}  // namespace landscaper::volume
