#pragma once

#include <array>
#include <cstdint>
#include <vector>

namespace landscaper::volume {

struct SurfaceNetsMeshData {
  std::vector<float> positions;
  std::vector<float> normals;
  std::vector<uint32_t> indices;
  uint32_t triangleCount = 0;
};

SurfaceNetsMeshData buildSurfaceNetsMesh(
    const std::vector<float>& sdf,
    std::array<int, 3> dims,
    std::array<float, 3> origin,
    float voxelSize);

}  // namespace landscaper::volume
