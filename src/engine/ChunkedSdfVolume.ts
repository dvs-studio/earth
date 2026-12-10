import { fbm2D } from './noise';
import { Point3, SplinePath, TunnelProfileShape } from './types';

export const SDF_CHUNK_SIZE = 16; // 16x16x16 core cells per chunk
export const SDF_BG_VALUE = 10.0;

export interface SdfChunkBlock {
  key: string;
  cx: number;
  cy: number;
  cz: number;
  dirty: boolean;
  revision: number;
  data: Float32Array; // SDF_CHUNK_SIZE^3 core samples
}

export interface TunnelFrameSample {
  position: Point3;
  tangent: Point3;
  right: Point3;
  up: Point3;
  arcDist: number;
  t: number;
  halfWidth: number;
  halfHeight: number;
  chamberScale: number;
}

export interface TunnelGenerationReport {
  modifiedVoxels: number;
  touchedChunkKeys: string[];
  selfIntersectionCount: number;
  resampledPoints: number;
  intentionalBoundaryOpenings: string[];
}

/**
 * Chunked sparse SDF volume with deterministic ghost-border sampling,
 * local chunk dirty tracking, and seamless export/sync to canonical dense SDF grids.
 */
export class ChunkedSdfVolume {
  public readonly voxelSize: number;
  public readonly chunks = new Map<string, SdfChunkBlock>();

  constructor(voxelSize = 1.0) {
    this.voxelSize = Math.max(0.25, voxelSize);
  }

  public static keyOf(cx: number, cy: number, cz: number): string {
    return `${cx},${cy},${cz}`;
  }

  public worldToVoxel(wx: number, wy: number, wz: number): [number, number, number] {
    return [
      Math.round(wx / this.voxelSize),
      Math.round(wy / this.voxelSize),
      Math.round(wz / this.voxelSize),
    ];
  }

  public getVoxel(vx: number, vy: number, vz: number): number {
    const cx = Math.floor(vx / SDF_CHUNK_SIZE);
    const cy = Math.floor(vy / SDF_CHUNK_SIZE);
    const cz = Math.floor(vz / SDF_CHUNK_SIZE);
    const chunk = this.chunks.get(ChunkedSdfVolume.keyOf(cx, cy, cz));
    if (!chunk) return SDF_BG_VALUE;
    const lx = ((vx % SDF_CHUNK_SIZE) + SDF_CHUNK_SIZE) % SDF_CHUNK_SIZE;
    const ly = ((vy % SDF_CHUNK_SIZE) + SDF_CHUNK_SIZE) % SDF_CHUNK_SIZE;
    const lz = ((vz % SDF_CHUNK_SIZE) + SDF_CHUNK_SIZE) % SDF_CHUNK_SIZE;
    const idx = (lz * SDF_CHUNK_SIZE + ly) * SDF_CHUNK_SIZE + lx;
    return chunk.data[idx];
  }

  public setVoxel(vx: number, vy: number, vz: number, val: number): void {
    const cx = Math.floor(vx / SDF_CHUNK_SIZE);
    const cy = Math.floor(vy / SDF_CHUNK_SIZE);
    const cz = Math.floor(vz / SDF_CHUNK_SIZE);
    const key = ChunkedSdfVolume.keyOf(cx, cy, cz);
    let chunk = this.chunks.get(key);
    if (!chunk) {
      if (Math.abs(val - SDF_BG_VALUE) < 1e-4) return;
      const data = new Float32Array(SDF_CHUNK_SIZE * SDF_CHUNK_SIZE * SDF_CHUNK_SIZE);
      data.fill(SDF_BG_VALUE);
      chunk = { key, cx, cy, cz, dirty: true, revision: 1, data };
      this.chunks.set(key, chunk);
    }
    const lx = ((vx % SDF_CHUNK_SIZE) + SDF_CHUNK_SIZE) % SDF_CHUNK_SIZE;
    const ly = ((vy % SDF_CHUNK_SIZE) + SDF_CHUNK_SIZE) % SDF_CHUNK_SIZE;
    const lz = ((vz % SDF_CHUNK_SIZE) + SDF_CHUNK_SIZE) % SDF_CHUNK_SIZE;
    const idx = (lz * SDF_CHUNK_SIZE + ly) * SDF_CHUNK_SIZE + lx;
    if (chunk.data[idx] !== val) {
      chunk.data[idx] = val;
      chunk.dirty = true;
      chunk.revision++;
      // Mark neighboring chunks dirty when editing on a 1-voxel ghost boundary
      const nOffsets = [
        lx === 0 ? -1 : lx === SDF_CHUNK_SIZE - 1 ? 1 : 0,
        ly === 0 ? -1 : ly === SDF_CHUNK_SIZE - 1 ? 1 : 0,
        lz === 0 ? -1 : lz === SDF_CHUNK_SIZE - 1 ? 1 : 0,
      ];
      if (nOffsets[0] !== 0 || nOffsets[1] !== 0 || nOffsets[2] !== 0) {
        const nb = this.chunks.get(
          ChunkedSdfVolume.keyOf(cx + nOffsets[0], cy + nOffsets[1], cz + nOffsets[2])
        );
        if (nb) {
          nb.dirty = true;
          nb.revision++;
        }
      }
    }
  }

