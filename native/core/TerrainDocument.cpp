#include "TerrainDocument.hpp"

#include <algorithm>
#include <cmath>
#include <limits>
#include <set>

#include "Noise.hpp"
#include "volume/CaveAndTunnel.hpp"

namespace landscaper::core {
namespace {

constexpr float kPi = 3.14159265358979323846f;

float evaluateFalloff(float u, FalloffCurve curve) {
  const float t = std::clamp(u, 0.0f, 1.0f);
  switch (curve) {
    case FalloffCurve::Linear:
      return 1.0f - t;
    case FalloffCurve::Sharp:
      return std::pow(1.0f - t, 2.2f);
    case FalloffCurve::Plateau:
      return t < 0.45f ? 1.0f : 1.0f - (t - 0.45f) / 0.55f;
    case FalloffCurve::Smoothstep:
    default:
      return 1.0f - t * t * (3.0f - 2.0f * t);
  }
}

struct ClosestSeg {
  float dist = 0.0f;
  float cx = 0.0f;
  float cz = 0.0f;
};

ClosestSeg closestPointOnSegment2D(float px, float pz, float ax, float az, float bx, float bz) {
  const float dx = bx - ax;
  const float dz = bz - az;
  const float lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8f) {
    return {std::hypot(px - ax, pz - az), ax, az};
  }
  const float t = std::clamp(((px - ax) * dx + (pz - az) * dz) / lenSq, 0.0f, 1.0f);
  const float cx = ax + t * dx;
  const float cz = az + t * dz;
  return {std::hypot(px - cx, pz - cz), cx, cz};
}

bool passesTerrainConstraints(float height, float slopeDeg, const TerrainConstraints& c) {
  if (!c.enabled) return true;
  if (height < c.minHeight || height > c.maxHeight) return false;
  if (slopeDeg < c.minSlopeDeg || slopeDeg > c.maxSlopeDeg) return false;
  return true;
}

}  // namespace

TerrainDocument::TerrainDocument(TerrainPreset initialPreset)
    : heights_(static_cast<size_t>(kGridSize) * kGridSize, 0.0f),
      weights_(static_cast<size_t>(kGridSize) * kGridSize * 4, 0.0f),
      sdf_(static_cast<size_t>(kSdfDims[0]) * kSdfDims[1] * kSdfDims[2], 10.0f),
      mixerLayers_(materials::createDefaultMixerLayers()) {
  // Keep the legacy four-channel biome records while exposing them through
  // the unified stack. New layers own independent coverage maps.
  for (const auto& mixer : mixerLayers_) {
    materials::UnifiedMaterialLayer layer;
    layer.id = mixer.id;
    layer.name = mixer.name;
    layer.domain = materials::LayerDomain::Surface;
    layer.ownerId = "surface-terrain";
    layer.payloadKind = materials::LayerPayloadKind::SurfacePbr;
    layer.materialId = mixer.materialId;
    layer.weightChannel = mixer.weightChannel;
    layer.opacity = mixer.opacity;
    unifiedLayers_.push_back(std::move(layer));
  }
  if (!unifiedLayers_.empty()) {
    activeLayerId_ = unifiedLayers_.front().id;
    activeMaterialChannel_ = unifiedLayers_.front().weightChannel;
  }
  chunks_.reserve(static_cast<size_t>(kTilesPerSide) * kTilesPerSide);
  for (int tz = 0; tz < kTilesPerSide; ++tz) {
    for (int tx = 0; tx < kTilesPerSide; ++tx) {
      ChunkMetadata c;
      c.id = tz * kTilesPerSide + tx;
      c.tileX = tx;
      c.tileZ = tz;
      c.revision = 1;
      c.dirty = true;
      chunks_.push_back(c);
    }
  }
  generatePresetInternal(initialPreset);
  recomputeAllChunkBounds();
}

float TerrainDocument::getHeight(int gx, int gz) const {
  const int cx = std::clamp(gx, 0, kGridSize - 1);
  const int cz = std::clamp(gz, 0, kGridSize - 1);
  return heights_[static_cast<size_t>(cz) * kGridSize + cx];
}

float TerrainDocument::sampleHeightBilinear(float wx, float wz) const {
  const float fx = std::clamp(worldToGridX(wx), 0.0f, static_cast<float>(kGridSize) - 1.0001f);
  const float fz = std::clamp(worldToGridZ(wz), 0.0f, static_cast<float>(kGridSize) - 1.0001f);
  const int ix = static_cast<int>(std::floor(fx));
  const int iz = static_cast<int>(std::floor(fz));
  const float tx = fx - static_cast<float>(ix);
  const float tz = fz - static_cast<float>(iz);
  const float h00 = heights_[static_cast<size_t>(iz) * kGridSize + ix];
  const float h10 = heights_[static_cast<size_t>(iz) * kGridSize + ix + 1];
  const float h01 = heights_[static_cast<size_t>(iz + 1) * kGridSize + ix];
  const float h11 = heights_[static_cast<size_t>(iz + 1) * kGridSize + ix + 1];
  const float hx0 = h00 + (h10 - h00) * tx;
  const float hx1 = h01 + (h11 - h01) * tx;
  return hx0 + (hx1 - hx0) * tz;
}

float TerrainDocument::sampleSlope(int gx, int gz) const {
  const int xm = std::max(0, gx - 1);
  const int xp = std::min(kGridSize - 1, gx + 1);
  const int zm = std::max(0, gz - 1);
  const int zp = std::min(kGridSize - 1, gz + 1);
  const float dx =
      (heights_[static_cast<size_t>(gz) * kGridSize + xp] - heights_[static_cast<size_t>(gz) * kGridSize + xm]) /
      (static_cast<float>(xp - xm) * kCellSize);
  const float dz =
      (heights_[static_cast<size_t>(zp) * kGridSize + gx] - heights_[static_cast<size_t>(zm) * kGridSize + gx]) /
      (static_cast<float>(zp - zm) * kCellSize);
  return std::hypot(dx, dz);
}

std::array<float, 3> TerrainDocument::sampleNormal(int gx, int gz) const {
  const int xm = std::max(0, gx - 1);
  const int xp = std::min(kGridSize - 1, gx + 1);
  const int zm = std::max(0, gz - 1);
  const int zp = std::min(kGridSize - 1, gz + 1);
  const float dx =
      (heights_[static_cast<size_t>(gz) * kGridSize + xp] - heights_[static_cast<size_t>(gz) * kGridSize + xm]) /
      (static_cast<float>(xp - xm) * kCellSize);
  const float dz =
      (heights_[static_cast<size_t>(zp) * kGridSize + gx] - heights_[static_cast<size_t>(zm) * kGridSize + gx]) /
      (static_cast<float>(zp - zm) * kCellSize);
  const float len = std::max(1e-6f, std::sqrt(dx * dx + 1.0f + dz * dz));
  return {-dx / len, 1.0f / len, -dz / len};
}

void TerrainDocument::computeAutoBiomeWeightsForRegion(int minGx, int maxGx, int minGz, int maxGz) {
  const float water = environment_.waterLevel;
  for (int gz = minGz; gz <= maxGz; ++gz) {
    for (int gx = minGx; gx <= maxGx; ++gx) {
      const size_t i = static_cast<size_t>(gz) * kGridSize + gx;
      const float h = heights_[i];
      const float slope = sampleSlope(gx, gz);
      const size_t wIdx = i * 4;

      const float beachFactor = std::max(0.0f, 1.0f - std::abs(h - water) / 2.2f) * (slope < 0.5f ? 1.0f : 0.25f);
      const float submerged = h < water + 0.35f ? 0.85f : 0.0f;
      float sand = std::max(beachFactor, submerged);
      float rock = std::clamp((slope - 0.34f) * 2.1f, 0.0f, 1.0f);
      const float snowElev = std::clamp((h - 14.5f) / 5.5f, 0.0f, 1.0f);
      float snow = snowElev * std::max(0.15f, 1.0f - slope * 0.85f);
      float grass = std::max(0.0f, 1.0f - std::max({rock, sand * 0.9f, snow * 0.95f}));

      const float sum = grass + rock + sand + snow;
      if (sum < 1e-6f) {
        grass = 1.0f;
        rock = sand = snow = 0.0f;
      } else {
        grass /= sum;
        rock /= sum;
        sand /= sum;
        snow /= sum;
      }
      weights_[wIdx] = grass;
      weights_[wIdx + 1] = rock;
      weights_[wIdx + 2] = sand;
      weights_[wIdx + 3] = snow;
    }
  }
}

