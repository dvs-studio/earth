import { decodeUint8Base64, encodeUint8Base64 } from './CaveSystem';
import { mulberry32 } from './noise';
import {
  CompiledVegetationCardItem,
  CompiledVegetationCardQuad,
  GlbVegetationJitterSettings,
  ProceduralVegetationTemplate,
  ScatterKind,
  VegetationCardInputConfig,
  VegetationParticleInstance,
  VegetationParticleLayer,
  VegetationSystemState,
  VegetationWholeFieldConfig,
} from './types';

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

export const DEFAULT_EXCLUSION_MASK_SIZE = 64;
export const DEFAULT_SPRAY_IDLE_DELAY_SEC = 10;

export function createDefaultCardInput(kind: 'grass' | 'flower'): VegetationCardInputConfig {
  return {
    imageDataUrl: null,
    fileName: kind === 'grass' ? 'starter-grass-tuft.png' : 'starter-flower-blossom.png',
    width: 128,
    height: 128,
    hasAlphaChannel: true,
    alphaCoverageRatio: kind === 'grass' ? 0.34 : 0.24,
    opaqueBackgroundWarning: false,
    cropX: 0,
    cropY: 0,
    cropW: 1,
    cropH: 1,
    fitMode: 'contain',
    rotationDeg: 0,
  };
}

export function createDefaultProceduralVegetationTemplate(
  id = 'veg-tpl-meadow-1',
  name = 'Meadow Grass & Wildflowers',
  seed = 3104
): ProceduralVegetationTemplate {
  return {
    id,
    name,
    version: 1,
    grassInput: createDefaultCardInput('grass'),
    flowerInput: createDefaultCardInput('flower'),
    cardLayout: 'crossed-3',
    bladeTuftCount: 6,
    weightDensity: 0.78,
    rotationVariation: 0.65,
    directionalVariation: 0.45,
    heightMin: 0.55,
    heightMax: 1.05,
    widthMin: 0.65,
    widthMax: 1.15,
    leanAmount: 0.28,
    clumpRadius: 0.38,
    flowerProportion: 0.28,
    colorSeasonShift: 0.0,
    alphaThreshold: 0.35,
    alphaSoftness: 0.14,
    edgeDilationPx: 2,
    seed,
    seedLocked: false,
  };
}

export function createDefaultGlbJitter(): GlbVegetationJitterSettings {
  return {
    positionJitter: 0.45,
    scaleJitter: 0.25,
    rotationJitterDeg: 180,
  };
}

export function createDefaultWholeFieldConfig(): VegetationWholeFieldConfig {
  return {
    sizingMode: 'exact-count',
    targetCount: 280,
    targetDensityPer100m2: 4.5,
    clumpingFactor: 0.35,
    minSlopeDeg: 0,
    maxSlopeDeg: 38,
    minHeight: -5,
    maxHeight: 28,
    minScale: 0.75,
    maxScale: 1.35,
    positionJitter: 0.35,
    yawJitterDeg: 180,
  };
}

export function createDefaultVegetationSystemState(): VegetationSystemState {
  const defaultTpl = createDefaultProceduralVegetationTemplate();
  return {
    templates: [defaultTpl],
    particleLayers: [],
    activeParticleLayerId: null,
    activeTemplateId: defaultTpl.id,
    sprayIdleGroupDelaySec: DEFAULT_SPRAY_IDLE_DELAY_SEC,
  };
}

export function normalizeCardInput(
  raw: Partial<VegetationCardInputConfig> | undefined,
  kind: 'grass' | 'flower'
): VegetationCardInputConfig {
  const fallback = createDefaultCardInput(kind);
  const rot = raw?.rotationDeg;
  const rotationDeg: 0 | 90 | 180 | 270 =
    rot === 90 || rot === 180 || rot === 270 ? rot : 0;
  const cropX = clamp(raw?.cropX ?? fallback.cropX, 0, 0.8);
  const cropY = clamp(raw?.cropY ?? fallback.cropY, 0, 0.8);
  return {
    imageDataUrl: typeof raw?.imageDataUrl === 'string' ? raw.imageDataUrl : null,
    fileName: raw?.fileName || fallback.fileName,
    width: Math.max(16, Math.min(2048, Math.round(raw?.width ?? fallback.width))),
    height: Math.max(16, Math.min(2048, Math.round(raw?.height ?? fallback.height))),
    hasAlphaChannel: raw?.hasAlphaChannel ?? true,
    alphaCoverageRatio: clamp(raw?.alphaCoverageRatio ?? fallback.alphaCoverageRatio, 0, 1),
    opaqueBackgroundWarning: Boolean(raw?.opaqueBackgroundWarning),
    cropX,
    cropY,
    cropW: clamp(raw?.cropW ?? fallback.cropW, 0.2, 1 - cropX),
    cropH: clamp(raw?.cropH ?? fallback.cropH, 0.2, 1 - cropY),
    fitMode: raw?.fitMode === 'cover' ? 'cover' : 'contain',
    rotationDeg,
  };
}

