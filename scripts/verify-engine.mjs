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
    'src/engine/BrushMaskSampler.ts',
    'src/engine/TextureMixer.ts',
    'src/engine/SurfaceNets.ts',
    'src/engine/toolDescriptors.ts',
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
const { TerrainDocument, GRID_SIZE, SDF_DIMS, SDF_ORIGIN, SDF_VOXEL_SIZE } = await import(
  pathToFileURL(path.join(engineDir, 'TerrainDocument.js')).href
);
const { sharedBrushMaskSampler } = await import(
  pathToFileURL(path.join(engineDir, 'BrushMaskSampler.js')).href
);
const { createDefaultMixerLayers, evaluateCpuTextureMixer } = await import(
  pathToFileURL(path.join(engineDir, 'TextureMixer.js')).href
);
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

// 4. Texture Mixer CPU verification
const mixerLayers = createDefaultMixerLayers();
assert.equal(mixerLayers.length, 4);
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
const soloLayers = mixerLayers.map((l, idx) => (idx === 2 ? { ...l, solo: true } : l));
const soloOut = evaluateCpuTextureMixer(
  soloLayers,
  { wx: 4, wy: 5, wz: -3, slopeNorm: 0.1, weights: [0.75, 0, 0.25, 0] },
  palette
);
assert.ok(soloOut.r > soloOut.b && soloOut.r > soloOut.g, 'Mixer solo isolates sandstone');

// 5. Volumetric SurfaceNets + Height Bake + 16-bit PNG + Manifest roundtrip
const sdfTouched = new Map();
assert.ok(flatDoc.applyVolumetricBrush('add-solid', { x: 0, y: 4, z: 0 }, 4.5, 1.0, sdfTouched, brush));
const sdfMesh = buildSurfaceNetsMesh(flatDoc.sdf, SDF_DIMS, SDF_ORIGIN, SDF_VOXEL_SIZE);
assert.ok(sdfMesh.triangleCount > 20, 'SurfaceNets generates valid triangles');

flatDoc.bakeHeightArray(new Float32Array(16 * 16).fill(1.0), 16, 16, 2.0);
assert.ok(Math.abs(flatDoc.sampleHeightBilinear(0, 0) - 3.0) < 1e-4, 'Height relief bake delta accurate');

const { pngBytes, minY, maxY } = encodeHeightmap16BitPng(doc.heights, GRID_SIZE, GRID_SIZE);
assert.deepEqual(Array.from(pngBytes.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10], 'Valid PNG header');
assert.equal(String.fromCharCode(...pngBytes.subarray(12, 16)), 'IHDR');
assert.equal(pngBytes[24], 16, 'IHDR bitDepth == 16');
assert.equal(pngBytes[25], 0, 'IHDR grayscale colorType == 0');
assert.ok(maxY > minY);

// Project manifest save/reload roundtrip including mixerLayers + heightDisplacement
const exported = doc.toManifest();
const reloaded = new TerrainDocument('flat');
reloaded.loadManifest(exported);
assert.equal(reloaded.textureMixerLayers.length, 4);
assert.equal(reloaded.heightDisplacement.assetId, doc.heightDisplacement.assetId);
assert.ok(Math.abs(reloaded.sampleHeightBilinear(0, 0) - doc.sampleHeightBilinear(0, 0)) < 1e-4);

// Spline edit + undo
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

// Tool descriptors & asset-manifest verification
assert.ok(Object.keys(TOOL_DESCRIPTORS).length >= 15);
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/assets/asset-manifest.json'), 'utf8'));
assert.equal(manifest.version, 2);
assert.equal(manifest.totalCount, 32);
assert.equal(manifest.categories.textures.length, 8);
assert.equal(manifest.categories['brush-masks'].length, 12);
assert.equal(manifest.categories['brush-tiles'].length, 8);
assert.equal(manifest.categories['height-maps'].length, 4);

console.log('All JS engine & parity verification checks passed.');
} finally {
  fs.rmSync(outDir, { recursive: true, force: true });
}
