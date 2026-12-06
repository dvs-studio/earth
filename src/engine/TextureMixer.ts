import { fbm2D } from './noise';
import { TextureMixerLayer } from './types';

export function createDefaultMixerLayers(): TextureMixerLayer[] {
  return [
    {
      id: 'mix-grass',
      name: 'Alpine Meadow',
      enabled: true,
      solo: false,
      materialId: 'moss-lichen',
      worldScale: 0.08,
      triplanarSharpness: 4.0,
      opacity: 1.0,
      maskSource: 'weight-channel',
      weightChannel: 0,
      blendMode: 'normal',
      heightInfluence: 0.35,
      randomAmount: 0.25,
      seed: 101,
      seedLocked: false,
    },
    {
      id: 'mix-rock',
      name: 'Alpine Limestone',
      enabled: true,
      solo: false,
      materialId: 'alpine-rock',
      worldScale: 0.07,
      triplanarSharpness: 5.0,
      opacity: 1.0,
      maskSource: 'weight-channel',
      weightChannel: 1,
      blendMode: 'height-biased',
      heightInfluence: 0.6,
      randomAmount: 0.3,
      seed: 202,
      seedLocked: false,
    },
    {
      id: 'mix-sand',
      name: 'Sandstone Sediment',
      enabled: true,
      solo: false,
      materialId: 'sandstone',
      worldScale: 0.09,
      triplanarSharpness: 3.5,
      opacity: 1.0,
      maskSource: 'weight-channel',
      weightChannel: 2,
      blendMode: 'normal',
      heightInfluence: 0.25,
      randomAmount: 0.2,
      seed: 303,
      seedLocked: false,
    },
    {
      id: 'mix-snow',
      name: 'Feldspar Granite / Snow',
      enabled: true,
      solo: false,
      materialId: 'granite',
      worldScale: 0.075,
      triplanarSharpness: 4.5,
      opacity: 1.0,
      maskSource: 'weight-channel',
      weightChannel: 3,
      blendMode: 'height-biased',
      heightInfluence: 0.45,
      randomAmount: 0.22,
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

/**
 * Deterministic CPU reference for the layered Texture Mixer (docs/TEXTURE_LIBRARY_AND_MIXER.md).
 * Used for parity checks against the GPU triplanar shader and future native HLSL pipeline.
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

    const jitter =
      layer.randomAmount > 0
        ? 1 +
          (fbm2D(input.wx * layer.worldScale, input.wz * layer.worldScale, layer.seed, 2) *
            0.35 *
            layer.randomAmount)
        : 1;

    const baseCol = materialColors[layer.materialId] ?? { r: 0.45, g: 0.45, b: 0.45 };
    const sr = Math.max(0, Math.min(1, baseCol.r * jitter));
    const sg = Math.max(0, Math.min(1, baseCol.g * jitter));
    const sb = Math.max(0, Math.min(1, baseCol.b * jitter));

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
