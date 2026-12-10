import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const outDir = path.join(root, '.tmp-ts-verify');
fs.rmSync(outDir, { recursive: true, force: true });

try {
// Compile pure TS engine modules + persistence for Node ESM verification
execFileSync(
  'npx',
  [
    'tsc',
    '--rootDir',
    'src',
    '--outDir',
    outDir,
    '--module',
    'ES2022',
    '--moduleResolution',
    'bundler',
    '--target',
    'ES2022',
    '--skipLibCheck',
    '--esModuleInterop',
    'src/engine/types.ts',
    'src/engine/noise.ts',
    'src/engine/preferences.ts',
    'src/engine/BrushMaskSampler.ts',
    'src/engine/TextureMixer.ts',
    'src/engine/TextureExportSelection.ts',
    'src/engine/textureOptimizer.ts',
    'src/engine/touchNavigationState.ts',
    'src/engine/ChunkedSdfVolume.ts',
    'src/engine/CaveSystem.ts',
    'src/engine/SurfaceNets.ts',
    'src/engine/toolDescriptors.ts',
    'src/engine/environmentValidation.ts',
    'src/engine/WaterAndExport.ts',
    'src/engine/LayerSystem.ts',
    'src/engine/PathSystem.ts',
    'src/engine/VolcanicPins.ts',
    'src/engine/VegetationSystem.ts',
    'src/engine/TerrainDocument.ts',
    'src/engine/persistence.ts',
  ],
  { stdio: 'inherit' }
);

// Rewrite extensionless relative imports in compiled JS to .js for Node ESM resolution
function patchEsmExtensions(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      patchEsmExtensions(p);
    } else if (entry.name.endsWith('.js')) {
      let code = fs.readFileSync(p, 'utf8');
      code = code.replace(/(from\s+['"]\.\/[^'"]+)(?<!\.js)(['"])/g, '$1.js$2');
      fs.writeFileSync(p, code);
    }
  }
}
patchEsmExtensions(outDir);

const engineDir = path.join(outDir, 'engine');
const { TerrainDocument, GRID_SIZE, HALF_WORLD, WORLD_SIZE, SDF_DIMS, SDF_ORIGIN, SDF_VOXEL_SIZE } = await import(
  pathToFileURL(path.join(engineDir, 'TerrainDocument.js')).href
);
const { DEFAULT_PREFERENCES, sanitizePreferences } = await import(
  pathToFileURL(path.join(engineDir, 'preferences.js')).href
);
assert.equal(
  sanitizePreferences({ ...DEFAULT_PREFERENCES, nPanelBgOpacity: 0.2 }).nPanelBgOpacity,
  0.2,
  'N-panel opacity preference accepts the transparent lower limit'
);
const {
  LANDSCAPE_WATER_BASE_RADIUS,
  MAX_WATER_RADIUS,
  PURE_CLAY_RGB,
  clampWaterRadius,
  capOceanSubdivision,
  evaluateOceanWaveHeight,
  buildWaterPlaneExportMesh,
  buildFlatWaterExportMesh,
  buildWaterExportMaterialSpec,
  generatePureClayRgba,
  buildFourSidedPerimeterFillMesh,
  resolveOceanAddedDistance,
  validatePerimeterFillMesh,
} = await import(pathToFileURL(path.join(engineDir, 'WaterAndExport.js')).href);
const {
  SKY_MODES,
  validateCubeCrossAssignments,
  normalizeCloudLayers,
  resolveSkyModeVisibility,
  buildFlatWaterExportEnvironment,
} = await import(pathToFileURL(path.join(engineDir, 'environmentValidation.js')).href);
const { sharedBrushMaskSampler } = await import(
  pathToFileURL(path.join(engineDir, 'BrushMaskSampler.js')).href
);
const {
  SURFACE_TERRAIN_OWNER_ID,
  attachGrayscaleDisplacementToLayer,
  createDefaultUnifiedRecipe,
  evaluateCaveOpeningBlendField,
  evaluateCombinedGrayscaleDisplacement,
  evaluateVisualLayerComposite,
  migrateLegacyToUnifiedLayers,
  syncUnifiedToLegacyState,
  validateDomainMerge,
} = await import(pathToFileURL(path.join(engineDir, 'LayerSystem.js')).href);
const {
  createDefaultMixerLayers,
  evaluateCpuTextureMixer,
  computeRandomizedSampleCoords,
  bakeCompositeMixerMaps,
} = await import(pathToFileURL(path.join(engineDir, 'TextureMixer.js')).href);
const { computeOptimizedTextureSize } = await import(
  pathToFileURL(path.join(engineDir, 'textureOptimizer.js')).href
);
const { TouchNavigationStateMachine, TOUCH_BRUSH_GRACE_MS } = await import(
  pathToFileURL(path.join(engineDir, 'touchNavigationState.js')).href
);
const { ChunkedSdfVolume, applyCaveTunnelToDenseSdf } = await import(
  pathToFileURL(path.join(engineDir, 'ChunkedSdfVolume.js')).href
);
const {
  classifyCaveSurfacePoint,
  evaluateSandToClaySubstrate,
  mergeVisibleCaveColourLayers,
  deriveCaveExportMaps,
} = await import(pathToFileURL(path.join(engineDir, 'CaveSystem.js')).href);
const {
  DEFAULT_CRATER_PARAMS,
  buildCraterPinMesh,
  buildVentHornitoPinMesh,
  deriveVentHornitoLayout,
} = await import(pathToFileURL(path.join(engineDir, 'VolcanicPins.js')).href);
const {
  buildCompositeVegetationCardTexture,
  compileProceduralCardCluster,
  computeNearestNeighborStats,
  createDefaultGlbJitter,
  createDefaultProceduralVegetationTemplate,
  createDefaultWholeFieldConfig,
  decodeExclusionMask,
  distributeWholeFieldInstances,
  generateStarterFlowerBlossomRgba,
  generateStarterGrassBladeRgba,
  groupVegetationForExport,
  paintExclusionMaskAt,
  validatePngCardBuffer,
} = await import(pathToFileURL(path.join(engineDir, 'VegetationSystem.js')).href);
const {
  createEmptySelectionMask,
  applyRectSelection,
  applyLassoSelection,
  applyColorToleranceSelection,
  extractSelectedTextureRegion,
} = await import(pathToFileURL(path.join(engineDir, 'TextureExportSelection.js')).href);
const { buildSurfaceNetsMesh } = await import(
  pathToFileURL(path.join(engineDir, 'SurfaceNets.js')).href
);
const { TOOL_DESCRIPTORS } = await import(
  pathToFileURL(path.join(engineDir, 'toolDescriptors.js')).href
);
const {
  DEFAULT_BRIDGE_PROFILE,
  DEFAULT_PAINT_PATH_GUIDE,
  DEFAULT_RIVER_PROFILE,
  DEFAULT_ROAD_PROFILE,
  DEFAULT_TUNNEL_CONFIG,
  detectTunnelPerimeterApertures,
  evaluateRiverBankCurve,
  generateBridgeMesh,
  generateRoadMesh,
  generateSeededTunnelFormations,
} = await import(pathToFileURL(path.join(engineDir, 'PathSystem.js')).href);
const { encodeHeightmap16BitPng } = await import(
  pathToFileURL(path.join(engineDir, 'persistence.js')).href
);

// 1. TerrainDocument & Alpine deterministic baseline
const doc = new TerrainDocument('alpine');
assert.equal(doc.heights.length, GRID_SIZE * GRID_SIZE);
assert.equal(doc.chunks.length, 16);
const centerBefore = doc.sampleHeightBilinear(0, 0);
assert.ok(Number.isFinite(centerBefore), 'Center height is finite');

// 2. Sculpt + Undo / Redo + Shrub & Spline parity
const defaultMask = {
  enabled: false,
  assetId: '',
  assetUrl: '',
  mode: 'stamp',
  rotationDeg: 0,
  repeat: 2,
  invert: false,
  influence: 1,
};
const defaultConstraints = {
  enabled: false,
  minHeight: -20,
  maxHeight: 45,
  minSlopeDeg: 0,
  maxSlopeDeg: 90,
};
const brush = {
  radius: 6,
  strength: 0.6,
  falloff: 'smoothstep',
  targetHeight: 6,
  terraceStep: 2,
  terraceSharpness: 0.65,
  noiseScale: 1.6,
  noiseSeed: 1337,
  activeMaterial: 0,
  mask: defaultMask,
  constraints: defaultConstraints,
};

const touched = new Map();
const dirty = doc.applyHeightBrushSegment('raise', 0, 0, 0, 0, brush, touched);
assert.ok(dirty.length > 0, 'Raise marks dirty chunks');
doc.commitHeightStroke('Verify Raise', touched);
const centerAfter = doc.sampleHeightBilinear(0, 0);
assert.ok(centerAfter > centerBefore + 0.1, 'Raise increases center height');
assert.ok(doc.undo(), 'Undo succeeds');
assert.ok(Math.abs(doc.sampleHeightBilinear(0, 0) - centerBefore) < 1e-4, 'Undo restores center height');
assert.ok(doc.redo(), 'Redo succeeds');
assert.ok(Math.abs(doc.sampleHeightBilinear(0, 0) - centerAfter) < 1e-4, 'Redo reapplies center height');

// Shrub scatter painting + Height constraint check
const shrubAdded = doc.paintScatterAt('shrub', 0, 0, { ...brush, radius: 10 }, 0, 0, 12, () => 0.4);
assert.ok(shrubAdded >= 0, 'paintScatterAt handles shrub kind without error');

const constrainedBrush = {
  ...brush,
  constraints: { enabled: true, minHeight: 50, maxHeight: 55, minSlopeDeg: 0, maxSlopeDeg: 90 },
};
const flatDoc = new TerrainDocument('flat');
const blockedTiles = flatDoc.applyHeightBrushSegment('raise', 0, 0, 0, 0, constrainedBrush);
assert.equal(blockedTiles.length, 0, 'Height constraint blocks stroke outside target band');

