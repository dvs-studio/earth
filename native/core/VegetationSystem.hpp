#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace landscaper::core {

struct VegetationPngValidation {
  bool valid = false;
  int width = 0;
  int height = 0;
  bool hasAlphaChannel = false;
  float alphaCoverageRatio = 0.0f;
  bool opaqueBackgroundWarning = false;
  bool blankAlphaWarning = false;
};

struct ProceduralVegetationTemplateSpec {
  std::string id = "veg-tpl-meadow-1";
  std::string name = "Meadow Grass & Wildflowers";
  int bladeTuftCount = 6;
  float weightDensity = 0.78f;
  float rotationVariation = 0.65f;
  float directionalVariation = 0.45f;
  float heightMin = 0.55f;
  float heightMax = 1.05f;
  float widthMin = 0.65f;
  float widthMax = 1.15f;
  float leanAmount = 0.28f;
  float clumpRadius = 0.38f;
  float flowerProportion = 0.28f;
  float colorSeasonShift = 0.0f;
  uint32_t seed = 3104;
};

struct CompiledVegetationCardQuad {
  float offsetX = 0.0f;
  float offsetZ = 0.0f;
  float yawDeg = 0.0f;
  float tiltDeg = 0.0f;
  float width = 1.0f;
  float height = 1.0f;
  bool isFlower = false;
};

struct CompiledVegetationCardItem {
  std::string templateId;
  uint32_t seed = 3104;
  float boundingRadius = 0.8f;
  std::vector<CompiledVegetationCardQuad> cardQuads;
};

enum class VegetationSizingMode { ExactCount, TargetDensity };
enum class VegetationSourceKind { ProceduralCards, GlbVegetation };

struct VegetationWholeFieldSpec {
  VegetationSizingMode sizingMode = VegetationSizingMode::ExactCount;
  int targetCount = 280;
  float targetDensityPer100m2 = 4.5f;
  float clumpingFactor = 0.35f;  // [-1..+1], negative = inverse/even spacing
  float minSlopeDeg = 0.0f;
  float maxSlopeDeg = 38.0f;
  float minHeight = -5.0f;
  float maxHeight = 28.0f;
  float minScale = 0.75f;
  float maxScale = 1.35f;
  float positionJitter = 0.35f;
  float yawJitterDeg = 180.0f;
};

struct VegetationInstanceCpu {
  float x = 0.0f;
  float y = 0.0f;
  float z = 0.0f;
  float yaw = 0.0f;
  float scale = 1.0f;
  std::string sourceId;
};

struct VegetationLayerCpu {
  std::string id;
  bool visible = true;
  bool previewOnly = false;
  VegetationSourceKind sourceKind = VegetationSourceKind::ProceduralCards;
  std::string templateId;
  std::string glbKind;
  std::vector<VegetationInstanceCpu> instances;
};

struct VegetationExportGroupCpu {
  std::string groupName;
  VegetationSourceKind sourceKind = VegetationSourceKind::ProceduralCards;
  std::string sourceKey;
  std::vector<VegetationInstanceCpu> instances;
};

VegetationPngValidation validatePngCardBuffer(
    int width, int height, const std::vector<uint8_t>& rgba);

CompiledVegetationCardItem compileProceduralCardCluster(
    const ProceduralVegetationTemplateSpec& tpl);

std::vector<VegetationInstanceCpu> distributeWholeFieldInstances(
    const std::string& sourceId,
    const VegetationWholeFieldSpec& cfg,
    uint32_t seed,
    const std::vector<float>& heights,
    int gridSize,
    float worldSize,
    const std::vector<uint8_t>* exclusionMask = nullptr,
    int exclusionMaskSize = 64);

float computeNearestNeighborMean(const std::vector<VegetationInstanceCpu>& instances);

std::vector<VegetationExportGroupCpu> groupVegetationForExport(
    const std::vector<VegetationLayerCpu>& layers);

}  // namespace landscaper::core