void TerrainDocument::generatePresetInternal(TerrainPreset preset) {
  std::fill(sdf_.begin(), sdf_.end(), 10.0f);
  paths_.clear();

  for (int gz = 0; gz < kGridSize; ++gz) {
    for (int gx = 0; gx < kGridSize; ++gx) {
      const float wx = gridToWorldX(gx);
      const float wz = gridToWorldZ(gz);
      const float nx = wx / kWorldSize;
      const float nz = wz / kWorldSize;
      float h = 0.0f;

      if (preset == TerrainPreset::Alpine) {
        const float ridge = noise::ridgedFbm2D(nx * 2.6f + 1.3f, nz * 2.6f - 0.7f, 42u, 5);
        const float base = noise::fbm2D(nx * 1.8f - 2.1f, nz * 1.8f + 1.4f, 99u, 4);
        const float distFromCenter = std::hypot(nx * 1.9f, nz * 1.9f);
        const float ring = std::clamp((distFromCenter - 0.15f) * 1.15f, 0.0f, 1.0f);
        const float valleyCarve = std::exp(-std::pow((wx + wz * 0.45f) / 18.0f, 2.0f)) * 4.2f;
        h = ridge * 17.5f * (0.45f + 0.55f * ring) + base * 5.0f - valleyCarve + 2.2f;
      } else if (preset == TerrainPreset::Canyon) {
        const float raw = noise::fbm2D(nx * 2.4f + 0.5f, nz * 2.4f - 0.8f, 128u, 5) * 0.5f + 0.5f;
        const float scaled = raw * 6.0f;
        const float fl = std::floor(scaled);
        const float terraced = fl / 6.0f + (scaled - fl) * 0.25f;
        const float riverChannel = std::exp(-std::pow((wx - std::sin(wz * 0.06f) * 16.0f) / 10.0f, 2.0f));
        h = terraced * 20.0f - riverChannel * 11.5f + 1.5f;
      } else if (preset == TerrainPreset::Archipelago) {
        const float r = std::hypot(nx * 2.1f, nz * 2.1f);
        const float islandMask = std::max(0.0f, 1.0f - r * r * 1.05f);
        const float n = noise::fbm2D(nx * 3.1f + 3.2f, nz * 3.1f - 1.9f, 777u, 5) * 0.5f + 0.5f;
        h = islandMask * (n * 16.5f + 1.5f) - (1.0f - islandMask) * 3.2f;
      } else if (preset == TerrainPreset::Rolling) {
        const float hills = noise::fbm2D(nx * 2.0f + 0.4f, nz * 2.0f + 0.9f, 314u, 4);
        const float detail = noise::fbm2D(nx * 5.2f, nz * 5.2f, 512u, 3);
        h = hills * 8.5f + detail * 1.4f + 4.0f;
      } else {
        h = 2.0f;
      }

      heights_[static_cast<size_t>(gz) * kGridSize + gx] = std::isfinite(h) ? h : 0.0f;
    }
  }

  if (preset == TerrainPreset::Alpine) {
    environment_.waterLevel = 1.4f;
    environment_.waterEnabled = true;
  } else if (preset == TerrainPreset::Canyon) {
    environment_.waterLevel = 0.2f;
    environment_.waterEnabled = true;
  } else if (preset == TerrainPreset::Archipelago) {
    environment_.waterLevel = 1.6f;
    environment_.waterEnabled = true;
  } else {
    environment_.waterLevel = -2.0f;
    environment_.waterEnabled = false;
  }

  computeAutoBiomeWeightsForRegion();
}

std::vector<int> TerrainDocument::applyPreset(TerrainPreset preset) {
  HistoryDelta cmd;
  cmd.label = "Apply Preset";
  cmd.beforeHeights = heights_;
  cmd.beforeWeights = weights_;
  cmd.beforeSdf = sdf_;

  generatePresetInternal(preset);

  cmd.heightIndices.resize(heights_.size());
  for (uint32_t i = 0; i < cmd.heightIndices.size(); ++i) cmd.heightIndices[i] = i;
  cmd.afterHeights = heights_;

  cmd.weightIndices.resize(weights_.size());
  for (uint32_t i = 0; i < cmd.weightIndices.size(); ++i) cmd.weightIndices[i] = i;
  cmd.afterWeights = weights_;

  cmd.sdfIndices.resize(sdf_.size());
  for (uint32_t i = 0; i < cmd.sdfIndices.size(); ++i) cmd.sdfIndices[i] = i;
  cmd.afterSdf = sdf_;

  pushCommand(std::move(cmd));
  std::vector<int> allTiles;
  allTiles.reserve(chunks_.size());
  for (const auto& c : chunks_) allTiles.push_back(c.id);
  markTilesDirty(allTiles);
  return allTiles;
}

void TerrainDocument::markTilesDirty(const std::vector<int>& tileIds) {
  for (int id : tileIds) {
    if (id >= 0 && static_cast<size_t>(id) < chunks_.size()) {
      chunks_[static_cast<size_t>(id)].dirty = true;
      chunks_[static_cast<size_t>(id)].revision++;
    }
  }
  recomputeChunkBounds(tileIds);
}

std::vector<int> TerrainDocument::getTilesInGridBounds(int minGx, int maxGx, int minGz, int maxGz) const {
  const int minTx = std::max(0, minGx / kTileCells);
  const int maxTx = std::min(kTilesPerSide - 1, maxGx / kTileCells);
  const int minTz = std::max(0, minGz / kTileCells);
  const int maxTz = std::min(kTilesPerSide - 1, maxGz / kTileCells);
  std::set<int> ids;
  for (int tz = minTz; tz <= maxTz; ++tz) {
    for (int tx = minTx; tx <= maxTx; ++tx) {
      ids.insert(tz * kTilesPerSide + tx);
    }
  }
  if (minGx > 0 && minGx % kTileCells == 0) {
    const int prevTx = minGx / kTileCells - 1;
    for (int tz = minTz; tz <= maxTz; ++tz) ids.insert(tz * kTilesPerSide + prevTx);
  }
  if (minGz > 0 && minGz % kTileCells == 0) {
    const int prevTz = minGz / kTileCells - 1;
    for (int tx = minTx; tx <= maxTx; ++tx) ids.insert(prevTz * kTilesPerSide + tx);
  }
  return std::vector<int>(ids.begin(), ids.end());
}

void TerrainDocument::recomputeAllChunkBounds() {
  std::vector<int> ids;
  ids.reserve(chunks_.size());
  for (const auto& c : chunks_) ids.push_back(c.id);
  recomputeChunkBounds(ids);
}

void TerrainDocument::recomputeChunkBounds(const std::vector<int>& tileIds) {
  for (int id : tileIds) {
    if (id < 0 || static_cast<size_t>(id) >= chunks_.size()) continue;
    ChunkMetadata& chunk = chunks_[static_cast<size_t>(id)];
    const int startX = chunk.tileX * kTileCells;
    const int endX = startX + kTileCells;
    const int startZ = chunk.tileZ * kTileCells;
    const int endZ = startZ + kTileCells;
    float minY = std::numeric_limits<float>::infinity();
    float maxY = -std::numeric_limits<float>::infinity();
    for (int gz = startZ; gz <= endZ; ++gz) {
      for (int gx = startX; gx <= endX; ++gx) {
        const float h = heights_[static_cast<size_t>(gz) * kGridSize + gx];
        minY = std::min(minY, h);
        maxY = std::max(maxY, h);
      }
    }
    chunk.minY = minY;
    chunk.maxY = maxY;
  }
}

