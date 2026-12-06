import { BrushMaskSettings } from './types';

interface LoadedMaskBuffer {
  width: number;
  height: number;
  data: Float32Array;
}

/**
 * Shared grayscale alpha brush sampler (stamp and repeating tile modes).
 * White (1.0) = full influence, Black (0.0) = no influence, Grey = partial.
 */
export class BrushMaskSampler {
  private cache = new Map<string, LoadedMaskBuffer>();
  private loading = new Map<string, Promise<LoadedMaskBuffer | null>>();

  public async preload(url: string): Promise<LoadedMaskBuffer | null> {
    const existing = this.cache.get(url);
    if (existing) return existing;
    const inflight = this.loading.get(url);
    if (inflight) return inflight;

    const task = new Promise<LoadedMaskBuffer | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const w = Math.min(512, img.naturalWidth || 256);
          const h = Math.min(512, img.naturalHeight || 256);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const pixels = ctx.getImageData(0, 0, w, h).data;
          const out = new Float32Array(w * h);
          for (let i = 0; i < w * h; i++) {
            const p = i * 4;
            const lum = (0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2]) / 255;
            out[i] = lum * (pixels[p + 3] / 255);
          }
          const buf = { width: w, height: h, data: out };
          this.cache.set(url, buf);
          resolve(buf);
        } catch {
          resolve(null);
        } finally {
          this.loading.delete(url);
        }
      };
      img.onerror = () => {
        this.loading.delete(url);
        resolve(null);
      };
      img.src = url;
    });

    this.loading.set(url, task);
    return task;
  }

  public sample(
    mask: BrushMaskSettings,
    wx: number,
    wz: number,
    centerX: number,
    centerZ: number,
    radius: number,
    strokeOriginX: number,
    strokeOriginZ: number
  ): number {
    if (!mask.enabled || !mask.assetUrl) return 1.0;
    const buf = this.cache.get(mask.assetUrl);
    if (!buf) return 1.0;

    const rad = (mask.rotationDeg * Math.PI) / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);

    let u: number;
    let v: number;

    if (mask.mode === 'stamp') {
      const dx = (wx - centerX) / Math.max(0.1, radius);
      const dz = (wz - centerZ) / Math.max(0.1, radius);
      const rx = dx * cosR - dz * sinR;
      const rz = dx * sinR + dz * cosR;
      u = rx * 0.5 + 0.5;
      v = rz * 0.5 + 0.5;
      if (u < 0 || u > 1 || v < 0 || v > 1) return 0;
    } else {
      const tileScale = Math.max(0.25, mask.repeat) / Math.max(2, radius * 2);
      const dx = (wx - strokeOriginX) * tileScale;
      const dz = (wz - strokeOriginZ) * tileScale;
      const rx = dx * cosR - dz * sinR;
      const rz = dx * sinR + dz * cosR;
      u = ((rx % 1) + 1) % 1;
      v = ((rz % 1) + 1) % 1;
    }

    // Bilinear sample
    const fx = u * (buf.width - 1);
    const fy = v * (buf.height - 1);
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const ix1 = Math.min(buf.width - 1, ix + 1);
    const iy1 = Math.min(buf.height - 1, iy + 1);
    const tx = fx - ix;
    const ty = fy - iy;

    const s00 = buf.data[iy * buf.width + ix];
    const s10 = buf.data[iy * buf.width + ix1];
    const s01 = buf.data[iy1 * buf.width + ix];
    const s11 = buf.data[iy1 * buf.width + ix1];
    const sx0 = s00 + (s10 - s00) * tx;
    const sx1 = s01 + (s11 - s01) * tx;
    let alpha = sx0 + (sx1 - sx0) * ty;

    if (mask.invert) alpha = 1 - alpha;
    return 1 - mask.influence + alpha * mask.influence;
  }
}

export const sharedBrushMaskSampler = new BrushMaskSampler();
