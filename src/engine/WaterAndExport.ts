import { evaluateSandToClaySubstrate, PURE_CLAY_RGB } from './CaveSystem';
import { evalTunnelCrossSectionSdf } from './ChunkedSdfVolume';
import { buildFlatWaterExportEnvironment } from './environmentValidation';
import type { TunnelPerimeterAperture } from './PathSystem';
import {
  EnvironmentSettings,
  OceanModifierSettings,
  PerimeterFillExportOptions,
  QualityTier,
  SceneExportOptions,
  WaterSurfaceMode,
} from './types';

export const LANDSCAPE_WATER_BASE_RADIUS = 64; // Half of WORLD_SIZE (128m) — landscape perimeter floor
export const MAX_ADDED_OCEAN_DISTANCE = 448; // Custom outward extension beyond landscape (up to 512m total radius)
export const MAX_WATER_RADIUS = LANDSCAPE_WATER_BASE_RADIUS + MAX_ADDED_OCEAN_DISTANCE; // 512m outer hardware cap
export const MIN_WATER_RADIUS = LANDSCAPE_WATER_BASE_RADIUS; // Never shrinks inward past the landscape perimeter
export const PURE_CLAY_MATERIAL_NAME = 'PureClayPerimeterDepth';
export const PERIMETER_FILL_NODE_NAME = 'PerimeterClayFill';
export const WATER_SURFACE_NODE_NAME = 'WaterSurface';
export const TERRAIN_EXPORT_GROUP_NAME = 'TerrainHeightSurface';

export const DEFAULT_OCEAN_MODIFIER: OceanModifierSettings = {
  subdivision: 48,
  waveScale: 1.0,
  waveAmplitude: 0.35,
  waveDirectionDeg: 28,
  waveSpeed: 1.0,
  waveDetail: 3,
  seed: 7421,
};

export const DEFAULT_SCENE_EXPORT_OPTIONS: SceneExportOptions = {
  includeTerrainHeight: true,
  includeWaterSurface: true,
  perimeterFill: {
    enabled: false,
    previewInViewport: false,
    bottomLevel: -2.0,
    downwardDepth: 4.0,
    outwardExtension: 2.0,
  },
};

export interface WaterRadiusClampResult {
  requested: number;
  effective: number;
  baseRadius: number;
  addedDistance: number;
  clamped: boolean;
  maxRadius: number;
}

export function clampWaterRadius(
  requestedRadius: number,
  minBaseRadius = LANDSCAPE_WATER_BASE_RADIUS,
  maxOuterRadius = MAX_WATER_RADIUS
): WaterRadiusClampResult {
  const safeBase = Math.max(2, minBaseRadius);
  const safeMax = Math.max(safeBase, maxOuterRadius);
  const finiteReq = Number.isFinite(requestedRadius) ? requestedRadius : safeBase;
  const effective = Math.max(safeBase, Math.min(safeMax, finiteReq));
  return {
    requested: finiteReq,
    effective,
    baseRadius: safeBase,
    addedDistance: Math.max(0, effective - safeBase),
    clamped: Math.abs(effective - finiteReq) > 1e-4,
    maxRadius: safeMax,
  };
}

export function resolveOceanAddedDistance(
  waterRadius: number | undefined,
  baseRadius = LANDSCAPE_WATER_BASE_RADIUS
): number {
  return clampWaterRadius(waterRadius ?? baseRadius, baseRadius).addedDistance;
}

export interface OceanSubdivisionResult {
  requested: number;
  effective: number;
  cap: number;
  wasCapped: boolean;
}

export function capOceanSubdivision(
  requested: number,
  qualityTier: QualityTier = 'standard',
  isSoftwareGl = false
): OceanSubdivisionResult {
  let cap = 64;
  if (isSoftwareGl || qualityTier === 'basic') {
    cap = 32;
  } else if (qualityTier === 'advanced') {
    cap = 96;
  }
  const finiteReq = Number.isFinite(requested) ? Math.round(requested) : DEFAULT_OCEAN_MODIFIER.subdivision;
  const clamped = Math.max(8, Math.min(cap, finiteReq));
  return {
    requested: finiteReq,
    effective: clamped,
    cap,
    wasCapped: clamped !== finiteReq,
  };
}

