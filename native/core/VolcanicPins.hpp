#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace landscaper::core {

enum class VolcanicPinType { VentHornito, Crater };
enum class VolcanicHostDomain { Surface, Cave };

struct Vec3f {
  float x = 0.0f;
  float y = 0.0f;
  float z = 0.0f;
};

struct CraterPinParams {
  float rimRadius = 7.5f;
  float rimHeight = 2.2f;
  float bowlDepth = 3.1f;
  float wallSteepness = 1.25f;
  float rimIrregularity = 0.38f;
  float centralConeHeight = 0.45f;
};

struct VentHornitoStructureSpec {
  float offsetX = 0.0f;
  float offsetZ = 0.0f;
  float outerRadius = 1.5f;
  float throatRadius = 0.45f;
  float height = 1.6f;
  float internalDepth = 0.9f;
  float leanX = 0.0f;
  float leanZ = 0.0f;
};

struct DerivedVentHornitoLayout {
  int structureCount = 1;  // Strictly 1..3
  float internalSeedDepth = 0.9f;
  std::vector<VentHornitoStructureSpec> structures;
};

struct VolcanicPinSpec {
  std::string id;
  std::string name;
  VolcanicPinType pinType = VolcanicPinType::VentHornito;
  VolcanicHostDomain domain = VolcanicHostDomain::Surface;
  std::string ownerId = "surface-terrain";
  Vec3f position{0.0f, 0.0f, 0.0f};
  Vec3f surfaceNormal{0.0f, 1.0f, 0.0f};
  float rotationDeg = 0.0f;
  uint32_t seed = 4109;
  bool seedLocked = false;
  float hostBlend = 0.65f;  // Transition into host Surface/Cave
  CraterPinParams craterParams{};
};

struct VolcanicPinMeshResult {
  std::vector<float> positions;
  std::vector<float> normals;
  std::vector<float> uvs;
  std::vector<float> colors;
  std::vector<uint32_t> indices;
  size_t vertexCount = 0;
  size_t triangleCount = 0;
  int structureCount = 1;
  float internalSeedDepth = 0.0f;
  VolcanicPinType pinType = VolcanicPinType::VentHornito;
};

DerivedVentHornitoLayout deriveVentHornitoLayout(uint32_t seed);
VolcanicPinMeshResult buildVolcanicPinMesh(const VolcanicPinSpec& pin);

}  // namespace landscaper::core