std::vector<int> TerrainDocument::applyHeightBrushSegment(
    TerrainTool tool,
    float ax,
    float az,
    float bx,
    float bz,
    const BrushSettings& settings,
    const MaskImageBuffer* maskBuffer,
    std::unordered_map<uint32_t, float>* touchedMap,
    float strokeOriginX,
    float strokeOriginZ,
    bool useExplicitStrokeOrigin) {
  const float originX = useExplicitStrokeOrigin ? strokeOriginX : ax;
  const float originZ = useExplicitStrokeOrigin ? strokeOriginZ : az;
  const float r = std::max(0.5f, settings.radius);
  const int minGx = std::max(0, static_cast<int>(std::floor(worldToGridX(std::min(ax, bx) - r))));
  const int maxGx = std::min(kGridSize - 1, static_cast<int>(std::ceil(worldToGridX(std::max(ax, bx) + r))));
  const int minGz = std::max(0, static_cast<int>(std::floor(worldToGridZ(std::min(az, bz) - r))));
  const int maxGz = std::min(kGridSize - 1, static_cast<int>(std::ceil(worldToGridZ(std::max(az, bz) + r))));

  std::vector<float> readSnapshot;
  if (tool == TerrainTool::Smooth) {
    readSnapshot = heights_;
  }

  bool modified = false;
  for (int gz = minGz; gz <= maxGz; ++gz) {
    const float wz = gridToWorldZ(gz);
    for (int gx = minGx; gx <= maxGx; ++gx) {
      const float wx = gridToWorldX(gx);
      const auto seg = closestPointOnSegment2D(wx, wz, ax, az, bx, bz);
      if (seg.dist > r) continue;
      const float radial = evaluateFalloff(seg.dist / r, settings.falloff);
      const float maskAlpha =
          sampleBrushMask(maskBuffer, settings.mask, wx, wz, seg.cx, seg.cz, r, originX, originZ);
      const float f = radial * maskAlpha;
      if (f <= 1e-4f) continue;

      const uint32_t idx = static_cast<uint32_t>(gz) * kGridSize + static_cast<uint32_t>(gx);
      const float oldH = heights_[idx];
      if (settings.constraints.enabled) {
        const float slopeDeg = std::atan(sampleSlope(gx, gz)) * 180.0f / kPi;
        if (!passesTerrainConstraints(oldH, slopeDeg, settings.constraints)) continue;
      }
      if (touchedMap && touchedMap->find(idx) == touchedMap->end()) {
        (*touchedMap)[idx] = oldH;
      }

      float newH = oldH;
      if (tool == TerrainTool::Raise) {
        newH = oldH + settings.strength * f * 0.42f;
      } else if (tool == TerrainTool::Lower) {
        newH = oldH - settings.strength * f * 0.42f;
      } else if (tool == TerrainTool::Flatten) {
        const float alpha = std::min(1.0f, settings.strength * f * 0.45f);
        newH = oldH + (settings.targetHeight - oldH) * alpha;
      } else if (tool == TerrainTool::Smooth) {
        float sum = 0.0f;
        int count = 0;
        for (int oz = -1; oz <= 1; ++oz) {
          const int nz = gz + oz;
          if (nz < 0 || nz >= kGridSize) continue;
          for (int ox = -1; ox <= 1; ++ox) {
            const int nx = gx + ox;
            if (nx < 0 || nx >= kGridSize) continue;
            const int w = (ox == 0 && oz == 0) ? 4 : ((ox == 0 || oz == 0) ? 2 : 1);
            sum += readSnapshot[static_cast<size_t>(nz) * kGridSize + nx] * static_cast<float>(w);
            count += w;
          }
        }
        const float avg = sum / static_cast<float>(count);
        const float alpha = std::min(1.0f, settings.strength * f * 0.65f);
        newH = oldH + (avg - oldH) * alpha;
      } else if (tool == TerrainTool::Terrace) {
        const float step = std::max(0.25f, settings.terraceStep);
        const float scaled = oldH / step;
        const float floored = std::floor(scaled);
        const float frac = scaled - floored;
        const float sharp = std::clamp(settings.terraceSharpness, 0.05f, 0.95f);
        const float smoothFrac =
            frac < sharp ? (frac / sharp) * 0.15f : 0.15f + ((frac - sharp) / (1.0f - sharp)) * 0.85f;
        const float target = (floored + smoothFrac) * step;
        newH = oldH + (target - oldH) * std::min(1.0f, settings.strength * f * 0.55f);
      } else if (tool == TerrainTool::Noise) {
        const float n = noise::fbm2D(
            wx * settings.noiseScale * 0.08f, wz * settings.noiseScale * 0.08f, settings.noiseSeed, 4);
        newH = oldH + n * settings.strength * f * 0.65f;
      }

      const float clamped = std::clamp(newH, -25.0f, 60.0f);
      if (std::isfinite(clamped)) {
        heights_[idx] = clamped;
        modified = true;
      }
    }
  }

  if (!modified) return {};
  auto tiles = getTilesInGridBounds(minGx, maxGx, minGz, maxGz);
  markTilesDirty(tiles);
  return tiles;
}

void TerrainDocument::commitLayerStateChange(
    const std::string& label,
    const std::vector<materials::UnifiedMaterialLayer>& beforeLayers,
    const std::string& beforeActiveLayerId,
    const CaveSubstrateSettings& beforeCaveBase) {
  HistoryDelta cmd;
  cmd.label = label;
  cmd.hasLayerSnapshot = true;
  cmd.beforeLayers = beforeLayers;
  cmd.afterLayers = unifiedLayers_;
  cmd.beforeActiveLayerId = beforeActiveLayerId;
  cmd.afterActiveLayerId = activeLayerId_;
  cmd.hasCaveBaseSnapshot = true;
  cmd.beforeCaveBase = beforeCaveBase;
  cmd.afterCaveBase = caveSubstrate_;
  pushCommand(std::move(cmd));
  std::vector<int> allTiles;
  allTiles.reserve(chunks_.size());
  for (const auto& chunk : chunks_) allTiles.push_back(chunk.id);
  markTilesDirty(allTiles);
}

bool TerrainDocument::addUnifiedLayer(materials::LayerDomain domain) {
  const auto beforeLayers = unifiedLayers_;
  const auto beforeActive = activeLayerId_;
  const auto beforeBase = caveSubstrate_;
  const uint32_t serial = nextLayerSerial_++;

  materials::UnifiedMaterialLayer layer;
  layer.id = (domain == materials::LayerDomain::Surface ? "surface-layer-" : "cave-layer-") +
             std::to_string(serial);
  layer.name = (domain == materials::LayerDomain::Surface ? "Surface Paint " : "Cave Paint ") +
               std::to_string(serial);
  layer.domain = domain;
  layer.ownerId = domain == materials::LayerDomain::Surface ? "surface-terrain" : "cave-main";
  layer.payloadKind = domain == materials::LayerDomain::Surface
                          ? materials::LayerPayloadKind::SurfacePbr
                          : materials::LayerPayloadKind::CaveColour;
  if (domain == materials::LayerDomain::Surface) {
    layer.paintWidth = kGridSize;
    layer.paintHeight = kGridSize;
    layer.paintDepth = 1;
    layer.paintWeights.assign(static_cast<size_t>(kGridSize) * kGridSize, 0.0f);
  } else {
    layer.paintWidth = kSdfDims[0];
    layer.paintHeight = kSdfDims[1];
    layer.paintDepth = kSdfDims[2];
    layer.paintWeights.assign(static_cast<size_t>(kSdfDims[0]) * kSdfDims[1] * kSdfDims[2], 0.0f);
  }
  unifiedLayers_.push_back(std::move(layer));
  activeLayerId_ = unifiedLayers_.back().id;

  commitLayerStateChange(domain == materials::LayerDomain::Surface ? "Add Blank Surface Paint Layer"
                                                                    : "Add Blank Cave Paint Layer",
                         beforeLayers, beforeActive, beforeBase);
  return true;
}

bool TerrainDocument::removeUnifiedLayer(const std::string& layerId) {
  const auto found = std::find_if(unifiedLayers_.begin(), unifiedLayers_.end(),
                                  [&layerId](const auto& layer) { return layer.id == layerId; });
  if (found == unifiedLayers_.end() || found->locked) return false;
  const auto beforeLayers = unifiedLayers_;
  const auto beforeActive = activeLayerId_;
  const auto beforeBase = caveSubstrate_;
  unifiedLayers_.erase(std::remove_if(unifiedLayers_.begin(), unifiedLayers_.end(),
                                      [&layerId](const auto& layer) { return layer.id == layerId; }),
                       unifiedLayers_.end());
  if (activeLayerId_ == layerId)
    activeLayerId_ = unifiedLayers_.empty() ? std::string{} : unifiedLayers_.back().id;
  commitLayerStateChange("Delete Paint Layer", beforeLayers, beforeActive, beforeBase);
  return true;
}

