import { fbm2D } from './noise';
import {
  CaveColourLayer,
  CaveDocumentData,
  CaveSandToClaySettings,
  CaveSurfaceAssignment,
  CaveSurfaceClass,
  CaveTemplateKind,
  CaveVoxelPreset,
  Point3,
  SplinePath,
} from './types';

export function encodeUint8Base64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function decodeUint8Base64(b64: string, expectedLen: number): Uint8Array {
  if (!b64) return new Uint8Array(expectedLen);
  const binary = atob(b64);
  const out = new Uint8Array(expectedLen);
  const len = Math.min(expectedLen, binary.length);
  for (let i = 0; i < len; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function encodeFloat32Base64(arr: Float32Array): string {
  const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  return encodeUint8Base64(bytes);
}

export function decodeFloat32Base64(b64: string, expectedCount: number): Float32Array {
  if (!b64) return new Float32Array(expectedCount);
  const bytes = decodeUint8Base64(b64, expectedCount * 4);
  return new Float32Array(bytes.buffer, 0, expectedCount);
}

export const DEFAULT_CAVE_SURFACE_ASSIGNMENTS: readonly CaveSurfaceAssignment[] = [
  {
    surfaceClass: 'floor',
    label: 'Cave Floor',
    enabled: true,
    materialId: 'cobble',
    secondaryMaterialId: 'mud-soil',
    secondaryBlend: 0.25,
    worldScale: 0.14,
    randomAmount: 0.25,
  },
  {
    surfaceClass: 'side-wall',
    label: 'Side Wall',
    enabled: true,
    materialId: 'alpine-rock',
    secondaryMaterialId: 'basalt',
    secondaryBlend: 0.3,
    worldScale: 0.12,
    randomAmount: 0.3,
  },
  {
    surfaceClass: 'ceiling',
    label: 'Ceiling / Roof',
    enabled: true,
    materialId: 'basalt',
    secondaryMaterialId: 'alpine-rock',
    secondaryBlend: 0.2,
    worldScale: 0.11,
    randomAmount: 0.32,
  },
  {
    surfaceClass: 'overhang-underside',
    label: 'Overhang Underside',
    enabled: true,
    materialId: 'sandstone',
    secondaryMaterialId: 'basalt',
    secondaryBlend: 0.35,
    worldScale: 0.13,
    randomAmount: 0.28,
  },
  {
    surfaceClass: 'entrance-rim',
    label: 'Entrance / Rim',
    enabled: true,
    materialId: 'moss-lichen',
    secondaryMaterialId: 'alpine-rock',
    secondaryBlend: 0.45,
    worldScale: 0.12,
    randomAmount: 0.3,
  },
  {
    surfaceClass: 'tunnel-interior',
    label: 'Tunnel Interior',
    enabled: true,
    materialId: 'granite',
    secondaryMaterialId: 'cobble',
    secondaryBlend: 0.25,
    worldScale: 0.14,
    randomAmount: 0.25,
  },
  {
    surfaceClass: 'exterior',
    label: 'Exterior Rock',
    enabled: true,
    materialId: 'alpine-rock',
    secondaryMaterialId: 'moss-lichen',
    secondaryBlend: 0.2,
    worldScale: 0.1,
    randomAmount: 0.22,
  },
];

export interface NewCaveOptions {
  name: string;
  template: CaveTemplateKind;
  voxelPreset: CaveVoxelPreset;
  boundsRadius: number;
  entranceCount: number;
  seed: number;
  floorMaterialId?: string;
  wallMaterialId?: string;
  ceilingMaterialId?: string;
}

export function createNewCaveDocument(opts: NewCaveOptions): CaveDocumentData {
  const texSize = 64; // fast deterministic 64x64 cave paint & displacement buffer
  const emptyColour = new Uint8Array(texSize * texSize * 4); // zero alpha reveals Sand-to-Clay
  const emptyDisp = new Float32Array(texSize * texSize);

  const assignments: CaveSurfaceAssignment[] = DEFAULT_CAVE_SURFACE_ASSIGNMENTS.map((a) => {
    const copy = { ...a };
    if (a.surfaceClass === 'floor' && opts.floorMaterialId) copy.materialId = opts.floorMaterialId;
    if (a.surfaceClass === 'side-wall' && opts.wallMaterialId) copy.materialId = opts.wallMaterialId;
    if (a.surfaceClass === 'ceiling' && opts.ceilingMaterialId) copy.materialId = opts.ceilingMaterialId;
    return copy;
  });

  return {
    id: `cave-${opts.seed}`,
    name: opts.name.trim() || 'Cavern System',
    template: opts.template,
    voxelPreset: opts.voxelPreset,
    boundsRadius: opts.boundsRadius,
    entranceCount: opts.entranceCount,
    seed: opts.seed,
    seedLocked: false,
    mixerEnabled: true, // Material Mixer enabled by default (docs/CAVE_AND_TUNNEL_WORKFLOW.md §3)
    textureSize: texSize,
    surfaceAssignments: assignments,
    substrateMode: 'sand-to-clay',
    sandToClay: {
      mixAmount: 0.5,
      randomAmount: 0.4,
      seed: opts.seed,
      seedLocked: false,
      scale: 4.5,
    },
    colourLayers: [
      {
        id: 'cave-col-1',
        name: 'Surface Tint 1',
        visible: true,
        opacity: 1.0,
        blendMode: 'normal',
        rgbaBase64: encodeUint8Base64(emptyColour),
      },
    ],
    activeColourLayerId: 'cave-col-1',
    displacementDetail: {
      visible: false, // Starts hidden by default (§6)
      strength: 0.45,
      sdfHeightContribution: 0.65,
      detailContribution: 0.45,
      dataBase64: encodeFloat32Base64(emptyDisp),
    },
    activePaintColor: '#5c4d3c',
    pickedSurfaceOverride: null,
  };
}

/**
 * Classifies a 3D cave surface point into one of the 7 semantic classes (§4).
 * Distinguishes overhang undersides from ordinary floors/top exterior rock by probing solid above +y.
 */
export function classifyCaveSurfacePoint(
  pos: Point3,
  normal: Point3,
  sampleSdfAt: (wx: number, wy: number, wz: number) => number,
  tunnelPaths: SplinePath[] = [],
  entranceCenters: Point3[] = []
): CaveSurfaceClass {
  for (const ent of entranceCenters) {
    if (Math.hypot(pos.x - ent.x, pos.y - ent.y, pos.z - ent.z) < 4.5) {
      return 'entrance-rim';
    }
  }

  for (const tp of tunnelPaths) {
    if (tp.kind !== 'cave-tunnel') continue;
    for (const pt of tp.points) {
      if (Math.hypot(pos.x - pt.x, pos.y - pt.y, pos.z - pt.z) < Math.max(2.5, tp.width * 0.85)) {
        if (normal.y < -0.35) return 'ceiling';
        if (normal.y > 0.55) return 'floor';
        return 'tunnel-interior';
      }
    }
  }

  // Overhang underside check: downward-facing normal (-y) with solid material above
  if (normal.y <= -0.35) {
    const aboveSdf = sampleSdfAt(pos.x, pos.y + 1.5, pos.z);
    if (aboveSdf < -0.1) {
      return Math.abs(pos.y) > 7 ? 'overhang-underside' : 'ceiling';
    }
    return 'overhang-underside';
  }

  // Downward-sloped overhang check even near horizontal normal if solid above & void below
  if (normal.y < 0.25) {
    const aboveSdf = sampleSdfAt(pos.x, pos.y + 1.6, pos.z);
    const belowSdf = sampleSdfAt(pos.x, pos.y - 1.6, pos.z);
    if (aboveSdf < -0.2 && belowSdf > 0.2 && normal.y < -0.05) {
      return 'overhang-underside';
    }
    return 'side-wall';
  }

  // Upward-facing surface: check whether inside cave (solid high above) or exterior roof
  const skyProbe = sampleSdfAt(pos.x, pos.y + 5.0, pos.z);
  const higherProbe = sampleSdfAt(pos.x, pos.y + 8.0, pos.z);
  if (skyProbe < -0.15 || higherProbe < -0.15) {
    return 'floor';
  }
  return 'exterior';
}

export const PURE_SAND_RGB = { r: 214, g: 192, b: 148 };
export const PURE_CLAY_RGB = { r: 158, g: 92, b: 62 };

/**
 * Procedural Sand-to-Clay substrate (§5).
 * Exact endpoints: mixAmount === 0 -> pure sand, mixAmount === 1 -> pure clay.
 */
export function evaluateSandToClaySubstrate(
  u: number,
  v: number,
  settings: CaveSandToClaySettings
): { r: number; g: number; b: number; clayFactor: number } {
  const mix = Math.max(0, Math.min(1, settings.mixAmount));
  let factor = mix;
  if (mix > 0.0 && mix < 1.0 && settings.randomAmount > 0) {
    const cloud = fbm2D(u * settings.scale, v * settings.scale, settings.seed, 3) * 0.5 + 0.5;
    const biased = mix + (cloud - 0.5) * settings.randomAmount * 1.15;
    factor = Math.max(0, Math.min(1, biased));
  }
  return {
    r: Math.round(PURE_SAND_RGB.r + (PURE_CLAY_RGB.r - PURE_SAND_RGB.r) * factor),
    g: Math.round(PURE_SAND_RGB.g + (PURE_CLAY_RGB.g - PURE_SAND_RGB.g) * factor),
    b: Math.round(PURE_SAND_RGB.b + (PURE_CLAY_RGB.b - PURE_SAND_RGB.b) * factor),
    clayFactor: factor,
  };
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [92, 77, 60];
  const n = parseInt(clean, 16);
  if (!Number.isFinite(n)) return [92, 77, 60];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function applyCaveColourPaintStamp(
  cave: CaveDocumentData,
  u: number,
  v: number,
  radiusNorm: number,
  strength: number,
  erase: boolean
): CaveDocumentData {
  const size = cave.textureSize;
  const layerIdx = cave.colourLayers.findIndex((l) => l.id === cave.activeColourLayerId);
  if (layerIdx < 0) return cave;

  const target = cave.colourLayers[layerIdx];
  const buf = decodeUint8Base64(target.rgbaBase64, size * size * 4);
  const [cr, cg, cb] = hexToRgb(cave.activePaintColor);
  const cx = u * (size - 1);
  const cy = v * (size - 1);
  const rPx = Math.max(1.5, radiusNorm * size);

  const x0 = Math.max(0, Math.floor(cx - rPx));
  const x1 = Math.min(size - 1, Math.ceil(cx + rPx));
  const y0 = Math.max(0, Math.floor(cy - rPx));
  const y1 = Math.min(size - 1, Math.ceil(cy + rPx));

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dist = Math.hypot(px - cx, py - cy);
      if (dist > rPx) continue;
      const t = dist / rPx;
      const falloff = 1 - t * t * (3 - 2 * t);
      const p4 = (py * size + px) * 4;
      const alphaDelta = falloff * strength * 220;

      if (erase) {
        buf[p4 + 3] = Math.max(0, Math.round(buf[p4 + 3] - alphaDelta));
      } else {
        const prevA = buf[p4 + 3] / 255;
        const addA = Math.min(1, falloff * strength * 0.85);
        const nextA = Math.min(1, prevA + addA * (1 - prevA * 0.5));
        const mixT = addA / Math.max(0.01, prevA + addA);
        buf[p4] = Math.round(buf[p4] * (1 - mixT) + cr * mixT);
        buf[p4 + 1] = Math.round(buf[p4 + 1] * (1 - mixT) + cg * mixT);
        buf[p4 + 2] = Math.round(buf[p4 + 2] * (1 - mixT) + cb * mixT);
        buf[p4 + 3] = Math.round(nextA * 255);
      }
    }
  }

  const nextLayers = [...cave.colourLayers];
  nextLayers[layerIdx] = { ...target, rgbaBase64: encodeUint8Base64(buf) };
  return { ...cave, colourLayers: nextLayers };
}

export function applyCaveDisplacementStamp(
  cave: CaveDocumentData,
  u: number,
  v: number,
  radiusNorm: number,
  strength: number,
  reduce: boolean
): CaveDocumentData {
  const size = cave.textureSize;
  const arr = decodeFloat32Base64(cave.displacementDetail.dataBase64, size * size);
  const cx = u * (size - 1);
  const cy = v * (size - 1);
  const rPx = Math.max(1.5, radiusNorm * size);

  const x0 = Math.max(0, Math.floor(cx - rPx));
  const x1 = Math.min(size - 1, Math.ceil(cx + rPx));
  const y0 = Math.max(0, Math.floor(cy - rPx));
  const y1 = Math.min(size - 1, Math.ceil(cy + rPx));

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dist = Math.hypot(px - cx, py - cy);
      if (dist > rPx) continue;
      const t = dist / rPx;
      const falloff = 1 - t * t * (3 - 2 * t);
      const idx = py * size + px;
      const step = falloff * strength * cave.displacementDetail.strength * 0.45;
      arr[idx] = Math.max(-1, Math.min(1, arr[idx] + (reduce ? -step : step)));
    }
  }

  return {
    ...cave,
    displacementDetail: {
      ...cave.displacementDetail,
      dataBase64: encodeFloat32Base64(arr),
    },
  };
}