// Surface paint eraser transfers removed channel weight instead of normalizing a
// fully painted single-channel pixel back to 100% of that same channel.
const paintDoc = new TerrainDocument('alpine');
const paintCenterIndex = Math.floor(GRID_SIZE / 2) * GRID_SIZE + Math.floor(GRID_SIZE / 2);
const paintCenterBase = paintCenterIndex * 4;
const strongestPaintChannel = 0;
paintDoc.weights[paintCenterBase] = 1;
paintDoc.weights[paintCenterBase + 1] = 0;
paintDoc.weights[paintCenterBase + 2] = 0;
paintDoc.weights[paintCenterBase + 3] = 0;
const beforeEraseWeight = paintDoc.weights[paintCenterBase + strongestPaintChannel];
const eraseDirty = paintDoc.applyMaterialBrushSegment(
  strongestPaintChannel,
  0, 0, 0, 0,
  { ...brush, radius: 8, strength: 1 },
  new Map(), 0, 0, undefined, true
);
assert.ok(eraseDirty.length > 0, 'Surface eraser marks terrain chunks dirty');
assert.ok(
  paintDoc.weights[paintCenterBase + strongestPaintChannel] < beforeEraseWeight - 1e-4,
  'Surface eraser reduces even a dominant material channel'
);
const remainingWeightSum = Array.from({ length: 4 }, (_, c) => paintDoc.weights[paintCenterBase + c]).reduce((sum, value) => sum + value, 0);
assert.ok(Math.abs(remainingWeightSum - 1) < 1e-4, 'Surface eraser preserves normalized channel weights');

// 3. Seeded BrushMaskSampler parity
sharedBrushMaskSampler['cache'].set('mem://bullseye', {
  width: 4,
  height: 4,
  data: new Float32Array([
    0, 0, 0, 0,
    0, 1, 1, 0,
    0, 1, 1, 0,
    0, 0, 0, 0,
  ]),
});
const stampMask = { ...defaultMask, enabled: true, assetUrl: 'mem://bullseye', mode: 'stamp' };
assert.ok(sharedBrushMaskSampler.sample(stampMask, 0, 0, 0, 0, 4, 0, 0) > 0.9, 'Stamp center alpha');
assert.ok(sharedBrushMaskSampler.sample(stampMask, 3.8, 3.8, 0, 0, 4, 0, 0) < 0.15, 'Stamp edge alpha');

// 4. Touch Navigation State Machine (800ms grace + 2-finger hand override + mouse immediate)
assert.equal(TOUCH_BRUSH_GRACE_MS, 800);
const touchNav = new TouchNavigationStateMachine();
const mouseRes = touchNav.onPointerDown(1, 'mouse', 100, 100, false, 'tool', 1000);
assert.equal(mouseRes.startImmediateMouse, true, 'Mouse input bypasses 800ms grace immediately');
touchNav.onPointerEnd(1, false);

const tDown1 = touchNav.onPointerDown(10, 'touch', 120, 140, false, 'tool', 2000);
assert.equal(tDown1.startImmediateMouse, false);
assert.equal(touchNav.phase, 'grace');
assert.equal(touchNav.pollGraceExpiration(2500), null, 'Does not promote before 800ms');

const tDown2 = touchNav.onPointerDown(11, 'touch', 200, 220, false, 'tool', 2600);
assert.equal(tDown2.cancelledGraceBrush, true, 'Second finger cancels pending grace brush');
assert.equal(tDown2.enteredHandOverride, true, 'Second finger enters hand-override');
assert.equal(touchNav.phase, 'hand-override');

const lift1 = touchNav.onPointerEnd(10, false);
assert.equal(lift1.restoredToolMode, null, 'Stays in hand-override until ALL fingers lift');
assert.equal(touchNav.phase, 'hand-override');
const lift2 = touchNav.onPointerEnd(11, false);
assert.equal(lift2.restoredToolMode, 'tool', 'Restores tool mode once activePointers.size === 0');
assert.equal(touchNav.phase, 'idle');

// Verify grace promotion after >= 800ms
touchNav.onPointerDown(12, 'touch', 50, 60, false, 'tool', 3000);
const replay = touchNav.pollGraceExpiration(3850);
assert.ok(replay && replay.length === 1, 'Grace promotes to buffered stroke replay after 800ms');
assert.equal(touchNav.phase, 'painting');
touchNav.onPointerEnd(12, false);

// 5. Texture Optimisation Preference & Preserving Aspect Ratio
assert.equal(DEFAULT_PREFERENCES.textureOptimizationEnabled, false, 'Texture optimization defaults OFF');
const origDim = computeOptimizedTextureSize(2048, 1024, false, 512);
assert.deepEqual(origDim, { width: 2048, height: 1024, downsampled: false });
const scaledDim = computeOptimizedTextureSize(2048, 1024, true, 512);
assert.deepEqual(scaledDim, { width: 512, height: 256, downsampled: true });
const noUpscale = computeOptimizedTextureSize(256, 256, true, 512);
assert.deepEqual(noUpscale, { width: 256, height: 256, downsampled: false });

// 6. Texture Mixer CPU + Spatial Randomisation + Composite Bake + Texture Fill Bucket
const mixerLayers = createDefaultMixerLayers();
assert.equal(mixerLayers.length, 4);
const randA = computeRandomizedSampleCoords(10, -6, mixerLayers[0]);
const randB = computeRandomizedSampleCoords(10, -6, mixerLayers[0]);
assert.equal(randA.u, randB.u);
assert.equal(randA.colorTint, randB.colorTint);
const randMod = computeRandomizedSampleCoords(10, -6, {
  ...mixerLayers[0],
  offsetX: 12,
  rotationDeg: 35,
  seed: 999,
});
assert.notEqual(randMod.u, randA.u, 'Offset/rotation/seed modifies randomized UVs deterministically');

const palette = {
  'moss-lichen': { r: 0.2, g: 0.48, b: 0.18 },
  'alpine-rock': { r: 0.42, g: 0.43, b: 0.46 },
  sandstone: { r: 0.76, g: 0.65, b: 0.45 },
  granite: { r: 0.88, g: 0.9, b: 0.93 },
};
const grassOut = evaluateCpuTextureMixer(
  mixerLayers,
  { wx: 4, wy: 5, wz: -3, slopeNorm: 0.1, weights: [0.75, 0, 0.25, 0] },
  palette
);
assert.ok(grassOut.g > grassOut.r && grassOut.g > grassOut.b, 'Mixer outputs grass-dominant color');

const composite = bakeCompositeMixerMaps(
  mixerLayers,
  (u, v) => ({
    wx: (u - 0.5) * 64,
    wz: (v - 0.5) * 64,
    wy: 3 + Math.sin(u * 4),
    slopeNorm: 0.15,
    weights: [0.7, 0.2, 0.1, 0],
  }),
  32,
  palette
);
assert.equal(composite.metadata.preservesSourceLayers, true);
assert.equal(composite.albedoRgba.length, 32 * 32 * 4);
assert.equal(composite.normalRgba.length, 32 * 32 * 4);

const fillOpts = {
  mode: 'contiguous',
  tolerance: 0.5,
  opacity: 1.0,
  blendMode: 'replace',
  respectConstraints: false,
  respectMask: false,
};
const fillBeforeW = flatDoc.weights[Math.floor((GRID_SIZE * GRID_SIZE) / 2) * 4 + 2];
flatDoc.applyTextureFillBucket(0, 0, 2, fillOpts, brush);
const fillAfterW = flatDoc.weights[Math.floor((GRID_SIZE * GRID_SIZE) / 2) * 4 + 2];
assert.ok(fillAfterW > fillBeforeW + 0.5, 'Texture Fill Bucket flood-fills channel weight');
assert.ok(flatDoc.undo(), 'Texture Fill Bucket is undoable');

// 7. Non-destructive Pixel Export Selection (Rect, Lasso, Wand, Boolean Ops, Crop)
const testRgba = new Uint8ClampedArray(8 * 8 * 4);
for (let i = 0; i < 64; i++) {
  testRgba[i * 4] = i < 32 ? 200 : 40;
  testRgba[i * 4 + 3] = 255;
}
const selMask = createEmptySelectionMask(8, 8);
applyRectSelection(selMask, 8, 8, { x0: 1, y0: 1, x1: 4, y1: 4 }, 'replace');
applyLassoSelection(
  selMask,
  8,
  8,
  [
    { x: 5, y: 5 },
    { x: 7, y: 5 },
    { x: 7, y: 7 },
    { x: 5, y: 7 },
  ],
  'add'
);
applyColorToleranceSelection(selMask, testRgba, 8, 8, 0, 0, 0.1, 'subtract');
const extractedFull = extractSelectedTextureRegion(testRgba, selMask, 8, 8, false);
assert.equal(extractedFull.width, 8);
assert.ok(extractedFull.selectedCount > 0);
const extractedCrop = extractSelectedTextureRegion(testRgba, selMask, 8, 8, true);
assert.ok(extractedCrop.width < 8 && extractedCrop.cropped === true);
assert.ok(extractedCrop.uvBounds.uMax > extractedCrop.uvBounds.uMin);

// 8. Volumetric SurfaceNets + ChunkedSdfVolume + Cave & Tunnel Workflow
const sdfTouched = new Map();
assert.ok(flatDoc.applyVolumetricBrush('add-solid', { x: 0, y: 4, z: 0 }, 6.0, 1.0, sdfTouched, brush));
const sdfMesh = buildSurfaceNetsMesh(flatDoc.sdf, SDF_DIMS, SDF_ORIGIN, SDF_VOXEL_SIZE);
assert.ok(sdfMesh.triangleCount > 20, 'SurfaceNets generates valid triangles');