export function normalizeOceanModifier(
  mod?: Partial<OceanModifierSettings>,
  fallbackSeed = 7421
): OceanModifierSettings {
  return {
    subdivision: Math.max(8, Math.min(128, Math.round(mod?.subdivision ?? DEFAULT_OCEAN_MODIFIER.subdivision))),
    waveScale: Math.max(0.2, Math.min(4.0, mod?.waveScale ?? DEFAULT_OCEAN_MODIFIER.waveScale)),
    waveAmplitude: Math.max(0.0, Math.min(1.5, mod?.waveAmplitude ?? DEFAULT_OCEAN_MODIFIER.waveAmplitude)),
    waveDirectionDeg: ((mod?.waveDirectionDeg ?? DEFAULT_OCEAN_MODIFIER.waveDirectionDeg) % 360 + 360) % 360,
    waveSpeed: Math.max(0.1, Math.min(3.0, mod?.waveSpeed ?? DEFAULT_OCEAN_MODIFIER.waveSpeed)),
    waveDetail: Math.max(1, Math.min(4, Math.round(mod?.waveDetail ?? DEFAULT_OCEAN_MODIFIER.waveDetail))),
    seed: Number.isFinite(mod?.seed) ? Math.round(mod!.seed!) : fallbackSeed,
  };
}

export function normalizeSceneExportOptions(
  opts?: Partial<SceneExportOptions>
): SceneExportOptions {
  const pf = opts?.perimeterFill;
  return {
    includeTerrainHeight: opts?.includeTerrainHeight ?? DEFAULT_SCENE_EXPORT_OPTIONS.includeTerrainHeight,
    includeWaterSurface: opts?.includeWaterSurface ?? DEFAULT_SCENE_EXPORT_OPTIONS.includeWaterSurface,
    perimeterFill: {
      enabled: Boolean(pf?.enabled ?? DEFAULT_SCENE_EXPORT_OPTIONS.perimeterFill.enabled),
      previewInViewport: Boolean(
        pf?.previewInViewport ?? DEFAULT_SCENE_EXPORT_OPTIONS.perimeterFill.previewInViewport
      ),
      bottomLevel: Number.isFinite(pf?.bottomLevel)
        ? Math.max(-32, Math.min(32, pf!.bottomLevel!))
        : DEFAULT_SCENE_EXPORT_OPTIONS.perimeterFill.bottomLevel,
      downwardDepth: Number.isFinite(pf?.downwardDepth)
        ? Math.max(0.5, Math.min(40, pf!.downwardDepth!))
        : DEFAULT_SCENE_EXPORT_OPTIONS.perimeterFill.downwardDepth,
      outwardExtension: Number.isFinite(pf?.outwardExtension)
        ? Math.max(0, Math.min(24, pf!.outwardExtension!))
        : DEFAULT_SCENE_EXPORT_OPTIONS.perimeterFill.outwardExtension,
    },
  };
}

export function resolveWaterSurfaceMode(env: EnvironmentSettings): WaterSurfaceMode {
  return env.waterSurfaceMode === 'ocean' ? 'ocean' : 'plane';
}

/**
 * Deterministic multi-directional wave height matching vertex displacement in GLSL & HLSL.
 */
