#pragma once

#include <array>
#include <cstdint>
#include <functional>
#include <string>
#include <unordered_map>
#include <vector>

namespace landscaper::materials {

enum class MixerBlendMode { Normal, HeightBiased, Multiply, AddClamped };
enum class MixerMaskSource { WeightChannel, Height, Slope, Noise };

struct TextureMixerLayer {
  std::string id;
  std::string name;
  bool enabled = true;
  bool solo = false;
  bool locked = false;
  std::string materialId;
  float worldScale = 0.08f;
  float triplanarSharpness = 4.0f;
  float opacity = 1.0f;
  MixerMaskSource maskSource = MixerMaskSource::WeightChannel;
  uint8_t weightChannel = 0;
  MixerBlendMode blendMode = MixerBlendMode::Normal;
  float heightInfluence = 0.35f;
  float randomAmount = 0.25f;
  float offsetX = 0.0f;
  float offsetY = 0.0f;
  float rotationDeg = 0.0f;
  float scaleVar = 0.15f;
  float colorVar = 0.12f;
  uint32_t seed = 101;
  bool seedLocked = false;
};

struct MixerEvalInput {
  float wx = 0.0f;
  float wy = 0.0f;
  float wz = 0.0f;
  float slopeNorm = 0.0f;
  std::array<float, 4> weights{1.0f, 0.0f, 0.0f, 0.0f};
};

struct RgbColor {
  float r = 0.5f;
  float g = 0.5f;
  float b = 0.5f;
};

struct RandomizedSampleCoords {
  float u = 0.0f;
  float v = 0.0f;
  float colorTint = 1.0f;
};

struct CompositeBakeResult {
  int resolution = 256;
  std::vector<uint8_t> albedoRgba;
  std::vector<uint8_t> roughnessGray;
  std::vector<uint8_t> normalRgba;
  std::vector<uint8_t> aoGray;
  std::vector<float> heightFloat;
  bool preservesSourceLayers = true;
};

std::vector<TextureMixerLayer> createDefaultMixerLayers();

RandomizedSampleCoords computeRandomizedSampleCoords(
    float wx, float wz, const TextureMixerLayer& layer);

RgbColor evaluateCpuTextureMixer(
    const std::vector<TextureMixerLayer>& layers,
    const MixerEvalInput& input,
    const std::unordered_map<std::string, RgbColor>& materialColors);

CompositeBakeResult bakeCompositeMixerMaps(
    const std::vector<TextureMixerLayer>& layers,
    const std::function<MixerEvalInput(float u, float v)>& sampleTerrainAt,
    int resolution,
    const std::unordered_map<std::string, RgbColor>& materialColors);

enum class LayerDomain { Surface, Cave };
enum class LayerPayloadKind { SurfacePbr, CaveColour, CaveDisplacement };

struct GrayscaleDisplacementPayload {
  bool enabled = false;
  int width = 0;
  int height = 0;
  float strength = 1.0f;
  std::vector<float> samples;
};

struct UnifiedMaterialLayer {
  std::string id;
  std::string name;
  LayerDomain domain = LayerDomain::Surface;
  std::string ownerId = "surface-terrain";
  LayerPayloadKind payloadKind = LayerPayloadKind::SurfacePbr;
  // New software-owned layers can paint into independent alpha coverage buffers.
  // Legacy four-channel biome weights remain separate and continue to drive old Mixer layers.
  std::string materialId;
  std::array<float, 4> solidColor{0.72f, 0.62f, 0.48f, 1.0f};
  bool hasSolidColor = false;
  uint8_t weightChannel = 0;
  int paintWidth = 0;
  int paintHeight = 0;
  int paintDepth = 1;
  std::vector<float> paintWeights;
  bool visible = true;
  bool solo = false;
  bool locked = false;
  float opacity = 1.0f;   // visual compositing only
  float layerFill = -1.0f; // 0..100 grayscale displacement only; < 0 means no displacement source
  MixerBlendMode blendMode = MixerBlendMode::Normal;
  bool hasDisplacementSource = false;
  GrayscaleDisplacementPayload grayscaleDisplacement;
};

struct DomainValidationResult {
  bool ok = false;
  std::string error;
};

DomainValidationResult validateSameDomainLayerMerge(
    const std::vector<UnifiedMaterialLayer>& layers,
    const std::vector<std::string>& targetIds);

struct CombinedDisplacementResult {
  int resolution = 0;
  std::vector<float> combinedScalar;
  std::vector<float> normalizedHeight;
  std::vector<uint8_t> normalRgba;
};

CombinedDisplacementResult evaluateCombinedGrayscaleDisplacement(
    const std::vector<UnifiedMaterialLayer>& layers,
    int resolution,
    LayerDomain domainFilter);

struct CaveOpeningBlendSettings {
  bool enabled = true;
  float blendDistance = 3.5f;
  float smoothness = 0.65f;
  float materialContinuity = 0.72f;
};

struct CaveOpeningBlendSample {
  float wx = 0.0f;
  float wy = 0.0f;
  float wz = 0.0f;
  float landscapeHeight = 0.0f;
  float landscapeNormalY = 1.0f;
  float caveNormalY = 1.0f;
  float sdfValue = 1.0f;
  float sdfAbove = 1.0f;
  float entranceX = 0.0f;
  float entranceY = 0.0f;
  float entranceZ = 0.0f;
};

struct CaveOpeningBlendEvalResult {
  float blendWeight = 0.0f;
  float targetElevationDelta = 0.0f;
  float materialContinuityWeight = 0.0f;
  bool preservesAperture = true;
  bool preservesOverhang = true;
};

CaveOpeningBlendEvalResult evaluateCaveOpeningBlendField(
    const CaveOpeningBlendSample& sample,
    const CaveOpeningBlendSettings& settings);

}  // namespace landscaper::materials

