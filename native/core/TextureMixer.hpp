#pragma once

#include <array>
#include <cstdint>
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
  std::string materialId;
  float worldScale = 0.08f;
  float triplanarSharpness = 4.0f;
  float opacity = 1.0f;
  MixerMaskSource maskSource = MixerMaskSource::WeightChannel;
  uint8_t weightChannel = 0;
  MixerBlendMode blendMode = MixerBlendMode::Normal;
  float heightInfluence = 0.35f;
  float randomAmount = 0.25f;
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

std::vector<TextureMixerLayer> createDefaultMixerLayers();

RgbColor evaluateCpuTextureMixer(
    const std::vector<TextureMixerLayer>& layers,
    const MixerEvalInput& input,
    const std::unordered_map<std::string, RgbColor>& materialColors);

}  // namespace landscaper::materials