bool TerrainDocument::activateUnifiedLayer(const std::string& layerId) {
  const auto found = std::find_if(unifiedLayers_.begin(), unifiedLayers_.end(),
                                  [&layerId](const auto& layer) { return layer.id == layerId; });
  if (found == unifiedLayers_.end()) return false;
  activeLayerId_ = layerId;
  activeMaterialChannel_ = found->weightChannel;
  return true;
}

bool TerrainDocument::setUnifiedLayerColor(
    const std::string& layerId, const std::array<float, 4>& color) {
  auto found = std::find_if(unifiedLayers_.begin(), unifiedLayers_.end(),
                            [&layerId](const auto& layer) { return layer.id == layerId; });
  if (found == unifiedLayers_.end() || found->locked) return false;
  const auto beforeLayers = unifiedLayers_;
  const auto beforeActive = activeLayerId_;
  const auto beforeBase = caveSubstrate_;
  for (size_t i = 0; i < color.size(); ++i)
    found->solidColor[i] = std::clamp(color[i], 0.0f, 1.0f);
  found->hasSolidColor = true;
  found->materialId.clear();
  commitLayerStateChange("Set Layer Paint Colour", beforeLayers, beforeActive, beforeBase);
  return true;
}

bool TerrainDocument::setUnifiedLayerMaterial(const std::string& layerId, const std::string& materialId) {
  auto found = std::find_if(unifiedLayers_.begin(), unifiedLayers_.end(),
                            [&layerId](const auto& layer) { return layer.id == layerId; });
  if (found == unifiedLayers_.end() || found->locked) return false;
  const auto beforeLayers = unifiedLayers_;
  const auto beforeActive = activeLayerId_;
  const auto beforeBase = caveSubstrate_;
  found->materialId = materialId;
  found->hasSolidColor = false;
  commitLayerStateChange("Assign Layer Texture", beforeLayers, beforeActive, beforeBase);
  return true;
}

bool TerrainDocument::setUnifiedLayerVisible(const std::string& layerId, bool visible) {
  auto found = std::find_if(unifiedLayers_.begin(), unifiedLayers_.end(),
                            [&layerId](const auto& layer) { return layer.id == layerId; });
  if (found == unifiedLayers_.end() || found->visible == visible) return false;
  const auto beforeLayers = unifiedLayers_;
  const auto beforeActive = activeLayerId_;
  const auto beforeBase = caveSubstrate_;
  found->visible = visible;
  commitLayerStateChange("Toggle Layer Visibility", beforeLayers, beforeActive, beforeBase);
  return true;
}

bool TerrainDocument::setUnifiedLayerOpacity(const std::string& layerId, float opacity) {
  auto found = std::find_if(unifiedLayers_.begin(), unifiedLayers_.end(),
                            [&layerId](const auto& layer) { return layer.id == layerId; });
  if (found == unifiedLayers_.end() || found->locked) return false;
  const float value = std::clamp(opacity, 0.0f, 1.0f);
  if (std::abs(found->opacity - value) < 1e-5f) return false;
  const auto beforeLayers = unifiedLayers_;
  const auto beforeActive = activeLayerId_;
  const auto beforeBase = caveSubstrate_;
  found->opacity = value;
  commitLayerStateChange("Adjust Layer Opacity", beforeLayers, beforeActive, beforeBase);
  return true;
}

landscaper::volume::TunnelGenerationReport TerrainDocument::generateCaveTunnel(
    const landscaper::volume::TunnelPathSpec& path) {
  const auto beforeBase = caveSubstrate_;
  const auto beforeSdf = sdf_;
  auto report = landscaper::volume::applyCaveTunnelToDenseSdf(
      sdf_, kSdfDims, kSdfOrigin, kSdfVoxelSize, path);
  if (report.modifiedVoxels <= 0) return report;

  HistoryDelta cmd;
  cmd.label = "Generate Cave Tunnel";
  cmd.sdfIndices.resize(sdf_.size());
  cmd.beforeSdf = beforeSdf;
  cmd.afterSdf = sdf_;
  for (uint32_t i = 0; i < cmd.sdfIndices.size(); ++i) cmd.sdfIndices[i] = i;
  cmd.hasCaveBaseSnapshot = true;
  cmd.beforeCaveBase = beforeBase;
  caveSubstrate_.mode = CaveSubstrateMode::ClayOnly;
  cmd.afterCaveBase = caveSubstrate_;
  pushCommand(std::move(cmd));

  std::vector<int> allTiles;
  allTiles.reserve(chunks_.size());
  for (const auto& chunk : chunks_) allTiles.push_back(chunk.id);
  markTilesDirty(allTiles);
  return report;
}

bool TerrainDocument::setCaveSubstrateMode(CaveSubstrateMode mode) {
  if (caveSubstrate_.mode == mode) return false;
  const auto beforeLayers = unifiedLayers_;
  const auto beforeActive = activeLayerId_;
  const auto beforeBase = caveSubstrate_;
  caveSubstrate_.mode = mode;
  commitLayerStateChange(mode == CaveSubstrateMode::ClayOnly ? "Use Clay-Only Cave Base"
                                                              : "Use Sand-to-Clay Cave Base",
                         beforeLayers, beforeActive, beforeBase);
  return true;
}

bool TerrainDocument::setCaveSandToClay(float mixAmount, float randomAmount, uint32_t seed, float scale) {
  const auto beforeLayers = unifiedLayers_;
  const auto beforeActive = activeLayerId_;
  const auto beforeBase = caveSubstrate_;
  caveSubstrate_.mixAmount = std::clamp(mixAmount, 0.0f, 1.0f);
  caveSubstrate_.randomAmount = std::clamp(randomAmount, 0.0f, 1.0f);
  caveSubstrate_.seed = seed;
  caveSubstrate_.scale = std::clamp(scale, 0.05f, 64.0f);
  if (beforeBase.mixAmount == caveSubstrate_.mixAmount &&
      beforeBase.randomAmount == caveSubstrate_.randomAmount &&
      beforeBase.seed == caveSubstrate_.seed &&
      beforeBase.scale == caveSubstrate_.scale) return false;
  commitLayerStateChange("Adjust Sand-to-Clay Cave Base", beforeLayers, beforeActive, beforeBase);
  return true;
}