export function normalizeProceduralTemplate(
  raw: Partial<ProceduralVegetationTemplate>
): ProceduralVegetationTemplate {
  const base = createDefaultProceduralVegetationTemplate(raw.id, raw.name, raw.seed);
  const hMin = clamp(raw.heightMin ?? base.heightMin, 0.2, 2.5);
  const hMax = clamp(raw.heightMax ?? base.heightMax, hMin, 3.0);
  const wMin = clamp(raw.widthMin ?? base.widthMin, 0.2, 2.0);
  const wMax = clamp(raw.widthMax ?? base.widthMax, wMin, 2.5);
  return {
    id: raw.id || base.id,
    name: raw.name || base.name,
    version: 1,
    grassInput: normalizeCardInput(raw.grassInput, 'grass'),
    flowerInput: normalizeCardInput(raw.flowerInput, 'flower'),
    cardLayout:
      raw.cardLayout === 'crossed-2' || raw.cardLayout === 'cluster-4'
        ? raw.cardLayout
        : 'crossed-3',
    bladeTuftCount: Math.max(2, Math.min(12, Math.round(raw.bladeTuftCount ?? base.bladeTuftCount))),
    weightDensity: clamp(raw.weightDensity ?? base.weightDensity, 0.1, 1.0),
    rotationVariation: clamp(raw.rotationVariation ?? base.rotationVariation, 0, 1),
    directionalVariation: clamp(raw.directionalVariation ?? base.directionalVariation, 0, 1),
    heightMin: hMin,
    heightMax: hMax,
    widthMin: wMin,
    widthMax: wMax,
    leanAmount: clamp(raw.leanAmount ?? base.leanAmount, 0, 1),
    clumpRadius: clamp(raw.clumpRadius ?? base.clumpRadius, 0.08, 0.9),
    flowerProportion: clamp(raw.flowerProportion ?? base.flowerProportion, 0, 1),
    colorSeasonShift: clamp(raw.colorSeasonShift ?? base.colorSeasonShift, -1, 1),
    alphaThreshold: clamp(raw.alphaThreshold ?? base.alphaThreshold, 0.05, 0.85),
    alphaSoftness: clamp(raw.alphaSoftness ?? base.alphaSoftness, 0, 0.5),
    edgeDilationPx: Math.max(0, Math.min(4, Math.round(raw.edgeDilationPx ?? base.edgeDilationPx))),
    seed: Number.isFinite(raw.seed) ? Math.round(raw.seed!) : base.seed,
    seedLocked: Boolean(raw.seedLocked),
  };
}

export function normalizeGlbJitter(
  raw?: Partial<GlbVegetationJitterSettings>
): GlbVegetationJitterSettings {
  const def = createDefaultGlbJitter();
  return {
    positionJitter: clamp(raw?.positionJitter ?? def.positionJitter, 0, 2.0),
    scaleJitter: clamp(raw?.scaleJitter ?? def.scaleJitter, 0, 0.8),
    rotationJitterDeg: clamp(raw?.rotationJitterDeg ?? def.rotationJitterDeg, 0, 180),
  };
}

export function normalizeWholeFieldConfig(
  raw?: Partial<VegetationWholeFieldConfig>
): VegetationWholeFieldConfig {
  const def = createDefaultWholeFieldConfig();
  const minS = clamp(raw?.minSlopeDeg ?? def.minSlopeDeg, 0, 85);
  const maxS = clamp(raw?.maxSlopeDeg ?? def.maxSlopeDeg, minS, 90);
  const minH = clamp(raw?.minHeight ?? def.minHeight, -30, 60);
  const maxH = clamp(raw?.maxHeight ?? def.maxHeight, minH, 60);
  const minSc = clamp(raw?.minScale ?? def.minScale, 0.25, 3.0);
  const maxSc = clamp(raw?.maxScale ?? def.maxScale, minSc, 4.0);
  return {
    sizingMode: raw?.sizingMode === 'target-density' ? 'target-density' : 'exact-count',
    targetCount: Math.max(1, Math.min(4000, Math.round(raw?.targetCount ?? def.targetCount))),
    targetDensityPer100m2: clamp(raw?.targetDensityPer100m2 ?? def.targetDensityPer100m2, 0.2, 40),
    clumpingFactor: clamp(raw?.clumpingFactor ?? def.clumpingFactor, -1, 1),
    minSlopeDeg: minS,
    maxSlopeDeg: maxS,
    minHeight: minH,
    maxHeight: maxH,
    minScale: minSc,
    maxScale: maxSc,
    positionJitter: clamp(raw?.positionJitter ?? def.positionJitter, 0, 2.0),
    yawJitterDeg: clamp(raw?.yawJitterDeg ?? def.yawJitterDeg, 0, 180),
  };
}

export function normalizeVegetationSystemState(
  raw?: Partial<VegetationSystemState>
): VegetationSystemState {
  const def = createDefaultVegetationSystemState();
  const templates =
    Array.isArray(raw?.templates) && raw!.templates.length > 0
      ? raw!.templates.map((t) => normalizeProceduralTemplate(t))
      : def.templates;
  const particleLayers: VegetationParticleLayer[] = Array.isArray(raw?.particleLayers)
    ? raw!.particleLayers.map((l, idx) => ({
        id: l.id || `vlayer-${idx + 1}`,
        name: l.name || `Particle Layer ${idx + 1}`,
        visible: l.visible ?? true,
        previewOnly: Boolean(l.previewOnly),
        collapsed: Boolean(l.collapsed),
        distributionMode: l.distributionMode === 'manual-spray' ? 'manual-spray' : 'whole-field',
        sourceKind: l.sourceKind === 'glb-vegetation' ? 'glb-vegetation' : 'procedural-cards',
        templateId: l.sourceKind === 'glb-vegetation' ? null : l.templateId ?? templates[0].id,
        glbKind: l.sourceKind === 'glb-vegetation' ? l.glbKind ?? 'shrub' : null,
        glbJitter: normalizeGlbJitter(l.glbJitter),
        wholeField: normalizeWholeFieldConfig(l.wholeField),
        seed: Number.isFinite(l.seed) ? Math.round(l.seed) : 1400 + idx * 17,
        seedLocked: Boolean(l.seedLocked),
        exclusionMaskSize: l.exclusionMaskSize || DEFAULT_EXCLUSION_MASK_SIZE,
        exclusionMaskBase64: l.exclusionMaskBase64,
        instances: Array.isArray(l.instances) ? l.instances.map((inst) => ({ ...inst })) : [],
      }))
    : [];

  return {
    templates,
    particleLayers,
    activeParticleLayerId:
      raw?.activeParticleLayerId && particleLayers.some((l) => l.id === raw.activeParticleLayerId)
        ? raw.activeParticleLayerId
        : particleLayers[0]?.id ?? null,
    activeTemplateId:
      raw?.activeTemplateId && templates.some((t) => t.id === raw.activeTemplateId)
        ? raw.activeTemplateId
        : templates[0]?.id ?? null,
    sprayIdleGroupDelaySec: clamp(
      raw?.sprayIdleGroupDelaySec ?? DEFAULT_SPRAY_IDLE_DELAY_SEC,
      3,
      30
    ),
  };
}