const chunkedSdf = new ChunkedSdfVolume(SDF_VOXEL_SIZE);
chunkedSdf.syncFromDenseArray(flatDoc.sdf, SDF_DIMS, SDF_ORIGIN, SDF_VOXEL_SIZE);
assert.ok(chunkedSdf.chunks.size >= 1);
assert.equal(chunkedSdf.sampleChunkWithGhostBorder(0, 0, 0).length, 18 * 18 * 18);

// New Cave setup geometry invariant under material seed change
const caveDoc = new TerrainDocument('flat');
caveDoc.createNewCaveSetup({
  name: 'Invariant Cavern',
  template: 'natural-chamber',
  voxelPreset: 'standard',
  boundsRadius: 12,
  entranceCount: 1,
  seed: 111,
});
const sdfSnapshot = new Float32Array(caveDoc.sdf);
caveDoc.commitCaveDataChange('Change Material Seed Only', {
  ...caveDoc.caveData,
  seed: 9999,
  sandToClay: { ...caveDoc.caveData.sandToClay, seed: 9999 },
});
assert.deepEqual(Array.from(caveDoc.sdf), Array.from(sdfSnapshot), 'Material seed preserves SDF geometry');

// 7-class surface classification + Sand-to-Clay + Colour layer merge + Derived maps
const mockSdf = (_x, wy) => (wy >= 5 && wy <= 9 ? -1.5 : 2.0);
assert.equal(classifyCaveSurfacePoint({ x: 0, y: 12, z: 0 }, { x: 0, y: 1, z: 0 }, mockSdf), 'exterior');
assert.equal(classifyCaveSurfacePoint({ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: 0 }, mockSdf), 'floor');
assert.equal(classifyCaveSurfacePoint({ x: 0, y: 4.9, z: 0 }, { x: 0, y: -0.9, z: 0 }, mockSdf), 'ceiling');

const pureSand = evaluateSandToClaySubstrate(0.3, 0.4, {
  mixAmount: 0,
  randomAmount: 0.9,
  seed: 55,
  seedLocked: false,
  scale: 4.5,
});
assert.equal(pureSand.r, 214);
const pureClay = evaluateSandToClaySubstrate(0.3, 0.4, {
  mixAmount: 1,
  randomAmount: 0.9,
  seed: 55,
  seedLocked: false,
  scale: 4.5,
});
assert.equal(pureClay.r, 158);

// Clay-only protected base is independent of Sand-to-Clay seed/noise settings.
const clayOnlyDataA = {
  ...caveDoc.caveData,
  mixerEnabled: false,
  substrateMode: 'clay-only',
  sandToClay: { ...caveDoc.caveData.sandToClay, mixAmount: 0.15, randomAmount: 0.95, seed: 17 },
};
const clayOnlyDataB = {
  ...caveDoc.caveData,
  mixerEnabled: false,
  substrateMode: 'clay-only',
  sandToClay: { ...caveDoc.caveData.sandToClay, mixAmount: 0.85, randomAmount: 0.1, seed: 9001 },
};
const clayOnlyMapA = deriveCaveExportMaps(clayOnlyDataA, caveDoc.sdf, SDF_DIMS);
const clayOnlyMapB = deriveCaveExportMaps(clayOnlyDataB, caveDoc.sdf, SDF_DIMS);
assert.deepEqual(
  Array.from(clayOnlyMapA.albedoRgba),
  Array.from(clayOnlyMapB.albedoRgba),
  'Clay-only base ignores Sand-to-Clay blend and random seed controls'
);

const twoLayerCave = {
  ...caveDoc.caveData,
  colourLayers: [
    ...caveDoc.caveData.colourLayers,
    {
      id: 'cave-col-2',
      name: 'Surface Tint 2',
      visible: true,
      opacity: 0.8,
      blendMode: 'normal',
      rgbaBase64: caveDoc.caveData.colourLayers[0].rgbaBase64,
    },
  ],
};
const mergedCave = mergeVisibleCaveColourLayers(twoLayerCave);
assert.equal(mergedCave.colourLayers.length, 1);
assert.equal(
  mergedCave.displacementDetail.dataBase64,
  twoLayerCave.displacementDetail.dataBase64,
  'Merging colour layers preserves displacement detail intact'
);

const caveMaps1 = deriveCaveExportMaps(caveDoc.caveData, caveDoc.sdf, SDF_DIMS);
const caveMaps2 = deriveCaveExportMaps(caveDoc.caveData, caveDoc.sdf, SDF_DIMS);
assert.deepEqual(Array.from(caveMaps1.albedoRgba), Array.from(caveMaps2.albedoRgba));

// Cave Tunnel swept SDF & Bake Paths exclusion of cave-tunnel
const tunnelPath = {
  id: 'tun-1',
  name: 'Mine Drift',
  kind: 'cave-tunnel',
  width: 4,
  height: 3.4,
  shoulderWidth: 2,
  depthOffset: 0,
  profileShape: 'arched',
  roofCurvature: 0.75,
  floorFlatness: 0.65,
  points: [
    { x: -8, y: 4, z: 0 },
    { x: 0, y: 4, z: 0 },
    { x: 8, y: 4, z: 0 },
  ],
};
const tunnelSdfProbe = new Float32Array(caveDoc.sdf);
const tunReport = applyCaveTunnelToDenseSdf(tunnelSdfProbe, SDF_DIMS, SDF_ORIGIN, SDF_VOXEL_SIZE, tunnelPath);
assert.ok(tunReport.resampledPoints >= 4, 'Swept-SDF tunnel resamples spine smoothly');

caveDoc.paths.push(tunnelPath);
assert.equal(caveDoc.caveData.substrateMode, 'sand-to-clay', 'New cave starts with Sand-to-Clay protected base');
const tunnelBaseReport = caveDoc.generateCaveTunnelSdf('tun-1');
assert.ok(tunnelBaseReport.modifiedVoxels > 0, 'Path tunnel generates SDF and protected clay base');
assert.equal(caveDoc.caveData.substrateMode, 'clay-only', 'Path-generated cave switches to protected clay-only base');
assert.ok(caveDoc.undo(), 'Tunnel generation and base switch undo together');
assert.equal(caveDoc.caveData.substrateMode, 'sand-to-clay', 'Undo restores Sand-to-Clay base');
assert.ok(caveDoc.redo(), 'Tunnel generation and base switch redo together');
assert.equal(caveDoc.caveData.substrateMode, 'clay-only', 'Redo restores the protected clay-only base');
const heightSnapshot = new Float32Array(caveDoc.heights);
caveDoc.bakePathsToTerrain();
assert.deepEqual(
  Array.from(caveDoc.heights),
  Array.from(heightSnapshot),
  'bakePathsToTerrain excludes cave-tunnel splines from surface height stamping'
);

// 9. Height Bake + 16-bit PNG + Manifest roundtrip + Spline undo
flatDoc.bakeHeightArray(new Float32Array(16 * 16).fill(1.0), 16, 16, 2.0);
assert.ok(Math.abs(flatDoc.sampleHeightBilinear(0, 0) - 3.0) < 1e-4, 'Height relief bake delta accurate');

const { pngBytes, minY, maxY } = encodeHeightmap16BitPng(doc.heights, GRID_SIZE, GRID_SIZE);
assert.deepEqual(Array.from(pngBytes.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10], 'Valid PNG header');
assert.equal(String.fromCharCode(...pngBytes.subarray(12, 16)), 'IHDR');
assert.equal(pngBytes[24], 16, 'IHDR bitDepth == 16');
assert.equal(pngBytes[25], 0, 'IHDR grayscale colorType == 0');
assert.ok(maxY > minY);

const exported = doc.toManifest();
const reloaded = new TerrainDocument('flat');
reloaded.loadManifest(exported);
assert.equal(reloaded.textureMixerLayers.length, 4);
assert.equal(reloaded.heightDisplacement.assetId, doc.heightDisplacement.assetId);
assert.ok(Math.abs(reloaded.sampleHeightBilinear(0, 0) - doc.sampleHeightBilinear(0, 0)) < 1e-4);

flatDoc.paths.push({
  id: 'road-1',
  name: 'Test Road',
  kind: 'road',
  width: 4,
  shoulderWidth: 3,
  depthOffset: 0,
  points: [
    { x: -10, y: 3, z: 0 },
    { x: 10, y: 3, z: 0 },
  ],
});
assert.ok(flatDoc.updateSplinePath('road-1', { width: 7.5, depthOffset: -0.6 }, true));
assert.equal(flatDoc.paths[0].width, 7.5);
assert.ok(flatDoc.undo());
assert.equal(flatDoc.paths[0].width, 4);

// 10. Tool descriptors & asset-manifest verification
assert.ok(Object.keys(TOOL_DESCRIPTORS).length >= 15);
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/assets/asset-manifest.json'), 'utf8'));
assert.equal(manifest.version, 2);
assert.equal(manifest.totalCount, 32);
assert.equal(manifest.categories.textures.length, 8);
assert.equal(manifest.categories['brush-masks'].length, 12);
assert.equal(manifest.categories['brush-tiles'].length, 8);
assert.equal(manifest.categories['height-maps'].length, 4);

// 11. Workspace Sizing Preferences, Ocean Modifier, Bounded Water Clipping & Clay Perimeter Fill
assert.equal('animatedOcean' in DEFAULT_PREFERENCES, false, 'animatedOcean removed from AppPreferences');
assert.equal(DEFAULT_PREFERENCES.toolButtonMinSize, 60, 'Default tool button minimum size is 60px');
assert.equal(DEFAULT_PREFERENCES.interfaceScale, 1.0, 'Default interface scale is 1.0');
const clampedPrefs = sanitizePreferences({ toolButtonMinSize: 200, interfaceScale: 3.0 });
assert.equal(clampedPrefs.toolButtonMinSize, 88, 'toolButtonMinSize clamps at 88');
assert.equal(clampedPrefs.interfaceScale, 1.35, 'interfaceScale clamps at 1.35');
const minPrefs = sanitizePreferences({ toolButtonMinSize: 12, interfaceScale: 0.2 });
assert.equal(minPrefs.toolButtonMinSize, 44, 'toolButtonMinSize clamps at 44');
assert.equal(minPrefs.interfaceScale, 0.8, 'interfaceScale clamps at 0.8');

