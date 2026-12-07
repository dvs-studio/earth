import { fbm2D } from './noise';
import { TextureMixerLayer } from './types';

export function createDefaultMixerLayers(): TextureMixerLayer[] {
  return [
    {
      id: 'mix-grass',
      name: 'Alpine Meadow',
      enabled: true,
      solo: false,
      locked: false,
      materialId: 'moss-lichen',
      worldScale: 0.08,
      triplanarSharpness: 4.0,
      opacity: 1.0,
      maskSource: 'weight-channel',
      weightChannel: 0,
      blendMode: 'normal',
      heightInfluence: 0.35,
      randomAmount: 0.25,
      offsetX: 0,
      offsetY: 0,
      rotationDeg: 0,
      scaleVar: 0.15,
      colorVar: 0.12,
      seed: 101,
      seedLocked: false,
    },
    {
      id: 'mix-rock',
      name: 'Alpine Limestone',
      enabled: true,
      solo: false,
      locked: false,
      materialId: 'alpine-rock',
      worldScale: 0.07,
      triplanarSharpness: 5.0,
      opacity: 1.0,
      maskSource: 'weight-channel',
      weightChannel: 1,
      blendMode: 'height-biased',
      heightInfluence: 0.6,
      randomAmount: 0.3,
      offsetX: 0,
      offsetY: 0,
      rotationDeg: 0,
      scaleVar: 0.18,
      colorVar: 0.14,
      seed: 202,
      seedLocked: false,
    },
    {
      id: 'mix-sand',
      name: 'Sandstone Sediment',
      enabled: true,
      solo: false,
      locked: false,
      materialId: 'sandstone',
      worldScale: 0.09,
      triplanarSharpness: 3.5,
      opacity: 1.0,
      maskSource: 'weight-channel',
      weightChannel: 2,
      blendMode: 'normal',
      heightInfluence: 0.25,
      randomAmount: 0.2,
      offsetX: 0,
      offsetY: 0,
      rotationDeg: 0,
      scaleVar: 0.12,
      colorVar: 0.1,
      seed: 303,
      seedLocked: false,
    },
    {
      id: 'mix-snow',
      name: 'Feldspar Granite / Snow',
      enabled: true,
      solo: false,
      locked: false,
      materialId: 'granite',
      worldScale: 0.075,
      triplanarSharpness: 4.5,
      opacity: 1.0,
      maskSource: 'weight-channel',
      weightChannel: 3,
      blendMode: 'height-biased',
      heightInfluence: 0.45,
      randomAmount: 0.22,
      offsetX: 0,
      offsetY: 0,
      rotationDeg: 0,
      scaleVar: 0.14,
      colorVar: 0.1,
      seed: 404,
      seedLocked: false,
    },
  ];
}

export interface MixerEvalInput {
  wx: number;
  wy: number;
  wz: number;
  slopeNorm: number;
  weights: readonly [number, number, number, number];
}

export interface MixerSampleColor {
  r: number;
  g: number;
  b: number;
}

