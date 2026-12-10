import { evaluateSandToClaySubstrate } from './CaveSystem';
import { fbm2D, mulberry32 } from './noise';
import { CraterPin, CraterPinParams, Point3, VentHornitoPin, VolcanicPin } from './types';

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

export const DEFAULT_CRATER_PARAMS: CraterPinParams = {
  rimRadius: 7.5,
  rimHeight: 2.2,
  bowlDepth: 3.1,
  wallSteepness: 1.25,
  rimIrregularity: 0.38,
  centralConeHeight: 0.45,
};

export function normalizeCraterParams(p?: Partial<CraterPinParams>): CraterPinParams {
  return {
    rimRadius: clamp(p?.rimRadius ?? DEFAULT_CRATER_PARAMS.rimRadius, 3.0, 20.0),
    rimHeight: clamp(p?.rimHeight ?? DEFAULT_CRATER_PARAMS.rimHeight, 0.4, 7.0),
    bowlDepth: clamp(p?.bowlDepth ?? DEFAULT_CRATER_PARAMS.bowlDepth, 0.5, 9.0),
    wallSteepness: clamp(p?.wallSteepness ?? DEFAULT_CRATER_PARAMS.wallSteepness, 0.4, 2.5),
    rimIrregularity: clamp(p?.rimIrregularity ?? DEFAULT_CRATER_PARAMS.rimIrregularity, 0, 1),
    centralConeHeight: clamp(
      p?.centralConeHeight ?? DEFAULT_CRATER_PARAMS.centralConeHeight,
      0,
      2.5
    ),
  };
}

export function normalizePoint3(p?: Partial<Point3>, fallback: Point3 = { x: 0, y: 1, z: 0 }): Point3 {
  const x = Number.isFinite(p?.x) ? (p!.x as number) : fallback.x;
  const y = Number.isFinite(p?.y) ? (p!.y as number) : fallback.y;
  const z = Number.isFinite(p?.z) ? (p!.z as number) : fallback.z;
  return { x, y, z };
}

export function normalizeVolcanicPin(raw: VolcanicPin): VolcanicPin {
  const nRaw = normalizePoint3(raw.surfaceNormal, { x: 0, y: 1, z: 0 });
  const nLen = Math.hypot(nRaw.x, nRaw.y, nRaw.z) || 1;
  const surfaceNormal = { x: nRaw.x / nLen, y: nRaw.y / nLen, z: nRaw.z / nLen };
  const base = {
    id: raw.id,
    name: raw.name || (raw.pinType === 'vent-hornito' ? 'Vent & Hornito Cluster' : 'Procedural Crater'),
    enabled: raw.enabled ?? true,
    domain: raw.domain === 'cave' ? ('cave' as const) : ('surface' as const),
    ownerId: raw.ownerId || 'surface-terrain',
    position: normalizePoint3(raw.position, { x: 0, y: 0, z: 0 }),
    surfaceNormal,
    rotationDeg: Number.isFinite(raw.rotationDeg) ? raw.rotationDeg : 0,
    seed: Number.isFinite(raw.seed) ? Math.round(raw.seed) : 4109,
    seedLocked: Boolean(raw.seedLocked),
    hostBlend: clamp(raw.hostBlend ?? 0.65, 0.05, 1.0),
  };

  if (raw.pinType === 'crater') {
    return {
      ...base,
      pinType: 'crater',
      craterParams: normalizeCraterParams(raw.craterParams),
    };
  }

  return {
    ...base,
    pinType: 'vent-hornito',
  };
}

export interface VentHornitoStructureSpec {
  offsetX: number;
  offsetZ: number;
  outerRadius: number;
  throatRadius: number;
  height: number;
  internalDepth: number;
  leanX: number;
  leanZ: number;
}

export interface DerivedVentHornitoLayout {
  structureCount: 1 | 2 | 3;
  internalSeedDepth: number;
  structures: VentHornitoStructureSpec[];
}

/**
 * Deterministically derives 1..3 hornito/vent structures and internal excavation depth
 * strictly from pin seed (no manual depth, radius, or paint parameters).
 */
