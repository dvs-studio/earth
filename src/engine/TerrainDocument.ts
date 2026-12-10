import { sharedBrushMaskSampler } from './BrushMaskSampler';
import { createNewCaveDocument, NewCaveOptions } from './CaveSystem';
import {
  applyCaveTunnelToChunkedVolume,
  applyCaveTunnelToDenseSdf,
  buildResampledTunnelFrames,
  ChunkedSdfVolume,
  TunnelGenerationReport,
} from './ChunkedSdfVolume';
import {
  bakeCaveMixerRecipeToLayer,
  DEFAULT_CAVE_OPENING_BLEND,
  flattenCompatibleLayers,
  FlattenLayersResult,
  migrateLegacyToUnifiedLayers,
  syncUnifiedToLegacyState,
} from './LayerSystem';
import { fbm2D, mulberry32, ridgedFbm2D } from './noise';
import {
  evaluatePaintPathGuideSample,
  evaluateRiverCorridorSample,
  generateSeededTunnelFormations,
  normalizeRiverProfile,
  normalizeRoadProfile,
  normalizeTunnelConfig,
} from './PathSystem';
import { createDefaultMixerLayers } from './TextureMixer';
import {
  BrushSettings,
  CaveDocumentData,
  CaveFormationInstance,
  CaveOpeningBlendSettings,
  ChunkMetadata,
  EnvironmentSettings,
  FalloffCurve,
  HeightDisplacementSettings,
  HistoryDelta,
  MaterialChannel,
  PaintPathGuideState,
  Point3,
  ProjectManifestV1,
  ScatterInstance,
  ScatterKind,
  ScatterRuleSettings,
  SplinePath,
  TerrainConstraints,
  TerrainPreset,
  TerrainTool,
  TextureFillOptions,
  TextureMixerLayer,
  SceneExportOptions,
  UnifiedMaterialLayer,
  UnifiedMixerRecipe,
  VegetationSystemState,
  VolcanicPin,
  VolumetricTool,
} from './types';
import {
  createDefaultVegetationSystemState,
  normalizeVegetationSystemState,
} from './VegetationSystem';
import { normalizeVolcanicPin } from './VolcanicPins';
import {
  clampWaterRadius,
  DEFAULT_OCEAN_MODIFIER,
  DEFAULT_SCENE_EXPORT_OPTIONS,
  LANDSCAPE_WATER_BASE_RADIUS,
  normalizeOceanModifier,
  normalizeSceneExportOptions,
} from './WaterAndExport';

export const GRID_SIZE = 129; // 128x128 cells -> 129x129 corner samples
export const TILE_CELLS = 32; // 4x4 tiles of 32x32 cells each
export const TILES_PER_SIDE = 4;
export const WORLD_SIZE = 128; // metres
export const CELL_SIZE = WORLD_SIZE / (GRID_SIZE - 1); // 1.0 m
export const HALF_WORLD = WORLD_SIZE / 2;

export const SDF_DIMS: readonly [number, number, number] = [49, 29, 49];
export const SDF_VOXEL_SIZE = 1.0;
export const SDF_ORIGIN: readonly [number, number, number] = [-24, -4, -24];

function evaluateFalloff(u: number, curve: FalloffCurve): number {
  const t = Math.max(0, Math.min(1, u));
  switch (curve) {
    case 'linear':
      return 1 - t;
    case 'sharp':
      return Math.pow(1 - t, 2.2);
    case 'plateau':
      return t < 0.45 ? 1 : 1 - (t - 0.45) / 0.55;
    case 'smoothstep':
    default:
      return 1 - t * t * (3 - 2 * t);
  }
}

function closestPointOnSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): { dist: number; cx: number; cz: number } {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) {
    return { dist: Math.hypot(px - ax, pz - az), cx: ax, cz: az };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const cx = ax + t * dx;
  const cz = az + t * dz;
  return { dist: Math.hypot(px - cx, pz - cz), cx, cz };
}

function passesTerrainConstraints(
  height: number,
  slopeDeg: number,
  constraints: TerrainConstraints
): boolean {
  if (!constraints.enabled) return true;
  if (height < constraints.minHeight || height > constraints.maxHeight) return false;
  if (slopeDeg < constraints.minSlopeDeg || slopeDeg > constraints.maxSlopeDeg) return false;
  return true;
}

