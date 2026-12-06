import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_ASSETS_DIR = path.join(ROOT_DIR, 'public', 'assets');
const MANIFEST_PATH = path.join(PUBLIC_ASSETS_DIR, 'asset-manifest.json');
const PROVENANCE_PATH = path.join(PUBLIC_ASSETS_DIR, 'provenance', 'generation-log.json');

const CATEGORIES = ['brush-masks', 'brush-tiles', 'textures', 'height-maps'];
const SUPPORTED_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg']);

async function loadProvenanceMap() {
  const map = new Map();
  try {
    const raw = await fs.readFile(PROVENANCE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.entries)) {
      for (const entry of parsed.entries) {
        map.set(entry.assetId, entry);
      }
    }
  } catch {
    // Provenance optional
  }
  return map;
}

async function scanCategory(category, provenanceMap) {
  const dir = path.join(PUBLIC_ASSETS_DIR, category);
  let entries = [];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const items = [];
  for (const entry of entries) {
    if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!SUPPORTED_EXTS.has(ext)) continue;
      const base = path.basename(entry.name, ext);
      const id = `${category}/${base}`;
      const prov = provenanceMap.get(id);
      items.push({
        id,
        name: base.replace(/-/g, ' '),
        category,
        relativePath: `${category}/${entry.name}`,
        url: `/assets/${category}/${entry.name}`,
        format: ext.slice(1),
        origin: prov?.origin ?? 'unknown',
        dimensions: prov?.dimensions ?? null,
        tileable: category === 'brush-tiles' || category === 'textures',
      });
    } else if (entry.isDirectory() && category === 'textures') {
      const subDir = path.join(dir, entry.name);
      let subEntries = [];
      try {
        subEntries = await fs.readdir(subDir, { withFileTypes: true });
      } catch {
        continue;
      }
      const maps = {};
      for (const sub of subEntries) {
        if (!sub.isFile()) continue;
        const ext = path.extname(sub.name).toLowerCase();
        if (!SUPPORTED_EXTS.has(ext)) continue;
        const mapKey = path.basename(sub.name, ext).toLowerCase();
        maps[mapKey] = `/assets/textures/${entry.name}/${sub.name}`;
      }
      const previewUrl = maps.albedo || maps.color || Object.values(maps)[0];
      if (previewUrl) {
        const prov =
          provenanceMap.get(`textures/${entry.name}/albedo`) ??
          provenanceMap.get(`textures/${entry.name}/*`);
        items.push({
          id: `textures/${entry.name}`,
          name: entry.name.replace(/-/g, ' '),
          category,
          relativePath: `textures/${entry.name}`,
          url: previewUrl,
          maps,
          origin: prov?.origin ?? 'unknown',
          dimensions: prov?.dimensions ?? null,
          tileable: true,
        });
      }
    }
  }

  items.sort((a, b) => a.id.localeCompare(b.id));
  return items;
}

async function main() {
  await fs.mkdir(PUBLIC_ASSETS_DIR, { recursive: true });
  const provenanceMap = await loadProvenanceMap();
  const categories = {};
  let totalCount = 0;

  for (const category of CATEGORIES) {
    const items = await scanCategory(category, provenanceMap);
    categories[category] = items;
    totalCount += items.length;
  }

  const manifest = {
    version: 2,
    generatedAt: new Date().toISOString(),
    totalCount,
    categories,
  };

  await fs.writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`[assets:scan] Wrote ${MANIFEST_PATH} (${totalCount} assets indexed, schema v2)`);
}

main().catch((err) => {
  console.error('[assets:scan] Failed to generate asset manifest:', err);
  process.exit(1);
});