export interface PngCardValidationReport {
  valid: boolean;
  width: number;
  height: number;
  hasAlphaChannel: boolean;
  alphaCoverageRatio: number;
  opaqueBackgroundWarning: boolean;
  blankAlphaWarning: boolean;
  error?: string;
}

export const MAX_PNG_FILE_BYTES = 8 * 1024 * 1024;

export function validatePngCardBuffer(
  width: number,
  height: number,
  rgba: Uint8Array | Uint8ClampedArray,
  fileSizeBytes = rgba.byteLength
): PngCardValidationReport {
  if (fileSizeBytes > MAX_PNG_FILE_BYTES) {
    return {
      valid: false,
      width,
      height,
      hasAlphaChannel: false,
      alphaCoverageRatio: 0,
      opaqueBackgroundWarning: false,
      blankAlphaWarning: false,
      error: `File exceeds ${MAX_PNG_FILE_BYTES / (1024 * 1024)} MB limit.`,
    };
  }
  if (width < 16 || height < 16 || width > 2048 || height > 2048) {
    return {
      valid: false,
      width,
      height,
      hasAlphaChannel: false,
      alphaCoverageRatio: 0,
      opaqueBackgroundWarning: false,
      blankAlphaWarning: false,
      error: `Dimensions ${width}×${height} outside supported [16..2048] px range.`,
    };
  }
  const pixelCount = width * height;
  if (rgba.length < pixelCount * 4) {
    return {
      valid: false,
      width,
      height,
      hasAlphaChannel: false,
      alphaCoverageRatio: 0,
      opaqueBackgroundWarning: false,
      blankAlphaWarning: false,
      error: 'RGBA buffer incomplete (missing alpha channel bytes).',
    };
  }

  let nonTransparent = 0;
  let translucent = 0;
  for (let i = 0; i < pixelCount; i++) {
    const a = rgba[i * 4 + 3];
    if (a > 12) nonTransparent++;
    if (a > 8 && a < 250) translucent++;
  }

  const ratio = nonTransparent / Math.max(1, pixelCount);
  const opaqueBackgroundWarning = ratio >= 0.992;
  const blankAlphaWarning = ratio <= 0.004;
  const hasAlphaChannel = ratio < 0.999 || translucent > 0;

  return {
    valid: !blankAlphaWarning,
    width,
    height,
    hasAlphaChannel,
    alphaCoverageRatio: ratio,
    opaqueBackgroundWarning,
    blankAlphaWarning,
    error: blankAlphaWarning ? 'Image alpha channel is completely empty/transparent.' : undefined,
  };
}

/**
 * Generates clean starter Grass Blade/Tuft transparent RGBA sprite (no baked background color).
 */
export function generateStarterGrassBladeRgba(size = 128): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ny = 1 - y / Math.max(1, size - 1); // 0 bottom, 1 top tip
    for (let x = 0; x < size; x++) {
      const nx = (x / Math.max(1, size - 1)) * 2 - 1; // -1..1
      let cov = 0;
      let bladeTone = 0;
      const blades = [
        { cx: -0.44, lean: -0.26, h: 0.72, w: 0.11 },
        { cx: -0.18, lean: -0.09, h: 0.88, w: 0.12 },
        { cx: 0.02, lean: 0.05, h: 0.96, w: 0.13 },
        { cx: 0.24, lean: 0.15, h: 0.84, w: 0.11 },
        { cx: 0.45, lean: 0.29, h: 0.68, w: 0.10 },
      ];
      for (let b = 0; b < blades.length; b++) {
        const bl = blades[b];
        if (ny > bl.h || ny < 0.02) continue;
        const t = ny / bl.h;
        const centerX = bl.cx + bl.lean * t * t;
        const halfW = bl.w * (1 - t * 0.88);
        const d = Math.abs(nx - centerX) / Math.max(0.008, halfW);
        if (d < 1.15) {
          const edge = clamp(1 - (d - 0.65) / 0.5, 0, 1);
          if (edge > cov) {
            cov = edge;
            bladeTone = 0.75 + t * 0.25 - (b % 2) * 0.08;
          }
        }
      }
      const p4 = (y * size + x) * 4;
      const a = Math.round(cov * 255);
      // Keep clean chlorophyll RGB even on edge fringe for mip-safe alpha testing
      out[p4] = Math.round(72 * (0.85 + bladeTone * 0.25));
      out[p4 + 1] = Math.round(138 * (0.8 + bladeTone * 0.28));
      out[p4 + 2] = Math.round(48 * (0.85 + bladeTone * 0.2));
      out[p4 + 3] = a;
    }
  }
  return out;
}

