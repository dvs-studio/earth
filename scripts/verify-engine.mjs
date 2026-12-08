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
    'src/engine/WaterAndExport.ts',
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
const {
  LANDSCAPE_WATER_BASE_RADIUS,
  MAX_WATER_RADIUS,
  PURE_CLAY_RGB,
  clampWaterRadius,
  capOceanSubdivision,
  evaluateOceanWaveHeight,
  buildWaterPlaneExportMesh,
  generatePureClayRgba,
  buildFourSidedPerimeterFillMesh,
  resolveOceanAddedDistance,
  validatePerimeterFillMesh,
} = await import(pathToFileURL(path.join(engineDir, 'WaterAndExport.js')).href);
const { sharedBrushMaskSampler } = await import(
  pathToFileURL(path.join(engineDir, 'BrushMaskSampler.js')).href
);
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
const tunReport = applyCaveTunnelToDenseSdf(caveDoc.sdf, SDF_DIMS, SDF_ORIGIN, SDF_VOXEL_SIZE, tunnelPath);
assert.ok(tunReport.resampledPoints >= 4, 'Swept-SDF tunnel resamples spine smoothly');

caveDoc.paths.push(tunnelPath);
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

console.log('All JS engine & parity verification checks passed.');
} finally {
  fs.rmSync(outDir, { recursive: true, force: true });
}
