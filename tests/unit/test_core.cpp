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
#include "core/WaterAndExport.hpp"
#include "ui/ToolDescriptors.hpp"
#include "volume/CaveAndTunnel.hpp"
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

  settings.invert = false;
  settings.mode = core::MaskPatternMode::Tile;
  settings.repeat = 2.0f;
  const float tileA = core::sampleBrushMask(&maskBuf, settings, 0.0f, 0.0f, 0.0f, 0.0f, 4.0f, 0.0f, 0.0f);
  const float tileB = core::sampleBrushMask(&maskBuf, settings, 4.0f, 4.0f, 0.0f, 0.0f, 4.0f, 0.0f, 0.0f);
  check(std::abs(tileA - tileB) < 1e-4f, "Repeating tile mask wraps cleanly across tile period");

  core::TerrainDocument doc(core::TerrainPreset::Flat);
  core::BrushSettings constrained;
  constrained.radius = 6.0f;
  constrained.strength = 0.8f;
  constrained.constraints.enabled = true;
  constrained.constraints.minHeight = 10.0f;
  constrained.constraints.maxHeight = 20.0f;
  const auto constrainedTiles = doc.applyHeightBrushSegment(
      core::TerrainTool::Raise, 0.0f, 0.0f, 0.0f, 0.0f, constrained);
  check(constrainedTiles.empty(), "Height constraint blocks brush outside [minHeight, maxHeight]");
}

void testTextureMixerParity() {
  auto layers = materials::createDefaultMixerLayers();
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
  soloLayers[2].solo = true;
  const auto outSolo = materials::evaluateCpuTextureMixer(soloLayers, grassIn, palette);
  check(outSolo.r > outSolo.b && outSolo.r > outSolo.g, "Solo mixer layer overrides non-solo weights cleanly");

  // Deterministic spatial randomisation + composite material bake parity
  const auto r1 = materials::computeRandomizedSampleCoords(12.5f, -7.25f, layers[0]);
  const auto r2 = materials::computeRandomizedSampleCoords(12.5f, -7.25f, layers[0]);
  check(std::abs(r1.u - r2.u) < 1e-6f && std::abs(r1.colorTint - r2.colorTint) < 1e-6f,
        "Randomized coords are deterministic for same seed");

  layers[0].offsetX = 15.0f;
  layers[0].rotationDeg = 45.0f;
  layers[0].seed = 777;
  const auto r3 = materials::computeRandomizedSampleCoords(12.5f, -7.25f, layers[0]);
  check(std::abs(r3.u - r1.u) > 1e-3f, "Modifying offset/rotation/seed changes randomized UV");

  const auto baked = materials::bakeCompositeMixerMaps(
      layers,
      [](float u, float v) {
        materials::MixerEvalInput s;
        s.wx = (u - 0.5f) * 64.0f;
        s.wz = (v - 0.5f) * 64.0f;
        s.wy = 4.0f + std::sin(u * 6.28f) * 2.0f;
        s.slopeNorm = 0.2f;
        s.weights = {0.7f, 0.2f, 0.1f, 0.0f};
        return s;
      },
      32,
      palette);
  check(baked.resolution == 32 && baked.preservesSourceLayers, "Composite bake preserves source layers");
  check(baked.albedoRgba.size() == 32 * 32 * 4 && baked.normalRgba.size() == 32 * 32 * 4,
        "Composite bake populates RGBA albedo and normal maps");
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

  std::vector<float> relief(16 * 16, 1.0f);
  doc.bakeHeightArray(relief, 16, 16, 2.0f);
  const float raisedFlat = doc.sampleHeightBilinear(0.0f, 0.0f);
  check(std::abs(raisedFlat - 3.0f) < 1e-4f, "bakeHeightArray applies (1.0 - 0.5)*2.0 = +1.0 m delta");

  const auto png = io::encodeHeightmap16BitPng(doc.heights().data(), core::kGridSize, core::kGridSize);
  check(png.bytes.size() > 1000, "16-bit PNG encoder produces populated byte stream");
  const uint8_t sig[8] = {137, 80, 78, 71, 13, 10, 26, 10};
  check(std::memcmp(png.bytes.data(), sig, 8) == 0, "PNG starts with valid 8-byte signature");
  check(png.bytes[12] == 'I' && png.bytes[13] == 'H' && png.bytes[14] == 'D' && png.bytes[15] == 'R',
        "First PNG chunk is IHDR");
  check(png.bytes[24] == 16 && png.bytes[25] == 0, "PNG IHDR specifies bitDepth=16 grayscale colorType=0");
}