bool TerrainDocument::upsertPath(SplinePath path) {
  if (path.id.empty() || !std::isfinite(path.depthOffset) ||
      !std::isfinite(path.width) || !std::isfinite(path.shoulderWidth) ||
      !std::isfinite(path.tension)) return false;
  if (path.bezierPoints.empty()) {
    if (path.points.size() < 2 || path.points.size() > 256) return false;
    path.bezierPoints.resize(path.points.size());
    for (size_t i = 0; i < path.points.size(); ++i) {
      const Point3& p = path.points[i];
      if (!std::isfinite(p.x) || !std::isfinite(p.y) || !std::isfinite(p.z)) return false;
      const Point3& prev = path.points[i == 0 ? 0 : i - 1];
      const Point3& next = path.points[i + 1 < path.points.size() ? i + 1 : i];
      const float divisor = (i == 0 || i + 1 == path.points.size()) ? 3.0f : 6.0f;
      const Point3 tangent{
          (next.x - prev.x) / divisor,
          (next.y - prev.y) / divisor,
          (next.z - prev.z) / divisor};
      path.bezierPoints[i].position = p;
      path.bezierPoints[i].inTangentOffset = {-tangent.x, -tangent.y, -tangent.z};
      path.bezierPoints[i].outTangentOffset = tangent;
    }
  } else {
    if (path.bezierPoints.size() < 2 || path.bezierPoints.size() > 256) return false;
    path.points.clear();
    path.points.reserve(path.bezierPoints.size());
    for (const auto& point : path.bezierPoints) {
      const auto finite3 = [](const Point3& p) {
        return std::isfinite(p.x) && std::isfinite(p.y) && std::isfinite(p.z);
      };
      if (!finite3(point.position) || !finite3(point.inTangentOffset) ||
          !finite3(point.outTangentOffset) ||
          !std::isfinite(point.width) || !std::isfinite(point.height)) return false;
      path.points.push_back(point.position);
    }
  }

  const auto before = paths_;
  const auto found = std::find_if(paths_.begin(), paths_.end(),
      [&path](const SplinePath& current) { return current.id == path.id; });
  if (found != paths_.end() && found->name == path.name && found->isRiver == path.isRiver &&
      found->bezierPoints.size() == path.bezierPoints.size() &&
      found->depthOffset == path.depthOffset && found->kind == path.kind &&
      found->width == path.width && found->shoulderWidth == path.shoulderWidth &&
      found->tension == path.tension && found->points.size() == path.points.size()) {
    bool same = true;
    for (size_t i = 0; i < path.bezierPoints.size() && same; ++i) {
      const auto& a = found->bezierPoints[i];
      const auto& b = path.bezierPoints[i];
      same = a.position.x == b.position.x && a.position.y == b.position.y && a.position.z == b.position.z &&
             a.inTangentOffset.x == b.inTangentOffset.x && a.inTangentOffset.y == b.inTangentOffset.y &&
             a.inTangentOffset.z == b.inTangentOffset.z && a.outTangentOffset.x == b.outTangentOffset.x &&
             a.outTangentOffset.y == b.outTangentOffset.y && a.outTangentOffset.z == b.outTangentOffset.z &&
             a.smooth == b.smooth && a.width == b.width && a.height == b.height;
    }
    if (same) return false;
  }
  if (found == paths_.end()) paths_.push_back(std::move(path));
  else *found = std::move(path);

  HistoryDelta cmd;
  cmd.label = "Edit Path";
  cmd.hasPathSnapshot = true;
  cmd.beforePaths = before;
  cmd.afterPaths = paths_;
  pushCommand(std::move(cmd));
  return true;
}

bool TerrainDocument::removePath(const std::string& pathId) {
  const auto found = std::find_if(paths_.begin(), paths_.end(),
      [&pathId](const SplinePath& path) { return path.id == pathId; });
  if (found == paths_.end()) return false;
  const auto before = paths_;
  paths_.erase(std::remove_if(paths_.begin(), paths_.end(),
      [&pathId](const SplinePath& path) { return path.id == pathId; }), paths_.end());
  HistoryDelta cmd;
  cmd.label = "Delete Path";
  cmd.hasPathSnapshot = true;
  cmd.beforePaths = before;
  cmd.afterPaths = paths_;
  pushCommand(std::move(cmd));
  return true;
}

bool TerrainDocument::setPathDepth(const std::string& pathId, float depthOffset) {
  if (!std::isfinite(depthOffset)) return false;
  const auto found = std::find_if(paths_.begin(), paths_.end(),
      [&pathId](const SplinePath& path) { return path.id == pathId; });
  if (found == paths_.end()) return false;
  const float safeDepth = std::clamp(depthOffset, -256.0f, 256.0f);
  if (std::abs(found->depthOffset - safeDepth) < 1e-6f) return false;
  const auto before = paths_;
  found->depthOffset = safeDepth;
  HistoryDelta cmd;
  cmd.label = "Adjust Path Depth";
  cmd.hasPathSnapshot = true;
  cmd.beforePaths = before;
  cmd.afterPaths = paths_;
  pushCommand(std::move(cmd));
  return true;
}

const SplinePath* TerrainDocument::findPath(const std::string& pathId) const {
  const auto found = std::find_if(paths_.begin(), paths_.end(),
      [&pathId](const SplinePath& path) { return path.id == pathId; });
  return found == paths_.end() ? nullptr : &*found;
}

std::vector<int> TerrainDocument::applySurfaceLayerPaintSegment(
    const std::string& layerId, float ax, float az, float bx, float bz,
    const BrushSettings& settings, const MaskImageBuffer* maskBuffer,
    std::unordered_map<uint32_t, float>* touchedMap,
    float strokeOriginX, float strokeOriginZ, bool useExplicitStrokeOrigin) {
  auto layer = std::find_if(unifiedLayers_.begin(), unifiedLayers_.end(),
                            [&layerId](const auto& candidate) { return candidate.id == layerId; });
  if (layer == unifiedLayers_.end() || layer->locked || !layer->visible) return {};
  const size_t sampleCount = static_cast<size_t>(kGridSize) * kGridSize;
  if (layer->domain != materials::LayerDomain::Surface) return {};
  if (layer->paintWidth != kGridSize || layer->paintHeight != kGridSize ||
      layer->paintDepth != 1 || layer->paintWeights.size() != sampleCount) {
    layer->paintWidth = kGridSize;
    layer->paintHeight = kGridSize;
    layer->paintDepth = 1;
    layer->paintWeights.assign(sampleCount, 0.0f);
  }

  const float originX = useExplicitStrokeOrigin ? strokeOriginX : ax;
  const float originZ = useExplicitStrokeOrigin ? strokeOriginZ : az;
  const float radius = std::max(0.5f, settings.radius);
  const int minGx = std::max(0, static_cast<int>(std::floor(worldToGridX(std::min(ax, bx) - radius))));
  const int maxGx = std::min(kGridSize - 1, static_cast<int>(std::ceil(worldToGridX(std::max(ax, bx) + radius))));
  const int minGz = std::max(0, static_cast<int>(std::floor(worldToGridZ(std::min(az, bz) - radius))));
  const int maxGz = std::min(kGridSize - 1, static_cast<int>(std::ceil(worldToGridZ(std::max(az, bz) + radius))));
  if (minGx > maxGx || minGz > maxGz) return {};

  bool modified = false;
  for (int gz = minGz; gz <= maxGz; ++gz) {
    const float wz = gridToWorldZ(gz);
    for (int gx = minGx; gx <= maxGx; ++gx) {
      const float wx = gridToWorldX(gx);
      const auto segment = closestPointOnSegment2D(wx, wz, ax, az, bx, bz);
      if (segment.dist > radius) continue;
      const float radial = evaluateFalloff(segment.dist / radius, settings.falloff);
      const float maskAlpha = sampleBrushMask(maskBuffer, settings.mask, wx, wz,
                                               segment.cx, segment.cz, radius, originX, originZ);
      const float influence = radial * maskAlpha;
      if (influence <= 1e-4f) continue;
      if (settings.constraints.enabled) {
        const float h = heights_[static_cast<size_t>(gz) * kGridSize + gx];
        const float slope = std::atan(sampleSlope(gx, gz)) * 180.0f / kPi;
        if (!passesTerrainConstraints(h, slope, settings.constraints)) continue;
      }

      const uint32_t index = static_cast<uint32_t>(gz * kGridSize + gx);
      float& coverage = layer->paintWeights[index];
      if (touchedMap && touchedMap->find(index) == touchedMap->end()) (*touchedMap)[index] = coverage;
      const float delta = std::clamp(settings.strength * influence, 0.0f, 1.0f);
      const float next = settings.eraseMode ? std::max(0.0f, coverage - delta)
                                            : std::min(1.0f, coverage + delta);
      if (std::abs(next - coverage) > 1e-6f) {
        coverage = next;
        modified = true;
      }
    }
  }

  if (!modified) return {};
  const auto tiles = getTilesInGridBounds(minGx, maxGx, minGz, maxGz);
  markTilesDirty(tiles);
  return tiles;
}