export function deriveVentHornitoLayout(seed: number): DerivedVentHornitoLayout {
  const rng = mulberry32(Math.round(seed) || 4109);
  const count = (Math.floor(rng() * 3) + 1) as 1 | 2 | 3;
  const internalSeedDepth = 0.72 + rng() * 1.15;
  const structures: VentHornitoStructureSpec[] = [];

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.8;
    const dist = i === 0 && count === 1 ? 0 : 1.05 + rng() * 1.45;
    const outerRadius = (i === 0 ? 1.55 : 1.05) + rng() * 0.75;
    const throatRadius = outerRadius * (0.24 + rng() * 0.14);
    const height = (i === 0 ? 1.45 : 0.95) + rng() * 1.35;
    const depth = internalSeedDepth * (i === 0 ? 1.0 : 0.68 + rng() * 0.25);

    structures.push({
      offsetX: Math.cos(angle) * dist,
      offsetZ: Math.sin(angle) * dist,
      outerRadius,
      throatRadius,
      height,
      internalDepth: depth,
      leanX: (rng() - 0.5) * 0.28,
      leanZ: (rng() - 0.5) * 0.28,
    });
  }

  return {
    structureCount: count,
    internalSeedDepth,
    structures,
  };
}

export interface VolcanicPinMeshData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  vertexCount: number;
  triangleCount: number;
  structureCount: number;
  internalSeedDepth: number;
  pinType: VolcanicPin['pinType'];
}

function buildSurfaceTangentFrame(normal: Point3, rotationDeg: number): {
  tangent: Point3;
  bitangent: Point3;
  normal: Point3;
} {
  const nLen = Math.hypot(normal.x, normal.y, normal.z) || 1;
  const n = { x: normal.x / nLen, y: normal.y / nLen, z: normal.z / nLen };
  const ref = Math.abs(n.y) > 0.92 ? { x: 0, y: 0, z: 1 } : { x: 0, y: 1, z: 0 };

  // t0 = normalize(cross(ref, n))
  let tx = ref.y * n.z - ref.z * n.y;
  let ty = ref.z * n.x - ref.x * n.z;
  let tz = ref.x * n.y - ref.y * n.x;
  const tLen = Math.hypot(tx, ty, tz) || 1;
  tx /= tLen;
  ty /= tLen;
  tz /= tLen;

  // b0 = cross(n, t0)
  const bx0 = n.y * tz - n.z * ty;
  const by0 = n.z * tx - n.x * tz;
  const bz0 = n.x * ty - n.y * tx;

  const rad = (rotationDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);

  const tangent = {
    x: tx * c + bx0 * s,
    y: ty * c + by0 * s,
    z: tz * c + bz0 * s,
  };
  const bitangent = {
    x: bx0 * c - tx * s,
    y: by0 * c - ty * s,
    z: bz0 * c - tz * s,
  };
  return { tangent, bitangent, normal: n };
}

function clayRgbNormalized(u: number, v: number, seed: number, mixStrength = 1.0): [number, number, number] {
  const col = evaluateSandToClaySubstrate(u, v, {
    mixAmount: clamp(mixStrength, 0, 1),
    randomAmount: 0.42,
    seed,
    seedLocked: true,
    scale: 4.5,
  });
  return [col.r / 255, col.g / 255, col.b / 255];
}

