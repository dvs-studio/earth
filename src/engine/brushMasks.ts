import type { BrushSettings } from './types';

function fract(value: number): number {
  return value - Math.floor(value);
}

function sampleMask(data: Float32Array, width: number, height: number, u: number, v: number): number {
  const x = Math.max(0, Math.min(width - 1, u * (width - 1)));
  const y = Math.max(0, Math.min(height - 1, v * (height - 1)));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const tx = x - x0;
  const ty = y - y0;
  const a = data[y0 * width + x0] * (1 - tx) + data[y0 * width + x1] * tx;
  const b = data[y1 * width + x0] * (1 - tx) + data[y1 * width + x1] * tx;
  return Math.max(0, Math.min(1, a * (1 - ty) + b * ty));
}

/** Sample a brush image around the brush centre. Stamp maps once; tile repeats within the footprint. */
export function sampleBrushAlpha(settings: BrushSettings, offsetX: number, offsetZ: number): number {
  const data = settings.maskData;
  const width = settings.maskWidth;
  const height = settings.maskHeight;
  if (!settings.maskEnabled || !data || width < 2 || height < 2 || data.length !== width * height) return 1;

  const radius = Math.max(0.001, settings.radius);
  const angle = (settings.maskRotation * Math.PI) / 180;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const rx = (offsetX * c - offsetZ * s) / (2 * radius) + 0.5;
  const rz = (offsetX * s + offsetZ * c) / (2 * radius) + 0.5;

  let u = rx;
  let v = rz;
  if (settings.maskMode === 'tile') {
    const repeat = Math.max(1, Math.min(16, Math.round(settings.maskRepeat || 1)));
    u = fract(rx * repeat);
    v = fract(rz * repeat);
  } else if (u < 0 || u > 1 || v < 0 || v > 1) {
    return 0;
  }

  const alpha = sampleMask(data, width, height, u, v);
  return settings.maskInvert ? 1 - alpha : alpha;
}

export function evaluateBrushInfluence(
  settings: BrushSettings,
  offsetX: number,
  offsetZ: number,
  height?: number,
  slopeDeg?: number
): number {
  if (settings.terrainMaskEnabled) {
    if (height !== undefined && (height < settings.maskHeightMin || height > settings.maskHeightMax)) return 0;
    if (slopeDeg !== undefined && (slopeDeg < settings.slopeMinDeg || slopeDeg > settings.slopeMaxDeg)) return 0;
  }
  return sampleBrushAlpha(settings, offsetX, offsetZ);
}
