import { buildResampledTunnelFrames, TunnelFrameSample } from './ChunkedSdfVolume';
import { fbm2D, mulberry32 } from './noise';
import {
  BridgePathProfile,
  CaveFormationInstance,
  CaveTunnelConfig,
  MaterialChannel,
  PaintPathGuideState,
  RiverBankCurvePoint,
  RiverCurveInterpolation,
  RiverPathProfile,
  RoadPathProfile,
  SplinePath,
  TunnelProfileShape,
} from './types';

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (Math.abs(edge1 - edge0) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export const DEFAULT_ROAD_PROFILE: RoadPathProfile = {
  shoulderLeftWidth: 1.1,
  shoulderRightWidth: 1.1,
  crownHeight: 0.14,
  deckThickness: 0.28,
  edgeDrop: 0.35,
  kerbWidth: 0.22,
  kerbHeight: 0.12,
  uvScale: 0.25,
  materialId: 'cobble',
};

export const DEFAULT_BRIDGE_PROFILE: BridgePathProfile = {
  deckThickness: 0.55,
  camber: 0.25,
  supportMode: 'piers',
  pierSpacing: 10.0,
  overhangStart: 2.5,
  overhangEnd: 2.5,
  clearanceHeight: 2.2,
  pierWidth: 0.85,
  materialId: 'granite',
};

export const DEFAULT_RIVER_BANK_CURVE: RiverBankCurvePoint[] = [
  { t: 0.0, y: 0.0 },
  { t: 0.25, y: 0.18 },
  { t: 0.6, y: 0.72 },
  { t: 1.0, y: 1.0 },
];

export const DEFAULT_RIVER_PROFILE: RiverPathProfile = {
  bedWidth: 3.4,
  bedDepth: 1.8,
  bankLeftWidth: 3.6,
  bankRightWidth: 3.6,
  bedFlatness: 0.65,
  bankSteepness: 1.15,
  asymmetry: 0.0,
  edgeSoftness: 0.55,
  longitudinalGrade: -0.15,
  elevationMode: 'follow-terrain',
  bermHeight: 0.0,
  bankNoiseAmount: 0.2,
  bankSeed: 3141,
  bedMaterialChannel: 2 as MaterialChannel, // mud/sediment
  bankMaterialChannel: 3 as MaterialChannel, // pebble/sand
  blendWidth: 1.5,
  curveInterpolation: 'smooth',
  bankCurvePoints: DEFAULT_RIVER_BANK_CURVE.map((p) => ({ ...p })),
};

export const DEFAULT_TUNNEL_CONFIG: CaveTunnelConfig = {
  smoothnessRoughness: 0.18,
  roughnessFormationThreshold: 0.45,
  openBoundaryAllowed: true,
  formations: {
    enabled: false,
    visible: true,
    type: 'mixed',
    density: 0.45,
    clustering: 0.4,
    minLength: 0.6,
    maxLength: 2.1,
    minRadius: 0.12,
    maxRadius: 0.36,
    taper: 0.82,
    tunnelClearance: 1.25,
    seed: 7071,
    seedLocked: false,
  },
};

export const DEFAULT_PAINT_PATH_GUIDE: PaintPathGuideState = {
  pathId: null,
  snapEnabled: false,
  falloffWidth: 2.5,
  flowTiling: 0.25,
};

export function normalizeRoadProfile(p?: Partial<RoadPathProfile>): RoadPathProfile {
  return {
    shoulderLeftWidth: clamp(p?.shoulderLeftWidth ?? DEFAULT_ROAD_PROFILE.shoulderLeftWidth, 0, 8),
    shoulderRightWidth: clamp(p?.shoulderRightWidth ?? DEFAULT_ROAD_PROFILE.shoulderRightWidth, 0, 8),
    crownHeight: clamp(p?.crownHeight ?? DEFAULT_ROAD_PROFILE.crownHeight, 0, 0.8),
    deckThickness: clamp(p?.deckThickness ?? DEFAULT_ROAD_PROFILE.deckThickness, 0.08, 2.0),
    edgeDrop: clamp(p?.edgeDrop ?? DEFAULT_ROAD_PROFILE.edgeDrop, 0.05, 3.0),
    kerbWidth: clamp(p?.kerbWidth ?? DEFAULT_ROAD_PROFILE.kerbWidth, 0, 1.0),
    kerbHeight: clamp(p?.kerbHeight ?? DEFAULT_ROAD_PROFILE.kerbHeight, 0, 0.6),
    uvScale: clamp(p?.uvScale ?? DEFAULT_ROAD_PROFILE.uvScale, 0.05, 2.0),
    materialId: p?.materialId || DEFAULT_ROAD_PROFILE.materialId,
  };
}

export function normalizeBridgeProfile(p?: Partial<BridgePathProfile>): BridgePathProfile {
  const mode = p?.supportMode;
  return {
    deckThickness: clamp(p?.deckThickness ?? DEFAULT_BRIDGE_PROFILE.deckThickness, 0.2, 2.5),
    camber: clamp(p?.camber ?? DEFAULT_BRIDGE_PROFILE.camber, 0, 2.5),
    supportMode:
      mode === 'none' || mode === 'piers' || mode === 'arch' || mode === 'cantilever'
        ? mode
        : DEFAULT_BRIDGE_PROFILE.supportMode,
    pierSpacing: clamp(p?.pierSpacing ?? DEFAULT_BRIDGE_PROFILE.pierSpacing, 3, 28),
    overhangStart: clamp(p?.overhangStart ?? DEFAULT_BRIDGE_PROFILE.overhangStart, 0, 12),
    overhangEnd: clamp(p?.overhangEnd ?? DEFAULT_BRIDGE_PROFILE.overhangEnd, 0, 12),
    clearanceHeight: clamp(p?.clearanceHeight ?? DEFAULT_BRIDGE_PROFILE.clearanceHeight, 0.4, 16),
    pierWidth: clamp(p?.pierWidth ?? DEFAULT_BRIDGE_PROFILE.pierWidth, 0.3, 3.0),
    materialId: p?.materialId || DEFAULT_BRIDGE_PROFILE.materialId,
  };
}

export function normalizeRiverProfile(p?: Partial<RiverPathProfile>): RiverPathProfile {
  const rawPts =
    Array.isArray(p?.bankCurvePoints) && p!.bankCurvePoints.length >= 2
      ? p!.bankCurvePoints
      : DEFAULT_RIVER_BANK_CURVE;
  const sorted = rawPts
    .map((pt) => ({
      t: clamp(pt.t, 0, 1),
      y: clamp(pt.y, 0, 1),
    }))
    .sort((a, b) => a.t - b.t);
  sorted[0] = { t: 0, y: 0 };
  sorted[sorted.length - 1] = { t: 1, y: 1 };

  const ch = (v: unknown, def: MaterialChannel): MaterialChannel =>
    v === 0 || v === 1 || v === 2 || v === 3 ? v : def;

  return {
    bedWidth: clamp(p?.bedWidth ?? DEFAULT_RIVER_PROFILE.bedWidth, 0.6, 20),
    bedDepth: clamp(p?.bedDepth ?? DEFAULT_RIVER_PROFILE.bedDepth, 0.2, 10),
    bankLeftWidth: clamp(p?.bankLeftWidth ?? DEFAULT_RIVER_PROFILE.bankLeftWidth, 0.4, 20),
    bankRightWidth: clamp(p?.bankRightWidth ?? DEFAULT_RIVER_PROFILE.bankRightWidth, 0.4, 20),
    bedFlatness: clamp(p?.bedFlatness ?? DEFAULT_RIVER_PROFILE.bedFlatness, 0, 1),
    bankSteepness: clamp(p?.bankSteepness ?? DEFAULT_RIVER_PROFILE.bankSteepness, 0.25, 3.0),
    asymmetry: clamp(p?.asymmetry ?? DEFAULT_RIVER_PROFILE.asymmetry, -0.85, 0.85),
    edgeSoftness: clamp(p?.edgeSoftness ?? DEFAULT_RIVER_PROFILE.edgeSoftness, 0, 1),
    longitudinalGrade: clamp(p?.longitudinalGrade ?? DEFAULT_RIVER_PROFILE.longitudinalGrade, -2.5, 2.5),
    elevationMode: p?.elevationMode === 'absolute-spline' ? 'absolute-spline' : 'follow-terrain',
    bermHeight: clamp(p?.bermHeight ?? DEFAULT_RIVER_PROFILE.bermHeight, 0, 2.0),
    bankNoiseAmount: clamp(p?.bankNoiseAmount ?? DEFAULT_RIVER_PROFILE.bankNoiseAmount, 0, 1),
    bankSeed: Number.isFinite(p?.bankSeed) ? (p!.bankSeed as number) : DEFAULT_RIVER_PROFILE.bankSeed,
    bedMaterialChannel: ch(p?.bedMaterialChannel, DEFAULT_RIVER_PROFILE.bedMaterialChannel),
    bankMaterialChannel: ch(p?.bankMaterialChannel, DEFAULT_RIVER_PROFILE.bankMaterialChannel),
    blendWidth: clamp(p?.blendWidth ?? DEFAULT_RIVER_PROFILE.blendWidth, 0.2, 6),
    curveInterpolation:
      p?.curveInterpolation === 'linear' || p?.curveInterpolation === 'terraced'
        ? p.curveInterpolation
        : 'smooth',
    bankCurvePoints: sorted,
  };
}

export function normalizeTunnelConfig(c?: Partial<CaveTunnelConfig>): CaveTunnelConfig {
  const f = c?.formations;
  const fType = f?.type;
  const minLen = clamp(f?.minLength ?? DEFAULT_TUNNEL_CONFIG.formations.minLength, 0.2, 6);
  const maxLen = Math.max(minLen, clamp(f?.maxLength ?? DEFAULT_TUNNEL_CONFIG.formations.maxLength, 0.3, 8));
  const minRad = clamp(f?.minRadius ?? DEFAULT_TUNNEL_CONFIG.formations.minRadius, 0.05, 1.5);
  const maxRad = Math.max(minRad, clamp(f?.maxRadius ?? DEFAULT_TUNNEL_CONFIG.formations.maxRadius, 0.08, 2.5));
  return {
    smoothnessRoughness: clamp(c?.smoothnessRoughness ?? DEFAULT_TUNNEL_CONFIG.smoothnessRoughness, 0, 1),
    roughnessFormationThreshold: clamp(
      c?.roughnessFormationThreshold ?? DEFAULT_TUNNEL_CONFIG.roughnessFormationThreshold,
      0.1,
      0.95
    ),
    openBoundaryAllowed: c?.openBoundaryAllowed ?? true,
    formations: {
      enabled: Boolean(f?.enabled),
      visible: f?.visible ?? true,
      type: fType === 'stalactites' || fType === 'dike-intrusion' ? fType : 'mixed',
      density: clamp(f?.density ?? DEFAULT_TUNNEL_CONFIG.formations.density, 0.05, 1),
      clustering: clamp(f?.clustering ?? DEFAULT_TUNNEL_CONFIG.formations.clustering, 0, 1),
      minLength: minLen,
      maxLength: maxLen,
      minRadius: minRad,
      maxRadius: maxRad,
      taper: clamp(f?.taper ?? DEFAULT_TUNNEL_CONFIG.formations.taper, 0.1, 0.98),
      tunnelClearance: clamp(f?.tunnelClearance ?? DEFAULT_TUNNEL_CONFIG.formations.tunnelClearance, 0.5, 4.0),
      seed: Number.isFinite(f?.seed) ? (f!.seed as number) : DEFAULT_TUNNEL_CONFIG.formations.seed,
      seedLocked: Boolean(f?.seedLocked),
    },
  };
}

/**
 * Evaluates normalized river bank cross-section curve: u=0 (channel rim) -> 0.0, u=1 (outer rim) -> 1.0.
 * Continuous at both endpoints regardless of steepness or interpolation mode.
 */
export function evaluateRiverBankCurve(
  points: RiverBankCurvePoint[],
  uInput: number,
  interpolation: RiverCurveInterpolation,
  steepness = 1.0
): number {
  const u = clamp(uInput, 0, 1);
  if (u <= 1e-6) return 0;
  if (u >= 1 - 1e-6) return 1;

  const warpedU = clamp(Math.pow(u, 1 / clamp(steepness, 0.25, 3.0)), 0, 1);
  const pts = points.length >= 2 ? points : DEFAULT_RIVER_BANK_CURVE;

  let seg = 0;
  while (seg < pts.length - 2 && pts[seg + 1].t < warpedU) seg++;
  const a = pts[seg];
  const b = pts[seg + 1];
  const span = Math.max(1e-5, b.t - a.t);
  let localT = clamp((warpedU - a.t) / span, 0, 1);

  if (interpolation === 'smooth') {
    localT = localT * localT * (3 - 2 * localT);
  } else if (interpolation === 'terraced') {
    const steps = 4;
    const stepped = Math.floor(localT * steps) / steps;
    const sub = (localT * steps) % 1;
    localT = stepped + smoothstep(0.65, 1.0, sub) / steps;
  }

  return clamp(a.y + (b.y - a.y) * localT, 0, 1);
}

export interface RiverCorridorSample {
  affected: boolean;
  signedLateral: number; // <0 left, >0 right
  normalizedBankU: number; // 0 in bed, 0..1 along bank
  targetHeight: number;
  heightBlend: number;
  bedMaterialWeight: number;
  bankMaterialWeight: number;
}

export function evaluateRiverCorridorSample(
  river: RiverPathProfile,
  frames: TunnelFrameSample[],
  wx: number,
  wz: number,
  currentHeight: number,
  sampleTerrainAt: (x: number, z: number) => number,
  pathDepthOffset = -0.9
): RiverCorridorSample {
  if (frames.length < 2) {
    return {
      affected: false,
      signedLateral: 0,
      normalizedBankU: 1,
      targetHeight: currentHeight,
      heightBlend: 0,
      bedMaterialWeight: 0,
      bankMaterialWeight: 0,
    };
  }

  // Find nearest frame along centerline
  let bestDistSq = Infinity;
  let bestIdx = 0;
  for (let i = 0; i < frames.length; i++) {
    const dx = wx - frames[i].position.x;
    const dz = wz - frames[i].position.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestIdx = i;
    }
  }

  const f = frames[bestIdx];
  const dx = wx - f.position.x;
  const dz = wz - f.position.z;
  const signedLateral = dx * f.right.x + dz * f.right.z;
  const axial = dx * f.tangent.x + dz * f.tangent.z;
  const distAbs = Math.abs(signedLateral);

  const halfBed = river.bedWidth * 0.5;
  const asymL = 1 - clamp(river.asymmetry, -0.85, 0.85) * 0.45;
  const asymR = 1 + clamp(river.asymmetry, -0.85, 0.85) * 0.45;
  const bankWidth = signedLateral < 0 ? river.bankLeftWidth * asymL : river.bankRightWidth * asymR;
  const totalReach = halfBed + bankWidth;

  // Reject points past endpoints unless within gentle cap radius
  if ((bestIdx === 0 && axial < -totalReach * 0.45) || (bestIdx === frames.length - 1 && axial > totalReach * 0.45)) {
    return {
      affected: false,
      signedLateral,
      normalizedBankU: 1,
      targetHeight: currentHeight,
      heightBlend: 0,
      bedMaterialWeight: 0,
      bankMaterialWeight: 0,
    };
  }

  if (distAbs > totalReach) {
    return {
      affected: false,
      signedLateral,
      normalizedBankU: 1,
      targetHeight: currentHeight,
      heightBlend: 0,
      bedMaterialWeight: 0,
      bankMaterialWeight: 0,
    };
  }

  const terrainCenterY =
    river.elevationMode === 'follow-terrain'
      ? sampleTerrainAt(f.position.x, f.position.z)
      : f.position.y;
  const downstreamGradeShift = (f.arcDist / 10) * river.longitudinalGrade;
  const bedFloorY = terrainCenterY - river.bedDepth + pathDepthOffset * 0.25 + downstreamGradeShift;

  const endTaper =
    bestIdx === 0 && axial < 0
      ? clamp(1 + axial / Math.max(0.5, totalReach * 0.45), 0, 1)
      : bestIdx === frames.length - 1 && axial > 0
        ? clamp(1 - axial / Math.max(0.5, totalReach * 0.45), 0, 1)
        : 1;

  if (distAbs <= halfBed) {
    const bedNorm = distAbs / Math.max(0.1, halfBed);
    const concaveLift = (1 - river.bedFlatness) * bedNorm * bedNorm * Math.min(0.45, river.bedDepth * 0.22);
    const targetHeight = bedFloorY + concaveLift;
    return {
      affected: true,
      signedLateral,
      normalizedBankU: 0,
      targetHeight,
      heightBlend: 0.95 * endTaper,
      bedMaterialWeight: 0.92 * endTaper,
      bankMaterialWeight: 0.08 * endTaper,
    };
  }

  const bankU = clamp((distAbs - halfBed) / Math.max(0.1, bankWidth), 0, 1);
  const curveY = evaluateRiverBankCurve(
    river.bankCurvePoints,
    bankU,
    river.curveInterpolation,
    river.bankSteepness
  );
  const bankNoise =
    river.bankNoiseAmount > 1e-4
      ? fbm2D(wx * 0.12, wz * 0.12, river.bankSeed, 3) *
        river.bankNoiseAmount *
        Math.sin(bankU * Math.PI) *
        0.55
      : 0;
  const berm =
    river.bermHeight > 1e-4
      ? river.bermHeight * Math.exp(-Math.pow((bankU - 0.8) / 0.14, 2))
      : 0;

  const rimY = currentHeight + berm + bankNoise;
  const targetHeight = bedFloorY + (rimY - bedFloorY) * curveY;

  const softnessStart = Math.max(0.1, 1 - river.edgeSoftness * 0.65);
  const outerFade = bankU <= softnessStart ? 1 : 1 - smoothstep(softnessStart, 1, bankU);
  const heightBlend = clamp((1 - curveY * 0.55) * outerFade * endTaper, 0, 1);
  const matMask = clamp((1 - bankU) * endTaper, 0, 1);

  return {
    affected: true,
    signedLateral,
    normalizedBankU: bankU,
    targetHeight,
    heightBlend,
    bedMaterialWeight: matMask * 0.35,
    bankMaterialWeight: matMask * 0.78,
  };
}