assert.equal(DEFAULT_PREFERENCES.fpvEdgeShadowOpacity, 0.55);
assert.equal(DEFAULT_PREFERENCES.fpvEdgeGlowColor, '#38bdf8');
assert.equal(DEFAULT_PREFERENCES.fpvEdgeGlowOpacity, 0.35);
assert.equal(DEFAULT_PREFERENCES.orbitPolarLockEnabled, false);
assert.equal(DEFAULT_PREFERENCES.diagnosticPreloaderEnabled, true);
const fpvPrefs = sanitizePreferences({
  fpvEdgeShadowOpacity: 1.5,
  fpvEdgeGlowColor: '#34D399',
  fpvEdgeGlowOpacity: -0.2,
  orbitPolarLockEnabled: true,
  diagnosticPreloaderEnabled: false,
});
assert.equal(fpvPrefs.fpvEdgeShadowOpacity, 1);
assert.equal(fpvPrefs.fpvEdgeGlowColor, '#34d399');
assert.equal(fpvPrefs.fpvEdgeGlowOpacity, 0);
assert.equal(fpvPrefs.orbitPolarLockEnabled, true);
assert.equal(fpvPrefs.diagnosticPreloaderEnabled, false);

// Outward ocean distance radius: 64m landscape floor, custom values extend outward (up to 512m)
assert.equal(LANDSCAPE_WATER_BASE_RADIUS, 64);
assert.equal(MAX_WATER_RADIUS, 512);
const belowBaseClamp = clampWaterRadius(24, HALF_WORLD);
assert.equal(belowBaseClamp.clamped, true, 'Values below landscape base clamp up to 64m');
assert.equal(belowBaseClamp.effective, HALF_WORLD);
assert.equal(belowBaseClamp.addedDistance, 0);

const outwardExtend = clampWaterRadius(120, HALF_WORLD);
assert.equal(outwardExtend.clamped, false, 'Added ocean distance extends outward past 64m landscape');
assert.equal(outwardExtend.effective, 120);
assert.equal(outwardExtend.addedDistance, 56);
assert.equal(resolveOceanAddedDistance(96, HALF_WORLD), 32);

const hugeExtendClamp = clampWaterRadius(900, HALF_WORLD);
assert.equal(hugeExtendClamp.clamped, true);
assert.equal(hugeExtendClamp.effective, MAX_WATER_RADIUS);

// Plane mode: strictly 1x1 flat regardless of waveTime or subdivision
const planeEnv = {
  ...doc.environment,
  waterEnabled: true,
  waterLevel: 2.25,
  waterSurfaceMode: 'plane',
  waterWaveAnimation: false,
  waterTextureAnimation: true,
  waterRadius: 64,
};
const planeMeshT0 = buildWaterPlaneExportMesh(planeEnv, false, 0.0);
const planeMeshT5 = buildWaterPlaneExportMesh(planeEnv, false, 5.0);
assert.equal(planeMeshT0.isFlat, true);
assert.equal(planeMeshT0.subdivisions, 1);
assert.equal(planeMeshT0.triangleCount, 2);
for (let i = 1; i < planeMeshT0.positions.length; i += 3) {
  assert.ok(Math.abs(planeMeshT0.positions[i] - 2.25) < 1e-5, 'Plane vertex Y stays exact waterLevel');
}
assert.deepEqual(
  Array.from(planeMeshT0.positions),
  Array.from(planeMeshT5.positions),
  'Texture animation mode does not deform Plane geometry'
);
assert.ok(
  Math.abs(planeMeshT0.bounds.maxX - 64) < 1e-4 && Math.abs(planeMeshT0.bounds.maxZ - 64) < 1e-4,
  'Default water plane fits exact landscape base radius'
);

// Ocean mode: capability-bounded subdivision, outward distance extension & deterministic wave height
const swSub = capOceanSubdivision(96, 'advanced', true);
assert.equal(swSub.effective, 32, 'Software GL caps Ocean subdivision at 32');
assert.equal(swSub.wasCapped, true);

const oceanEnv = {
  ...planeEnv,
  waterSurfaceMode: 'ocean',
  waterWaveAnimation: true,
  waterRadius: 112, // +48m outward beyond 64m landscape edge
  oceanModifier: {
    subdivision: 48,
    waveScale: 1.2,
    waveAmplitude: 0.6,
    waveDirectionDeg: 35,
    waveSpeed: 1.4,
    waveDetail: 3,
    seed: 9123,
  },
};
const oceanMesh = buildWaterPlaneExportMesh(oceanEnv, false, 1.5);
assert.equal(oceanMesh.isFlat, false);
assert.equal(oceanMesh.subdivisions, 48);
assert.equal(oceanMesh.effectiveRadius, 112);
assert.ok(
  Math.abs(oceanMesh.bounds.maxX - 112) < 1e-4 && Math.abs(oceanMesh.bounds.minX - (-112)) < 1e-4,
  'Ocean waterRadius extends outward past 64m landscape perimeter'
);
const waveRef = evaluateOceanWaveHeight(
  oceanMesh.positions[0],
  oceanMesh.positions[2],
  1.5,
  oceanEnv.oceanModifier
);
assert.ok(
  Math.abs(oceanMesh.positions[1] - (oceanEnv.waterLevel + waveRef)) < 1e-4,
  'Ocean mesh vertex Y matches deterministic CPU evaluateOceanWaveHeight'
);

// Water & export manifest roundtrip
const waterDoc = new TerrainDocument('alpine');
waterDoc.environment.waterSurfaceMode = 'ocean';
waterDoc.environment.waterWaveAnimation = true;
waterDoc.environment.waterTextureAnimation = true;
waterDoc.environment.waterOpacity = 0.58;
waterDoc.environment.waterRadius = 104;
waterDoc.environment.oceanModifier.waveAmplitude = 0.72;
waterDoc.exportOptions.includeWaterSurface = false;
waterDoc.exportOptions.perimeterFill = {
  enabled: true,
  previewInViewport: true,
  bottomLevel: -3.5,
  downwardDepth: 6.0,
  outwardExtension: 3.0,
};
const waterManifest = waterDoc.toManifest();
const waterReloaded = new TerrainDocument('flat');
waterReloaded.loadManifest(waterManifest);
assert.equal(waterReloaded.environment.waterSurfaceMode, 'ocean');
assert.equal(waterReloaded.environment.waterWaveAnimation, true);
assert.equal(waterReloaded.environment.waterTextureAnimation, true);
assert.ok(Math.abs(waterReloaded.environment.waterOpacity - 0.58) < 1e-4);
assert.equal(waterReloaded.environment.waterRadius, 104);
assert.ok(Math.abs(waterReloaded.environment.oceanModifier.waveAmplitude - 0.72) < 1e-4);
assert.equal(waterReloaded.exportOptions.includeWaterSurface, false);
assert.equal(waterReloaded.exportOptions.perimeterFill.enabled, true);
assert.equal(waterReloaded.exportOptions.perimeterFill.outwardExtension, 3.0);

// Four-sided perimeter fill closure + isolated Pure Clay substrate + non-destruction
const clayRgba = generatePureClayRgba(32);
assert.equal(clayRgba.length, 32 * 32 * 4);
let avgR = 0;
let avgG = 0;
let avgB = 0;
for (let p = 0; p < clayRgba.length; p += 4) {
  avgR += clayRgba[p];
  avgG += clayRgba[p + 1];
  avgB += clayRgba[p + 2];
}
const pxCount = 32 * 32;
avgR /= pxCount;
avgG /= pxCount;
avgB /= pxCount;
assert.ok(
  Math.abs(avgR - PURE_CLAY_RGB.r) < 6 &&
    Math.abs(avgG - PURE_CLAY_RGB.g) < 6 &&
    Math.abs(avgB - PURE_CLAY_RGB.b) < 6,
  'Perimeter fill uses exact pure-clay RGB substrate'
);

const unevenHeightsBefore = new Float32Array(waterDoc.heights);
const mixerBefore = JSON.stringify(waterDoc.textureMixerLayers);
const fillMesh = buildFourSidedPerimeterFillMesh(
  waterDoc.heights,
  GRID_SIZE,
  WORLD_SIZE,
  waterDoc.exportOptions.perimeterFill
);
const fillReport = validatePerimeterFillMesh(fillMesh);
assert.equal(fillReport.valid, true, 'Four-sided perimeter fill passes mesh validation');
assert.equal(fillReport.hasNaN, false);
assert.equal(fillReport.invertedWindingCount, 0);
assert.equal(fillReport.sideCount, 4);
assert.ok(fillReport.cornerGapMax < 1e-4, 'All 4 perimeter corners join seamlessly');
assert.ok(Math.abs(fillMesh.bottomY - (-9.5)) < 1e-4, 'bottomY == bottomLevel - downwardDepth');
assert.ok(
  Math.abs(fillReport.bounds.maxX - (HALF_WORLD + 3.0)) < 1e-3 &&
    Math.abs(fillReport.bounds.minX - (-HALF_WORLD - 3.0)) < 1e-3,
  'Outward extension expands perimeter cleanly on all 4 sides'
);
assert.deepEqual(
  Array.from(waterDoc.heights),
  Array.from(unevenHeightsBefore),
  'Perimeter fill is non-destructive to terrain heights'
);
assert.equal(
  JSON.stringify(waterDoc.textureMixerLayers),
  mixerBefore,
  'Perimeter fill never mutates terrain surface Texture Mixer layers'
);

