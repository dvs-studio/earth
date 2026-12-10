#pragma once

#include <array>
#include <cstdint>
#include <string>
#include <unordered_map>
#include <vector>

#include "BrushSampler.hpp"
#include "TextureMixer.hpp"

namespace landscaper::volume {
struct TunnelPathSpec;
struct TunnelGenerationReport;
}

namespace landscaper::core {

constexpr int kGridSize = 129;
constexpr int kTileCells = 32;
constexpr int kTilesPerSide = 4;
constexpr float kWorldSize = 128.0f;
constexpr float kCellSize = kWorldSize / static_cast<float>(kGridSize - 1);
constexpr float kHalfWorld = kWorldSize * 0.5f;

constexpr std::array<int, 3> kSdfDims{49, 29, 49};
constexpr float kSdfVoxelSize = 1.0f;
constexpr std::array<float, 3> kSdfOrigin{-24.0f, -4.0f, -24.0f};

enum class TerrainPreset { Alpine, Canyon, Archipelago, Rolling, Flat };
enum class TerrainTool { Raise, Lower, Flatten, Smooth, Terrace, Noise };
enum class VolumetricTool { AddSolid, CarveVoid, SmoothSdf };
enum class FalloffCurve { Smoothstep, Linear, Sharp, Plateau };

struct TerrainConstraints {
  bool enabled = false;
  float minHeight = -20.0f;
  float maxHeight = 45.0f;
  float minSlopeDeg = 0.0f;
  float maxSlopeDeg = 90.0f;
};

struct BrushSettings {
  float radius = 8.0f;
  float strength = 0.45f;
  FalloffCurve falloff = FalloffCurve::Smoothstep;
  float targetHeight = 6.0f;
  float terraceStep = 2.0f;
  float terraceSharpness = 0.65f;
  float noiseScale = 1.6f;
  uint32_t noiseSeed = 1337;
  uint8_t activeMaterial = 0;
  bool eraseMode = false;
  BrushMaskSettings mask{};
  TerrainConstraints constraints{};
};

struct ChunkMetadata {
  int id = 0;
  int tileX = 0;
  int tileZ = 0;
  uint32_t revision = 1;
  bool dirty = true;
  float minY = 0.0f;
  float maxY = 0.0f;
};

struct EnvironmentSettings {
  bool waterEnabled = true;
  float waterLevel = 1.4f;
  float sunAzimuth = 42.0f;
  float sunElevation = 38.0f;
  float fogDensity = 0.0038f;
  float exposure = 1.08f;
};

struct Point3 {
  float x = 0.0f;
  float y = 0.0f;
  float z = 0.0f;
};

enum class PathKind : uint8_t { Road, River, Footpath, Shoreline, Bridge, CaveTunnel };

struct BezierControlPoint {
  Point3 position;
  // Tangents are offsets relative to position, so moving a point preserves its handle shape.
  Point3 inTangentOffset;
  Point3 outTangentOffset;
  bool smooth = true;
  float width = -1.0f;
  float height = -1.0f;
};

struct SplinePath {
  std::string id;
  std::string name;
  PathKind kind = PathKind::Road;
  bool isRiver = false;  // Legacy compatibility; new code should use kind.
  float width = 4.0f;
  float shoulderWidth = 3.0f;
  // Type-aware selected-path control: channel/tunnel depth or deck/path elevation offset.
  float depthOffset = 0.0f;
  float tension = 0.35f;
  std::vector<Point3> points;  // Legacy point representation retained for older tunnel fixtures.
  std::vector<BezierControlPoint> bezierPoints;
};

enum class CaveSubstrateMode { SandToClay, ClayOnly };

struct CaveSubstrateSettings {
  CaveSubstrateMode mode = CaveSubstrateMode::SandToClay;
  float mixAmount = 0.5f;
  float randomAmount = 0.4f;
  uint32_t seed = 101;
  float scale = 4.5f;
};

struct HistoryDelta {
  std::string label;
  std::vector<uint32_t> heightIndices;
  std::vector<float> beforeHeights;
  std::vector<float> afterHeights;
  std::vector<uint32_t> weightIndices;
  std::vector<float> beforeWeights;
  std::vector<float> afterWeights;
  std::vector<uint32_t> sdfIndices;
  std::vector<float> beforeSdf;
  std::vector<float> afterSdf;
  std::string paintLayerId;
  std::vector<uint32_t> paintIndices;
  std::vector<float> beforePaintWeights;
  std::vector<float> afterPaintWeights;
  bool hasLayerSnapshot = false;
  std::vector<materials::UnifiedMaterialLayer> beforeLayers;
  std::vector<materials::UnifiedMaterialLayer> afterLayers;
  std::string beforeActiveLayerId;
  std::string afterActiveLayerId;
  bool hasCaveBaseSnapshot = false;
  CaveSubstrateSettings beforeCaveBase;
  CaveSubstrateSettings afterCaveBase;
  bool hasPathSnapshot = false;
  std::vector<SplinePath> beforePaths;
  std::vector<SplinePath> afterPaths;
};

class TerrainDocument {
 public:
  explicit TerrainDocument(TerrainPreset initialPreset = TerrainPreset::Alpine);