  /**
   * Samples chunk + 1-voxel ghost halo for seamless Surface Nets extraction across chunk boundaries.
   */
  public sampleChunkWithGhostBorder(cx: number, cy: number, cz: number): Float32Array {
    const dim = SDF_CHUNK_SIZE + 2;
    const out = new Float32Array(dim * dim * dim);
    const baseVx = cx * SDF_CHUNK_SIZE;
    const baseVy = cy * SDF_CHUNK_SIZE;
    const baseVz = cz * SDF_CHUNK_SIZE;
    let k = 0;
    for (let z = -1; z <= SDF_CHUNK_SIZE; z++) {
      for (let y = -1; y <= SDF_CHUNK_SIZE; y++) {
        for (let x = -1; x <= SDF_CHUNK_SIZE; x++) {
          out[k++] = this.getVoxel(baseVx + x, baseVy + y, baseVz + z);
        }
      }
    }
    return out;
  }

  public syncFromDenseArray(
    dense: Float32Array,
    dims: readonly [number, number, number],
    origin: readonly [number, number, number],
    voxelSize = 1.0
  ): void {
    this.chunks.clear();
    const [nx, ny, nz] = dims;
    const [ox, oy, oz] = origin;
    for (let z = 0; z < nz; z++) {
      const vz = Math.round((oz + z * voxelSize) / this.voxelSize);
      for (let y = 0; y < ny; y++) {
        const vy = Math.round((oy + y * voxelSize) / this.voxelSize);
        for (let x = 0; x < nx; x++) {
          const val = dense[(z * ny + y) * nx + x];
          if (Math.abs(val - SDF_BG_VALUE) > 1e-4) {
            const vx = Math.round((ox + x * voxelSize) / this.voxelSize);
            this.setVoxel(vx, vy, vz, val);
          }
        }
      }
    }
  }

  public exportToDenseArray(
    dense: Float32Array,
    dims: readonly [number, number, number],
    origin: readonly [number, number, number],
    voxelSize = 1.0
  ): void {
    const [nx, ny, nz] = dims;
    const [ox, oy, oz] = origin;
    for (let z = 0; z < nz; z++) {
      const vz = Math.round((oz + z * voxelSize) / this.voxelSize);
      for (let y = 0; y < ny; y++) {
        const vy = Math.round((oy + y * voxelSize) / this.voxelSize);
        for (let x = 0; x < nx; x++) {
          const vx = Math.round((ox + x * voxelSize) / this.voxelSize);
          dense[(z * ny + y) * nx + x] = this.getVoxel(vx, vy, vz);
        }
      }
    }
  }

  public dirtyCount(): number {
    let n = 0;
    for (const c of this.chunks.values()) {
      if (c.dirty) n++;
    }
    return n;
  }
}

function norm3(x: number, y: number, z: number): Point3 {
  const len = Math.hypot(x, y, z) || 1;
  return { x: x / len, y: y / len, z: z / len };
}

