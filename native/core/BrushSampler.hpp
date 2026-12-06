#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>

namespace landscaper::core {

enum class MaskPatternMode { Stamp, Tile };

struct MaskImageBuffer {
  int width = 0;
  int height = 0;
  std::vector<float> data;  // normalized [0..1] row-major
};

struct BrushMaskSettings {
  bool enabled = false;
  MaskPatternMode mode = MaskPatternMode::Stamp;
  float rotationDeg = 0.0f;
  float repeat = 2.0f;
  bool invert = false;
  float influence = 1.0f;
};

inline float sampleBrushMask(const MaskImageBuffer* buf,
                             const BrushMaskSettings& mask,
                             float wx,
                             float wz,
                             float centerX,
                             float centerZ,
                             float radius,
                             float strokeOriginX,
                             float strokeOriginZ) {
  if (!mask.enabled || !buf || buf->width <= 0 || buf->height <= 0 ||
      buf->data.size() < static_cast<size_t>(buf->width) * static_cast<size_t>(buf->height)) {
    return 1.0f;
  }

  constexpr float kPi = 3.14159265358979323846f;
  const float rad = mask.rotationDeg * kPi / 180.0f;
  const float cosR = std::cos(rad);
  const float sinR = std::sin(rad);

  float u = 0.0f;
  float v = 0.0f;

  if (mask.mode == MaskPatternMode::Stamp) {
    const float safeR = std::max(0.1f, radius);
    const float dx = (wx - centerX) / safeR;
    const float dz = (wz - centerZ) / safeR;
    const float rx = dx * cosR - dz * sinR;
    const float rz = dx * sinR + dz * cosR;
    u = rx * 0.5f + 0.5f;
    v = rz * 0.5f + 0.5f;
    if (u < 0.0f || u > 1.0f || v < 0.0f || v > 1.0f) return 0.0f;
  } else {
    const float tileScale = std::max(0.25f, mask.repeat) / std::max(2.0f, radius * 2.0f);
    const float dx = (wx - strokeOriginX) * tileScale;
    const float dz = (wz - strokeOriginZ) * tileScale;
    const float rx = dx * cosR - dz * sinR;
    const float rz = dx * sinR + dz * cosR;
    u = rx - std::floor(rx);
    v = rz - std::floor(rz);
  }

  const float fx = u * static_cast<float>(buf->width - 1);
  const float fy = v * static_cast<float>(buf->height - 1);
  const int ix = static_cast<int>(std::floor(fx));
  const int iy = static_cast<int>(std::floor(fy));
  const int ix1 = std::min(buf->width - 1, ix + 1);
  const int iy1 = std::min(buf->height - 1, iy + 1);
  const float tx = fx - static_cast<float>(ix);
  const float ty = fy - static_cast<float>(iy);

  const float s00 = buf->data[static_cast<size_t>(iy) * buf->width + ix];
  const float s10 = buf->data[static_cast<size_t>(iy) * buf->width + ix1];
  const float s01 = buf->data[static_cast<size_t>(iy1) * buf->width + ix];
  const float s11 = buf->data[static_cast<size_t>(iy1) * buf->width + ix1];
  const float sx0 = s00 + (s10 - s00) * tx;
  const float sx1 = s01 + (s11 - s01) * tx;
  float alpha = sx0 + (sx1 - sx0) * ty;

  if (mask.invert) alpha = 1.0f - alpha;
  return 1.0f - mask.influence + alpha * mask.influence;
}

}  // namespace landscaper::core