export function evaluateOceanWaveHeight(
  wx: number,
  wz: number,
  timeSec: number,
  modifier: OceanModifierSettings
): number {
  const mod = normalizeOceanModifier(modifier);
  if (mod.waveAmplitude <= 1e-5) return 0;

  const dirRad = (mod.waveDirectionDeg * Math.PI) / 180;
  const detail = mod.waveDetail;
  let sum = 0;
  let normWeight = 0;

  for (let oct = 0; oct < detail; oct++) {
    const sign = oct % 2 === 0 ? 1 : -1;
    const seedJitter = ((mod.seed % 97) / 97 - 0.5) * 0.18 * oct;
    const ang = dirRad + sign * 0.24 * oct + seedJitter;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    const freq = (0.14 + oct * 0.11) * mod.waveScale;
    const speed = (0.9 + oct * 0.35) * mod.waveSpeed;
    const phase = mod.seed * 0.037 + oct * 1.91;
    const weight = 1 / Math.pow(1.85, oct);
    sum += Math.sin((wx * dx + wz * dz) * freq + timeSec * speed + phase) * weight;
    normWeight += weight;
  }

  return (sum / Math.max(1e-5, normWeight)) * mod.waveAmplitude;
}

export interface PureMeshBuffers {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  vertexCount: number;
  triangleCount: number;
  bounds: {
    minX: number;
    minY: number;
    minZ: number;
    maxX: number;
    maxY: number;
    maxZ: number;
  };
}

function computeBounds(positions: Float32Array): PureMeshBuffers['bounds'] {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

export interface WaterPlaneExportMesh extends PureMeshBuffers {
  mode: WaterSurfaceMode;
  subdivisions: number;
  effectiveRadius: number;
  isFlat: boolean;
}

/**
 * Generates deterministic CPU water mesh for export and reference verification.
 * Plane mode stays strictly 1x1 flat; Ocean mode applies capability-bounded subdivision & wave height.
 */
export function buildWaterPlaneExportMesh(
  env: EnvironmentSettings,
  isSoftwareGl = false,
  waveTimeSec = 0
): WaterPlaneExportMesh {
  const mode = resolveWaterSurfaceMode(env);
  const effectiveRadius = clampWaterRadius(
    env.waterRadius ?? LANDSCAPE_WATER_BASE_RADIUS
  ).effective;
  const mod = normalizeOceanModifier(env.oceanModifier, env.oceanSeed ?? 7421);
  const segs =
    mode === 'plane'
      ? 1
      : capOceanSubdivision(mod.subdivision, env.qualityTier, isSoftwareGl).effective;

  const vertsPerSide = segs + 1;
  const vertexCount = vertsPerSide * vertsPerSide;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);

  const diameter = effectiveRadius * 2;
  const step = diameter / segs;

  for (let gz = 0; gz < vertsPerSide; gz++) {
    const v = gz / segs;
    const wz = -effectiveRadius + gz * step;
    for (let gx = 0; gx < vertsPerSide; gx++) {
      const u = gx / segs;
      const wx = -effectiveRadius + gx * step;
      const idx = gz * vertsPerSide + gx;

      const waveY =
        mode === 'ocean' ? evaluateOceanWaveHeight(wx, wz, waveTimeSec, mod) : 0;

      positions[idx * 3] = wx;
      positions[idx * 3 + 1] = env.waterLevel + waveY;
      positions[idx * 3 + 2] = wz;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;

      if (mode === 'plane') {
        normals[idx * 3] = 0;
        normals[idx * 3 + 1] = 1;
        normals[idx * 3 + 2] = 0;
      } else {
        const eps = Math.max(0.15, step * 0.5);
        const hL = evaluateOceanWaveHeight(wx - eps, wz, waveTimeSec, mod);
        const hR = evaluateOceanWaveHeight(wx + eps, wz, waveTimeSec, mod);
        const hD = evaluateOceanWaveHeight(wx, wz - eps, waveTimeSec, mod);
        const hU = evaluateOceanWaveHeight(wx, wz + eps, waveTimeSec, mod);
        const nx = hL - hR;
        const ny = 2 * eps;
        const nz = hD - hU;
        const len = Math.hypot(nx, ny, nz) || 1;
        normals[idx * 3] = nx / len;
        normals[idx * 3 + 1] = ny / len;
        normals[idx * 3 + 2] = nz / len;
      }
    }
  }

  const triangleCount = segs * segs * 2;
  const indices = new Uint32Array(triangleCount * 3);
  let ptr = 0;
  for (let gz = 0; gz < segs; gz++) {
    for (let gx = 0; gx < segs; gx++) {
      const a = gz * vertsPerSide + gx;
      const b = a + 1;
      const c = a + vertsPerSide;
      const d = c + 1;
      // Right-handed CCW upward (+Y)
      indices[ptr++] = a;
      indices[ptr++] = c;
      indices[ptr++] = b;
      indices[ptr++] = b;
      indices[ptr++] = c;
      indices[ptr++] = d;
    }
  }

  return {
    mode,
    subdivisions: segs,
    effectiveRadius,
    isFlat: mode === 'plane',
    positions,
    normals,
    uvs,
    indices,
    vertexCount,
    triangleCount,
    bounds: computeBounds(positions),
  };
}