function float32ToBase64(arr: Float32Array): string {
  const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToFloat32(b64: string, expectedLength: number): Float32Array {
  const binary = atob(b64);
  if (binary.length !== expectedLength * 4) {
    throw new Error(`Invalid binary payload length: expected ${expectedLength * 4}, got ${binary.length}`);
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const out = new Float32Array(bytes.buffer);
  for (let i = 0; i < out.length; i++) {
    if (!Number.isFinite(out[i])) {
      throw new Error('Rejected NaN/Infinity sample in imported project payload');
    }
  }
  return out;
}

export class TerrainDocument {
  public projectUuid: string;
  public projectName: string;
  public createdAt: string;
  public modifiedAt: string;
  public heights: Float32Array;
  public weights: Float32Array; // 4 floats per vertex: [grass, rock, sand, snow]
  public sdf: Float32Array;
  public chunkedSdf: ChunkedSdfVolume = new ChunkedSdfVolume(SDF_VOXEL_SIZE);
  public paths: SplinePath[] = [];
  public tunnelFormations: CaveFormationInstance[] = [];
  public volcanicPins: VolcanicPin[] = [];
  public scatter: ScatterInstance[] = [];
  public vegetationSystem: VegetationSystemState = createDefaultVegetationSystemState();
  public environment: EnvironmentSettings = {
    waterEnabled: true,
    waterLevel: 1.5,
    sunAzimuth: 42,
    sunElevation: 38,
    fogDensity: 0.0038,
    exposure: 1.08,
    qualityTier: 'standard',
    skyMode: 'procedural',
    skyTurbidity: 3,
    skyRayleigh: 2,
    skyMieCoefficient: 0.005,
    skyMieDirectionalG: 0.8,
    skyHorizonColor: '#e6a16c',
    skyZenithColor: '#3976ad',
    skyNadirColor: '#6d8190',
    skyStarIntensity: 1,
    sunColor: '#ffffff',
    sunIntensity: 3.3,
    cloudsEnabled: true,
    cloudAnimationEnabled: false,
    environmentAnimationEnabled: false,
    sunAnimationEnabled: false,
    sunAnimationSpeed: 0.15,
    cloudLayers: [
      { id: 'cloud-low', name: 'Low Cumulus', type: 'cumulus', enabled: true, coverage: 0.48, opacity: 0.62, scale: 5.2, softness: 0.26, altitude: 138, speed: 0.012, windDirectionDeg: 28 },
      { id: 'cloud-mid', name: 'Mid Stratus', type: 'stratus', enabled: true, coverage: 0.42, opacity: 0.30, scale: 3.8, softness: 0.42, altitude: 176, speed: 0.007, windDirectionDeg: 42 },
      { id: 'cloud-high', name: 'High Cirrus', type: 'cirrus', enabled: false, coverage: 0.34, opacity: 0.38, scale: 10.5, softness: 0.58, altitude: 224, speed: 0.019, windDirectionDeg: 12 },
    ],
    oceanSeed: 7421,
    waterTint: '#1d5c7a',
    waterDeepTint: '#0c2c3d',
    waterOpacity: 0.8,
    waterRoughness: 0.14,
    waterReflectionStrength: 0.72,
    waterWaveScale: 1.0,
    waterWaveSpeed: 1.0,
    waterShoreDepth: 1.8,
    waterSurfaceMode: 'plane',
    waterWaveAnimation: false,
    waterTextureAnimation: false,
    waterRadius: LANDSCAPE_WATER_BASE_RADIUS,
    oceanModifier: structuredClone(DEFAULT_OCEAN_MODIFIER),
  };
  public exportOptions: SceneExportOptions = structuredClone(DEFAULT_SCENE_EXPORT_OPTIONS);
  public chunks: ChunkMetadata[] = [];
  public textureMixerLayers: TextureMixerLayer[] = createDefaultMixerLayers();
  public heightDisplacement: HeightDisplacementSettings = {
    assetId: 'height-maps/ridge',
    assetName: 'ridge',
    assetUrl: '/assets/height-maps/ridge.png',
    previewEnabled: false,
    displacementScale: 4.5,
    bumpStrength: 0.45,
  };
  public caveData: CaveDocumentData = createNewCaveDocument({
    name: 'Default Stone Study',
    template: 'stone-arch',
    voxelPreset: 'standard',
    boundsRadius: 20,
    entranceCount: 2,
    seed: 4242,
  });
  public unifiedLayers: UnifiedMaterialLayer[] = [];
  public activeLayerId: string | null = null;
  public caveOpeningBlend: CaveOpeningBlendSettings = structuredClone(DEFAULT_CAVE_OPENING_BLEND);
  public undoStack: HistoryDelta[] = [];
  public redoStack: HistoryDelta[] = [];
  public isDirtySave = false;

  constructor(initialPreset: TerrainPreset = 'alpine') {
    this.projectUuid =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `earth-${Date.now()}`;
    this.projectName = 'Alpine Basin';
    const now = new Date().toISOString();
    this.createdAt = now;
    this.modifiedAt = now;

    this.heights = new Float32Array(GRID_SIZE * GRID_SIZE);
    this.weights = new Float32Array(GRID_SIZE * GRID_SIZE * 4);
    this.sdf = new Float32Array(SDF_DIMS[0] * SDF_DIMS[1] * SDF_DIMS[2]);
    this.sdf.fill(10);

    for (let tz = 0; tz < TILES_PER_SIDE; tz++) {
      for (let tx = 0; tx < TILES_PER_SIDE; tx++) {
        this.chunks.push({
          id: tz * TILES_PER_SIDE + tx,
          tileX: tx,
          tileZ: tz,
          revision: 1,
          dirty: true,
          minY: 0,
          maxY: 0,
        });
      }
    }

    this.generatePresetInternal(initialPreset);
    this.seedInitialScatter();
    this.recomputeAllChunkBounds();
    this.syncChunkedSdf();
    this.unifiedLayers = migrateLegacyToUnifiedLayers(
      this.textureMixerLayers,
      this.heightDisplacement,
      this.caveData
    );
    this.activeLayerId = this.unifiedLayers[0]?.id ?? null;
    this.isDirtySave = false;
  }

  public syncChunkedSdf(): void {
    this.chunkedSdf.syncFromDenseArray(this.sdf, SDF_DIMS, SDF_ORIGIN, SDF_VOXEL_SIZE);
  }

  public sampleSdfWorld(wx: number, wy: number, wz: number): number {
    const [nx, ny, nz] = SDF_DIMS;
    const [ox, oy, oz] = SDF_ORIGIN;
    const fx = (wx - ox) / SDF_VOXEL_SIZE;
    const fy = (wy - oy) / SDF_VOXEL_SIZE;
    const fz = (wz - oz) / SDF_VOXEL_SIZE;
    if (fx < 0 || fy < 0 || fz < 0 || fx >= nx - 1 || fy >= ny - 1 || fz >= nz - 1) {
      return 10;
    }
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const iz = Math.floor(fz);
    return this.sdf[(iz * ny + iy) * nx + ix];
  }

  public gridToWorldX(gx: number): number {
    return gx * CELL_SIZE - HALF_WORLD;
  }

  public gridToWorldZ(gz: number): number {
    return gz * CELL_SIZE - HALF_WORLD;
  }

  public worldToGridX(wx: number): number {
    return (wx + HALF_WORLD) / CELL_SIZE;
  }

  public worldToGridZ(wz: number): number {
    return (wz + HALF_WORLD) / CELL_SIZE;
  }

  public getHeight(gx: number, gz: number): number {
    const cx = Math.max(0, Math.min(GRID_SIZE - 1, gx));
    const cz = Math.max(0, Math.min(GRID_SIZE - 1, gz));
    return this.heights[cz * GRID_SIZE + cx];
  }

  public sampleHeightBilinear(wx: number, wz: number): number {
    const fx = Math.max(0, Math.min(GRID_SIZE - 1.0001, this.worldToGridX(wx)));
    const fz = Math.max(0, Math.min(GRID_SIZE - 1.0001, this.worldToGridZ(wz)));
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const h00 = this.heights[iz * GRID_SIZE + ix];
    const h10 = this.heights[iz * GRID_SIZE + ix + 1];
    const h01 = this.heights[(iz + 1) * GRID_SIZE + ix];
    const h11 = this.heights[(iz + 1) * GRID_SIZE + ix + 1];
    const hx0 = h00 + (h10 - h00) * tx;
    const hx1 = h01 + (h11 - h01) * tx;
    return hx0 + (hx1 - hx0) * tz;
  }

  public sampleSlope(gx: number, gz: number): number {
    const xm = Math.max(0, gx - 1);
    const xp = Math.min(GRID_SIZE - 1, gx + 1);
    const zm = Math.max(0, gz - 1);
    const zp = Math.min(GRID_SIZE - 1, gz + 1);
    const dx = (this.heights[gz * GRID_SIZE + xp] - this.heights[gz * GRID_SIZE + xm]) / ((xp - xm) * CELL_SIZE);
    const dz = (this.heights[zp * GRID_SIZE + gx] - this.heights[zm * GRID_SIZE + gx]) / ((zp - zm) * CELL_SIZE);
    return Math.hypot(dx, dz);
  }

  public sampleNormal(gx: number, gz: number): [number, number, number] {
    const xm = Math.max(0, gx - 1);
    const xp = Math.min(GRID_SIZE - 1, gx + 1);
    const zm = Math.max(0, gz - 1);
    const zp = Math.min(GRID_SIZE - 1, gz + 1);
    const dx = (this.heights[gz * GRID_SIZE + xp] - this.heights[gz * GRID_SIZE + xm]) / ((xp - xm) * CELL_SIZE);
    const dz = (this.heights[zp * GRID_SIZE + gx] - this.heights[zm * GRID_SIZE + gx]) / ((zp - zm) * CELL_SIZE);
    const len = Math.hypot(-dx, 1, -dz) || 1;
    return [-dx / len, 1 / len, -dz / len];
  }

  public computeAutoBiomeWeightsForRegion(minGx = 0, maxGx = GRID_SIZE - 1, minGz = 0, maxGz = GRID_SIZE - 1): void {
    const water = this.environment.waterLevel;
    for (let gz = minGz; gz <= maxGz; gz++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const i = gz * GRID_SIZE + gx;
        const h = this.heights[i];
        const slope = this.sampleSlope(gx, gz);
        const wIdx = i * 4;

        // Sand near/under water
        const beachFactor = Math.max(0, 1 - Math.abs(h - water) / 2.2) * (slope < 0.5 ? 1 : 0.25);
        const submerged = h < water + 0.35 ? 0.85 : 0;
        let sand = Math.max(beachFactor, submerged);

        // Rock on steep slopes
        let rock = Math.max(0, Math.min(1, (slope - 0.34) * 2.1));

        // Snow on high elevation + moderate slope
        const snowElev = Math.max(0, Math.min(1, (h - 14.5) / 5.5));
        let snow = snowElev * Math.max(0.15, 1 - slope * 0.85);

        // Grass fills remaining gentle mid-elevation areas
        let grass = Math.max(0, 1 - Math.max(rock, sand * 0.9, snow * 0.95));

        const sum = grass + rock + sand + snow;
        if (sum < 1e-6) {
          grass = 1;
          rock = 0;
          sand = 0;
          snow = 0;
        } else {
          grass /= sum;
          rock /= sum;
          sand /= sum;
          snow /= sum;
        }

        this.weights[wIdx] = grass;
        this.weights[wIdx + 1] = rock;
        this.weights[wIdx + 2] = sand;
        this.weights[wIdx + 3] = snow;
      }
    }
  }

  private generatePresetInternal(preset: TerrainPreset): void {
    this.sdf.fill(10);
    this.paths = [];
    this.tunnelFormations = [];
    this.volcanicPins = [];
    this.vegetationSystem = createDefaultVegetationSystemState();

    for (let gz = 0; gz < GRID_SIZE; gz++) {
      for (let gx = 0; gx < GRID_SIZE; gx++) {
        const wx = this.gridToWorldX(gx);
        const wz = this.gridToWorldZ(gz);
        const nx = wx / WORLD_SIZE;
        const nz = wz / WORLD_SIZE;
        let h = 0;

        if (preset === 'alpine') {
          const ridge = ridgedFbm2D(nx * 2.6 + 1.3, nz * 2.6 - 0.7, 42, 5);
          const base = fbm2D(nx * 1.8 - 2.1, nz * 1.8 + 1.4, 99, 4);
          const distFromCenter = Math.hypot(nx * 1.9, nz * 1.9);
          const ring = Math.max(0, Math.min(1, (distFromCenter - 0.15) * 1.15));
          const valleyCarve = Math.exp(-Math.pow((wx + wz * 0.45) / 18, 2)) * 4.2;
          h = ridge * 17.5 * (0.45 + 0.55 * ring) + base * 5.0 - valleyCarve + 2.2;
        } else if (preset === 'canyon') {
          const raw = fbm2D(nx * 2.4 + 0.5, nz * 2.4 - 0.8, 128, 5) * 0.5 + 0.5;
          const terraced = Math.floor(raw * 6) / 6 + ((raw * 6) % 1) * 0.25;
          const riverChannel = Math.exp(-Math.pow((wx - Math.sin(wz * 0.06) * 16) / 10, 2));
          h = terraced * 20.0 - riverChannel * 11.5 + 1.5;
        } else if (preset === 'archipelago') {
          const r = Math.hypot(nx * 2.1, nz * 2.1);
          const islandMask = Math.max(0, 1 - r * r * 1.05);
          const n = fbm2D(nx * 3.1 + 3.2, nz * 3.1 - 1.9, 777, 5) * 0.5 + 0.5;
          h = islandMask * (n * 16.5 + 1.5) - (1 - islandMask) * 3.2;
        } else if (preset === 'rolling') {
          const hills = fbm2D(nx * 2.0 + 0.4, nz * 2.0 + 0.9, 314, 4);
          const detail = fbm2D(nx * 5.2, nz * 5.2, 512, 3);
          h = hills * 8.5 + detail * 1.4 + 4.0;
        } else {
          h = 2.0;
        }

        this.heights[gz * GRID_SIZE + gx] = Number.isFinite(h) ? h : 0;
      }
    }

    if (preset === 'alpine') {
      this.environment.waterLevel = 1.4;
      this.environment.waterEnabled = true;
    } else if (preset === 'canyon') {
      this.environment.waterLevel = 0.2;
      this.environment.waterEnabled = true;
    } else if (preset === 'archipelago') {
      this.environment.waterLevel = 1.6;
      this.environment.waterEnabled = true;
    } else {
      this.environment.waterLevel = -2.0;
      this.environment.waterEnabled = false;
    }

    this.computeAutoBiomeWeightsForRegion();
  }

  private seedInitialScatter(): void {
    this.scatter = this.computeScatterCandidates({
      kind: 'pine',
      density: 0.36,
      minSlopeDeg: 0,
      maxSlopeDeg: 28,
      minHeight: 2.5,
      maxHeight: 13.5,
      minSpacing: 3.4,
      seed: 1024,
    });
    const rocks = this.computeScatterCandidates({
      kind: 'rock',
      density: 0.16,
      minSlopeDeg: 14,
      maxSlopeDeg: 52,
      minHeight: 1.0,
      maxHeight: 20.0,
      minSpacing: 4.5,
      seed: 2048,
    });
    this.scatter.push(...rocks);
  }

  public applyPreset(preset: TerrainPreset): number[] {
    const beforeH = new Float32Array(this.heights);
    const beforeW = new Float32Array(this.weights);
    const beforeSdf = new Float32Array(this.sdf);
    const beforePaths = structuredClone(this.paths);
    const beforeFormations = structuredClone(this.tunnelFormations);
    const beforePins = structuredClone(this.volcanicPins);
    const beforeScatter = structuredClone(this.scatter);
    const beforeVeg = structuredClone(this.vegetationSystem);

    this.generatePresetInternal(preset);
    if (preset === 'alpine' || preset === 'rolling' || preset === 'archipelago') {
      this.seedInitialScatter();
    } else {
      this.scatter = [];
    }

    const hIdx = new Uint32Array(this.heights.length);
    for (let i = 0; i < hIdx.length; i++) hIdx[i] = i;
    const wIdx = new Uint32Array(this.weights.length);
    for (let i = 0; i < wIdx.length; i++) wIdx[i] = i;
    const sIdx = new Uint32Array(this.sdf.length);
    for (let i = 0; i < sIdx.length; i++) sIdx[i] = i;

    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `Preset: ${preset}`,
      timestamp: Date.now(),
      heightIndices: hIdx,
      beforeHeights: beforeH,
      afterHeights: new Float32Array(this.heights),
      weightIndices: wIdx,
      beforeWeights: beforeW,
      afterWeights: new Float32Array(this.weights),
      sdfIndices: sIdx,
      beforeSdf,
      afterSdf: new Float32Array(this.sdf),
      beforePaths,
      afterPaths: structuredClone(this.paths),
      beforeTunnelFormations: beforeFormations,
      afterTunnelFormations: structuredClone(this.tunnelFormations),
      beforeVolcanicPins: beforePins,
      afterVolcanicPins: structuredClone(this.volcanicPins),
      beforeScatter,
      afterScatter: structuredClone(this.scatter),
      beforeVegetation: beforeVeg,
      afterVegetation: structuredClone(this.vegetationSystem),
    });

    const allTiles = this.chunks.map((c) => c.id);
    this.markTilesDirty(allTiles);
    return allTiles;
  }

  public markTilesDirty(tileIds: number[]): void {
    for (const id of tileIds) {
      const c = this.chunks[id];
      if (c) {
        c.dirty = true;
        c.revision++;
      }
    }
    this.recomputeChunkBounds(tileIds);
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
  }

  public getTilesInGridBounds(minGx: number, maxGx: number, minGz: number, maxGz: number): number[] {
    const minTx = Math.max(0, Math.floor(minGx / TILE_CELLS));
    const maxTx = Math.min(TILES_PER_SIDE - 1, Math.floor(maxGx / TILE_CELLS));
    const minTz = Math.max(0, Math.floor(minGz / TILE_CELLS));
    const maxTz = Math.min(TILES_PER_SIDE - 1, Math.floor(maxGz / TILE_CELLS));
    const ids: number[] = [];
    for (let tz = minTz; tz <= maxTz; tz++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        ids.push(tz * TILES_PER_SIDE + tx);
      }
    }
    // Also include neighbour tile if right on shared border
    if (minGx > 0 && minGx % TILE_CELLS === 0) {
      const prevTx = minGx / TILE_CELLS - 1;
      for (let tz = minTz; tz <= maxTz; tz++) ids.push(tz * TILES_PER_SIDE + prevTx);
    }
    if (minGz > 0 && minGz % TILE_CELLS === 0) {
      const prevTz = minGz / TILE_CELLS - 1;
      for (let tx = minTx; tx <= maxTx; tx++) ids.push(prevTz * TILES_PER_SIDE + tx);
    }
    return Array.from(new Set(ids));
  }

  public recomputeAllChunkBounds(): void {
    this.recomputeChunkBounds(this.chunks.map((c) => c.id));
  }

  public recomputeChunkBounds(tileIds: number[]): void {
    for (const id of tileIds) {
      const chunk = this.chunks[id];
      if (!chunk) continue;
      const startX = chunk.tileX * TILE_CELLS;
      const endX = startX + TILE_CELLS;
      const startZ = chunk.tileZ * TILE_CELLS;
      const endZ = startZ + TILE_CELLS;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let gz = startZ; gz <= endZ; gz++) {
        for (let gx = startX; gx <= endX; gx++) {
          const h = this.heights[gz * GRID_SIZE + gx];
          if (h < minY) minY = h;
          if (h > maxY) maxY = h;
        }
      }
      chunk.minY = minY;
      chunk.maxY = maxY;
    }
  }

  public applyHeightBrushSegment(
    tool: Exclude<TerrainTool, 'sample'>,
    ax: number,
    az: number,
    bx: number,
    bz: number,
    settings: BrushSettings,
    touchedMap?: Map<number, number>,
    strokeOriginX = ax,
    strokeOriginZ = az
  ): number[] {
    const r = Math.max(0.5, settings.radius);
    const minGx = Math.max(0, Math.floor(this.worldToGridX(Math.min(ax, bx) - r)));
    const maxGx = Math.min(GRID_SIZE - 1, Math.ceil(this.worldToGridX(Math.max(ax, bx) + r)));
    const minGz = Math.max(0, Math.floor(this.worldToGridZ(Math.min(az, bz) - r)));
    const maxGz = Math.min(GRID_SIZE - 1, Math.ceil(this.worldToGridZ(Math.max(az, bz) + r)));

    // For smooth tool, read from an immutable copy of the affected neighbourhood (with 1-cell halo)
    let readSnapshot: Float32Array | null = null;
    if (tool === 'smooth') {
      readSnapshot = new Float32Array(this.heights);
    }

    const strength = settings.strength;
    let modified = false;

    for (let gz = minGz; gz <= maxGz; gz++) {
      const wz = this.gridToWorldZ(gz);
      for (let gx = minGx; gx <= maxGx; gx++) {
        const wx = this.gridToWorldX(gx);
        const { dist, cx, cz } = closestPointOnSegment2D(wx, wz, ax, az, bx, bz);
        if (dist > r) continue;
        const radial = evaluateFalloff(dist / r, settings.falloff);
        const maskAlpha = sharedBrushMaskSampler.sample(
          settings.mask,
          wx,
          wz,
          cx,
          cz,
          r,
          strokeOriginX,
          strokeOriginZ
        );
        const f = radial * maskAlpha;
        if (f <= 1e-4) continue;

        const idx = gz * GRID_SIZE + gx;
        const oldH = this.heights[idx];
        if (settings.constraints.enabled) {
          const slopeDeg = (Math.atan(this.sampleSlope(gx, gz)) * 180) / Math.PI;
          if (!passesTerrainConstraints(oldH, slopeDeg, settings.constraints)) continue;
        }
        if (touchedMap && !touchedMap.has(idx)) {
          touchedMap.set(idx, oldH);
        }

        let newH = oldH;
        if (tool === 'raise') {
          newH = oldH + strength * f * 0.42;
        } else if (tool === 'lower') {
          newH = oldH - strength * f * 0.42;
        } else if (tool === 'flatten') {
          const alpha = Math.min(1, strength * f * 0.45);
          newH = oldH + (settings.targetHeight - oldH) * alpha;
        } else if (tool === 'smooth' && readSnapshot) {
          let sum = 0;
          let count = 0;
          for (let oz = -1; oz <= 1; oz++) {
            const nz = gz + oz;
            if (nz < 0 || nz >= GRID_SIZE) continue;
            for (let ox = -1; ox <= 1; ox++) {
              const nx = gx + ox;
              if (nx < 0 || nx >= GRID_SIZE) continue;
              const w = ox === 0 && oz === 0 ? 4 : ox === 0 || oz === 0 ? 2 : 1;
              sum += readSnapshot[nz * GRID_SIZE + nx] * w;
              count += w;
            }
          }
          const avg = sum / count;
          const alpha = Math.min(1, strength * f * 0.65);
          newH = oldH + (avg - oldH) * alpha;
        } else if (tool === 'terrace') {
          const step = Math.max(0.25, settings.terraceStep);
          const scaled = oldH / step;
          const floored = Math.floor(scaled);
          const frac = scaled - floored;
          const sharp = Math.max(0.05, Math.min(0.95, settings.terraceSharpness));
          const smoothFrac =
            frac < sharp
              ? (frac / sharp) * 0.15
              : 0.15 + ((frac - sharp) / (1 - sharp)) * 0.85;
          const target = (floored + smoothFrac) * step;
          newH = oldH + (target - oldH) * Math.min(1, strength * f * 0.55);
        } else if (tool === 'noise') {
          const n = fbm2D(
            wx * settings.noiseScale * 0.08,
            wz * settings.noiseScale * 0.08,
            settings.noiseSeed,
            4
          );
          newH = oldH + n * strength * f * 0.65;
        }

        const clamped = Math.max(-25, Math.min(60, newH));
        if (Number.isFinite(clamped)) {
          this.heights[idx] = clamped;
          modified = true;
        }
      }
    }

    if (!modified) return [];
    const tiles = this.getTilesInGridBounds(minGx, maxGx, minGz, maxGz);
    this.markTilesDirty(tiles);
    return tiles;
  }

  public applyMaterialBrushSegment(
    channel: MaterialChannel,
    ax: number,
    az: number,
    bx: number,
    bz: number,
    settings: BrushSettings,
    touchedMap?: Map<number, number>,
    strokeOriginX = ax,
    strokeOriginZ = az,
    paintGuide?: { path: SplinePath; state: PaintPathGuideState },
    erase = false
  ): number[] {
    let effAx = ax;
    let effAz = az;
    let effBx = bx;
    let effBz = bz;
    const useGuide = Boolean(paintGuide && paintGuide.path.points.length >= 2);
    if (useGuide && paintGuide && paintGuide.state.snapEnabled) {
      const snapA = evaluatePaintPathGuideSample(
        paintGuide.path,
        ax,
        az,
        paintGuide.state.falloffWidth,
        paintGuide.state.flowTiling
      );
      const snapB = evaluatePaintPathGuideSample(
        paintGuide.path,
        bx,
        bz,
        paintGuide.state.falloffWidth,
        paintGuide.state.flowTiling
      );
      effAx = snapA.snappedX;
      effAz = snapA.snappedZ;
      effBx = snapB.snappedX;
      effBz = snapB.snappedZ;
    }

    const r = Math.max(0.5, settings.radius);
    const minGx = Math.max(0, Math.floor(this.worldToGridX(Math.min(effAx, effBx) - r)));
    const maxGx = Math.min(GRID_SIZE - 1, Math.ceil(this.worldToGridX(Math.max(effAx, effBx) + r)));
    const minGz = Math.max(0, Math.floor(this.worldToGridZ(Math.min(effAz, effBz) - r)));
    const maxGz = Math.min(GRID_SIZE - 1, Math.ceil(this.worldToGridZ(Math.max(effAz, effBz) + r)));

    let modified = false;
    for (let gz = minGz; gz <= maxGz; gz++) {
      const wz = this.gridToWorldZ(gz);
      for (let gx = minGx; gx <= maxGx; gx++) {
        const wx = this.gridToWorldX(gx);
        const { dist, cx, cz } = closestPointOnSegment2D(wx, wz, effAx, effAz, effBx, effBz);
        if (dist > r) continue;
        const radial = evaluateFalloff(dist / r, settings.falloff);
        const maskAlpha = sharedBrushMaskSampler.sample(
          settings.mask,
          wx,
          wz,
          cx,
          cz,
          r,
          strokeOriginX,
          strokeOriginZ
        );
        let guideWeight = 1.0;
        if (useGuide && paintGuide) {
          const g = evaluatePaintPathGuideSample(
            paintGuide.path,
            wx,
            wz,
            paintGuide.state.falloffWidth,
            paintGuide.state.flowTiling
          );
          if (!g.inside || g.maskWeight <= 1e-4) continue;
          guideWeight = g.maskWeight;
        }
        const f = radial * maskAlpha * guideWeight;
        if (f <= 1e-4) continue;

        if (settings.constraints.enabled) {
          const h = this.heights[gz * GRID_SIZE + gx];
          const slopeDeg = (Math.atan(this.sampleSlope(gx, gz)) * 180) / Math.PI;
          if (!passesTerrainConstraints(h, slopeDeg, settings.constraints)) continue;
        }

        const wBase = (gz * GRID_SIZE + gx) * 4;
        for (let c = 0; c < 4; c++) {
          if (touchedMap && !touchedMap.has(wBase + c)) {
            touchedMap.set(wBase + c, this.weights[wBase + c]);
          }
        }

        const delta = Math.min(0.85, settings.strength * f * 0.35);
        if (erase) {
          const removed = Math.min(this.weights[wBase + channel], delta);
          this.weights[wBase + channel] -= removed;
          let otherSum = 0;
          for (let c = 0; c < 4; c++) {
            if (c !== channel) otherSum += Math.max(0, this.weights[wBase + c]);
          }
          if (otherSum > 1e-6) {
            for (let c = 0; c < 4; c++) {
              if (c === channel) continue;
              this.weights[wBase + c] += removed * (this.weights[wBase + c] / otherSum);
            }
          } else {
            // Erasing a pure single-channel region must still work: restore a neutral
            // contribution across the other channels instead of renormalizing it back.
            for (let c = 0; c < 4; c++) {
              if (c !== channel) this.weights[wBase + c] += removed / 3;
            }
          }
        } else {
          this.weights[wBase + channel] += delta;
        }

        // Normalize weights to absorb floating-point drift while preserving erase transfer.
        let sum = 0;
        for (let c = 0; c < 4; c++) {
          this.weights[wBase + c] = Math.max(0, this.weights[wBase + c]);
          sum += this.weights[wBase + c];
        }
        if (sum > 1e-6) {
          for (let c = 0; c < 4; c++) {
            this.weights[wBase + c] /= sum;
          }
        }
        modified = true;
      }
    }

    if (!modified) return [];
    const tiles = this.getTilesInGridBounds(minGx, maxGx, minGz, maxGz);
    this.markTilesDirty(tiles);
    return tiles;
  }

  public fillMaterialChannel(channel: MaterialChannel): number[] {
    const beforeW = new Float32Array(this.weights);
    const wIdx = new Uint32Array(this.weights.length);
    for (let i = 0; i < wIdx.length; i++) wIdx[i] = i;

    for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
      const base = i * 4;
      this.weights[base] = channel === 0 ? 1 : 0;
      this.weights[base + 1] = channel === 1 ? 1 : 0;
      this.weights[base + 2] = channel === 2 ? 1 : 0;
      this.weights[base + 3] = channel === 3 ? 1 : 0;
    }

    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `Fill Material Channel ${channel + 1}`,
      timestamp: Date.now(),
      weightIndices: wIdx,
      beforeWeights: beforeW,
      afterWeights: new Float32Array(this.weights),
    });

    const tiles = this.chunks.map((c) => c.id);
    this.markTilesDirty(tiles);
    return tiles;
  }

  public applyAutoBiomeCommand(): number[] {
    const beforeW = new Float32Array(this.weights);
    const wIdx = new Uint32Array(this.weights.length);
    for (let i = 0; i < wIdx.length; i++) wIdx[i] = i;

    this.computeAutoBiomeWeightsForRegion();

    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: 'Auto-Biome Material Weights',
      timestamp: Date.now(),
      weightIndices: wIdx,
      beforeWeights: beforeW,
      afterWeights: new Float32Array(this.weights),
    });

    const tiles = this.chunks.map((c) => c.id);
    this.markTilesDirty(tiles);
    return tiles;
  }

  public commitHeightStroke(label: string, touchedMap: Map<number, number>): void {
    if (touchedMap.size === 0) return;
    const indices = new Uint32Array(touchedMap.size);
    const before = new Float32Array(touchedMap.size);
    const after = new Float32Array(touchedMap.size);
    let k = 0;
    for (const [idx, oldVal] of touchedMap.entries()) {
      indices[k] = idx;
      before[k] = oldVal;
      after[k] = this.heights[idx];
      k++;
    }
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label,
      timestamp: Date.now(),
      heightIndices: indices,
      beforeHeights: before,
      afterHeights: after,
    });
  }

  public commitWeightStroke(label: string, touchedMap: Map<number, number>): void {
    if (touchedMap.size === 0) return;
    const indices = new Uint32Array(touchedMap.size);
    const before = new Float32Array(touchedMap.size);
    const after = new Float32Array(touchedMap.size);
    let k = 0;
    for (const [idx, oldVal] of touchedMap.entries()) {
      indices[k] = idx;
      before[k] = oldVal;
      after[k] = this.weights[idx];
      k++;
    }
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label,
      timestamp: Date.now(),
      weightIndices: indices,
      beforeWeights: before,
      afterWeights: after,
    });
  }

  public applyVolumetricBrush(
    tool: VolumetricTool,
    center: Point3,
    radius: number,
    strength: number,
    touchedMap?: Map<number, number>,
    settings?: BrushSettings,
    strokeOriginX = center.x,
    strokeOriginZ = center.z
  ): boolean {
    const [nx, ny, nz] = SDF_DIMS;
    const [ox, oy, oz] = SDF_ORIGIN;
    const r = Math.max(1.2, radius);
    const minX = Math.max(1, Math.floor((center.x - r - ox) / SDF_VOXEL_SIZE));
    const maxX = Math.min(nx - 2, Math.ceil((center.x + r - ox) / SDF_VOXEL_SIZE));
    const minY = Math.max(1, Math.floor((center.y - r - oy) / SDF_VOXEL_SIZE));
    const maxY = Math.min(ny - 2, Math.ceil((center.y + r - oy) / SDF_VOXEL_SIZE));
    const minZ = Math.max(1, Math.floor((center.z - r - oz) / SDF_VOXEL_SIZE));
    const maxZ = Math.min(nz - 2, Math.ceil((center.z + r - oz) / SDF_VOXEL_SIZE));

    if (minX > maxX || minY > maxY || minZ > maxZ) return false;

    const readSdf = tool === 'smooth-sdf' ? new Float32Array(this.sdf) : null;
    const idx = (x: number, y: number, z: number) => (z * ny + y) * nx + x;
    let changed = false;

    for (let z = minZ; z <= maxZ; z++) {
      const wz = oz + z * SDF_VOXEL_SIZE;
      for (let y = minY; y <= maxY; y++) {
        const wy = oy + y * SDF_VOXEL_SIZE;
        for (let x = minX; x <= maxX; x++) {
          const wx = ox + x * SDF_VOXEL_SIZE;
          const dist = Math.hypot(wx - center.x, wy - center.y, wz - center.z);
          if (dist > r + 1.5) continue;

          if (settings?.constraints?.enabled) {
            if (wy < settings.constraints.minHeight || wy > settings.constraints.maxHeight) continue;
          }

          const maskAlpha = settings
            ? sharedBrushMaskSampler.sample(
                settings.mask,
                wx,
                wz,
                center.x,
                center.z,
                r,
                strokeOriginX,
                strokeOriginZ
              )
            : 1.0;
          if (maskAlpha <= 0.02) continue;

          const i = idx(x, y, z);
          const oldVal = this.sdf[i];
          if (touchedMap && !touchedMap.has(i)) {
            touchedMap.set(i, oldVal);
          }

          const modulatedStrength = strength * maskAlpha;
          if (tool === 'add-solid') {
            const sphereSdf = dist - r;
            const nextVal = Math.min(oldVal, sphereSdf);
            this.sdf[i] = oldVal + (nextVal - oldVal) * Math.min(1, modulatedStrength * 0.85 + 0.1);
            changed = true;
          } else if (tool === 'carve-void') {
            const sphereSdf = -(dist - r);
            const nextVal = Math.max(oldVal, sphereSdf);
            this.sdf[i] = oldVal + (nextVal - oldVal) * Math.min(1, modulatedStrength * 0.85 + 0.1);
            changed = true;
          } else if (tool === 'smooth-sdf' && readSdf) {
            const avg =
              (readSdf[idx(x - 1, y, z)] +
                readSdf[idx(x + 1, y, z)] +
                readSdf[idx(x, y - 1, z)] +
                readSdf[idx(x, y + 1, z)] +
                readSdf[idx(x, y, z - 1)] +
                readSdf[idx(x, y, z + 1)] +
                readSdf[i] * 2) /
              8;
            const f = evaluateFalloff(dist / r, 'smoothstep');
            this.sdf[i] = oldVal + (avg - oldVal) * Math.min(1, modulatedStrength * f * 0.65);
            changed = true;
          }
        }
      }
    }

    if (changed) {
      this.modifiedAt = new Date().toISOString();
      this.isDirtySave = true;
    }
    return changed;
  }

  public seedVolumetricArch(): void {
    const beforeSdf = new Float32Array(this.sdf);
    const sIdx = new Uint32Array(this.sdf.length);
    for (let i = 0; i < sIdx.length; i++) sIdx[i] = i;

    const baseH = this.sampleHeightBilinear(0, 0);
    const [nx, ny, nz] = SDF_DIMS;
    const [ox, oy, oz] = SDF_ORIGIN;
    const idx = (x: number, y: number, z: number) => (z * ny + y) * nx + x;

    // Build an organic stone arch spanning x:[-11, 11] with a passable tunnel under it
    for (let z = 1; z < nz - 1; z++) {
      const wz = oz + z * SDF_VOXEL_SIZE;
      for (let y = 1; y < ny - 1; y++) {
        const wy = oy + y * SDF_VOXEL_SIZE;
        for (let x = 1; x < nx - 1; x++) {
          const wx = ox + x * SDF_VOXEL_SIZE;
          const archY = baseH + 5.5 - Math.pow(wx / 10.5, 2) * 5.2;
          const tubeDist = Math.hypot(wy - archY, wz * 1.15) - 3.6;
          const noise = fbm2D(wx * 0.14, wz * 0.14 + wy * 0.1, 888, 3) * 1.1;
          const pillarCap = Math.abs(wx) - 13.5;
          const d = Math.max(tubeDist + noise, pillarCap);
          this.sdf[idx(x, y, z)] = Math.min(this.sdf[idx(x, y, z)], d);
        }
      }
    }

    this.syncChunkedSdf();
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: 'Generate Volumetric Stone Arch',
      timestamp: Date.now(),
      sdfIndices: sIdx,
      beforeSdf,
      afterSdf: new Float32Array(this.sdf),
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
  }

  public clearVolumetricSdf(): void {
    const beforeSdf = new Float32Array(this.sdf);
    const sIdx = new Uint32Array(this.sdf.length);
    for (let i = 0; i < sIdx.length; i++) sIdx[i] = i;
    this.sdf.fill(10);
    this.syncChunkedSdf();
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: 'Clear Volumetric SDF',
      timestamp: Date.now(),
      sdfIndices: sIdx,
      beforeSdf,
      afterSdf: new Float32Array(this.sdf),
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
  }

  public commitSdfStroke(label: string, touchedMap: Map<number, number>): void {
    if (touchedMap.size === 0) return;
    this.syncChunkedSdf();
    const indices = new Uint32Array(touchedMap.size);
    const before = new Float32Array(touchedMap.size);
    const after = new Float32Array(touchedMap.size);
    let k = 0;
    for (const [idx, oldVal] of touchedMap.entries()) {
      indices[k] = idx;
      before[k] = oldVal;
      after[k] = this.sdf[idx];
      k++;
    }
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label,
      timestamp: Date.now(),
      sdfIndices: indices,
      beforeSdf: before,
      afterSdf: after,
    });
  }

  public runThermalErosion(iterations: number, talusAngle: number, strength: number): number[] {
    const beforeH = new Float32Array(this.heights);
    const hIdx = new Uint32Array(this.heights.length);
    for (let i = 0; i < hIdx.length; i++) hIdx[i] = i;

    const talus = talusAngle * CELL_SIZE;
    const temp = new Float32Array(this.heights.length);
    const neighbors = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];

    for (let iter = 0; iter < iterations; iter++) {
      temp.set(this.heights);
      for (let gz = 1; gz < GRID_SIZE - 1; gz++) {
        for (let gx = 1; gx < GRID_SIZE - 1; gx++) {
          const i = gz * GRID_SIZE + gx;
          const h = temp[i];
          let maxDiff = 0;
          let totalDiff = 0;
          const diffs = [0, 0, 0, 0];

          for (let n = 0; n < 4; n++) {
            const ni = (gz + neighbors[n][1]) * GRID_SIZE + (gx + neighbors[n][0]);
            const d = h - temp[ni];
            if (d > talus) {
              diffs[n] = d - talus;
              totalDiff += diffs[n];
              if (d > maxDiff) maxDiff = d;
            }
          }

          if (totalDiff > 1e-5) {
            const moveAmount = strength * 0.35 * (maxDiff - talus);
            this.heights[i] -= moveAmount;
            for (let n = 0; n < 4; n++) {
              if (diffs[n] > 0) {
                const ni = (gz + neighbors[n][1]) * GRID_SIZE + (gx + neighbors[n][0]);
                this.heights[ni] += moveAmount * (diffs[n] / totalDiff);
              }
            }
          }
        }
      }
    }

    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `Thermal Erosion (${iterations} passes)`,
      timestamp: Date.now(),
      heightIndices: hIdx,
      beforeHeights: beforeH,
      afterHeights: new Float32Array(this.heights),
    });

    const tiles = this.chunks.map((c) => c.id);
    this.markTilesDirty(tiles);
    return tiles;
  }

  public runHydraulicErosion(dropletCount: number, strength: number, seed = 9001): number[] {
    const beforeH = new Float32Array(this.heights);
    const hIdx = new Uint32Array(this.heights.length);
    for (let i = 0; i < hIdx.length; i++) hIdx[i] = i;

    const rng = mulberry32(seed);
    const inertia = 0.25;
    const gravity = 4.0;
    const sedimentCapacityFactor = 4.0;
    const minCapacity = 0.01;
    const erodeSpeed = 0.35 * strength;
    const depositSpeed = 0.35 * strength;
    const evaporateSpeed = 0.025;
    const maxSteps = 48;

    for (let d = 0; d < dropletCount; d++) {
      let px = 2 + rng() * (GRID_SIZE - 5);
      let pz = 2 + rng() * (GRID_SIZE - 5);
      let dirX = 0;
      let dirZ = 0;
      let speed = 1;
      let water = 1;
      let sediment = 0;

      for (let step = 0; step < maxSteps; step++) {
        const ix = Math.floor(px);
        const iz = Math.floor(pz);
        if (ix < 1 || ix >= GRID_SIZE - 2 || iz < 1 || iz >= GRID_SIZE - 2) break;

        const u = px - ix;
        const v = pz - iz;
        const i00 = iz * GRID_SIZE + ix;
        const h00 = this.heights[i00];
        const h10 = this.heights[i00 + 1];
        const h01 = this.heights[i00 + GRID_SIZE];
        const h11 = this.heights[i00 + GRID_SIZE + 1];

        const gradX = (h10 - h00) * (1 - v) + (h11 - h01) * v;
        const gradZ = (h01 - h00) * (1 - u) + (h11 - h10) * u;
        const oldHeight =
          h00 * (1 - u) * (1 - v) + h10 * u * (1 - v) + h01 * (1 - u) * v + h11 * u * v;

        dirX = dirX * inertia - gradX * (1 - inertia);
        dirZ = dirZ * inertia - gradZ * (1 - inertia);
        const len = Math.hypot(dirX, dirZ);
        if (len > 1e-6) {
          dirX /= len;
          dirZ /= len;
        }

        const nx = px + dirX;
        const nz = pz + dirZ;
        if (nx < 1 || nx >= GRID_SIZE - 2 || nz < 1 || nz >= GRID_SIZE - 2) break;

        const nix = Math.floor(nx);
        const niz = Math.floor(nz);
        const nu = nx - nix;
        const nv = nz - niz;
        const ni00 = niz * GRID_SIZE + nix;
        const newHeight =
          this.heights[ni00] * (1 - nu) * (1 - nv) +
          this.heights[ni00 + 1] * nu * (1 - nv) +
          this.heights[ni00 + GRID_SIZE] * (1 - nu) * nv +
          this.heights[ni00 + GRID_SIZE + 1] * nu * nv;

        const deltaH = newHeight - oldHeight;
        const capacity = Math.max(-deltaH * speed * water * sedimentCapacityFactor, minCapacity);

        if (sediment > capacity || deltaH > 0) {
          const amountToDeposit =
            deltaH > 0 ? Math.min(deltaH, sediment) : (sediment - capacity) * depositSpeed;
          sediment -= amountToDeposit;
          this.heights[i00] += amountToDeposit * (1 - u) * (1 - v);
          this.heights[i00 + 1] += amountToDeposit * u * (1 - v);
          this.heights[i00 + GRID_SIZE] += amountToDeposit * (1 - u) * v;
          this.heights[i00 + GRID_SIZE + 1] += amountToDeposit * u * v;
        } else {
          const amountToErode = Math.min((capacity - sediment) * erodeSpeed, -deltaH);
          sediment += amountToErode;
          this.heights[i00] -= amountToErode * (1 - u) * (1 - v);
          this.heights[i00 + 1] -= amountToErode * u * (1 - v);
          this.heights[i00 + GRID_SIZE] -= amountToErode * (1 - u) * v;
          this.heights[i00 + GRID_SIZE + 1] -= amountToErode * u * v;
        }

        speed = Math.sqrt(Math.max(0.05, speed * speed + Math.max(-deltaH, 0) * gravity));
        water *= 1 - evaporateSpeed;
        px = nx;
        pz = nz;
      }
    }

    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `Hydraulic Erosion (${dropletCount} droplets)`,
      timestamp: Date.now(),
      heightIndices: hIdx,
      beforeHeights: beforeH,
      afterHeights: new Float32Array(this.heights),
    });

    const tiles = this.chunks.map((c) => c.id);
    this.markTilesDirty(tiles);
    return tiles;
  }

  /**
   * Bakes surface-level footpath & shoreline splines into heightfield and material weights.
   * Explicitly excludes Road (standalone mesh), Bridge (standalone mesh), Cave Tunnel (SDF),
   * and River (handled by dedicated applyRiverPath atomic workflow).
   */
  public bakePathsToTerrain(): number[] {
    const terrainPaths = this.paths.filter(
      (p) =>
        p.enabled !== false &&
        (p.kind === 'footpath' || p.kind === 'shoreline') &&
        p.points.length >= 2
    );
    if (terrainPaths.length === 0) return [];

    const beforeH = new Float32Array(this.heights);
    const beforeW = new Float32Array(this.weights);
    const hIdx = new Uint32Array(this.heights.length);
    for (let i = 0; i < hIdx.length; i++) hIdx[i] = i;
    const wIdx = new Uint32Array(this.weights.length);
    for (let i = 0; i < wIdx.length; i++) wIdx[i] = i;

    for (const path of terrainPaths) {
      const halfW = path.width * 0.5;
      const totalReach = halfW + path.shoulderWidth;

      for (let gz = 0; gz < GRID_SIZE; gz++) {
        const wz = this.gridToWorldZ(gz);
        for (let gx = 0; gx < GRID_SIZE; gx++) {
          const wx = this.gridToWorldX(gx);
          let bestDist = Infinity;
          let targetY = 0;

          for (let s = 0; s < path.points.length - 1; s++) {
            const a = path.points[s];
            const b = path.points[s + 1];
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const lenSq = dx * dx + dz * dz;
            const t =
              lenSq > 1e-6
                ? Math.max(0, Math.min(1, ((wx - a.x) * dx + (wz - a.z) * dz) / lenSq))
                : 0;
            const cx = a.x + t * dx;
            const cz = a.z + t * dz;
            const d = Math.hypot(wx - cx, wz - cz);
            if (d < bestDist) {
              bestDist = d;
              targetY = a.y + t * (b.y - a.y) + path.depthOffset;
            }
          }

          if (bestDist <= totalReach) {
            const idx = gz * GRID_SIZE + gx;
            const factor = bestDist <= halfW ? 1 : 1 - ((bestDist - halfW) / Math.max(0.1, path.shoulderWidth));
            const smoothFactor = factor * factor * (3 - 2 * factor);
            const alpha = bestDist <= halfW ? 1 : smoothFactor;

            this.heights[idx] = this.heights[idx] + (targetY - this.heights[idx]) * alpha;

            const wBase = idx * 4;
            const matChannel = path.kind === 'shoreline' ? 2 : 0;
            const paintStrength = Math.min(1, bestDist <= halfW ? 0.92 : smoothFactor * 0.45);
            for (let c = 0; c < 4; c++) {
              this.weights[wBase + c] *= 1 - paintStrength;
            }
            this.weights[wBase + matChannel] += paintStrength;
          }
        }
      }
    }

    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: 'Bake Surface Paths to Terrain',
      timestamp: Date.now(),
      heightIndices: hIdx,
      beforeHeights: beforeH,
      afterHeights: new Float32Array(this.heights),
      weightIndices: wIdx,
      beforeWeights: beforeW,
      afterWeights: new Float32Array(this.weights),
    });

    const tiles = this.chunks.map((c) => c.id);
    this.markTilesDirty(tiles);
    return tiles;
  }

  /**
   * Dedicated undoable River workflow: carves asymmetric banks/bed profile into heightfield &
   * material weights AND removes the temporary river guide spline in 1 atomic Undo command.
   */
  public applyRiverPath(pathId: string): number[] {
    const path = this.paths.find((p) => p.id === pathId && p.kind === 'river');
    if (!path || path.points.length < 2) return [];

    const river = normalizeRiverProfile(path.riverProfile);
    const frames = buildResampledTunnelFrames(path, 0.75);
    if (frames.length < 2) return [];

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    const maxReach =
      river.bedWidth * 0.5 + Math.max(river.bankLeftWidth, river.bankRightWidth) * 1.55 + 2.0;
    for (const f of frames) {
      minX = Math.min(minX, f.position.x - maxReach);
      maxX = Math.max(maxX, f.position.x + maxReach);
      minZ = Math.min(minZ, f.position.z - maxReach);
      maxZ = Math.max(maxZ, f.position.z + maxReach);
    }

    const minGx = Math.max(0, Math.floor(this.worldToGridX(minX)));
    const maxGx = Math.min(GRID_SIZE - 1, Math.ceil(this.worldToGridX(maxX)));
    const minGz = Math.max(0, Math.floor(this.worldToGridZ(minZ)));
    const maxGz = Math.min(GRID_SIZE - 1, Math.ceil(this.worldToGridZ(maxZ)));

    const heightSnapshot = new Float32Array(this.heights);
    const sampleSnapBilinear = (wx: number, wz: number): number => {
      const fx = Math.max(0, Math.min(GRID_SIZE - 1.0001, this.worldToGridX(wx)));
      const fz = Math.max(0, Math.min(GRID_SIZE - 1.0001, this.worldToGridZ(wz)));
      const ix = Math.floor(fx);
      const iz = Math.floor(fz);
      const tx = fx - ix;
      const tz = fz - iz;
      const h00 = heightSnapshot[iz * GRID_SIZE + ix];
      const h10 = heightSnapshot[iz * GRID_SIZE + ix + 1];
      const h01 = heightSnapshot[(iz + 1) * GRID_SIZE + ix];
      const h11 = heightSnapshot[(iz + 1) * GRID_SIZE + ix + 1];
      return (h00 + (h10 - h00) * tx) * (1 - tz) + (h01 + (h11 - h01) * tx) * tz;
    };

    const touchedH = new Map<number, number>();
    const touchedW = new Map<number, number>();

    for (let gz = minGz; gz <= maxGz; gz++) {
      const wz = this.gridToWorldZ(gz);
      for (let gx = minGx; gx <= maxGx; gx++) {
        const wx = this.gridToWorldX(gx);
        const idx = gz * GRID_SIZE + gx;
        const oldH = heightSnapshot[idx];
        const sample = evaluateRiverCorridorSample(
          river,
          frames,
          wx,
          wz,
          oldH,
          sampleSnapBilinear,
          path.depthOffset
        );
        if (!sample.affected) continue;

        if (!touchedH.has(idx)) touchedH.set(idx, oldH);
        const nextH = Math.max(-25, Math.min(60, oldH + (sample.targetHeight - oldH) * sample.heightBlend));
        this.heights[idx] = Number.isFinite(nextH) ? nextH : oldH;

        const wBase = idx * 4;
        for (let c = 0; c < 4; c++) {
          if (!touchedW.has(wBase + c)) touchedW.set(wBase + c, this.weights[wBase + c]);
        }

        const totalMat = Math.min(0.96, sample.bedMaterialWeight + sample.bankMaterialWeight);
        if (totalMat > 1e-4) {
          for (let c = 0; c < 4; c++) {
            this.weights[wBase + c] *= 1 - totalMat;
          }
          this.weights[wBase + river.bedMaterialChannel] += sample.bedMaterialWeight;
          this.weights[wBase + river.bankMaterialChannel] += sample.bankMaterialWeight;
          let sum = 0;
          for (let c = 0; c < 4; c++) {
            this.weights[wBase + c] = Math.max(0, this.weights[wBase + c]);
            sum += this.weights[wBase + c];
          }
          if (sum > 1e-6) {
            for (let c = 0; c < 4; c++) {
              this.weights[wBase + c] /= sum;
            }
          }
        }
      }
    }

    const beforePaths = structuredClone(this.paths);
    this.paths = this.paths.filter((p) => p.id !== pathId);

    const hIndices = new Uint32Array(touchedH.size);
    const beforeH = new Float32Array(touchedH.size);
    const afterH = new Float32Array(touchedH.size);
    let hk = 0;
    for (const [idx, val] of touchedH.entries()) {
      hIndices[hk] = idx;
      beforeH[hk] = val;
      afterH[hk] = this.heights[idx];
      hk++;
    }

    const wIndices = new Uint32Array(touchedW.size);
    const beforeW = new Float32Array(touchedW.size);
    const afterW = new Float32Array(touchedW.size);
    let wk = 0;
    for (const [idx, val] of touchedW.entries()) {
      wIndices[wk] = idx;
      beforeW[wk] = val;
      afterW[wk] = this.weights[idx];
      wk++;
    }

    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `Apply River (${path.name})`,
      timestamp: Date.now(),
      heightIndices: hIndices,
      beforeHeights: beforeH,
      afterHeights: afterH,
      weightIndices: wIndices,
      beforeWeights: beforeW,
      afterWeights: afterW,
      beforePaths,
      afterPaths: structuredClone(this.paths),
    });

    const tiles = this.getTilesInGridBounds(minGx, maxGx, minGz, maxGz);
    this.markTilesDirty(tiles);
    return tiles;
  }

  /**
   * Separate explicit Road Terrain Levelling utility: smooths/grades terrain under a road corridor
   * without removing the Road spline or converting it out of its standalone mesh workflow.
   */
  public applyRoadLevelingCorridor(pathId: string): number[] {
    const path = this.paths.find((p) => p.id === pathId && p.kind === 'road');
    if (!path || path.points.length < 2) return [];

    const frames = buildResampledTunnelFrames(path, 0.75);
    if (frames.length < 2) return [];
    const prof = normalizeRoadProfile(path.roadProfile);
    const halfW = Math.max(0.75, path.width * 0.5);
    const coreLeft = halfW + prof.shoulderLeftWidth + prof.kerbWidth;
    const coreRight = halfW + prof.shoulderRightWidth + prof.kerbWidth;
    const blendBand = Math.max(0.5, path.shoulderWidth);
    const maxReach = Math.max(coreLeft, coreRight) + blendBand + 1.5;

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const f of frames) {
      minX = Math.min(minX, f.position.x - maxReach);
      maxX = Math.max(maxX, f.position.x + maxReach);
      minZ = Math.min(minZ, f.position.z - maxReach);
      maxZ = Math.max(maxZ, f.position.z + maxReach);
    }

    const minGx = Math.max(0, Math.floor(this.worldToGridX(minX)));
    const maxGx = Math.min(GRID_SIZE - 1, Math.ceil(this.worldToGridX(maxX)));
    const minGz = Math.max(0, Math.floor(this.worldToGridZ(minZ)));
    const maxGz = Math.min(GRID_SIZE - 1, Math.ceil(this.worldToGridZ(maxZ)));

    const touchedH = new Map<number, number>();
    for (let gz = minGz; gz <= maxGz; gz++) {
      const wz = this.gridToWorldZ(gz);
      for (let gx = minGx; gx <= maxGx; gx++) {
        const wx = this.gridToWorldX(gx);
        let bestIdx = 0;
        let bestD2 = Infinity;
        for (let i = 0; i < frames.length; i++) {
          const dx = wx - frames[i].position.x;
          const dz = wz - frames[i].position.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestIdx = i;
          }
        }
        const f = frames[bestIdx];
        const dx = wx - f.position.x;
        const dz = wz - f.position.z;
        const axial = dx * f.tangent.x + dz * f.tangent.z;
        const lateral = dx * f.right.x + dz * f.right.z;
        if ((bestIdx === 0 && axial < -blendBand) || (bestIdx === frames.length - 1 && axial > blendBand)) {
          continue;
        }
        const coreEdge = lateral < 0 ? coreLeft : coreRight;
        const dist = Math.abs(lateral);
        if (dist > coreEdge + blendBand) continue;

        const u = dist <= coreEdge ? 1 : 1 - (dist - coreEdge) / blendBand;
        const alpha = u * u * (3 - 2 * u);
        const targetY = f.position.y + path.depthOffset;
        const idx = gz * GRID_SIZE + gx;
        const oldH = this.heights[idx];
        if (!touchedH.has(idx)) touchedH.set(idx, oldH);
        const nextH = Math.max(-25, Math.min(60, oldH + (targetY - oldH) * alpha));
        this.heights[idx] = Number.isFinite(nextH) ? nextH : oldH;
      }
    }

    if (touchedH.size === 0) return [];
    const hIndices = new Uint32Array(touchedH.size);
    const beforeH = new Float32Array(touchedH.size);
    const afterH = new Float32Array(touchedH.size);
    let k = 0;
    for (const [idx, oldVal] of touchedH.entries()) {
      hIndices[k] = idx;
      beforeH[k] = oldVal;
      afterH[k] = this.heights[idx];
      k++;
    }

    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `Level Road Corridor (${path.name})`,
      timestamp: Date.now(),
      heightIndices: hIndices,
      beforeHeights: beforeH,
      afterHeights: afterH,
    });

    const tiles = this.getTilesInGridBounds(minGx, maxGx, minGz, maxGz);
    this.markTilesDirty(tiles);
    return tiles;
  }

  public generateCaveTunnelSdf(pathId?: string): TunnelGenerationReport {
    const targets = this.paths.filter(
      (p) =>
        p.kind === 'cave-tunnel' &&
        p.enabled !== false &&
        p.points.length >= 2 &&
        (!pathId || p.id === pathId)
    );
    if (targets.length === 0) {
      return {
        modifiedVoxels: 0,
        touchedChunkKeys: [],
        selfIntersectionCount: 0,
        resampledPoints: 0,
        intentionalBoundaryOpenings: [],
      };
    }

    const beforeSdf = new Float32Array(this.sdf);
    const sIdx = new Uint32Array(this.sdf.length);
    for (let i = 0; i < sIdx.length; i++) sIdx[i] = i;
    const beforeFormations = structuredClone(this.tunnelFormations);
    const beforeCave = structuredClone(this.caveData);

    const totalReport: TunnelGenerationReport = {
      modifiedVoxels: 0,
      touchedChunkKeys: [],
      selfIntersectionCount: 0,
      resampledPoints: 0,
      intentionalBoundaryOpenings: [],
    };

    for (const tunnel of targets) {
      const rep = applyCaveTunnelToDenseSdf(this.sdf, SDF_DIMS, SDF_ORIGIN, SDF_VOXEL_SIZE, tunnel);
      totalReport.modifiedVoxels += rep.modifiedVoxels;
      totalReport.selfIntersectionCount += rep.selfIntersectionCount;
      totalReport.resampledPoints += rep.resampledPoints;
      for (const k of rep.touchedChunkKeys) {
        if (!totalReport.touchedChunkKeys.includes(k)) totalReport.touchedChunkKeys.push(k);
      }
      for (const op of rep.intentionalBoundaryOpenings) {
        if (!totalReport.intentionalBoundaryOpenings.includes(op)) {
          totalReport.intentionalBoundaryOpenings.push(op);
        }
      }
    }

    this.syncChunkedSdf();
    for (const tunnel of targets) {
      const sparseRep = applyCaveTunnelToChunkedVolume(this.chunkedSdf, tunnel);
      totalReport.modifiedVoxels += sparseRep.modifiedVoxels;
      for (const k of sparseRep.touchedChunkKeys) {
        if (!totalReport.touchedChunkKeys.includes(k)) totalReport.touchedChunkKeys.push(k);
      }
      for (const op of sparseRep.intentionalBoundaryOpenings) {
        if (!totalReport.intentionalBoundaryOpenings.includes(op)) {
          totalReport.intentionalBoundaryOpenings.push(op);
        }
      }
    }

    // Opt-in formations refresh only for tunnels that enabled formations and exceed threshold
    const targetIds = new Set(targets.map((t) => t.id));
    const keptFormations = this.tunnelFormations.filter((f) => !targetIds.has(f.pathId));
    const generatedFormations: CaveFormationInstance[] = [];
    for (const tunnel of targets) {
      const cfg = normalizeTunnelConfig(tunnel.tunnelConfig);
      if (cfg.formations.enabled && cfg.smoothnessRoughness >= cfg.roughnessFormationThreshold) {
        generatedFormations.push(
          ...generateSeededTunnelFormations(tunnel, this.sdf, SDF_DIMS, SDF_ORIGIN, SDF_VOXEL_SIZE)
        );
      }
    }
    this.tunnelFormations = [...keptFormations, ...generatedFormations];
    // A spline-generated cave/tunnel gets its own protected pure-clay base.
    // Keep this inside the same history entry as the tunnel SDF operation.
    this.caveData = { ...this.caveData, substrateMode: 'clay-only' };

    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: 'Generate SDF Tunnel',
      timestamp: Date.now(),
      sdfIndices: sIdx,
      beforeSdf,
      afterSdf: new Float32Array(this.sdf),
      beforeTunnelFormations: beforeFormations,
      afterTunnelFormations: structuredClone(this.tunnelFormations),
      beforeCave,
      afterCave: structuredClone(this.caveData),
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
    return totalReport;
  }

  public generateFormationsForTunnel(pathId: string): CaveFormationInstance[] {
    const tunnel = this.paths.find((p) => p.id === pathId && p.kind === 'cave-tunnel');
    if (!tunnel || tunnel.points.length < 2) return [];
    const beforeFormations = structuredClone(this.tunnelFormations);
    const nextForPath = generateSeededTunnelFormations(
      tunnel,
      this.sdf,
      SDF_DIMS,
      SDF_ORIGIN,
      SDF_VOXEL_SIZE
    );
    this.tunnelFormations = [
      ...this.tunnelFormations.filter((f) => f.pathId !== pathId),
      ...nextForPath,
    ];
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `Generate Formations (${tunnel.name})`,
      timestamp: Date.now(),
      beforeTunnelFormations: beforeFormations,
      afterTunnelFormations: structuredClone(this.tunnelFormations),
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
    return nextForPath;
  }

  public clearTunnelFormations(pathId?: string): void {
    const beforeFormations = structuredClone(this.tunnelFormations);
    this.tunnelFormations = pathId
      ? this.tunnelFormations.filter((f) => f.pathId !== pathId)
      : [];
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: pathId ? 'Clear Tunnel Formations' : 'Clear All Formations',
      timestamp: Date.now(),
      beforeTunnelFormations: beforeFormations,
      afterTunnelFormations: structuredClone(this.tunnelFormations),
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
  }

  public updateSplinePath(
    pathId: string,
    patch: Partial<Omit<SplinePath, 'id'>>,
    recordHistory = true
  ): boolean {
    const idx = this.paths.findIndex((p) => p.id === pathId);
    if (idx < 0) return false;
    const before = structuredClone(this.paths);
    this.paths[idx] = { ...this.paths[idx], ...patch };
    if (recordHistory) {
      this.pushCommand({
        id: `cmd-${Date.now()}`,
        label: `Edit Spline (${this.paths[idx].name})`,
        timestamp: Date.now(),
        beforePaths: before,
        afterPaths: structuredClone(this.paths),
      });
    }
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
    return true;
  }

  public insertSplinePoint(pathId: string, afterIndex: number): boolean {
    const path = this.paths.find((p) => p.id === pathId);
    if (!path || path.points.length < 2) return false;
    const idx = Math.max(0, Math.min(path.points.length - 2, afterIndex));
    const a = path.points[idx];
    const b = path.points[idx + 1];
    const before = structuredClone(this.paths);
    path.points.splice(idx + 1, 0, {
      x: (a.x + b.x) * 0.5,
      y: (a.y + b.y) * 0.5,
      z: (a.z + b.z) * 0.5,
      width: a.width !== undefined && b.width !== undefined ? (a.width + b.width) * 0.5 : undefined,
      height: a.height !== undefined && b.height !== undefined ? (a.height + b.height) * 0.5 : undefined,
      chamberScale: ((a.chamberScale ?? 1) + (b.chamberScale ?? 1)) * 0.5,
    });
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `Insert Point (${path.name})`,
      timestamp: Date.now(),
      beforePaths: before,
      afterPaths: structuredClone(this.paths),
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
    return true;
  }

  public deleteSplinePoint(pathId: string, pointIndex: number): boolean {
    const path = this.paths.find((p) => p.id === pathId);
    if (!path || pointIndex < 0 || pointIndex >= path.points.length || path.points.length <= 2) {
      return false;
    }
    const before = structuredClone(this.paths);
    path.points.splice(pointIndex, 1);
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `Delete Point (${path.name})`,
      timestamp: Date.now(),
      beforePaths: before,
      afterPaths: structuredClone(this.paths),
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
    return true;
  }

  public reverseSplinePath(pathId: string): boolean {
    const path = this.paths.find((p) => p.id === pathId);
    if (!path || path.points.length < 2) return false;
    const before = structuredClone(this.paths);
    path.points.reverse();
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `Reverse Spline (${path.name})`,
      timestamp: Date.now(),
      beforePaths: before,
      afterPaths: structuredClone(this.paths),
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
    return true;
  }

  public smoothSplinePath(pathId: string): boolean {
    const path = this.paths.find((p) => p.id === pathId);
    if (!path || path.points.length < 3) return false;
    const before = structuredClone(this.paths);
    const orig = structuredClone(path.points);
    for (let i = 1; i < orig.length - 1; i++) {
      path.points[i] = {
        ...orig[i],
        x: orig[i - 1].x * 0.25 + orig[i].x * 0.5 + orig[i + 1].x * 0.25,
        y: orig[i - 1].y * 0.25 + orig[i].y * 0.5 + orig[i + 1].y * 0.25,
        z: orig[i - 1].z * 0.25 + orig[i].z * 0.5 + orig[i + 1].z * 0.25,
      };
    }
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `Smooth Spline (${path.name})`,
      timestamp: Date.now(),
      beforePaths: before,
      afterPaths: structuredClone(this.paths),
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
    return true;
  }

  /**
   * Texture Fill Bucket (DBG-0011): Flood-fills material weights in contiguous or global mode.
   */
  public applyTextureFillBucket(
    wx: number,
    wz: number,
    targetChannel: MaterialChannel,
    options: TextureFillOptions,
    brush: BrushSettings
  ): number[] {
    const startGx = Math.max(0, Math.min(GRID_SIZE - 1, Math.round(this.worldToGridX(wx))));
    const startGz = Math.max(0, Math.min(GRID_SIZE - 1, Math.round(this.worldToGridZ(wz))));
    const startIdx = startGz * GRID_SIZE + startGx;
    const startW = [
      this.weights[startIdx * 4],
      this.weights[startIdx * 4 + 1],
      this.weights[startIdx * 4 + 2],
      this.weights[startIdx * 4 + 3],
    ];

    const beforeW = new Float32Array(this.weights);
    const wIdx = new Uint32Array(this.weights.length);
    for (let i = 0; i < wIdx.length; i++) wIdx[i] = i;

    const tol = Math.max(0.02, Math.min(1.0, options.tolerance));
    const op = Math.max(0.05, Math.min(1.0, options.opacity));

    const matches = (gx: number, gz: number): boolean => {
      const idx = gz * GRID_SIZE + gx;
      const base = idx * 4;
      const dist = Math.hypot(
        this.weights[base] - startW[0],
        this.weights[base + 1] - startW[1],
        this.weights[base + 2] - startW[2],
        this.weights[base + 3] - startW[3]
      );
      if (dist > tol * 1.45) return false;
      if (options.respectConstraints && brush.constraints.enabled) {
        const h = this.heights[idx];
        const slopeDeg = (Math.atan(this.sampleSlope(gx, gz)) * 180) / Math.PI;
        if (!passesTerrainConstraints(h, slopeDeg, brush.constraints)) return false;
      }
      if (options.respectMask && brush.mask.enabled) {
        const pWx = this.gridToWorldX(gx);
        const pWz = this.gridToWorldZ(gz);
        const m = sharedBrushMaskSampler.sample(brush.mask, pWx, pWz, wx, wz, Math.max(4, brush.radius * 2), wx, wz);
        if (m < 0.2) return false;
      }
      return true;
    };

    const filled = new Uint8Array(GRID_SIZE * GRID_SIZE);
    if (options.mode === 'global') {
      for (let gz = 0; gz < GRID_SIZE; gz++) {
        for (let gx = 0; gx < GRID_SIZE; gx++) {
          if (matches(gx, gz)) filled[gz * GRID_SIZE + gx] = 1;
        }
      }
    } else {
      const queue: number[] = [startIdx];
      const visited = new Uint8Array(GRID_SIZE * GRID_SIZE);
      visited[startIdx] = 1;
      while (queue.length > 0) {
        const idx = queue.pop()!;
        const gx = idx % GRID_SIZE;
        const gz = Math.floor(idx / GRID_SIZE);
        if (!matches(gx, gz)) continue;
        filled[idx] = 1;
        const nbs = [
          gx > 0 ? idx - 1 : -1,
          gx < GRID_SIZE - 1 ? idx + 1 : -1,
          gz > 0 ? idx - GRID_SIZE : -1,
          gz < GRID_SIZE - 1 ? idx + GRID_SIZE : -1,
        ];
        for (const nb of nbs) {
          if (nb >= 0 && !visited[nb]) {
            visited[nb] = 1;
            queue.push(nb);
          }
        }
      }
    }

    let count = 0;
    for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
      if (!filled[i]) continue;
      count++;
      const base = i * 4;
      if (options.blendMode === 'replace' && op >= 0.99) {
        for (let c = 0; c < 4; c++) {
          this.weights[base + c] = c === targetChannel ? 1 : 0;
        }
      } else {
        for (let c = 0; c < 4; c++) {
          const target = c === targetChannel ? 1 : 0;
          this.weights[base + c] = this.weights[base + c] * (1 - op) + target * op;
        }
      }
    }

    if (count === 0) return [];
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `Texture Fill (${options.mode})`,
      timestamp: Date.now(),
      weightIndices: wIdx,
      beforeWeights: beforeW,
      afterWeights: new Float32Array(this.weights),
    });
    const tiles = this.chunks.map((c) => c.id);
    this.markTilesDirty(tiles);
    return tiles;
  }

  public commitMixerLayersChange(label: string, nextLayers: TextureMixerLayer[]): void {
    const before = structuredClone(this.textureMixerLayers);
    this.textureMixerLayers = structuredClone(nextLayers);
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label,
      timestamp: Date.now(),
      beforeMixerLayers: before,
      afterMixerLayers: structuredClone(this.textureMixerLayers),
    });
    this.syncUnifiedFromLegacyPreservingRecipes();
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
  }

  private syncUnifiedFromLegacyPreservingRecipes(): void {
    const fresh = migrateLegacyToUnifiedLayers(
      this.textureMixerLayers,
      this.heightDisplacement,
      this.caveData
    );
    const prevById = new Map(this.unifiedLayers.map((l) => [l.id, l]));
    const otherCaveLayers = this.unifiedLayers.filter(
      (l) => l.domain === 'cave' && l.ownerId !== this.caveData.id
    );
    this.unifiedLayers = [
      ...fresh.map((item) => {
        const old = prevById.get(item.id);
        if (!old) return item;
        const nextRecipe = structuredClone(old.mixerRecipe);
        if (item.domain === 'surface') {
          nextRecipe.blendMode = item.blendMode;
          nextRecipe.surfaceMask.maskSource = item.mixerRecipe.surfaceMask.maskSource;
          nextRecipe.surfaceMask.weightChannel = item.mixerRecipe.surfaceMask.weightChannel;
          nextRecipe.autoTile = { ...old.mixerRecipe.autoTile, ...item.mixerRecipe.autoTile };
          if (item.payloadKind === 'surface-pbr' && item.mixerRecipe.sources.length === 0) {
            nextRecipe.sources = [];
          }
          if (nextRecipe.sources[0] && item.mixerRecipe.sources[0]) {
            nextRecipe.sources[0] = {
              ...nextRecipe.sources[0],
              materialId: item.mixerRecipe.sources[0].materialId,
              worldScale: item.mixerRecipe.sources[0].worldScale,
              seed: item.mixerRecipe.sources[0].seed,
            };
          }
        }
        return {
          ...item,
          layerFill: old.layerFill ?? item.layerFill,
          grayscaleDisplacement:
            item.payloadKind === 'cave-displacement'
              ? item.grayscaleDisplacement
              : old.grayscaleDisplacement ?? item.grayscaleDisplacement,
          mixerRecipe: nextRecipe,
        };
      }),
      ...otherCaveLayers,
    ];
    if (!this.unifiedLayers.some((l) => l.id === this.activeLayerId)) {
      this.activeLayerId = this.unifiedLayers[0]?.id ?? null;
    }
  }

  public commitUnifiedLayersChange(
    label: string,
    nextLayers: UnifiedMaterialLayer[],
    nextActiveId: string | null = this.activeLayerId
  ): void {
    const beforeLayers = structuredClone(this.unifiedLayers);
    const beforeActive = this.activeLayerId;
    const beforeMixer = structuredClone(this.textureMixerLayers);
    const beforeCave = structuredClone(this.caveData);

    this.unifiedLayers = structuredClone(nextLayers);
    this.activeLayerId =
      nextActiveId && this.unifiedLayers.some((l) => l.id === nextActiveId)
        ? nextActiveId
        : this.unifiedLayers[0]?.id ?? null;

    const synced = syncUnifiedToLegacyState(
      this.unifiedLayers,
      this.textureMixerLayers,
      this.caveData
    );
    this.textureMixerLayers = synced.mixerLayers;
    this.caveData = synced.caveData;

    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label,
      timestamp: Date.now(),
      beforeMixerLayers: beforeMixer,
      afterMixerLayers: structuredClone(this.textureMixerLayers),
      beforeCave,
      afterCave: structuredClone(this.caveData),
      beforeUnifiedLayers: beforeLayers,
      afterUnifiedLayers: structuredClone(this.unifiedLayers),
      beforeActiveLayerId: beforeActive,
      afterActiveLayerId: this.activeLayerId,
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
  }

  public commitUnifiedMixerRecipe(layerId: string, recipe: UnifiedMixerRecipe): boolean {
    const target = this.unifiedLayers.find((l) => l.id === layerId);
    if (!target || target.locked) return false;

    const nextLayers = this.unifiedLayers.map((l) => {
      if (l.id !== layerId) return l;
      if (l.domain === 'cave' && l.payloadKind === 'cave-colour') {
        const tunnelPaths = this.paths.filter((p) => p.kind === 'cave-tunnel');
        return bakeCaveMixerRecipeToLayer(
          l,
          recipe,
          this.caveData,
          this.sdf,
          SDF_DIMS,
          SDF_ORIGIN,
          SDF_VOXEL_SIZE,
          tunnelPaths
        );
      }
      return {
        ...structuredClone(l),
        materialId: recipe.sources[0]?.materialId ?? l.materialId,
        blendMode: recipe.blendMode,
        weightChannel: recipe.surfaceMask.weightChannel,
        mixerRecipe: structuredClone(recipe),
      };
    });

    this.commitUnifiedLayersChange(`Apply Material Mixer (${target.name})`, nextLayers, layerId);
    return true;
  }

  public flattenUnifiedLayers(targetIds: string[]): FlattenLayersResult {
    const res = flattenCompatibleLayers(this.unifiedLayers, targetIds);
    if (!res.ok) return res;
    this.commitUnifiedLayersChange(
      'Merge / Flatten Compatible Layers',
      res.layers,
      res.mergedLayerId ?? this.activeLayerId
    );
    return res;
  }

  public commitCaveOpeningBlendChange(
    label: string,
    next: CaveOpeningBlendSettings
  ): void {
    const before = structuredClone(this.caveOpeningBlend);
    this.caveOpeningBlend = structuredClone(next);
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label,
      timestamp: Date.now(),
      beforeCaveOpeningBlend: before,
      afterCaveOpeningBlend: structuredClone(this.caveOpeningBlend),
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
  }

  /**
   * Creates a new cave SDF geometry + CaveDocumentData per New Cave Dialog (CAVE_AND_TUNNEL_WORKFLOW §3).
   * Material seed affects ONLY material distribution, never randomly distorting cave geometry.
   */
  public createNewCaveSetup(opts: NewCaveOptions): void {
    const beforeSdf = new Float32Array(this.sdf);
    const sIdx = new Uint32Array(this.sdf.length);
    for (let i = 0; i < sIdx.length; i++) sIdx[i] = i;
    const beforeCave = structuredClone(this.caveData);

    this.sdf.fill(10);
    const [nx, ny, nz] = SDF_DIMS;
    const [ox, oy, oz] = SDF_ORIGIN;
    const baseH = this.sampleHeightBilinear(0, 0);
    const r = Math.max(6, Math.min(22, opts.boundsRadius));

    if (opts.template !== 'empty') {
      for (let z = 1; z < nz - 1; z++) {
        const wz = oz + z * SDF_VOXEL_SIZE;
        for (let y = 1; y < ny - 1; y++) {
          const wy = oy + y * SDF_VOXEL_SIZE;
          for (let x = 1; x < nx - 1; x++) {
            const wx = ox + x * SDF_VOXEL_SIZE;
            let d = 10;
            if (opts.template === 'stone-arch') {
              const archY = baseH + 5.5 - Math.pow(wx / (r * 0.55), 2) * 5.2;
              const tubeDist = Math.hypot(wy - archY, wz * 1.15) - 3.6;
              const rockShell = fbm2D(wx * 0.14, wz * 0.14 + wy * 0.1, 888, 3) * 1.1;
              d = Math.max(tubeDist + rockShell, Math.abs(wx) - r * 0.72);
            } else if (opts.template === 'natural-chamber') {
              const shellDist = Math.hypot(wx, (wy - baseH - 2.5) * 1.25, wz) - r * 0.65;
              const innerVoid = -(Math.hypot(wx, (wy - baseH - 2.0) * 1.35, wz) - r * 0.42);
              const entrance = -(Math.hypot(wy - baseH - 1.5, wx) - 2.8);
              const carveMouth = wz > 0 ? entrance : -10;
              d = Math.max(shellDist, Math.max(innerVoid, wz > 0 && opts.entranceCount > 0 ? carveMouth : innerVoid));
            } else if (opts.template === 'tunnel' || opts.template === 'chamber-tunnel') {
              const mound = Math.hypot(wx * 0.75, (wy - baseH - 2.2) * 1.25, wz * 0.6) - r * 0.7;
              const bore = -(Math.hypot(wx, wy - baseH - 1.8) - 2.7);
              const chamber =
                opts.template === 'chamber-tunnel'
                  ? -(Math.hypot(wx, (wy - baseH - 2.5) * 1.2, wz) - r * 0.34)
                  : 10;
              d = Math.max(mound, Math.min(bore, chamber));
            }
            this.sdf[(z * ny + y) * nx + x] = d;
          }
        }
      }
    }

    this.caveData = createNewCaveDocument(opts);
    this.syncChunkedSdf();
    const beforeUnified = structuredClone(this.unifiedLayers);
    const beforeActive = this.activeLayerId;
    this.syncUnifiedFromLegacyPreservingRecipes();

    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `New Cave: ${opts.name}`,
      timestamp: Date.now(),
      sdfIndices: sIdx,
      beforeSdf,
      afterSdf: new Float32Array(this.sdf),
      beforeCave,
      afterCave: structuredClone(this.caveData),
      beforeUnifiedLayers: beforeUnified,
      afterUnifiedLayers: structuredClone(this.unifiedLayers),
      beforeActiveLayerId: beforeActive,
      afterActiveLayerId: this.activeLayerId,
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
  }

  public commitCaveDataChange(label: string, nextCave: CaveDocumentData): void {
    const before = structuredClone(this.caveData);
    const beforeUnified = structuredClone(this.unifiedLayers);
    this.caveData = structuredClone(nextCave);
    this.syncUnifiedFromLegacyPreservingRecipes();
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label,
      timestamp: Date.now(),
      beforeCave: before,
      afterCave: structuredClone(this.caveData),
      beforeUnifiedLayers: beforeUnified,
      afterUnifiedLayers: structuredClone(this.unifiedLayers),
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
  }

  public bakeHeightArray(
    samples: Float32Array,
    imgWidth: number,
    imgHeight: number,
    scale: number,
    label = 'Bake Height Relief Map'
  ): number[] {
    if (imgWidth <= 0 || imgHeight <= 0 || samples.length < imgWidth * imgHeight) {
      return [];
    }
    const beforeH = new Float32Array(this.heights);
    const hIdx = new Uint32Array(this.heights.length);
    for (let i = 0; i < hIdx.length; i++) hIdx[i] = i;

    for (let gz = 0; gz < GRID_SIZE; gz++) {
      const v = gz / (GRID_SIZE - 1);
      const fy = v * (imgHeight - 1);
      const iy = Math.floor(fy);
      const iy1 = Math.min(imgHeight - 1, iy + 1);
      const ty = fy - iy;
      for (let gx = 0; gx < GRID_SIZE; gx++) {
        const u = gx / (GRID_SIZE - 1);
        const fx = u * (imgWidth - 1);
        const ix = Math.floor(fx);
        const ix1 = Math.min(imgWidth - 1, ix + 1);
        const tx = fx - ix;

        const s00 = samples[iy * imgWidth + ix];
        const s10 = samples[iy * imgWidth + ix1];
        const s01 = samples[iy1 * imgWidth + ix];
        const s11 = samples[iy1 * imgWidth + ix1];
        const sx0 = s00 + (s10 - s00) * tx;
        const sx1 = s01 + (s11 - s01) * tx;
        const s = sx0 + (sx1 - sx0) * ty;

        const idx = gz * GRID_SIZE + gx;
        const delta = (s - 0.5) * scale;
        this.heights[idx] = Math.max(-25, Math.min(60, this.heights[idx] + delta));
      }
    }

    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label,
      timestamp: Date.now(),
      heightIndices: hIdx,
      beforeHeights: beforeH,
      afterHeights: new Float32Array(this.heights),
    });
    const allTiles = this.chunks.map((c) => c.id);
    this.markTilesDirty(allTiles);
    return allTiles;
  }

  public computeScatterCandidates(rules: ScatterRuleSettings): ScatterInstance[] {
    const rng = mulberry32(rules.seed);
    const out: ScatterInstance[] = [];
    const targetAttempts = Math.round(rules.density * 380);
    const minDistSq = rules.minSpacing * rules.minSpacing;

    for (let i = 0; i < targetAttempts; i++) {
      const wx = (rng() * 2 - 1) * (HALF_WORLD - 4);
      const wz = (rng() * 2 - 1) * (HALF_WORLD - 4);
      const gx = Math.round(this.worldToGridX(wx));
      const gz = Math.round(this.worldToGridZ(wz));
      const y = this.sampleHeightBilinear(wx, wz);

      if (this.environment.waterEnabled && y < this.environment.waterLevel + 0.45) continue;
      if (y < rules.minHeight || y > rules.maxHeight) continue;

      const slopeRad = Math.atan(this.sampleSlope(gx, gz));
      const slopeDeg = (slopeRad * 180) / Math.PI;
      if (slopeDeg < rules.minSlopeDeg || slopeDeg > rules.maxSlopeDeg) continue;

      let tooClose = false;
      for (let j = 0; j < out.length; j++) {
        const dx = out[j].x - wx;
        const dz = out[j].z - wz;
        if (dx * dx + dz * dz < minDistSq) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const scaleBase = rules.kind === 'shrub' ? 0.58 + rng() * 0.45 : 0.78 + rng() * 0.55;
      out.push({
        id: `${rules.kind}-${rules.seed}-${i}`,
        kind: rules.kind,
        x: wx,
        y,
        z: wz,
        scale: scaleBase,
        yaw: rng() * Math.PI * 2,
        tint: 0.85 + rng() * 0.3,
      });
    }
    return out;
  }

  public paintScatterAt(
    kind: ScatterKind,
    cx: number,
    cz: number,
    brush: BrushSettings,
    strokeOriginX = cx,
    strokeOriginZ = cz,
    attempts = 3,
    rngFn: () => number = Math.random
  ): number {
    const r = Math.max(0.5, brush.radius);
    let added = 0;
    const minDist = kind === 'shrub' ? 1.15 : 1.8;

    for (let i = 0; i < attempts; i++) {
      const ang = rngFn() * Math.PI * 2;
      const dist = Math.sqrt(rngFn()) * r;
      const wx = Math.max(-HALF_WORLD + 2, Math.min(HALF_WORLD - 2, cx + Math.cos(ang) * dist));
      const wz = Math.max(-HALF_WORLD + 2, Math.min(HALF_WORLD - 2, cz + Math.sin(ang) * dist));
      const maskAlpha = sharedBrushMaskSampler.sample(
        brush.mask,
        wx,
        wz,
        cx,
        cz,
        r,
        strokeOriginX,
        strokeOriginZ
      );
      if (maskAlpha < 0.28 || rngFn() > maskAlpha) continue;

      const wy = this.sampleHeightBilinear(wx, wz);
      if (this.environment.waterEnabled && wy < this.environment.waterLevel + 0.3) continue;
      const gx = Math.round(this.worldToGridX(wx));
      const gz = Math.round(this.worldToGridZ(wz));
      const slopeDeg = (Math.atan(this.sampleSlope(gx, gz)) * 180) / Math.PI;
      if (!passesTerrainConstraints(wy, slopeDeg, brush.constraints)) continue;

      const tooClose = this.scatter.some((s) => Math.hypot(s.x - wx, s.z - wz) < minDist);
      if (!tooClose) {
        this.scatter.push({
          id: `paint-${Date.now()}-${Math.floor(rngFn() * 1e7)}-${i}`,
          kind,
          x: wx,
          y: wy,
          z: wz,
          scale: kind === 'shrub' ? 0.58 + rngFn() * 0.45 : 0.78 + rngFn() * 0.55,
          yaw: rngFn() * Math.PI * 2,
          tint: 0.85 + rngFn() * 0.3,
        });
        added++;
      }
    }
    return added;
  }

  public eraseScatterAt(
    cx: number,
    cz: number,
    brush: BrushSettings,
    strokeOriginX = cx,
    strokeOriginZ = cz
  ): number {
    const r = Math.max(0.5, brush.radius);
    const prevLen = this.scatter.length;
    this.scatter = this.scatter.filter((s) => {
      if (Math.hypot(s.x - cx, s.z - cz) > r) return true;
      const maskAlpha = sharedBrushMaskSampler.sample(
        brush.mask,
        s.x,
        s.z,
        cx,
        cz,
        r,
        strokeOriginX,
        strokeOriginZ
      );
      return maskAlpha < 0.35;
    });
    return prevLen - this.scatter.length;
  }

  public applyAutoScatter(rules: ScatterRuleSettings, replaceExisting: boolean): void {
    const beforeScatter = structuredClone(this.scatter);
    const next = this.computeScatterCandidates(rules);
    if (replaceExisting) {
      this.scatter = [
        ...this.scatter.filter((s) => s.kind !== rules.kind),
        ...next,
      ];
    } else {
      this.scatter = [...this.scatter, ...next];
    }

    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `Auto-Scatter ${rules.kind}`,
      timestamp: Date.now(),
      beforeScatter,
      afterScatter: structuredClone(this.scatter),
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
  }

  public addVolcanicPin(raw: VolcanicPin): VolcanicPin {
    const normalized = normalizeVolcanicPin(raw);
    const before = structuredClone(this.volcanicPins);
    this.volcanicPins.push(normalized);
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `Add Volcanic Pin (${normalized.pinType})`,
      timestamp: Date.now(),
      beforeVolcanicPins: before,
      afterVolcanicPins: structuredClone(this.volcanicPins),
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
    return normalized;
  }

  public updateVolcanicPin(
    id: string,
    patch: Partial<VolcanicPin>,
    label = 'Edit Volcanic Pin'
  ): boolean {
    const idx = this.volcanicPins.findIndex((p) => p.id === id);
    if (idx < 0) return false;
    const before = structuredClone(this.volcanicPins);
    const cur = this.volcanicPins[idx];
    const merged =
      cur.pinType === 'crater'
        ? normalizeVolcanicPin({
            ...cur,
            ...(patch as Partial<typeof cur>),
            pinType: 'crater',
            craterParams: {
              ...cur.craterParams,
              ...((patch as Partial<typeof cur>).craterParams ?? {}),
            },
          })
        : normalizeVolcanicPin({
            ...cur,
            ...(patch as Partial<typeof cur>),
            pinType: 'vent-hornito',
          });
    this.volcanicPins[idx] = merged;
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label,
      timestamp: Date.now(),
      beforeVolcanicPins: before,
      afterVolcanicPins: structuredClone(this.volcanicPins),
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
    return true;
  }

  public deleteVolcanicPin(id: string): boolean {
    const idx = this.volcanicPins.findIndex((p) => p.id === id);
    if (idx < 0) return false;
    const before = structuredClone(this.volcanicPins);
    const removed = this.volcanicPins[idx];
    this.volcanicPins = this.volcanicPins.filter((p) => p.id !== id);
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `Delete Volcanic Pin (${removed.name})`,
      timestamp: Date.now(),
      beforeVolcanicPins: before,
      afterVolcanicPins: structuredClone(this.volcanicPins),
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
    return true;
  }

  public commitVegetationChange(
    label: string,
    nextState: VegetationSystemState
  ): void {
    const before = structuredClone(this.vegetationSystem);
    this.vegetationSystem = normalizeVegetationSystemState(nextState);
    this.pushCommand({
      id: `cmd-${Date.now()}`,
      label,
      timestamp: Date.now(),
      beforeVegetation: before,
      afterVegetation: structuredClone(this.vegetationSystem),
    });
    this.modifiedAt = new Date().toISOString();
    this.isDirtySave = true;
  }

  public pushCommand(cmd: HistoryDelta): void {
    this.undoStack.push(cmd);
    if (this.undoStack.length > 50) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  public undo(): { label: string; affectedTiles: number[] } | null {
    const cmd = this.undoStack.pop();
    if (!cmd) return null;

    if (cmd.heightIndices && cmd.beforeHeights) {
      for (let i = 0; i < cmd.heightIndices.length; i++) {
        this.heights[cmd.heightIndices[i]] = cmd.beforeHeights[i];
      }
    }
    if (cmd.weightIndices && cmd.beforeWeights) {
      for (let i = 0; i < cmd.weightIndices.length; i++) {
        this.weights[cmd.weightIndices[i]] = cmd.beforeWeights[i];
      }
    }
    if (cmd.sdfIndices && cmd.beforeSdf) {
      for (let i = 0; i < cmd.sdfIndices.length; i++) {
        this.sdf[cmd.sdfIndices[i]] = cmd.beforeSdf[i];
      }
      this.syncChunkedSdf();
    }
    if (cmd.beforePaths) {
      this.paths = structuredClone(cmd.beforePaths);
    }
    if (cmd.beforeTunnelFormations) {
      this.tunnelFormations = structuredClone(cmd.beforeTunnelFormations);
    }
    if (cmd.beforeVolcanicPins) {
      this.volcanicPins = structuredClone(cmd.beforeVolcanicPins);
    }
    if (cmd.beforeScatter) {
      this.scatter = structuredClone(cmd.beforeScatter);
    }
    if (cmd.beforeVegetation) {
      this.vegetationSystem = structuredClone(cmd.beforeVegetation);
    }
    if (cmd.beforeMixerLayers) {
      this.textureMixerLayers = structuredClone(cmd.beforeMixerLayers);
    }
    if (cmd.beforeCave) {
      this.caveData = structuredClone(cmd.beforeCave);
    }
    if (cmd.beforeUnifiedLayers) {
      this.unifiedLayers = structuredClone(cmd.beforeUnifiedLayers);
    } else if (cmd.beforeMixerLayers || cmd.beforeCave) {
      this.syncUnifiedFromLegacyPreservingRecipes();
    }
    if (cmd.beforeActiveLayerId !== undefined) {
      this.activeLayerId = cmd.beforeActiveLayerId;
    }
    if (cmd.beforeCaveOpeningBlend) {
      this.caveOpeningBlend = structuredClone(cmd.beforeCaveOpeningBlend);
    }

    this.redoStack.push(cmd);
    const allTiles = this.chunks.map((c) => c.id);
    this.markTilesDirty(allTiles);
    return { label: cmd.label, affectedTiles: allTiles };
  }

  public redo(): { label: string; affectedTiles: number[] } | null {
    const cmd = this.redoStack.pop();
    if (!cmd) return null;

    if (cmd.heightIndices && cmd.afterHeights) {
      for (let i = 0; i < cmd.heightIndices.length; i++) {
        this.heights[cmd.heightIndices[i]] = cmd.afterHeights[i];
      }
    }
    if (cmd.weightIndices && cmd.afterWeights) {
      for (let i = 0; i < cmd.weightIndices.length; i++) {
        this.weights[cmd.weightIndices[i]] = cmd.afterWeights[i];
      }
    }
    if (cmd.sdfIndices && cmd.afterSdf) {
      for (let i = 0; i < cmd.sdfIndices.length; i++) {
        this.sdf[cmd.sdfIndices[i]] = cmd.afterSdf[i];
      }
      this.syncChunkedSdf();
    }
    if (cmd.afterPaths) {
      this.paths = structuredClone(cmd.afterPaths);
    }
    if (cmd.afterTunnelFormations) {
      this.tunnelFormations = structuredClone(cmd.afterTunnelFormations);
    }
    if (cmd.afterVolcanicPins) {
      this.volcanicPins = structuredClone(cmd.afterVolcanicPins);
    }
    if (cmd.afterScatter) {
      this.scatter = structuredClone(cmd.afterScatter);
    }
    if (cmd.afterVegetation) {
      this.vegetationSystem = structuredClone(cmd.afterVegetation);
    }
    if (cmd.afterMixerLayers) {
      this.textureMixerLayers = structuredClone(cmd.afterMixerLayers);
    }
    if (cmd.afterCave) {
      this.caveData = structuredClone(cmd.afterCave);
    }
    if (cmd.afterUnifiedLayers) {
      this.unifiedLayers = structuredClone(cmd.afterUnifiedLayers);
    } else if (cmd.afterMixerLayers || cmd.afterCave) {
      this.syncUnifiedFromLegacyPreservingRecipes();
    }
    if (cmd.afterActiveLayerId !== undefined) {
      this.activeLayerId = cmd.afterActiveLayerId;
    }
    if (cmd.afterCaveOpeningBlend) {
      this.caveOpeningBlend = structuredClone(cmd.afterCaveOpeningBlend);
    }

    this.undoStack.push(cmd);
    const allTiles = this.chunks.map((c) => c.id);
    this.markTilesDirty(allTiles);
    return { label: cmd.label, affectedTiles: allTiles };
  }

  public toManifest(): ProjectManifestV1 {
    return {
      format: 'landscaper-3d-earth',
      version: 1,
      projectUuid: this.projectUuid,
      name: this.projectName,
      createdAt: this.createdAt,
      modifiedAt: this.modifiedAt,
      units: 'metres',
      axisConvention: 'y-up-right-handed',
      gridSize: GRID_SIZE,
      tileCells: TILE_CELLS,
      worldSize: WORLD_SIZE,
      cellSize: CELL_SIZE,
      sdfDims: [SDF_DIMS[0], SDF_DIMS[1], SDF_DIMS[2]],
      sdfOrigin: [SDF_ORIGIN[0], SDF_ORIGIN[1], SDF_ORIGIN[2]],
      sdfVoxelSize: SDF_VOXEL_SIZE,
      environment: structuredClone(this.environment),
      heightsBase64: float32ToBase64(this.heights),
      weightsBase64: float32ToBase64(this.weights),
      sdfBase64: float32ToBase64(this.sdf),
      paths: structuredClone(this.paths),
      tunnelFormations: structuredClone(this.tunnelFormations),
      volcanicPins: structuredClone(this.volcanicPins),
      scatter: structuredClone(this.scatter),
      vegetationSystem: structuredClone(this.vegetationSystem),
      mixerLayers: structuredClone(this.textureMixerLayers),
      heightDisplacement: structuredClone(this.heightDisplacement),
      caveData: structuredClone(this.caveData),
      unifiedLayers: structuredClone(this.unifiedLayers),
      activeLayerId: this.activeLayerId,
      caveOpeningBlend: structuredClone(this.caveOpeningBlend),
      exportOptions: structuredClone(this.exportOptions),
    };
  }

  public loadManifest(data: unknown): void {
    if (!data || typeof data !== 'object') {
      throw new Error('Malformed project file: expected JSON object');
    }
    const m = data as Partial<ProjectManifestV1>;
    if (m.format !== 'landscaper-3d-earth' || m.version !== 1) {
      throw new Error('Unsupported project format or version');
    }
    if (m.gridSize !== GRID_SIZE || m.worldSize !== WORLD_SIZE) {
      throw new Error(`Unsupported grid dimensions: expected ${GRID_SIZE}x${GRID_SIZE}`);
    }
    if (!m.heightsBase64 || !m.weightsBase64 || !m.sdfBase64) {
      throw new Error('Missing binary terrain buffers in project manifest');
    }

    const nextHeights = base64ToFloat32(m.heightsBase64, GRID_SIZE * GRID_SIZE);
    const nextWeights = base64ToFloat32(m.weightsBase64, GRID_SIZE * GRID_SIZE * 4);
    const nextSdf = base64ToFloat32(
      m.sdfBase64,
      SDF_DIMS[0] * SDF_DIMS[1] * SDF_DIMS[2]
    );

    this.projectUuid = m.projectUuid || this.projectUuid;
    this.projectName = typeof m.name === 'string' && m.name.trim() ? m.name.slice(0, 80) : 'Imported Landscape';
    this.createdAt = m.createdAt || this.createdAt;
    this.modifiedAt = m.modifiedAt || new Date().toISOString();
    this.heights.set(nextHeights);
    this.weights.set(nextWeights);
    this.sdf.set(nextSdf);
    this.syncChunkedSdf();
    if (m.environment) {
      const mergedEnv = { ...this.environment, ...m.environment };
      mergedEnv.waterRadius = clampWaterRadius(
        mergedEnv.waterRadius ?? LANDSCAPE_WATER_BASE_RADIUS,
        HALF_WORLD
      ).effective;
      mergedEnv.waterSurfaceMode = mergedEnv.waterSurfaceMode === 'ocean' ? 'ocean' : 'plane';
      mergedEnv.waterWaveAnimation = Boolean(mergedEnv.waterWaveAnimation);
      mergedEnv.waterTextureAnimation = Boolean(mergedEnv.waterTextureAnimation);
      mergedEnv.oceanModifier = normalizeOceanModifier(
        mergedEnv.oceanModifier,
        mergedEnv.oceanSeed ?? 7421
      );
      this.environment = mergedEnv;
    }
    this.paths = Array.isArray(m.paths) ? m.paths : [];
    this.tunnelFormations = Array.isArray(m.tunnelFormations) ? m.tunnelFormations : [];
    this.volcanicPins = Array.isArray(m.volcanicPins)
      ? m.volcanicPins.map((p) => normalizeVolcanicPin(p as VolcanicPin))
      : [];
    this.scatter = Array.isArray(m.scatter) ? m.scatter : [];
    this.vegetationSystem = m.vegetationSystem
      ? normalizeVegetationSystemState(m.vegetationSystem)
      : createDefaultVegetationSystemState();
    if (Array.isArray(m.mixerLayers) && m.mixerLayers.length > 0) {
      this.textureMixerLayers = structuredClone(m.mixerLayers);
    }
    if (m.heightDisplacement) {
      this.heightDisplacement = { ...this.heightDisplacement, ...m.heightDisplacement };
    }
    if (m.caveData) {
      this.caveData = structuredClone(m.caveData);
    }
    if (Array.isArray(m.unifiedLayers) && m.unifiedLayers.length > 0) {
      this.unifiedLayers = structuredClone(m.unifiedLayers);
      this.activeLayerId =
        m.activeLayerId && this.unifiedLayers.some((l) => l.id === m.activeLayerId)
          ? m.activeLayerId
          : this.unifiedLayers[0].id;
      const synced = syncUnifiedToLegacyState(
        this.unifiedLayers,
        this.textureMixerLayers,
        this.caveData
      );
      this.textureMixerLayers = synced.mixerLayers;
      this.caveData = synced.caveData;
    } else {
      this.unifiedLayers = migrateLegacyToUnifiedLayers(
        this.textureMixerLayers,
        this.heightDisplacement,
        this.caveData
      );
      this.activeLayerId = this.unifiedLayers[0]?.id ?? null;
    }
    this.caveOpeningBlend = m.caveOpeningBlend
      ? { ...DEFAULT_CAVE_OPENING_BLEND, ...m.caveOpeningBlend }
      : structuredClone(DEFAULT_CAVE_OPENING_BLEND);
    if (m.exportOptions) {
      this.exportOptions = normalizeSceneExportOptions(m.exportOptions);
    }
    this.undoStack = [];
    this.redoStack = [];
    this.markTilesDirty(this.chunks.map((c) => c.id));
    this.isDirtySave = false;
  }
}
