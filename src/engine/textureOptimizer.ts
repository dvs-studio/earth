import { MaxTextureWidthOption } from './types';

export interface ScaledDimensions {
  width: number;
  height: number;
  downsampled: boolean;
}

/**
 * Computes aspect-ratio-preserving target pixel dimensions when Texture optimisation is enabled.
 * Never alters source dimensions when enabled === false.
 */
export function computeOptimizedTextureSize(
  srcWidth: number,
  srcHeight: number,
  optimizationEnabled: boolean,
  maxWidth: MaxTextureWidthOption
): ScaledDimensions {
  const safeW = Math.max(1, Math.round(srcWidth));
  const safeH = Math.max(1, Math.round(srcHeight));
  if (!optimizationEnabled || safeW <= maxWidth) {
    return { width: safeW, height: safeH, downsampled: false };
  }
  const ratio = safeH / safeW;
  return {
    width: maxWidth,
    height: Math.max(1, Math.round(maxWidth * ratio)),
    downsampled: true,
  };
}

export function buildTextureCacheKey(
  url: string,
  srgb: boolean,
  optimizationEnabled: boolean,
  maxWidth: MaxTextureWidthOption
): string {
  const tier = optimizationEnabled ? `opt${maxWidth}` : 'orig';
  return `${tier}:${srgb ? 'srgb' : 'lin'}:${url}`;
}

export function estimateTextureBytes(width: number, height: number, hasMipmaps = true): number {
  const base = Math.max(1, width) * Math.max(1, height) * 4;
  return hasMipmaps ? Math.round(base * 1.333) : base;
}