// 12. Sky Mode Exclusivity, Cloud Layers, Cube-Cross Validation & Flat Transparent Water Export
assert.equal(SKY_MODES.length, 6);
for (const mode of SKY_MODES) {
  const skyVis = resolveSkyModeVisibility({ skyMode: mode, cloudsEnabled: true }, true);
  assert.equal(skyVis.activeMode, mode);
  assert.equal(skyVis.volumetricCloudsSupported, false);
  const activeBackgroundSystems = [
    skyVis.proceduralVisible,
    skyVis.gradientVisible,
    skyVis.spaceVisible,
    skyVis.textureSkyboxMode !== null,
  ].filter(Boolean).length;
  assert.equal(activeBackgroundSystems, 1, `Sky mode ${mode} enables strictly one background mode`);
}
const disabledSky = resolveSkyModeVisibility({ skyMode: 'procedural', cloudsEnabled: true }, false);
assert.equal(disabledSky.proceduralVisible, false);
assert.equal(disabledSky.cloudsGroupVisible, false);

const normalizedClouds = normalizeCloudLayers([
  { id: 'c1', name: 'A', type: 'cumulus', enabled: true, coverage: 2, opacity: -1, scale: 50, softness: 0, altitude: 5000, speed: 5, windDirectionDeg: 400 },
  { id: 'c2', name: 'B', type: 'stratus', enabled: true, coverage: 0.4, opacity: 0.5, scale: 3, softness: 0.2, altitude: 100, speed: 0.01, windDirectionDeg: 10 },
  { id: 'c3', name: 'C', type: 'cirrus', enabled: false, coverage: 0.4, opacity: 0.5, scale: 3, softness: 0.2, altitude: 200, speed: 0.01, windDirectionDeg: 10 },
  { id: 'c4', name: 'Extra', type: 'cirrus', enabled: true, coverage: 0.4, opacity: 0.5, scale: 3, softness: 0.2, altitude: 300, speed: 0.01, windDirectionDeg: 10 },
]);
assert.equal(normalizedClouds.length, 3, 'Flat cloud stack is strictly capped at 3 layers');
assert.equal(normalizedClouds[0].altitude, 900);
assert.equal(normalizedClouds[0].coverage, 0.95);
assert.equal(normalizedClouds[0].opacity, 0);

const validCross = validateCubeCrossAssignments(
  [
    { cellIndex: 4, face: 'nx', rotationDeg: 0 },
    { cellIndex: 5, face: 'pz', rotationDeg: 90 },
    { cellIndex: 6, face: 'px', rotationDeg: 0 },
    { cellIndex: 7, face: 'nz', rotationDeg: 180 },
    { cellIndex: 1, face: 'py', rotationDeg: 0 },
    { cellIndex: 9, face: 'ny', rotationDeg: 270 },
  ],
  { offsetX: 0, offsetY: 0, cellWidth: 0.25, cellHeight: 1 / 3 }
);
assert.equal(validCross.valid, true);
const invalidCross = validateCubeCrossAssignments(
  [
    { cellIndex: 4, face: 'nx', rotationDeg: 0 },
    { cellIndex: 5, face: 'nx', rotationDeg: 0 },
  ],
  { offsetX: 0, offsetY: 0, cellWidth: 0.25, cellHeight: 1 / 3 }
);
assert.equal(invalidCross.valid, false);
assert.ok(invalidCross.duplicateFaces.includes('nx'));
assert.ok(invalidCross.missingFaces.includes('px'));

// Even when Ocean mode + wave animation are active in viewport, GLB export water MUST be flat 1x1 transparent plane
const exportFlatEnv = buildFlatWaterExportEnvironment(oceanEnv);
assert.equal(exportFlatEnv.waterSurfaceMode, 'plane');
assert.equal(exportFlatEnv.waterWaveAnimation, false);
const exportedWater = buildFlatWaterExportMesh(oceanEnv);
assert.equal(exportedWater.isFlat, true);
assert.equal(exportedWater.subdivisions, 1);
assert.equal(exportedWater.triangleCount, 2);
for (let i = 1; i < exportedWater.positions.length; i += 3) {
  assert.ok(Math.abs(exportedWater.positions[i] - oceanEnv.waterLevel) < 1e-5, 'Exported water mesh is strictly flat at waterLevel');
}
const waterMatSpec = buildWaterExportMaterialSpec(oceanEnv);
assert.equal(waterMatSpec.transparent, true);
assert.equal(waterMatSpec.alphaMode, 'BLEND');
assert.equal(waterMatSpec.depthWrite, false);
assert.equal(waterMatSpec.doubleSided, true);
assert.ok(Math.abs(waterMatSpec.opacity - 0.8) < 1e-4);

// 13. Unified Surface/Cave Layer Workspace, Contextual Mixer, Domain-Safe Flatten & Opening Blend
{
  const doc = new TerrainDocument('alpine');
  assert.ok(doc.unifiedLayers.length >= 6, 'Unified workspace starts populated with surface & cave layers');
  assert.ok(doc.unifiedLayers.some((l) => l.domain === 'surface'));
  assert.ok(doc.unifiedLayers.some((l) => l.domain === 'cave'));

  // Legacy manifest backward compatibility (manifest saved without unifiedLayers)
  const legacyManifest = doc.toManifest();
  delete legacyManifest.unifiedLayers;
  delete legacyManifest.activeLayerId;
  delete legacyManifest.caveOpeningBlend;
  const legacyLoaded = new TerrainDocument('flat');
  legacyLoaded.loadManifest(legacyManifest);
  assert.equal(legacyLoaded.unifiedLayers.length, migrateLegacyToUnifiedLayers(
    legacyLoaded.textureMixerLayers,
    legacyLoaded.heightDisplacement,
    legacyLoaded.caveData
  ).length);
  assert.equal(legacyLoaded.caveOpeningBlend.enabled, true);

  // New Surface paint layers are software-owned and may start without an external PBR asset.
  const blankLegacyLayer = {
    ...createDefaultMixerLayers()[0],
    materialId: '',
    paintColor: '#a88b68',
  };
  const blankUnifiedLayer = migrateLegacyToUnifiedLayers(
    [blankLegacyLayer],
    doc.heightDisplacement,
    doc.caveData
  )[0];
  assert.equal(blankUnifiedLayer.materialId, '');
  assert.equal(blankUnifiedLayer.paintColor, '#a88b68');
  assert.equal(blankUnifiedLayer.mixerRecipe.sources.length, 0, 'Blank layer has no required gallery material source');
  const blankLayerRoundTrip = syncUnifiedToLegacyState(
    [blankUnifiedLayer],
    [],
    doc.caveData
  );
  assert.equal(blankLayerRoundTrip.mixerLayers[0].materialId, '');
  assert.equal(blankLayerRoundTrip.mixerLayers[0].paintColor, '#a88b68', 'Solid swatch survives layer synchronization');

  // Domain-safe merge/flatten guard (blocks Surface<->Cave and cross-owner Cave)
  const surfLayer = doc.unifiedLayers.find((l) => l.domain === 'surface');
  const caveColA = doc.unifiedLayers.find((l) => l.domain === 'cave' && l.payloadKind === 'cave-colour');
  const caveDisp = doc.unifiedLayers.find((l) => l.domain === 'cave' && l.payloadKind === 'cave-displacement');
  assert.ok(surfLayer && caveColA && caveDisp);

  const crossDomainCheck = validateDomainMerge(doc.unifiedLayers, [surfLayer.id, caveColA.id]);
  assert.equal(crossDomainCheck.ok, false, 'Surface<->Cave flatten must be blocked before mutation');
  const beforeLen = doc.unifiedLayers.length;
  const blockedRes = doc.flattenUnifiedLayers([surfLayer.id, caveColA.id]);
  assert.equal(blockedRes.ok, false);
  assert.equal(doc.unifiedLayers.length, beforeLen, 'Blocked merge never mutates document layers');

  const mixedPayloadRes = doc.flattenUnifiedLayers([caveColA.id, caveDisp.id]);
  assert.equal(mixedPayloadRes.ok, false, 'Colour <-> displacement merge is blocked');

  const otherCaveLayer = {
    ...structuredClone(caveColA),
    id: 'cave-other-owner-layer',
    ownerId: 'cave-other-owner',
  };
  const crossOwnerCheck = validateDomainMerge([...doc.unifiedLayers, otherCaveLayer], [
    caveColA.id,
    otherCaveLayer.id,
  ]);
  assert.equal(crossOwnerCheck.ok, false, 'Different cave ownerId flatten is blocked');

  // Same-domain Cave flatten succeeds and is undoable
  const secondCaveCol = {
    ...structuredClone(caveColA),
    id: 'cave-col-2-test',
    name: 'Secondary Cave Moss',
  };
  doc.commitUnifiedLayersChange('Add Cave Moss Layer', [...doc.unifiedLayers, secondCaveCol], secondCaveCol.id);
  const sameDomainFlat = doc.flattenUnifiedLayers([caveColA.id, secondCaveCol.id]);
  assert.equal(sameDomainFlat.ok, true, 'Same-domain compatible cave layers flatten cleanly');
  doc.undo();
  assert.ok(doc.unifiedLayers.some((l) => l.id === secondCaveCol.id), 'Undo restores pre-flatten layers');

  // Contextual Material Mixer targets EXACT selected Cave layer without topmost-Surface fallback
  const surfaceSnapshotBefore = JSON.stringify(doc.unifiedLayers.filter((l) => l.domain === 'surface'));
  const caveRecipe = createDefaultUnifiedRecipe('cave', 'moss-lichen', 777);
  caveRecipe.sources.push({
    id: 'src-moss-2',
    materialId: 'granite',
    weight: 0.6,
    worldScale: 0.14,
    seed: 778,
  });
  caveRecipe.caveMask.targetClasses = ['ceiling', 'side-wall'];
  const appliedCave = doc.commitUnifiedMixerRecipe(caveColA.id, caveRecipe);
  assert.equal(appliedCave, true);
  assert.equal(
    JSON.stringify(doc.unifiedLayers.filter((l) => l.domain === 'surface')),
    surfaceSnapshotBefore,
    'Contextual Cave Material Mixer never falls back to or mutates Surface layers'
  );
  const updatedCave = doc.unifiedLayers.find((l) => l.id === caveColA.id);
  assert.equal(updatedCave?.mixerRecipe.sources.length, 2);

  // Strict Opacity (visual RGB) vs Layer Fill (grayscale displacement) independence
  const dispSamples = new Float32Array(16 * 16).fill(0.4);
  const lWithDisp = attachGrayscaleDisplacementToLayer(
    {
      ...structuredClone(surfLayer),
      id: 'disp-test-layer',
      ownerId: SURFACE_TERRAIN_OWNER_ID,
      opacity: 1.0,
      layerFill: 100,
    },
    dispSamples,
    16,
    16,
    'Ridge Disp'
  );
  const disp100 = evaluateCombinedGrayscaleDisplacement([lWithDisp], 16, 'surface');
  const dispOpacity20 = evaluateCombinedGrayscaleDisplacement(
    [{ ...lWithDisp, opacity: 0.2 }],
    16,
    'surface'
  );
  assert.deepEqual(
    Array.from(disp100.combinedScalar),
    Array.from(dispOpacity20.combinedScalar),
    'Visual Opacity NEVER alters combined grayscale displacement'
  );
  const dispFill25 = evaluateCombinedGrayscaleDisplacement(
    [{ ...lWithDisp, layerFill: 25 }],
    16,
    'surface'
  );
  assert.ok(
    Math.abs(dispFill25.combinedScalar[0] - disp100.combinedScalar[0] * 0.25) < 1e-4,
    'Layer Fill 25% linearly scales grayscale displacement contribution'
  );
  const dispFillNull = evaluateCombinedGrayscaleDisplacement(
    [{ ...lWithDisp, layerFill: null }],
    16,
    'surface'
  );
  assert.equal(dispFillNull.contributingLayerIds.length, 0, 'layerFill null contributes zero displacement');

  const visFill100 = evaluateVisualLayerComposite([lWithDisp], {
    wx: 4,
    wy: 5,
    wz: 4,
    slopeDeg: 10,
    weights: [1, 0, 0, 0],
  });
  const visFill0 = evaluateVisualLayerComposite([{ ...lWithDisp, layerFill: 0 }], {
    wx: 4,
    wy: 5,
    wz: 4,
    slopeDeg: 10,
    weights: [1, 0, 0, 0],
  });
  assert.deepEqual(visFill100, visFill0, 'Layer Fill NEVER alters visual RGB layer opacity compositing');

  // Cave-Landscape Opening Blend preserves open void apertures & overhangs + undo/redo
  const openVoidSample = evaluateCaveOpeningBlendField(
    {
      wx: 0,
      wy: 2,
      wz: 0.5,
      landscapeHeight: 1.0,
      landscapeNormalY: 0.95,
      caveNormalY: 0.9,
      sdfValue: 1.5, // in open air void
      sdfAbove: -0.4, // solid overhang ceiling above
      entrancePos: { x: 0, y: 2, z: 0 },
    },
    doc.caveOpeningBlend
  );
  assert.equal(openVoidSample.preservesAperture, true);
  assert.equal(openVoidSample.preservesOverhang, true);
  assert.equal(openVoidSample.targetElevationDelta, 0, 'Void interior sdfValue > 0.2 gets zero elevation closure');

  const rimSample = evaluateCaveOpeningBlendField(
    {
      wx: 0,
      wy: 2,
      wz: 1.0,
      landscapeHeight: 0.5,
      landscapeNormalY: 0.95,
      caveNormalY: 0.9,
      sdfValue: -0.6, // solid terrain rim
      sdfAbove: 1.0,
      entrancePos: { x: 0, y: 2, z: 0 },
    },
    doc.caveOpeningBlend
  );
  assert.ok(rimSample.blendWeight > 0 && Math.abs(rimSample.targetElevationDelta) > 0);

  doc.commitCaveOpeningBlendChange('Adjust Opening Blend', {
    ...doc.caveOpeningBlend,
    blendDistance: 5.5,
    materialContinuity: 0.9,
  });
  assert.equal(doc.caveOpeningBlend.blendDistance, 5.5);
  doc.undo();
  assert.equal(doc.caveOpeningBlend.blendDistance, 3.5);
}

