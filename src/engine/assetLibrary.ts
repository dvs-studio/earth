export type LibraryAssetKind = 'brush-mask' | 'brush-tile' | 'texture' | 'height';

export interface LibraryAsset {
  id: string;
  name: string;
  kind: LibraryAssetKind;
  url: string;
  description: string;
}

export interface AssetManifest {
  version: 1;
  assets: LibraryAsset[];
}

export async function fetchAssetManifest(): Promise<AssetManifest> {
  const response = await fetch('/assets/asset-manifest.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Asset index unavailable (${response.status})`);
  const manifest = (await response.json()) as AssetManifest;
  if (manifest.version !== 1 || !Array.isArray(manifest.assets)) {
    throw new Error('Unsupported asset manifest format');
  }
  return manifest;
}

/** Loads an image as linear grayscale values for deterministic CPU brush sampling. */
export async function loadGrayscaleAsset(url: string, targetSize = 128): Promise<{ data: Float32Array; width: number; height: number }> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load brush image (${response.status})`);
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, targetSize / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(2, Math.round(bitmap.width * scale));
    const height = Math.max(2, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas 2D context is unavailable');
    context.drawImage(bitmap, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height).data;
    const data = new Float32Array(width * height);
    for (let i = 0; i < data.length; i++) {
      const p = i * 4;
      const luminance = (pixels[p] * 0.2126 + pixels[p + 1] * 0.7152 + pixels[p + 2] * 0.0722) / 255;
      data[i] = luminance * (pixels[p + 3] / 255);
    }
    return { data, width, height };
  } finally {
    bitmap.close();
  }
}