export interface StandaloneConstructionMesh {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  vertexCount: number;
  triangleCount: number;
  name: string;
  materialId: string;
}

/**
 * Generates a standalone, multi-part profiled Road construction mesh with kerb/shoulders/crown/skirts/caps.
 * Conforms to terrain without ever modifying terrain heightfield or weight maps.
 */
export function generateRoadMesh(
  path: SplinePath,
  sampleTerrainHeightAt: (wx: number, wz: number) => number
): StandaloneConstructionMesh | null {
  const frames = buildResampledTunnelFrames(path, 0.8);
  if (frames.length < 2) return null;
  const prof = normalizeRoadProfile(path.roadProfile);

  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  const pushVert = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) => {
    const id = pos.length / 3;
    pos.push(x, y, z);
    norm.push(nx, ny, nz);
    uv.push(u, v);
    return id;
  };

  // 7 profile vertices across cross-section per longitudinal ring:
  // 0: outer-left skirt base, 1: outer-left kerb/shoulder top, 2: road-left edge,
  // 3: crown centerline, 4: road-right edge, 5: outer-right kerb/shoulder top, 6: outer-right skirt base
  const rings: number[][] = [];

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const halfRoad = Math.max(0.75, f.halfWidth);
    const totalLeft = halfRoad + prof.shoulderLeftWidth + prof.kerbWidth;
    const totalRight = halfRoad + prof.shoulderRightWidth + prof.kerbWidth;

    const sampleY = (lat: number): number => {
      const wx = f.position.x + f.right.x * lat;
      const wz = f.position.z + f.right.z * lat;
      return sampleTerrainHeightAt(wx, wz) + path.depthOffset + 0.08;
    };

    const centerY = sampleY(0);
    const leftEdgeY = sampleY(-halfRoad);
    const rightEdgeY = sampleY(halfRoad);
    const outLeftY = sampleY(-totalLeft);
    const outRightY = sampleY(totalRight);

    const offsets: Array<{ lat: number; y: number; u: number; ny: number }> = [
      { lat: -totalLeft - 0.12, y: outLeftY - prof.edgeDrop, u: 0.0, ny: 0.3 },
      { lat: -totalLeft, y: outLeftY + prof.kerbHeight, u: 0.15, ny: 0.9 },
      { lat: -halfRoad, y: leftEdgeY + prof.deckThickness * 0.25, u: 0.3, ny: 0.98 },
      { lat: 0, y: centerY + prof.deckThickness * 0.25 + prof.crownHeight, u: 0.5, ny: 1.0 },
      { lat: halfRoad, y: rightEdgeY + prof.deckThickness * 0.25, u: 0.7, ny: 0.98 },
      { lat: totalRight, y: outRightY + prof.kerbHeight, u: 0.85, ny: 0.9 },
      { lat: totalRight + 0.12, y: outRightY - prof.edgeDrop, u: 1.0, ny: 0.3 },
    ];

    const vCoord = f.arcDist * prof.uvScale;
    const ringIds: number[] = [];
    for (const o of offsets) {
      const wx = f.position.x + f.right.x * o.lat;
      const wz = f.position.z + f.right.z * o.lat;
      ringIds.push(pushVert(wx, o.y, wz, 0, o.ny, 0, o.u, vCoord));
    }
    rings.push(ringIds);
  }

  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    for (let k = 0; k < r0.length - 1; k++) {
      const a = r0[k];
      const b = r0[k + 1];
      const c = r1[k];
      const d = r1[k + 1];
      idx.push(a, c, b, b, c, d);
    }
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    indices: new Uint32Array(idx),
    vertexCount: pos.length / 3,
    triangleCount: idx.length / 3,
    name: `Road_${path.name || path.id}`,
    materialId: prof.materialId,
  };
}

