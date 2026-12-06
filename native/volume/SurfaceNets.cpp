#include "SurfaceNets.hpp"

#include <algorithm>
#include <cmath>

namespace landscaper::volume {
namespace {

constexpr int kCubeEdges[12][2] = {
    {0, 1}, {2, 3}, {4, 5}, {6, 7},
    {0, 2}, {1, 3}, {4, 6}, {5, 7},
    {0, 4}, {1, 5}, {2, 6}, {3, 7},
};

constexpr int kCornerOffsets[8][3] = {
    {0, 0, 0}, {1, 0, 0}, {0, 1, 0}, {1, 1, 0},
    {0, 0, 1}, {1, 0, 1}, {0, 1, 1}, {1, 1, 1},
};

}  // namespace

SurfaceNetsMeshData buildSurfaceNetsMesh(
    const std::vector<float>& sdf,
    std::array<int, 3> dims,
    std::array<float, 3> origin,
    float voxelSize) {
  SurfaceNetsMeshData mesh;
  const int nx = dims[0];
  const int ny = dims[1];
  const int nz = dims[2];
  if (nx < 3 || ny < 3 || nz < 3 || sdf.size() < static_cast<size_t>(nx) * ny * nz) {
    return mesh;
  }

  const int cxMax = nx - 1;
  const int cyMax = ny - 1;
  const int czMax = nz - 1;

  const auto idx = [nx, ny](int x, int y, int z) -> size_t {
    return static_cast<size_t>((z * ny + y) * nx + x);
  };
  const auto cellId = [cxMax, cyMax](int x, int y, int z) -> size_t {
    return static_cast<size_t>((z * cyMax + y) * cxMax + x);
  };

  std::vector<int32_t> cellVertexMap(static_cast<size_t>(cxMax) * cyMax * czMax, -1);

  const auto sampleGradient = [&](float wx, float wy, float wz) -> std::array<float, 3> {
    const float gx = (wx - origin[0]) / voxelSize;
    const float gy = (wy - origin[1]) / voxelSize;
    const float gz = (wz - origin[2]) / voxelSize;
    const int ix = std::clamp(static_cast<int>(std::llround(gx)), 1, nx - 2);
    const int iy = std::clamp(static_cast<int>(std::llround(gy)), 1, ny - 2);
    const int iz = std::clamp(static_cast<int>(std::llround(gz)), 1, nz - 2);
    const float dx = sdf[idx(ix + 1, iy, iz)] - sdf[idx(ix - 1, iy, iz)];
    const float dy = sdf[idx(ix, iy + 1, iz)] - sdf[idx(ix, iy - 1, iz)];
    const float dz = sdf[idx(ix, iy, iz + 1)] - sdf[idx(ix, iy, iz - 1)];
    const float len = std::max(1e-6f, std::sqrt(dx * dx + dy * dy + dz * dz));
    return {dx / len, dy / len, dz / len};
  };

  float corners[8] = {};
  for (int z = 0; z < czMax; ++z) {
    for (int y = 0; y < cyMax; ++y) {
      for (int x = 0; x < cxMax; ++x) {
        uint32_t mask = 0;
        for (int c = 0; c < 8; ++c) {
          const float val = sdf[idx(x + kCornerOffsets[c][0], y + kCornerOffsets[c][1], z + kCornerOffsets[c][2])];
          corners[c] = val;
          if (val < 0.0f) mask |= (1u << c);
        }
        if (mask == 0 || mask == 255) continue;

        float sumX = 0.0f;
        float sumY = 0.0f;
        float sumZ = 0.0f;
        int crossings = 0;

        for (int e = 0; e < 12; ++e) {
          const int a = kCubeEdges[e][0];
          const int b = kCubeEdges[e][1];
          const float va = corners[a];
          const float vb = corners[b];
          if ((va < 0.0f) == (vb < 0.0f)) continue;
          const float denom = va - vb;
          const float t = std::abs(denom) > 1e-6f ? (va / denom) : 0.5f;
          const float ct = std::clamp(t, 0.02f, 0.98f);
          sumX += static_cast<float>(kCornerOffsets[a][0]) +
                  static_cast<float>(kCornerOffsets[b][0] - kCornerOffsets[a][0]) * ct;
          sumY += static_cast<float>(kCornerOffsets[a][1]) +
                  static_cast<float>(kCornerOffsets[b][1] - kCornerOffsets[a][1]) * ct;
          sumZ += static_cast<float>(kCornerOffsets[a][2]) +
                  static_cast<float>(kCornerOffsets[b][2] - kCornerOffsets[a][2]) * ct;
          ++crossings;
        }

        if (crossings == 0) continue;

        const float vx = origin[0] + (static_cast<float>(x) + sumX / static_cast<float>(crossings)) * voxelSize;
        const float vy = origin[1] + (static_cast<float>(y) + sumY / static_cast<float>(crossings)) * voxelSize;
        const float vz = origin[2] + (static_cast<float>(z) + sumZ / static_cast<float>(crossings)) * voxelSize;
        const auto grad = sampleGradient(vx, vy, vz);

        const int32_t vertIndex = static_cast<int32_t>(mesh.positions.size() / 3);
        cellVertexMap[cellId(x, y, z)] = vertIndex;
        mesh.positions.push_back(vx);
        mesh.positions.push_back(vy);
        mesh.positions.push_back(vz);
        mesh.normals.push_back(grad[0]);
        mesh.normals.push_back(grad[1]);
        mesh.normals.push_back(grad[2]);
      }
    }
  }

  const auto pushQuad = [&](int32_t a, int32_t b, int32_t c, int32_t d, bool flip) {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const uint32_t ua = static_cast<uint32_t>(a);
    const uint32_t ub = static_cast<uint32_t>(b);
    const uint32_t uc = static_cast<uint32_t>(c);
    const uint32_t ud = static_cast<uint32_t>(d);
    if (flip) {
      mesh.indices.insert(mesh.indices.end(), {ua, ub, uc, ua, uc, ud});
    } else {
      mesh.indices.insert(mesh.indices.end(), {ua, uc, ub, ua, ud, uc});
    }
  };

  for (int z = 1; z < czMax; ++z) {
    for (int y = 1; y < cyMax; ++y) {
      for (int x = 1; x < cxMax; ++x) {
        const bool s0 = sdf[idx(x, y, z)] < 0.0f;

        if (x < cxMax) {
          const bool s1 = sdf[idx(x + 1, y, z)] < 0.0f;
          if (s0 != s1) {
            pushQuad(
                cellVertexMap[cellId(x, y - 1, z - 1)],
                cellVertexMap[cellId(x, y, z - 1)],
                cellVertexMap[cellId(x, y, z)],
                cellVertexMap[cellId(x, y - 1, z)],
                s0);
          }
        }
        if (y < cyMax) {
          const bool s1 = sdf[idx(x, y + 1, z)] < 0.0f;
          if (s0 != s1) {
            pushQuad(
                cellVertexMap[cellId(x - 1, y, z - 1)],
                cellVertexMap[cellId(x - 1, y, z)],
                cellVertexMap[cellId(x, y, z)],
                cellVertexMap[cellId(x, y, z - 1)],
                s0);
          }
        }
        if (z < czMax) {
          const bool s1 = sdf[idx(x, y, z + 1)] < 0.0f;
          if (s0 != s1) {
            pushQuad(
                cellVertexMap[cellId(x - 1, y - 1, z)],
                cellVertexMap[cellId(x, y - 1, z)],
                cellVertexMap[cellId(x, y, z)],
                cellVertexMap[cellId(x - 1, y, z)],
                s0);
          }
        }
      }
    }
  }

  mesh.triangleCount = static_cast<uint32_t>(mesh.indices.size() / 3);
  return mesh;
}

}  // namespace landscaper::volume