// 14. Slice 3: Road/Bridge Standalone Lifecycles, River Atomic Undo, Paint Guide & Open Tunnels
{
  const pDoc = new TerrainDocument('flat');
  const hSnapInit = new Float32Array(pDoc.heights);
  const wSnapInit = new Float32Array(pDoc.weights);

  pDoc.paths.push(
    {
      id: 'road-standalone',
      name: 'Main Highway',
      kind: 'road',
      width: 5,
      shoulderWidth: 2,
      depthOffset: 0,
      roadProfile: { ...DEFAULT_ROAD_PROFILE },
      points: [
        { x: -16, y: 2, z: -4 },
        { x: 0, y: 2, z: 0 },
        { x: 16, y: 2, z: 4 },
      ],
    },
    {
      id: 'bridge-standalone',
      name: 'Stone Overpass',
      kind: 'bridge',
      width: 4.5,
      shoulderWidth: 1.5,
      depthOffset: 3.5,
      bridgeProfile: { ...DEFAULT_BRIDGE_PROFILE, supportMode: 'cantilever', overhangStart: 3, overhangEnd: 3 },
      points: [
        { x: -12, y: 6, z: -12 },
        { x: 0, y: 7, z: -12 },
        { x: 12, y: 6, z: -12 },
      ],
    }
  );

  // Generic bakePathsToTerrain must NEVER bake road, bridge, river, or cave-tunnel
  const bakedTiles = pDoc.bakePathsToTerrain();
  assert.equal(bakedTiles.length, 0, 'bakePathsToTerrain never mutates heights for road or bridge');
  assert.deepEqual(Array.from(pDoc.heights), Array.from(hSnapInit));
  assert.deepEqual(Array.from(pDoc.weights), Array.from(wSnapInit));

  // Road and Bridge standalone mesh generation leaves terrain heights untouched
  const roadMesh = generateRoadMesh(pDoc.paths[0], (wx, wz) => pDoc.sampleHeightBilinear(wx, wz));
  const bridgeMesh = generateBridgeMesh(pDoc.paths[1], (wx, wz) => pDoc.sampleHeightBilinear(wx, wz));
  assert.ok(roadMesh && roadMesh.triangleCount > 20 && roadMesh.name.startsWith('Road_'));
  assert.ok(bridgeMesh && bridgeMesh.triangleCount > 20 && bridgeMesh.name.startsWith('Bridge_'));
  for (let i = 0; i < roadMesh.positions.length; i++) {
    assert.ok(Number.isFinite(roadMesh.positions[i]), 'Road vertex positions are finite');
  }
  for (let i = 0; i < bridgeMesh.positions.length; i++) {
    assert.ok(Number.isFinite(bridgeMesh.positions[i]), 'Bridge vertex positions are finite');
  }
  assert.deepEqual(Array.from(pDoc.heights), Array.from(hSnapInit));

  // Separate explicit Road Levelling corridor utility works and is undoable
  const levelPathBefore = pDoc.paths[0].points[0].y;
  pDoc.heights[Math.floor(GRID_SIZE / 2) * GRID_SIZE + Math.floor(GRID_SIZE / 2)] = 8.0;
  const leveledTiles = pDoc.applyRoadLevelingCorridor('road-standalone');
  assert.ok(leveledTiles.length > 0);
  assert.ok(Math.abs(pDoc.sampleHeightBilinear(0, 0) - levelPathBefore) < 0.25, 'Road levelling grades under road corridor');
  assert.ok(pDoc.undo());
  assert.ok(pDoc.sampleHeightBilinear(0, 0) > 7.0, 'Road levelling undo restores previous elevation');

  // Shared Paint Path Guide modulates weights along existing road spline without duplicating path
  const pathCountBeforePaint = pDoc.paths.length;
  const wTouched = new Map();
  const guidedTiles = pDoc.applyMaterialBrushSegment(
    0,
    0,
    0,
    0,
    2,
    { ...brush, radius: 4, strength: 0.85 },
    wTouched,
    {
      path: pDoc.paths[0],
      state: { ...DEFAULT_PAINT_PATH_GUIDE, pathId: 'road-standalone', snapEnabled: true, falloffWidth: 2.0 },
    }
  );
  assert.ok(guidedTiles.length > 0 && wTouched.size > 0);
  assert.equal(pDoc.paths.length, pathCountBeforePaint, 'Guided material paint reuses existing SplinePath without duplication');

  // River configurator: curve continuity, asymmetric bank carving, atomic removal + 1-step Undo
  assert.equal(evaluateRiverBankCurve(DEFAULT_RIVER_PROFILE.bankCurvePoints, 0, 'smooth', 1.4), 0);
  assert.equal(evaluateRiverBankCurve(DEFAULT_RIVER_PROFILE.bankCurvePoints, 1, 'terraced', 1.4), 1);

  pDoc.paths.push({
    id: 'river-guide-1',
    name: 'Test River',
    kind: 'river',
    width: 4,
    shoulderWidth: 2,
    depthOffset: 0,
    riverProfile: {
      ...structuredClone(DEFAULT_RIVER_PROFILE),
      bedWidth: 3.0,
      bedDepth: 2.4,
      bankLeftWidth: 2.0,
      bankRightWidth: 6.0,
      asymmetry: 0.5,
      elevationMode: 'follow-terrain',
    },
    points: [
      { x: 0, y: 0, z: -20 },
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 20 },
    ],
  });
  const preRiverCenterH = pDoc.sampleHeightBilinear(0, 0);
  const preRiverPathCount = pDoc.paths.length;
  const riverTiles = pDoc.applyRiverPath('river-guide-1');
  assert.ok(riverTiles.length > 0);
  assert.ok(pDoc.sampleHeightBilinear(0, 0) < preRiverCenterH - 1.5, 'River carves deep channel bed');
  assert.equal(
    pDoc.paths.some((p) => p.id === 'river-guide-1'),
    false,
    'Apply River removes temporary river guide spline cleanly'
  );
  assert.ok(pDoc.undo(), 'River apply supports atomic 1-step undo');
  assert.equal(pDoc.paths.length, preRiverPathCount, 'Atomic river Undo restores removed river guide spline');
  assert.ok(Math.abs(pDoc.sampleHeightBilinear(0, 0) - preRiverCenterH) < 1e-4, 'Atomic river Undo restores heightfield');

  // Open-Ended Cave Tunnel across volume boundary + PerimeterClayFill aperture subtraction + Formations gate
  const tunDoc = new TerrainDocument('flat');
  // Fill SDF volume around North/South corridor with solid ground up to y=8
  const [nx, ny, nz] = SDF_DIMS;
  const [ox, oy, oz] = SDF_ORIGIN;
  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      const wy = oy + y * SDF_VOXEL_SIZE;
      for (let x = 0; x < nx; x++) {
        tunDoc.sdf[(z * ny + y) * nx + x] = wy <= 8.0 ? -2.0 : 2.0;
      }
    }
  }

  tunDoc.paths.push({
    id: 'open-tun-1',
    name: 'Through Tunnel',
    kind: 'cave-tunnel',
    width: 5.0,
    height: 4.0,
    shoulderWidth: 2.0,
    depthOffset: 0,
    profileShape: 'arched',
    roofCurvature: 0.75,
    floorFlatness: 0.65,
    tunnelConfig: {
      ...structuredClone(DEFAULT_TUNNEL_CONFIG),
      smoothnessRoughness: 0.2,
      roughnessFormationThreshold: 0.5,
      openBoundaryAllowed: true,
      formations: {
        ...structuredClone(DEFAULT_TUNNEL_CONFIG.formations),
        enabled: true,
        visible: true,
        seed: 7071,
      },
    },
    points: [
      { x: 0, y: 3.0, z: -HALF_WORLD },
      { x: 0, y: 3.0, z: 0 },
      { x: 0, y: 3.0, z: HALF_WORLD },
    ],
  });

  const openRep = tunDoc.generateCaveTunnelSdf('open-tun-1');
  assert.ok(openRep.modifiedVoxels > 40, 'Open tunnel carves SDF volume');
  assert.ok(
    openRep.intentionalBoundaryOpenings.some((s) => s.includes('north')) &&
      openRep.intentionalBoundaryOpenings.some((s) => s.includes('south')),
    'Detects open portal exits at SDF volume boundaries'
  );
  // Check exact boundary voxels z=0 and z=nz-1 are carved (>0 open void) without boundary cap!
  const centerVx = Math.round((0 - ox) / SDF_VOXEL_SIZE);
  const centerVy = Math.round((3.0 - oy) / SDF_VOXEL_SIZE);
  assert.ok(tunDoc.sdf[(0 * ny + centerVy) * nx + centerVx] > 0, 'North boundary z=0 stays open without cap');
  assert.ok(tunDoc.sdf[((nz - 1) * ny + centerVy) * nx + centerVx] > 0, 'South boundary z=nz-1 stays open without cap');
  // Below roughness threshold (0.2 < 0.5) => NO formations generated even with enabled=true
  assert.equal(tunDoc.tunnelFormations.length, 0, 'Formations remain empty below roughnessFormationThreshold');

  // Bump smoothnessRoughness above threshold => deterministic roughness SDF shift + formations spawn
  tunDoc.paths[0].tunnelConfig.smoothnessRoughness = 0.78;
  const roughRep = tunDoc.generateCaveTunnelSdf('open-tun-1');
  assert.ok(roughRep.modifiedVoxels >= 0);
  const formsA = generateSeededTunnelFormations(tunDoc.paths[0], tunDoc.sdf, SDF_DIMS, SDF_ORIGIN, SDF_VOXEL_SIZE);
  const formsB = generateSeededTunnelFormations(tunDoc.paths[0], tunDoc.sdf, SDF_DIMS, SDF_ORIGIN, SDF_VOXEL_SIZE);
  assert.ok(formsA.length > 0, 'Opt-in formations generate once roughness >= threshold');
  assert.deepEqual(formsA, formsB, 'Seeded tunnel formations are deterministic');

  // PerimeterClayFill subtracts matching open tunnel portal apertures
  const apertures = detectTunnelPerimeterApertures(tunDoc.paths, WORLD_SIZE, -6.0);
  assert.ok(apertures.some((a) => a.side === 'north') && apertures.some((a) => a.side === 'south'));
  const fillWithoutTun = buildFourSidedPerimeterFillMesh(
    tunDoc.heights,
    GRID_SIZE,
    WORLD_SIZE,
    { enabled: true, previewInViewport: true, bottomLevel: -2, downwardDepth: 4, outwardExtension: 2 },
    []
  );
  const fillWithTun = buildFourSidedPerimeterFillMesh(
    tunDoc.heights,
    GRID_SIZE,
    WORLD_SIZE,
    { enabled: true, previewInViewport: true, bottomLevel: -2, downwardDepth: 4, outwardExtension: 2 },
    apertures
  );
  assert.equal(fillWithoutTun.subtractedApertureCount, 0);
  assert.ok(fillWithTun.subtractedApertureCount > 0, 'PerimeterClayFill subtracts open tunnel portals');
  assert.ok(
    fillWithTun.intentionalOpenings.some((s) => s.startsWith('north:')) &&
      fillWithTun.intentionalOpenings.some((s) => s.startsWith('south:')),
    'PerimeterClayFill records north and south subtracted tunnel portals'
  );
  const fillWithTunReport = validatePerimeterFillMesh(fillWithTun);
  assert.equal(fillWithTunReport.valid, true, 'PerimeterClayFill with tunnel apertures remains winding-valid');
}