  float gridToWorldX(int gx) const { return static_cast<float>(gx) * kCellSize - kHalfWorld; }
  float gridToWorldZ(int gz) const { return static_cast<float>(gz) * kCellSize - kHalfWorld; }
  float worldToGridX(float wx) const { return (wx + kHalfWorld) / kCellSize; }
  float worldToGridZ(float wz) const { return (wz + kHalfWorld) / kCellSize; }

  float getHeight(int gx, int gz) const;
  float sampleHeightBilinear(float wx, float wz) const;
  float sampleSlope(int gx, int gz) const;
  std::array<float, 3> sampleNormal(int gx, int gz) const;

  void computeAutoBiomeWeightsForRegion(
      int minGx = 0, int maxGx = kGridSize - 1, int minGz = 0, int maxGz = kGridSize - 1);

  std::vector<int> applyPreset(TerrainPreset preset);

  std::vector<int> applyHeightBrushSegment(
      TerrainTool tool,
      float ax,
      float az,
      float bx,
      float bz,
      const BrushSettings& settings,
      const MaskImageBuffer* maskBuffer = nullptr,
      std::unordered_map<uint32_t, float>* touchedMap = nullptr,
      float strokeOriginX = 0.0f,
      float strokeOriginZ = 0.0f,
      bool useExplicitStrokeOrigin = false);

  std::vector<int> applyMaterialBrushSegment(
      uint8_t channel,
      float ax,
      float az,
      float bx,
      float bz,
      const BrushSettings& settings,
      const MaskImageBuffer* maskBuffer = nullptr,
      std::unordered_map<uint32_t, float>* touchedMap = nullptr,
      float strokeOriginX = 0.0f,
      float strokeOriginZ = 0.0f,
      bool useExplicitStrokeOrigin = false);

  std::vector<int> applySurfaceLayerPaintSegment(
      const std::string& layerId,
      float ax,
      float az,
      float bx,
      float bz,
      const BrushSettings& settings,
      const MaskImageBuffer* maskBuffer = nullptr,
      std::unordered_map<uint32_t, float>* touchedMap = nullptr,
      float strokeOriginX = 0.0f,
      float strokeOriginZ = 0.0f,
      bool useExplicitStrokeOrigin = false);
  void commitSurfaceLayerPaintStroke(
      const std::string& layerId,
      const std::string& label,
      const std::unordered_map<uint32_t, float>& touchedMap);
  std::vector<int> applyCaveLayerPaintSphere(
      const std::string& layerId,
      Point3 center,
      float radius,
      float strength,
      bool erase,
      std::unordered_map<uint32_t, float>* touchedMap = nullptr);

  bool addUnifiedLayer(materials::LayerDomain domain);
  bool removeUnifiedLayer(const std::string& layerId);
  bool activateUnifiedLayer(const std::string& layerId);
  bool setUnifiedLayerColor(const std::string& layerId, const std::array<float, 4>& color);
  bool setUnifiedLayerMaterial(const std::string& layerId, const std::string& materialId);
  bool setUnifiedLayerVisible(const std::string& layerId, bool visible);
  bool setUnifiedLayerOpacity(const std::string& layerId, float opacity);
  bool setCaveSubstrateMode(CaveSubstrateMode mode);
  bool upsertPath(SplinePath path);
  bool removePath(const std::string& pathId);
  bool setPathDepth(const std::string& pathId, float depthOffset);
  const std::vector<SplinePath>& paths() const { return paths_; }
  const SplinePath* findPath(const std::string& pathId) const;
  landscaper::volume::TunnelGenerationReport generateCaveTunnel(const landscaper::volume::TunnelPathSpec& path);
  bool setCaveSandToClay(float mixAmount, float randomAmount, uint32_t seed, float scale);