export function buildVentHornitoPinMesh(pin: VentHornitoPin): VolcanicPinMeshData {
  const normPin = normalizeVolcanicPin(pin) as VentHornitoPin;
  const layout = deriveVentHornitoLayout(normPin.seed);
  const frame = buildSurfaceTangentFrame(normPin.surfaceNormal, normPin.rotationDeg);

  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];

  const pushLocalVertex = (
    lx: number,
    ly: number,
    lz: number,
    u: number,
    v: number,
    rCol: number,
    gCol: number,
    bCol: number
  ): number => {
    const id = pos.length / 3;
    const wx =
      normPin.position.x +
      frame.tangent.x * lx +
      frame.normal.x * ly +
      frame.bitangent.x * lz;
    const wy =
      normPin.position.y +
      frame.tangent.y * lx +
      frame.normal.y * ly +
      frame.bitangent.y * lz;
    const wz =
      normPin.position.z +
      frame.tangent.z * lx +
      frame.normal.z * ly +
      frame.bitangent.z * lz;

    pos.push(wx, wy, wz);
    norm.push(frame.normal.x, frame.normal.y, frame.normal.z);
    uv.push(u, v);
    col.push(rCol, gCol, bCol);
    return id;
  };

  const radSegs = 22;
  const rings = 6; // 0: throat floor, 1: throat wall, 2: rim crest, 3: mid cone, 4: cone base, 5: host blend skirt

  for (let sIdx = 0; sIdx < layout.structures.length; sIdx++) {
    const spec = layout.structures[sIdx];
    const seedOffset = normPin.seed + sIdx * 131;
    const skirtFactor = 1.0 + normPin.hostBlend * 0.55;
    const ringGrid: number[][] = [];

    for (let r = 0; r < rings; r++) {
      const row: number[] = [];
      for (let a = 0; a <= radSegs; a++) {
        const theta = (a / radSegs) * Math.PI * 2;
        const nVal = fbm2D(
          Math.cos(theta) * 1.7 + sIdx * 3.1,
          Math.sin(theta) * 1.7,
          seedOffset,
          2
        );
        const crag = 1.0 + nVal * 0.22;

        let radius = spec.throatRadius;
        let yLocal = -spec.internalDepth;
        let leanMult = 1.0;
        let rgb = clayRgbNormalized(a / radSegs, r / (rings - 1), seedOffset, 1.0);

        if (r === 0) {
          radius = spec.throatRadius * 0.18;
          yLocal = -spec.internalDepth;
          rgb = [rgb[0] * 0.28, rgb[1] * 0.24, rgb[2] * 0.22];
        } else if (r === 1) {
          radius = spec.throatRadius * 0.78 * crag;
          yLocal = spec.height * 0.42 - spec.internalDepth * 0.35;
          rgb = [rgb[0] * 0.42, rgb[1] * 0.36, rgb[2] * 0.32];
        } else if (r === 2) {
          radius = spec.throatRadius * 1.15 * crag;
          yLocal = spec.height + nVal * 0.16;
          rgb = [rgb[0] * 0.85, rgb[1] * 0.78, rgb[2] * 0.72];
        } else if (r === 3) {
          radius = (spec.throatRadius + (spec.outerRadius - spec.throatRadius) * 0.45) * crag;
          yLocal = spec.height * 0.55 + nVal * 0.12;
          leanMult = 0.55;
        } else if (r === 4) {
          radius = spec.outerRadius * crag;
          yLocal = 0.08 * (1 - normPin.hostBlend * 0.5);
          leanMult = 0.15;
        } else {
          // Host blend skirt embedding cleanly into surrounding surface/cave
          radius = spec.outerRadius * skirtFactor * crag;
          yLocal = -0.14 - normPin.hostBlend * 0.22;
          leanMult = 0.0;
          rgb = [
            rgb[0] * (1 - normPin.hostBlend * 0.15),
            rgb[1] * (1 - normPin.hostBlend * 0.12),
            rgb[2] * (1 - normPin.hostBlend * 0.08),
          ];
        }

        const lx = spec.offsetX + spec.leanX * leanMult + Math.cos(theta) * radius;
        const lz = spec.offsetZ + spec.leanZ * leanMult + Math.sin(theta) * radius;
        row.push(pushLocalVertex(lx, yLocal, lz, a / radSegs, r / (rings - 1), rgb[0], rgb[1], rgb[2]));
      }
      ringGrid.push(row);
    }

    for (let r = 0; r < rings - 1; r++) {
      for (let a = 0; a < radSegs; a++) {
        const p00 = ringGrid[r][a];
        const p10 = ringGrid[r][a + 1];
        const p01 = ringGrid[r + 1][a];
        const p11 = ringGrid[r + 1][a + 1];
        idx.push(p00, p01, p10, p10, p01, p11);
      }
    }
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    colors: new Float32Array(col),
    indices: new Uint32Array(idx),
    vertexCount: pos.length / 3,
    triangleCount: idx.length / 3,
    structureCount: layout.structureCount,
    internalSeedDepth: layout.internalSeedDepth,
    pinType: 'vent-hornito',
  };
}