/**
 * Generates clean starter Flower Blossom/Petal transparent RGBA sprite (no baked background color).
 */
export function generateStarterFlowerBlossomRgba(size = 128): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ny = 1 - y / Math.max(1, size - 1);
    for (let x = 0; x < size; x++) {
      const nx = (x / Math.max(1, size - 1)) * 2 - 1;
      let r = 82;
      let g = 132;
      let b = 52;
      let a = 0;

      // Stem
      const stemX = Math.sin(ny * 3.0) * 0.04;
      if (ny < 0.62 && Math.abs(nx - stemX) < 0.055) {
        a = Math.round(clamp(1 - (Math.abs(nx - stemX) - 0.025) / 0.03, 0, 1) * 255);
      }

      // Blossom centered at (0.02, 0.70)
      const dx = nx - 0.02;
      const dy = ny - 0.70;
      const rad = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const petalR = 0.22 + 0.085 * Math.cos(ang * 5);
      if (rad <= petalR + 0.03) {
        const edge = clamp(1 - (rad - (petalR - 0.02)) / 0.05, 0, 1);
        if (rad < 0.085) {
          r = 242;
          g = 196;
          b = 46;
        } else {
          r = Math.round(236 - rad * 40);
          g = Math.round(118 + rad * 75);
          b = Math.round(168 + rad * 45);
        }
        a = Math.max(a, Math.round(edge * 255));
      }

      const p4 = (y * size + x) * 4;
      out[p4] = r;
      out[p4 + 1] = g;
      out[p4 + 2] = b;
      out[p4 + 3] = a;
    }
  }
  return out;
}

export function transformCardSourceUv(
  u: number,
  v: number,
  input: VegetationCardInputConfig
): [number, number] | null {
  let ru = u;
  let rv = v;
  if (input.rotationDeg === 90) {
    ru = v;
    rv = 1 - u;
  } else if (input.rotationDeg === 180) {
    ru = 1 - u;
    rv = 1 - v;
  } else if (input.rotationDeg === 270) {
    ru = 1 - v;
    rv = u;
  }

  const aspect = input.width / Math.max(1, input.height);
  if (input.fitMode === 'contain' && Math.abs(aspect - 1) > 0.01) {
    if (aspect > 1) {
      const scaledV = (rv - 0.5) * aspect + 0.5;
      if (scaledV < 0 || scaledV > 1) return null;
      rv = scaledV;
    } else {
      const scaledU = (ru - 0.5) / aspect + 0.5;
      if (scaledU < 0 || scaledU > 1) return null;
      ru = scaledU;
    }
  } else if (input.fitMode === 'cover' && Math.abs(aspect - 1) > 0.01) {
    if (aspect > 1) {
      ru = (ru - 0.5) / aspect + 0.5;
    } else {
      rv = (rv - 0.5) * aspect + 0.5;
    }
  }

  const su = input.cropX + clamp(ru, 0, 1) * input.cropW;
  const sv = input.cropY + clamp(rv, 0, 1) * input.cropH;
  return [clamp(su, 0, 1), clamp(sv, 0, 1)];
}

/**
 * Dilates non-transparent RGB into adjacent transparent border pixels so mipmapping
 * does not bleed black halos along card edges, while preserving zero-baked background alpha.
 */
export function dilateTransparentEdgesRgba(
  rgba: Uint8Array,
  size: number,
  radiusPx: number
): Uint8Array {
  if (radiusPx <= 0) return rgba;
  let cur = new Uint8Array(rgba);
  for (let pass = 0; pass < radiusPx; pass++) {
    const next = new Uint8Array(cur);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const p4 = (y * size + x) * 4;
        if (cur[p4 + 3] > 24) continue;
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= size) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            if (nx < 0 || nx >= size) continue;
            const q4 = (ny * size + nx) * 4;
            if (cur[q4 + 3] > 24) {
              rSum += cur[q4];
              gSum += cur[q4 + 1];
              bSum += cur[q4 + 2];
              cnt++;
            }
          }
        }
        if (cnt > 0) {
          next[p4] = Math.round(rSum / cnt);
          next[p4 + 1] = Math.round(gSum / cnt);
          next[p4 + 2] = Math.round(bSum / cnt);
        }
      }
    }
    cur = next;
  }
  return cur;
}

/**
 * Builds combined side-by-side atlas (left half U[0..0.5] = Grass card, right half U[0.5..1.0] = Flower card)
 * applying Crop/Fit/Rotate, alpha softness & seasonal tinting without baking dark background color.
 */
