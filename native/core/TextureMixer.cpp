#include "core/TextureMixer.hpp"
#include "core/Noise.hpp"

#include <algorithm>

namespace landscaper::materials {

std::vector<TextureMixerLayer> createDefaultMixerLayers() {
  return {
      {"mix-grass", "Alpine Meadow", true, false, "moss-lichen", 0.08f, 4.0f, 1.0f,
       MixerMaskSource::WeightChannel, 0, MixerBlendMode::Normal, 0.35f, 0.25f, 101, false},
      {"mix-rock", "Alpine Limestone", true, false, "alpine-rock", 0.07f, 5.0f, 1.0f,
       MixerMaskSource::WeightChannel, 1, MixerBlendMode::HeightBiased, 0.6f, 0.30f, 202, false},
      {"mix-sand", "Sandstone Sediment", true, false, "sandstone", 0.09f, 3.5f, 1.0f,
       MixerMaskSource::WeightChannel, 2, MixerBlendMode::Normal, 0.25f, 0.20f, 303, false},
      {"mix-snow", "Feldspar Granite / Snow", true, false, "granite", 0.075f, 4.5f, 1.0f,
       MixerMaskSource::WeightChannel, 3, MixerBlendMode::HeightBiased, 0.45f, 0.22f, 404, false},
  };
}

RgbColor evaluateCpuTextureMixer(
    const std::vector<TextureMixerLayer>& layers,
    const MixerEvalInput& input,
    const std::unordered_map<std::string, RgbColor>& materialColors) {
  bool anySolo = false;
  for (const auto& l : layers) {
    if (l.enabled && l.solo) {
      anySolo = true;
      break;
    }
  }

  float accR = 0.0f;
  float accG = 0.0f;
  float accB = 0.0f;
  float totalW = 0.0f;
  int activeCount = 0;

  for (const auto& layer : layers) {
    if (!layer.enabled || (anySolo && !layer.solo)) continue;
    ++activeCount;

    float maskVal = 1.0f;
    switch (layer.maskSource) {
      case MixerMaskSource::WeightChannel:
        maskVal = layer.weightChannel < 4 ? input.weights[layer.weightChannel] : 0.0f;
        break;
      case MixerMaskSource::Slope:
        maskVal = std::clamp(input.slopeNorm * 2.2f, 0.0f, 1.0f);
        break;
      case MixerMaskSource::Height:
        maskVal = std::clamp((input.wy + 2.0f) / 22.0f, 0.0f, 1.0f);
        break;
      case MixerMaskSource::Noise:
        maskVal = landscaper::noise::fbm2D(input.wx * 0.05f, input.wz * 0.05f, layer.seed, 3) * 0.5f + 0.5f;
        break;
    }

    const float jitter =
        layer.randomAmount > 0.0f
            ? 1.0f + (landscaper::noise::fbm2D(input.wx * layer.worldScale, input.wz * layer.worldScale, layer.seed, 2) *
                      0.35f * layer.randomAmount)
            : 1.0f;

    auto it = materialColors.find(layer.materialId);
    const RgbColor base = (it != materialColors.end()) ? it->second : RgbColor{0.45f, 0.45f, 0.45f};
    const float sr = std::clamp(base.r * jitter, 0.0f, 1.0f);
    const float sg = std::clamp(base.g * jitter, 0.0f, 1.0f);
    const float sb = std::clamp(base.b * jitter, 0.0f, 1.0f);

    const float effectiveW = std::max(0.0f, maskVal * layer.opacity);
    if (layer.blendMode == MixerBlendMode::Multiply && totalW > 0.0f) {
      accR = accR * (1.0f - effectiveW) + accR * sr * effectiveW;
      accG = accG * (1.0f - effectiveW) + accG * sg * effectiveW;
      accB = accB * (1.0f - effectiveW) + accB * sb * effectiveW;
    } else if (layer.blendMode == MixerBlendMode::AddClamped) {
      accR = std::min(1.0f, accR + sr * effectiveW);
      accG = std::min(1.0f, accG + sg * effectiveW);
      accB = std::min(1.0f, accB + sb * effectiveW);
      totalW = std::max(totalW, 1.0f);
    } else {
      const float bias =
          layer.blendMode == MixerBlendMode::HeightBiased ? (1.0f + layer.heightInfluence * 0.45f) : 1.0f;
      const float w = effectiveW * bias;
      accR += sr * w;
      accG += sg * w;
      accB += sb * w;
      totalW += w;
    }
  }

  if (activeCount == 0 || totalW <= 1e-5f) {
    return {0.5f, 0.5f, 0.5f};
  }
  return {
      std::clamp(accR / totalW, 0.0f, 1.0f),
      std::clamp(accG / totalW, 0.0f, 1.0f),
      std::clamp(accB / totalW, 0.0f, 1.0f),
  };
}

}  // namespace landscaper::materials
