#pragma once

#include <array>
#include <cstdint>
#include <string>
#include <vector>

namespace landscaper::core {

constexpr float kLandscapeWaterBaseRadius = 64.0f;
constexpr float kMaxAddedOceanDistance = 448.0f;
constexpr float kMaxWaterRadius = kLandscapeWaterBaseRadius + kMaxAddedOceanDistance;
constexpr float kMinWaterRadius = kLandscapeWaterBaseRadius;
constexpr const char* kPureClayMaterialName = "PureClayPerimeterDepth";
constexpr const char* kPerimeterFillNodeName = "PerimeterClayFill";
constexpr const char* kWaterSurfaceNodeName = "WaterSurface";
constexpr const char* kTerrainExportGroupName = "TerrainHeightSurface";

enum class WaterSurfaceMode { Plane, Ocean };
enum class QualityTier { Basic, Standard, Advanced };

struct OceanModifierSettings {
  int subdivision = 48;
  float waveScale = 1.0f;
  float waveAmplitude = 0.35f;
  float waveDirectionDeg = 28.0f;
  float waveSpeed = 1.0f;
  int waveDetail = 3;
  uint32_t seed = 7421;
};

struct PerimeterFillExportOptions {
  bool enabled = false;
  bool previewInViewport = false;
  float bottomLevel = -2.0f;
  float downwardDepth = 4.0f;
  float outwardExtension = 2.0f;
};

struct SceneExportOptions {
  bool includeTerrainHeight = true;
  bool includeWaterSurface = true;
  PerimeterFillExportOptions perimeterFill{};
};

struct WaterEnvironmentOptions {
  bool waterEnabled = true;
  float waterLevel = 1.4f;
  WaterSurfaceMode waterSurfaceMode = WaterSurfaceMode::Plane;
  bool waterWaveAnimation = false;
  bool waterTextureAnimation = false;
  float waterOpacity = 0.72f;
  float waterRadius = kLandscapeWaterBaseRadius;
  QualityTier qualityTier = QualityTier::Standard;
  OceanModifierSettings oceanModifier{};
};

struct WaterRadiusClampResult {
  float requested = kLandscapeWaterBaseRadius;
  float effective = kLandscapeWaterBaseRadius;
  float baseRadius = kLandscapeWaterBaseRadius;
  float addedDistance = 0.0f;
  bool clamped = false;
  float maxRadius = kMaxWaterRadius;
};

struct OceanSubdivisionResult {
  int requested = 48;
  int effective = 48;
  int cap = 64;
  bool wasCapped = false;
};

struct MeshBounds {
  float minX = 0.0f;
  float minY = 0.0f;
  float minZ = 0.0f;
  float maxX = 0.0f;
  float maxY = 0.0f;
  float maxZ = 0.0f;
};

struct WaterPlaneExportMesh {
  WaterSurfaceMode mode = WaterSurfaceMode::Plane;
  int subdivisions = 1;
  float effectiveRadius = kLandscapeWaterBaseRadius;
  bool isFlat = true;
  std::vector<float> positions;
  std::vector<float> normals;
  std::vector<float> uvs;
  std::vector<uint32_t> indices;
  size_t vertexCount = 0;
  size_t triangleCount = 0;
  MeshBounds bounds{};
};

enum class ApertureSide { North, East, South, West, Bottom };

struct TunnelPerimeterAperture {
  std::string pathId;
  ApertureSide side = ApertureSide::North;
  float centerX = 0.0f;
  float centerY = 0.0f;
  float centerZ = 0.0f;
  float halfWidth = 2.0f;
  float halfHeight = 1.7f;
};

struct PerimeterFillMeshResult {
  std::vector<float> positions;
  std::vector<float> normals;
  std::vector<float> uvs;
  std::vector<uint32_t> indices;
  size_t vertexCount = 0;
  size_t triangleCount = 0;
  MeshBounds bounds{};
  float bottomY = -6.0f;
  float downwardDepth = 4.0f;
  float outwardExtension = 2.0f;
  std::array<std::array<float, 3>, 4> cornerOuterPoints{};
  float adjacentSeamGapMax = 0.0f;
  int subtractedApertureCount = 0;
  std::vector<std::string> intentionalOpenings;
};

struct PerimeterValidationReport {
  bool valid = false;
  bool hasNaN = false;
  int invertedWindingCount = 0;
  float cornerGapMax = 0.0f;
  size_t triangleCount = 0;
  int sideCount = 4;
  int subtractedApertureCount = 0;
  std::vector<std::string> intentionalOpenings;
  MeshBounds bounds{};
};

enum class RiverCurveInterp { Smooth, Linear, Terraced };

struct RiverBankCurvePoint {
  float t = 0.0f;
  float y = 0.0f;
};

float evaluateRiverBankCurve(
    const std::vector<RiverBankCurvePoint>& points,
    float uInput,
    RiverCurveInterp interpolation = RiverCurveInterp::Smooth,
    float steepness = 1.0f);

WaterRadiusClampResult clampWaterRadius(
    float requestedRadius,
    float minBaseRadius = kLandscapeWaterBaseRadius,
    float maxOuterRadius = kMaxWaterRadius);

OceanSubdivisionResult capOceanSubdivision(
    int requested,
    QualityTier tier = QualityTier::Standard,
    bool isSoftwareRenderer = false);

OceanModifierSettings normalizeOceanModifier(const OceanModifierSettings& mod);

SceneExportOptions normalizeSceneExportOptions(const SceneExportOptions& opts);

float evaluateOceanWaveHeight(
    float wx, float wz, float timeSec, const OceanModifierSettings& modifier);

WaterPlaneExportMesh buildWaterPlaneExportMesh(
    const WaterEnvironmentOptions& env,
    bool isSoftwareRenderer = false,
    float waveTimeSec = 0.0f);

WaterPlaneExportMesh buildFlatWaterExportMesh(const WaterEnvironmentOptions& env);

std::vector<uint8_t> generatePureClayRgba(int size = 128);

PerimeterFillMeshResult buildFourSidedPerimeterFillMesh(
    const std::vector<float>& heights,
    int gridSize,
    float worldSize,
    const PerimeterFillExportOptions& options,
    const std::vector<TunnelPerimeterAperture>& tunnelApertures = {});

PerimeterValidationReport validatePerimeterFillMesh(const PerimeterFillMeshResult& mesh);

}  // namespace landscaper::core
