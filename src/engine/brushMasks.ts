import { sharedBrushMaskSampler } from './BrushMaskSampler';
import type { BrushSettings } from './types';

/**
 * Sample the configured brush mask. The shared sampler owns decoded/cached image
 * data and uses the same BrushMaskSettings model as the terrain document.
 *
 * offsetX/offsetZ are brush-local coordinates relative to the stroke centre.
 * The optional stroke origin is used only by tile mode so repeated texture
 * alignment remains stable during a stroke.
 */
export function sampleBrushAlpha(
  settings: BrushSettings,
  offsetX: number,
  offsetZ: number,
  strokeOriginX = 0,
  strokeOriginZ = 0
): number {
  const mask = settings.mask;
  if (!mask?.enabled || !mask.assetUrl) return 1;

  return sharedBrushMaskSampler.sample(
    mask,
    offsetX,
    offsetZ,
    0,
    0,
    Math.max(0.001, settings.radius),
    strokeOriginX,
    strokeOriginZ
  );
}

/** Apply optional height/slope constraints before sampling the brush image. */
export function evaluateBrushInfluence(
  settings: BrushSettings,
  offsetX: number,
  offsetZ: number,
  height?: number,
  slopeDeg?: number,
  strokeOriginX = 0,
  strokeOriginZ = 0
): number {
  const constraints = settings.constraints;
  if (constraints?.enabled) {
    if (height !== undefined && (height < constraints.minHeight || height > constraints.maxHeight)) return 0;
    if (slopeDeg !== undefined && (slopeDeg < constraints.minSlopeDeg || slopeDeg > constraints.maxSlopeDeg)) return 0;
  }

  return sampleBrushAlpha(settings, offsetX, offsetZ, strokeOriginX, strokeOriginZ);
}