export interface WaterExportMaterialSpec {
  name: string;
  colorHex: string;
  roughness: number;
  metalness: number;
  transparent: true;
  opacity: number;
  alphaMode: 'BLEND';
  depthWrite: false;
  doubleSided: true;
}

export function buildWaterExportMaterialSpec(env: EnvironmentSettings): WaterExportMaterialSpec {
  const flatEnv = buildFlatWaterExportEnvironment(env);
  return {
    name: 'WaterSurfaceMaterial',
    colorHex: flatEnv.waterTint ?? '#1d5c7a',
    roughness: flatEnv.waterRoughness ?? 0.14,
    metalness: 0.08,
    transparent: true,
    opacity: flatEnv.waterOpacity ?? 0.8,
    alphaMode: 'BLEND',
    depthWrite: false,
    doubleSided: true,
  };
}

/**
 * Always exports WaterSurface as a deterministic flat 1x1 plane at waterLevel,
 * even when viewport Ocean modifier waves & wave animation are enabled.
 */
export function buildFlatWaterExportMesh(env: EnvironmentSettings): WaterPlaneExportMesh {
  return buildWaterPlaneExportMesh(buildFlatWaterExportEnvironment(env), false, 0);
}

/**
 * Generates deterministic RGBA texture data exclusively from the existing Sand-to-Clay
 * pure-clay substrate (mixAmount === 1.0 -> RGB(158, 92, 62)).
 * Kept strictly isolated from the terrain Surface Material Mixer stack.
 */
export function generatePureClayRgba(size = 128): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const pureClaySettings = {
    mixAmount: 1.0,
    randomAmount: 0.35,
    seed: 4242,
    seedLocked: true,
    scale: 4.5,
  };
  for (let y = 0; y < size; y++) {
    const v = y / Math.max(1, size - 1);
    for (let x = 0; x < size; x++) {
      const u = x / Math.max(1, size - 1);
      const col = evaluateSandToClaySubstrate(u, v, pureClaySettings);
      const p4 = (y * size + x) * 4;
      // Modulate only subtle luminance variation while keeping average canonical pure clay
      const grain = ((x * 73856093) ^ (y * 19349663)) & 15;
      const delta = grain - 7;
      out[p4] = Math.max(0, Math.min(255, col.r + Math.round(delta * 0.5)));
      out[p4 + 1] = Math.max(0, Math.min(255, col.g + Math.round(delta * 0.4)));
      out[p4 + 2] = Math.max(0, Math.min(255, col.b + Math.round(delta * 0.3)));
      out[p4 + 3] = 255;
    }
  }
  return out;
}

export { PURE_CLAY_RGB };

export interface PerimeterFillMeshResult extends PureMeshBuffers {
  bottomY: number;
  downwardDepth: number;
  outwardExtension: number;
  cornerOuterPoints: Array<[number, number, number]>; // [NW, NE, SE, SW]
  adjacentSeamGapMax: number;
  subtractedApertureCount: number;
  intentionalOpenings: string[];
}