/**
 * Generates a standalone elevated Bridge & Overhang construction mesh (deck top, underside,
 * edge curbs, and optional piers or arch/cantilever support geometry).
 */
export function generateBridgeMesh(
  path: SplinePath,
  sampleTerrainHeightAt: (wx: number, wz: number) => number
): StandaloneConstructionMesh | null {
  const frames = buildResampledTunnelFrames(path, 0.85);
  if (frames.length < 2) return null;
  const prof = normalizeBridgeProfile(path.bridgeProfile);
  const totalLen = frames[frames.length - 1].arcDist;

  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  const pushVert = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) => {
    const id = pos.length / 3;
    pos.push(x, y, z);
    norm.push(nx, ny, nz);
    uv.push(u, v);
    return id;
  };

  // Closed rectangular + cambered box cross-section (top L, top mid, top R, bot R, bot L)
  const rings: Array<{ lt: number; mt: number; rt: number; rb: number; lb: number; deckY: number }> = [];

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const halfW = Math.max(0.85, f.halfWidth);
    const groundY = sampleTerrainHeightAt(f.position.x, f.position.z);
    const spanT = Math.sin(f.t * Math.PI);
    const camberLift = prof.camber * spanT;

    // Overhang taper on deck thickness if cantilever overhang outside support span
    const inStartOverhang = f.arcDist < prof.overhangStart;
    const inEndOverhang = totalLen - f.arcDist < prof.overhangEnd;
    const thickFactor =
      prof.supportMode === 'cantilever' && (inStartOverhang || inEndOverhang) ? 0.65 : 1.0;
    const thick = prof.deckThickness * thickFactor;

    const deckY = Math.max(f.position.y + path.depthOffset, groundY + prof.clearanceHeight * spanT * 0.35) + camberLift;
    const vCoord = f.arcDist * 0.25;

    const lx = f.position.x - f.right.x * halfW;
    const lz = f.position.z - f.right.z * halfW;
    const rx = f.position.x + f.right.x * halfW;
    const rz = f.position.z + f.right.z * halfW;

    rings.push({
      deckY,
      lt: pushVert(lx, deckY, lz, 0, 1, 0, 0, vCoord),
      mt: pushVert(f.position.x, deckY + 0.05, f.position.z, 0, 1, 0, 0.5, vCoord),
      rt: pushVert(rx, deckY, rz, 0, 1, 0, 1, vCoord),
      rb: pushVert(rx, deckY - thick, rz, 0, -1, 0, 1, vCoord),
      lb: pushVert(lx, deckY - thick, lz, 0, -1, 0, 0, vCoord),
    });
  }

  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    // Top deck halves
    idx.push(a.lt, b.lt, a.mt, a.mt, b.lt, b.mt);
    idx.push(a.mt, b.mt, a.rt, a.rt, b.mt, b.rt);
    // Right side wall
    idx.push(a.rt, b.rt, a.rb, a.rb, b.rt, b.rb);
    // Left side wall
    idx.push(a.lb, b.lb, a.lt, a.lt, b.lb, b.lt);
    // Underside soffit (downward facing)
    idx.push(a.rb, b.rb, a.lb, a.lb, b.rb, b.lb);
  }

  // End caps (start cap & end cap) so overhang cantilever ends are closed solids
  if (rings.length >= 2) {
    const s = rings[0];
    idx.push(s.lt, s.mt, s.lb, s.mt, s.rt, s.rb, s.mt, s.rb, s.lb);
    const e = rings[rings.length - 1];
    idx.push(e.lt, e.lb, e.mt, e.mt, e.rb, e.rt, e.mt, e.lb, e.rb);
  }

  // Optional Pier supports (avoiding overhang ends outside [overhangStart .. totalLen - overhangEnd])
  if (prof.supportMode === 'piers' || prof.supportMode === 'arch') {
    let nextPierDist = Math.max(1.2, prof.overhangStart);
    const maxPierDist = Math.max(nextPierDist, totalLen - prof.overhangEnd);
    for (let i = 1; i < frames.length - 1; i++) {
      const f = frames[i];
      if (f.arcDist < nextPierDist || f.arcDist > maxPierDist) continue;
      nextPierDist = f.arcDist + prof.pierSpacing;

      const deckTopY = rings[i].deckY - prof.deckThickness * 0.85;
      const gY = sampleTerrainHeightAt(f.position.x, f.position.z) - 0.6;
      if (deckTopY - gY < 0.35) continue;

      const hw = prof.pierWidth * 0.5;
      const c0 = pushVert(f.position.x - hw, deckTopY, f.position.z - hw, -1, 0, -1, 0, 0);
      const c1 = pushVert(f.position.x + hw, deckTopY, f.position.z - hw, 1, 0, -1, 1, 0);
      const c2 = pushVert(f.position.x + hw, deckTopY, f.position.z + hw, 1, 0, 1, 1, 0);
      const c3 = pushVert(f.position.x - hw, deckTopY, f.position.z + hw, -1, 0, 1, 0, 0);
      const b0 = pushVert(f.position.x - hw, gY, f.position.z - hw, -1, 0, -1, 0, 1);
      const b1 = pushVert(f.position.x + hw, gY, f.position.z - hw, 1, 0, -1, 1, 1);
      const b2 = pushVert(f.position.x + hw, gY, f.position.z + hw, 1, 0, 1, 1, 1);
      const b3 = pushVert(f.position.x - hw, gY, f.position.z + hw, -1, 0, 1, 0, 1);

      idx.push(c0, c1, b0, c1, b1, b0);
      idx.push(c1, c2, b1, c2, b2, b1);
      idx.push(c2, c3, b2, c3, b3, b2);
      idx.push(c3, c0, b3, c0, b0, b3);
    }
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    indices: new Uint32Array(idx),
    vertexCount: pos.length / 3,
    triangleCount: idx.length / 3,
    name: `Bridge_${path.name || path.id}`,
    materialId: prof.materialId,
  };
}