export function buildCompositeVegetationCardTexture(
  grassRgba: Uint8Array | Uint8ClampedArray,
  grassW: number,
  grassH: number,
  flowerRgba: Uint8Array | Uint8ClampedArray,
  flowerW: number,
  flowerH: number,
  template: ProceduralVegetationTemplate,
  tileSize = 128
): { width: number; height: number; rgba: Uint8Array } {
  const atlasW = tileSize * 2;
  const atlasH = tileSize;
  const out = new Uint8Array(atlasW * atlasH * 4);

  const sampleTransformed = (
    src: Uint8Array | Uint8ClampedArray,
    sw: number,
    sh: number,
    inputCfg: VegetationCardInputConfig,
    isFlower: boolean
  ): Uint8Array => {
    const tile = new Uint8Array(tileSize * tileSize * 4);
    for (let y = 0; y < tileSize; y++) {
      const v = y / Math.max(1, tileSize - 1);
      for (let x = 0; x < tileSize; x++) {
        const u = x / Math.max(1, tileSize - 1);
        const mapped = transformCardSourceUv(u, v, inputCfg);
        const dst4 = (y * tileSize + x) * 4;
        if (!mapped) continue;
        const sx = Math.max(0, Math.min(sw - 1, Math.round(mapped[0] * (sw - 1))));
        const sy = Math.max(0, Math.min(sh - 1, Math.round(mapped[1] * (sh - 1))));
        const src4 = (sy * sw + sx) * 4;
        let r = src[src4];
        let g = src[src4 + 1];
        let b = src[src4 + 2];
        const rawA = src[src4 + 3] / 255;

        // Seasonal warmth/cool shift on foliage/petals
        const sShift = template.colorSeasonShift;
        if (!isFlower && Math.abs(sShift) > 0.01) {
          if (sShift > 0) {
            r = Math.min(255, Math.round(r * (1 + sShift * 0.42)));
            g = Math.round(g * (1 - sShift * 0.12));
          } else {
            g = Math.min(255, Math.round(g * (1 + Math.abs(sShift) * 0.24)));
            b = Math.min(255, Math.round(b * (1 + Math.abs(sShift) * 0.3)));
          }
        }

        // Alpha softness modulation preserving clean cutoff
        const soft = template.alphaSoftness;
        const aNorm =
          soft <= 0.01
            ? rawA
            : clamp((rawA - (template.alphaThreshold - soft * 0.5)) / Math.max(0.05, soft + 0.5), 0, 1);

        tile[dst4] = r;
        tile[dst4 + 1] = g;
        tile[dst4 + 2] = b;
        tile[dst4 + 3] = Math.round(aNorm * 255);
      }
    }
    return dilateTransparentEdgesRgba(tile, tileSize, template.edgeDilationPx);
  };

  const grassTile = sampleTransformed(grassRgba, grassW, grassH, template.grassInput, false);
  const flowerTile = sampleTransformed(flowerRgba, flowerW, flowerH, template.flowerInput, true);

  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const s4 = (y * tileSize + x) * 4;
      const gDst = (y * atlasW + x) * 4;
      out[gDst] = grassTile[s4];
      out[gDst + 1] = grassTile[s4 + 1];
      out[gDst + 2] = grassTile[s4 + 2];
      out[gDst + 3] = grassTile[s4 + 3];

      const fDst = (y * atlasW + tileSize + x) * 4;
      out[fDst] = flowerTile[s4];
      out[fDst + 1] = flowerTile[s4 + 1];
      out[fDst + 2] = flowerTile[s4 + 2];
      out[fDst + 3] = flowerTile[s4 + 3];
    }
  }

  return { width: atlasW, height: atlasH, rgba: out };
}

/**
 * Compiles authoring inputs + seed deterministically into a normalized ~1-unit grouped card item.
 */
export function compileProceduralCardCluster(
  template: ProceduralVegetationTemplate
): CompiledVegetationCardItem {
  const tpl = normalizeProceduralTemplate(template);
  const rng = mulberry32(tpl.seed || 3104);
  const baseCount =
    tpl.cardLayout === 'crossed-2' ? 2 : tpl.cardLayout === 'crossed-3' ? 3 : 4;
  const totalCards = Math.max(
    2,
    Math.min(16, Math.round(baseCount * 0.5 + tpl.bladeTuftCount * tpl.weightDensity))
  );

  const quads: CompiledVegetationCardQuad[] = [];
  const flowerThreshold = clamp(tpl.flowerProportion, 0, 1);

  for (let i = 0; i < totalCards; i++) {
    const baseAngle = (i / totalCards) * 180;
    const rotJitter = (rng() - 0.5) * 140 * tpl.rotationVariation;
    const dirBias = (rng() - 0.5) * 55 * tpl.directionalVariation;
    const yawDeg = baseAngle + rotJitter + dirBias;

    const ringDist = totalCards <= 3 ? rng() * tpl.clumpRadius * 0.35 : (0.15 + rng() * 0.85) * tpl.clumpRadius;
    const posAng = (i / totalCards) * Math.PI * 2 + rng() * 0.9;
    const offsetX = Math.cos(posAng) * ringDist;
    const offsetZ = Math.sin(posAng) * ringDist;

    const isFlower = flowerThreshold > 0.01 && rng() < flowerThreshold;
    const hBase = tpl.heightMin + rng() * (tpl.heightMax - tpl.heightMin);
    const wBase = tpl.widthMin + rng() * (tpl.widthMax - tpl.widthMin);
    const height = isFlower ? hBase * (0.78 + rng() * 0.32) : hBase;
    const width = isFlower ? wBase * (0.65 + rng() * 0.25) : wBase;
    const tiltDeg = (rng() - 0.5) * 32 * tpl.leanAmount;

    const shade = 0.88 + rng() * 0.22;
    const warm = 1 + tpl.colorSeasonShift * 0.16;
    const cool = 1 - tpl.colorSeasonShift * 0.1;
    quads.push({
      offsetX,
      offsetZ,
      yawDeg,
      tiltDeg,
      width,
      height,
      isFlower,
      colorMul: isFlower ? [shade, shade, shade] : [shade * warm, shade, shade * cool],
    });
  }

  return {
    templateId: tpl.id,
    seed: tpl.seed,
    boundingRadius: clamp(tpl.clumpRadius + tpl.widthMax * 0.5, 0.45, 2.0),
    cardQuads: quads,
  };
}

