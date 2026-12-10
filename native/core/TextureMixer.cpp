#include "core/TextureMixer.hpp"
#include "core/Noise.hpp"

#include <algorithm>
#include <cmath>

namespace landscaper::materials {

namespace {

constexpr float kPi = 3.14159265358979323846f;

float cellHash2Unit(int32_t ix, int32_t iz, uint32_t seed) {
  uint32_t h = static_cast<uint32_t>(ix) * 374761393u ^
               static_cast<uint32_t>(iz) * 668265263u ^
               seed * 1442695041u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h ^= (h >> 16);
  return static_cast<float>(h) / 4294967296.0f;
}

}  // namespace

std::vector<TextureMixerLayer> createDefaultMixerLayers() {
  std::vector<TextureMixerLayer> out;
  {
    TextureMixerLayer l;
    l.id = "mix-grass";
    l.name = "Alpine Meadow";
    l.materialId = "moss-lichen";
    l.worldScale = 0.08f;
    l.triplanarSharpness = 4.0f;
    l.weightChannel = 0;
    l.blendMode = MixerBlendMode::Normal;
    l.heightInfluence = 0.35f;
    l.randomAmount = 0.25f;
    l.scaleVar = 0.15f;
    l.colorVar = 0.12f;
    l.seed = 101;
    out.push_back(l);
  }
  {
    TextureMixerLayer l;
    l.id = "mix-rock";
    l.name = "Alpine Limestone";
    l.materialId = "alpine-rock";
    l.worldScale = 0.07f;
    l.triplanarSharpness = 5.0f;
    l.weightChannel = 1;
    l.blendMode = MixerBlendMode::HeightBiased;
    l.heightInfluence = 0.6f;
    l.randomAmount = 0.30f;
    l.scaleVar = 0.18f;
    l.colorVar = 0.14f;
    l.seed = 202;
    out.push_back(l);
  }
  {
    TextureMixerLayer l;
    l.id = "mix-sand";
    l.name = "Sandstone Sediment";
    l.materialId = "sandstone";
    l.worldScale = 0.09f;
    l.triplanarSharpness = 3.5f;
    l.weightChannel = 2;
    l.blendMode = MixerBlendMode::Normal;
    l.heightInfluence = 0.25f;
    l.randomAmount = 0.20f;
    l.scaleVar = 0.12f;
    l.colorVar = 0.10f;
    l.seed = 303;
    out.push_back(l);
  }
  {
    TextureMixerLayer l;
    l.id = "mix-snow";
    l.name = "Feldspar Granite / Snow";
    l.materialId = "granite";
    l.worldScale = 0.075f;
    l.triplanarSharpness = 4.5f;
    l.weightChannel = 3;
    l.blendMode = MixerBlendMode::HeightBiased;
    l.heightInfluence = 0.45f;
    l.randomAmount = 0.22f;
    l.scaleVar = 0.14f;
    l.colorVar = 0.10f;
    l.seed = 404;
    out.push_back(l);
  }
  return out;
}

RandomizedSampleCoords computeRandomizedSampleCoords(
    float wx, float wz, const TextureMixerLayer& layer) {
  const float scale = std::max(0.005f, layer.worldScale);
  const float rotRad = layer.rotationDeg * kPi / 180.0f;
  const float sx = (wx + layer.offsetX) * scale;
  const float sz = (wz + layer.offsetY) * scale;
  const float c = std::cos(rotRad);
  const float s = std::sin(rotRad);
  const float rx = sx * c - sz * s;
  const float rz = sx * s + sz * c;

  const float amt = std::clamp(layer.randomAmount, 0.0f, 1.0f);
  if (amt <= 1e-4f) {
    return {rx, rz, 1.0f};
  }

  const int32_t cellX = static_cast<int32_t>(std::floor(rx));
  const int32_t cellZ = static_cast<int32_t>(std::floor(rz));
  const float h0 = cellHash2Unit(cellX, cellZ, layer.seed);
  const float h1 = cellHash2Unit(cellX + 1, cellZ, layer.seed + 17u);
  const float h2 = cellHash2Unit(cellX, cellZ + 1, layer.seed + 31u);
  const float h3 = cellHash2Unit(cellX + 1, cellZ + 1, layer.seed + 53u);

  const float fx = rx - static_cast<float>(cellX);
  const float fz = rz - static_cast<float>(cellZ);
  const float ux = fx * fx * (3.0f - 2.0f * fx);
  const float uz = fz * fz * (3.0f - 2.0f * fz);
  const float cellRand = (h0 * (1.0f - ux) + h1 * ux) * (1.0f - uz) +
                         (h2 * (1.0f - ux) + h3 * ux) * uz;

  const float sv = layer.scaleVar * amt;
  const float cv = layer.colorVar * amt;
  const float localScale = 1.0f + (cellRand - 0.5f) * 2.0f * sv;
  const float macroNoise =
      landscaper::noise::fbm2D(wx * scale * 0.75f, wz * scale * 0.75f, layer.seed, 2);
  const float colorTint = std::clamp(1.0f + macroNoise * (0.25f * amt + cv), 0.65f, 1.35f);

  return {
      rx * localScale + (h0 - 0.5f) * amt * 0.35f,
      rz * localScale + (h1 - 0.5f) * amt * 0.35f,
      colorTint,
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
        maskVal =
            landscaper::noise::fbm2D(input.wx * 0.05f, input.wz * 0.05f, layer.seed, 3) * 0.5f +
            0.5f;
        break;
    }

    const auto randCoords = computeRandomizedSampleCoords(input.wx, input.wz, layer);

    auto it = materialColors.find(layer.materialId);
    const RgbColor base =
        (it != materialColors.end()) ? it->second : RgbColor{0.45f, 0.45f, 0.45f};
    const float sr = std::clamp(base.r * randCoords.colorTint, 0.0f, 1.0f);
    const float sg = std::clamp(base.g * randCoords.colorTint, 0.0f, 1.0f);
    const float sb = std::clamp(base.b * randCoords.colorTint, 0.0f, 1.0f);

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
      const float bias = layer.blendMode == MixerBlendMode::HeightBiased
                             ? (1.0f + layer.heightInfluence * 0.45f)
                             : 1.0f;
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

CompositeBakeResult bakeCompositeMixerMaps(
    const std::vector<TextureMixerLayer>& layers,
    const std::function<MixerEvalInput(float u, float v)>& sampleTerrainAt,
    int resolution,
    const std::unordered_map<std::string, RgbColor>& materialColors) {
  const int res = std::clamp(resolution, 32, 1024);
  const size_t pixelCount = static_cast<size_t>(res) * static_cast<size_t>(res);

  CompositeBakeResult out;
  out.resolution = res;
  out.albedoRgba.resize(pixelCount * 4, 255);
  out.roughnessGray.resize(pixelCount, 180);
  out.normalRgba.resize(pixelCount * 4, 255);
  out.aoGray.resize(pixelCount, 240);
  out.heightFloat.resize(pixelCount, 0.0f);
  out.preservesSourceLayers = true;

  float minY = 1e9f;
  float maxY = -1e9f;

  for (int py = 0; py < res; ++py) {
    const float v = static_cast<float>(py) / static_cast<float>(std::max(1, res - 1));
    for (int px = 0; px < res; ++px) {
      const float u = static_cast<float>(px) / static_cast<float>(std::max(1, res - 1));
      const MixerEvalInput sample = sampleTerrainAt(u, v);
      const RgbColor rgb = evaluateCpuTextureMixer(layers, sample, materialColors);
      const size_t idx = static_cast<size_t>(py) * res + static_cast<size_t>(px);
      const size_t p4 = idx * 4;

      out.albedoRgba[p4] = static_cast<uint8_t>(std::round(rgb.r * 255.0f));
      out.albedoRgba[p4 + 1] = static_cast<uint8_t>(std::round(rgb.g * 255.0f));
      out.albedoRgba[p4 + 2] = static_cast<uint8_t>(std::round(rgb.b * 255.0f));
      out.albedoRgba[p4 + 3] = 255;

      const float lum = 0.299f * rgb.r + 0.587f * rgb.g + 0.114f * rgb.b;
      const float rough = std::clamp(0.92f - lum * 0.34f + sample.slopeNorm * 0.12f, 0.15f, 0.96f);
      out.roughnessGray[idx] = static_cast<uint8_t>(std::round(rough * 255.0f));

      const float ao = std::clamp(0.96f - sample.slopeNorm * 0.28f, 0.35f, 1.0f);
      out.aoGray[idx] = static_cast<uint8_t>(std::round(ao * 255.0f));

      out.heightFloat[idx] = sample.wy;
      minY = std::min(minY, sample.wy);
      maxY = std::max(maxY, sample.wy);
    }
  }

  const float hRange = std::max(1e-4f, maxY - minY);
  for (size_t i = 0; i < pixelCount; ++i) {
    out.heightFloat[i] = (out.heightFloat[i] - minY) / hRange;
  }

  for (int py = 0; py < res; ++py) {
    const int ym = std::max(0, py - 1);
    const int yp = std::min(res - 1, py + 1);
    for (int px = 0; px < res; ++px) {
      const int xm = std::max(0, px - 1);
      const int xp = std::min(res - 1, px + 1);
      const float hL = out.heightFloat[static_cast<size_t>(py) * res + xm];
      const float hR = out.heightFloat[static_cast<size_t>(py) * res + xp];
      const float hD = out.heightFloat[static_cast<size_t>(ym) * res + px];
      const float hU = out.heightFloat[static_cast<size_t>(yp) * res + px];
      const float dx = (hR - hL) * 4.0f;
      const float dy = (hU - hD) * 4.0f;
      const float nx = -dx;
      const float ny = -dy;
      const float nz = 1.0f;
      const float len = std::max(1e-5f, std::sqrt(nx * nx + ny * ny + nz * nz));
      const size_t p4 = (static_cast<size_t>(py) * res + px) * 4;
      out.normalRgba[p4] = static_cast<uint8_t>(std::round(((nx / len) * 0.5f + 0.5f) * 255.0f));
      out.normalRgba[p4 + 1] = static_cast<uint8_t>(std::round(((ny / len) * 0.5f + 0.5f) * 255.0f));
      out.normalRgba[p4 + 2] = static_cast<uint8_t>(std::round(((nz / len) * 0.5f + 0.5f) * 255.0f));
      out.normalRgba[p4 + 3] = 255;
    }
  }

  return out;
}

namespace {

float smoothstepUnit(float e0, float e1, float x) {
  if (std::abs(e1 - e0) < 1e-6f) return x >= e1 ? 1.0f : 0.0f;
  const float t = std::clamp((x - e0) / (e1 - e0), 0.0f, 1.0f);
  return t * t * (3.0f - 2.0f * t);
}

}  // namespace

DomainValidationResult validateSameDomainLayerMerge(
    const std::vector<UnifiedMaterialLayer>& layers,
    const std::vector<std::string>& targetIds) {
  if (targetIds.size() < 2) {
    return {false, "Select at least 2 layers from the same domain to merge or flatten."};
  }
  std::vector<const UnifiedMaterialLayer*> selected;
  selected.reserve(targetIds.size());
  for (const auto& id : targetIds) {
    for (const auto& l : layers) {
      if (l.id == id) {
        selected.push_back(&l);
        break;
      }
    }
  }
  if (selected.size() < 2) {
    return {false, "Selected layers could not be resolved."};
  }
  for (const auto* l : selected) {
    if (l->locked) {
      return {false, "Cannot merge or flatten locked layers."};
    }
  }
  const LayerDomain dom = selected[0]->domain;
  const std::string& owner = selected[0]->ownerId;
  const LayerPayloadKind kind = selected[0]->payloadKind;
  for (const auto* l : selected) {
    if (l->domain != dom) {
      return {false, "Cross-domain merge blocked: Surface and Cave layers occupy separate coordinate domains."};
    }
    if (dom == LayerDomain::Cave && l->ownerId != owner) {
      return {false, "Cross-object merge blocked: Cave layers belong to different Cave setups."};
    }
    if (l->payloadKind != kind) {
      return {false, "Cannot merge colour layers with scalar displacement detail layers."};
    }
  }
  return {true, ""};
}

CombinedDisplacementResult evaluateCombinedGrayscaleDisplacement(
    const std::vector<UnifiedMaterialLayer>& layers,
    int resolution,
    LayerDomain domainFilter) {
  const int res = std::max(8, resolution);
  const size_t count = static_cast<size_t>(res) * static_cast<size_t>(res);
  CombinedDisplacementResult out;
  out.resolution = res;
  out.combinedScalar.assign(count, 0.0f);
  out.normalizedHeight.assign(count, 0.5f);
  out.normalRgba.assign(count * 4, 255);

  bool anySolo = false;
  for (const auto& l : layers) {
    if (l.domain == domainFilter && l.visible && l.solo) {
      anySolo = true;
      break;
    }
  }

  for (const auto& l : layers) {
    if (l.domain != domainFilter) continue;
    if (!l.visible || (anySolo && !l.solo)) continue;
    if (!l.hasDisplacementSource || !l.grayscaleDisplacement.enabled) continue;
    if (l.layerFill <= 0.0f) continue;
    const auto& g = l.grayscaleDisplacement;
    if (g.width <= 0 || g.height <= 0 ||
        g.samples.size() < static_cast<size_t>(g.width) * static_cast<size_t>(g.height)) {
      continue;
    }

    const float fillScale = std::clamp(l.layerFill / 100.0f, 0.0f, 1.0f);
    for (int py = 0; py < res; ++py) {
      const int sy = std::min(
          g.height - 1,
          static_cast<int>(std::floor((static_cast<float>(py) / std::max(1, res - 1)) * (g.height - 1))));
      for (int px = 0; px < res; ++px) {
        const int sx = std::min(
            g.width - 1,
            static_cast<int>(std::floor((static_cast<float>(px) / std::max(1, res - 1)) * (g.width - 1))));
        const float v = g.samples[static_cast<size_t>(sy) * g.width + sx] * g.strength * fillScale;
        out.combinedScalar[static_cast<size_t>(py) * res + px] += v;
      }
    }
  }

  for (size_t i = 0; i < count; ++i) {
    out.normalizedHeight[i] = std::clamp(0.5f + out.combinedScalar[i] * 0.45f, 0.0f, 1.0f);
  }

  for (int py = 0; py < res; ++py) {
    const int ym = std::max(0, py - 1);
    const int yp = std::min(res - 1, py + 1);
    for (int px = 0; px < res; ++px) {
      const int xm = std::max(0, px - 1);
      const int xp = std::min(res - 1, px + 1);
      const float dx = (out.normalizedHeight[static_cast<size_t>(py) * res + xp] -
                        out.normalizedHeight[static_cast<size_t>(py) * res + xm]) *
                       4.5f;
      const float dy = (out.normalizedHeight[static_cast<size_t>(yp) * res + px] -
                        out.normalizedHeight[static_cast<size_t>(ym) * res + px]) *
                       4.5f;
      const float nx = -dx;
      const float ny = -dy;
      const float nz = 1.0f;
      const float len = std::max(1e-5f, std::sqrt(nx * nx + ny * ny + nz * nz));
      const size_t p4 = (static_cast<size_t>(py) * res + px) * 4;
      out.normalRgba[p4] = static_cast<uint8_t>(std::round(((nx / len) * 0.5f + 0.5f) * 255.0f));
      out.normalRgba[p4 + 1] = static_cast<uint8_t>(std::round(((ny / len) * 0.5f + 0.5f) * 255.0f));
      out.normalRgba[p4 + 2] = static_cast<uint8_t>(std::round(((nz / len) * 0.5f + 0.5f) * 255.0f));
      out.normalRgba[p4 + 3] = 255;
    }
  }

  return out;
}

CaveOpeningBlendEvalResult evaluateCaveOpeningBlendField(
    const CaveOpeningBlendSample& sample,
    const CaveOpeningBlendSettings& settings) {
  CaveOpeningBlendEvalResult res;
  if (!settings.enabled || settings.blendDistance <= 0.05f) {
    return res;
  }

  const float dx = sample.wx - sample.entranceX;
  const float dy = sample.wy - sample.entranceY;
  const float dz = sample.wz - sample.entranceZ;
  const float dist = std::sqrt(dx * dx + dy * dy + dz * dz);
  if (dist >= settings.blendDistance) {
    return res;
  }

  const bool isOverhangOrCeiling = (sample.caveNormalY < -0.1f) || (sample.sdfAbove < -0.15f);
  const float overhangGuard = isOverhangOrCeiling ? 0.12f : 1.0f;
  const float apertureFactor =
      (sample.sdfValue > 0.2f) ? 0.0f : smoothstepUnit(0.2f, -0.5f, sample.sdfValue);

  const float rawT = std::clamp(1.0f - dist / settings.blendDistance, 0.0f, 1.0f);
  const float curveExp = 2.2f - std::clamp(settings.smoothness, 0.0f, 1.0f) * 1.55f;
  const float curved = std::pow(rawT, curveExp);

  const float normalMatch =
      std::clamp(0.5f + sample.landscapeNormalY * sample.caveNormalY * 0.5f, 0.0f, 1.0f);
  res.blendWeight = std::clamp(curved * overhangGuard * normalMatch, 0.0f, 1.0f);
  const float deltaRaw = sample.entranceY - sample.landscapeHeight;
  res.targetElevationDelta = deltaRaw * res.blendWeight * apertureFactor * 0.45f;
  res.materialContinuityWeight =
      std::clamp(curved * std::clamp(settings.materialContinuity, 0.0f, 1.0f), 0.0f, 1.0f);
  return res;
}

}  // namespace landscaper::materials