std::vector<int> TerrainDocument::applyCaveLayerPaintSphere(
    const std::string& layerId,
    Point3 center,
    float radius,
    float strength,
    bool erase,
    std::unordered_map<uint32_t, float>* touchedMap) {
  auto layer = std::find_if(unifiedLayers_.begin(), unifiedLayers_.end(),
                            [&layerId](const auto& candidate) { return candidate.id == layerId; });
  if (layer == unifiedLayers_.end() || layer->domain != materials::LayerDomain::Cave ||
      layer->locked || !layer->visible) return {};

  const int nx = kSdfDims[0], ny = kSdfDims[1], nz = kSdfDims[2];
  const size_t sampleCount = static_cast<size_t>(nx) * ny * nz;
  if (layer->paintWidth != nx || layer->paintHeight != ny || layer->paintDepth != nz ||
      layer->paintWeights.size() != sampleCount) {
    layer->paintWidth = nx;
    layer->paintHeight = ny;
    layer->paintDepth = nz;
    layer->paintWeights.assign(sampleCount, 0.0f);
  }

  const float safeRadius = std::max(0.5f, radius);
  const float safeStrength = std::clamp(strength, 0.0f, 1.0f);
  const int minX = std::clamp(static_cast<int>(std::floor((center.x - safeRadius - kSdfOrigin[0]) / kSdfVoxelSize)), 0, nx - 1);
  const int maxX = std::clamp(static_cast<int>(std::ceil((center.x + safeRadius - kSdfOrigin[0]) / kSdfVoxelSize)), 0, nx - 1);
  const int minY = std::clamp(static_cast<int>(std::floor((center.y - safeRadius - kSdfOrigin[1]) / kSdfVoxelSize)), 0, ny - 1);
  const int maxY = std::clamp(static_cast<int>(std::ceil((center.y + safeRadius - kSdfOrigin[1]) / kSdfVoxelSize)), 0, ny - 1);
  const int minZ = std::clamp(static_cast<int>(std::floor((center.z - safeRadius - kSdfOrigin[2]) / kSdfVoxelSize)), 0, nz - 1);
  const int maxZ = std::clamp(static_cast<int>(std::ceil((center.z + safeRadius - kSdfOrigin[2]) / kSdfVoxelSize)), 0, nz - 1);

  bool modified = false;
  for (int z = minZ; z <= maxZ; ++z) {
    const float wz = kSdfOrigin[2] + z * kSdfVoxelSize;
    for (int y = minY; y <= maxY; ++y) {
      const float wy = kSdfOrigin[1] + y * kSdfVoxelSize;
      for (int x = minX; x <= maxX; ++x) {
        const float wx = kSdfOrigin[0] + x * kSdfVoxelSize;
        const float dx = wx - center.x, dy = wy - center.y, dz = wz - center.z;
        const float dist = std::sqrt(dx * dx + dy * dy + dz * dz);
        if (dist > safeRadius) continue;
        const size_t index = static_cast<size_t>((z * ny + y) * nx + x);
        // Keep paint attached to the cave wall shell rather than painting the whole
        // solid/air volume through the wall.
        if (index >= sdf_.size() || std::abs(sdf_[index]) > 1.5f * kSdfVoxelSize) continue;
        const float normalized = std::clamp(dist / safeRadius, 0.0f, 1.0f);
        const float falloff = evaluateFalloff(normalized, FalloffCurve::Smoothstep);
        const float delta = safeStrength * falloff;
        if (delta <= 1e-5f) continue;
        float& coverage = layer->paintWeights[index];
        if (touchedMap && touchedMap->find(static_cast<uint32_t>(index)) == touchedMap->end())
          (*touchedMap)[static_cast<uint32_t>(index)] = coverage;
        const float next = erase ? std::max(0.0f, coverage - delta) : std::min(1.0f, coverage + delta);
        if (std::abs(next - coverage) > 1e-6f) {
          coverage = next;
          modified = true;
        }
      }
    }
  }

  if (!modified) return {};
  std::vector<int> allTiles;
  allTiles.reserve(chunks_.size());
  for (const auto& chunk : chunks_) allTiles.push_back(chunk.id);
  markTilesDirty(allTiles);
  return allTiles;
}

void TerrainDocument::commitSurfaceLayerPaintStroke(
    const std::string& layerId, const std::string& label,
    const std::unordered_map<uint32_t, float>& touchedMap) {
  if (touchedMap.empty()) return;
  const auto layer = std::find_if(unifiedLayers_.begin(), unifiedLayers_.end(),
                                  [&layerId](const auto& candidate) { return candidate.id == layerId; });
  if (layer == unifiedLayers_.end()) return;
  HistoryDelta cmd;
  cmd.label = label;
  cmd.paintLayerId = layerId;
  cmd.paintIndices.reserve(touchedMap.size());
  cmd.beforePaintWeights.reserve(touchedMap.size());
  cmd.afterPaintWeights.reserve(touchedMap.size());
  for (const auto& [index, before] : touchedMap) {
    if (index >= layer->paintWeights.size()) continue;
    cmd.paintIndices.push_back(index);
    cmd.beforePaintWeights.push_back(before);
    cmd.afterPaintWeights.push_back(layer->paintWeights[index]);
  }
  pushCommand(std::move(cmd));
}

std::vector<int> TerrainDocument::applyMaterialBrushSegment(
    uint8_t channel,
    float ax,
    float az,
    float bx,
    float bz,
    const BrushSettings& settings,
    const MaskImageBuffer* maskBuffer,
    std::unordered_map<uint32_t, float>* touchedMap,
    float strokeOriginX,
    float strokeOriginZ,
    bool useExplicitStrokeOrigin) {
  if (channel > 3) return {};
  const float originX = useExplicitStrokeOrigin ? strokeOriginX : ax;
  const float originZ = useExplicitStrokeOrigin ? strokeOriginZ : az;
  const float r = std::max(0.5f, settings.radius);
  const int minGx = std::max(0, static_cast<int>(std::floor(worldToGridX(std::min(ax, bx) - r))));
  const int maxGx = std::min(kGridSize - 1, static_cast<int>(std::ceil(worldToGridX(std::max(ax, bx) + r))));
  const int minGz = std::max(0, static_cast<int>(std::floor(worldToGridZ(std::min(az, bz) - r))));
  const int maxGz = std::min(kGridSize - 1, static_cast<int>(std::ceil(worldToGridZ(std::max(az, bz) + r))));

  bool modified = false;
  for (int gz = minGz; gz <= maxGz; ++gz) {
    const float wz = gridToWorldZ(gz);
    for (int gx = minGx; gx <= maxGx; ++gx) {
      const float wx = gridToWorldX(gx);
      const auto seg = closestPointOnSegment2D(wx, wz, ax, az, bx, bz);
      if (seg.dist > r) continue;
      const float radial = evaluateFalloff(seg.dist / r, settings.falloff);
      const float maskAlpha =
          sampleBrushMask(maskBuffer, settings.mask, wx, wz, seg.cx, seg.cz, r, originX, originZ);
      const float f = radial * maskAlpha;
      if (f <= 1e-4f) continue;

      if (settings.constraints.enabled) {
        const float h = heights_[static_cast<size_t>(gz) * kGridSize + gx];
        const float slopeDeg = std::atan(sampleSlope(gx, gz)) * 180.0f / kPi;
        if (!passesTerrainConstraints(h, slopeDeg, settings.constraints)) continue;
      }

      const uint32_t wBase = (static_cast<uint32_t>(gz) * kGridSize + static_cast<uint32_t>(gx)) * 4u;
      for (uint32_t c = 0; c < 4; ++c) {
        if (touchedMap && touchedMap->find(wBase + c) == touchedMap->end()) {
          (*touchedMap)[wBase + c] = weights_[wBase + c];
        }
      }

      const float delta = std::min(0.85f, settings.strength * f * 0.35f);
      if (settings.eraseMode) {
        const float removed = std::min(weights_[wBase + channel], delta);
        if (removed <= 1e-6f) continue;
        weights_[wBase + channel] -= removed;
        float otherSum = 0.0f;
        for (uint32_t c = 0; c < 4; ++c)
          if (c != channel) otherSum += std::max(0.0f, weights_[wBase + c]);
        if (otherSum > 1e-6f) {
          for (uint32_t c = 0; c < 4; ++c)
            if (c != channel) weights_[wBase + c] += removed * weights_[wBase + c] / otherSum;
        } else {
          for (uint32_t c = 0; c < 4; ++c)
            if (c != channel) weights_[wBase + c] += removed / 3.0f;
        }
      } else {
        weights_[wBase + channel] += delta;
      }

      float sum = 0.0f;
      for (uint32_t c = 0; c < 4; ++c) {
        weights_[wBase + c] = std::max(0.0f, weights_[wBase + c]);
        sum += weights_[wBase + c];
      }
      if (sum > 1e-6f) {
        for (uint32_t c = 0; c < 4; ++c) {
          weights_[wBase + c] /= sum;
        }
      }
      modified = true;
    }
  }

  if (!modified) return {};
  auto tiles = getTilesInGridBounds(minGx, maxGx, minGz, maxGz);
  markTilesDirty(tiles);
  return tiles;
}