// 15. Slice 4: Volcanic Virtual Feature Pins (Vent & Hornito vs Crater)
console.log('15. Testing Volcanic Virtual Feature Pins (1..3 hornitos, seed depth, crater 1:1, manifest round-trip)...');
{
  const layoutCounts = new Set();
  const seedDepths = new Set();
  for (const seed of [101, 202, 303, 404, 505, 606, 707, 4109, 9876]) {
    const lay = deriveVentHornitoLayout(seed);
    assert.ok(lay.structureCount >= 1 && lay.structureCount <= 3, `Hornito count strictly 1..3 (got ${lay.structureCount})`);
    assert.equal(lay.structures.length, lay.structureCount);
    assert.ok(lay.internalSeedDepth > 0.5 && lay.internalSeedDepth < 2.2);
    layoutCounts.add(lay.structureCount);
    seedDepths.add(Number(lay.internalSeedDepth.toFixed(4)));
  }
  assert.ok(layoutCounts.size >= 2, 'Distinct seeds vary hornito cluster structure counts across 1..3');
  assert.ok(seedDepths.size >= 4, 'Distinct seeds derive varied internal depths without manual parameter');

  const vDoc = new TerrainDocument('alpine');
  const vhPin = vDoc.addVolcanicPin({
    id: 'pin-vh-1',
    name: 'Vent & Hornito Cluster',
    pinType: 'vent-hornito',
    enabled: true,
    domain: 'surface',
    ownerId: SURFACE_TERRAIN_OWNER_ID,
    position: { x: 4, y: 2.5, z: -3 },
    surfaceNormal: { x: 0, y: 1, z: 0 },
    rotationDeg: 0,
    seed: 4109,
    seedLocked: false,
    hostBlend: 0.65,
  });
  assert.equal(vhPin.pinType, 'vent-hornito');
  assert.equal('craterParams' in vhPin, false, 'vent-hornito pin carries no crater parameters');
  assert.equal('depth' in vhPin || 'manualDepth' in vhPin, false, 'vent-hornito carries zero manual depth overrides');

  const vhMesh = buildVentHornitoPinMesh(vhPin);
  assert.ok(vhMesh.triangleCount > 40 && vhMesh.structureCount >= 1 && vhMesh.structureCount <= 3);
  for (let i = 0; i < vhMesh.positions.length; i++) {
    assert.ok(Number.isFinite(vhMesh.positions[i]), 'Hornito positions finite');
  }
  // Verify PureClay-compatible linear vertex colors [0..1]
  for (let i = 0; i < vhMesh.colors.length; i++) {
    assert.ok(vhMesh.colors[i] >= 0 && vhMesh.colors[i] <= 1, 'Hornito PureClay vertex colors normalized');
  }

  const craterPin = vDoc.addVolcanicPin({
    id: 'pin-crater-1',
    name: 'Procedural Crater',
    pinType: 'crater',
    enabled: true,
    domain: 'cave',
    ownerId: 'cave-1',
    position: { x: -12, y: 3.0, z: 6 },
    surfaceNormal: { x: 0.1, y: 0.99, z: 0 },
    rotationDeg: 0,
    seed: 2048,
    seedLocked: false,
    hostBlend: 0.65,
    craterParams: { ...DEFAULT_CRATER_PARAMS },
  });
  assert.equal(craterPin.pinType, 'crater');
  assert.equal(craterPin.domain, 'cave');
  const craterMeshShallow = buildCraterPinMesh(craterPin);
  const craterMeshDeep = buildCraterPinMesh({
    ...craterPin,
    craterParams: { ...DEFAULT_CRATER_PARAMS, rimRadius: 11.0, bowlDepth: 6.5 },
  });
  assert.equal(craterMeshShallow.structureCount, 1, 'Crater pin strictly generates 1 crater');
  assert.ok(craterMeshDeep.triangleCount === craterMeshShallow.triangleCount);
  assert.ok(
    Math.min(...Array.from(craterMeshDeep.positions).filter((_, idx) => idx % 3 === 1)) <
      Math.min(...Array.from(craterMeshShallow.positions).filter((_, idx) => idx % 3 === 1)),
    'Deeper crater bowlDepth produces deeper procedural depression'
  );

  assert.equal(vDoc.volcanicPins.length, 2);
  vDoc.updateVolcanicPin(vhPin.id, { hostBlend: 0.92 }, 'Adjust Host Blend');
  assert.ok(Math.abs(vDoc.volcanicPins[0].hostBlend - 0.92) < 1e-5);
  assert.ok(vDoc.undo(), 'Undo restores volcanic pin hostBlend');
  assert.ok(Math.abs(vDoc.volcanicPins[0].hostBlend - 0.65) < 1e-5);
  assert.ok(vDoc.redo(), 'Redo reapplies volcanic pin hostBlend');
  assert.ok(Math.abs(vDoc.volcanicPins[0].hostBlend - 0.92) < 1e-5);

  // Manifest roundtrip preserves pin domain, ownerId, and normalized values
  const manifest = vDoc.toManifest();
  const rehydrated = new TerrainDocument('flat');
  rehydrated.loadManifest(manifest);
  assert.equal(rehydrated.volcanicPins.length, 2);
  assert.equal(rehydrated.volcanicPins[0].pinType, 'vent-hornito');
  assert.equal(rehydrated.volcanicPins[1].pinType, 'crater');
  assert.equal(rehydrated.volcanicPins[1].domain, 'cave');
}