function isPointInsideAperture(
  sideName: 'north' | 'east' | 'south' | 'west' | 'bottom',
  wx: number,
  wy: number,
  wz: number,
  ap: TunnelPerimeterAperture
): boolean {
  if (ap.side !== sideName) return false;
  if (sideName === 'bottom') {
    const dx = wx - ap.centerX;
    const dz = wz - ap.centerZ;
    return Math.hypot(dx / Math.max(0.5, ap.halfWidth), dz / Math.max(0.5, ap.halfHeight)) <= 1.05;
  }
  const localX = sideName === 'north' || sideName === 'south' ? wx - ap.centerX : wz - ap.centerZ;
  const localY = wy - ap.centerY;
  return evalTunnelCrossSectionSdf(localX, localY, ap.halfWidth, ap.halfHeight, ap.shape) <= 0.12;
}

/**
 * Builds watertight four-sided perimeter land-fill geometry extruded downward below bottomLevel,
 * with independent outwardExtension collar/miter and bottom closure cap.
 * Subtracts matching TunnelPerimeterAperture openings cleanly so open-ended tunnels remain open.
 * Non-destructive: reads heights without modifying terrain, water, or SDF data.
 */
export function buildFourSidedPerimeterFillMesh(
  heights: Float32Array,
  gridSize: number,
  worldSize: number,
  options: PerimeterFillExportOptions,
  tunnelApertures: TunnelPerimeterAperture[] = []
): PerimeterFillMeshResult {
  const halfWorld = worldSize * 0.5;
  const cellSize = worldSize / Math.max(1, gridSize - 1);
  const ext = Math.max(0, Number.isFinite(options.outwardExtension) ? options.outwardExtension : 0);
  const depth = Math.max(0.1, Number.isFinite(options.downwardDepth) ? options.downwardDepth : 4.0);
  const bottomLevel = Number.isFinite(options.bottomLevel) ? options.bottomLevel : -2.0;
  const targetBottomY = bottomLevel - depth;

  const posList: number[] = [];
  const normList: number[] = [];
  const uvList: number[] = [];
  const idxList: number[] = [];

  const pushVertex = (
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number
  ): number => {
    const id = posList.length / 3;
    posList.push(x, y, z);
    normList.push(nx, ny, nz);
    uvList.push(u, v);
    return id;
  };

  interface EdgeSample {
    ix: number;
    iz: number;
    ox: number;
    oz: number;
    topY: number;
    u: number;
  }

  const sides: Array<{
    name: 'north' | 'east' | 'south' | 'west';
    nx: number;
    nz: number;
    samples: EdgeSample[];
  }> = [
    { name: 'north', nx: 0, nz: -1, samples: [] }, // North: NW -> NE (z = -halfWorld)
    { name: 'east', nx: 1, nz: 0, samples: [] },   // East:  NE -> SE (x = +halfWorld)
    { name: 'south', nx: 0, nz: 1, samples: [] },  // South: SE -> SW (z = +halfWorld)
    { name: 'west', nx: -1, nz: 0, samples: [] },  // West:  SW -> NW (x = -halfWorld)
  ];

  const getH = (gx: number, gz: number): number => {
    const raw = heights[gz * gridSize + gx];
    const h = Number.isFinite(raw) ? raw : 0;
    return Math.max(h, targetBottomY + 0.05);
  };

  // Side 0: North (gz = 0, gx = 0..N-1)
  for (let i = 0; i < gridSize; i++) {
    const ix = i * cellSize - halfWorld;
    const iz = -halfWorld;
    const ox = i === 0 ? -halfWorld - ext : i === gridSize - 1 ? halfWorld + ext : ix;
    const oz = -halfWorld - ext;
    sides[0].samples.push({ ix, iz, ox, oz, topY: getH(i, 0), u: i / (gridSize - 1) });
  }

  // Side 1: East (gx = N-1, gz = 0..N-1)
  for (let i = 0; i < gridSize; i++) {
    const ix = halfWorld;
    const iz = i * cellSize - halfWorld;
    const ox = halfWorld + ext;
    const oz = i === 0 ? -halfWorld - ext : i === gridSize - 1 ? halfWorld + ext : iz;
    sides[1].samples.push({
      ix,
      iz,
      ox,
      oz,
      topY: getH(gridSize - 1, i),
      u: i / (gridSize - 1),
    });
  }

  // Side 2: South (gz = N-1, gx = N-1..0)
  for (let i = 0; i < gridSize; i++) {
    const gx = gridSize - 1 - i;
    const ix = gx * cellSize - halfWorld;
    const iz = halfWorld;
    const ox = i === 0 ? halfWorld + ext : i === gridSize - 1 ? -halfWorld - ext : ix;
    const oz = halfWorld + ext;
    sides[2].samples.push({
      ix,
      iz,
      ox,
      oz,
      topY: getH(gx, gridSize - 1),
      u: i / (gridSize - 1),
    });
  }

  // Side 3: West (gx = 0, gz = N-1..0)
  for (let i = 0; i < gridSize; i++) {
    const gz = gridSize - 1 - i;
    const ix = -halfWorld;
    const iz = gz * cellSize - halfWorld;
    const ox = -halfWorld - ext;
    const oz = i === 0 ? halfWorld + ext : i === gridSize - 1 ? -halfWorld - ext : iz;
    sides[3].samples.push({ ix, iz, ox, oz, topY: getH(0, gz), u: i / (gridSize - 1) });
  }

  const wallHeightNorm = Math.max(1, depth);
  let subtractedApertureCount = 0;
  const intentionalOpeningsSet = new Set<string>();

  for (const side of sides) {
    const { name: sideName, nx, nz, samples } = side;
    const sideApertures = tunnelApertures.filter((a) => a.side === sideName);

    // 1. Optional horizontal outward extension collar skirt
    if (ext > 1e-5) {
      const innerIds: number[] = [];
      const outerIds: number[] = [];
      for (const s of samples) {
        innerIds.push(pushVertex(s.ix, s.topY, s.iz, 0, 1, 0, s.u * 4, 0));
        outerIds.push(pushVertex(s.ox, s.topY, s.oz, 0, 1, 0, s.u * 4, ext / wallHeightNorm));
      }
      for (let i = 0; i < samples.length - 1; i++) {
        const s0 = samples[i];
        const s1 = samples[i + 1];
        if (sideApertures.length > 0) {
          const midX = (s0.ix + s1.ix + s0.ox + s1.ox) * 0.25;
          const midY = (s0.topY + s1.topY) * 0.5;
          const midZ = (s0.iz + s1.iz + s0.oz + s1.oz) * 0.25;
          const hitAp = sideApertures.find((ap) =>
            isPointInsideAperture(sideName, midX, midY, midZ, ap)
          );
          if (hitAp) {
            subtractedApertureCount++;
            intentionalOpeningsSet.add(`${sideName}:${hitAp.pathId}`);
            continue;
          }
        }
        const p = innerIds[i];
        const q = innerIds[i + 1];
        const a = outerIds[i];
        const b = outerIds[i + 1];
        idxList.push(p, q, a, q, b, a);
      }
    }

    // 2. Vertical downward extruded wall around this side (subdivided vertically if portals exist on this side)
    const vSegs = sideApertures.length > 0 ? 12 : 1;
    const ringGrid: number[][] = [];
    for (let r = 0; r <= vSegs; r++) {
      const frac = r / vSegs;
      const rowIds: number[] = [];
      for (const s of samples) {
        const wy = s.topY + (targetBottomY - s.topY) * frac;
        const vSpan = Math.max(0, (s.topY - wy) / wallHeightNorm);
        rowIds.push(pushVertex(s.ox, wy, s.oz, nx, 0, nz, s.u * 6, vSpan));
      }
      ringGrid.push(rowIds);
    }

    for (let r = 0; r < vSegs; r++) {
      const topIds = ringGrid[r];
      const botIds = ringGrid[r + 1];
      const f0 = r / vSegs;
      const f1 = (r + 1) / vSegs;
      for (let i = 0; i < samples.length - 1; i++) {
        if (sideApertures.length > 0) {
          const s0 = samples[i];
          const s1 = samples[i + 1];
          const midX = (s0.ox + s1.ox) * 0.5;
          const midZ = (s0.oz + s1.oz) * 0.5;
          const topMidY = (s0.topY + s1.topY) * 0.5;
          const midY = topMidY + (targetBottomY - topMidY) * ((f0 + f1) * 0.5);
          const hitAp = sideApertures.find((ap) =>
            isPointInsideAperture(sideName, midX, midY, midZ, ap)
          );
          if (hitAp) {
            subtractedApertureCount++;
            intentionalOpeningsSet.add(`${sideName}:${hitAp.pathId}`);
            continue;
          }
        }
        const a = topIds[i];
        const b = topIds[i + 1];
        const c = botIds[i];
        const d = botIds[i + 1];
        idxList.push(a, b, c, b, d, c);
      }
    }
  }

  // 3. Bottom closure cap at targetBottomY (downward normal 0,-1,0), carving bottom tunnel exits when present
  const outHalf = halfWorld + ext;
  const bottomApertures = tunnelApertures.filter((a) => a.side === 'bottom');
  if (bottomApertures.length === 0) {
    const swB = pushVertex(-outHalf, targetBottomY, outHalf, 0, -1, 0, 0, 1);
    const seB = pushVertex(outHalf, targetBottomY, outHalf, 0, -1, 0, 1, 1);
    const neB = pushVertex(outHalf, targetBottomY, -outHalf, 0, -1, 0, 1, 0);
    const nwB = pushVertex(-outHalf, targetBottomY, -outHalf, 0, -1, 0, 0, 0);
    idxList.push(swB, nwB, neB, swB, neB, seB);
  } else {
    const segs = 24;
    const gridIds: number[][] = [];
    for (let gz = 0; gz <= segs; gz++) {
      const row: number[] = [];
      const vz = gz / segs;
      const wz = -outHalf + vz * (outHalf * 2);
      for (let gx = 0; gx <= segs; gx++) {
        const ux = gx / segs;
        const wx = -outHalf + ux * (outHalf * 2);
        row.push(pushVertex(wx, targetBottomY, wz, 0, -1, 0, ux, vz));
      }
      gridIds.push(row);
    }
    for (let gz = 0; gz < segs; gz++) {
      const wzMid = -outHalf + ((gz + 0.5) / segs) * (outHalf * 2);
      for (let gx = 0; gx < segs; gx++) {
        const wxMid = -outHalf + ((gx + 0.5) / segs) * (outHalf * 2);
        const hitAp = bottomApertures.find((ap) =>
          isPointInsideAperture('bottom', wxMid, targetBottomY, wzMid, ap)
        );
        if (hitAp) {
          subtractedApertureCount++;
          intentionalOpeningsSet.add(`bottom:${hitAp.pathId}`);
          continue;
        }
        const nw = gridIds[gz][gx];
        const ne = gridIds[gz][gx + 1];
        const sw = gridIds[gz + 1][gx];
        const se = gridIds[gz + 1][gx + 1];
        // Downward normal winding matching (swB, nwB, neB, swB, neB, seB)
        idxList.push(sw, nw, ne, sw, ne, se);
      }
    }
  }

  const positions = new Float32Array(posList);
  const normals = new Float32Array(normList);
  const uvs = new Float32Array(uvList);
  const indices = new Uint32Array(idxList);
  const vertexCount = positions.length / 3;
  const triangleCount = indices.length / 3;

  const nwCorner = sides[0].samples[0];
  const neCorner = sides[1].samples[0];
  const seCorner = sides[2].samples[0];
  const swCorner = sides[3].samples[0];

  let adjacentSeamGapMax = 0;
  for (let s = 0; s < 4; s++) {
    const endA = sides[s].samples[sides[s].samples.length - 1];
    const startB = sides[(s + 1) % 4].samples[0];
    const gap = Math.hypot(endA.ox - startB.ox, endA.topY - startB.topY, endA.oz - startB.oz);
    if (gap > adjacentSeamGapMax || !Number.isFinite(gap)) {
      adjacentSeamGapMax = gap;
    }
  }

  return {
    positions,
    normals,
    uvs,
    indices,
    vertexCount,
    triangleCount,
    bounds: computeBounds(positions),
    bottomY: targetBottomY,
    downwardDepth: depth,
    outwardExtension: ext,
    cornerOuterPoints: [
      [nwCorner.ox, nwCorner.topY, nwCorner.oz],
      [neCorner.ox, neCorner.topY, neCorner.oz],
      [seCorner.ox, seCorner.topY, seCorner.oz],
      [swCorner.ox, swCorner.topY, swCorner.oz],
    ],
    adjacentSeamGapMax,
    subtractedApertureCount,
    intentionalOpenings: Array.from(intentionalOpeningsSet),
  };
}