  bool applyVolumetricBrush(
      VolumetricTool tool,
      Point3 center,
      float radius,
      float strength,
      const BrushSettings& settings,
      const MaskImageBuffer* maskBuffer = nullptr,
      std::unordered_map<uint32_t, float>* touchedMap = nullptr,
      float strokeOriginX = 0.0f,
      float strokeOriginZ = 0.0f,
      bool useExplicitStrokeOrigin = false);

  void commitHeightStroke(const std::string& label, const std::unordered_map<uint32_t, float>& touchedMap);
  void commitWeightStroke(const std::string& label, const std::unordered_map<uint32_t, float>& touchedMap);
  void commitSdfStroke(const std::string& label, const std::unordered_map<uint32_t, float>& touchedMap);

  std::vector<int> runThermalErosion(int iterations, float talusAngle, float strength);
  std::vector<int> bakeHeightArray(
      const std::vector<float>& samples, int imgWidth, int imgHeight, float scale,
      const std::string& label = "Bake Height Relief Map");

  bool undo();
  bool redo();
  size_t undoDepth() const { return undoStack_.size(); }
  size_t redoDepth() const { return redoStack_.size(); }

  void recomputeAllChunkBounds();
  void recomputeChunkBounds(const std::vector<int>& tileIds);
  void markTilesDirty(const std::vector<int>& tileIds);
  std::vector<int> getTilesInGridBounds(int minGx, int maxGx, int minGz, int maxGz) const;

  const std::vector<float>& heights() const { return heights_; }
  const std::vector<float>& weights() const { return weights_; }
  const std::vector<float>& sdf() const { return sdf_; }
  std::vector<float>& mutableSdf() { return sdf_; }
  const std::vector<ChunkMetadata>& chunks() const { return chunks_; }
  const EnvironmentSettings& environment() const { return environment_; }
  const std::vector<materials::TextureMixerLayer>& mixerLayers() const { return mixerLayers_; }
  const std::vector<materials::UnifiedMaterialLayer>& unifiedLayers() const { return unifiedLayers_; }
  std::vector<materials::UnifiedMaterialLayer>& mutableUnifiedLayers() { return unifiedLayers_; }
  const std::string& activeLayerId() const { return activeLayerId_; }
  uint8_t activeMaterialChannel() const { return activeMaterialChannel_; }
  const CaveSubstrateSettings& caveSubstrate() const { return caveSubstrate_; }
  std::vector<materials::TextureMixerLayer>& mutableMixerLayers() { return mixerLayers_; }

 private:
  void generatePresetInternal(TerrainPreset preset);
  void pushCommand(HistoryDelta cmd);
  void commitLayerStateChange(
      const std::string& label,
      const std::vector<materials::UnifiedMaterialLayer>& beforeLayers,
      const std::string& beforeActiveLayerId,
      const CaveSubstrateSettings& beforeCaveBase);

  std::string projectName_ = "Alpine Basin";
  std::vector<float> heights_;
  std::vector<float> weights_;
  std::vector<float> sdf_;
  std::vector<SplinePath> paths_;
  EnvironmentSettings environment_{};
  std::vector<ChunkMetadata> chunks_;
  std::vector<materials::TextureMixerLayer> mixerLayers_;
  std::vector<materials::UnifiedMaterialLayer> unifiedLayers_;
  std::string activeLayerId_;
  uint8_t activeMaterialChannel_ = 0;
  uint32_t nextLayerSerial_ = 1;
  CaveSubstrateSettings caveSubstrate_{};
  std::vector<HistoryDelta> undoStack_;
  std::vector<HistoryDelta> redoStack_;
};

}  // namespace landscaper::core
