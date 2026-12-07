export type SelectionBooleanOp = 'replace' | 'add' | 'subtract' | 'intersect';

export interface PixelRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface PixelPoint {
  x: number;
  y: number;
}

export interface ExtractedTextureSelection {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  selectedCount: number;
  cropped: boolean;
  cropBounds: { x: number; y: number; width: number; height: number };
  uvBounds: { uMin: number; vMin: number; uMax: number; vMax: number };
}

function combineOp(prevSelected: boolean, shapeHit: boolean, op: SelectionBooleanOp): number {
  let out = prevSelected;
  if (op === 'replace') out = shapeHit;
  else if (op === 'add') out = prevSelected || shapeHit;
  else if (op === 'subtract') out = prevSelected && !shapeHit;
  else if (op === 'intersect') out = prevSelected && shapeHit;
  return out ? 255 : 0;
}

export function createEmptySelectionMask(width: number, height: number): Uint8Array {
  return new Uint8Array(width * height);
}

export function selectAllMask(mask: Uint8Array): void {
  mask.fill(255);
}

export function clearSelectionMask(mask: Uint8Array): void {
  mask.fill(0);
}

export function invertSelectionMask(mask: Uint8Array): void {
  for (let i = 0; i < mask.length; i++) {
    mask[i] = mask[i] > 127 ? 0 : 255;
  }
}

export function applyRectSelection(
  mask: Uint8Array,
  width: number,
  height: number,
  rect: PixelRect,
  op: SelectionBooleanOp
): void {
  const minX = Math.max(0, Math.min(rect.x0, rect.x1));
  const maxX = Math.min(width - 1, Math.max(rect.x0, rect.x1));
  const minY = Math.max(0, Math.min(rect.y0, rect.y1));
  const maxY = Math.min(height - 1, Math.max(rect.y0, rect.y1));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const hit = x >= minX && x <= maxX && y >= minY && y <= maxY;
      mask[idx] = combineOp(mask[idx] > 127, hit, op);
    }
  }
}

function pointInPolygon(x: number, y: number, poly: readonly PixelPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-8) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function applyLassoSelection(
  mask: Uint8Array,
  width: number,
  height: number,
  polygon: readonly PixelPoint[],
  op: SelectionBooleanOp
): void {
  if (polygon.length < 3) return;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const hit = pointInPolygon(x + 0.5, y + 0.5, polygon);
      mask[idx] = combineOp(mask[idx] > 127, hit, op);
    }
  }
}

export function applyColorToleranceSelection(
  mask: Uint8Array,
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  tolerance: number,
  op: SelectionBooleanOp
): void {
  const sx = Math.max(0, Math.min(width - 1, Math.round(startX)));
  const sy = Math.max(0, Math.min(height - 1, Math.round(startY)));
  const seedP = (sy * width + sx) * 4;
  const sr = rgba[seedP];
  const sg = rgba[seedP + 1];
  const sb = rgba[seedP + 2];
  const sa = rgba[seedP + 3];
  const maxDist = Math.max(0, Math.min(1, tolerance)) * 442;

  const hitMask = new Uint8Array(width * height);
  const visited = new Uint8Array(width * height);
  const stack: number[] = [sy * width + sx];
  visited[sy * width + sx] = 1;

  while (stack.length > 0) {
    const idx = stack.pop()!;
    const p4 = idx * 4;
    const dist = Math.hypot(
      rgba[p4] - sr,
      rgba[p4 + 1] - sg,
      rgba[p4 + 2] - sb,
      rgba[p4 + 3] - sa
    );
    if (dist > maxDist) continue;
    hitMask[idx] = 1;
    const x = idx % width;
    const y = Math.floor(idx / width);
    const neighbors = [
      x > 0 ? idx - 1 : -1,
      x < width - 1 ? idx + 1 : -1,
      y > 0 ? idx - width : -1,
      y < height - 1 ? idx + width : -1,
    ];
    for (const n of neighbors) {
      if (n >= 0 && !visited[n]) {
        visited[n] = 1;
        stack.push(n);
      }
    }
  }

  for (let i = 0; i < mask.length; i++) {
    mask[i] = combineOp(mask[i] > 127, hitMask[i] === 1, op);
  }
}

/**
 * Extracts selected pixels with exact alpha and UV metadata.
 * Preserves canvas dimensions unless cropToSelection === true.
 */
export function extractSelectedTextureRegion(
  rgba: Uint8ClampedArray,
  mask: Uint8Array,
  width: number,
  height: number,
  cropToSelection = false
): ExtractedTextureSelection {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let selectedCount = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x] > 127) {
        selectedCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (selectedCount === 0) {
    return {
      rgba: new Uint8ClampedArray(width * height * 4),
      width,
      height,
      selectedCount: 0,
      cropped: false,
      cropBounds: { x: 0, y: 0, width, height },
      uvBounds: { uMin: 0, vMin: 0, uMax: 1, vMax: 1 },
    };
  }

  const outW = cropToSelection ? maxX - minX + 1 : width;
  const outH = cropToSelection ? maxY - minY + 1 : height;
  const offX = cropToSelection ? minX : 0;
  const offY = cropToSelection ? minY : 0;
  const out = new Uint8ClampedArray(outW * outH * 4);

  for (let y = 0; y < outH; y++) {
    const sy = y + offY;
    for (let x = 0; x < outW; x++) {
      const sx = x + offX;
      const srcIdx = sy * width + sx;
      const dstP = (y * outW + x) * 4;
      if (mask[srcIdx] > 127) {
        const srcP = srcIdx * 4;
        out[dstP] = rgba[srcP];
        out[dstP + 1] = rgba[srcP + 1];
        out[dstP + 2] = rgba[srcP + 2];
        out[dstP + 3] = rgba[srcP + 3];
      }
    }
  }

  return {
    rgba: out,
    width: outW,
    height: outH,
    selectedCount,
    cropped: cropToSelection,
    cropBounds: { x: offX, y: offY, width: outW, height: outH },
    uvBounds: {
      uMin: minX / width,
      vMin: minY / height,
      uMax: (maxX + 1) / width,
      vMax: (maxY + 1) / height,
    },
  };
}