export interface PerimeterValidationReport {
  valid: boolean;
  hasNaN: boolean;
  invertedWindingCount: number;
  cornerGapMax: number;
  triangleCount: number;
  sideCount: number;
  subtractedApertureCount: number;
  intentionalOpenings: string[];
  bounds: PureMeshBuffers['bounds'];
}

export function validatePerimeterFillMesh(mesh: PerimeterFillMeshResult): PerimeterValidationReport {
  let hasNaN = false;
  for (let i = 0; i < mesh.positions.length; i++) {
    if (!Number.isFinite(mesh.positions[i])) {
      hasNaN = true;
      break;
    }
  }
  for (let i = 0; i < mesh.normals.length && !hasNaN; i++) {
    if (!Number.isFinite(mesh.normals[i])) {
      hasNaN = true;
      break;
    }
  }

  let invertedWindingCount = 0;
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const ia = mesh.indices[t] * 3;
    const ib = mesh.indices[t + 1] * 3;
    const ic = mesh.indices[t + 2] * 3;
    const ax = mesh.positions[ia];
    const ay = mesh.positions[ia + 1];
    const az = mesh.positions[ia + 2];
    const ux = mesh.positions[ib] - ax;
    const uy = mesh.positions[ib + 1] - ay;
    const uz = mesh.positions[ib + 2] - az;
    const vx = mesh.positions[ic] - ax;
    const vy = mesh.positions[ic + 1] - ay;
    const vz = mesh.positions[ic + 2] - az;

    // Cross product of triangle winding
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;

    // Dot against expected vertex normal
    const nx = mesh.normals[ia];
    const ny = mesh.normals[ia + 1];
    const nz = mesh.normals[ia + 2];
    const dot = cx * nx + cy * ny + cz * nz;
    if (dot < -1e-6) {
      invertedWindingCount++;
    }
  }

  // Verify corner continuity across adjacent sides
  let cornerGapMax = Number.isFinite(mesh.adjacentSeamGapMax) ? mesh.adjacentSeamGapMax : Infinity;
  const pts = mesh.cornerOuterPoints;
  for (let i = 0; i < pts.length; i++) {
    const [x, y, z] = pts[i];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      cornerGapMax = Infinity;
    }
  }

  return {
    valid: !hasNaN && invertedWindingCount === 0 && Number.isFinite(cornerGapMax) && cornerGapMax < 1e-4,
    hasNaN,
    invertedWindingCount,
    cornerGapMax,
    triangleCount: mesh.triangleCount,
    sideCount: 4,
    subtractedApertureCount: mesh.subtractedApertureCount ?? 0,
    intentionalOpenings: mesh.intentionalOpenings ?? [],
    bounds: mesh.bounds,
  };
}