function cross3(a: Point3, b: Point3): Point3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function dot3(a: Point3, b: Point3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function catmullRomPoint(p0: Point3, p1: Point3, p2: Point3, p3: Point3, t: number, tension = 0.5): Point3 {
  const s = (1 - tension) * 0.5;
  const t2 = t * t;
  const t3 = t2 * t;
  const interp = (a: number, b: number, c: number, d: number) => {
    const m1 = (c - a) * (1 - tension) * 0.5;
    const m2 = (d - b) * (1 - tension) * 0.5;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    void s;
    return h00 * b + h10 * m1 + h01 * c + h11 * m2;
  };
  return {
    x: interp(p0.x, p1.x, p2.x, p3.x),
    y: interp(p0.y, p1.y, p2.y, p3.y),
    z: interp(p0.z, p1.z, p2.z, p3.z),
    width:
      p1.width !== undefined || p2.width !== undefined
        ? (p1.width ?? 0) * (1 - t) + (p2.width ?? 0) * t
        : undefined,
    height:
      p1.height !== undefined || p2.height !== undefined
        ? (p1.height ?? 0) * (1 - t) + (p2.height ?? 0) * t
        : undefined,
    chamberScale: (p1.chamberScale ?? 1) * (1 - t) + (p2.chamberScale ?? 1) * t,
  };
}

/**
 * Resamples spline by uniform arc length and builds rotation-minimizing parallel-transport frames.
 */
export function buildResampledTunnelFrames(
  path: SplinePath,
  stepMetres = 0.85
): TunnelFrameSample[] {
  const pts = path.points;
  if (pts.length < 2) return [];

  const tension = path.tension ?? 0.35;
  const denseRaw: Point3[] = [];
  const subPerSeg = 16;

  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < (i === pts.length - 2 ? subPerSeg + 1 : subPerSeg); s++) {
      denseRaw.push(catmullRomPoint(p0, p1, p2, p3, s / subPerSeg, tension));
    }
  }

  // Arc-length table
  const arc: number[] = [0];
  let totalLen = 0;
  for (let i = 1; i < denseRaw.length; i++) {
    totalLen += Math.hypot(
      denseRaw[i].x - denseRaw[i - 1].x,
      denseRaw[i].y - denseRaw[i - 1].y,
      denseRaw[i].z - denseRaw[i - 1].z
    );
    arc.push(totalLen);
  }
  if (totalLen < 0.2) return [];

  const sampleCount = Math.max(2, Math.ceil(totalLen / Math.max(0.25, stepMetres)) + 1);
  const resampled: Array<{ pos: Point3; arcDist: number; t: number }> = [];
  let cursor = 0;

  for (let k = 0; k < sampleCount; k++) {
    const t = k / (sampleCount - 1);
    const targetArc = t * totalLen;
    while (cursor < arc.length - 2 && arc[cursor + 1] < targetArc) cursor++;
    const segLen = Math.max(1e-6, arc[cursor + 1] - arc[cursor]);
    const localT = Math.max(0, Math.min(1, (targetArc - arc[cursor]) / segLen));
    const a = denseRaw[cursor];
    const b = denseRaw[cursor + 1];
    resampled.push({
      pos: {
        x: a.x + (b.x - a.x) * localT,
        y: a.y + (b.y - a.y) * localT,
        z: a.z + (b.z - a.z) * localT,
        width:
          a.width !== undefined || b.width !== undefined
            ? (a.width ?? path.width) * (1 - localT) + (b.width ?? path.width) * localT
            : undefined,
        height:
          a.height !== undefined || b.height !== undefined
            ? (a.height ?? path.height ?? path.width * 0.85) * (1 - localT) +
              (b.height ?? path.height ?? path.width * 0.85) * localT
            : undefined,
        chamberScale: (a.chamberScale ?? 1) * (1 - localT) + (b.chamberScale ?? 1) * localT,
      },
      arcDist: targetArc,
      t,
    });
  }

  // Parallel-transport stable frame
  const baseW = Math.max(1.2, path.width) * 0.5;
  const baseH = Math.max(1.2, path.height ?? path.width * 0.82) * 0.5;
  const rollRad = ((path.rollDeg ?? 0) * Math.PI) / 180;

  const frames: TunnelFrameSample[] = [];
  let prevTan: Point3 | null = null;
  let prevUp: Point3 = { x: 0, y: 1, z: 0 };

  for (let i = 0; i < resampled.length; i++) {
    const prev = resampled[Math.max(0, i - 1)].pos;
    const next = resampled[Math.min(resampled.length - 1, i + 1)].pos;
    const tan = norm3(next.x - prev.x, next.y - prev.y, next.z - prev.z);

    if (!prevTan) {
      const refUp = Math.abs(tan.y) > 0.9 ? { x: 0, y: 0, z: 1 } : { x: 0, y: 1, z: 0 };
      const r0 = norm3(
        cross3(tan, refUp).x,
        cross3(tan, refUp).y,
        cross3(tan, refUp).z
      );
      prevUp = norm3(cross3(r0, tan).x, cross3(r0, tan).y, cross3(r0, tan).z);
    } else {
      const dotUp = dot3(prevUp, tan);
      const proj = {
        x: prevUp.x - tan.x * dotUp,
        y: prevUp.y - tan.y * dotUp,
        z: prevUp.z - tan.z * dotUp,
      };
      const len = Math.hypot(proj.x, proj.y, proj.z);
      if (len > 1e-4) {
        prevUp = { x: proj.x / len, y: proj.y / len, z: proj.z / len };
      }
    }
    prevTan = tan;

    const baseRight = norm3(
      cross3(tan, prevUp).x,
      cross3(tan, prevUp).y,
      cross3(tan, prevUp).z
    );
    const cosR = Math.cos(rollRad);
    const sinR = Math.sin(rollRad);
    const right = {
      x: baseRight.x * cosR + prevUp.x * sinR,
      y: baseRight.y * cosR + prevUp.y * sinR,
      z: baseRight.z * cosR + prevUp.z * sinR,
    };
    const up = {
      x: prevUp.x * cosR - baseRight.x * sinR,
      y: prevUp.y * cosR - baseRight.y * sinR,
      z: prevUp.z * cosR - baseRight.z * sinR,
    };

    const p = resampled[i].pos;
    const portalBoost =
      (resampled[i].t < 0.08 || resampled[i].t > 0.92) && path.portalRadius
        ? 1 + (path.portalRadius - 1) * 0.35
        : 1;
    const chScale = (p.chamberScale ?? 1) * portalBoost;

    frames.push({
      position: p,
      tangent: tan,
      right,
      up,
      arcDist: resampled[i].arcDist,
      t: resampled[i].t,
      halfWidth: ((p.width ?? path.width) * 0.5) * chScale,
      halfHeight: ((p.height ?? baseH * 2) * 0.5) * chScale,
      chamberScale: chScale,
    });
  }
  void baseW;
  return frames;
}

