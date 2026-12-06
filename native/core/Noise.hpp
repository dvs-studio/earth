#pragma once

#include <cmath>
#include <cstdint>

namespace landscaper::noise {

inline float hash2(int32_t x, int32_t z, uint32_t seed) {
  uint32_t h = static_cast<uint32_t>(x) * 374761393u +
               static_cast<uint32_t>(z) * 668265263u + seed * 1442695041u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h ^= (h >> 16);
  return static_cast<float>(h & 0x00ffffffu) / static_cast<float>(0x01000000u);
}

inline float valueNoise2D(float x, float z, uint32_t seed) {
  const int32_t ix = static_cast<int32_t>(std::floor(x));
  const int32_t iz = static_cast<int32_t>(std::floor(z));
  const float fx = x - static_cast<float>(ix);
  const float fz = z - static_cast<float>(iz);
  const float u = fx * fx * (3.0f - 2.0f * fx);
  const float v = fz * fz * (3.0f - 2.0f * fz);

  const float a = hash2(ix, iz, seed);
  const float b = hash2(ix + 1, iz, seed);
  const float c = hash2(ix, iz + 1, seed);
  const float d = hash2(ix + 1, iz + 1, seed);

  const float x0 = a + (b - a) * u;
  const float x1 = c + (d - c) * u;
  return (x0 + (x1 - x0) * v) * 2.0f - 1.0f;
}

inline float fbm2D(float x, float z, uint32_t seed, int octaves = 4) {
  float sum = 0.0f;
  float amp = 0.5f;
  float freq = 1.0f;
  float norm = 0.0f;
  for (int i = 0; i < octaves; ++i) {
    sum += amp * valueNoise2D(x * freq, z * freq, seed + static_cast<uint32_t>(i * 97));
    norm += amp;
    amp *= 0.5f;
    freq *= 2.02f;
  }
  return norm > 0.0f ? (sum / norm) : 0.0f;
}

inline float ridgedFbm2D(float x, float z, uint32_t seed, int octaves = 5) {
  float sum = 0.0f;
  float amp = 0.5f;
  float freq = 1.0f;
  float norm = 0.0f;
  for (int i = 0; i < octaves; ++i) {
    const float n = 1.0f - std::abs(valueNoise2D(x * freq, z * freq, seed + static_cast<uint32_t>(i * 131)));
    sum += amp * n * n;
    norm += amp;
    amp *= 0.5f;
    freq *= 2.05f;
  }
  return norm > 0.0f ? (sum / norm) : 0.0f;
}

class DeterministicRng {
 public:
  explicit DeterministicRng(uint32_t seed) : state_(seed) {}
  float nextFloat() {
    state_ += 0x6D2B79F5u;
    uint32_t t = state_;
    t = (t ^ (t >> 15)) * (t | 1u);
    t ^= t + (t ^ (t >> 7)) * (t | 61u);
    return static_cast<float>(t ^ (t >> 14)) / 4294967296.0f;
  }

 private:
  uint32_t state_;
};

}  // namespace landscaper::noise