export function buildCraterPinMesh(pin: CraterPin): VolcanicPinMeshData {
  const normPin = normalizeVolcanicPin(pin) as CraterPin;
  const cp = normPin.craterParams;
  const frame = buildSurfaceTangentFrame(normPin.surfaceNormal, normPin.rotationDeg);

  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];

  const pushLocalVertex = (
    lx: number,
    ly: number,
    lz: number,
    u: number,
    v: number,
    rCol: number,
    gCol: number,
    bCol: number
  ): number => {
    const id = pos.length / 3;
    pos.push(
      normPin.position.x + frame.tangent.x * lx + frame.normal.x * ly + frame.bitangent.x * lz,
      normPin.position.y + frame.tangent.y * lx + frame.normal.y * ly + frame.bitangent.y * lz,
      normPin.position.z + frame.tangent.z * lx + frame.normal.z * ly + frame.bitangent.z * lz
    );
    norm.push(frame.normal.x, frame.normal.y, frame.normal.z);
    uv.push(u, v);
    col.push(rCol, gCol, bCol);
    return id;
  };

  const radSegs = 36;
  const radialSteps = 10;
  const outerExtent = cp.rimRadius * (1.45 + normPin.hostBlend * 0.55);
  const ringGrid: number[][] = [];

  for (let r = 0; r <= radialSteps; r++) {
    const row: number[] = [];
    const t = r / radialSteps; // 0 center -> 1 outer skirt edge
    const radius = Math.max(0.15, t * outerExtent);
    for (let a = 0; a <= radSegs; a++) {
      const theta = (a / radSegs) * Math.PI * 2;
      const noise = fbm2D(
        Math.cos(theta) * 2.1,
        Math.sin(theta) * 2.1 + t * 1.4,
        normPin.seed,
        3
      );
      const jitterR = radius * (1 + noise * 0.16 * cp.rimIrregularity);
      const distNorm = jitterR / cp.rimRadius; // 1.0 == rim crest

      let yLocal: number;
      if (distNorm <= 1.0) {
        // Inside crater bowl: deep bowl climbing steeply to rim crest + optional central cone
        const bowlCurve = Math.pow(distNorm, cp.wallSteepness);
        const coneLift = cp.centralConeHeight * Math.exp(-Math.pow(distNorm / 0.24, 2));
        yLocal =
          -cp.bowlDepth * (1 - bowlCurve) +
          cp.rimHeight * Math.pow(distNorm, 1.35) +
          coneLift +
          noise * cp.rimIrregularity * 0.35;
      } else {
        // Outer ejecta apron tapering down cleanly according to hostBlend
        const outT = clamp((distNorm - 1.0) / ((outerExtent / cp.rimRadius) - 1.0), 0, 1);
        const fall = Math.pow(1 - outT, 1.2 + (1 - normPin.hostBlend) * 1.4);
        yLocal =
          cp.rimHeight * fall -
          0.25 * outT * (0.4 + normPin.hostBlend * 0.6) +
          noise * cp.rimIrregularity * 0.28 * fall;
      }

      const rgb = clayRgbNormalized(a / radSegs, t, normPin.seed + 77, 1.0);
      const shade =
        distNorm < 0.45
          ? 0.42 + distNorm * 0.7
          : distNorm <= 1.05
            ? 0.88 + 0.12 * (1 - Math.abs(distNorm - 1.0))
            : 0.82;

      row.push(
        pushLocalVertex(
          Math.cos(theta) * jitterR,
          yLocal,
          Math.sin(theta) * jitterR,
          a / radSegs,
          t,
          rgb[0] * shade,
          rgb[1] * shade,
          rgb[2] * shade
        )
      );
    }
    ringGrid.push(row);
  }

  for (let r = 0; r < radialSteps; r++) {
    for (let a = 0; a < radSegs; a++) {
      const p00 = ringGrid[r][a];
      const p10 = ringGrid[r][a + 1];
      const p01 = ringGrid[r + 1][a];
      const p11 = ringGrid[r + 1][a + 1];
      idx.push(p00, p01, p10, p10, p01, p11);
    }
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    colors: new Float32Array(col),
    indices: new Uint32Array(idx),
    vertexCount: pos.length / 3,
    triangleCount: idx.length / 3,
    structureCount: 1, // Parametric crater pin always produces strictly 1 object per pin
    internalSeedDepth: cp.bowlDepth,
    pinType: 'crater',
  };
}

export function buildVolcanicPinMesh(pin: VolcanicPin): VolcanicPinMeshData {
  if (pin.pinType === 'crater') {
    return buildCraterPinMesh(pin);
  }
  return buildVentHornitoPinMesh(pin);
}