/**
 * Evaluates 2D cross-section signed distance (negative inside void) in tunnel frame plane.
 */
export function evalTunnelCrossSectionSdf(
  localX: number,
  localY: number,
  halfW: number,
  halfH: number,
  shape: TunnelProfileShape = 'arched',
  roofCurvature = 0.75,
  floorFlatness = 0.65
): number {
  const rx = Math.max(0.4, halfW);
  const ry = Math.max(0.4, halfH);

  if (shape === 'circular') {
    const r = Math.max(rx, ry);
    return Math.hypot(localX, localY) - r;
  }

  if (shape === 'elliptical') {
    const nx = localX / rx;
    const ny = localY / ry;
    return (Math.hypot(nx, ny) - 1.0) * Math.min(rx, ry);
  }

  if (shape === 'rounded-box') {
    const corner = Math.min(rx, ry) * 0.35;
    const qx = Math.abs(localX) - (rx - corner);
    const qy = Math.abs(localY) - (ry - corner);
    return (
      Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
      Math.min(Math.max(qx, qy), 0) -
      corner
    );
  }

  // 'arched' (flat/slightly cupped floor + curved arch ceiling)
  const floorY = -ry * (0.55 + 0.35 * floorFlatness);
  if (localY < 0) {
    const qx = Math.abs(localX) - rx;
    const qy = floorY - localY;
    if (localY < floorY) {
      return Math.hypot(Math.max(qx, 0), qy);
    }
    return qx;
  }
  const archPow = 1.6 + roofCurvature * 1.1;
  const nx = Math.abs(localX) / rx;
  const ny = localY / ry;
  const distNorm = Math.pow(Math.pow(nx, archPow) + Math.pow(ny, archPow), 1 / archPow);
  return (distNorm - 1.0) * Math.min(rx, ry);
}

