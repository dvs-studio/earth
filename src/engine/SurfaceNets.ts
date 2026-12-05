export interface SurfaceNetsMeshData {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  triangleCount: number;
}

const CUBE_EDGES: ReadonlyArray<[number, number]> = [
  [0, 1],
  [2, 3],
  [4, 5],
  [6, 7],
  [0, 2],
  [1, 3],
  [4, 6],
  [5, 7],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];

const CORNER_OFFSETS: ReadonlyArray<[number, number, number]> = [
  [0, 0, 0],
  [1, 0, 0],
  [0, 1, 0],
  [1, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [0, 1, 1],
  [1, 1, 1],
];

/**
 * Deterministic Surface Nets volumetric mesher.
 * SDF sign convention (docs/ALGORITHMS.md §5):
 *   negative = inside solid
 *   positive = empty space
 *   zero     = surface
 */
export function buildSurfaceNetsMesh(
  sdf: Float32Array,
  dims: readonly [number, number, number],
  origin: readonly [number, number, number],
  voxelSize: number
): SurfaceNetsMeshData {
  const [nx, ny, nz] = dims;
  const cxMax = nx - 1;
  const cyMax = ny - 1;
  const czMax = nz - 1;

  const idx = (x: number, y: number, z: number) => (z * ny + y) * nx + x;
  const cellVertexMap = new Int32Array(cxMax * cyMax * czMax);
  cellVertexMap.fill(-1);

  const positionsList: number[] = [];
  const normalsList: number[] = [];

  const sampleGradient = (wx: number, wy: number, wz: number): [number, number, number] => {
    const gx = (wx - origin[0]) / voxelSize;
    const gy = (wy - origin[1]) / voxelSize;
    const gz = (wz - origin[2]) / voxelSize;
    const ix = Math.max(1, Math.min(nx - 2, Math.round(gx)));
    const iy = Math.max(1, Math.min(ny - 2, Math.round(gy)));
    const iz = Math.max(1, Math.min(nz - 2, Math.round(gz)));
    const dx = sdf[idx(ix + 1, iy, iz)] - sdf[idx(ix - 1, iy, iz)];
    const dy = sdf[idx(ix, iy + 1, iz)] - sdf[idx(ix, iy - 1, iz)];
    const dz = sdf[idx(ix, iy, iz + 1)] - sdf[idx(ix, iy, iz - 1)];
    const len = Math.hypot(dx, dy, dz) || 1;
    return [dx / len, dy / len, dz / len];
  };

  const corners = new Float32Array(8);

  for (let z = 0; z < czMax; z++) {
    for (let y = 0; y < cyMax; y++) {
      for (let x = 0; x < cxMax; x++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const [ox, oy, oz] = CORNER_OFFSETS[c];
          const val = sdf[idx(x + ox, y + oy, z + oz)];
          corners[c] = val;
          if (val < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;

        let sumX = 0;
        let sumY = 0;
        let sumZ = 0;
        let crossings = 0;

        for (let e = 0; e < 12; e++) {
          const [a, b] = CUBE_EDGES[e];
          const va = corners[a];
          const vb = corners[b];
          if ((va < 0) === (vb < 0)) continue;
          const denom = va - vb;
          const t = Math.abs(denom) > 1e-6 ? va / denom : 0.5;
          const clampedT = Math.max(0.02, Math.min(0.98, t));
          const ca = CORNER_OFFSETS[a];
          const cb = CORNER_OFFSETS[b];
          sumX += ca[0] + (cb[0] - ca[0]) * clampedT;
          sumY += ca[1] + (cb[1] - ca[1]) * clampedT;
          sumZ += ca[2] + (cb[2] - ca[2]) * clampedT;
          crossings++;
        }

        if (crossings === 0) continue;

        const vx = origin[0] + (x + sumX / crossings) * voxelSize;
        const vy = origin[1] + (y + sumY / crossings) * voxelSize;
        const vz = origin[2] + (z + sumZ / crossings) * voxelSize;
        const [gnx, gny, gnz] = sampleGradient(vx, vy, vz);

        const vertIndex = positionsList.length / 3;
        cellVertexMap[(z * cyMax + y) * cxMax + x] = vertIndex;
        positionsList.push(vx, vy, vz);
        normalsList.push(gnx, gny, gnz);
      }
    }
  }

  const indicesList: number[] = [];
  const cellId = (x: number, y: number, z: number) => (z * cyMax + y) * cxMax + x;

  const pushQuad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) {
      indicesList.push(a, b, c, a, c, d);
    } else {
      indicesList.push(a, c, b, a, d, c);
    }
  };

  for (let z = 1; z < czMax; z++) {
    for (let y = 1; y < cyMax; y++) {
      for (let x = 1; x < cxMax; x++) {
        const v0 = sdf[idx(x, y, z)];
        const s0 = v0 < 0;

        // X-aligned edge (x,y,z) -> (x+1,y,z) shared by 4 cells in YZ
        if (x < cxMax) {
          const s1 = sdf[idx(x + 1, y, z)] < 0;
          if (s0 !== s1) {
            const c0 = cellVertexMap[cellId(x, y - 1, z - 1)];
            const c1 = cellVertexMap[cellId(x, y, z - 1)];
            const c2 = cellVertexMap[cellId(x, y, z)];
            const c3 = cellVertexMap[cellId(x, y - 1, z)];
            pushQuad(c0, c1, c2, c3, s0);
          }
        }

        // Y-aligned edge (x,y,z) -> (x,y+1,z) shared by 4 cells in XZ
        if (y < cyMax) {
          const s1 = sdf[idx(x, y + 1, z)] < 0;
          if (s0 !== s1) {
            const c0 = cellVertexMap[cellId(x - 1, y, z - 1)];
            const c1 = cellVertexMap[cellId(x - 1, y, z)];
            const c2 = cellVertexMap[cellId(x, y, z)];
            const c3 = cellVertexMap[cellId(x, y, z - 1)];
            pushQuad(c0, c1, c2, c3, s0);
          }
        }

        // Z-aligned edge (x,y,z) -> (x,y,z+1) shared by 4 cells in XY
        if (z < czMax) {
          const s1 = sdf[idx(x, y, z + 1)] < 0;
          if (s0 !== s1) {
            const c0 = cellVertexMap[cellId(x - 1, y - 1, z)];
            const c1 = cellVertexMap[cellId(x, y - 1, z)];
            const c2 = cellVertexMap[cellId(x, y, z)];
            const c3 = cellVertexMap[cellId(x - 1, y, z)];
            pushQuad(c0, c1, c2, c3, s0);
          }
        }
      }
    }
  }

  return {
    positions: new Float32Array(positionsList),
    normals: new Float32Array(normalsList),
    indices: new Uint32Array(indicesList),
    triangleCount: indicesList.length / 3,
  };
}