export function decodeExclusionMask(layer: VegetationParticleLayer): Uint8Array {
  const size = layer.exclusionMaskSize || DEFAULT_EXCLUSION_MASK_SIZE;
  const expected = size * size;
  if (!layer.exclusionMaskBase64) return new Uint8Array(expected);
  const raw = decodeUint8Base64(layer.exclusionMaskBase64, expected);
  if (raw.length === expected) return raw;
  const padded = new Uint8Array(expected);
  padded.set(raw.subarray(0, expected));
  return padded;
}

export function encodeExclusionMask(mask: Uint8Array): string {
  return encodeUint8Base64(mask);
}

export function paintExclusionMaskAt(
  layer: VegetationParticleLayer,
  wx: number,
  wz: number,
  radiusMetres: number,
  worldSize: number,
  exclude = true
): { maskBase64: string; keptInstances: VegetationParticleInstance[]; removedCount: number } {
  const size = layer.exclusionMaskSize || DEFAULT_EXCLUSION_MASK_SIZE;
  const mask = decodeExclusionMask(layer);
  const half = worldSize * 0.5;
  const r2 = radiusMetres * radiusMetres;

  for (let gz = 0; gz < size; gz++) {
    const cz = ((gz + 0.5) / size) * worldSize - half;
    const dz = cz - wz;
    for (let gx = 0; gx < size; gx++) {
      const cx = ((gx + 0.5) / size) * worldSize - half;
      const dx = cx - wx;
      if (dx * dx + dz * dz <= r2) {
        mask[gz * size + gx] = exclude ? 255 : 0;
      }
    }
  }

  const keptInstances = exclude
    ? layer.instances.filter((inst) => (inst.x - wx) ** 2 + (inst.z - wz) ** 2 > r2)
    : layer.instances;

  return {
    maskBase64: encodeExclusionMask(mask),
    keptInstances,
    removedCount: layer.instances.length - keptInstances.length,
  };
}

function isWorldExcluded(
  wx: number,
  wz: number,
  worldSize: number,
  mask: Uint8Array | null,
  maskSize: number
): boolean {
  if (!mask || mask.length === 0) return false;
  const half = worldSize * 0.5;
  const gx = Math.max(0, Math.min(maskSize - 1, Math.floor(((wx + half) / worldSize) * maskSize)));
  const gz = Math.max(0, Math.min(maskSize - 1, Math.floor(((wz + half) / worldSize) * maskSize)));
  return mask[gz * maskSize + gx] >= 128;
}