/**
 * Evaluates continuous swept-SDF void distance at world point (wx, wy, wz) for a Cave Tunnel path,
 * and subtracts it from solid SDF volume inside the dense SDF grid or chunked SDF store.
 * When openBoundaryAllowed is enabled (default), boundary voxels are carved flush to 0..nx-1 / ny-1 / nz-1
 * so exiting tunnels stay completely open without artificial boundary caps.
 */
export function applyCaveTunnelToDenseSdf(
  sdf: Float32Array,
  dims: readonly [number, number, number],
  origin: readonly [number, number, number],
  voxelSize: number,
  path: SplinePath
): TunnelGenerationReport {
  const frames = buildResampledTunnelFrames(path, Math.max(0.55, voxelSize * 0.75));
  if (frames.length < 2) {
    return {
      modifiedVoxels: 0,
      touchedChunkKeys: [],
      selfIntersectionCount: 0,
      resampledPoints: 0,
      intentionalBoundaryOpenings: [],
    };
  }

  const shape: TunnelProfileShape = path.profileShape ?? 'arched';
  const roofCurve = path.roofCurvature ?? 0.75;
  const floorFlat = path.floorFlatness ?? 0.65;
  const roughness = Math.max(0, Math.min(1, path.tunnelConfig?.smoothnessRoughness ?? 0.18));
  const openBoundaryAllowed = path.tunnelConfig?.openBoundaryAllowed ?? true;
  const [nx, ny, nz] = dims;
  const [ox, oy, oz] = origin;

  // Detect near self-intersections along non-adjacent samples
  let selfIntersectionCount = 0;
  for (let i = 0; i < frames.length; i++) {
    for (let j = i + 8; j < frames.length; j++) {
      const d = Math.hypot(
        frames[i].position.x - frames[j].position.x,
        frames[i].position.y - frames[j].position.y,
        frames[i].position.z - frames[j].position.z
      );
      if (d < (frames[i].halfWidth + frames[j].halfWidth) * 0.65) {
        selfIntersectionCount++;
      }
    }
  }

  // Tight AABB across all frames + boundary crossing detection
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  const openings = new Set<string>();
  const volMaxX = ox + (nx - 1) * voxelSize;
  const volMaxY = oy + (ny - 1) * voxelSize;
  const volMaxZ = oz + (nz - 1) * voxelSize;

  for (const f of frames) {
    const pad = Math.max(f.halfWidth, f.halfHeight) + 2.5;
    minX = Math.min(minX, f.position.x - pad);
    minY = Math.min(minY, f.position.y - pad);
    minZ = Math.min(minZ, f.position.z - pad);
    maxX = Math.max(maxX, f.position.x + pad);
    maxY = Math.max(maxY, f.position.y + pad);
    maxZ = Math.max(maxZ, f.position.z + pad);

    if (openBoundaryAllowed) {
      if (f.position.x - f.halfWidth <= ox + voxelSize * 0.5) openings.add('west');
      if (f.position.x + f.halfWidth >= volMaxX - voxelSize * 0.5) openings.add('east');
      if (f.position.z - f.halfWidth <= oz + voxelSize * 0.5) openings.add('north');
      if (f.position.z + f.halfWidth >= volMaxZ - voxelSize * 0.5) openings.add('south');
      if (f.position.y - f.halfHeight <= oy + voxelSize * 0.5) openings.add('bottom');
      if (f.position.y + f.halfHeight >= volMaxY - voxelSize * 0.5) openings.add('top');
    }
  }

  const edgeMargin = openBoundaryAllowed ? 0 : 1;
  const x0 = Math.max(edgeMargin, Math.floor((minX - ox) / voxelSize));
  const x1 = Math.min(nx - 1 - edgeMargin, Math.ceil((maxX - ox) / voxelSize));
  const y0 = Math.max(edgeMargin, Math.floor((minY - oy) / voxelSize));
  const y1 = Math.min(ny - 1 - edgeMargin, Math.ceil((maxY - oy) / voxelSize));
  const z0 = Math.max(edgeMargin, Math.floor((minZ - oz) / voxelSize));
  const z1 = Math.min(nz - 1 - edgeMargin, Math.ceil((maxZ - oz) / voxelSize));

  let modifiedVoxels = 0;
  const chunkKeys = new Set<string>();

  for (let z = z0; z <= z1; z++) {
    const wz = oz + z * voxelSize;
    for (let y = y0; y <= y1; y++) {
      const wy = oy + y * voxelSize;
      for (let x = x0; x <= x1; x++) {
        const wx = ox + x * voxelSize;

        let bestVoid = Infinity;
        for (let i = 0; i < frames.length; i++) {
          const f = frames[i];
          const dx = wx - f.position.x;
          const dy = wy - f.position.y;
          const dz = wz - f.position.z;
          const roughDist = dx * dx + dy * dy + dz * dz;
          const maxR = Math.max(f.halfWidth, f.halfHeight) + 2.5;
          if (roughDist > maxR * maxR) continue;

          const axial = dx * f.tangent.x + dy * f.tangent.y + dz * f.tangent.z;
          const lx = dx * f.right.x + dy * f.right.y + dz * f.right.z;
          const ly = dx * f.up.x + dy * f.up.y + dz * f.up.z;

          let csDist = evalTunnelCrossSectionSdf(
            lx,
            ly,
            f.halfWidth,
            f.halfHeight,
            shape,
            roofCurve,
            floorFlat
          );
          if (roughness > 1e-4) {
            const rockNoise = fbm2D(wx * 0.22 + wy * 0.13, wz * 0.22 - wy * 0.11, 5151, 3);
            csDist += rockNoise * roughness * Math.min(f.halfWidth, f.halfHeight) * 0.42;
          }

          // Leave open-boundary start/end ends uncapped in outward axial direction
          let cap = Math.abs(axial) - 0.85;
          if (openBoundaryAllowed) {
            if (i === 0 && axial < 0) cap = -0.85;
            else if (i === frames.length - 1 && axial > 0) cap = -0.85;
          }
          const segVoid = Math.max(csDist, cap);
          if (segVoid < bestVoid) bestVoid = segVoid;
        }

        if (bestVoid < 1.8) {
          const idx = (z * ny + y) * nx + x;
          const cur = sdf[idx];
          // Subtraction in solid SDF convention (negative=solid, positive=void):
          // voidSdf negative means inside empty tunnel -> push SDF positive
          const carved = -bestVoid;
          const next = Math.max(cur, carved);
          if (Math.abs(next - cur) > 1e-4) {
            sdf[idx] = next;
            modifiedVoxels++;
            chunkKeys.add(
              `${Math.floor(x / SDF_CHUNK_SIZE)},${Math.floor(y / SDF_CHUNK_SIZE)},${Math.floor(z / SDF_CHUNK_SIZE)}`
            );
          }
        }
      }
    }
  }

  return {
    modifiedVoxels,
    touchedChunkKeys: Array.from(chunkKeys),
    selfIntersectionCount,
    resampledPoints: frames.length,
    intentionalBoundaryOpenings: Array.from(openings),
  };
}