/**
 * Merges visible colour layers while guaranteeing cave Material Mixer, Sand-to-Clay,
 * and Displacement Detail layer remain completely untouched (§5).
 */
export function mergeVisibleCaveColourLayers(cave: CaveDocumentData): CaveDocumentData {
  const size = cave.textureSize;
  const visible = cave.colourLayers.filter((l) => l.visible);
  if (visible.length < 2) return cave;

  const out = new Uint8Array(size * size * 4);
  for (const layer of visible) {
    const src = decodeUint8Base64(layer.rgbaBase64, size * size * 4);
    for (let i = 0; i < size * size; i++) {
      const p = i * 4;
      const sa = (src[p + 3] / 255) * layer.opacity;
      if (sa <= 1e-4) continue;
      const da = out[p + 3] / 255;
      const nextA = sa + da * (1 - sa);
      if (nextA > 1e-4) {
        const sr = layer.blendMode === 'multiply' && da > 0 ? (out[p] * src[p]) / 255 : src[p];
        const sg = layer.blendMode === 'multiply' && da > 0 ? (out[p + 1] * src[p + 1]) / 255 : src[p + 1];
        const sb = layer.blendMode === 'multiply' && da > 0 ? (out[p + 2] * src[p + 2]) / 255 : src[p + 2];
        out[p] = Math.round((sr * sa + out[p] * da * (1 - sa)) / nextA);
        out[p + 1] = Math.round((sg * sa + out[p + 1] * da * (1 - sa)) / nextA);
        out[p + 2] = Math.round((sb * sa + out[p + 2] * da * (1 - sa)) / nextA);
        out[p + 3] = Math.round(nextA * 255);
      }
    }
  }

  const hidden = cave.colourLayers.filter((l) => !l.visible);
  const mergedLayer: CaveColourLayer = {
    id: `cave-merged-${Date.now()}`,
    name: 'Merged Colour',
    visible: true,
    opacity: 1,
    blendMode: 'normal',
    rgbaBase64: encodeUint8Base64(out),
  };

  return {
    ...cave,
    colourLayers: [...hidden, mergedLayer],
    activeColourLayerId: mergedLayer.id,
  };
}