bool TerrainDocument::applyVolumetricBrush(
    VolumetricTool tool,
    Point3 center,
    float radius,
    float strength,
    const BrushSettings& settings,
    const MaskImageBuffer* maskBuffer,
    std::unordered_map<uint32_t, float>* touchedMap,
    float strokeOriginX,
    float strokeOriginZ,
    bool useExplicitStrokeOrigin) {
  const float originX = useExplicitStrokeOrigin ? strokeOriginX : center.x;
  const float originZ = useExplicitStrokeOrigin ? strokeOriginZ : center.z;
  const int nx = kSdfDims[0];
  const int ny = kSdfDims[1];
  const int nz = kSdfDims[2];
  const float ox = kSdfOrigin[0];
  const float oy = kSdfOrigin[1];
  const float oz = kSdfOrigin[2];

  const float r = std::max(1.2f, radius);
  const int minX = std::max(1, static_cast<int>(std::floor((center.x - r - ox) / kSdfVoxelSize)));
  const int maxX = std::min(nx - 2, static_cast<int>(std::ceil((center.x + r - ox) / kSdfVoxelSize)));
  const int minY = std::max(1, static_cast<int>(std::floor((center.y - r - oy) / kSdfVoxelSize)));
  const int maxY = std::min(ny - 2, static_cast<int>(std::ceil((center.y + r - oy) / kSdfVoxelSize)));
  const int minZ = std::max(1, static_cast<int>(std::floor((center.z - r - oz) / kSdfVoxelSize)));
  const int maxZ = std::min(nz - 2, static_cast<int>(std::ceil((center.z + r - oz) / kSdfVoxelSize)));

  if (minX > maxX || minY > maxY || minZ > maxZ) return false;

  std::vector<float> readSdf;
  if (tool == VolumetricTool::SmoothSdf) readSdf = sdf_;
  const auto idx = [nx, ny](int x, int y, int z) -> uint32_t {
    return static_cast<uint32_t>((z * ny + y) * nx + x);
  };

  bool changed = false;
  for (int z = minZ; z <= maxZ; ++z) {
    const float wz = oz + static_cast<float>(z) * kSdfVoxelSize;
    for (int y = minY; y <= maxY; ++y) {
      const float wy = oy + static_cast<float>(y) * kSdfVoxelSize;
      for (int x = minX; x <= maxX; ++x) {
        const float wx = ox + static_cast<float>(x) * kSdfVoxelSize;
        const float dx = wx - center.x;
        const float dy = wy - center.y;
        const float dz = wz - center.z;
        const float dist = std::sqrt(dx * dx + dy * dy + dz * dz);
        if (dist > r + 1.5f) continue;

        if (settings.constraints.enabled) {
          if (wy < settings.constraints.minHeight || wy > settings.constraints.maxHeight) continue;
        }

        const float maskAlpha =
            sampleBrushMask(maskBuffer, settings.mask, wx, wz, center.x, center.z, r, originX, originZ);
        if (maskAlpha <= 0.02f) continue;

        const uint32_t i = idx(x, y, z);
        const float oldVal = sdf_[i];
        if (touchedMap && touchedMap->find(i) == touchedMap->end()) {
          (*touchedMap)[i] = oldVal;
        }

        const float modulated = strength * maskAlpha;
        if (tool == VolumetricTool::AddSolid) {
          const float sphereSdf = dist - r;
          const float nextVal = std::min(oldVal, sphereSdf);
          sdf_[i] = oldVal + (nextVal - oldVal) * std::min(1.0f, modulated * 0.85f + 0.1f);
          changed = true;
        } else if (tool == VolumetricTool::CarveVoid) {
          const float sphereSdf = -(dist - r);
          const float nextVal = std::max(oldVal, sphereSdf);
          sdf_[i] = oldVal + (nextVal - oldVal) * std::min(1.0f, modulated * 0.85f + 0.1f);
          changed = true;
        } else if (tool == VolumetricTool::SmoothSdf) {
          const float avg =
              (readSdf[idx(x - 1, y, z)] + readSdf[idx(x + 1, y, z)] + readSdf[idx(x, y - 1, z)] +
               readSdf[idx(x, y + 1, z)] + readSdf[idx(x, y, z - 1)] + readSdf[idx(x, y, z + 1)] +
               readSdf[i] * 2.0f) /
              8.0f;
          const float f = evaluateFalloff(dist / r, FalloffCurve::Smoothstep);
          sdf_[i] = oldVal + (avg - oldVal) * std::min(1.0f, modulated * f * 0.65f);
          changed = true;
        }
      }
    }
  }
  return changed;
}

void TerrainDocument::commitHeightStroke(const std::string& label, const std::unordered_map<uint32_t, float>& touchedMap) {
  if (touchedMap.empty()) return;
  HistoryDelta cmd;
  cmd.label = label;
  cmd.heightIndices.reserve(touchedMap.size());
  cmd.beforeHeights.reserve(touchedMap.size());
  cmd.afterHeights.reserve(touchedMap.size());
  for (const auto& [idx, oldVal] : touchedMap) {
    cmd.heightIndices.push_back(idx);
    cmd.beforeHeights.push_back(oldVal);
    cmd.afterHeights.push_back(heights_[idx]);
  }
  pushCommand(std::move(cmd));
}

void TerrainDocument::commitWeightStroke(const std::string& label, const std::unordered_map<uint32_t, float>& touchedMap) {
  if (touchedMap.empty()) return;
  HistoryDelta cmd;
  cmd.label = label;
  cmd.weightIndices.reserve(touchedMap.size());
  cmd.beforeWeights.reserve(touchedMap.size());
  cmd.afterWeights.reserve(touchedMap.size());
  for (const auto& [idx, oldVal] : touchedMap) {
    cmd.weightIndices.push_back(idx);
    cmd.beforeWeights.push_back(oldVal);
    cmd.afterWeights.push_back(weights_[idx]);
  }
  pushCommand(std::move(cmd));
}

void TerrainDocument::commitSdfStroke(const std::string& label, const std::unordered_map<uint32_t, float>& touchedMap) {
  if (touchedMap.empty()) return;
  HistoryDelta cmd;
  cmd.label = label;
  cmd.sdfIndices.reserve(touchedMap.size());
  cmd.beforeSdf.reserve(touchedMap.size());
  cmd.afterSdf.reserve(touchedMap.size());
  for (const auto& [idx, oldVal] : touchedMap) {
    cmd.sdfIndices.push_back(idx);
    cmd.beforeSdf.push_back(oldVal);
    cmd.afterSdf.push_back(sdf_[idx]);
  }
  pushCommand(std::move(cmd));
}

std::vector<int> TerrainDocument::runThermalErosion(int iterations, float talusAngle, float strength) {
  HistoryDelta cmd;
  cmd.label = "Thermal Erosion";
  cmd.beforeHeights = heights_;
  cmd.heightIndices.resize(heights_.size());
  for (uint32_t i = 0; i < cmd.heightIndices.size(); ++i) cmd.heightIndices[i] = i;

  const float talus = talusAngle * kCellSize;
  std::vector<float> temp(heights_.size());
  constexpr int neighbors[4][2] = {{-1, 0}, {1, 0}, {0, -1}, {0, 1}};

  for (int iter = 0; iter < iterations; ++iter) {
    temp = heights_;
    for (int gz = 1; gz < kGridSize - 1; ++gz) {
      for (int gx = 1; gx < kGridSize - 1; ++gx) {
        const size_t i = static_cast<size_t>(gz) * kGridSize + gx;
        const float h = temp[i];
        float maxDiff = 0.0f;
        float totalDiff = 0.0f;
        float diffs[4] = {0, 0, 0, 0};

        for (int n = 0; n < 4; ++n) {
          const size_t ni = static_cast<size_t>(gz + neighbors[n][1]) * kGridSize + (gx + neighbors[n][0]);
          const float d = h - temp[ni];
          if (d > talus) {
            diffs[n] = d - talus;
            totalDiff += diffs[n];
            maxDiff = std::max(maxDiff, d);
          }
        }

        if (totalDiff > 1e-5f) {
          const float moveAmount = strength * 0.35f * (maxDiff - talus);
          heights_[i] -= moveAmount;
          for (int n = 0; n < 4; ++n) {
            if (diffs[n] > 0.0f) {
              const size_t ni = static_cast<size_t>(gz + neighbors[n][1]) * kGridSize + (gx + neighbors[n][0]);
              heights_[ni] += moveAmount * (diffs[n] / totalDiff);
            }
          }
        }
      }
    }
  }

  cmd.afterHeights = heights_;
  pushCommand(std::move(cmd));

  std::vector<int> allTiles;
  for (const auto& c : chunks_) allTiles.push_back(c.id);
  markTilesDirty(allTiles);
  return allTiles;
}

