#include <algorithm>
#include <cassert>
#include <cmath>
#include <cstring>
#include <iostream>
#include <limits>
#include <string>
#include <unordered_map>
#include <vector>

#include "assets/AssetManifest.hpp"
#include "core/BrushSampler.hpp"
#include "core/Png16Writer.hpp"
#include "core/TerrainDocument.hpp"
#include "core/TextureMixer.hpp"
#include "core/VegetationSystem.hpp"
#include "core/VolcanicPins.hpp"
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

void testNativeLayerPaintHistoryAndCaveBase() {
  core::TerrainDocument doc(core::TerrainPreset::Flat);
  const size_t initialLayerCount = doc.unifiedLayers().size();
  check(doc.addUnifiedLayer(materials::LayerDomain::Surface),
        "Native creates a software-owned blank Surface layer");
  check(doc.unifiedLayers().size() == initialLayerCount + 1,
        "Native blank Surface layer is inserted into the unified stack");
  const std::string surfaceId = doc.activeLayerId();
  const auto surfaceIt = std::find_if(doc.unifiedLayers().begin(), doc.unifiedLayers().end(),
      [&surfaceId](const auto& layer) { return layer.id == surfaceId; });
  check(surfaceIt != doc.unifiedLayers().end() && surfaceIt->materialId.empty() &&
            !surfaceIt->hasSolidColor &&
            surfaceIt->paintWeights.size() == static_cast<size_t>(core::kGridSize) * core::kGridSize,
        "Native Surface layer starts as an independent blank coverage canvas without a required PBR asset");
  if (surfaceIt == doc.unifiedLayers().end()) return;

  core::BrushSettings brush{};
  brush.radius = 8.0f;
  brush.strength = 0.8f;
  std::unordered_map<uint32_t, float> paintTouched;
  const auto paintTiles = doc.applySurfaceLayerPaintSegment(
      surfaceId, 0.0f, 0.0f, 0.0f, 0.0f, brush, nullptr, &paintTouched);
  check(!paintTiles.empty(), "Native layer brush paints and marks terrain tiles dirty");
  doc.commitSurfaceLayerPaintStroke(surfaceId, "Paint Native Surface Layer", paintTouched);
  const size_t center = static_cast<size_t>(core::kGridSize / 2) * core::kGridSize + core::kGridSize / 2;
  const auto findCoverage = [&doc, &surfaceId, center]() {
    const auto it = std::find_if(doc.unifiedLayers().begin(), doc.unifiedLayers().end(),
        [&surfaceId](const auto& layer) { return layer.id == surfaceId; });
    return it == doc.unifiedLayers().end() || it->paintWeights.size() <= center
        ? 0.0f : it->paintWeights[center];
  };
  const float paintedCoverage = findCoverage();
  check(paintedCoverage > 0.1f, "Native manual paint increases independent layer coverage");

  brush.eraseMode = true;
  std::unordered_map<uint32_t, float> eraseTouched;
  doc.applySurfaceLayerPaintSegment(
      surfaceId, 0.0f, 0.0f, 0.0f, 0.0f, brush, nullptr, &eraseTouched);
  doc.commitSurfaceLayerPaintStroke(surfaceId, "Erase Native Surface Layer", eraseTouched);
  check(findCoverage() < paintedCoverage, "Native visible eraser reduces independent layer coverage");
  check(doc.undo(), "Native layer paint eraser supports undo");
  check(std::abs(findCoverage() - paintedCoverage) < 1e-5f,
        "Native layer paint undo restores coverage exactly");
  check(doc.redo(), "Native layer paint eraser supports redo");
  check(findCoverage() < paintedCoverage, "Native layer paint redo reapplies erase");

  check(doc.setUnifiedLayerColor(surfaceId, {0.25f, 0.45f, 0.65f, 1.0f}),
        "Native layer accepts a solid colour swatch");
  const auto coloredIt = std::find_if(doc.unifiedLayers().begin(), doc.unifiedLayers().end(),
      [&surfaceId](const auto& layer) { return layer.id == surfaceId; });
  check(coloredIt != doc.unifiedLayers().end() && coloredIt->hasSolidColor &&
            std::abs(coloredIt->solidColor[2] - 0.65f) < 1e-5f,
        "Native solid swatch is stored on the selected layer");
  check(doc.undo(), "Native solid swatch change is undoable");

  check(doc.addUnifiedLayer(materials::LayerDomain::Cave),
        "Native creates a separate blank Cave paint layer");
  const std::string caveId = doc.activeLayerId();
  const auto caveIt = std::find_if(doc.unifiedLayers().begin(), doc.unifiedLayers().end(),
      [&caveId](const auto& layer) { return layer.id == caveId; });
  check(caveIt != doc.unifiedLayers().end() &&
            caveIt->domain == materials::LayerDomain::Cave &&
            caveIt->ownerId == "cave-main" &&
            caveIt->paintWidth == core::kSdfDims[0] &&
            caveIt->paintHeight == core::kSdfDims[1] &&
            caveIt->paintDepth == core::kSdfDims[2] &&
            caveIt->paintWeights.size() == static_cast<size_t>(core::kSdfDims[0]) *
                                           core::kSdfDims[1] * core::kSdfDims[2],
        "Native Cave layer is an independently owned blank 3D voxel paint layer");

  std::fill(doc.mutableSdf().begin(), doc.mutableSdf().end(), -2.0f);
  const size_t caveSurfaceIndex = static_cast<size_t>((24 * core::kSdfDims[1] + 8) * core::kSdfDims[0] + 24);
  doc.mutableSdf()[caveSurfaceIndex] = 0.0f;
  std::unordered_map<uint32_t, float> caveTouched;
  const auto cavePaintTiles = doc.applyCaveLayerPaintSphere(
      caveId, {0.0f, 4.0f, 0.0f}, 3.0f, 0.8f, false, &caveTouched);
  check(!cavePaintTiles.empty() && !caveTouched.empty(),
        "Native Cave paint brush applies coverage only at the SDF wall surface");
  doc.commitSurfaceLayerPaintStroke(caveId, "Paint Native Cave Layer", caveTouched);
  const auto caveAfterPaintIt = std::find_if(
      doc.unifiedLayers().begin(), doc.unifiedLayers().end(),
      [&caveId](const auto& layer) { return layer.id == caveId; });
  check(caveAfterPaintIt != doc.unifiedLayers().end() &&
            caveSurfaceIndex < caveAfterPaintIt->paintWeights.size(),
        "Native Cave paint layer remains available after applying a stroke");
  if (caveAfterPaintIt == doc.unifiedLayers().end() ||
      caveSurfaceIndex >= caveAfterPaintIt->paintWeights.size()) return;
  const float cavePainted = caveAfterPaintIt->paintWeights[caveSurfaceIndex];
  std::unordered_map<uint32_t, float> caveEraseTouched;
  doc.applyCaveLayerPaintSphere(
      caveId, {0.0f, 4.0f, 0.0f}, 3.0f, 0.4f, true, &caveEraseTouched);
  doc.commitSurfaceLayerPaintStroke(caveId, "Erase Native Cave Layer", caveEraseTouched);
  const auto caveAfterEraseIt = std::find_if(
      doc.unifiedLayers().begin(), doc.unifiedLayers().end(),
      [&caveId](const auto& layer) { return layer.id == caveId; });
  check(cavePainted > 0.0f && caveAfterEraseIt != doc.unifiedLayers().end() &&
            caveAfterEraseIt->paintWeights[caveSurfaceIndex] < cavePainted,
        "Native Cave eraser reduces the selected Cave voxel layer");
  check(doc.undo(), "Native Cave eraser supports undo");
  const auto caveAfterUndoIt = std::find_if(
      doc.unifiedLayers().begin(), doc.unifiedLayers().end(),
      [&caveId](const auto& layer) { return layer.id == caveId; });
  check(caveAfterUndoIt != doc.unifiedLayers().end() &&
            std::abs(caveAfterUndoIt->paintWeights[caveSurfaceIndex] - cavePainted) < 1e-5f,
        "Native Cave paint undo restores surface voxel coverage");
  check(doc.redo(), "Native Cave erase supports redo");
  const auto caveAfterRedoIt = std::find_if(
      doc.unifiedLayers().begin(), doc.unifiedLayers().end(),
      [&caveId](const auto& layer) { return layer.id == caveId; });
  check(caveAfterRedoIt != doc.unifiedLayers().end() &&
            caveAfterRedoIt->paintWeights[caveSurfaceIndex] < cavePainted,
        "Native Cave paint redo reapplies erase to 3D coverage");

  check(doc.setCaveSubstrateMode(core::CaveSubstrateMode::ClayOnly),
        "Native protected Cave base supports Clay-only mode");
  check(doc.caveSubstrate().mode == core::CaveSubstrateMode::ClayOnly,
        "Native Cave base is Clay-only after selection");
  check(doc.undo(), "Native Cave base change supports undo");
  check(doc.caveSubstrate().mode == core::CaveSubstrateMode::SandToClay,
        "Native Cave base undo restores Sand-to-Clay");
  check(doc.redo(), "Native Cave base change supports redo");
  check(doc.caveSubstrate().mode == core::CaveSubstrateMode::ClayOnly,
        "Native Cave base redo restores Clay-only");

  volume::CaveSandToClaySettings clayOnlyA;
  clayOnlyA.mixAmount = 0.1f;
  clayOnlyA.randomAmount = 0.95f;
  clayOnlyA.seed = 13;
  clayOnlyA.clayOnly = true;
  volume::CaveSandToClaySettings clayOnlyB = clayOnlyA;
  clayOnlyB.mixAmount = 0.9f;
  clayOnlyB.randomAmount = 0.05f;
  clayOnlyB.seed = 9876;
  const auto claySampleA = volume::evaluateSandToClaySubstrate(0.35f, 0.62f, clayOnlyA);
  const auto claySampleB = volume::evaluateSandToClaySubstrate(0.35f, 0.62f, clayOnlyB);
  check(claySampleA.r == 158 && claySampleA.g == 92 && claySampleA.b == 62 &&
            claySampleA.r == claySampleB.r && claySampleA.g == claySampleB.g &&
            claySampleA.b == claySampleB.b && std::abs(claySampleA.clayFactor - 1.0f) < 1e-5f,
        "Native Clay-only protected base ignores Sand-to-Clay variation settings");

  core::TerrainDocument tunnelDoc(core::TerrainPreset::Flat);
  std::fill(tunnelDoc.mutableSdf().begin(), tunnelDoc.mutableSdf().end(), -2.0f);
  volume::TunnelPathSpec path;
  path.id = "native-auto-clay-tunnel";
  path.width = 5.0f;
  path.height = 4.0f;
  path.openBoundaryAllowed = false;
  path.points = {{-8.0f, 2.0f, -8.0f}, {0.0f, 2.0f, 0.0f}, {8.0f, 2.0f, 8.0f}};
  const auto tunnelReport = tunnelDoc.generateCaveTunnel(path);
  check(tunnelReport.modifiedVoxels > 0 &&
            tunnelDoc.caveSubstrate().mode == core::CaveSubstrateMode::ClayOnly,
        "Native path-generated Cave tunnel switches to Clay-only base");
  check(tunnelDoc.undo() &&
            tunnelDoc.caveSubstrate().mode == core::CaveSubstrateMode::SandToClay,
        "Native path tunnel undo restores Cave base with its SDF");
  check(tunnelDoc.redo() &&
            tunnelDoc.caveSubstrate().mode == core::CaveSubstrateMode::ClayOnly,
        "Native path tunnel redo restores SDF and Clay-only base");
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

  const auto exportedWater = core::buildFlatWaterExportMesh(oceanEnv);
  check(exportedWater.isFlat && exportedWater.subdivisions == 1 && exportedWater.triangleCount == 2,
        "GLB export water stays strictly flat 1x1 plane even when Ocean mode is active");
  for (size_t i = 1; i < exportedWater.positions.size(); i += 3) {
    check(std::abs(exportedWater.positions[i] - oceanEnv.waterLevel) < 1e-5f,
          "Exported flat water vertex Y equals exact waterLevel");
  }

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

void testUnifiedLayersDisplacementAndOpeningBlend() {
  materials::UnifiedMaterialLayer surf;
  surf.id = "mix-grass";
  surf.name = "Alpine Grass";
  surf.domain = materials::LayerDomain::Surface;
  surf.ownerId = "surface-terrain";
  surf.payloadKind = materials::LayerPayloadKind::SurfacePbr;
  surf.opacity = 1.0f;
  surf.layerFill = 100.0f;
  surf.hasDisplacementSource = true;
  surf.grayscaleDisplacement.enabled = true;
  surf.grayscaleDisplacement.width = 8;
  surf.grayscaleDisplacement.height = 8;
  surf.grayscaleDisplacement.strength = 1.0f;
  surf.grayscaleDisplacement.samples.assign(64, 0.4f);

  materials::UnifiedMaterialLayer caveCol;
  caveCol.id = "cave-col-1";
  caveCol.name = "Cave Moss";
  caveCol.domain = materials::LayerDomain::Cave;
  caveCol.ownerId = "cave-1";
  caveCol.payloadKind = materials::LayerPayloadKind::CaveColour;

  materials::UnifiedMaterialLayer caveOtherOwner = caveCol;
  caveOtherOwner.id = "cave-col-other";
  caveOtherOwner.ownerId = "cave-2";

  const auto crossDom = materials::validateSameDomainLayerMerge({surf, caveCol}, {surf.id, caveCol.id});
  check(!crossDom.ok, "C++ domain merge blocks Surface <-> Cave");

  const auto crossOwner =
      materials::validateSameDomainLayerMerge({caveCol, caveOtherOwner}, {caveCol.id, caveOtherOwner.id});
  check(!crossOwner.ok, "C++ domain merge blocks different Cave ownerIds");

  materials::UnifiedMaterialLayer caveSameOwner = caveCol;
  caveSameOwner.id = "cave-col-2";
  const auto sameDom =
      materials::validateSameDomainLayerMerge({caveCol, caveSameOwner}, {caveCol.id, caveSameOwner.id});
  check(sameDom.ok, "C++ domain merge permits compatible same-owner Cave layers");

  const auto disp100 = materials::evaluateCombinedGrayscaleDisplacement({surf}, 8, materials::LayerDomain::Surface);
  materials::UnifiedMaterialLayer surfOp20 = surf;
  surfOp20.opacity = 0.2f;
  const auto dispOp20 =
      materials::evaluateCombinedGrayscaleDisplacement({surfOp20}, 8, materials::LayerDomain::Surface);
  check(disp100.combinedScalar == dispOp20.combinedScalar,
        "Visual Opacity never affects C++ grayscale displacement");

  materials::UnifiedMaterialLayer surfFill25 = surf;
  surfFill25.layerFill = 25.0f;
  const auto dispFill25 =
      materials::evaluateCombinedGrayscaleDisplacement({surfFill25}, 8, materials::LayerDomain::Surface);
  check(std::abs(dispFill25.combinedScalar[0] - disp100.combinedScalar[0] * 0.25f) < 1e-4f,
        "Layer Fill 25% linearly scales C++ combined grayscale displacement");

  materials::CaveOpeningBlendSettings blendCfg{};
  materials::CaveOpeningBlendSample voidSample{};
  voidSample.wx = 0.0f;
  voidSample.wy = 2.0f;
  voidSample.wz = 0.5f;
  voidSample.landscapeHeight = 1.0f;
  voidSample.sdfValue = 1.5f;
  voidSample.sdfAbove = -0.4f;
  const auto voidRes = materials::evaluateCaveOpeningBlendField(voidSample, blendCfg);
  check(voidRes.preservesAperture && voidRes.preservesOverhang &&
            std::abs(voidRes.targetElevationDelta) < 1e-6f,
        "C++ Cave opening blend preserves open apertures & overhang ceilings");

  materials::CaveOpeningBlendSample rimSample = voidSample;
  rimSample.sdfValue = -0.6f;
  rimSample.sdfAbove = 1.0f;
  const auto rimRes = materials::evaluateCaveOpeningBlendField(rimSample, blendCfg);
  check(rimRes.blendWeight > 0.0f && std::abs(rimRes.targetElevationDelta) > 0.0f,
        "C++ Cave opening blend smoothly integrates solid perimeter lip");
}

void testNativeBezierPathHistoryAndDepth() {
  core::TerrainDocument doc(core::TerrainPreset::Flat);
  core::SplinePath path;
  path.id = "path-depth-road";
  path.name = "Test Road";
  path.kind = core::PathKind::Road;
  path.points = {{-8.0f, 1.0f, -2.0f}, {0.0f, 2.0f, 0.0f}, {8.0f, 1.5f, 3.0f}};
  check(doc.upsertPath(path), "Native path can be added to the editable document");
  const auto* added = doc.findPath(path.id);
  check(added && added->bezierPoints.size() == 3,
        "Legacy path points receive persistent Bezier control handles");
  if (!added || added->bezierPoints.size() != 3) return;
  check(std::abs(added->bezierPoints[1].outTangentOffset.x) > 0.01f,
        "Generated Bezier tangent follows the path direction");

  volume::TunnelPathSpec curvedTunnel;
  curvedTunnel.id = "bezier-tunnel-fixture";
  volume::TunnelControlPoint curveStart;
  curveStart.x = -10.0f;
  curveStart.hasBezierHandles = true;
  curveStart.outTangentOffset = {0.0f, 8.0f, 0.0f};
  volume::TunnelControlPoint curveEnd;
  curveEnd.x = 10.0f;
  curveEnd.hasBezierHandles = true;
  curveEnd.inTangentOffset = {0.0f, 8.0f, 0.0f};
  curvedTunnel.points = {curveStart, curveEnd};
  const auto bezierFrames = volume::buildResampledTunnelFrames(curvedTunnel, 0.35f);
  float highestCurveY = -1e9f;
  for (const auto& frame : bezierFrames) highestCurveY = std::max(highestCurveY, frame.position.y);
  check(bezierFrames.size() > 8 && highestCurveY > 5.0f,
        "Cave tunnel resampling follows visible cubic Bezier handles");

  check(doc.setPathDepth(path.id, 4.25f), "Selected path depth can be changed");
  const auto* adjusted = doc.findPath(path.id);
  check(adjusted && std::abs(adjusted->depthOffset - 4.25f) < 1e-5f,
        "Path depth slider value is stored on the selected path");
  check(doc.undo(), "Path depth change supports undo");
  const auto* restored = doc.findPath(path.id);
  check(restored && std::abs(restored->depthOffset) < 1e-5f,
        "Path depth undo restores only the prior path value");
  check(doc.redo(), "Path depth change supports redo");
  const auto* reapplied = doc.findPath(path.id);
  check(reapplied && std::abs(reapplied->depthOffset - 4.25f) < 1e-5f,
        "Path depth redo restores the selected path value");

  core::SplinePath edited = *reapplied;
  edited.bezierPoints[1].outTangentOffset = {3.0f, 0.5f, 1.0f};
  check(doc.upsertPath(edited), "Bezier tangent edits update the same path record");
  const auto* curved = doc.findPath(path.id);
  check(curved && std::abs(curved->bezierPoints[1].outTangentOffset.x - 3.0f) < 1e-5f,
        "Edited Bezier outgoing handle is retained");
  check(doc.undo(), "Bezier tangent edits support undo");
  const auto* beforeCurve = doc.findPath(path.id);
  check(beforeCurve && std::abs(beforeCurve->bezierPoints[1].outTangentOffset.x - 4.0f) > 0.1f,
        "Bezier undo restores the prior tangent");

  check(doc.removePath(path.id), "Selected path can be deleted");
  check(doc.findPath(path.id) == nullptr, "Deleted path is removed from the document");
  check(doc.undo() && doc.findPath(path.id) != nullptr,
        "Path deletion undo restores the original editable path");
  core::SplinePath invalid = path;
  invalid.id = "invalid-path";
  invalid.points[1].x = std::numeric_limits<float>::quiet_NaN();
  check(!doc.upsertPath(invalid), "Non-finite path control points are rejected");
}

void testSlice3PathsRiverAndOpenTunnels() {
  // 1. River bank cross-section curve continuity in Smooth, Linear, and Terraced modes
  const std::vector<core::RiverBankCurvePoint> curvePts{
      {0.0f, 0.0f}, {0.25f, 0.18f}, {0.6f, 0.72f}, {1.0f, 1.0f}};
  check(std::abs(core::evaluateRiverBankCurve(curvePts, 0.0f, core::RiverCurveInterp::Smooth, 1.3f)) < 1e-5f &&
            std::abs(core::evaluateRiverBankCurve(curvePts, 1.0f, core::RiverCurveInterp::Terraced, 1.3f) - 1.0f) < 1e-5f,
        "C++ River bank curve evaluates continuous [0..1] -> [0..1] endpoints");
  const float midCurve = core::evaluateRiverBankCurve(curvePts, 0.5f, core::RiverCurveInterp::Linear, 1.0f);
  check(midCurve > 0.1f && midCurve < 0.9f, "C++ River bank curve produces smooth intermediate slope");

  // 2. Open-ended Cave Tunnel carving flush across SDF boundary + smoothnessRoughness perturbation
  const int nx = core::kSdfDims[0];
  const int ny = core::kSdfDims[1];
  const int nz = core::kSdfDims[2];
  std::vector<float> solid(static_cast<size_t>(nx) * ny * nz, -2.0f);

  volume::TunnelPathSpec openTun;
  openTun.id = "open-tun-cpp";
  openTun.width = 5.0f;
  openTun.height = 4.0f;
  openTun.openBoundaryAllowed = true;
  openTun.smoothnessRoughness = 0.72f;
  openTun.points = {
      {0.0f, 4.0f, -core::kHalfWorld},
      {0.0f, 4.0f, 0.0f},
      {0.0f, 4.0f, core::kHalfWorld},
  };
  const auto tunRep = volume::applyCaveTunnelToDenseSdf(
      solid, core::kSdfDims, core::kSdfOrigin, core::kSdfVoxelSize, openTun);
  check(tunRep.modifiedVoxels > 40, "C++ Open tunnel carves SDF volume");
  check(!tunRep.intentionalBoundaryOpenings.empty(),
        "C++ Open tunnel reports intentional boundary openings");
  const int cx = nx / 2;
  const int cy = static_cast<int>(std::round((4.0f - core::kSdfOrigin[1]) / core::kSdfVoxelSize));
  check(solid[(0 * ny + cy) * nx + cx] > 0.0f &&
            solid[((nz - 1) * ny + cy) * nx + cx] > 0.0f,
        "C++ Open tunnel carves flush through z=0 and z=nz-1 boundary faces without cap");

  // 3. PerimeterClayFill subtracts open tunnel portal apertures
  core::TerrainDocument alpine(core::TerrainPreset::Alpine);
  core::PerimeterFillExportOptions fillOpts{};
  fillOpts.enabled = true;
  fillOpts.bottomLevel = -2.0f;
  fillOpts.downwardDepth = 4.0f;
  fillOpts.outwardExtension = 2.0f;

  core::TunnelPerimeterAperture northAp{};
  northAp.pathId = "open-tun-cpp";
  northAp.side = core::ApertureSide::North;
  northAp.centerX = 0.0f;
  northAp.centerY = 4.0f;
  northAp.centerZ = -core::kHalfWorld;
  northAp.halfWidth = 3.0f;
  northAp.halfHeight = 2.5f;

  const auto closedFill = core::buildFourSidedPerimeterFillMesh(
      alpine.heights(), core::kGridSize, core::kWorldSize, fillOpts);
  const auto openFill = core::buildFourSidedPerimeterFillMesh(
      alpine.heights(), core::kGridSize, core::kWorldSize, fillOpts, {northAp});
  const auto openReport = core::validatePerimeterFillMesh(openFill);
  check(closedFill.subtractedApertureCount == 0 && openFill.subtractedApertureCount > 0 &&
            !openFill.intentionalOpenings.empty() && openReport.valid,
        "C++ PerimeterClayFill subtracts matching open tunnel portal apertures cleanly");
}

void testSlice4VolcanicPinsParity() {
  for (uint32_t seed : {101u, 202u, 303u, 404u, 4109u}) {
    const auto layout = core::deriveVentHornitoLayout(seed);
    check(layout.structureCount >= 1 && layout.structureCount <= 3 &&
              static_cast<int>(layout.structures.size()) == layout.structureCount,
          "C++ Vent & Hornito layout strictly yields 1..3 structures");
    check(layout.internalSeedDepth > 0.5f && layout.internalSeedDepth < 2.2f,
          "C++ Vent & Hornito derives positive seed-driven internal depth");
  }

  core::VolcanicPinSpec vhPin;
  vhPin.id = "vh-cpp-1";
  vhPin.pinType = core::VolcanicPinType::VentHornito;
  vhPin.domain = core::VolcanicHostDomain::Surface;
  vhPin.position = {2.0f, 3.5f, -4.0f};
  vhPin.surfaceNormal = {0.0f, 1.0f, 0.0f};
  vhPin.seed = 4109;
  vhPin.hostBlend = 0.72f;
  const auto vhMesh = core::buildVolcanicPinMesh(vhPin);
  check(vhMesh.triangleCount > 40 && vhMesh.structureCount >= 1 && vhMesh.structureCount <= 3,
        "C++ buildVolcanicPinMesh builds finite PureClay hornito cluster");
  for (float c : vhMesh.colors) {
    check(c >= 0.0f && c <= 1.0f, "C++ VolcanicPin colors normalized in [0..1]");
  }

  core::VolcanicPinSpec craterPin;
  craterPin.id = "crater-cpp-1";
  craterPin.pinType = core::VolcanicPinType::Crater;
  craterPin.domain = core::VolcanicHostDomain::Cave;
  craterPin.position = {-5.0f, 4.0f, 5.0f};
  craterPin.surfaceNormal = {0.0f, -0.95f, 0.31f};
  craterPin.craterParams.bowlDepth = 4.5f;
  const auto craterMesh = core::buildVolcanicPinMesh(craterPin);
  check(craterMesh.structureCount == 1 && craterMesh.triangleCount > 80,
        "C++ Crater pin strictly builds 1 parametric crater along tilted cave normal");
  for (float p : craterMesh.positions) {
    check(std::isfinite(p), "C++ Crater mesh vertex positions finite");
  }
}

void testSlice5VegetationParity() {
  std::vector<uint8_t> goodRgba(32 * 32 * 4, 0);
  for (int y = 8; y < 28; ++y) {
    for (int x = 10; x < 22; ++x) {
      size_t idx = static_cast<size_t>(y * 32 + x) * 4;
      goodRgba[idx] = 80;
      goodRgba[idx + 1] = 160;
      goodRgba[idx + 2] = 60;
      goodRgba[idx + 3] = 255;
    }
  }
  const auto goodVal = core::validatePngCardBuffer(32, 32, goodRgba);
  check(goodVal.valid && goodVal.hasAlphaChannel && !goodVal.opaqueBackgroundWarning,
        "C++ validatePngCardBuffer accepts alpha-masked foliage PNG");

  std::vector<uint8_t> opaqueRgba(32 * 32 * 4, 255);
  const auto opaqueVal = core::validatePngCardBuffer(32, 32, opaqueRgba);
  check(opaqueVal.opaqueBackgroundWarning,
        "C++ validatePngCardBuffer flags opaque >=99.2% coverage PNG");

  core::ProceduralVegetationTemplateSpec tpl{};
  tpl.seed = 5150;
  const auto cA = core::compileProceduralCardCluster(tpl);
  const auto cB = core::compileProceduralCardCluster(tpl);
  check(cA.cardQuads.size() == cB.cardQuads.size() && cA.cardQuads.size() >= 2,
        "C++ compileProceduralCardCluster deterministic per seed");

  core::TerrainDocument flat(core::TerrainPreset::Flat);
  core::VegetationWholeFieldSpec posCfg{};
  posCfg.targetCount = 140;
  posCfg.clumpingFactor = 0.85f;
  core::VegetationWholeFieldSpec negCfg = posCfg;
  negCfg.clumpingFactor = -0.85f;

  const auto posInst = core::distributeWholeFieldInstances(
      tpl.id, posCfg, 901, flat.heights(), core::kGridSize, core::kWorldSize);
  const auto negInst = core::distributeWholeFieldInstances(
      tpl.id, negCfg, 901, flat.heights(), core::kGridSize, core::kWorldSize);
  check(posInst.size() == 140 && negInst.size() == 140,
        "C++ exact-count whole-field generates exact target count");
  const float posMean = core::computeNearestNeighborMean(posInst);
  const float negMean = core::computeNearestNeighborMean(negInst);
  check(negMean > posMean * 1.25f,
        "C++ negative/inverse clumping produces wider mean nearest-neighbor spacing than positive clumping");

  core::VegetationLayerCpu lCards{};
  lCards.id = "c1";
  lCards.sourceKind = core::VegetationSourceKind::ProceduralCards;
  lCards.templateId = tpl.id;
  lCards.instances = posInst;
  core::VegetationLayerCpu lHidden = lCards;
  lHidden.id = "c-hidden";
  lHidden.visible = false;
  core::VegetationLayerCpu lPine{};
  lPine.id = "g1";
  lPine.sourceKind = core::VegetationSourceKind::GlbVegetation;
  lPine.glbKind = "pine";
  lPine.instances = {posInst.front()};

  const auto groups = core::groupVegetationForExport({lCards, lHidden, lPine});
  check(groups.size() == 2,
        "C++ groupVegetationForExport groups strictly by source vegetation type and skips hidden layers");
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
  testNativeLayerPaintHistoryAndCaveBase();
  testBrushMaskSamplerAndConstraints();
  testTextureMixerParity();
  testSurfaceNetsAndPng16();
  testChunkedSdfCaveAndTunnelParity();
  testToolDescriptorsAndManifest(assetsDir);
  testWaterOceanAndPerimeterFillParity();
  testUnifiedLayersDisplacementAndOpeningBlend();
  testNativeBezierPathHistoryAndDepth();
  testSlice3PathsRiverAndOpenTunnels();
  testSlice4VolcanicPinsParity();
  testSlice5VegetationParity();

  if (gFailures > 0) {
    std::cerr << gFailures << " test(s) FAILED.\n";
    return 1;
  }
  std::cout << "All landscaper_tests checks passed.\n";
  return 0;
}