/**
 * Carves a Cave Tunnel directly into the sparse ChunkedSdfVolume across arbitrary world
 * coordinates (even outside dense SDF bounds), ensuring boundary-crossing tunnels never cap at chunk borders.
 */
export function applyCaveTunnelToChunkedVolume(
  volume: ChunkedSdfVolume,
  path: SplinePath
): TunnelGenerationReport {
  const vs = volume.voxelSize;
  const frames = buildResampledTunnelFrames(path, Math.max(0.55, vs * 0.75));
  if (frames.length < 2) {
    return {
      modifiedVoxels: 0,
      touchedChunkKeys: [],
      selfIntersectionCount: 0,
      resampledPoints: 0,
      intentionalBoundaryOpenings: [],
    };
  }

  const shape: TunnelProfileShape = path.profileShape ?? 'arched';
  const roofCurve = path.roofCurvature ?? 0.75;
  const floorFlat = path.floorFlatness ?? 0.65;
  const roughness = Math.max(0, Math.min(1, path.tunnelConfig?.smoothnessRoughness ?? 0.18));
  const openBoundaryAllowed = path.tunnelConfig?.openBoundaryAllowed ?? true;

  let modifiedVoxels = 0;
  const touched = new Set<string>();
  const openings = new Set<string>();

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (openBoundaryAllowed) {
      if (f.position.x - f.halfWidth <= -63) openings.add('west');
      if (f.position.x + f.halfWidth >= 63) openings.add('east');
      if (f.position.z - f.halfWidth <= -63) openings.add('north');
      if (f.position.z + f.halfWidth >= 63) openings.add('south');
    }

    const rPad = Math.max(f.halfWidth, f.halfHeight) + 2.0;
    const vx0 = Math.floor((f.position.x - rPad) / vs);
    const vx1 = Math.ceil((f.position.x + rPad) / vs);
    const vy0 = Math.floor((f.position.y - rPad) / vs);
    const vy1 = Math.ceil((f.position.y + rPad) / vs);
    const vz0 = Math.floor((f.position.z - rPad) / vs);
    const vz1 = Math.ceil((f.position.z + rPad) / vs);

    for (let vz = vz0; vz <= vz1; vz++) {
      const wz = vz * vs;
      for (let vy = vy0; vy <= vy1; vy++) {
        const wy = vy * vs;
        for (let vx = vx0; vx <= vx1; vx++) {
          const wx = vx * vs;
          const dx = wx - f.position.x;
          const dy = wy - f.position.y;
          const dz = wz - f.position.z;
          if (dx * dx + dy * dy + dz * dz > rPad * rPad) continue;

          const axial = dx * f.tangent.x + dy * f.tangent.y + dz * f.tangent.z;
          const lx = dx * f.right.x + dy * f.right.y + dz * f.right.z;
          const ly = dx * f.up.x + dy * f.up.y + dz * f.up.z;

          let csDist = evalTunnelCrossSectionSdf(
            lx,
            ly,
            f.halfWidth,
            f.halfHeight,
            shape,
            roofCurve,
            floorFlat
          );
          if (roughness > 1e-4) {
            csDist += fbm2D(wx * 0.22 + wy * 0.13, wz * 0.22 - wy * 0.11, 5151, 3) *
              roughness *
              Math.min(f.halfWidth, f.halfHeight) *
              0.42;
          }
          let cap = Math.abs(axial) - 0.85;
          if (openBoundaryAllowed) {
            if (i === 0 && axial < 0) cap = -0.85;
            else if (i === frames.length - 1 && axial > 0) cap = -0.85;
          }
          const segVoid = Math.max(csDist, cap);
          if (segVoid < 1.8) {
            const cur = volume.getVoxel(vx, vy, vz);
            const next = Math.max(cur, -segVoid);
            if (Math.abs(next - cur) > 1e-4) {
              volume.setVoxel(vx, vy, vz, next);
              modifiedVoxels++;
              touched.add(
                ChunkedSdfVolume.keyOf(
                  Math.floor(vx / SDF_CHUNK_SIZE),
                  Math.floor(vy / SDF_CHUNK_SIZE),
                  Math.floor(vz / SDF_CHUNK_SIZE)
                )
              );
            }
          }
        }
      }
    }
  }

  return {
    modifiedVoxels,
    touchedChunkKeys: Array.from(touched),
    selfIntersectionCount: 0,
    resampledPoints: frames.length,
    intentionalBoundaryOpenings: Array.from(openings),
  };
}
