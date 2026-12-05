import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('public/assets');
const groups = [
  { folder: 'brush-masks', kind: 'brush-mask', description: 'Grayscale alpha mask for shaping brush influence.' },
  { folder: 'brush-tiles', kind: 'brush-tile', description: 'Repeating grayscale detail pattern for brush strokes.' },
  { folder: 'textures', kind: 'texture', description: 'Colour surface texture for triplanar material painting.' },
  { folder: 'height-maps', kind: 'height', description: 'Grayscale height source for displacement and bump preview.' },
];
const supported = new Set(['.svg', '.png', '.jpg', '.jpeg', '.webp']);
const assets = [];

for (const group of groups) {
  const dir = path.join(root, group.folder);
  let entries = [];
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { continue; }
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!supported.has(ext)) continue;
    const stem = path.basename(entry.name, ext);
    assets.push({
      id: `${group.folder}/${stem}`,
      name: stem.replace(/[-_]+/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()),
      kind: group.kind,
      url: `/assets/${group.folder}/${encodeURIComponent(entry.name)}`,
      description: group.description,
    });
  }
}

assets.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
await writeFile(path.join(root, 'asset-manifest.json'), `${JSON.stringify({ version: 1, assets }, null, 2)}\n`, 'utf8');
console.log(`Indexed ${assets.length} Landscaper 3D library assets.`);
