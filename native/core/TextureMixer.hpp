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

}  // namespace landscaper::materials
