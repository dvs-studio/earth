#include "core/WaterAndExport.hpp"

#include <algorithm>
#include <cmath>
#include <limits>

#include "volume/CaveAndTunnel.hpp"

namespace landscaper::core {

namespace {

constexpr float kPi = 3.14159265358979323846f;

MeshBounds computeMeshBounds(const std::vector<float>& positions) {
  MeshBounds b{};
  if (positions.size() < 3) return b;
  b.minX = std::numeric_limits<float>::infinity();
  b.minY = std::numeric_limits<float>::infinity();
  b.minZ = std::numeric_limits<float>::infinity();
  b.maxX = -std::numeric_limits<float>::infinity();
  b.maxY = -std::numeric_limits<float>::infinity();
  b.maxZ = -std::numeric_limits<float>::infinity();
  for (size_t i = 0; i + 2 < positions.size(); i += 3) {
    const float x = positions[i];
    const float y = positions[i + 1];
    const float z = positions[i + 2];
    b.minX = std::min(b.minX, x);
    b.minY = std::min(b.minY, y);
    b.minZ = std::min(b.minZ, z);
    b.maxX = std::max(b.maxX, x);
    b.maxY = std::max(b.maxY, y);
    b.maxZ = std::max(b.maxZ, z);
  }
  return b;
}

}  // namespace

WaterRadiusClampResult clampWaterRadius(
    float requestedRadius, float minBaseRadius, float maxOuterRadius) {
  const float safeBase = std::max(2.0f, minBaseRadius);
  const float safeMax = std::max(safeBase, maxOuterRadius);
  const float finiteReq = std::isfinite(requestedRadius) ? requestedRadius : safeBase;
  const float effective = std::clamp(finiteReq, safeBase, safeMax);
  return {
      finiteReq,
      effective,
      safeBase,
      std::max(0.0f, effective - safeBase),
      std::abs(effective - finiteReq) > 1e-4f,
      safeMax,
  };
}

OceanSubdivisionResult capOceanSubdivision(
    int requested, QualityTier tier, bool isSoftwareRenderer) {
  int cap = 64;
  if (isSoftwareRenderer || tier == QualityTier::Basic) {
    cap = 32;
  } else if (tier == QualityTier::Advanced) {
    cap = 96;
  }
  const int clamped = std::clamp(requested, 8, cap);
  return {requested, clamped, cap, clamped != requested};
}

OceanModifierSettings normalizeOceanModifier(const OceanModifierSettings& mod) {
  OceanModifierSettings out{};
  out.subdivision = std::clamp(mod.subdivision, 8, 128);
  out.waveScale = std::isfinite(mod.waveScale) ? std::clamp(mod.waveScale, 0.2f, 4.0f) : 1.0f;
  out.waveAmplitude =
      std::isfinite(mod.waveAmplitude) ? std::clamp(mod.waveAmplitude, 0.0f, 1.5f) : 0.35f;
  const float deg = std::isfinite(mod.waveDirectionDeg) ? mod.waveDirectionDeg : 28.0f;
  out.waveDirectionDeg = std::fmod(std::fmod(deg, 360.0f) + 360.0f, 360.0f);
  out.waveSpeed = std::isfinite(mod.waveSpeed) ? std::clamp(mod.waveSpeed, 0.1f, 3.0f) : 1.0f;
  out.waveDetail = std::clamp(mod.waveDetail, 1, 4);
  out.seed = mod.seed;
  return out;
}

SceneExportOptions normalizeSceneExportOptions(const SceneExportOptions& opts) {
  SceneExportOptions out{};
  out.includeTerrainHeight = opts.includeTerrainHeight;
  out.includeWaterSurface = opts.includeWaterSurface;
  out.perimeterFill.enabled = opts.perimeterFill.enabled;
  out.perimeterFill.previewInViewport = opts.perimeterFill.previewInViewport;
  out.perimeterFill.bottomLevel = std::isfinite(opts.perimeterFill.bottomLevel)
                                        ? std::clamp(opts.perimeterFill.bottomLevel, -32.0f, 32.0f)
                                        : -2.0f;
  out.perimeterFill.downwardDepth = std::isfinite(opts.perimeterFill.downwardDepth)
                                          ? std::clamp(opts.perimeterFill.downwardDepth, 0.5f, 40.0f)
                                          : 4.0f;
  out.perimeterFill.outwardExtension =
      std::isfinite(opts.perimeterFill.outwardExtension)
          ? std::clamp(opts.perimeterFill.outwardExtension, 0.0f, 24.0f)
          : 2.0f;
  return out;
}

float evaluateOceanWaveHeight(
    float wx, float wz, float timeSec, const OceanModifierSettings& modifier) {
  const OceanModifierSettings mod = normalizeOceanModifier(modifier);
  if (mod.waveAmplitude <= 1e-5f) return 0.0f;

  const float dirRad = mod.waveDirectionDeg * (kPi / 180.0f);
  float sum = 0.0f;
  float normWeight = 0.0f;

  for (int oct = 0; oct < mod.waveDetail; ++oct) {
    const float fOct = static_cast<float>(oct);
    const float sign = (oct % 2 == 0) ? 1.0f : -1.0f;
    const float seedJitter =
        (static_cast<float>(mod.seed % 97u) / 97.0f - 0.5f) * 0.18f * fOct;
    const float ang = dirRad + sign * 0.24f * fOct + seedJitter;
    const float dx = std::cos(ang);
    const float dz = std::sin(ang);
    const float freq = (0.14f + fOct * 0.11f) * mod.waveScale;
    const float speed = (0.9f + fOct * 0.35f) * mod.waveSpeed;
    const float phase = static_cast<float>(mod.seed) * 0.037f + fOct * 1.91f;
    const float weight = 1.0f / std::pow(1.85f, fOct);
    sum += std::sin((wx * dx + wz * dz) * freq + timeSec * speed + phase) * weight;
    normWeight += weight;
  }

  return (sum / std::max(1e-5f, normWeight)) * mod.waveAmplitude;
}

WaterPlaneExportMesh buildWaterPlaneExportMesh(
    const WaterEnvironmentOptions& env, bool isSoftwareRenderer, float waveTimeSec) {
  const WaterSurfaceMode mode = env.waterSurfaceMode;
  const float effectiveRadius =
      clampWaterRadius(env.waterRadius, kLandscapeWaterBaseRadius, kMaxWaterRadius).effective;
  const OceanModifierSettings mod = normalizeOceanModifier(env.oceanModifier);
  const int segs =
      (mode == WaterSurfaceMode::Plane)
          ? 1
          : capOceanSubdivision(mod.subdivision, env.qualityTier, isSoftwareRenderer).effective;

  const int vertsPerSide = segs + 1;
  const size_t vertexCount = static_cast<size_t>(vertsPerSide) * vertsPerSide;

  WaterPlaneExportMesh out{};
  out.mode = mode;
  out.subdivisions = segs;
  out.effectiveRadius = effectiveRadius;
  out.isFlat = (mode == WaterSurfaceMode::Plane);
  out.vertexCount = vertexCount;
  out.positions.resize(vertexCount * 3);
  out.normals.resize(vertexCount * 3);
  out.uvs.resize(vertexCount * 2);

  const float diameter = effectiveRadius * 2.0f;
  const float step = diameter / static_cast<float>(segs);

  for (int gz = 0; gz < vertsPerSide; ++gz) {
    const float v = static_cast<float>(gz) / static_cast<float>(segs);
    const float wz = -effectiveRadius + static_cast<float>(gz) * step;
    for (int gx = 0; gx < vertsPerSide; ++gx) {
      const float u = static_cast<float>(gx) / static_cast<float>(segs);
      const float wx = -effectiveRadius + static_cast<float>(gx) * step;
      const size_t idx = static_cast<size_t>(gz) * vertsPerSide + gx;

      const float waveY =
          (mode == WaterSurfaceMode::Ocean) ? evaluateOceanWaveHeight(wx, wz, waveTimeSec, mod) : 0.0f;

      out.positions[idx * 3] = wx;
      out.positions[idx * 3 + 1] = env.waterLevel + waveY;
      out.positions[idx * 3 + 2] = wz;

      out.uvs[idx * 2] = u;
      out.uvs[idx * 2 + 1] = v;

      if (mode == WaterSurfaceMode::Plane) {
        out.normals[idx * 3] = 0.0f;
        out.normals[idx * 3 + 1] = 1.0f;
        out.normals[idx * 3 + 2] = 0.0f;
      } else {
        const float eps = std::max(0.15f, step * 0.5f);
        const float hL = evaluateOceanWaveHeight(wx - eps, wz, waveTimeSec, mod);
        const float hR = evaluateOceanWaveHeight(wx + eps, wz, waveTimeSec, mod);
        const float hD = evaluateOceanWaveHeight(wx, wz - eps, waveTimeSec, mod);
        const float hU = evaluateOceanWaveHeight(wx, wz + eps, waveTimeSec, mod);
        const float nx = hL - hR;
        const float ny = 2.0f * eps;
        const float nz = hD - hU;
        const float len = std::max(1e-6f, std::sqrt(nx * nx + ny * ny + nz * nz));
        out.normals[idx * 3] = nx / len;
        out.normals[idx * 3 + 1] = ny / len;
        out.normals[idx * 3 + 2] = nz / len;
      }
    }
  }

  out.triangleCount = static_cast<size_t>(segs) * segs * 2;
  out.indices.reserve(out.triangleCount * 3);
  for (int gz = 0; gz < segs; ++gz) {
    for (int gx = 0; gx < segs; ++gx) {
      const uint32_t a = static_cast<uint32_t>(gz * vertsPerSide + gx);
      const uint32_t b = a + 1u;
      const uint32_t c = a + static_cast<uint32_t>(vertsPerSide);
      const uint32_t d = c + 1u;
      out.indices.push_back(a);
      out.indices.push_back(c);
      out.indices.push_back(b);
      out.indices.push_back(b);
      out.indices.push_back(c);
      out.indices.push_back(d);
    }
  }

  out.bounds = computeMeshBounds(out.positions);
  return out;
}

std::vector<uint8_t> generatePureClayRgba(int size) {
  const int safeSize = std::max(2, size);
  std::vector<uint8_t> out(static_cast<size_t>(safeSize) * safeSize * 4, 255);
  volume::CaveSandToClaySettings pureClay{};
  pureClay.mixAmount = 1.0f;
  pureClay.randomAmount = 0.35f;
  pureClay.seed = 4242;
  pureClay.scale = 4.5f;

  for (int y = 0; y < safeSize; ++y) {
    const float v = static_cast<float>(y) / static_cast<float>(safeSize - 1);
    for (int x = 0; x < safeSize; ++x) {
      const float u = static_cast<float>(x) / static_cast<float>(safeSize - 1);
      const auto col = volume::evaluateSandToClaySubstrate(u, v, pureClay);
      const size_t p4 = (static_cast<size_t>(y) * safeSize + x) * 4;
      const int grain = ((x * 73856093) ^ (y * 19349663)) & 15;
      const int delta = grain - 7;
      out[p4] = static_cast<uint8_t>(std::clamp(static_cast<int>(col.r) + static_cast<int>(std::lround(delta * 0.5f)), 0, 255));
      out[p4 + 1] = static_cast<uint8_t>(std::clamp(static_cast<int>(col.g) + static_cast<int>(std::lround(delta * 0.4f)), 0, 255));
      out[p4 + 2] = static_cast<uint8_t>(std::clamp(static_cast<int>(col.b) + static_cast<int>(std::lround(delta * 0.3f)), 0, 255));
      out[p4 + 3] = 255;
    }
  }
  return out;
}

PerimeterFillMeshResult buildFourSidedPerimeterFillMesh(
    const std::vector<float>& heights,
    int gridSize,
    float worldSize,
    const PerimeterFillExportOptions& options) {
  const int safeGrid = std::max(2, gridSize);
  const float halfWorld = worldSize * 0.5f;
  const float cellSize = worldSize / static_cast<float>(safeGrid - 1);
  const float ext = std::isfinite(options.outwardExtension) ? std::max(0.0f, options.outwardExtension) : 0.0f;
  const float depth = std::isfinite(options.downwardDepth) ? std::max(0.1f, options.downwardDepth) : 4.0f;
  const float bottomLevel = std::isfinite(options.bottomLevel) ? options.bottomLevel : -2.0f;
  const float targetBottomY = bottomLevel - depth;

  PerimeterFillMeshResult out{};
  out.bottomY = targetBottomY;
  out.downwardDepth = depth;
  out.outwardExtension = ext;

  auto pushVertex = [&](float x, float y, float z, float nx, float ny, float nz, float u, float v) -> uint32_t {
    const uint32_t id = static_cast<uint32_t>(out.positions.size() / 3);
    out.positions.push_back(x);
    out.positions.push_back(y);
    out.positions.push_back(z);
    out.normals.push_back(nx);
    out.normals.push_back(ny);
    out.normals.push_back(nz);
    out.uvs.push_back(u);
    out.uvs.push_back(v);
    return id;
  };

  struct EdgeSample {
    float ix = 0.0f;
    float iz = 0.0f;
    float ox = 0.0f;
    float oz = 0.0f;
    float topY = 0.0f;
    float u = 0.0f;
  };

  struct SideDef {
    float nx = 0.0f;
    float nz = 0.0f;
    std::vector<EdgeSample> samples;
  };

  std::array<SideDef, 4> sides{{
      {0.0f, -1.0f, {}},  // North: NW -> NE
      {1.0f, 0.0f, {}},   // East:  NE -> SE
      {0.0f, 1.0f, {}},   // South: SE -> SW
      {-1.0f, 0.0f, {}},  // West:  SW -> NW
  }};

  auto getH = [&](int gx, int gz) -> float {
    const size_t idx = static_cast<size_t>(gz) * safeGrid + gx;
    const float raw = idx < heights.size() ? heights[idx] : 0.0f;
    const float h = std::isfinite(raw) ? raw : 0.0f;
    return std::max(h, targetBottomY + 0.05f);
  };

  // Side 0: North (gz = 0, gx = 0..N-1)
  for (int i = 0; i < safeGrid; ++i) {
    const float ix = static_cast<float>(i) * cellSize - halfWorld;
    const float ox = (i == 0) ? -halfWorld - ext : (i == safeGrid - 1) ? halfWorld + ext : ix;
    sides[0].samples.push_back(
        {ix, -halfWorld, ox, -halfWorld - ext, getH(i, 0), static_cast<float>(i) / (safeGrid - 1)});
  }
  // Side 1: East (gx = N-1, gz = 0..N-1)
  for (int i = 0; i < safeGrid; ++i) {
    const float iz = static_cast<float>(i) * cellSize - halfWorld;
    const float oz = (i == 0) ? -halfWorld - ext : (i == safeGrid - 1) ? halfWorld + ext : iz;
    sides[1].samples.push_back(
        {halfWorld, iz, halfWorld + ext, oz, getH(safeGrid - 1, i), static_cast<float>(i) / (safeGrid - 1)});
  }
  // Side 2: South (gz = N-1, gx = N-1..0)
  for (int i = 0; i < safeGrid; ++i) {
    const int gx = safeGrid - 1 - i;
    const float ix = static_cast<float>(gx) * cellSize - halfWorld;
    const float ox = (i == 0) ? halfWorld + ext : (i == safeGrid - 1) ? -halfWorld - ext : ix;
    sides[2].samples.push_back(
        {ix, halfWorld, ox, halfWorld + ext, getH(gx, safeGrid - 1), static_cast<float>(i) / (safeGrid - 1)});
  }
  // Side 3: West (gx = 0, gz = N-1..0)
  for (int i = 0; i < safeGrid; ++i) {
    const int gz = safeGrid - 1 - i;
    const float iz = static_cast<float>(gz) * cellSize - halfWorld;
    const float oz = (i == 0) ? halfWorld + ext : (i == safeGrid - 1) ? -halfWorld - ext : iz;
    sides[3].samples.push_back(
        {-halfWorld, iz, -halfWorld - ext, oz, getH(0, gz), static_cast<float>(i) / (safeGrid - 1)});
  }

  const float wallHeightNorm = std::max(1.0f, depth);

  for (const auto& side : sides) {
    if (ext > 1e-5f) {
      std::vector<uint32_t> innerIds;
      std::vector<uint32_t> outerIds;
      innerIds.reserve(side.samples.size());
      outerIds.reserve(side.samples.size());
      for (const auto& s : side.samples) {
        innerIds.push_back(pushVertex(s.ix, s.topY, s.iz, 0.0f, 1.0f, 0.0f, s.u * 4.0f, 0.0f));
        outerIds.push_back(
            pushVertex(s.ox, s.topY, s.oz, 0.0f, 1.0f, 0.0f, s.u * 4.0f, ext / wallHeightNorm));
      }
      for (size_t i = 0; i + 1 < side.samples.size(); ++i) {
        const uint32_t p = innerIds[i];
        const uint32_t q = innerIds[i + 1];
        const uint32_t a = outerIds[i];
        const uint32_t b = outerIds[i + 1];
        out.indices.push_back(p);
        out.indices.push_back(q);
        out.indices.push_back(a);
        out.indices.push_back(q);
        out.indices.push_back(b);
        out.indices.push_back(a);
      }
    }

    std::vector<uint32_t> topIds;
    std::vector<uint32_t> botIds;
    topIds.reserve(side.samples.size());
    botIds.reserve(side.samples.size());
    for (const auto& s : side.samples) {
      const float vSpan = std::max(0.25f, (s.topY - targetBottomY) / wallHeightNorm);
      topIds.push_back(pushVertex(s.ox, s.topY, s.oz, side.nx, 0.0f, side.nz, s.u * 6.0f, 0.0f));
      botIds.push_back(
          pushVertex(s.ox, targetBottomY, s.oz, side.nx, 0.0f, side.nz, s.u * 6.0f, vSpan));
    }
    for (size_t i = 0; i + 1 < side.samples.size(); ++i) {
      const uint32_t a = topIds[i];
      const uint32_t b = topIds[i + 1];
      const uint32_t c = botIds[i];
      const uint32_t d = botIds[i + 1];
      out.indices.push_back(a);
      out.indices.push_back(b);
      out.indices.push_back(c);
      out.indices.push_back(b);
      out.indices.push_back(d);
      out.indices.push_back(c);
    }
  }

  // Bottom closure cap
  const float outHalf = halfWorld + ext;
  const uint32_t swB = pushVertex(-outHalf, targetBottomY, outHalf, 0.0f, -1.0f, 0.0f, 0.0f, 1.0f);
  const uint32_t seB = pushVertex(outHalf, targetBottomY, outHalf, 0.0f, -1.0f, 0.0f, 1.0f, 1.0f);
  const uint32_t neB = pushVertex(outHalf, targetBottomY, -outHalf, 0.0f, -1.0f, 0.0f, 1.0f, 0.0f);
  const uint32_t nwB = pushVertex(-outHalf, targetBottomY, -outHalf, 0.0f, -1.0f, 0.0f, 0.0f, 0.0f);
  out.indices.push_back(swB);
  out.indices.push_back(nwB);
  out.indices.push_back(neB);
  out.indices.push_back(swB);
  out.indices.push_back(neB);
  out.indices.push_back(seB);

  out.vertexCount = out.positions.size() / 3;
  out.triangleCount = out.indices.size() / 3;
  out.bounds = computeMeshBounds(out.positions);

  for (int s = 0; s < 4; ++s) {
    const auto& corner = sides[static_cast<size_t>(s)].samples.front();
    out.cornerOuterPoints[static_cast<size_t>(s)] = {corner.ox, corner.topY, corner.oz};
    const auto& endA = sides[static_cast<size_t>(s)].samples.back();
    const auto& startB = sides[static_cast<size_t>((s + 1) % 4)].samples.front();
    const float dx = endA.ox - startB.ox;
    const float dy = endA.topY - startB.topY;
    const float dz = endA.oz - startB.oz;
    const float gap = std::sqrt(dx * dx + dy * dy + dz * dz);
    if (!std::isfinite(gap) || gap > out.adjacentSeamGapMax) {
      out.adjacentSeamGapMax = gap;
    }
  }

  return out;
}

PerimeterValidationReport validatePerimeterFillMesh(const PerimeterFillMeshResult& mesh) {
  bool hasNaN = false;
  for (float p : mesh.positions) {
    if (!std::isfinite(p)) {
      hasNaN = true;
      break;
    }
  }
  for (size_t i = 0; i < mesh.normals.size() && !hasNaN; ++i) {
    if (!std::isfinite(mesh.normals[i])) {
      hasNaN = true;
      break;
    }
  }

  int invertedWindingCount = 0;
  for (size_t t = 0; t + 2 < mesh.indices.size(); t += 3) {
    const size_t ia = static_cast<size_t>(mesh.indices[t]) * 3;
    const size_t ib = static_cast<size_t>(mesh.indices[t + 1]) * 3;
    const size_t ic = static_cast<size_t>(mesh.indices[t + 2]) * 3;
    if (ia + 2 >= mesh.positions.size() || ib + 2 >= mesh.positions.size() ||
        ic + 2 >= mesh.positions.size()) {
      ++invertedWindingCount;
      continue;
    }
    const float ax = mesh.positions[ia];
    const float ay = mesh.positions[ia + 1];
    const float az = mesh.positions[ia + 2];
    const float ux = mesh.positions[ib] - ax;
    const float uy = mesh.positions[ib + 1] - ay;
    const float uz = mesh.positions[ib + 2] - az;
    const float vx = mesh.positions[ic] - ax;
    const float vy = mesh.positions[ic + 1] - ay;
    const float vz = mesh.positions[ic + 2] - az;

    const float cx = uy * vz - uz * vy;
    const float cy = uz * vx - ux * vz;
    const float cz = ux * vy - uy * vx;

    const float nx = mesh.normals[ia];
    const float ny = mesh.normals[ia + 1];
    const float nz = mesh.normals[ia + 2];
    const float dot = cx * nx + cy * ny + cz * nz;
    if (dot < -1e-5f) {
      ++invertedWindingCount;
    }
  }

  float cornerGapMax =
      std::isfinite(mesh.adjacentSeamGapMax) ? mesh.adjacentSeamGapMax : std::numeric_limits<float>::infinity();
  for (const auto& pt : mesh.cornerOuterPoints) {
    if (!std::isfinite(pt[0]) || !std::isfinite(pt[1]) || !std::isfinite(pt[2])) {
      cornerGapMax = std::numeric_limits<float>::infinity();
    }
  }

  PerimeterValidationReport rep{};
  rep.hasNaN = hasNaN;
  rep.invertedWindingCount = invertedWindingCount;
  rep.cornerGapMax = cornerGapMax;
  rep.triangleCount = mesh.triangleCount;
  rep.sideCount = 4;
  rep.bounds = mesh.bounds;
  rep.valid =
      !hasNaN && invertedWindingCount == 0 && std::isfinite(cornerGapMax) && cornerGapMax < 1e-4f;
  return rep;
}

}  // namespace landscaper::core
