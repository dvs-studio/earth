import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { CELL_SIZE, GRID_SIZE, TerrainDocument, WORLD_SIZE } from './TerrainDocument';
import { ProjectManifestV1 } from './types';

const DB_NAME = 'landscaper-3d-store';
const STORE_NAME = 'projects';
const AUTOSAVE_KEY = 'active-project';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveAutosave(doc: TerrainDocument): Promise<void> {
  try {
    const db = await openDb();
    const manifest = doc.toManifest();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(manifest, AUTOSAVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn('IndexedDB autosave skipped:', err);
  }
}

export async function loadAutosave(): Promise<ProjectManifestV1 | null> {
  try {
    const db = await openDb();
    const res = await new Promise<ProjectManifestV1 | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(AUTOSAVE_KEY);
      req.onsuccess = () => resolve((req.result as ProjectManifestV1) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res;
  } catch {
    return null;
  }
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportProjectEarthFile(doc: TerrainDocument): void {
  const manifest = doc.toManifest();
  const json = JSON.stringify(manifest, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const slug = doc.projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'landscape';
  triggerDownload(blob, `${slug}.earth.json`);
}


const PNG_CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function pngCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = PNG_CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const output = new Uint8Array(12 + data.length);
  const view = new DataView(output.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) output[4 + i] = type.charCodeAt(i);
  output.set(data, 8);
  view.setUint32(8 + data.length, pngCrc32(output.subarray(4, 8 + data.length)), false);
  return output;
}

/** Export a lossless 16-bit grayscale PNG and a scale/origin metadata sidecar. */
export async function exportHeightmap16BitPng(doc: TerrainDocument): Promise<void> {
  const size = GRID_SIZE;
  let min = Infinity;
  let max = -Infinity;
  for (const value of doc.heights) { min = Math.min(min, value); max = Math.max(max, value); }
  const range = Math.max(0.001, max - min);
  const stride = 1 + size * 2;
  const raw = new Uint8Array(stride * size);
  for (let z = 0; z < size; z++) {
    const row = z * stride;
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const normalized = Math.max(0, Math.min(1, (doc.heights[z * size + x] - min) / range));
      const value = Math.round(normalized * 65535);
      const offset = row + 1 + x * 2;
      raw[offset] = value >>> 8;
      raw[offset + 1] = value & 0xff;
    }
  }

  if (typeof CompressionStream === 'undefined') throw new Error('16-bit PNG export requires browser CompressionStream support');
  const stream = new CompressionStream('deflate');
  const writer = stream.writable.getWriter();
  await writer.write(raw);
  await writer.close();
  const compressed = new Uint8Array(await new Response(stream.readable).arrayBuffer());
  const ihdr = new Uint8Array(13);
  const header = new DataView(ihdr.buffer);
  header.setUint32(0, size, false);
  header.setUint32(4, size, false);
  ihdr[8] = 16; // true 16-bit greyscale
  ihdr[9] = 0;
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const chunks = [makePngChunk('IHDR', ihdr), makePngChunk('IDAT', compressed), makePngChunk('IEND', new Uint8Array())];
  const pngParts: BlobPart[] = [signature.buffer as ArrayBuffer, ...chunks.map((chunk) => chunk.buffer as ArrayBuffer)];
  const png = new Blob(pngParts, { type: 'image/png' });
  const slug = doc.projectName.toLowerCase().replace(/[^a-z0-9_-]+/g, '-') || 'landscape';
  triggerDownload(png, `${slug}-heightmap-16bit.png`);
  const metadata = {
    format: 'landscaper3d-heightmap-sidecar', version: '1.0.0', dimensions: { width: size, height: size },
    sampleSpacingMeters: CELL_SIZE, worldSizeMeters: WORLD_SIZE, origin: [-WORLD_SIZE / 2, 0, -WORLD_SIZE / 2],
    axisConvention: 'Y-up right-handed', bitDepth: 16, minElevationMeters: min, maxElevationMeters: max, verticalScaleMeters: range,
  };
  triggerDownload(new Blob([JSON.stringify(metadata, null, 2)], { type: 'application/json' }), `${slug}-heightmap-meta.json`);
}

export function exportHeightmapPng(doc: TerrainDocument): { minY: number; maxY: number } {
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < doc.heights.length; i++) {
    if (doc.heights[i] < minY) minY = doc.heights[i];
    if (doc.heights[i] > maxY) maxY = doc.heights[i];
  }
  const range = Math.max(1e-4, maxY - minY);

  const canvas = document.createElement('canvas');
  canvas.width = GRID_SIZE;
  canvas.height = GRID_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to create 2D canvas for heightmap export');

  const img = ctx.createImageData(GRID_SIZE, GRID_SIZE);
  for (let i = 0; i < doc.heights.length; i++) {
    const norm = Math.max(0, Math.min(1, (doc.heights[i] - minY) / range));
    const v = Math.round(norm * 255);
    const p = i * 4;
    img.data[p] = v;
    img.data[p + 1] = v;
    img.data[p + 2] = v;
    img.data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  canvas.toBlob((blob) => {
    if (!blob) return;
    const slug = doc.projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'landscape';
    triggerDownload(blob, `${slug}-heightmap-${GRID_SIZE}x${GRID_SIZE}.png`);
  }, 'image/png');

  // Also emit sidecar metadata JSON as recommended in PROJECT_FORMAT_AND_INTERCHANGE.md §6
  const meta = {
    dimensions: [GRID_SIZE, GRID_SIZE],
    worldSizeMetres: WORLD_SIZE,
    sampleSpacingMetres: CELL_SIZE,
    minHeightMetres: minY,
    maxHeightMetres: maxY,
    axisConvention: 'y-up-right-handed',
  };
  const metaBlob = new Blob([JSON.stringify(meta, null, 2)], { type: 'application/json' });
  const slug = doc.projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'landscape';
  triggerDownload(metaBlob, `${slug}-heightmap-meta.json`);

  return { minY, maxY };
}

export async function importHeightmapImage(file: File, doc: TerrainDocument, maxScale = 24): Promise<number[]> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode heightmap image'));
      el.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = GRID_SIZE;
    canvas.height = GRID_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable');
    ctx.drawImage(img, 0, 0, GRID_SIZE, GRID_SIZE);
    const pixels = ctx.getImageData(0, 0, GRID_SIZE, GRID_SIZE).data;

    const beforeH = new Float32Array(doc.heights);
    const hIdx = new Uint32Array(doc.heights.length);
    for (let i = 0; i < hIdx.length; i++) hIdx[i] = i;

    for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
      const p = i * 4;
      const lum = (0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2]) / 255;
      doc.heights[i] = lum * maxScale - 2.0;
    }

    doc.computeAutoBiomeWeightsForRegion();
    doc.pushCommand({
      id: `cmd-${Date.now()}`,
      label: `Import Heightmap (${file.name})`,
      timestamp: Date.now(),
      heightIndices: hIdx,
      beforeHeights: beforeH,
      afterHeights: new Float32Array(doc.heights),
    });
    const allTiles = doc.chunks.map((c) => c.id);
    doc.markTilesDirty(allTiles);
    return allTiles;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportSceneAsGlb(
  exportRoot: THREE.Object3D,
  projectName: string,
  binary = true
): Promise<void> {
  const exporter = new GLTFExporter();
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'landscape';

  const result = await exporter.parseAsync(exportRoot, {
    binary,
    onlyVisible: true,
  });

  if (result instanceof ArrayBuffer) {
    const blob = new Blob([result], { type: 'model/gltf-binary' });
    triggerDownload(blob, `${slug}.glb`);
  } else {
    const json = JSON.stringify(result, null, 2);
    const blob = new Blob([json], { type: 'model/gltf+json' });
    triggerDownload(blob, `${slug}.gltf`);
  }
}