export interface PaintPathGuideResult {
  inside: boolean;
  maskWeight: number;
  snappedX: number;
  snappedZ: number;
  arcDistance: number;
  flowV: number;
}

export function evaluatePaintPathGuideSample(
  path: SplinePath,
  wx: number,
  wz: number,
  falloffWidth: number,
  flowTiling: number
): PaintPathGuideResult {
  const frames = buildResampledTunnelFrames(path, 0.75);
  if (frames.length < 2) {
    return { inside: false, maskWeight: 0, snappedX: wx, snappedZ: wz, arcDistance: 0, flowV: 0 };
  }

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
  const dist = Math.sqrt(bestD2);
  const halfW = path.width * 0.5;
  const reach = halfW + Math.max(0.2, falloffWidth);
  const maskWeight =
    dist <= halfW
      ? 1.0
      : dist >= reach
        ? 0.0
        : 1.0 - smoothstep(halfW, reach, dist);

  return {
    inside: dist <= reach,
    maskWeight,
    snappedX: f.position.x,
    snappedZ: f.position.z,
    arcDistance: f.arcDist,
    flowV: f.arcDist * Math.max(0.05, flowTiling),
  };
}

/**
 * Generates deterministic seeded Cave Tunnel Formations (stalactites & dikes) ONLY when
 * explicitly enabled and when smoothnessRoughness meets or exceeds roughnessFormationThreshold.
 */