function cellHash2(ix: number, iz: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Deterministic spatial cell coordinate transform for anti-tiling randomisation
 * (offset, rotation, scale variance) matching shader & C++ reference.
 */
export function computeRandomizedSampleCoords(
  wx: number,
  wz: number,
  layer: TextureMixerLayer
): { u: number; v: number; colorTint: number } {
  const scale = Math.max(0.005, layer.worldScale);
  const offX = layer.offsetX ?? 0;
  const offY = layer.offsetY ?? 0;
  const rotRad = ((layer.rotationDeg ?? 0) * Math.PI) / 180;
  const sx = (wx + offX) * scale;
  const sz = (wz + offY) * scale;
  const rx = sx * Math.cos(rotRad) - sz * Math.sin(rotRad);
  const rz = sx * Math.sin(rotRad) + sz * Math.cos(rotRad);

  const amt = Math.max(0, Math.min(1, layer.randomAmount));
  if (amt <= 1e-4) {
    return { u: rx, v: rz, colorTint: 1 };
  }

  const cellX = Math.floor(rx);
  const cellZ = Math.floor(rz);
  const h0 = cellHash2(cellX, cellZ, layer.seed);
  const h1 = cellHash2(cellX + 1, cellZ, layer.seed + 17);
  const h2 = cellHash2(cellX, cellZ + 1, layer.seed + 31);
  const h3 = cellHash2(cellX + 1, cellZ + 1, layer.seed + 53);
  const fx = rx - cellX;
  const fz = rz - cellZ;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const cellRand =
    (h0 * (1 - ux) + h1 * ux) * (1 - uz) + (h2 * (1 - ux) + h3 * ux) * uz;

  const scaleVar = (layer.scaleVar ?? 0.15) * amt;
  const colorVar = (layer.colorVar ?? 0.12) * amt;
  const localScale = 1 + (cellRand - 0.5) * 2 * scaleVar;
  const macroNoise = fbm2D(wx * scale * 0.75, wz * scale * 0.75, layer.seed, 2);
  const colorTint = Math.max(0.65, Math.min(1.35, 1 + macroNoise * (0.25 * amt + colorVar)));

  return {
    u: rx * localScale + (h0 - 0.5) * amt * 0.35,
    v: rz * localScale + (h1 - 0.5) * amt * 0.35,
    colorTint,
  };
}

/**
 * Deterministic CPU reference for the layered Texture Mixer (docs/TEXTURE_LIBRARY_AND_MIXER.md).
 * Used for parity checks against the GPU triplanar shader, Composite Material Bake, and C++ HLSL pipeline.
 */
export function evaluateCpuTextureMixer(
  layers: TextureMixerLayer[],
  input: MixerEvalInput,
  materialColors: Record<string, MixerSampleColor>
): MixerSampleColor {
  const anySolo = layers.some((l) => l.solo && l.enabled);
  const active = layers.filter((l) => l.enabled && (!anySolo || l.solo));

  if (active.length === 0) {
    return { r: 0.5, g: 0.5, b: 0.5 };
  }

  let accR = 0;
  let accG = 0;
  let accB = 0;
  let totalW = 0;

  for (const layer of active) {
    let maskVal = 1;
    if (layer.maskSource === 'weight-channel') {
      maskVal = input.weights[layer.weightChannel] ?? 0;
    } else if (layer.maskSource === 'slope') {
      maskVal = Math.max(0, Math.min(1, input.slopeNorm * 2.2));
    } else if (layer.maskSource === 'height') {
      maskVal = Math.max(0, Math.min(1, (input.wy + 2) / 22));
    } else if (layer.maskSource === 'noise') {
      maskVal = fbm2D(input.wx * 0.05, input.wz * 0.05, layer.seed, 3) * 0.5 + 0.5;
    }

    const { colorTint } = computeRandomizedSampleCoords(input.wx, input.wz, layer);

    const baseCol = materialColors[layer.materialId] ?? { r: 0.45, g: 0.45, b: 0.45 };
    const sr = Math.max(0, Math.min(1, baseCol.r * colorTint));
    const sg = Math.max(0, Math.min(1, baseCol.g * colorTint));
    const sb = Math.max(0, Math.min(1, baseCol.b * colorTint));

    const effectiveW = Math.max(0, maskVal * layer.opacity);
    if (layer.blendMode === 'multiply' && totalW > 0) {
      accR = accR * (1 - effectiveW) + accR * sr * effectiveW;
      accG = accG * (1 - effectiveW) + accG * sg * effectiveW;
      accB = accB * (1 - effectiveW) + accB * sb * effectiveW;
    } else if (layer.blendMode === 'add-clamped') {
      accR = Math.min(1, accR + sr * effectiveW);
      accG = Math.min(1, accG + sg * effectiveW);
      accB = Math.min(1, accB + sb * effectiveW);
      totalW = Math.max(totalW, 1);
    } else {
      const bias =
        layer.blendMode === 'height-biased' ? 1 + layer.heightInfluence * 0.45 : 1;
      const w = effectiveW * bias;
      accR += sr * w;
      accG += sg * w;
      accB += sb * w;
      totalW += w;
    }
  }

  if (totalW <= 1e-5) return { r: 0.45, g: 0.45, b: 0.45 };
  return {
    r: Math.max(0, Math.min(1, accR / totalW)),
    g: Math.max(0, Math.min(1, accG / totalW)),
    b: Math.max(0, Math.min(1, accB / totalW)),
  };
}

export interface CompositeBakeResult {
  resolution: number;
  albedoRgba: Uint8ClampedArray;
  roughnessGray: Uint8ClampedArray;
  normalRgba: Uint8ClampedArray;
  aoGray: Uint8ClampedArray;
  heightFloat: Float32Array;
  metadata: {
    resolution: number;
    layerCount: number;
    normalConvention: '+Y OpenGL tangent-space';
    generatedAt: string;
    preservesSourceLayers: true;
  };
}

export const DEFAULT_MATERIAL_PALETTE: Record<string, MixerSampleColor> = {
  'moss-lichen': { r: 0.22, g: 0.42, b: 0.18 },
  'meadow-turf': { r: 0.26, g: 0.46, b: 0.21 },
  'alpine-rock': { r: 0.41, g: 0.42, b: 0.44 },
  sandstone: { r: 0.72, g: 0.61, b: 0.44 },
  granite: { r: 0.84, g: 0.87, b: 0.91 },
  basalt: { r: 0.25, g: 0.26, b: 0.28 },
  'mud-soil': { r: 0.34, g: 0.25, b: 0.17 },
  cobble: { r: 0.48, g: 0.46, b: 0.43 },
};

/**
 * Deterministic CPU Composite Material Bake (DBG-0005).
 * Produces albedo, roughness, tangent normal, AO, and normalized height maps without mutating source layers.
 */
export function bakeCompositeMixerMaps(
  layers: TextureMixerLayer[],
  sampleTerrainAt: (u: number, v: number) => {
    wx: number;
    wy: number;
    wz: number;
    slopeNorm: number;
    weights: readonly [number, number, number, number];
  },
  resolution = 256,
  palette: Record<string, MixerSampleColor> = DEFAULT_MATERIAL_PALETTE
): CompositeBakeResult {
  const res = Math.max(32, Math.min(1024, resolution));
  const pixelCount = res * res;
  const albedoRgba = new Uint8ClampedArray(pixelCount * 4);
  const roughnessGray = new Uint8ClampedArray(pixelCount);
  const normalRgba = new Uint8ClampedArray(pixelCount * 4);
  const aoGray = new Uint8ClampedArray(pixelCount);
  const heightFloat = new Float32Array(pixelCount);

  let minY = Infinity;
  let maxY = -Infinity;

  for (let py = 0; py < res; py++) {
    const v = py / Math.max(1, res - 1);
    for (let px = 0; px < res; px++) {
      const u = px / Math.max(1, res - 1);
      const sample = sampleTerrainAt(u, v);
      const rgb = evaluateCpuTextureMixer(layers, sample, palette);
      const idx = py * res + px;
      const p4 = idx * 4;

      albedoRgba[p4] = Math.round(rgb.r * 255);
      albedoRgba[p4 + 1] = Math.round(rgb.g * 255);
      albedoRgba[p4 + 2] = Math.round(rgb.b * 255);
      albedoRgba[p4 + 3] = 255;

      const lum = 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;
      const rough = Math.max(0.15, Math.min(0.96, 0.92 - lum * 0.34 + sample.slopeNorm * 0.12));
      roughnessGray[idx] = Math.round(rough * 255);

      const ao = Math.max(0.35, Math.min(1.0, 0.96 - sample.slopeNorm * 0.28));
      aoGray[idx] = Math.round(ao * 255);

      heightFloat[idx] = sample.wy;
      if (sample.wy < minY) minY = sample.wy;
      if (sample.wy > maxY) maxY = sample.wy;
    }
  }

  const hRange = Math.max(1e-4, maxY - minY);
  for (let i = 0; i < pixelCount; i++) {
    heightFloat[i] = (heightFloat[i] - minY) / hRange;
  }

  for (let py = 0; py < res; py++) {
    const ym = Math.max(0, py - 1);
    const yp = Math.min(res - 1, py + 1);
    for (let px = 0; px < res; px++) {
      const xm = Math.max(0, px - 1);
      const xp = Math.min(res - 1, px + 1);
      const hL = heightFloat[py * res + xm];
      const hR = heightFloat[py * res + xp];
      const hD = heightFloat[ym * res + px];
      const hU = heightFloat[yp * res + px];
      const dx = (hR - hL) * 4.0;
      const dy = (hU - hD) * 4.0;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      const p4 = (py * res + px) * 4;
      normalRgba[p4] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      normalRgba[p4 + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      normalRgba[p4 + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      normalRgba[p4 + 3] = 255;
    }
  }

  return {
    resolution: res,
    albedoRgba,
    roughnessGray,
    normalRgba,
    aoGray,
    heightFloat,
    metadata: {
      resolution: res,
      layerCount: layers.length,
      normalConvention: '+Y OpenGL tangent-space',
      generatedAt: new Date().toISOString(),
      preservesSourceLayers: true,
    },
  };
}