function sampleGridHeightAndSlope(
  heights: Float32Array,
  gridSize: number,
  worldSize: number,
  wx: number,
  wz: number
): { y: number; slopeDeg: number } {
  const half = worldSize * 0.5;
  const cell = worldSize / Math.max(1, gridSize - 1);
  const fx = clamp((wx + half) / cell, 0, gridSize - 1.001);
  const fz = clamp((wz + half) / cell, 0, gridSize - 1.001);
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const x1 = Math.min(gridSize - 1, x0 + 1);
  const z1 = Math.min(gridSize - 1, z0 + 1);
  const tx = fx - x0;
  const tz = fz - z0;

  const h00 = heights[z0 * gridSize + x0];
  const h10 = heights[z0 * gridSize + x1];
  const h01 = heights[z1 * gridSize + x0];
  const h11 = heights[z1 * gridSize + x1];
  const y = (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;

  const xL = Math.max(0, x0 - 1);
  const xR = Math.min(gridSize - 1, x0 + 1);
  const zD = Math.max(0, z0 - 1);
  const zU = Math.min(gridSize - 1, z0 + 1);
  const dhdx = (heights[z0 * gridSize + xR] - heights[z0 * gridSize + xL]) / ((xR - xL) * cell || cell);
  const dhdz = (heights[zU * gridSize + x0] - heights[zD * gridSize + x0]) / ((zU - zD) * cell || cell);
  const slopeDeg = (Math.atan(Math.hypot(dhdx, dhdz)) * 180) / Math.PI;
  return { y, slopeDeg };
}

/**
 * Generates whole-field instances supporting exact-count vs target-density,
 * positive clumping (clustered nuclei) AND inverse/negative clumping (blue-noise repulsion),
 * slope/elevation bounds, water clearance, and exclusion zones.
 */
export function distributeWholeFieldInstances(params: {
  layerId: string;
  sourceId: string;
  config: VegetationWholeFieldConfig;
  seed: number;
  heights: Float32Array;
  gridSize: number;
  worldSize: number;
  exclusionMask?: Uint8Array | null;
  exclusionMaskSize?: number;
  waterEnabled?: boolean;
  waterLevel?: number;
}): VegetationParticleInstance[] {
  const {
    layerId,
    sourceId,
    config,
    seed,
    heights,
    gridSize,
    worldSize,
    exclusionMask = null,
    exclusionMaskSize = DEFAULT_EXCLUSION_MASK_SIZE,
    waterEnabled = false,
    waterLevel = 0,
  } = params;

  const cfg = normalizeWholeFieldConfig(config);
  const rng = mulberry32(seed || 2201);
  const half = worldSize * 0.5 - 1.0;

  // Estimate valid eligible area fraction using deterministic probe grid
  const probeN = 32;
  let eligibleProbes = 0;
  for (let gz = 0; gz < probeN; gz++) {
    const wz = -half + ((gz + 0.5) / probeN) * (half * 2);
    for (let gx = 0; gx < probeN; gx++) {
      const wx = -half + ((gx + 0.5) / probeN) * (half * 2);
      if (isWorldExcluded(wx, wz, worldSize, exclusionMask, exclusionMaskSize)) continue;
      const { y, slopeDeg } = sampleGridHeightAndSlope(heights, gridSize, worldSize, wx, wz);
      if (waterEnabled && y < waterLevel + 0.25) continue;
      if (y < cfg.minHeight || y > cfg.maxHeight) continue;
      if (slopeDeg < cfg.minSlopeDeg || slopeDeg > cfg.maxSlopeDeg) continue;
      eligibleProbes++;
    }
  }
  if (eligibleProbes === 0) return [];

  const validAreaM2 = (worldSize * worldSize) * (eligibleProbes / (probeN * probeN));
  const goalCount =
    cfg.sizingMode === 'exact-count'
      ? cfg.targetCount
      : Math.max(1, Math.min(4000, Math.round((validAreaM2 / 100) * cfg.targetDensityPer100m2)));

  const clump = clamp(cfg.clumpingFactor, -1, 1);

  // Build cluster centers when positive clumping > 0.05
  const nuclei: Array<{ x: number; z: number; spread: number }> = [];
  if (clump > 0.05) {
    const numNuclei = Math.max(3, Math.round(18 - clump * 12));
    for (let n = 0; n < numNuclei * 4 && nuclei.length < numNuclei; n++) {
      const nx = (rng() * 2 - 1) * half;
      const nz = (rng() * 2 - 1) * half;
      if (isWorldExcluded(nx, nz, worldSize, exclusionMask, exclusionMaskSize)) continue;
      const { y, slopeDeg } = sampleGridHeightAndSlope(heights, gridSize, worldSize, nx, nz);
      if (waterEnabled && y < waterLevel + 0.25) continue;
      if (y < cfg.minHeight || y > cfg.maxHeight || slopeDeg < cfg.minSlopeDeg || slopeDeg > cfg.maxSlopeDeg) {
        continue;
      }
      nuclei.push({ x: nx, z: nz, spread: clamp(22 - clump * 16.5, 3.5, 22) });
    }
  }

  const out: VegetationParticleInstance[] = [];
  const maxAttempts = Math.max(goalCount * 12, 600);

  // When negative/inverse clumping is requested, use staggered grid + best-candidate repulsion
  if (clump < -0.05) {
    const candidatesPerSlot = Math.max(4, Math.round(4 + Math.abs(clump) * 10));
    const minDist = Math.sqrt(validAreaM2 / Math.max(1, goalCount)) * (0.42 + Math.abs(clump) * 0.42);
    const cellSpan = Math.max(0.5, minDist * 0.65);

    const spatial = new Map<string, VegetationParticleInstance[]>();
    const keyOf = (x: number, z: number) => `${Math.floor(x / cellSpan)},${Math.floor(z / cellSpan)}`;

    const minSqNeighbor = (x: number, z: number): number => {
      const cx = Math.floor(x / cellSpan);
      const cz = Math.floor(z / cellSpan);
      let best = Infinity;
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const list = spatial.get(`${cx + dx},${cz + dz}`);
          if (!list) continue;
          for (const it of list) {
            const d2 = (it.x - x) ** 2 + (it.z - z) ** 2;
            if (d2 < best) best = d2;
          }
        }
      }
      return best;
    };

    for (let slot = 0; slot < goalCount && slot < maxAttempts; slot++) {
      let chosen: { x: number; y: number; z: number } | null = null;
      let chosenScore = -1;

      for (let k = 0; k < candidatesPerSlot * 3; k++) {
        const wx = (rng() * 2 - 1) * half;
        const wz = (rng() * 2 - 1) * half;
        if (isWorldExcluded(wx, wz, worldSize, exclusionMask, exclusionMaskSize)) continue;
        const { y, slopeDeg } = sampleGridHeightAndSlope(heights, gridSize, worldSize, wx, wz);
        if (waterEnabled && y < waterLevel + 0.25) continue;
        if (y < cfg.minHeight || y > cfg.maxHeight || slopeDeg < cfg.minSlopeDeg || slopeDeg > cfg.maxSlopeDeg) {
          continue;
        }
        const d2 = minSqNeighbor(wx, wz);
        if (d2 > chosenScore) {
          chosenScore = d2;
          chosen = { x: wx, y, z: wz };
          if (d2 >= minDist * minDist * 1.15) break;
        }
      }

      if (!chosen) continue;
      const inst: VegetationParticleInstance = {
        id: `${layerId}-i-${out.length}`,
        x: chosen.x,
        y: chosen.y,
        z: chosen.z,
        yaw: ((rng() * 2 - 1) * cfg.yawJitterDeg * Math.PI) / 180,
        scale: cfg.minScale + rng() * (cfg.maxScale - cfg.minScale),
        tint: 0.84 + rng() * 0.3,
        variantIdx: out.length % 4,
        sourceId,
      };
      out.push(inst);
      const gk = keyOf(inst.x, inst.z);
      const bucket = spatial.get(gk);
      if (bucket) bucket.push(inst);
      else spatial.set(gk, [inst]);
    }
    return out;
  }

  // Uniform or Positive Clumping distribution
  for (let attempt = 0; attempt < maxAttempts && out.length < goalCount; attempt++) {
    let wx: number;
    let wz: number;
    if (nuclei.length > 0 && rng() < 0.2 + clump * 0.78) {
      const nuc = nuclei[Math.floor(rng() * nuclei.length)];
      const ang = rng() * Math.PI * 2;
      const r = Math.pow(rng(), 1.35) * nuc.spread;
      wx = clamp(nuc.x + Math.cos(ang) * r + (rng() - 0.5) * cfg.positionJitter, -half, half);
      wz = clamp(nuc.z + Math.sin(ang) * r + (rng() - 0.5) * cfg.positionJitter, -half, half);
    } else {
      wx = (rng() * 2 - 1) * half;
      wz = (rng() * 2 - 1) * half;
    }

    if (isWorldExcluded(wx, wz, worldSize, exclusionMask, exclusionMaskSize)) continue;
    const { y, slopeDeg } = sampleGridHeightAndSlope(heights, gridSize, worldSize, wx, wz);
    if (waterEnabled && y < waterLevel + 0.25) continue;
    if (y < cfg.minHeight || y > cfg.maxHeight || slopeDeg < cfg.minSlopeDeg || slopeDeg > cfg.maxSlopeDeg) {
      continue;
    }

    out.push({
      id: `${layerId}-i-${out.length}`,
      x: wx,
      y,
      z: wz,
      yaw: ((rng() * 2 - 1) * cfg.yawJitterDeg * Math.PI) / 180,
      scale: cfg.minScale + rng() * (cfg.maxScale - cfg.minScale),
      tint: 0.84 + rng() * 0.3,
      variantIdx: out.length % 4,
      sourceId,
    });
  }

  return out;
}

