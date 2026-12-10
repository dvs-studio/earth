import {
  classifyCaveSurfacePoint,
  decodeFloat32Base64,
  decodeUint8Base64,
  encodeFloat32Base64,
  encodeUint8Base64,
} from './CaveSystem';
import { fbm2D } from './noise';
import { DEFAULT_MATERIAL_PALETTE, MixerSampleColor } from './TextureMixer';
import {
  CaveDocumentData,
  CaveMixerMaskConfig,
  CaveOpeningBlendSettings,
  CaveSurfaceClass,
  GrayscaleDisplacementPayload,
  HeightDisplacementSettings,
  LayerDomain,
  MaterialChannel,
  MaterialRecipeSource,
  Point3,
  SplinePath,
  SurfaceMixerMaskConfig,
  TextureMixerLayer,
  UnifiedMaterialLayer,
  UnifiedMixerRecipe,
} from './types';

export const SURFACE_TERRAIN_OWNER_ID = 'surface-terrain';

export const ALL_CAVE_SURFACE_CLASSES: readonly CaveSurfaceClass[] = [
  'floor',
  'side-wall',
  'ceiling',
  'overhang-underside',
  'entrance-rim',
  'tunnel-interior',
  'exterior',
];

export const DEFAULT_CAVE_OPENING_BLEND: CaveOpeningBlendSettings = {
  enabled: true,
  blendDistance: 3.5,
  smoothness: 0.65,
  materialContinuity: 0.72,
  previewEnabled: true,
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (Math.abs(edge1 - edge0) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function cellHash2(ix: number, iz: number, seed: number): number {
  let h =
    Math.imul(ix, 374761393) ^
    Math.imul(iz, 668265263) ^
    Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function createDefaultSurfaceMaskConfig(
  channel: MaterialChannel = 0,
  maskSource: SurfaceMixerMaskConfig['maskSource'] = 'weight-channel'
): SurfaceMixerMaskConfig {
  return {
    maskSource,
    weightChannel: channel,
    slopeMinDeg: 0,
    slopeMaxDeg: 90,
    slopeSoftness: 8,
    altMinM: -20,
    altMaxM: 45,
    altSoftness: 4,
    noiseScale: 0.05,
    noiseContrast: 1.0,
  };
}

export function createDefaultCaveMaskConfig(): CaveMixerMaskConfig {
  return {
    targetClasses: ['floor', 'side-wall', 'ceiling', 'overhang-underside', 'entrance-rim', 'tunnel-interior'],
    slopeMinDeg: 0,
    slopeMaxDeg: 180,
    curvatureBias: 0.35,
    entranceFalloffDist: 10,
    useSdfNormals: true,
  };
}

export function createDefaultUnifiedRecipe(
  domain: LayerDomain,
  materialId = 'alpine-rock',
  seed = 101,
  channel: MaterialChannel = 0
): UnifiedMixerRecipe {
  return {
    sources: [
      {
        id: `src-${seed}-1`,
        materialId,
        weight: 1.0,
        worldScale: domain === 'cave' ? 0.12 : 0.08,
        seed,
      },
    ],
    autoTile: {
      offsetX: 0,
      offsetY: 0,
      rotationDeg: 0,
      scaleVar: 0.15,
      colorVar: 0.12,
      seamSuppression: 0.55,
      seed,
      seedLocked: false,
      triplanarSharpness: 4.0,
      randomAmount: 0.25,
    },
    surfaceMask: createDefaultSurfaceMaskConfig(channel),
    caveMask: createDefaultCaveMaskConfig(),
    heightInfluence: 0.4,
    blendMode: 'normal',
  };
}

export function migrateLegacyToUnifiedLayers(
  mixerLayers: TextureMixerLayer[],
  heightDisplacement: HeightDisplacementSettings,
  caveData: CaveDocumentData
): UnifiedMaterialLayer[] {
  const unified: UnifiedMaterialLayer[] = mixerLayers.map((ml, index) => {
    const recipe = createDefaultUnifiedRecipe('surface', ml.materialId, ml.seed, ml.weightChannel);
    if (!ml.materialId) recipe.sources = [];
    recipe.blendMode = ml.blendMode;
    recipe.heightInfluence = ml.heightInfluence;
    recipe.surfaceMask.maskSource = ml.maskSource;
    recipe.surfaceMask.weightChannel = ml.weightChannel;
    if (recipe.sources[0]) recipe.sources[0].worldScale = ml.worldScale;
    recipe.autoTile = {
      offsetX: ml.offsetX ?? 0,
      offsetY: ml.offsetY ?? 0,
      rotationDeg: ml.rotationDeg ?? 0,
      scaleVar: ml.scaleVar ?? 0.15,
      colorVar: ml.colorVar ?? 0.12,
      seamSuppression: 0.55,
      seed: ml.seed,
      seedLocked: ml.seedLocked,
      triplanarSharpness: ml.triplanarSharpness,
      randomAmount: ml.randomAmount,
    };

    // Preserve height displacement metadata on the primary surface layer only if explicitly enabled
    const hasSurfaceDisp = index === 0 && heightDisplacement.previewEnabled && Boolean(heightDisplacement.assetUrl);
    return {
      id: ml.id,
      name: ml.name,
      domain: 'surface',
      ownerId: SURFACE_TERRAIN_OWNER_ID,
      payloadKind: 'surface-pbr',
      visible: ml.enabled,
      solo: ml.solo,
      locked: Boolean(ml.locked),
      opacity: ml.opacity,
      layerFill: hasSurfaceDisp ? 100 : null,
      blendMode: ml.blendMode,
      weightChannel: ml.weightChannel,
      materialId: ml.materialId,
      paintColor: ml.paintColor ?? null,
      grayscaleDisplacement: hasSurfaceDisp
        ? {
            enabled: true,
            sourceAssetId: heightDisplacement.assetId,
            sourceName: heightDisplacement.assetName,
            sourceUrl: heightDisplacement.assetUrl,
            width: 32,
            height: 32,
            strength: heightDisplacement.displacementScale / 12,
            dataBase64: encodeFloat32Base64(new Float32Array(32 * 32).fill(0.5)),
          }
        : null,
      mixerRecipe: recipe,
    };
  });

  const activeAssignments = caveData.surfaceAssignments.filter((a) => a.enabled);
  const defaultCaveSources: MaterialRecipeSource[] =
    activeAssignments.length > 0
      ? activeAssignments.slice(0, 3).map((a, idx) => ({
          id: `cave-src-${idx + 1}`,
          materialId: a.materialId,
          weight: idx === 0 ? 0.55 : 0.25,
          worldScale: a.worldScale,
          seed: caveData.seed + idx * 17,
        }))
      : [
          {
            id: 'cave-src-1',
            materialId: 'alpine-rock',
            weight: 1,
            worldScale: 0.12,
            seed: caveData.seed,
          },
        ];

  for (const cl of caveData.colourLayers) {
    const caveRecipe = createDefaultUnifiedRecipe('cave', defaultCaveSources[0].materialId, caveData.seed);
    caveRecipe.sources = structuredClone(defaultCaveSources);
    caveRecipe.blendMode = cl.blendMode;
    unified.push({
      id: cl.id,
      name: cl.name,
      domain: 'cave',
      ownerId: caveData.id,
      payloadKind: 'cave-colour',
      visible: cl.visible,
      solo: false,
      locked: false,
      opacity: cl.opacity,
      layerFill: null,
      blendMode: cl.blendMode,
      rgbaBase64: cl.rgbaBase64,
      textureSize: caveData.textureSize,
      grayscaleDisplacement: null,
      mixerRecipe: caveRecipe,
    });
  }

  const dispId = `${caveData.id}::disp`;
  const dispRecipe = createDefaultUnifiedRecipe('cave', 'alpine-rock', caveData.seed + 71);
  unified.push({
    id: dispId,
    name: `${caveData.name} · Displacement Detail`,
    domain: 'cave',
    ownerId: caveData.id,
    payloadKind: 'cave-displacement',
    visible: caveData.displacementDetail.visible,
    solo: false,
    locked: false,
    opacity: 1.0,
    layerFill: Math.round(clamp01(caveData.displacementDetail.detailContribution) * 100),
    blendMode: 'normal',
    textureSize: caveData.textureSize,
    grayscaleDisplacement: {
      enabled: caveData.displacementDetail.visible,
      sourceAssetId: 'cave-displacement-detail',
      sourceName: 'Cave Scalar Displacement',
      sourceUrl: null,
      width: caveData.textureSize,
      height: caveData.textureSize,
      strength: caveData.displacementDetail.strength,
      dataBase64: caveData.displacementDetail.dataBase64,
      sdfHeightContribution: caveData.displacementDetail.sdfHeightContribution,
      detailContribution: caveData.displacementDetail.detailContribution,
    },
    mixerRecipe: dispRecipe,
  });

  return unified;
}

export function syncUnifiedToLegacyState(
  layers: UnifiedMaterialLayer[],
  prevMixerLayers: TextureMixerLayer[],
  prevCave: CaveDocumentData
): { mixerLayers: TextureMixerLayer[]; caveData: CaveDocumentData } {
  const surfaceLayers = layers.filter((l) => l.domain === 'surface');
  const nextMixerLayers: TextureMixerLayer[] =
    surfaceLayers.length > 0
      ? surfaceLayers.map((ul, idx) => {
          const prev = prevMixerLayers.find((p) => p.id === ul.id);
          const primarySource = ul.mixerRecipe.sources[0];
          const fallbackChannel = (ul.weightChannel ?? (idx % 4)) as MaterialChannel;
          return {
            id: ul.id,
            name: ul.name,
            enabled: ul.visible,
            solo: ul.solo,
            locked: ul.locked,
            materialId: primarySource?.materialId ?? ul.materialId ?? prev?.materialId ?? 'alpine-rock',
            paintColor: ul.paintColor ?? null,
            worldScale: primarySource?.worldScale ?? prev?.worldScale ?? 0.08,
            triplanarSharpness: ul.mixerRecipe.autoTile.triplanarSharpness ?? prev?.triplanarSharpness ?? 4.0,
            opacity: ul.opacity,
            maskSource: ul.mixerRecipe.surfaceMask.maskSource,
            weightChannel: ul.mixerRecipe.surfaceMask.weightChannel ?? fallbackChannel,
            blendMode: ul.blendMode,
            heightInfluence: ul.mixerRecipe.heightInfluence,
            randomAmount: ul.mixerRecipe.autoTile.randomAmount,
            offsetX: ul.mixerRecipe.autoTile.offsetX,
            offsetY: ul.mixerRecipe.autoTile.offsetY,
            rotationDeg: ul.mixerRecipe.autoTile.rotationDeg,
            scaleVar: ul.mixerRecipe.autoTile.scaleVar,
            colorVar: ul.mixerRecipe.autoTile.colorVar,
            seed: ul.mixerRecipe.autoTile.seed,
            seedLocked: ul.mixerRecipe.autoTile.seedLocked,
          };
        })
      : structuredClone(prevMixerLayers);

  const caveColourLayers = layers.filter(
    (l) => l.domain === 'cave' && l.ownerId === prevCave.id && l.payloadKind === 'cave-colour'
  );
  const nextCaveColour =
    caveColourLayers.length > 0
      ? caveColourLayers.map((ul) => ({
          id: ul.id,
          name: ul.name,
          visible: ul.visible,
          opacity: ul.opacity,
          blendMode: (ul.blendMode === 'multiply' ? 'multiply' : 'normal') as 'normal' | 'multiply',
          rgbaBase64:
            ul.rgbaBase64 ??
            encodeUint8Base64(new Uint8Array(prevCave.textureSize * prevCave.textureSize * 4)),
        }))
      : prevCave.colourLayers;

  const caveDispLayer = layers.find(
    (l) => l.domain === 'cave' && l.ownerId === prevCave.id && l.payloadKind === 'cave-displacement'
  );
  const nextDisp = caveDispLayer?.grayscaleDisplacement
    ? {
        visible: caveDispLayer.visible,
        strength: caveDispLayer.grayscaleDisplacement.strength,
        sdfHeightContribution:
          caveDispLayer.grayscaleDisplacement.sdfHeightContribution ??
          prevCave.displacementDetail.sdfHeightContribution,
        detailContribution:
          caveDispLayer.layerFill !== null
            ? clamp01(caveDispLayer.layerFill / 100)
            : prevCave.displacementDetail.detailContribution,
        dataBase64: caveDispLayer.grayscaleDisplacement.dataBase64,
      }
    : prevCave.displacementDetail;

  const activeCaveCol = nextCaveColour.some((c) => c.id === prevCave.activeColourLayerId)
    ? prevCave.activeColourLayerId
    : nextCaveColour[0]?.id ?? prevCave.activeColourLayerId;

  return {
    mixerLayers: nextMixerLayers,
    caveData: {
      ...prevCave,
      colourLayers: nextCaveColour,
      activeColourLayerId: activeCaveCol,
      displacementDetail: nextDisp,
    },
  };
}

export interface DomainValidationResult {
  ok: boolean;
  error?: string;
  domain?: LayerDomain;
  ownerId?: string;
}

export function validateDomainMerge(
  layers: UnifiedMaterialLayer[],
  targetIds: readonly string[]
): DomainValidationResult {
  if (targetIds.length < 2) {
    return { ok: false, error: 'Select at least 2 layers from the same domain to merge or flatten.' };
  }
  const selected = targetIds
    .map((id) => layers.find((l) => l.id === id))
    .filter((l): l is UnifiedMaterialLayer => Boolean(l));

  if (selected.length < 2) {
    return { ok: false, error: 'Selected layers could not be resolved.' };
  }
  if (selected.some((l) => l.locked)) {
    return { ok: false, error: 'Cannot merge or flatten locked layers. Unlock all selected layers first.' };
  }

  const domain = selected[0].domain;
  if (selected.some((l) => l.domain !== domain)) {
    return {
      ok: false,
      error:
        'Cross-domain merge blocked: Surface and Cave layers occupy separate coordinate domains and projection rules.',
    };
  }

  const ownerId = selected[0].ownerId;
  if (domain === 'cave' && selected.some((l) => l.ownerId !== ownerId)) {
    return {
      ok: false,
      error: 'Cross-object merge blocked: Cave layers belong to different Cave setups.',
    };
  }

  const payloadKind = selected[0].payloadKind;
  if (selected.some((l) => l.payloadKind !== payloadKind)) {
    return {
      ok: false,
      error: 'Cannot merge colour layers with scalar displacement detail layers.',
    };
  }

  return { ok: true, domain, ownerId };
}

export interface FlattenLayersResult {
  ok: boolean;
  error?: string;
  layers: UnifiedMaterialLayer[];
  mergedLayerId?: string;
}

export function flattenCompatibleLayers(
  layers: UnifiedMaterialLayer[],
  targetIds: readonly string[]
): FlattenLayersResult {
  const validation = validateDomainMerge(layers, targetIds);
  if (!validation.ok) {
    return { ok: false, error: validation.error, layers };
  }

  const idSet = new Set(targetIds);
  const selected = layers.filter((l) => idSet.has(l.id));
  const firstIdx = layers.findIndex((l) => idSet.has(l.id));
  const first = selected[0];

  if (first.domain === 'surface') {
    const mergedSources: MaterialRecipeSource[] = [];
    for (const s of selected) {
      for (const src of s.mixerRecipe.sources) {
        if (!mergedSources.some((m) => m.materialId === src.materialId)) {
          mergedSources.push({ ...src });
        }
      }
    }
    const mergedRecipe = structuredClone(first.mixerRecipe);
    if (mergedSources.length > 0) mergedRecipe.sources = mergedSources;

    const dispCandidates = selected.filter((l) => l.grayscaleDisplacement !== null);
    let mergedDisp: GrayscaleDisplacementPayload | null = null;
    let mergedFill: number | null = null;
    if (dispCandidates.length > 0) {
      const ref = dispCandidates[0].grayscaleDisplacement!;
      const count = ref.width * ref.height;
      const accum = new Float32Array(count);
      for (const l of dispCandidates) {
        const g = l.grayscaleDisplacement!;
        const arr = decodeFloat32Base64(g.dataBase64, count);
        const w = clamp01((l.layerFill ?? 100) / 100);
        for (let i = 0; i < count; i++) {
          accum[i] = Math.max(-1, Math.min(1, accum[i] + arr[i] * w));
        }
      }
      mergedDisp = {
        ...structuredClone(ref),
        sourceName: 'Flattened Surface Displacement',
        dataBase64: encodeFloat32Base64(accum),
      };
      mergedFill = 100;
    }

    const merged: UnifiedMaterialLayer = {
      ...structuredClone(first),
      id: `mix-flat-${Date.now()}`,
      name: 'Flattened Surface Composite',
      visible: true,
      solo: false,
      locked: false,
      layerFill: mergedFill,
      grayscaleDisplacement: mergedDisp,
      mixerRecipe: mergedRecipe,
    };

    const next = layers.filter((l) => !idSet.has(l.id));
    next.splice(Math.max(0, firstIdx), 0, merged);
    return { ok: true, layers: next, mergedLayerId: merged.id };
  }

  if (first.payloadKind === 'cave-colour') {
    const size = first.textureSize ?? 64;
    const out = new Uint8Array(size * size * 4);
    for (const layer of selected) {
      const src = decodeUint8Base64(layer.rgbaBase64 ?? '', size * size * 4);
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

    const merged: UnifiedMaterialLayer = {
      ...structuredClone(first),
      id: `cave-flat-${Date.now()}`,
      name: 'Merged Cave Colour',
      visible: true,
      solo: false,
      locked: false,
      opacity: 1,
      blendMode: 'normal',
      rgbaBase64: encodeUint8Base64(out),
    };
    const next = layers.filter((l) => !idSet.has(l.id));
    next.splice(Math.max(0, firstIdx), 0, merged);
    return { ok: true, layers: next, mergedLayerId: merged.id };
  }

  return { ok: false, error: 'Multiple displacement layers cannot be flattened automatically.', layers };
}

export function attachGrayscaleDisplacementToLayer(
  layer: UnifiedMaterialLayer,
  samples: Float32Array,
  width: number,
  height: number,
  sourceName: string,
  sourceAssetId: string | null = null,
  sourceUrl: string | null = null
): UnifiedMaterialLayer {
  return {
    ...structuredClone(layer),
    layerFill: layer.layerFill ?? 100,
    grayscaleDisplacement: {
      enabled: true,
      sourceAssetId,
      sourceName,
      sourceUrl,
      width,
      height,
      strength: 1.0,
      dataBase64: encodeFloat32Base64(samples),
    },
  };
}

export interface CombinedDisplacementResult {
  resolution: number;
  combinedScalar: Float32Array;
  normalizedHeight: Float32Array;
  normalRgba: Uint8ClampedArray;
  contributingLayerIds: string[];
}

/**
 * Combines eligible grayscale displacement payloads across active layers into ONE deterministic
 * displacement result. Strictly governed by `layerFill` (0..100%) and NEVER affected by `opacity`.
 */
export function evaluateCombinedGrayscaleDisplacement(
  layers: UnifiedMaterialLayer[],
  resolution: number,
  domainFilter?: LayerDomain,
  baseField?: Float32Array
): CombinedDisplacementResult {
  const res = Math.max(8, resolution);
  const count = res * res;
  const combinedScalar = new Float32Array(count);
  const normalizedHeight = new Float32Array(count);
  const normalRgba = new Uint8ClampedArray(count * 4);
  const contributingLayerIds: string[] = [];

  const scoped = domainFilter ? layers.filter((l) => l.domain === domainFilter) : layers;
  const anySolo = scoped.some((l) => l.visible && l.solo);

  for (const layer of scoped) {
    if (!layer.visible || (anySolo && !layer.solo)) continue;
    if (!layer.grayscaleDisplacement || !layer.grayscaleDisplacement.enabled) continue;
    const fillPct = layer.layerFill ?? 0;
    if (fillPct <= 0) continue;

    const fillScale = clamp01(fillPct / 100);
    const payload = layer.grayscaleDisplacement;
    const srcW = Math.max(1, payload.width);
    const srcH = Math.max(1, payload.height);
    const arr = decodeFloat32Base64(payload.dataBase64, srcW * srcH);
    const str = Number.isFinite(payload.strength) ? payload.strength : 1.0;

    contributingLayerIds.push(layer.id);

    for (let py = 0; py < res; py++) {
      const sy = Math.min(srcH - 1, Math.floor((py / Math.max(1, res - 1)) * (srcH - 1)));
      for (let px = 0; px < res; px++) {
        const sx = Math.min(srcW - 1, Math.floor((px / Math.max(1, res - 1)) * (srcW - 1)));
        const val = arr[sy * srcW + sx] * str * fillScale;
        combinedScalar[py * res + px] += val;
      }
    }
  }

  for (let i = 0; i < count; i++) {
    const baseVal = baseField && i < baseField.length ? baseField[i] : 0.5;
    normalizedHeight[i] = clamp01(baseVal + combinedScalar[i] * 0.45);
  }

  for (let py = 0; py < res; py++) {
    const ym = Math.max(0, py - 1);
    const yp = Math.min(res - 1, py + 1);
    for (let px = 0; px < res; px++) {
      const xm = Math.max(0, px - 1);
      const xp = Math.min(res - 1, px + 1);
      const dx = (normalizedHeight[py * res + xp] - normalizedHeight[py * res + xm]) * 4.5;
      const dy = (normalizedHeight[yp * res + px] - normalizedHeight[ym * res + px]) * 4.5;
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
    combinedScalar,
    normalizedHeight,
    normalRgba,
    contributingLayerIds,
  };
}

export function computeSeamReducedAutoTile(
  wx: number,
  wz: number,
  worldScale: number,
  autoTile: UnifiedMixerRecipe['autoTile']
): { u: number; v: number; colorTint: number; seamWeight: number } {
  const scale = Math.max(0.005, worldScale);
  const rotRad = (autoTile.rotationDeg * Math.PI) / 180;
  const sx = (wx + autoTile.offsetX) * scale;
  const sz = (wz + autoTile.offsetY) * scale;
  const rx = sx * Math.cos(rotRad) - sz * Math.sin(rotRad);
  const rz = sx * Math.sin(rotRad) + sz * Math.cos(rotRad);

  const amt = clamp01(autoTile.randomAmount);
  if (amt <= 1e-4) {
    return { u: rx, v: rz, colorTint: 1.0, seamWeight: 0 };
  }

  const cellX = Math.floor(rx);
  const cellZ = Math.floor(rz);
  const fx = rx - cellX;
  const fz = rz - cellZ;
  const h0 = cellHash2(cellX, cellZ, autoTile.seed);
  const h1 = cellHash2(cellX + 1, cellZ, autoTile.seed + 19);
  const h2 = cellHash2(cellX, cellZ + 1, autoTile.seed + 37);
  const h3 = cellHash2(cellX + 1, cellZ + 1, autoTile.seed + 61);

  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const cellRand = (h0 * (1 - ux) + h1 * ux) * (1 - uz) + (h2 * (1 - ux) + h3 * ux) * uz;

  const seamDist = Math.min(fx, 1 - fx, fz, 1 - fz);
  const seamWeight = (1 - smoothstep(0.0, 0.28, seamDist)) * clamp01(autoTile.seamSuppression);

  const localScale = 1 + (cellRand - 0.5) * 2 * autoTile.scaleVar * amt;
  const macroNoise = fbm2D(wx * scale * 0.72, wz * scale * 0.72, autoTile.seed, 2);
  const colorTint = Math.max(
    0.65,
    Math.min(1.35, 1 + macroNoise * (0.22 * amt + autoTile.colorVar * amt) * (1 - seamWeight * 0.35))
  );

  return {
    u: rx * localScale + (h0 - 0.5) * amt * 0.32,
    v: rz * localScale + (h1 - 0.5) * amt * 0.32,
    colorTint,
    seamWeight,
  };
}

export interface MixerPreviewSampleInput {
  wx: number;
  wy: number;
  wz: number;
  slopeDeg: number;
  weights?: readonly [number, number, number, number];
  caveClass?: CaveSurfaceClass;
  curvature?: number;
  entranceDist?: number;
}

export interface MixerPreviewEvalResult {
  r: number;
  g: number;
  b: number;
  maskFactor: number;
  activeSourceCount: number;
}

export function evaluateUnifiedLayerMixerPreview(
  targetLayer: UnifiedMaterialLayer,
  recipe: UnifiedMixerRecipe,
  sample: MixerPreviewSampleInput,
  palette: Record<string, MixerSampleColor> = DEFAULT_MATERIAL_PALETTE
): MixerPreviewEvalResult {
  const sources = recipe.sources.filter((s) => s.weight > 0.001);
  if (sources.length === 0) {
    return { r: 0.45, g: 0.45, b: 0.45, maskFactor: 0, activeSourceCount: 0 };
  }

  let maskFactor = 1.0;
  if (targetLayer.domain === 'surface') {
    const sm = recipe.surfaceMask;
    if (sm.maskSource === 'weight-channel') {
      maskFactor = sample.weights?.[sm.weightChannel] ?? 1.0;
    } else if (sm.maskSource === 'slope') {
      const s0 = smoothstep(sm.slopeMinDeg - sm.slopeSoftness, sm.slopeMinDeg + sm.slopeSoftness, sample.slopeDeg);
      const s1 = 1 - smoothstep(sm.slopeMaxDeg - sm.slopeSoftness, sm.slopeMaxDeg + sm.slopeSoftness, sample.slopeDeg);
      maskFactor = clamp01(s0 * s1);
    } else if (sm.maskSource === 'height') {
      const h0 = smoothstep(sm.altMinM - sm.altSoftness, sm.altMinM + sm.altSoftness, sample.wy);
      const h1 = 1 - smoothstep(sm.altMaxM - sm.altSoftness, sm.altMaxM + sm.altSoftness, sample.wy);
      maskFactor = clamp01(h0 * h1);
    } else if (sm.maskSource === 'noise') {
      const n =
        fbm2D(
          sample.wx * Math.max(0.005, sm.noiseScale),
          sample.wz * Math.max(0.005, sm.noiseScale),
          recipe.autoTile.seed,
          3
        ) *
          0.5 +
        0.5;
      maskFactor = clamp01(0.5 + (n - 0.5) * sm.noiseContrast);
    }
  } else {
    const cm = recipe.caveMask;
    const cClass = sample.caveClass ?? 'side-wall';
    const classMatch = cm.targetClasses.length === 0 || cm.targetClasses.includes(cClass) ? 1.0 : 0.12;
    const slopeMatch =
      sample.slopeDeg >= cm.slopeMinDeg && sample.slopeDeg <= cm.slopeMaxDeg ? 1.0 : 0.25;
    const curvBoost = clamp01(0.7 + (sample.curvature ?? 0) * cm.curvatureBias);
    const entDist = sample.entranceDist ?? cm.entranceFalloffDist * 0.5;
    const entMatch =
      cm.entranceFalloffDist > 0.1
        ? 1 - smoothstep(cm.entranceFalloffDist * 0.65, cm.entranceFalloffDist * 1.4, entDist) * 0.35
        : 1.0;
    maskFactor = clamp01(classMatch * slopeMatch * curvBoost * entMatch);
  }

  let accR = 0;
  let accG = 0;
  let accB = 0;
  let totalW = 0;

  for (let i = 0; i < sources.length; i++) {
    const src = sources[i];
    const spatialNoise =
      sources.length > 1
        ? fbm2D(sample.wx * src.worldScale * 0.85, sample.wz * src.worldScale * 0.85, src.seed, 2) * 0.5 + 0.5
        : 1.0;
    const w = src.weight * (0.55 + 0.45 * spatialNoise);
    const { colorTint } = computeSeamReducedAutoTile(
      sample.wx,
      sample.wz,
      src.worldScale,
      recipe.autoTile
    );
    const base = palette[src.materialId] ?? { r: 0.45, g: 0.45, b: 0.45 };
    accR += clamp01(base.r * colorTint) * w;
    accG += clamp01(base.g * colorTint) * w;
    accB += clamp01(base.b * colorTint) * w;
    totalW += w;
  }

  const inv = totalW > 1e-5 ? 1 / totalW : 1;
  return {
    r: clamp01(accR * inv),
    g: clamp01(accG * inv),
    b: clamp01(accB * inv),
    maskFactor,
    activeSourceCount: sources.length,
  };
}

/**
 * Evaluates visual RGB compositing across active layers governed purely by `layer.opacity`
 * (independent of `layerFill` / displacement).
 */
export function evaluateVisualLayerComposite(
  layers: UnifiedMaterialLayer[],
  sample: MixerPreviewSampleInput,
  palette: Record<string, MixerSampleColor> = DEFAULT_MATERIAL_PALETTE
): MixerSampleColor {
  const anySolo = layers.some((l) => l.visible && l.solo);
  const active = layers.filter((l) => l.visible && (!anySolo || l.solo) && l.payloadKind !== 'cave-displacement');
  if (active.length === 0) return { r: 0.45, g: 0.45, b: 0.45 };

  let accR = 0;
  let accG = 0;
  let accB = 0;
  let totalW = 0;

  for (const layer of active) {
    const evalRes = evaluateUnifiedLayerMixerPreview(layer, layer.mixerRecipe, sample, palette);
    const effectiveW = Math.max(0, evalRes.maskFactor * clamp01(layer.opacity));
    if (layer.blendMode === 'multiply' && totalW > 0) {
      accR = accR * (1 - effectiveW) + accR * evalRes.r * effectiveW;
      accG = accG * (1 - effectiveW) + accG * evalRes.g * effectiveW;
      accB = accB * (1 - effectiveW) + accB * evalRes.b * effectiveW;
    } else if (layer.blendMode === 'add-clamped') {
      accR = Math.min(1, accR + evalRes.r * effectiveW);
      accG = Math.min(1, accG + evalRes.g * effectiveW);
      accB = Math.min(1, accB + evalRes.b * effectiveW);
      totalW = Math.max(totalW, 1);
    } else {
      const bias =
        layer.blendMode === 'height-biased' ? 1 + layer.mixerRecipe.heightInfluence * 0.45 : 1;
      const w = effectiveW * bias;
      accR += evalRes.r * w;
      accG += evalRes.g * w;
      accB += evalRes.b * w;
      totalW += w;
    }
  }

  if (totalW <= 1e-5) return { r: 0.45, g: 0.45, b: 0.45 };
  return {
    r: clamp01(accR / totalW),
    g: clamp01(accG / totalW),
    b: clamp01(accB / totalW),
  };
}

/**
 * Applies a Contextual Material Mixer recipe ONLY to the exact active Cave layer,
 * projecting procedural multi-source material appearance using SDF classification, normals,
 * curvature, and entrance falloff without modifying other layers or Surface Terrain.
 */
export function bakeCaveMixerRecipeToLayer(
  layer: UnifiedMaterialLayer,
  recipe: UnifiedMixerRecipe,
  cave: CaveDocumentData,
  sdf: Float32Array,
  sdfDims: readonly [number, number, number],
  sdfOrigin: readonly [number, number, number],
  sdfVoxelSize: number,
  tunnelPaths: SplinePath[] = [],
  palette: Record<string, MixerSampleColor> = DEFAULT_MATERIAL_PALETTE
): UnifiedMaterialLayer {
  if (layer.domain !== 'cave' || layer.payloadKind !== 'cave-colour') {
    return layer;
  }

  const size = layer.textureSize ?? cave.textureSize ?? 64;
  const [nx, ny, nz] = sdfDims;
  const [ox, oy, oz] = sdfOrigin;
  const spanX = (nx - 1) * sdfVoxelSize;
  const spanZ = (nz - 1) * sdfVoxelSize;
  const rgba = new Uint8Array(size * size * 4);

  const sampleSdf = (wx: number, wy: number, wz: number): number => {
    const fx = Math.floor((wx - ox) / sdfVoxelSize);
    const fy = Math.floor((wy - oy) / sdfVoxelSize);
    const fz = Math.floor((wz - oz) / sdfVoxelSize);
    if (fx < 0 || fy < 0 || fz < 0 || fx >= nx || fy >= ny || fz >= nz) return 10;
    return sdf[(fz * ny + fy) * nx + fx];
  };

  for (let py = 0; py < size; py++) {
    const v = py / Math.max(1, size - 1);
    const wz = oz + v * spanZ;
    for (let px = 0; px < size; px++) {
      const u = px / Math.max(1, size - 1);
      const wx = ox + u * spanX;

      let surfaceY = oy + ny * 0.5 * sdfVoxelSize;
      let gradY = 1;
      for (let iy = ny - 2; iy >= 1; iy--) {
        const s = sampleSdf(wx, oy + iy * sdfVoxelSize, wz);
        if (s <= 0) {
          surfaceY = oy + iy * sdfVoxelSize;
          const sAbove = sampleSdf(wx, surfaceY + sdfVoxelSize, wz);
          const sBelow = sampleSdf(wx, surfaceY - sdfVoxelSize, wz);
          gradY = Math.max(-1, Math.min(1, sAbove - sBelow));
          break;
        }
      }

      const pos: Point3 = { x: wx, y: surfaceY, z: wz };
      const normal: Point3 = { x: 0, y: gradY, z: 0 };
      const autoClass = classifyCaveSurfacePoint(pos, normal, sampleSdf, tunnelPaths);
      const cClass = cave.pickedSurfaceOverride ?? autoClass;
      const slopeDeg = (Math.acos(clamp01(Math.abs(normal.y))) * 180) / Math.PI;
      const entranceDist = Math.hypot(wx, wz);

      const evalRes = evaluateUnifiedLayerMixerPreview(
        layer,
        recipe,
        {
          wx,
          wy: surfaceY,
          wz,
          slopeDeg,
          caveClass: cClass,
          curvature: Math.abs(sampleSdf(wx + 1, surfaceY, wz) - sampleSdf(wx - 1, surfaceY, wz)) * 0.5,
          entranceDist,
        },
        palette
      );

      const p4 = (py * size + px) * 4;
      rgba[p4] = Math.round(evalRes.r * 255);
      rgba[p4 + 1] = Math.round(evalRes.g * 255);
      rgba[p4 + 2] = Math.round(evalRes.b * 255);
      rgba[p4 + 3] = Math.round(clamp01(evalRes.maskFactor * 0.92 + 0.08) * 255);
    }
  }

  return {
    ...structuredClone(layer),
    materialId: recipe.sources[0]?.materialId ?? layer.materialId,
    blendMode: recipe.blendMode,
    rgbaBase64: encodeUint8Base64(rgba),
    mixerRecipe: structuredClone(recipe),
  };
}

export interface CaveOpeningBlendSampleInput {
  wx: number;
  wy: number;
  wz: number;
  landscapeHeight: number;
  landscapeNormalY: number;
  caveNormalY: number;
  sdfValue: number; // > 0 in air, <= 0 inside solid
  sdfAbove: number; // probe +1.5m above
  entrancePos: Point3;
}

export interface CaveOpeningBlendEvalResult {
  blendWeight: number;
  targetElevationDelta: number;
  materialContinuityWeight: number;
  preservesAperture: true;
  preservesOverhang: true;
}

/**
 * Deterministic non-destructive Cave-Landscape opening boundary blend.
 * Never mutates SDF geometry, never seals void apertures, and preserves overhang/roof vaults.
 */
export function evaluateCaveOpeningBlendField(
  input: CaveOpeningBlendSampleInput,
  settings: CaveOpeningBlendSettings
): CaveOpeningBlendEvalResult {
  if (!settings.enabled || settings.blendDistance <= 0.05) {
    return {
      blendWeight: 0,
      targetElevationDelta: 0,
      materialContinuityWeight: 0,
      preservesAperture: true,
      preservesOverhang: true,
    };
  }

  const dist = Math.hypot(
    input.wx - input.entrancePos.x,
    input.wy - input.entrancePos.y,
    input.wz - input.entrancePos.z
  );
  if (dist >= settings.blendDistance) {
    return {
      blendWeight: 0,
      targetElevationDelta: 0,
      materialContinuityWeight: 0,
      preservesAperture: true,
      preservesOverhang: true,
    };
  }

  // Overhang and void-clearance protection:
  // If probing solid rock ceiling overhead (sdfAbove < -0.15) or downward normal (caveNormalY < -0.1),
  // preserve arch & overhang geometry without collapsing terrain lip into the mouth.
  const isOverhangOrCeiling = input.caveNormalY < -0.1 || input.sdfAbove < -0.15;
  const overhangGuard = isOverhangOrCeiling ? 0.12 : 1.0;

  // Aperture guard: inside open cave void (sdfValue > 0.2), zero solid elevation pull
  const apertureFactor = input.sdfValue > 0.2 ? 0.0 : smoothstep(0.2, -0.5, input.sdfValue);

  const rawT = 1 - dist / settings.blendDistance;
  const curveExp = 2.2 - clamp01(settings.smoothness) * 1.55; // [2.2 .. 0.65]
  const curved = Math.pow(clamp01(rawT), curveExp);

  const normalMatch = clamp01(0.5 + input.landscapeNormalY * input.caveNormalY * 0.5);
  const blendWeight = clamp01(curved * overhangGuard * normalMatch);
  const deltaRaw = input.entrancePos.y - input.landscapeHeight;
  const targetElevationDelta = deltaRaw * blendWeight * apertureFactor * 0.45;
  const materialContinuityWeight = clamp01(curved * clamp01(settings.materialContinuity));

  return {
    blendWeight,
    targetElevationDelta,
    materialContinuityWeight,
    preservesAperture: true,
    preservesOverhang: true,
  };
}
