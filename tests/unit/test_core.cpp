#include <cassert>
#include <cmath>
#include <cstring>
#include <iostream>
#include <string>
#include <unordered_map>
#include <vector>

#include "assets/AssetManifest.hpp"
#include "core/BrushSampler.hpp"
#include "core/Png16Writer.hpp"
#include "core/TerrainDocument.hpp"
#include "core/TextureMixer.hpp"
#include "ui/ToolDescriptors.hpp"
#include "volume/SurfaceNets.hpp"

using namespace landscaper;

namespace {

int gFailures = 0;

void check(bool cond, const std::string& msg) {
  if (!cond) {
    std::cerr << "[FAIL] " << msg << "\n";
    ++gFailures;
  }
}

void testTerrainDocumentAndUndoRedo() {
  core::TerrainDocument doc(core::TerrainPreset::Alpine);
  check(doc.heights().size() == static_cast<size_t>(core::kGridSize) * core::kGridSize,
        "Heightfield sample count matches 129x129");
  check(doc.chunks().size() == 16, "Terrain chunks count equals 4x4 tiles");

  float minY = 1e9f;
  float maxY = -1e9f;
  for (float h : doc.heights()) {
    check(std::isfinite(h), "Alpine height sample is finite");
    minY = std::min(minY, h);
    maxY = std::max(maxY, h);
  }
  check(maxY > minY + 5.0f, "Alpine preset produces meaningful relief");

  const float beforeCenter = doc.sampleHeightBilinear(0.0f, 0.0f);
  core::BrushSettings brush{};
  brush.radius = 6.0f;
  brush.strength = 0.6f;

  std::unordered_map<uint32_t, float> touched;
  const auto dirty = doc.applyHeightBrushSegment(
      core::TerrainTool::Raise, 0.0f, 0.0f, 0.0f, 0.0f, brush, nullptr, &touched);
  check(!dirty.empty(), "Raise brush marks affected chunks dirty");
  doc.commitHeightStroke("Raise Test", touched);
  const float afterCenter = doc.sampleHeightBilinear(0.0f, 0.0f);
  check(afterCenter > beforeCenter + 0.1f, "Raise brush increases elevation");

  check(doc.undo(), "Undo restores height brush");
  const float afterUndo = doc.sampleHeightBilinear(0.0f, 0.0f);
  check(std::abs(afterUndo - beforeCenter) < 1e-4f, "Undo exactly restores center height");

  check(doc.redo(), "Redo reapplies height brush");
  const float afterRedo = doc.sampleHeightBilinear(0.0f, 0.0f);
  check(std::abs(afterRedo - afterCenter) < 1e-4f, "Redo exactly restores brushed height");
}

void testBrushMaskSamplerAndConstraints() {
  // 4x4 radial bullseye mask: high center, zero border
  core::MaskImageBuffer maskBuf;
  maskBuf.width = 4;
  maskBuf.height = 4;
  maskBuf.data = {
      0.0f, 0.0f, 0.0f, 0.0f,
      0.0f, 1.0f, 1.0f, 0.0f,
      0.0f, 1.0f, 1.0f, 0.0f,
      0.0f, 0.0f, 0.0f, 0.0f,
  };

  core::BrushMaskSettings settings;
  settings.enabled = true;
  settings.mode = core::MaskPatternMode::Stamp;
  settings.influence = 1.0f;

  const float centerAlpha = core::sampleBrushMask(&maskBuf, settings, 0.0f, 0.0f, 0.0f, 0.0f, 4.0f, 0.0f, 0.0f);
  const float outerAlpha = core::sampleBrushMask(&maskBuf, settings, 3.8f, 3.8f, 0.0f, 0.0f, 4.0f, 0.0f, 0.0f);
  check(centerAlpha > 0.9f, "Stamp mask yields full alpha at center");
  check(outerAlpha < 0.15f, "Stamp mask attenuates near border");

  settings.invert = true;
  const float invertedCenter = core::sampleBrushMask(&maskBuf, settings, 0.0f, 0.0f, 0.0f, 0.0f, 4.0f, 0.0f, 0.0f);
  check(invertedCenter < 0.1f, "Inverted mask flips center alpha");

  // Tile repeat continuity across distant stroke coordinate
  settings.invert = false;
  settings.mode = core::MaskPatternMode::Tile;
  settings.repeat = 2.0f;
  const float tileA = core::sampleBrushMask(&maskBuf, settings, 0.0f, 0.0f, 0.0f, 0.0f, 4.0f, 0.0f, 0.0f);
  const float tileB = core::sampleBrushMask(&maskBuf, settings, 4.0f, 4.0f, 0.0f, 0.0f, 4.0f, 0.0f, 0.0f);
  check(std::abs(tileA - tileB) < 1e-4f, "Repeating tile mask wraps cleanly across tile period");

  // Slope/Height constraint filter check
  core::TerrainDocument doc(core::TerrainPreset::Flat);
  core::BrushSettings constrained;
  constrained.radius = 6.0f;
  constrained.strength = 0.8f;
  constrained.constraints.enabled = true;
  constrained.constraints.minHeight = 10.0f;  // Flat terrain sits at y = 2.0
  constrained.constraints.maxHeight = 20.0f;
  const auto constrainedTiles = doc.applyHeightBrushSegment(
      core::TerrainTool::Raise, 0.0f, 0.0f, 0.0f, 0.0f, constrained);
  check(constrainedTiles.empty(), "Height constraint blocks brush outside [minHeight, maxHeight]");
}

void testTextureMixerParity() {
  const auto layers = materials::createDefaultMixerLayers();
  check(layers.size() == 4, "Default TextureMixer initializes 4 biome layers");

  std::unordered_map<std::string, materials::RgbColor> palette{
      {"moss-lichen", {0.20f, 0.48f, 0.18f}},
      {"alpine-rock", {0.42f, 0.43f, 0.46f}},
      {"sandstone", {0.76f, 0.65f, 0.45f}},
      {"granite", {0.88f, 0.90f, 0.93f}},
  };

  materials::MixerEvalInput grassIn;
  grassIn.wx = 4.0f;
  grassIn.wy = 5.0f;
  grassIn.wz = -3.0f;
  grassIn.weights = {0.75f, 0.0f, 0.25f, 0.0f};
  const auto outGrass = materials::evaluateCpuTextureMixer(layers, grassIn, palette);
  check(outGrass.g > outGrass.r && outGrass.g > outGrass.b, "Dominant grass weight outputs green-dominant albedo");

  auto soloLayers = layers;
  soloLayers[2].solo = true;  // sandstone
  const auto outSolo = materials::evaluateCpuTextureMixer(soloLayers, grassIn, palette);
  check(outSolo.r > outSolo.b && outSolo.r > outSolo.g, "Solo mixer layer overrides non-solo weights cleanly");
}

void testSurfaceNetsAndPng16() {
  core::TerrainDocument doc(core::TerrainPreset::Flat);
  core::BrushSettings b;
  std::unordered_map<uint32_t, float> sdfTouched;
  const bool changed = doc.applyVolumetricBrush(
      core::VolumetricTool::AddSolid, {0.0f, 4.0f, 0.0f}, 4.5f, 1.0f, b, nullptr, &sdfTouched);
  check(changed, "Volumetric AddSolid modifies SDF voxels");

  const auto mesh = volume::buildSurfaceNetsMesh(doc.sdf(), core::kSdfDims, core::kSdfOrigin, core::kSdfVoxelSize);
  check(mesh.triangleCount > 20, "SurfaceNets extracts non-empty triangle mesh from SDF sphere");
  for (float p : mesh.positions) {
    check(std::isfinite(p), "SurfaceNets vertex position is finite");
  }

  // Test 16-bit grayscale PNG encoding & height array baking
  std::vector<float> relief(16 * 16, 1.0f);
  doc.bakeHeightArray(relief, 16, 16, 2.0f);
  const float raisedFlat = doc.sampleHeightBilinear(0.0f, 0.0f);
  check(std::abs(raisedFlat - 3.0f) < 1e-4f, "bakeHeightArray applies (1.0 - 0.5)*2.0 = +1.0 m delta");

  const auto png = io::encodeHeightmap16BitPng(doc.heights().data(), core::kGridSize, core::kGridSize);
  check(png.bytes.size() > 1000, "16-bit PNG encoder produces populated byte stream");
  const uint8_t sig[8] = {137, 80, 78, 71, 13, 10, 26, 10};
  check(std::memcmp(png.bytes.data(), sig, 8) == 0, "PNG starts with valid 8-byte signature");
  // IHDR starts at byte 8 (len 4) + 4 ("IHDR") -> payload at byte 16
  check(png.bytes[12] == 'I' && png.bytes[13] == 'H' && png.bytes[14] == 'D' && png.bytes[15] == 'R',
        "First PNG chunk is IHDR");
  check(png.bytes[24] == 16 && png.bytes[25] == 0, "PNG IHDR specifies bitDepth=16 grayscale colorType=0");
}

void testToolDescriptorsAndManifest(const std::string& assetsDir) {
  check(ui::getToolDescriptors().size() >= 15, "ToolDescriptors contains full workspace tool registry");
  check(ui::findToolDescriptor("raise") != nullptr, "Find raise tool descriptor");
  check(ui::findToolDescriptor("paint-scatter") != nullptr, "Find paint-scatter tool descriptor");

  if (!assetsDir.empty()) {
    assets::AssetManifest manifest;
    const std::string manifestPath = assetsDir + "/asset-manifest.json";
    check(assets::AssetManifest::loadFromFile(manifestPath, manifest),
          "Loaded asset-manifest.json from " + manifestPath);
    check(manifest.schemaVersion == 2, "Asset manifest schemaVersion == 2");
    check(manifest.textures.size() == 8, "Manifest lists 8 PBR texture sets");
    check(manifest.brushMasks.size() == 12, "Manifest lists 12 brush masks");
    check(manifest.brushTiles.size() == 8, "Manifest lists 8 brush tiles");
    check(manifest.heightMaps.size() == 4, "Manifest lists 4 height maps");
  }
}

}  // namespace

int main(int argc, char** argv) {
  std::string assetsDir;
  for (int i = 1; i + 1 < argc; ++i) {
    if (std::string(argv[i]) == "--assets") {
      assetsDir = argv[i + 1];
    }
  }

  testTerrainDocumentAndUndoRedo();
  testBrushMaskSamplerAndConstraints();
  testTextureMixerParity();
  testSurfaceNetsAndPng16();
  testToolDescriptorsAndManifest(assetsDir);

  if (gFailures > 0) {
    std::cerr << gFailures << " test(s) FAILED.\n";
    return 1;
  }
  std::cout << "All landscaper_tests checks passed.\n";
  return 0;
}