export function computeNearestNeighborStats(instances: VegetationParticleInstance[]): {
  meanNearestDist: number;
  stdDevNearestDist: number;
} {
  if (instances.length < 2) {
    return { meanNearestDist: 0, stdDevNearestDist: 0 };
  }
  const dists: number[] = [];
  for (let i = 0; i < instances.length; i++) {
    const a = instances[i];
    let minD2 = Infinity;
    for (let j = 0; j < instances.length; j++) {
      if (i === j) continue;
      const b = instances[j];
      const d2 = (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
      if (d2 < minD2) minD2 = d2;
    }
    dists.push(Math.sqrt(minD2));
  }
  const mean = dists.reduce((s, v) => s + v, 0) / dists.length;
  const variance = dists.reduce((s, v) => s + (v - mean) ** 2, 0) / dists.length;
  return { meanNearestDist: mean, stdDevNearestDist: Math.sqrt(variance) };
}

export interface VegetationExportGroup {
  groupName: string;
  sourceKind: 'procedural-cards' | 'glb-vegetation';
  sourceKey: string;
  templateId: string | null;
  glbKind: ScatterKind | null;
  layerIds: string[];
  instances: VegetationParticleInstance[];
}

/**
 * Organizes all visible vegetation particle layers for GLB export strictly by source vegetation type:
 * - Each compatible GLB source type in its own group.
 * - Each procedural card/template type in its own group.
 * Never creates per-instance export groups and never mixes GLB and procedural-card sources.
 */
export function groupVegetationForExport(
  layers: VegetationParticleLayer[]
): VegetationExportGroup[] {
  const bySource = new Map<string, VegetationExportGroup>();

  for (const layer of layers) {
    if (!layer.visible || layer.previewOnly || layer.instances.length === 0) continue;

    if (layer.sourceKind === 'procedural-cards') {
      const tplId = layer.templateId || 'veg-tpl-default';
      const key = `cards:${tplId}`;
      let grp = bySource.get(key);
      if (!grp) {
        grp = {
          groupName: `VegGroup_Cards_${tplId}`,
          sourceKind: 'procedural-cards',
          sourceKey: key,
          templateId: tplId,
          glbKind: null,
          layerIds: [],
          instances: [],
        };
        bySource.set(key, grp);
      }
      grp.layerIds.push(layer.id);
      grp.instances.push(...layer.instances);
    } else {
      const glbKind = layer.glbKind || 'shrub';
      const key = `glb:${glbKind}`;
      let grp = bySource.get(key);
      if (!grp) {
        grp = {
          groupName: `VegGroup_GLB_${glbKind}`,
          sourceKind: 'glb-vegetation',
          sourceKey: key,
          templateId: null,
          glbKind,
          layerIds: [],
          instances: [],
        };
        bySource.set(key, grp);
      }
      grp.layerIds.push(layer.id);
      grp.instances.push(...layer.instances);
    }
  }

  return Array.from(bySource.values());
}

export function estimateVegetationMemoryBytes(state: VegetationSystemState): {
  templateTextureBytes: number;
  instanceBufferBytes: number;
  totalBytes: number;
  visibleInstanceCount: number;
} {
  let templateTextureBytes = 0;
  for (const t of state.templates) {
    const w = t.grassInput.width || 128;
    const h = t.grassInput.height || 128;
    templateTextureBytes += w * h * 4 * 2; // side-by-side grass+flower atlas
  }
  let totalInstances = 0;
  let visibleInstanceCount = 0;
  for (const l of state.particleLayers) {
    totalInstances += l.instances.length;
    if (l.visible) visibleInstanceCount += l.instances.length;
  }
  // 64 bytes mat4 + 16 bytes color/metadata per instance
  const instanceBufferBytes = totalInstances * 80;
  return {
    templateTextureBytes,
    instanceBufferBytes,
    totalBytes: templateTextureBytes + instanceBufferBytes,
    visibleInstanceCount,
  };
}