void testChunkedSdfCaveAndTunnelParity() {
  // 1. ChunkedSdfVolume sync/export/ghost border
  core::TerrainDocument doc(core::TerrainPreset::Flat);
  core::BrushSettings b;
  doc.applyVolumetricBrush(core::VolumetricTool::AddSolid, {0.0f, 5.0f, 0.0f}, 7.0f, 1.0f, b);

  volume::ChunkedSdfVolume chunked(core::kSdfVoxelSize);
  chunked.syncFromDenseArray(doc.sdf(), core::kSdfDims, core::kSdfOrigin, core::kSdfVoxelSize);
  check(chunked.chunkCount() >= 1 && chunked.dirtyCount() >= 1,
        "ChunkedSdfVolume allocates non-empty SDF blocks");
  const auto ghost = chunked.sampleChunkWithGhostBorder(0, 0, 0);
  check(ghost.size() == 18 * 18 * 18, "Ghost-border chunk extraction returns 18x18x18 halo");

  std::vector<float> denseOut;
  chunked.exportToDenseArray(denseOut, core::kSdfDims, core::kSdfOrigin, core::kSdfVoxelSize);
  check(denseOut.size() == doc.sdf().size(), "ChunkedSdfVolume exports back to dense canonical size");

  // 2. Swept-SDF Cave Tunnel carving
  std::vector<float> solidBlock = doc.sdf();
  volume::TunnelPathSpec tp;
  tp.id = "tunnel-1";
  tp.width = 4.2f;
  tp.height = 3.4f;
  tp.profileShape = volume::TunnelProfileShape::Arched;
  tp.points = {{-8.0f, 4.0f, 0.0f}, {0.0f, 4.0f, 0.0f}, {8.0f, 4.0f, 0.0f}};
  const auto report = volume::applyCaveTunnelToDenseSdf(
      solidBlock, core::kSdfDims, core::kSdfOrigin, core::kSdfVoxelSize, tp);
  check(report.modifiedVoxels > 10 && report.resampledPoints >= 4,
        "Swept-SDF tunnel modifies interior solid voxels");

  // 3. 7-class surface classification (overhang underside vs floor vs exterior)
  auto mockSdfSample = [](float, float wy, float) -> float {
    // Solid slab between y=5..9, void below y=5
    if (wy >= 5.0f && wy <= 9.0f) return -1.5f;
    return 2.0f;
  };
  const auto clsOverhang = volume::classifyCaveSurfacePoint(
      {0.0f, 4.9f, 0.0f}, {0.0f, -0.9f, 0.1f}, mockSdfSample);
  check(clsOverhang == volume::CaveSurfaceClass::Ceiling ||
            clsOverhang == volume::CaveSurfaceClass::OverhangUnderside,
        "Downward-facing normal under solid classifies as ceiling/overhang");

  const auto clsFloor = volume::classifyCaveSurfacePoint(
      {0.0f, 1.0f, 0.0f}, {0.0f, 1.0f, 0.0f}, mockSdfSample);
  check(clsFloor == volume::CaveSurfaceClass::Floor,
        "Upward-facing surface underneath solid roof classifies as floor");

  const auto clsExt = volume::classifyCaveSurfacePoint(
      {0.0f, 12.0f, 0.0f}, {0.0f, 1.0f, 0.0f}, mockSdfSample);
  check(clsExt == volume::CaveSurfaceClass::Exterior,
        "Upward-facing surface with open sky classifies as exterior");

  // 4. Sand-to-Clay exact endpoints & Cave derived export maps
  const auto pureSand = volume::evaluateSandToClaySubstrate(0.25f, 0.5f, {0.0f, 0.6f, 42, 4.5f});
  check(pureSand.r == 214 && pureSand.g == 192 && pureSand.b == 148,
        "Sand-to-Clay 0.0 yields exact pure sand RGB");
  const auto pureClay = volume::evaluateSandToClaySubstrate(0.25f, 0.5f, {1.0f, 0.6f, 42, 4.5f});
  check(pureClay.r == 158 && pureClay.g == 92 && pureClay.b == 62,
        "Sand-to-Clay 1.0 yields exact pure clay RGB");

  std::vector<volume::CaveColourLayerCpu> cLayers(1);
  cLayers[0].rgba.assign(16 * 16 * 4, 0);
  std::vector<float> disp(16 * 16, 0.3f);
  const auto derived = volume::deriveCaveExportMaps(
      16, {0.5f, 0.4f, 42, 4.5f}, cLayers, disp, 0.65f, 0.45f, solidBlock, core::kSdfDims);
  check(derived.albedoRgba.size() == 16 * 16 * 4 && derived.packedOrmRgba.size() == 16 * 16 * 4,
        "deriveCaveExportMaps produces complete 16x16 albedo and ORM maps");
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

void testWaterOceanAndPerimeterFillParity() {
  const auto underClamp = core::clampWaterRadius(24.0f);
  check(underClamp.clamped && std::abs(underClamp.effective - core::kLandscapeWaterBaseRadius) < 1e-4f,
        "Water radius never shrinks inward below landscape perimeter (64m)");

  const auto outward = core::clampWaterRadius(120.0f);
  check(!outward.clamped && std::abs(outward.effective - 120.0f) < 1e-4f &&
            std::abs(outward.addedDistance - 56.0f) < 1e-4f,
        "Water radius extends outward beyond landscape perimeter");

  const auto overCap = core::clampWaterRadius(900.0f);
  check(overCap.clamped && std::abs(overCap.effective - core::kMaxWaterRadius) < 1e-4f,
        "Water radius clamps above kMaxWaterRadius (512m)");

  const auto swCap = core::capOceanSubdivision(96, core::QualityTier::Advanced, true);
  check(swCap.wasCapped && swCap.effective == 32,
        "Software renderer caps Ocean subdivision to 32");

  core::WaterEnvironmentOptions planeEnv;
  planeEnv.waterLevel = 2.25f;
  planeEnv.waterSurfaceMode = core::WaterSurfaceMode::Plane;
  planeEnv.waterRadius = 64.0f;
  const auto planeT0 = core::buildWaterPlaneExportMesh(planeEnv, false, 0.0f);
  const auto planeT5 = core::buildWaterPlaneExportMesh(planeEnv, false, 5.0f);
  check(planeT0.isFlat && planeT0.subdivisions == 1 && planeT0.triangleCount == 2,
        "Plane mode builds flat 1x1 water mesh");
  check(planeT0.positions == planeT5.positions,
        "Plane mode geometry stays invariant across time");

  core::WaterEnvironmentOptions oceanEnv = planeEnv;
  oceanEnv.waterSurfaceMode = core::WaterSurfaceMode::Ocean;
  oceanEnv.waterRadius = 112.0f;
  oceanEnv.oceanModifier.subdivision = 48;
  oceanEnv.oceanModifier.waveAmplitude = 0.6f;
  oceanEnv.oceanModifier.seed = 9123;
  const auto oceanMesh = core::buildWaterPlaneExportMesh(oceanEnv, false, 1.5f);
  check(!oceanMesh.isFlat && oceanMesh.subdivisions == 48,
        "Ocean mode uses capability-bounded subdivided mesh");
  check(std::abs(oceanMesh.effectiveRadius - 112.0f) < 1e-4f &&
            std::abs(oceanMesh.bounds.maxX - 112.0f) < 1e-4f,
        "Ocean mesh extends outward beyond 64m terrain perimeter");
  const float expectedWave = core::evaluateOceanWaveHeight(
      oceanMesh.positions[0], oceanMesh.positions[2], 1.5f, oceanEnv.oceanModifier);
  check(std::abs(oceanMesh.positions[1] - (oceanEnv.waterLevel + expectedWave)) < 1e-4f,
        "Ocean vertex height matches evaluateOceanWaveHeight");

  const auto clay = core::generatePureClayRgba(32);
  check(clay.size() == 32 * 32 * 4, "Pure clay RGBA texture populates 32x32x4 buffer");
  double sumR = 0.0;
  double sumG = 0.0;
  double sumB = 0.0;
  for (size_t i = 0; i < clay.size(); i += 4) {
    sumR += clay[i];
    sumG += clay[i + 1];
    sumB += clay[i + 2];
  }
  const double cnt = 32.0 * 32.0;
  check(std::abs(sumR / cnt - 158.0) < 6.0 && std::abs(sumG / cnt - 92.0) < 6.0 &&
            std::abs(sumB / cnt - 62.0) < 6.0,
        "Pure clay generator matches canonical RGB(158, 92, 62)");

  core::TerrainDocument alpine(core::TerrainPreset::Alpine);
  core::PerimeterFillExportOptions fillOpts{};
  fillOpts.enabled = true;
  fillOpts.bottomLevel = -3.5f;
  fillOpts.downwardDepth = 6.0f;
  fillOpts.outwardExtension = 3.0f;
  const auto fillMesh = core::buildFourSidedPerimeterFillMesh(
      alpine.heights(), core::kGridSize, core::kWorldSize, fillOpts);
  const auto report = core::validatePerimeterFillMesh(fillMesh);
  check(report.valid && !report.hasNaN && report.invertedWindingCount == 0 &&
            report.sideCount == 4 && report.cornerGapMax < 1e-4f,
        "Four-sided perimeter fill closure validates cleanly across uneven edges");
  check(std::abs(fillMesh.bottomY - (-9.5f)) < 1e-4f &&
            std::abs(report.bounds.maxX - (core::kHalfWorld + 3.0f)) < 1e-3f,
        "Perimeter fill bottomY and outward extension match configured bounds");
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
  testChunkedSdfCaveAndTunnelParity();
  testToolDescriptorsAndManifest(assetsDir);
  testWaterOceanAndPerimeterFillParity();

  if (gFailures > 0) {
    std::cerr << gFailures << " test(s) FAILED.\n";
    return 1;
  }
  std::cout << "All landscaper_tests checks passed.\n";
  return 0;
}