export interface CaveDerivedMapsResult {
  size: number;
  albedoRgba: Uint8ClampedArray;
  sdfInfluenceGray: Uint8ClampedArray;
  detailInfluenceGray: Uint8ClampedArray;
  combinedHeightGray: Uint8ClampedArray;
  normalRgba: Uint8ClampedArray;
  roughnessGray: Uint8ClampedArray;
  specularGray: Uint8ClampedArray;
  metallicGray: Uint8ClampedArray;
  packedOrmRgba: Uint8ClampedArray;
  metadata: {
    size: number;
    caveId: string;
    seed: number;
    sdfHeightContribution: number;
    detailContribution: number;
    normalConvention: '+Y OpenGL tangent-space';
    derivedEstimateDisclaimer: string;
  };
}

/**
 * Derives live preview & bake maps from cave colour layers over Sand-to-Clay,
 * strongest SDF height influence, and scalar displacement detail (§7).
 */
export function deriveCaveExportMaps(
  cave: CaveDocumentData,
  sdf: Float32Array,
  sdfDims: readonly [number, number, number]
): CaveDerivedMapsResult {
  const size = cave.textureSize;
  const count = size * size;
  const albedoRgba = new Uint8ClampedArray(count * 4);
  const sdfInfluenceGray = new Uint8ClampedArray(count);
  const detailInfluenceGray = new Uint8ClampedArray(count);
  const combinedHeightGray = new Uint8ClampedArray(count);
  const normalRgba = new Uint8ClampedArray(count * 4);
  const roughnessGray = new Uint8ClampedArray(count);
  const specularGray = new Uint8ClampedArray(count);
  const metallicGray = new Uint8ClampedArray(count);
  const packedOrmRgba = new Uint8ClampedArray(count * 4);

  const visibleLayers = cave.colourLayers.filter((l) => l.visible);
  const decodedLayers = visibleLayers.map((l) => ({
    layer: l,
    rgba: decodeUint8Base64(l.rgbaBase64, count * 4),
  }));
  const dispArr = decodeFloat32Base64(cave.displacementDetail.dataBase64, count);
  const [sx, sy, sz] = sdfDims;
  const heightFloat = new Float32Array(count);

  const sdfWeight = cave.displacementDetail.sdfHeightContribution;
  const detWeight = cave.displacementDetail.detailContribution;

  for (let py = 0; py < size; py++) {
    const v = py / Math.max(1, size - 1);
    const iz = Math.min(sz - 1, Math.floor(v * (sz - 1)));
    for (let px = 0; px < size; px++) {
      const u = px / Math.max(1, size - 1);
      const ix = Math.min(sx - 1, Math.floor(u * (sx - 1)));
      const idx = py * size + px;
      const p4 = idx * 4;

      // 1. Protected cave base. Path-generated caves use pure clay; ordinary caves
      // retain the deterministic Sand-to-Clay substrate. Legacy files default to Sand-to-Clay.
      const substrateSettings = cave.substrateMode === 'clay-only'
        ? { ...cave.sandToClay, mixAmount: 1, randomAmount: 0 }
        : cave.sandToClay;
      const sub = evaluateSandToClaySubstrate(u, v, substrateSettings);
      let r = sub.r;
      let g = sub.g;
      let b = sub.b;
      let paintCoverage = 0;

      // 2. Visible colour layers composited over substrate
      for (const { layer, rgba } of decodedLayers) {
        const sa = (rgba[p4 + 3] / 255) * layer.opacity;
        if (sa <= 1e-4) continue;
        paintCoverage = Math.max(paintCoverage, sa);
        const sr = layer.blendMode === 'multiply' ? (r * rgba[p4]) / 255 : rgba[p4];
        const sg = layer.blendMode === 'multiply' ? (g * rgba[p4 + 1]) / 255 : rgba[p4 + 1];
        const sb = layer.blendMode === 'multiply' ? (b * rgba[p4 + 2]) / 255 : rgba[p4 + 2];
        r = r * (1 - sa) + sr * sa;
        g = g * (1 - sa) + sg * sa;
        b = b * (1 - sa) + sb * sa;
      }

      albedoRgba[p4] = Math.round(Math.max(0, Math.min(255, r)));
      albedoRgba[p4 + 1] = Math.round(Math.max(0, Math.min(255, g)));
      albedoRgba[p4 + 2] = Math.round(Math.max(0, Math.min(255, b)));
      albedoRgba[p4 + 3] = 255;

      // 3. Strongest SDF solid surface elevation along vertical column
      let strongestSdfNorm = 0;
      for (let iy = sy - 1; iy >= 0; iy--) {
        const sVal = sdf[(iz * sy + iy) * sx + ix];
        if (sVal <= 0) {
          strongestSdfNorm = iy / Math.max(1, sy - 1);
          break;
        }
      }
      sdfInfluenceGray[idx] = Math.round(strongestSdfNorm * 255);

      // 4. Displacement detail scalar [-1, 1] -> normalized influence
      const detVal = Math.max(-1, Math.min(1, dispArr[idx]));
      detailInfluenceGray[idx] = Math.round((detVal * 0.5 + 0.5) * 255);

      const combined = Math.max(
        0,
        Math.min(1, 0.35 + (strongestSdfNorm - 0.35) * sdfWeight + detVal * 0.45 * detWeight)
      );
      heightFloat[idx] = combined;
      combinedHeightGray[idx] = Math.round(combined * 255);

      // 5. Roughness, Specular, Metallic derived deterministically from merged RGB x painted influence
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const influenceFactor = Math.max(0.15, 0.35 + paintCoverage * 0.65 + Math.abs(detVal) * 0.35);
      const rough = Math.max(0.12, Math.min(0.95, 0.88 - lum * 0.32 * influenceFactor));
      const spec = Math.max(0.08, Math.min(0.85, (1 - rough) * 0.75 + lum * 0.15));
      const metal = Math.max(0.0, Math.min(0.35, Math.max(0, lum - 0.55) * paintCoverage * 0.6));

      roughnessGray[idx] = Math.round(rough * 255);
      specularGray[idx] = Math.round(spec * 255);
      metallicGray[idx] = Math.round(metal * 255);

      packedOrmRgba[p4] = Math.round((1 - Math.max(0, -detVal) * 0.4) * 255); // R: AO
      packedOrmRgba[p4 + 1] = roughnessGray[idx]; // G: Roughness
      packedOrmRgba[p4 + 2] = metallicGray[idx]; // B: Metallic
      packedOrmRgba[p4 + 3] = specularGray[idx]; // A: Specular
    }
  }

  // 6. Tangent-space Normal (+Y OpenGL) via finite differences of combinedHeight
  for (let py = 0; py < size; py++) {
    const ym = Math.max(0, py - 1);
    const yp = Math.min(size - 1, py + 1);
    for (let px = 0; px < size; px++) {
      const xm = Math.max(0, px - 1);
      const xp = Math.min(size - 1, px + 1);
      const dx = (heightFloat[py * size + xp] - heightFloat[py * size + xm]) * 5.0;
      const dy = (heightFloat[yp * size + px] - heightFloat[ym * size + px]) * 5.0;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      const p4 = (py * size + px) * 4;
      normalRgba[p4] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      normalRgba[p4 + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      normalRgba[p4 + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      normalRgba[p4 + 3] = 255;
    }
  }

  return {
    size,
    albedoRgba,
    sdfInfluenceGray,
    detailInfluenceGray,
    combinedHeightGray,
    normalRgba,
    roughnessGray,
    specularGray,
    metallicGray,
    packedOrmRgba,
    metadata: {
      size,
      caveId: cave.id,
      seed: cave.seed,
      sdfHeightContribution: sdfWeight,
      detailContribution: detWeight,
      normalConvention: '+Y OpenGL tangent-space',
      derivedEstimateDisclaimer:
        'Derived map estimate synthesized from cave colour layers, Sand-to-Clay substrate, SDF height, and scalar displacement detail.',
    },
  };
}
