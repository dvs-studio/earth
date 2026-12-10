#include "core/VegetationSystem.hpp"

#include <algorithm>
#include <cmath>
#include <map>

namespace landscaper::core {

namespace {

constexpr float kPi = 3.14159265358979323846f;

class Mulberry32 {
 public:
  explicit Mulberry32(uint32_t seed) : state_(seed ? seed : 1u) {}
  float nextFloat() {
    state_ += 0x6D2B79F5u;
    uint32_t t = state_;
    t = (t ^ (t >> 15)) * (t | 1u);
    t ^= t + (t ^ (t >> 7)) * (t | 61u);
    return static_cast<float>((t ^ (t >> 14)) >> 0) / 4294967296.0f;
  }

 private:
  uint32_t state_;
};

float clampf(float v, float lo, float hi) {
  return std::max(lo, std::min(hi, v));
}

struct HeightSlope {
  float y = 0.0f;
  float slopeDeg = 0.0f;
};

HeightSlope sampleGrid(const std::vector<float>& heights, int gridSize, float worldSize,
                       float wx, float wz) {
  const float half = worldSize * 0.5f;
  const float cell = worldSize / std::max(1, gridSize - 1);
  const float fx = clampf((wx + half) / cell, 0.0f, static_cast<float>(gridSize) - 1.001f);
  const float fz = clampf((wz + half) / cell, 0.0f, static_cast<float>(gridSize) - 1.001f);
  const int x0 = static_cast<int>(fx);
  const int z0 = static_cast<int>(fz);
  const int x1 = std::min(gridSize - 1, x0 + 1);
  const int z1 = std::min(gridSize - 1, z0 + 1);
  const float tx = fx - static_cast<float>(x0);
  const float tz = fz - static_cast<float>(z0);

  const float h00 = heights[static_cast<size_t>(z0) * gridSize + x0];
  const float h10 = heights[static_cast<size_t>(z0) * gridSize + x1];
  const float h01 = heights[static_cast<size_t>(z1) * gridSize + x0];
  const float h11 = heights[static_cast<size_t>(z1) * gridSize + x1];
  const float y = (h00 * (1.0f - tx) + h10 * tx) * (1.0f - tz) +
                  (h01 * (1.0f - tx) + h11 * tx) * tz;

  const int xL = std::max(0, x0 - 1);
  const int xR = std::min(gridSize - 1, x0 + 1);
  const int zD = std::max(0, z0 - 1);
  const int zU = std::min(gridSize - 1, z0 + 1);
  const float dhdx = (heights[static_cast<size_t>(z0) * gridSize + xR] -
                      heights[static_cast<size_t>(z0) * gridSize + xL]) /
                     std::max(cell, static_cast<float>(xR - xL) * cell);
  const float dhdz = (heights[static_cast<size_t>(zU) * gridSize + x0] -
                      heights[static_cast<size_t>(zD) * gridSize + x0]) /
                     std::max(cell, static_cast<float>(zU - zD) * cell);
  const float slopeDeg = std::atan(std::hypot(dhdx, dhdz)) * 180.0f / kPi;
  return {y, slopeDeg};
}

bool isExcluded(float wx, float wz, float worldSize, const std::vector<uint8_t>* mask,
                int maskSize) {
  if (!mask || mask->empty() || maskSize <= 0) return false;
  const float half = worldSize * 0.5f;
  const int gx = std::max(0, std::min(maskSize - 1, static_cast<int>(((wx + half) / worldSize) * maskSize)));
  const int gz = std::max(0, std::min(maskSize - 1, static_cast<int>(((wz + half) / worldSize) * maskSize)));
  const size_t idx = static_cast<size_t>(gz) * maskSize + gx;
  return idx < mask->size() && (*mask)[idx] >= 128;
}

}  // namespace

VegetationPngValidation validatePngCardBuffer(
    int width, int height, const std::vector<uint8_t>& rgba) {
  VegetationPngValidation rep;
  rep.width = width;
  rep.height = height;
  if (width < 16 || height < 16 || width > 2048 || height > 2048) return rep;
  const size_t pixels = static_cast<size_t>(width) * height;
  if (rgba.size() < pixels * 4) return rep;

  size_t nonZero = 0;
  size_t translucent = 0;
  for (size_t i = 0; i < pixels; ++i) {
    const uint8_t a = rgba[i * 4 + 3];
    if (a > 12) ++nonZero;
    if (a > 8 && a < 250) ++translucent;
  }
  const float ratio = static_cast<float>(nonZero) / static_cast<float>(std::max<size_t>(1, pixels));
  rep.alphaCoverageRatio = ratio;
  rep.opaqueBackgroundWarning = ratio >= 0.992f;
  rep.blankAlphaWarning = ratio <= 0.004f;
  rep.hasAlphaChannel = ratio < 0.999f || translucent > 0;
  rep.valid = !rep.blankAlphaWarning;
  return rep;
}

CompiledVegetationCardItem compileProceduralCardCluster(
    const ProceduralVegetationTemplateSpec& tpl) {
  CompiledVegetationCardItem item;
  item.templateId = tpl.id;
  item.seed = tpl.seed;
  item.boundingRadius = clampf(tpl.clumpRadius + tpl.widthMax * 0.5f, 0.45f, 2.0f);

  Mulberry32 rng(tpl.seed ? tpl.seed : 3104u);
  const int totalCards = std::max(
      2, std::min(16, static_cast<int>(std::round(1.5f + tpl.bladeTuftCount * tpl.weightDensity))));
  const float flowerProb = clampf(tpl.flowerProportion, 0.0f, 1.0f);

  for (int i = 0; i < totalCards; ++i) {
    const float baseAngle = (static_cast<float>(i) / totalCards) * 180.0f;
    const float rotJitter = (rng.nextFloat() - 0.5f) * 140.0f * tpl.rotationVariation;
    const float dirBias = (rng.nextFloat() - 0.5f) * 55.0f * tpl.directionalVariation;
    const float ringDist = rng.nextFloat() * tpl.clumpRadius;
    const float posAng = (static_cast<float>(i) / totalCards) * 2.0f * kPi + rng.nextFloat() * 0.9f;
    const bool isFlower = flowerProb > 0.01f && rng.nextFloat() < flowerProb;

    CompiledVegetationCardQuad q;
    q.offsetX = std::cos(posAng) * ringDist;
    q.offsetZ = std::sin(posAng) * ringDist;
    q.yawDeg = baseAngle + rotJitter + dirBias;
    q.tiltDeg = (rng.nextFloat() - 0.5f) * 32.0f * tpl.leanAmount;
    q.height = tpl.heightMin + rng.nextFloat() * (tpl.heightMax - tpl.heightMin);
    q.width = tpl.widthMin + rng.nextFloat() * (tpl.widthMax - tpl.widthMin);
    q.isFlower = isFlower;
    item.cardQuads.push_back(q);
  }
  return item;
}

std::vector<VegetationInstanceCpu> distributeWholeFieldInstances(
    const std::string& sourceId,
    const VegetationWholeFieldSpec& cfg,
    uint32_t seed,
    const std::vector<float>& heights,
    int gridSize,
    float worldSize,
    const std::vector<uint8_t>* exclusionMask,
    int exclusionMaskSize) {
  std::vector<VegetationInstanceCpu> out;
  if (heights.size() < static_cast<size_t>(gridSize) * gridSize) return out;

  Mulberry32 rng(seed ? seed : 2201u);
  const float half = worldSize * 0.5f - 1.0f;
  const int goalCount = std::max(1, std::min(4000, cfg.targetCount));
  const float clump = clampf(cfg.clumpingFactor, -1.0f, 1.0f);

  if (clump < -0.05f) {
    const int candidates = 12;
    for (int slot = 0; slot < goalCount; ++slot) {
      float bestX = 0.0f;
      float bestY = 0.0f;
      float bestZ = 0.0f;
      float bestDist2 = -1.0f;
      for (int c = 0; c < candidates; ++c) {
        const float wx = (rng.nextFloat() * 2.0f - 1.0f) * half;
        const float wz = (rng.nextFloat() * 2.0f - 1.0f) * half;
        if (isExcluded(wx, wz, worldSize, exclusionMask, exclusionMaskSize)) continue;
        const auto hs = sampleGrid(heights, gridSize, worldSize, wx, wz);
        if (hs.y < cfg.minHeight || hs.y > cfg.maxHeight ||
            hs.slopeDeg < cfg.minSlopeDeg || hs.slopeDeg > cfg.maxSlopeDeg) {
          continue;
        }
        float minD2 = 1e9f;
        for (const auto& existing : out) {
          const float d2 = (existing.x - wx) * (existing.x - wx) + (existing.z - wz) * (existing.z - wz);
          if (d2 < minD2) minD2 = d2;
        }
        if (minD2 > bestDist2) {
          bestDist2 = minD2;
          bestX = wx;
          bestY = hs.y;
          bestZ = wz;
        }
      }
      if (bestDist2 >= 0.0f) {
        out.push_back({bestX, bestY, bestZ,
                       ((rng.nextFloat() * 2.0f - 1.0f) * cfg.yawJitterDeg * kPi) / 180.0f,
                       cfg.minScale + rng.nextFloat() * (cfg.maxScale - cfg.minScale),
                       sourceId});
      }
    }
    return out;
  }

  struct Nucleus {
    float x;
    float z;
    float spread;
  };
  std::vector<Nucleus> nuclei;
  if (clump > 0.05f) {
    const int nNuclei = std::max(3, static_cast<int>(std::round(16.0f - clump * 11.0f)));
    for (int n = 0; n < nNuclei * 4 && static_cast<int>(nuclei.size()) < nNuclei; ++n) {
      const float nx = (rng.nextFloat() * 2.0f - 1.0f) * half;
      const float nz = (rng.nextFloat() * 2.0f - 1.0f) * half;
      if (!isExcluded(nx, nz, worldSize, exclusionMask, exclusionMaskSize)) {
        nuclei.push_back({nx, nz, clampf(22.0f - clump * 16.5f, 3.5f, 22.0f)});
      }
    }
  }

  const int maxAttempts = std::max(goalCount * 12, 600);
  for (int a = 0; a < maxAttempts && static_cast<int>(out.size()) < goalCount; ++a) {
    float wx = 0.0f;
    float wz = 0.0f;
    if (!nuclei.empty() && rng.nextFloat() < 0.2f + clump * 0.78f) {
      const auto& nuc = nuclei[static_cast<size_t>(rng.nextFloat() * nuclei.size()) % nuclei.size()];
      const float ang = rng.nextFloat() * 2.0f * kPi;
      const float r = std::pow(rng.nextFloat(), 1.35f) * nuc.spread;
      wx = clampf(nuc.x + std::cos(ang) * r, -half, half);
      wz = clampf(nuc.z + std::sin(ang) * r, -half, half);
    } else {
      wx = (rng.nextFloat() * 2.0f - 1.0f) * half;
      wz = (rng.nextFloat() * 2.0f - 1.0f) * half;
    }
    if (isExcluded(wx, wz, worldSize, exclusionMask, exclusionMaskSize)) continue;
    const auto hs = sampleGrid(heights, gridSize, worldSize, wx, wz);
    if (hs.y < cfg.minHeight || hs.y > cfg.maxHeight ||
        hs.slopeDeg < cfg.minSlopeDeg || hs.slopeDeg > cfg.maxSlopeDeg) {
      continue;
    }
    out.push_back({wx, hs.y, wz,
                   ((rng.nextFloat() * 2.0f - 1.0f) * cfg.yawJitterDeg * kPi) / 180.0f,
                   cfg.minScale + rng.nextFloat() * (cfg.maxScale - cfg.minScale),
                   sourceId});
  }
  return out;
}

float computeNearestNeighborMean(const std::vector<VegetationInstanceCpu>& instances) {
  if (instances.size() < 2) return 0.0f;
  double sum = 0.0;
  for (size_t i = 0; i < instances.size(); ++i) {
    float minD2 = 1e9f;
    for (size_t j = 0; j < instances.size(); ++j) {
      if (i == j) continue;
      const float dx = instances[i].x - instances[j].x;
      const float dz = instances[i].z - instances[j].z;
      const float d2 = dx * dx + dz * dz;
      if (d2 < minD2) minD2 = d2;
    }
    sum += std::sqrt(minD2);
  }
  return static_cast<float>(sum / static_cast<double>(instances.size()));
}

std::vector<VegetationExportGroupCpu> groupVegetationForExport(
    const std::vector<VegetationLayerCpu>& layers) {
  std::map<std::string, VegetationExportGroupCpu> grouped;
  for (const auto& layer : layers) {
    if (!layer.visible || layer.previewOnly || layer.instances.empty()) continue;
    const std::string key = layer.sourceKind == VegetationSourceKind::ProceduralCards
                                ? ("cards:" + layer.templateId)
                                : ("glb:" + layer.glbKind);
    auto it = grouped.find(key);
    if (it == grouped.end()) {
      VegetationExportGroupCpu g;
      g.sourceKind = layer.sourceKind;
      g.sourceKey = key;
      g.groupName = layer.sourceKind == VegetationSourceKind::ProceduralCards
                        ? ("VegGroup_Cards_" + layer.templateId)
                        : ("VegGroup_GLB_" + layer.glbKind);
      it = grouped.emplace(key, std::move(g)).first;
    }
    it->second.instances.insert(it->second.instances.end(),
                                layer.instances.begin(), layer.instances.end());
  }
  std::vector<VegetationExportGroupCpu> out;
  out.reserve(grouped.size());
  for (auto& kv : grouped) out.push_back(std::move(kv.second));
  return out;
}

}  // namespace landscaper::core