export function generateSeededTunnelFormations(
  path: SplinePath,
  sdf: Float32Array,
  dims: readonly [number, number, number],
  origin: readonly [number, number, number],
  voxelSize: number
): CaveFormationInstance[] {
  const cfg = normalizeTunnelConfig(path.tunnelConfig);
  if (
    !cfg.formations.enabled ||
    cfg.smoothnessRoughness < cfg.roughnessFormationThreshold ||
    path.points.length < 2
  ) {
    return [];
  }

  const frames = buildResampledTunnelFrames(path, 0.9);
  if (frames.length < 2) return [];

  const [nx, ny, nz] = dims;
  const [ox, oy, oz] = origin;
  const sampleSdf = (wx: number, wy: number, wz: number): number => {
    const ix = Math.round((wx - ox) / voxelSize);
    const iy = Math.round((wy - oy) / voxelSize);
    const iz = Math.round((wz - oz) / voxelSize);
    if (ix < 0 || iy < 0 || iz < 0 || ix >= nx || iy >= ny || iz >= nz) return 10;
    return sdf[(iz * ny + iy) * nx + ix];
  };

  const rng = mulberry32(cfg.formations.seed);
  const fCfg = cfg.formations;
  const out: CaveFormationInstance[] = [];
  const minSpacing = Math.max(0.45, fCfg.maxRadius * 2.3);

  for (let i = 1; i < frames.length - 1; i++) {
    const f = frames[i];
    const clusterRoll =
      fbm2D(f.position.x * 0.25, f.position.z * 0.25, fCfg.seed, 2) * 0.5 + 0.5;
    const spawnChance = fCfg.density * (1 - fCfg.clustering * 0.45 + clusterRoll * fCfg.clustering * 0.9);
    if (rng() > spawnChance) continue;

    const wantStalactite =
      fCfg.type === 'stalactites' || (fCfg.type === 'mixed' && rng() < 0.65);

    if (wantStalactite) {
      // Probe upward from tunnel centerline to find solid ceiling roof
      const lat = (rng() * 2 - 1) * f.halfWidth * 0.55;
      const sx = f.position.x + f.right.x * lat;
      const sz = f.position.z + f.right.z * lat;
      let roofY: number | null = null;
      for (let h = 0.3; h <= f.halfHeight + 2.0; h += 0.25) {
        const py = f.position.y + h;
        if (sampleSdf(sx, py, sz) <= 0.05) {
          roofY = py;
          break;
        }
      }
      if (roofY === null) continue;
      // Verify clearance above tunnel centerline so stalactite never blocks tunnel bore
      const rawLen = fCfg.minLength + rng() * (fCfg.maxLength - fCfg.minLength);
      const avail = roofY - (f.position.y - f.halfHeight * 0.35) - fCfg.tunnelClearance * 0.4;
      if (avail < 0.25) continue;
      const len = Math.min(rawLen, avail);
      const rad = fCfg.minRadius + rng() * (fCfg.maxRadius - fCfg.minRadius);

      const collides = out.some(
        (o) => Math.hypot(o.x - sx, o.y - roofY!, o.z - sz) < minSpacing
      );
      if (collides) continue;

      out.push({
        id: `form-${path.id}-st-${i}-${Math.floor(rng() * 9999)}`,
        pathId: path.id,
        kind: 'stalactite',
        x: sx,
        y: roofY,
        z: sz,
        length: len,
        radius: rad,
        taper: fCfg.taper,
        dirY: -1,
        yawDeg: rng() * 360,
      });
    } else {
      // Dike/intrusion on cave wall following strata side vector
      const sideSign = rng() < 0.5 ? -1 : 1;
      const sx = f.position.x + f.right.x * sideSign * f.halfWidth * 0.85;
      const sy = f.position.y + (rng() - 0.3) * f.halfHeight * 0.6;
      const sz = f.position.z + f.right.z * sideSign * f.halfWidth * 0.85;
      if (sampleSdf(sx + f.right.x * sideSign * 0.6, sy, sz + f.right.z * sideSign * 0.6) > 0.25) {
        continue;
      }
      const len = fCfg.minLength + rng() * (fCfg.maxLength - fCfg.minLength);
      const rad = fCfg.minRadius + rng() * (fCfg.maxRadius - fCfg.minRadius);
      const collides = out.some((o) => Math.hypot(o.x - sx, o.y - sy, o.z - sz) < minSpacing);
      if (collides) continue;

      out.push({
        id: `form-${path.id}-dk-${i}-${Math.floor(rng() * 9999)}`,
        pathId: path.id,
        kind: 'dike-intrusion',
        x: sx,
        y: sy,
        z: sz,
        length: len,
        radius: rad,
        taper: fCfg.taper * 0.65,
        dirY: 0.2,
        yawDeg: rng() * 360,
      });
    }
  }

  return out;
}

