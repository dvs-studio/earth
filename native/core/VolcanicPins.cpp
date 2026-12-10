#include "core/VolcanicPins.hpp"

#include <algorithm>
#include <cmath>
#include "volume/CaveAndTunnel.hpp"

namespace landscaper::core {
namespace {

constexpr float kPi = 3.14159265358979323846f;

struct Mulberry32 {
  uint32_t state;
  explicit Mulberry32(uint32_t s) : state(s == 0 ? 1u : s) {}
  float next() {
    state += 0x6D2B79F5u;
    uint32_t t = state;
    t = (t ^ (t >> 15)) * (t | 1u);
    t ^= t + (t ^ (t >> 7)) * (t | 61u);
    return static_cast<float>(t ^ (t >> 14)) / 4294967296.0f;
  }
};

float hash2d(int ix, int iy, uint32_t seed) {
  uint32_t h = static_cast<uint32_t>(ix) * 374761393u +
               static_cast<uint32_t>(iy) * 668265263u + seed * 1442695041u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return static_cast<float>((h ^ (h >> 16)) & 0xffffu) / 65535.0f;
}

float valueNoise2D(float x, float y, uint32_t seed) {
  const int ix = static_cast<int>(std::floor(x));
  const int iy = static_cast<int>(std::floor(y));
  const float fx = x - static_cast<float>(ix);
  const float fy = y - static_cast<float>(iy);
  const float ux = fx * fx * (3.0f - 2.0f * fx);
  const float uy = fy * fy * (3.0f - 2.0f * fy);
  const float a = hash2d(ix, iy, seed);
  const float b = hash2d(ix + 1, iy, seed);
  const float c = hash2d(ix, iy + 1, seed);
  const float d = hash2d(ix + 1, iy + 1, seed);
  return ((a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy) * 2.0f - 1.0f;
}

float fbm2DLocal(float x, float y, uint32_t seed, int octaves = 3) {
  float sum = 0.0f;
  float amp = 0.5f;
  float freq = 1.0f;
  for (int i = 0; i < octaves; ++i) {
    sum += valueNoise2D(x * freq, y * freq, seed + static_cast<uint32_t>(i * 97)) * amp;
    freq *= 2.02f;
    amp *= 0.5f;
  }
  return sum;
}

struct TangentFrame {
  Vec3f tangent;
  Vec3f bitangent;
  Vec3f normal;
};

TangentFrame buildTangentFrame(const Vec3f& rawNorm, float rotationDeg) {
  const float nLen = std::max(1e-6f, std::sqrt(rawNorm.x * rawNorm.x + rawNorm.y * rawNorm.y + rawNorm.z * rawNorm.z));
  const Vec3f n{rawNorm.x / nLen, rawNorm.y / nLen, rawNorm.z / nLen};
  const Vec3f ref = std::abs(n.y) > 0.92f ? Vec3f{0.0f, 0.0f, 1.0f} : Vec3f{0.0f, 1.0f, 0.0f};

  float tx = ref.y * n.z - ref.z * n.y;
  float ty = ref.z * n.x - ref.x * n.z;
  float tz = ref.x * n.y - ref.y * n.x;
  const float tLen = std::max(1e-6f, std::sqrt(tx * tx + ty * ty + tz * tz));
  tx /= tLen;
  ty /= tLen;
  tz /= tLen;

  const float bx0 = n.y * tz - n.z * ty;
  const float by0 = n.z * tx - n.x * tz;
  const float bz0 = n.x * ty - n.y * tx;

  const float rad = rotationDeg * kPi / 180.0f;
  const float c = std::cos(rad);
  const float s = std::sin(rad);

  return {
      Vec3f{tx * c + bx0 * s, ty * c + by0 * s, tz * c + bz0 * s},
      Vec3f{bx0 * c - tx * s, by0 * c - ty * s, bz0 * c - tz * s},
      n,
  };
}

}  // namespace

DerivedVentHornitoLayout deriveVentHornitoLayout(uint32_t seed) {
  Mulberry32 rng(seed == 0 ? 4109u : seed);
  const int count = std::clamp(static_cast<int>(std::floor(rng.next() * 3.0f)) + 1, 1, 3);
  const float baseDepth = 0.72f + rng.next() * 1.15f;

  DerivedVentHornitoLayout out;
  out.structureCount = count;
  out.internalSeedDepth = baseDepth;

  for (int i = 0; i < count; ++i) {
    const float angle = (static_cast<float>(i) / static_cast<float>(count)) * 2.0f * kPi + (rng.next() - 0.5f) * 0.8f;
    const float dist = (i == 0 && count == 1) ? 0.0f : (1.05f + rng.next() * 1.45f);
    const float outerRadius = (i == 0 ? 1.55f : 1.05f) + rng.next() * 0.75f;
    const float throatRadius = outerRadius * (0.24f + rng.next() * 0.14f);
    const float height = (i == 0 ? 1.45f : 0.95f) + rng.next() * 1.35f;
    const float depth = baseDepth * (i == 0 ? 1.0f : (0.68f + rng.next() * 0.25f));

    VentHornitoStructureSpec spec;
    spec.offsetX = std::cos(angle) * dist;
    spec.offsetZ = std::sin(angle) * dist;
    spec.outerRadius = outerRadius;
    spec.throatRadius = throatRadius;
    spec.height = height;
    spec.internalDepth = depth;
    spec.leanX = (rng.next() - 0.5f) * 0.28f;
    spec.leanZ = (rng.next() - 0.5f) * 0.28f;
    out.structures.push_back(spec);
  }
  return out;
}

VolcanicPinMeshResult buildVolcanicPinMesh(const VolcanicPinSpec& pin) {
  VolcanicPinMeshResult res;
  res.pinType = pin.pinType;
  const float hostBlend = std::clamp(pin.hostBlend, 0.05f, 1.0f);
  const TangentFrame frame = buildTangentFrame(pin.surfaceNormal, pin.rotationDeg);

  auto pushVert = [&](float lx, float ly, float lz, float u, float v, float rC, float gC, float bC) -> uint32_t {
    const uint32_t id = static_cast<uint32_t>(res.positions.size() / 3);
    res.positions.push_back(pin.position.x + frame.tangent.x * lx + frame.normal.x * ly + frame.bitangent.x * lz);
    res.positions.push_back(pin.position.y + frame.tangent.y * lx + frame.normal.y * ly + frame.bitangent.y * lz);
    res.positions.push_back(pin.position.z + frame.tangent.z * lx + frame.normal.z * ly + frame.bitangent.z * lz);
    res.normals.push_back(frame.normal.x);
    res.normals.push_back(frame.normal.y);
    res.normals.push_back(frame.normal.z);
    res.uvs.push_back(u);
    res.uvs.push_back(v);
    res.colors.push_back(rC);
    res.colors.push_back(gC);
    res.colors.push_back(bC);
    return id;
  };

  if (pin.pinType == VolcanicPinType::VentHornito) {
    const auto layout = deriveVentHornitoLayout(pin.seed);
    res.structureCount = layout.structureCount;
    res.internalSeedDepth = layout.internalSeedDepth;

    constexpr int kRadSegs = 22;
    constexpr int kRings = 6;
    for (size_t sIdx = 0; sIdx < layout.structures.size(); ++sIdx) {
      const auto& spec = layout.structures[sIdx];
      const uint32_t seedOff = pin.seed + static_cast<uint32_t>(sIdx * 131);
      const float skirtFactor = 1.0f + hostBlend * 0.55f;
      std::vector<std::vector<uint32_t>> ringGrid(kRings);

      for (int r = 0; r < kRings; ++r) {
        ringGrid[r].reserve(kRadSegs + 1);
        for (int a = 0; a <= kRadSegs; ++a) {
          const float theta = (static_cast<float>(a) / kRadSegs) * 2.0f * kPi;
          const float nVal = fbm2DLocal(std::cos(theta) * 1.7f + static_cast<float>(sIdx) * 3.1f, std::sin(theta) * 1.7f, seedOff, 2);
          const float crag = 1.0f + nVal * 0.22f;
          const auto clay = volume::evaluateSandToClaySubstrate(
              static_cast<float>(a) / kRadSegs, static_cast<float>(r) / (kRings - 1), {1.0f, 0.42f, seedOff, 4.5f});
          float rC = static_cast<float>(clay.r) / 255.0f;
          float gC = static_cast<float>(clay.g) / 255.0f;
          float bC = static_cast<float>(clay.b) / 255.0f;

          float rad = spec.throatRadius;
          float yL = -spec.internalDepth;
          float leanM = 1.0f;

          if (r == 0) {
            rad = spec.throatRadius * 0.18f;
            yL = -spec.internalDepth;
            rC *= 0.28f; gC *= 0.24f; bC *= 0.22f;
          } else if (r == 1) {
            rad = spec.throatRadius * 0.78f * crag;
            yL = spec.height * 0.42f - spec.internalDepth * 0.35f;
            rC *= 0.42f; gC *= 0.36f; bC *= 0.32f;
          } else if (r == 2) {
            rad = spec.throatRadius * 1.15f * crag;
            yL = spec.height + nVal * 0.16f;
            rC *= 0.85f; gC *= 0.78f; bC *= 0.72f;
          } else if (r == 3) {
            rad = (spec.throatRadius + (spec.outerRadius - spec.throatRadius) * 0.45f) * crag;
            yL = spec.height * 0.55f + nVal * 0.12f;
            leanM = 0.55f;
          } else if (r == 4) {
            rad = spec.outerRadius * crag;
            yL = 0.08f * (1.0f - hostBlend * 0.5f);
            leanM = 0.15f;
          } else {
            rad = spec.outerRadius * skirtFactor * crag;
            yL = -0.14f - hostBlend * 0.22f;
            leanM = 0.0f;
          }

          ringGrid[r].push_back(pushVert(
              spec.offsetX + spec.leanX * leanM + std::cos(theta) * rad,
              yL,
              spec.offsetZ + spec.leanZ * leanM + std::sin(theta) * rad,
              static_cast<float>(a) / kRadSegs,
              static_cast<float>(r) / (kRings - 1),
              rC, gC, bC));
        }
      }

      for (int r = 0; r < kRings - 1; ++r) {
        for (int a = 0; a < kRadSegs; ++a) {
          const uint32_t p00 = ringGrid[r][a];
          const uint32_t p10 = ringGrid[r][a + 1];
          const uint32_t p01 = ringGrid[r + 1][a];
          const uint32_t p11 = ringGrid[r + 1][a + 1];
          res.indices.push_back(p00); res.indices.push_back(p01); res.indices.push_back(p10);
          res.indices.push_back(p10); res.indices.push_back(p01); res.indices.push_back(p11);
        }
      }
    }
  } else {
    res.structureCount = 1;
    const float rimRadius = std::clamp(pin.craterParams.rimRadius, 3.0f, 20.0f);
    const float rimHeight = std::clamp(pin.craterParams.rimHeight, 0.4f, 7.0f);
    const float bowlDepth = std::clamp(pin.craterParams.bowlDepth, 0.5f, 9.0f);
    const float wallSteep = std::clamp(pin.craterParams.wallSteepness, 0.4f, 2.5f);
    const float rimIrreg = std::clamp(pin.craterParams.rimIrregularity, 0.0f, 1.0f);
    const float centralCone = std::clamp(pin.craterParams.centralConeHeight, 0.0f, 2.5f);
    res.internalSeedDepth = bowlDepth;

    constexpr int kRadSegs = 36;
    constexpr int kSteps = 10;
    const float outerExtent = rimRadius * (1.45f + hostBlend * 0.55f);
    std::vector<std::vector<uint32_t>> ringGrid(kSteps + 1);

    for (int r = 0; r <= kSteps; ++r) {
      const float t = static_cast<float>(r) / kSteps;
      const float rad = std::max(0.15f, t * outerExtent);
      ringGrid[r].reserve(kRadSegs + 1);
      for (int a = 0; a <= kRadSegs; ++a) {
        const float theta = (static_cast<float>(a) / kRadSegs) * 2.0f * kPi;
        const float noise = fbm2DLocal(std::cos(theta) * 2.1f, std::sin(theta) * 2.1f + t * 1.4f, pin.seed, 3);
        const float jitterR = rad * (1.0f + noise * 0.16f * rimIrreg);
        const float dNorm = jitterR / rimRadius;

        float yL = 0.0f;
        if (dNorm <= 1.0f) {
          const float bowl = std::pow(dNorm, wallSteep);
          const float cone = centralCone * std::exp(-std::pow(dNorm / 0.24f, 2.0f));
          yL = -bowlDepth * (1.0f - bowl) + rimHeight * std::pow(dNorm, 1.35f) + cone + noise * rimIrreg * 0.35f;
        } else {
          const float outT = std::clamp((dNorm - 1.0f) / ((outerExtent / rimRadius) - 1.0f), 0.0f, 1.0f);
          const float fall = std::pow(1.0f - outT, 1.2f + (1.0f - hostBlend) * 1.4f);
          yL = rimHeight * fall - 0.25f * outT * (0.4f + hostBlend * 0.6f) + noise * rimIrreg * 0.28f * fall;
        }

        const auto clay = volume::evaluateSandToClaySubstrate(
            static_cast<float>(a) / kRadSegs, t, {1.0f, 0.42f, pin.seed + 77u, 4.5f});
        const float shade = dNorm < 0.45f ? 0.55f : 0.88f;
        ringGrid[r].push_back(pushVert(
            std::cos(theta) * jitterR, yL, std::sin(theta) * jitterR,
            static_cast<float>(a) / kRadSegs, t,
            (clay.r / 255.0f) * shade, (clay.g / 255.0f) * shade, (clay.b / 255.0f) * shade));
      }
    }

    for (int r = 0; r < kSteps; ++r) {
      for (int a = 0; a < kRadSegs; ++a) {
        const uint32_t p00 = ringGrid[r][a];
        const uint32_t p10 = ringGrid[r][a + 1];
        const uint32_t p01 = ringGrid[r + 1][a];
        const uint32_t p11 = ringGrid[r + 1][a + 1];
        res.indices.push_back(p00); res.indices.push_back(p01); res.indices.push_back(p10);
        res.indices.push_back(p10); res.indices.push_back(p01); res.indices.push_back(p11);
      }
    }
  }

  res.vertexCount = res.positions.size() / 3;
  res.triangleCount = res.indices.size() / 3;
  return res;
}

}  // namespace landscaper::core