std::vector<int> TerrainDocument::bakeHeightArray(
    const std::vector<float>& samples, int imgWidth, int imgHeight, float scale, const std::string& label) {
  if (imgWidth <= 0 || imgHeight <= 0 || samples.size() < static_cast<size_t>(imgWidth) * imgHeight) {
    return {};
  }
  HistoryDelta cmd;
  cmd.label = label;
  cmd.beforeHeights = heights_;
  cmd.heightIndices.resize(heights_.size());
  for (uint32_t i = 0; i < cmd.heightIndices.size(); ++i) cmd.heightIndices[i] = i;

  for (int gz = 0; gz < kGridSize; ++gz) {
    const float v = static_cast<float>(gz) / static_cast<float>(kGridSize - 1);
    const float fy = v * static_cast<float>(imgHeight - 1);
    const int iy = static_cast<int>(std::floor(fy));
    const int iy1 = std::min(imgHeight - 1, iy + 1);
    const float ty = fy - static_cast<float>(iy);
    for (int gx = 0; gx < kGridSize; ++gx) {
      const float u = static_cast<float>(gx) / static_cast<float>(kGridSize - 1);
      const float fx = u * static_cast<float>(imgWidth - 1);
      const int ix = static_cast<int>(std::floor(fx));
      const int ix1 = std::min(imgWidth - 1, ix + 1);
      const float tx = fx - static_cast<float>(ix);

      const float s00 = samples[static_cast<size_t>(iy) * imgWidth + ix];
      const float s10 = samples[static_cast<size_t>(iy) * imgWidth + ix1];
      const float s01 = samples[static_cast<size_t>(iy1) * imgWidth + ix];
      const float s11 = samples[static_cast<size_t>(iy1) * imgWidth + ix1];
      const float sx0 = s00 + (s10 - s00) * tx;
      const float sx1 = s01 + (s11 - s01) * tx;
      const float s = sx0 + (sx1 - sx0) * ty;

      const size_t idx = static_cast<size_t>(gz) * kGridSize + gx;
      const float delta = (s - 0.5f) * scale;
      heights_[idx] = std::clamp(heights_[idx] + delta, -25.0f, 60.0f);
    }
  }

  cmd.afterHeights = heights_;
  pushCommand(std::move(cmd));

  std::vector<int> allTiles;
  for (const auto& c : chunks_) allTiles.push_back(c.id);
  markTilesDirty(allTiles);
  return allTiles;
}

void TerrainDocument::pushCommand(HistoryDelta cmd) {
  undoStack_.push_back(std::move(cmd));
  if (undoStack_.size() > 50) {
    undoStack_.erase(undoStack_.begin());
  }
  redoStack_.clear();
}

bool TerrainDocument::undo() {
  if (undoStack_.empty()) return false;
  HistoryDelta cmd = std::move(undoStack_.back());
  undoStack_.pop_back();

  for (size_t i = 0; i < cmd.heightIndices.size(); ++i) {
    heights_[cmd.heightIndices[i]] = cmd.beforeHeights[i];
  }
  for (size_t i = 0; i < cmd.weightIndices.size(); ++i) {
    weights_[cmd.weightIndices[i]] = cmd.beforeWeights[i];
  }
  for (size_t i = 0; i < cmd.sdfIndices.size(); ++i) {
    sdf_[cmd.sdfIndices[i]] = cmd.beforeSdf[i];
  }
  if (!cmd.paintIndices.empty()) {
    const auto layer = std::find_if(unifiedLayers_.begin(), unifiedLayers_.end(),
                                    [&cmd](const auto& candidate) { return candidate.id == cmd.paintLayerId; });
    if (layer != unifiedLayers_.end()) {
      const size_t layerSampleCount = static_cast<size_t>(std::max(1, layer->paintWidth)) *
                                      std::max(1, layer->paintHeight) * std::max(1, layer->paintDepth);
      if (layer->paintWeights.size() != layerSampleCount)
        layer->paintWeights.resize(layerSampleCount, 0.0f);
      for (size_t i = 0; i < cmd.paintIndices.size(); ++i)
        layer->paintWeights[cmd.paintIndices[i]] = cmd.beforePaintWeights[i];
    }
  }
  if (cmd.hasLayerSnapshot) {
    unifiedLayers_ = cmd.beforeLayers;
    activeLayerId_ = cmd.beforeActiveLayerId;
  }
  if (cmd.hasCaveBaseSnapshot) caveSubstrate_ = cmd.beforeCaveBase;
  if (cmd.hasPathSnapshot) paths_ = cmd.beforePaths;
  const auto activeBefore = std::find_if(unifiedLayers_.begin(), unifiedLayers_.end(),
      [this](const auto& layer) { return layer.id == activeLayerId_; });
  if (activeBefore != unifiedLayers_.end()) activeMaterialChannel_ = activeBefore->weightChannel;

  redoStack_.push_back(std::move(cmd));
  std::vector<int> allTiles;
  for (const auto& c : chunks_) allTiles.push_back(c.id);
  markTilesDirty(allTiles);
  return true;
}

bool TerrainDocument::redo() {
  if (redoStack_.empty()) return false;
  HistoryDelta cmd = std::move(redoStack_.back());
  redoStack_.pop_back();

  for (size_t i = 0; i < cmd.heightIndices.size(); ++i) {
    heights_[cmd.heightIndices[i]] = cmd.afterHeights[i];
  }
  for (size_t i = 0; i < cmd.weightIndices.size(); ++i) {
    weights_[cmd.weightIndices[i]] = cmd.afterWeights[i];
  }
  for (size_t i = 0; i < cmd.sdfIndices.size(); ++i) {
    sdf_[cmd.sdfIndices[i]] = cmd.afterSdf[i];
  }
  if (!cmd.paintIndices.empty()) {
    const auto layer = std::find_if(unifiedLayers_.begin(), unifiedLayers_.end(),
                                    [&cmd](const auto& candidate) { return candidate.id == cmd.paintLayerId; });
    if (layer != unifiedLayers_.end()) {
      const size_t layerSampleCount = static_cast<size_t>(std::max(1, layer->paintWidth)) *
                                      std::max(1, layer->paintHeight) * std::max(1, layer->paintDepth);
      if (layer->paintWeights.size() != layerSampleCount)
        layer->paintWeights.resize(layerSampleCount, 0.0f);
      for (size_t i = 0; i < cmd.paintIndices.size(); ++i)
        layer->paintWeights[cmd.paintIndices[i]] = cmd.afterPaintWeights[i];
    }
  }
  if (cmd.hasLayerSnapshot) {
    unifiedLayers_ = cmd.afterLayers;
    activeLayerId_ = cmd.afterActiveLayerId;
  }
  if (cmd.hasCaveBaseSnapshot) caveSubstrate_ = cmd.afterCaveBase;
  if (cmd.hasPathSnapshot) paths_ = cmd.afterPaths;
  const auto activeAfter = std::find_if(unifiedLayers_.begin(), unifiedLayers_.end(),
      [this](const auto& layer) { return layer.id == activeLayerId_; });
  if (activeAfter != unifiedLayers_.end()) activeMaterialChannel_ = activeAfter->weightChannel;

  undoStack_.push_back(std::move(cmd));
  std::vector<int> allTiles;
  for (const auto& c : chunks_) allTiles.push_back(c.id);
  markTilesDirty(allTiles);
  return true;
}

}  // namespace landscaper::core