export interface TunnelPerimeterAperture {
  pathId: string;
  side: 'north' | 'east' | 'south' | 'west' | 'bottom';
  centerX: number;
  centerY: number;
  centerZ: number;
  halfWidth: number;
  halfHeight: number;
  shape: TunnelProfileShape;
}

/**
 * Finds where open-ended cave-tunnel splines cross or exit the terrain boundary
 * (or depth-base floor), so PerimeterClayFill subtracts matching portal apertures cleanly.
 */
export function detectTunnelPerimeterApertures(
  paths: SplinePath[],
  worldSize: number,
  bottomY = -6.0
): TunnelPerimeterAperture[] {
  const half = worldSize * 0.5;
  const apertures: TunnelPerimeterAperture[] = [];

  for (const path of paths) {
    if (path.kind !== 'cave-tunnel' || path.enabled === false || path.points.length < 2) continue;
    const cfg = normalizeTunnelConfig(path.tunnelConfig);
    if (!cfg.openBoundaryAllowed) continue;

    const frames = buildResampledTunnelFrames(path, 0.75);
    const seenSides = new Set<string>();
    const shape: TunnelProfileShape = path.profileShape ?? 'arched';

    for (const f of frames) {
      const hw = f.halfWidth;
      const hh = f.halfHeight;
      if (f.position.z <= -half + 1.5 && !seenSides.has(`north-${f.t < 0.5 ? '0' : '1'}`)) {
        seenSides.add(`north-${f.t < 0.5 ? '0' : '1'}`);
        apertures.push({
          pathId: path.id,
          side: 'north',
          centerX: f.position.x,
          centerY: f.position.y,
          centerZ: -half,
          halfWidth: hw,
          halfHeight: hh,
          shape,
        });
      }
      if (f.position.z >= half - 1.5 && !seenSides.has(`south-${f.t < 0.5 ? '0' : '1'}`)) {
        seenSides.add(`south-${f.t < 0.5 ? '0' : '1'}`);
        apertures.push({
          pathId: path.id,
          side: 'south',
          centerX: f.position.x,
          centerY: f.position.y,
          centerZ: half,
          halfWidth: hw,
          halfHeight: hh,
          shape,
        });
      }
      if (f.position.x >= half - 1.5 && !seenSides.has(`east-${f.t < 0.5 ? '0' : '1'}`)) {
        seenSides.add(`east-${f.t < 0.5 ? '0' : '1'}`);
        apertures.push({
          pathId: path.id,
          side: 'east',
          centerX: half,
          centerY: f.position.y,
          centerZ: f.position.z,
          halfWidth: hw,
          halfHeight: hh,
          shape,
        });
      }
      if (f.position.x <= -half + 1.5 && !seenSides.has(`west-${f.t < 0.5 ? '0' : '1'}`)) {
        seenSides.add(`west-${f.t < 0.5 ? '0' : '1'}`);
        apertures.push({
          pathId: path.id,
          side: 'west',
          centerX: -half,
          centerY: f.position.y,
          centerZ: f.position.z,
          halfWidth: hw,
          halfHeight: hh,
          shape,
        });
      }
      if (f.position.y <= bottomY + hh * 1.1 && !seenSides.has('bottom')) {
        seenSides.add('bottom');
        apertures.push({
          pathId: path.id,
          side: 'bottom',
          centerX: f.position.x,
          centerY: bottomY,
          centerZ: f.position.z,
          halfWidth: hw,
          halfHeight: hh,
          shape,
        });
      }
    }
  }

  return apertures;
}