// 16. Slice 5: Procedural Vegetation Cards, Positive vs Inverse Clumping, Exclusion Redistribution & Export Grouping
console.log('16. Testing Procedural Vegetation Cards, Distribution Clumping, Exclusion Mask & Source Export Grouping...');
{
  const grassRgba = generateStarterGrassBladeRgba(64);
  const flowerRgba = generateStarterFlowerBlossomRgba(64);
  const grassReport = validatePngCardBuffer(64, 64, grassRgba, grassRgba.byteLength);
  assert.equal(grassReport.valid, true);
  assert.equal(grassReport.hasAlphaChannel, true);
  assert.equal(grassReport.opaqueBackgroundWarning, false);

  // Fully opaque solid plate flagged as opaqueBackgroundWarning >= 0.992
  const opaqueRgba = new Uint8Array(32 * 32 * 4).fill(255);
  const opaqueReport = validatePngCardBuffer(32, 32, opaqueRgba, opaqueRgba.byteLength);
  assert.equal(opaqueReport.opaqueBackgroundWarning, true);

  // Bad dims rejected
  const badDimReport = validatePngCardBuffer(8, 8, new Uint8Array(8 * 8 * 4), 256);
  assert.equal(badDimReport.valid, false);

  const tpl = createDefaultProceduralVegetationTemplate('veg-tpl-verify', 'Meadow Verify', 5150);
  const compiledA = compileProceduralCardCluster(tpl);
  const compiledB = compileProceduralCardCluster(tpl);
  assert.deepEqual(compiledA, compiledB, 'compileProceduralCardCluster is deterministic per seed');
  assert.ok(compiledA.cardQuads.length >= 2);
  assert.ok(compiledA.boundingRadius >= 0.45 && compiledA.boundingRadius <= 2.0);

  // Composite atlas preserves transparent background pixels (alpha === 0) without baked bg color
  const atlas = buildCompositeVegetationCardTexture(grassRgba, 64, 64, flowerRgba, 64, 64, tpl, 64);
  assert.equal(atlas.width, 128);
  assert.equal(atlas.height, 64);
  assert.equal(atlas.rgba[3], 0, 'Atlas top-left corner remains pure transparent alpha without baked color');

  // Whole-field distribution: Positive (+0.85) clumping vs Inverse/Negative (-0.85) even repulsion
  const vDoc = new TerrainDocument('flat');
  const posCfg = { ...createDefaultWholeFieldConfig(), targetCount: 160, clumpingFactor: 0.85, maxSlopeDeg: 45 };
  const negCfg = { ...createDefaultWholeFieldConfig(), targetCount: 160, clumpingFactor: -0.85, maxSlopeDeg: 45 };

  const posInst = distributeWholeFieldInstances({
    layerId: 'layer-pos',
    sourceId: tpl.id,
    config: posCfg,
    seed: 901,
    heights: vDoc.heights,
    gridSize: GRID_SIZE,
    worldSize: WORLD_SIZE,
  });
  const negInst = distributeWholeFieldInstances({
    layerId: 'layer-neg',
    sourceId: tpl.id,
    config: negCfg,
    seed: 901,
    heights: vDoc.heights,
    gridSize: GRID_SIZE,
    worldSize: WORLD_SIZE,
  });
  assert.equal(posInst.length, 160);
  assert.equal(negInst.length, 160);

  const posStats = computeNearestNeighborStats(posInst);
  const negStats = computeNearestNeighborStats(negInst);
  assert.ok(
    negStats.meanNearestDist > posStats.meanNearestDist * 1.25,
    `Negative/inverse clumping (${negStats.meanNearestDist.toFixed(2)}m) spreads particles further apart than positive clumping (${posStats.meanNearestDist.toFixed(2)}m)`
  );

  // Exact-count exclusion zone painting + redistribution keeps particle count steady in unmasked region
  const exclLayer = {
    id: 'veg-excl-test',
    name: 'Meadow Exclusion Field',
    visible: true,
    previewOnly: false,
    distributionMode: 'whole-field',
    sourceKind: 'procedural-cards',
    templateId: tpl.id,
    glbKind: null,
    seed: 710,
    seedLocked: false,
    wholeField: { ...createDefaultWholeFieldConfig(), sizingMode: 'exact-count', targetCount: 120 },
    glbJitter: null,
    exclusionMaskBase64: null,
    exclusionMaskSize: 64,
    instances: posInst.slice(0, 120),
  };
  const exclPaint = paintExclusionMaskAt(exclLayer, 0, 0, 18, WORLD_SIZE, true);
  exclLayer.exclusionMaskBase64 = exclPaint.maskBase64;
  const maskBytes = decodeExclusionMask(exclLayer);
  const redistributed = distributeWholeFieldInstances({
    layerId: exclLayer.id,
    sourceId: tpl.id,
    config: exclLayer.wholeField,
    seed: exclLayer.seed,
    heights: vDoc.heights,
    gridSize: GRID_SIZE,
    worldSize: WORLD_SIZE,
    exclusionMask: maskBytes,
    exclusionMaskSize: 64,
  });
  assert.equal(redistributed.length, 120, 'exact-count redistributes target count outside painted exclusion mask');
  assert.ok(
    redistributed.every((p) => Math.hypot(p.x, p.z) >= 16.0),
    'Redistributed instances strictly avoid painted circular exclusion zone'
  );

  // GLB layer exposes ONLY jitter controls & export groups strictly separate by source type
  const glbJitter = createDefaultGlbJitter();
  assert.deepEqual(Object.keys(glbJitter).sort(), ['positionJitter', 'rotationJitterDeg', 'scaleJitter']);

  const exportGroups = groupVegetationForExport([
    { ...exclLayer, id: 'cards-a', instances: redistributed.slice(0, 20) },
    { ...exclLayer, id: 'cards-b', distributionMode: 'manual-spray', instances: redistributed.slice(20, 35) },
    { ...exclLayer, id: 'cards-hidden', visible: false, instances: redistributed.slice(0, 10) },
    { ...exclLayer, id: 'cards-preview', previewOnly: true, instances: redistributed.slice(0, 10) },
    {
      ...exclLayer,
      id: 'glb-pine-1',
      sourceKind: 'glb-vegetation',
      templateId: null,
      glbKind: 'pine',
      glbJitter,
      instances: redistributed.slice(35, 45),
    },
  ]);
  assert.equal(exportGroups.length, 2, 'Export groups strictly by source vegetation type (1 cards group + 1 GLB pine group)');
  const cardGrp = exportGroups.find((g) => g.groupName === `VegGroup_Cards_${tpl.id}`);
  const glbGrp = exportGroups.find((g) => g.groupName === 'VegGroup_GLB_pine');
  assert.ok(cardGrp && glbGrp);
  assert.equal(cardGrp.instances.length, 35, 'Hidden & previewOnly layers excluded; compatible card layers grouped together');
  assert.equal(glbGrp.instances.length, 10);

  // TerrainDocument undo/redo + toManifest/loadManifest round-trip
  const vegNext = structuredClone(vDoc.vegetationSystem);
  vegNext.templates.push(tpl);
  vegNext.particleLayers.push({ ...exclLayer, instances: redistributed });
  vegNext.activeTemplateId = tpl.id;
  vegNext.activeParticleLayerId = exclLayer.id;
  vDoc.commitVegetationChange('Add Meadow Card Layer', vegNext);
  assert.equal(vDoc.vegetationSystem.particleLayers.length, 1);

  assert.ok(vDoc.undo(), 'Undo removes committed vegetation layer');
  assert.equal(vDoc.vegetationSystem.particleLayers.length, 0);
  assert.ok(vDoc.redo(), 'Redo restores committed vegetation layer');
  assert.equal(vDoc.vegetationSystem.particleLayers.length, 1);

  const vegManifest = vDoc.toManifest();
  const vegReloaded = new TerrainDocument('flat');
  vegReloaded.loadManifest(vegManifest);
  assert.equal(vegReloaded.vegetationSystem.particleLayers.length, 1);
  assert.equal(vegReloaded.vegetationSystem.particleLayers[0].instances.length, 120);
  assert.equal(vegReloaded.vegetationSystem.templates.some((t) => t.id === tpl.id), true);
}

console.log('All JS engine & parity verification checks passed.');
} finally {
  fs.rmSync(outDir, { recursive: true, force: true });
}
