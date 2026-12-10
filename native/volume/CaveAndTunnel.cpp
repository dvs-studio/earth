#include "volume/CaveAndTunnel.hpp"
#include "core/Noise.hpp"

#include <algorithm>
#include <cmath>
#include <unordered_set>

namespace landscaper::volume {

namespace {

constexpr float kPi = 3.14159265358979323846f;

int floorDiv(int a, int b) {
  int d = a / b;
  int r = a % b;
  if (r != 0 && ((r < 0) != (b < 0))) --d;
  return d;
}

int floorMod(int a, int b) {
  int m = a % b;
  if (m < 0) m += b;
  return m;
}

Vec3 norm3(float x, float y, float z) {
  const float len = std::sqrt(x * x + y * y + z * z);
  if (len <= 1e-6f) return {0.0f, 0.0f, 1.0f};
  return {x / len, y / len, z / len};
}

Vec3 cross3(const Vec3& a, const Vec3& b) {
  return {
      a.y * b.z - a.z * b.y,
      a.z * b.x - a.x * b.z,
      a.x * b.y - a.y * b.x,
  };
}

float dot3(const Vec3& a, const Vec3& b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

TunnelControlPoint catmullRomPoint(
    const TunnelControlPoint& p0,
    const TunnelControlPoint& p1,
    const TunnelControlPoint& p2,
    const TunnelControlPoint& p3,
    float t,
    float tension) {
  const float t2 = t * t;
  const float t3 = t2 * t;
  auto interp = [&](float a, float b, float c, float d) {
    const float m1 = (c - a) * (1.0f - tension) * 0.5f;
    const float m2 = (d - b) * (1.0f - tension) * 0.5f;
    const float h00 = 2.0f * t3 - 3.0f * t2 + 1.0f;
    const float h10 = t3 - 2.0f * t2 + t;
    const float h01 = -2.0f * t3 + 3.0f * t2;
    const float h11 = t3 - t2;
    return h00 * b + h10 * m1 + h01 * c + h11 * m2;
  };
  TunnelControlPoint out;
  out.x = interp(p0.x, p1.x, p2.x, p3.x);
  out.y = interp(p0.y, p1.y, p2.y, p3.y);
  out.z = interp(p0.z, p1.z, p2.z, p3.z);
  if (p1.width >= 0.0f || p2.width >= 0.0f) {
    const float w1 = p1.width >= 0.0f ? p1.width : 0.0f;
    const float w2 = p2.width >= 0.0f ? p2.width : 0.0f;
    out.width = w1 * (1.0f - t) + w2 * t;
  }
  if (p1.height >= 0.0f || p2.height >= 0.0f) {
    const float h1 = p1.height >= 0.0f ? p1.height : 0.0f;
    const float h2 = p2.height >= 0.0f ? p2.height : 0.0f;
    out.height = h1 * (1.0f - t) + h2 * t;
  }
  out.chamberScale = p1.chamberScale * (1.0f - t) + p2.chamberScale * t;
  return out;
}

}  // namespace

ChunkedSdfVolume::ChunkedSdfVolume(float voxelSize)
    : voxelSize_(std::max(0.25f, voxelSize)) {}

std::string ChunkedSdfVolume::keyOf(int cx, int cy, int cz) {
  return std::to_string(cx) + "," + std::to_string(cy) + "," + std::to_string(cz);
}

float ChunkedSdfVolume::getVoxel(int vx, int vy, int vz) const {
  const int cx = floorDiv(vx, kSdfChunkSize);
  const int cy = floorDiv(vy, kSdfChunkSize);
  const int cz = floorDiv(vz, kSdfChunkSize);
  auto it = chunks_.find(keyOf(cx, cy, cz));
  if (it == chunks_.end()) return kSdfBgValue;
  const int lx = floorMod(vx, kSdfChunkSize);
  const int ly = floorMod(vy, kSdfChunkSize);
  const int lz = floorMod(vz, kSdfChunkSize);
  const size_t idx =
      (static_cast<size_t>(lz) * kSdfChunkSize + static_cast<size_t>(ly)) * kSdfChunkSize +
      static_cast<size_t>(lx);
  return it->second.data[idx];
}

void ChunkedSdfVolume::setVoxel(int vx, int vy, int vz, float val) {
  const int cx = floorDiv(vx, kSdfChunkSize);
  const int cy = floorDiv(vy, kSdfChunkSize);
  const int cz = floorDiv(vz, kSdfChunkSize);
  const std::string key = keyOf(cx, cy, cz);
  auto it = chunks_.find(key);
  if (it == chunks_.end()) {
    if (std::abs(val - kSdfBgValue) < 1e-4f) return;
    SdfChunkBlock block;
    block.key = key;
    block.cx = cx;
    block.cy = cy;
    block.cz = cz;
    block.dirty = true;
    block.revision = 1;
    block.data.assign(static_cast<size_t>(kSdfChunkSize) * kSdfChunkSize * kSdfChunkSize, kSdfBgValue);
    it = chunks_.emplace(key, std::move(block)).first;
  }
  const int lx = floorMod(vx, kSdfChunkSize);
  const int ly = floorMod(vy, kSdfChunkSize);
  const int lz = floorMod(vz, kSdfChunkSize);
  const size_t idx =
      (static_cast<size_t>(lz) * kSdfChunkSize + static_cast<size_t>(ly)) * kSdfChunkSize +
      static_cast<size_t>(lx);
  if (it->second.data[idx] != val) {
    it->second.data[idx] = val;
    it->second.dirty = true;
    ++it->second.revision;

    const int ox = (lx == 0) ? -1 : ((lx == kSdfChunkSize - 1) ? 1 : 0);
    const int oy = (ly == 0) ? -1 : ((ly == kSdfChunkSize - 1) ? 1 : 0);
    const int oz = (lz == 0) ? -1 : ((lz == kSdfChunkSize - 1) ? 1 : 0);
    if (ox != 0 || oy != 0 || oz != 0) {
      auto nb = chunks_.find(keyOf(cx + ox, cy + oy, cz + oz));
      if (nb != chunks_.end()) {
        nb->second.dirty = true;
        ++nb->second.revision;
      }
    }
  }
}

std::vector<float> ChunkedSdfVolume::sampleChunkWithGhostBorder(int cx, int cy, int cz) const {
  const int dim = kSdfChunkSize + 2;
  std::vector<float> out(static_cast<size_t>(dim) * dim * dim, kSdfBgValue);
  const int baseVx = cx * kSdfChunkSize;
  const int baseVy = cy * kSdfChunkSize;
  const int baseVz = cz * kSdfChunkSize;
  size_t k = 0;
  for (int z = -1; z <= kSdfChunkSize; ++z) {
    for (int y = -1; y <= kSdfChunkSize; ++y) {
      for (int x = -1; x <= kSdfChunkSize; ++x) {
        out[k++] = getVoxel(baseVx + x, baseVy + y, baseVz + z);
      }
    }
  }
  return out;
}

void ChunkedSdfVolume::syncFromDenseArray(
    const std::vector<float>& dense,
    const std::array<int, 3>& dims,
    const std::array<float, 3>& origin,
    float voxelSize) {
  chunks_.clear();
  const int nx = dims[0], ny = dims[1], nz = dims[2];
  for (int z = 0; z < nz; ++z) {
    const int vz = static_cast<int>(std::round((origin[2] + z * voxelSize) / voxelSize_));
    for (int y = 0; y < ny; ++y) {
      const int vy = static_cast<int>(std::round((origin[1] + y * voxelSize) / voxelSize_));
      for (int x = 0; x < nx; ++x) {
        const float val = dense[(static_cast<size_t>(z) * ny + y) * nx + x];
        if (std::abs(val - kSdfBgValue) > 1e-4f) {
          const int vx = static_cast<int>(std::round((origin[0] + x * voxelSize) / voxelSize_));
          setVoxel(vx, vy, vz, val);
        }
      }
    }
  }
}

void ChunkedSdfVolume::exportToDenseArray(
    std::vector<float>& dense,
    const std::array<int, 3>& dims,
    const std::array<float, 3>& origin,
    float voxelSize) const {
  const int nx = dims[0], ny = dims[1], nz = dims[2];
  dense.resize(static_cast<size_t>(nx) * ny * nz);
  for (int z = 0; z < nz; ++z) {
    const int vz = static_cast<int>(std::round((origin[2] + z * voxelSize) / voxelSize_));
    for (int y = 0; y < ny; ++y) {
      const int vy = static_cast<int>(std::round((origin[1] + y * voxelSize) / voxelSize_));
      for (int x = 0; x < nx; ++x) {
        const int vx = static_cast<int>(std::round((origin[0] + x * voxelSize) / voxelSize_));
        dense[(static_cast<size_t>(z) * ny + y) * nx + x] = getVoxel(vx, vy, vz);
      }
    }
  }
}

size_t ChunkedSdfVolume::dirtyCount() const {
  size_t n = 0;
  for (const auto& kv : chunks_) {
    if (kv.second.dirty) ++n;
  }
  return n;
}

std::vector<TunnelFrameSample> buildResampledTunnelFrames(
    const TunnelPathSpec& path, float stepMetres) {
  const auto& pts = path.points;
  if (pts.size() < 2) return {};

  std::vector<TunnelControlPoint> denseRaw;
  constexpr int kSubPerSeg = 16;
  for (size_t i = 0; i + 1 < pts.size(); ++i) {
    const auto& p0 = pts[i > 0 ? i - 1 : 0];
    const auto& p1 = pts[i];
    const auto& p2 = pts[i + 1];
    const auto& p3 = pts[std::min(pts.size() - 1, i + 2)];
    const int count = (i + 2 == pts.size()) ? (kSubPerSeg + 1) : kSubPerSeg;
    for (int s = 0; s < count; ++s) {
      const float t = static_cast<float>(s) / kSubPerSeg;
      if (p1.hasBezierHandles && p2.hasBezierHandles) {
        const float omt = 1.0f - t;
        const float b0 = omt * omt * omt;
        const float b1 = 3.0f * omt * omt * t;
        const float b2 = 3.0f * omt * t * t;
        const float b3 = t * t * t;
        TunnelControlPoint sample;
        const Vec3 c1{p1.x + p1.outTangentOffset.x,
                      p1.y + p1.outTangentOffset.y,
                      p1.z + p1.outTangentOffset.z};
        const Vec3 c2{p2.x + p2.inTangentOffset.x,
                      p2.y + p2.inTangentOffset.y,
                      p2.z + p2.inTangentOffset.z};
        sample.x = b0 * p1.x + b1 * c1.x + b2 * c2.x + b3 * p2.x;
        sample.y = b0 * p1.y + b1 * c1.y + b2 * c2.y + b3 * p2.y;
        sample.z = b0 * p1.z + b1 * c1.z + b2 * c2.z + b3 * p2.z;
        sample.width = p1.width * (1.0f - t) + p2.width * t;
        sample.height = p1.height * (1.0f - t) + p2.height * t;
        sample.chamberScale = p1.chamberScale * (1.0f - t) + p2.chamberScale * t;
        denseRaw.push_back(sample);
      } else {
        denseRaw.push_back(catmullRomPoint(p0, p1, p2, p3, t, path.tension));
      }
    }
  }

  std::vector<float> arc{0.0f};
  float totalLen = 0.0f;
  for (size_t i = 1; i < denseRaw.size(); ++i) {
    totalLen += std::sqrt(
        (denseRaw[i].x - denseRaw[i - 1].x) * (denseRaw[i].x - denseRaw[i - 1].x) +
        (denseRaw[i].y - denseRaw[i - 1].y) * (denseRaw[i].y - denseRaw[i - 1].y) +
        (denseRaw[i].z - denseRaw[i - 1].z) * (denseRaw[i].z - denseRaw[i - 1].z));
    arc.push_back(totalLen);
  }
  if (totalLen < 0.2f) return {};

  const int sampleCount =
      std::max(2, static_cast<int>(std::ceil(totalLen / std::max(0.25f, stepMetres))) + 1);
  struct ResampledPt {
    TunnelControlPoint pt;
    float arcDist;
    float t;
  };
  std::vector<ResampledPt> resampled;
  resampled.reserve(static_cast<size_t>(sampleCount));

  size_t cursor = 0;
  for (int k = 0; k < sampleCount; ++k) {
    const float t = static_cast<float>(k) / static_cast<float>(sampleCount - 1);
    const float targetArc = t * totalLen;
    while (cursor + 2 < arc.size() && arc[cursor + 1] < targetArc) ++cursor;
    const float segLen = std::max(1e-6f, arc[cursor + 1] - arc[cursor]);
    const float lt = std::clamp((targetArc - arc[cursor]) / segLen, 0.0f, 1.0f);
    const auto& a = denseRaw[cursor];
    const auto& b = denseRaw[cursor + 1];

    TunnelControlPoint p;
    p.x = a.x + (b.x - a.x) * lt;
    p.y = a.y + (b.y - a.y) * lt;
    p.z = a.z + (b.z - a.z) * lt;
    if (a.width >= 0.0f || b.width >= 0.0f) {
      p.width = (a.width >= 0.0f ? a.width : path.width) * (1.0f - lt) +
                (b.width >= 0.0f ? b.width : path.width) * lt;
    }
    const float defH = path.height > 0.0f ? path.height : path.width * 0.85f;
    if (a.height >= 0.0f || b.height >= 0.0f) {
      p.height = (a.height >= 0.0f ? a.height : defH) * (1.0f - lt) +
                 (b.height >= 0.0f ? b.height : defH) * lt;
    }
    p.chamberScale = a.chamberScale * (1.0f - lt) + b.chamberScale * lt;
    resampled.push_back({p, targetArc, t});
  }

  const float baseH = std::max(1.2f, path.height > 0.0f ? path.height : path.width * 0.82f) * 0.5f;
  const float rollRad = path.rollDeg * kPi / 180.0f;
  const float cosR = std::cos(rollRad);
  const float sinR = std::sin(rollRad);

  std::vector<TunnelFrameSample> frames;
  frames.reserve(resampled.size());
  bool hasPrevTan = false;
  Vec3 prevUp{0.0f, 1.0f, 0.0f};

  for (size_t i = 0; i < resampled.size(); ++i) {
    const auto& prev = resampled[i > 0 ? i - 1 : 0].pt;
    const auto& next = resampled[std::min(resampled.size() - 1, i + 1)].pt;
    const Vec3 tan = norm3(next.x - prev.x, next.y - prev.y, next.z - prev.z);

    if (!hasPrevTan) {
      const Vec3 refUp = std::abs(tan.y) > 0.9f ? Vec3{0.0f, 0.0f, 1.0f} : Vec3{0.0f, 1.0f, 0.0f};
      const Vec3 c = cross3(tan, refUp);
      const Vec3 r0 = norm3(c.x, c.y, c.z);
      const Vec3 u0 = cross3(r0, tan);
      prevUp = norm3(u0.x, u0.y, u0.z);
      hasPrevTan = true;
    } else {
      const float d = dot3(prevUp, tan);
      const Vec3 proj{prevUp.x - tan.x * d, prevUp.y - tan.y * d, prevUp.z - tan.z * d};
      const float len = std::sqrt(proj.x * proj.x + proj.y * proj.y + proj.z * proj.z);
      if (len > 1e-4f) {
        prevUp = {proj.x / len, proj.y / len, proj.z / len};
      }
    }

    const Vec3 cr = cross3(tan, prevUp);
    const Vec3 baseRight = norm3(cr.x, cr.y, cr.z);
    const Vec3 right{
        baseRight.x * cosR + prevUp.x * sinR,
        baseRight.y * cosR + prevUp.y * sinR,
        baseRight.z * cosR + prevUp.z * sinR,
    };
    const Vec3 up{
        prevUp.x * cosR - baseRight.x * sinR,
        prevUp.y * cosR - baseRight.y * sinR,
        prevUp.z * cosR - baseRight.z * sinR,
    };

    const auto& p = resampled[i].pt;
    const float portalBoost =
        ((resampled[i].t < 0.08f || resampled[i].t > 0.92f) && path.portalRadius > 0.0f)
            ? 1.0f + (path.portalRadius - 1.0f) * 0.35f
            : 1.0f;
    const float chScale = p.chamberScale * portalBoost;

    TunnelFrameSample fr;
    fr.position = {p.x, p.y, p.z};
    fr.tangent = tan;
    fr.right = right;
    fr.up = up;
    fr.arcDist = resampled[i].arcDist;
    fr.t = resampled[i].t;
    fr.halfWidth = ((p.width >= 0.0f ? p.width : path.width) * 0.5f) * chScale;
    fr.halfHeight = ((p.height >= 0.0f ? p.height : baseH * 2.0f) * 0.5f) * chScale;
    fr.chamberScale = chScale;
    frames.push_back(fr);
  }
  return frames;
}

float evalTunnelCrossSectionSdf(
    float localX,
    float localY,
    float halfW,
    float halfH,
    TunnelProfileShape shape,
    float roofCurvature,
    float floorFlatness) {
  const float rx = std::max(0.4f, halfW);
  const float ry = std::max(0.4f, halfH);

  if (shape == TunnelProfileShape::Circular) {
    const float r = std::max(rx, ry);
    return std::hypot(localX, localY) - r;
  }
  if (shape == TunnelProfileShape::Elliptical) {
    const float nx = localX / rx;
    const float ny = localY / ry;
    return (std::hypot(nx, ny) - 1.0f) * std::min(rx, ry);
  }
  if (shape == TunnelProfileShape::RoundedBox) {
    const float corner = std::min(rx, ry) * 0.35f;
    const float qx = std::abs(localX) - (rx - corner);
    const float qy = std::abs(localY) - (ry - corner);
    return std::hypot(std::max(qx, 0.0f), std::max(qy, 0.0f)) +
           std::min(std::max(qx, qy), 0.0f) - corner;
  }

  const float floorY = -ry * (0.55f + 0.35f * floorFlatness);
  if (localY < 0.0f) {
    const float qx = std::abs(localX) - rx;
    const float qy = floorY - localY;
    if (localY < floorY) {
      return std::hypot(std::max(qx, 0.0f), qy);
    }
    return qx;
  }
  const float archPow = 1.6f + roofCurvature * 1.1f;
  const float nx = std::abs(localX) / rx;
  const float ny = localY / ry;
  const float distNorm = std::pow(std::pow(nx, archPow) + std::pow(ny, archPow), 1.0f / archPow);
  return (distNorm - 1.0f) * std::min(rx, ry);
}

TunnelGenerationReport applyCaveTunnelToDenseSdf(
    std::vector<float>& sdf,
    const std::array<int, 3>& dims,
    const std::array<float, 3>& origin,
    float voxelSize,
    const TunnelPathSpec& path) {
  TunnelGenerationReport report;
  const auto frames = buildResampledTunnelFrames(path, std::max(0.55f, voxelSize * 0.75f));
  if (frames.size() < 2) return report;
  report.resampledPoints = static_cast<int>(frames.size());

  const float roughness = std::clamp(path.smoothnessRoughness, 0.0f, 1.0f);
  const bool openBoundary = path.openBoundaryAllowed;

  for (size_t i = 0; i < frames.size(); ++i) {
    for (size_t j = i + 8; j < frames.size(); ++j) {
      const float d = std::sqrt(
          (frames[i].position.x - frames[j].position.x) * (frames[i].position.x - frames[j].position.x) +
          (frames[i].position.y - frames[j].position.y) * (frames[i].position.y - frames[j].position.y) +
          (frames[i].position.z - frames[j].position.z) * (frames[i].position.z - frames[j].position.z));
      if (d < (frames[i].halfWidth + frames[j].halfWidth) * 0.65f) {
        ++report.selfIntersectionCount;
      }
    }
  }

  float minX = 1e9f, minY = 1e9f, minZ = 1e9f;
  float maxX = -1e9f, maxY = -1e9f, maxZ = -1e9f;
  const int nx = dims[0], ny = dims[1], nz = dims[2];
  const float volMaxX = origin[0] + static_cast<float>(nx - 1) * voxelSize;
  const float volMaxY = origin[1] + static_cast<float>(ny - 1) * voxelSize;
  const float volMaxZ = origin[2] + static_cast<float>(nz - 1) * voxelSize;
  std::unordered_set<std::string> openingSet;

  for (const auto& f : frames) {
    const float pad = std::max(f.halfWidth, f.halfHeight) + 2.5f;
    minX = std::min(minX, f.position.x - pad);
    minY = std::min(minY, f.position.y - pad);
    minZ = std::min(minZ, f.position.z - pad);
    maxX = std::max(maxX, f.position.x + pad);
    maxY = std::max(maxY, f.position.y + pad);
    maxZ = std::max(maxZ, f.position.z + pad);
    if (openBoundary) {
      if (f.position.x - f.halfWidth <= origin[0] + voxelSize * 0.5f) openingSet.insert("west");
      if (f.position.x + f.halfWidth >= volMaxX - voxelSize * 0.5f) openingSet.insert("east");
      if (f.position.z - f.halfWidth <= origin[2] + voxelSize * 0.5f) openingSet.insert("north");
      if (f.position.z + f.halfWidth >= volMaxZ - voxelSize * 0.5f) openingSet.insert("south");
      if (f.position.y - f.halfHeight <= origin[1] + voxelSize * 0.5f) openingSet.insert("bottom");
      if (f.position.y + f.halfHeight >= volMaxY - voxelSize * 0.5f) openingSet.insert("top");
    }
  }

  const int edgeMargin = openBoundary ? 0 : 1;
  const int x0 = std::max(edgeMargin, static_cast<int>(std::floor((minX - origin[0]) / voxelSize)));
  const int x1 = std::min(nx - 1 - edgeMargin, static_cast<int>(std::ceil((maxX - origin[0]) / voxelSize)));
  const int y0 = std::max(edgeMargin, static_cast<int>(std::floor((minY - origin[1]) / voxelSize)));
  const int y1 = std::min(ny - 1 - edgeMargin, static_cast<int>(std::ceil((maxY - origin[1]) / voxelSize)));
  const int z0 = std::max(edgeMargin, static_cast<int>(std::floor((minZ - origin[2]) / voxelSize)));
  const int z1 = std::min(nz - 1 - edgeMargin, static_cast<int>(std::ceil((maxZ - origin[2]) / voxelSize)));

  std::unordered_set<std::string> chunkKeys;
  for (int z = z0; z <= z1; ++z) {
    const float wz = origin[2] + z * voxelSize;
    for (int y = y0; y <= y1; ++y) {
      const float wy = origin[1] + y * voxelSize;
      for (int x = x0; x <= x1; ++x) {
        const float wx = origin[0] + x * voxelSize;
        float bestVoid = 1e9f;

        for (size_t i = 0; i < frames.size(); ++i) {
          const auto& f = frames[i];
          const float dx = wx - f.position.x;
          const float dy = wy - f.position.y;
          const float dz = wz - f.position.z;
          const float rough = dx * dx + dy * dy + dz * dz;
          const float maxR = std::max(f.halfWidth, f.halfHeight) + 2.5f;
          if (rough > maxR * maxR) continue;

          const float axial = dx * f.tangent.x + dy * f.tangent.y + dz * f.tangent.z;
          const float lx = dx * f.right.x + dy * f.right.y + dz * f.right.z;
          const float ly = dx * f.up.x + dy * f.up.y + dz * f.up.z;
          float csDist = evalTunnelCrossSectionSdf(
              lx, ly, f.halfWidth, f.halfHeight, path.profileShape, path.roofCurvature, path.floorFlatness);
          if (roughness > 1e-4f) {
            const float n = landscaper::noise::fbm2D(
                wx * 0.22f + wy * 0.13f, wz * 0.22f - wy * 0.11f, 5151u, 3);
            csDist += n * roughness * std::min(f.halfWidth, f.halfHeight) * 0.42f;
          }
          float cap = std::abs(axial) - 0.85f;
          if (openBoundary) {
            if (i == 0 && axial < 0.0f) cap = -0.85f;
            else if (i + 1 == frames.size() && axial > 0.0f) cap = -0.85f;
          }
          const float segVoid = std::max(csDist, cap);
          bestVoid = std::min(bestVoid, segVoid);
        }

        if (bestVoid < 1.8f) {
          const size_t idx = (static_cast<size_t>(z) * ny + y) * nx + x;
          const float cur = sdf[idx];
          const float carved = -bestVoid;
          const float next = std::max(cur, carved);
          if (std::abs(next - cur) > 1e-4f) {
            sdf[idx] = next;
            ++report.modifiedVoxels;
            chunkKeys.insert(ChunkedSdfVolume::keyOf(
                floorDiv(x, kSdfChunkSize),
                floorDiv(y, kSdfChunkSize),
                floorDiv(z, kSdfChunkSize)));
          }
        }
      }
    }
  }

  report.touchedChunkKeys.assign(chunkKeys.begin(), chunkKeys.end());
  report.intentionalBoundaryOpenings.assign(openingSet.begin(), openingSet.end());
  return report;
}

CaveSurfaceClass classifyCaveSurfacePoint(
    const Vec3& pos,
    const Vec3& normal,
    const std::function<float(float, float, float)>& sampleSdfAt,
    const std::vector<TunnelPathSpec>& tunnelPaths,
    const std::vector<Vec3>& entranceCenters) {
  for (const auto& ent : entranceCenters) {
    const float d = std::sqrt((pos.x - ent.x) * (pos.x - ent.x) +
                              (pos.y - ent.y) * (pos.y - ent.y) +
                              (pos.z - ent.z) * (pos.z - ent.z));
    if (d < 4.5f) return CaveSurfaceClass::EntranceRim;
  }

  for (const auto& tp : tunnelPaths) {
    for (const auto& pt : tp.points) {
      const float d = std::sqrt((pos.x - pt.x) * (pos.x - pt.x) +
                                (pos.y - pt.y) * (pos.y - pt.y) +
                                (pos.z - pt.z) * (pos.z - pt.z));
      if (d < std::max(2.5f, tp.width * 0.85f)) {
        if (normal.y < -0.35f) return CaveSurfaceClass::Ceiling;
        if (normal.y > 0.55f) return CaveSurfaceClass::Floor;
        return CaveSurfaceClass::TunnelInterior;
      }
    }
  }

  if (normal.y <= -0.35f) {
    const float aboveSdf = sampleSdfAt(pos.x, pos.y + 1.5f, pos.z);
    if (aboveSdf < -0.1f) {
      return std::abs(pos.y) > 7.0f ? CaveSurfaceClass::OverhangUnderside : CaveSurfaceClass::Ceiling;
    }
    return CaveSurfaceClass::OverhangUnderside;
  }

  if (normal.y < 0.25f) {
    const float aboveSdf = sampleSdfAt(pos.x, pos.y + 1.6f, pos.z);
    const float belowSdf = sampleSdfAt(pos.x, pos.y - 1.6f, pos.z);
    if (aboveSdf < -0.2f && belowSdf > 0.2f && normal.y < -0.05f) {
      return CaveSurfaceClass::OverhangUnderside;
    }
    return CaveSurfaceClass::SideWall;
  }

  const float skyProbe = sampleSdfAt(pos.x, pos.y + 5.0f, pos.z);
  const float higherProbe = sampleSdfAt(pos.x, pos.y + 8.0f, pos.z);
  if (skyProbe < -0.15f || higherProbe < -0.15f) {
    return CaveSurfaceClass::Floor;
  }
  return CaveSurfaceClass::Exterior;
}

SandToClaySample evaluateSandToClaySubstrate(
    float u, float v, const CaveSandToClaySettings& settings) {
  constexpr float kSandR = 214.0f, kSandG = 192.0f, kSandB = 148.0f;
  constexpr float kClayR = 158.0f, kClayG = 92.0f, kClayB = 62.0f;

  const float mix = settings.clayOnly ? 1.0f : std::clamp(settings.mixAmount, 0.0f, 1.0f);
  const float randomAmount = settings.clayOnly ? 0.0f : std::clamp(settings.randomAmount, 0.0f, 1.0f);
  float factor = mix;
  if (mix > 0.0f && mix < 1.0f && randomAmount > 0.0f) {
    const float cloud =
        landscaper::noise::fbm2D(u * settings.scale, v * settings.scale, settings.seed, 3) * 0.5f +
        0.5f;
    factor = std::clamp(mix + (cloud - 0.5f) * randomAmount * 1.15f, 0.0f, 1.0f);
  }

  return {
      static_cast<uint8_t>(std::round(kSandR + (kClayR - kSandR) * factor)),
      static_cast<uint8_t>(std::round(kSandG + (kClayG - kSandG) * factor)),
      static_cast<uint8_t>(std::round(kSandB + (kClayB - kSandB) * factor)),
      factor,
  };
}

CaveDerivedMapsResult deriveCaveExportMaps(
    int textureSize,
    const CaveSandToClaySettings& sandToClay,
    const std::vector<CaveColourLayerCpu>& colourLayers,
    const std::vector<float>& displacementDetail,
    float sdfHeightContribution,
    float detailContribution,
    const std::vector<float>& sdf,
    const std::array<int, 3>& sdfDims) {
  const int size = std::max(8, textureSize);
  const size_t count = static_cast<size_t>(size) * size;

  CaveDerivedMapsResult out;
  out.size = size;
  out.albedoRgba.resize(count * 4, 255);
  out.sdfInfluenceGray.resize(count, 0);
  out.detailInfluenceGray.resize(count, 128);
  out.combinedHeightGray.resize(count, 128);
  out.normalRgba.resize(count * 4, 255);
  out.roughnessGray.resize(count, 180);
  out.packedOrmRgba.resize(count * 4, 255);

  std::vector<float> heightFloat(count, 0.0f);
  const int sx = sdfDims[0], sy = sdfDims[1], sz = sdfDims[2];

  for (int py = 0; py < size; ++py) {
    const float v = static_cast<float>(py) / static_cast<float>(std::max(1, size - 1));
    const int iz = std::min(sz - 1, static_cast<int>(std::floor(v * (sz - 1))));
    for (int px = 0; px < size; ++px) {
      const float u = static_cast<float>(px) / static_cast<float>(std::max(1, size - 1));
      const int ix = std::min(sx - 1, static_cast<int>(std::floor(u * (sx - 1))));
      const size_t idx = static_cast<size_t>(py) * size + px;
      const size_t p4 = idx * 4;

      const auto sub = evaluateSandToClaySubstrate(u, v, sandToClay);
      float r = static_cast<float>(sub.r);
      float g = static_cast<float>(sub.g);
      float b = static_cast<float>(sub.b);
      float paintCoverage = 0.0f;

      for (const auto& layer : colourLayers) {
        if (!layer.visible || layer.rgba.size() < count * 4) continue;
        const float sa = (static_cast<float>(layer.rgba[p4 + 3]) / 255.0f) * layer.opacity;
        if (sa <= 1e-4f) continue;
        paintCoverage = std::max(paintCoverage, sa);
        const float lr = static_cast<float>(layer.rgba[p4]);
        const float lg = static_cast<float>(layer.rgba[p4 + 1]);
        const float lb = static_cast<float>(layer.rgba[p4 + 2]);
        const float sr = layer.multiplyBlend ? (r * lr) / 255.0f : lr;
        const float sg = layer.multiplyBlend ? (g * lg) / 255.0f : lg;
        const float sb = layer.multiplyBlend ? (b * lb) / 255.0f : lb;
        r = r * (1.0f - sa) + sr * sa;
        g = g * (1.0f - sa) + sg * sa;
        b = b * (1.0f - sa) + sb * sa;
      }

      out.albedoRgba[p4] = static_cast<uint8_t>(std::round(std::clamp(r, 0.0f, 255.0f)));
      out.albedoRgba[p4 + 1] = static_cast<uint8_t>(std::round(std::clamp(g, 0.0f, 255.0f)));
      out.albedoRgba[p4 + 2] = static_cast<uint8_t>(std::round(std::clamp(b, 0.0f, 255.0f)));
      out.albedoRgba[p4 + 3] = 255;

      float strongestSdfNorm = 0.0f;
      if (!sdf.empty()) {
        for (int iy = sy - 1; iy >= 0; --iy) {
          const float sVal = sdf[(static_cast<size_t>(iz) * sy + iy) * sx + ix];
          if (sVal <= 0.0f) {
            strongestSdfNorm = static_cast<float>(iy) / static_cast<float>(std::max(1, sy - 1));
            break;
          }
        }
      }
      out.sdfInfluenceGray[idx] = static_cast<uint8_t>(std::round(strongestSdfNorm * 255.0f));

      const float rawDet = idx < displacementDetail.size() ? displacementDetail[idx] : 0.0f;
      const float detVal = std::clamp(rawDet, -1.0f, 1.0f);
      out.detailInfluenceGray[idx] =
          static_cast<uint8_t>(std::round((detVal * 0.5f + 0.5f) * 255.0f));

      const float combined = std::clamp(
          0.35f + (strongestSdfNorm - 0.35f) * sdfHeightContribution + detVal * 0.45f * detailContribution,
          0.0f,
          1.0f);
      heightFloat[idx] = combined;
      out.combinedHeightGray[idx] = static_cast<uint8_t>(std::round(combined * 255.0f));

      const float lum = (0.299f * r + 0.587f * g + 0.114f * b) / 255.0f;
      const float infl = std::max(0.15f, 0.35f + paintCoverage * 0.65f + std::abs(detVal) * 0.35f);
      const float rough = std::clamp(0.88f - lum * 0.32f * infl, 0.12f, 0.95f);
      const float spec = std::clamp((1.0f - rough) * 0.75f + lum * 0.15f, 0.08f, 0.85f);
      const float metal = std::clamp(std::max(0.0f, lum - 0.55f) * paintCoverage * 0.6f, 0.0f, 0.35f);

      out.roughnessGray[idx] = static_cast<uint8_t>(std::round(rough * 255.0f));
      out.packedOrmRgba[p4] =
          static_cast<uint8_t>(std::round((1.0f - std::max(0.0f, -detVal) * 0.4f) * 255.0f));
      out.packedOrmRgba[p4 + 1] = out.roughnessGray[idx];
      out.packedOrmRgba[p4 + 2] = static_cast<uint8_t>(std::round(metal * 255.0f));
      out.packedOrmRgba[p4 + 3] = static_cast<uint8_t>(std::round(spec * 255.0f));
    }
  }

  for (int py = 0; py < size; ++py) {
    const int ym = std::max(0, py - 1);
    const int yp = std::min(size - 1, py + 1);
    for (int px = 0; px < size; ++px) {
      const int xm = std::max(0, px - 1);
      const int xp = std::min(size - 1, px + 1);
      const float dx = (heightFloat[static_cast<size_t>(py) * size + xp] -
                        heightFloat[static_cast<size_t>(py) * size + xm]) *
                       5.0f;
      const float dy = (heightFloat[static_cast<size_t>(yp) * size + px] -
                        heightFloat[static_cast<size_t>(ym) * size + px]) *
                       5.0f;
      const float nx = -dx;
      const float ny = -dy;
      const float nz = 1.0f;
      const float len = std::max(1e-5f, std::sqrt(nx * nx + ny * ny + nz * nz));
      const size_t p4 = (static_cast<size_t>(py) * size + px) * 4;
      out.normalRgba[p4] = static_cast<uint8_t>(std::round(((nx / len) * 0.5f + 0.5f) * 255.0f));
      out.normalRgba[p4 + 1] =
          static_cast<uint8_t>(std::round(((ny / len) * 0.5f + 0.5f) * 255.0f));
      out.normalRgba[p4 + 2] =
          static_cast<uint8_t>(std::round(((nz / len) * 0.5f + 0.5f) * 255.0f));
      out.normalRgba[p4 + 3] = 255;
    }
  }

  return out;
}

}  // namespace landscaper::volume
