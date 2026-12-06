import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_ASSETS = path.join(ROOT, 'public', 'assets');

// Deterministic toroidal periodic value noise for seamless procedural starter textures/tiles
function hash2(ix, iz, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function periodicNoise2D(u, v, period, seed) {
  const x = u * period;
  const y = v * period;
  const ix0 = Math.floor(x);
  const iy0 = Math.floor(y);
  const fx = x - ix0;
  const fy = y - iy0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix0 % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((iy0 % period) + period) % period;
  const y1 = (y0 + 1) % period;

  const v00 = hash2(x0, y0, seed);
  const v10 = hash2(x1, y0, seed);
  const v01 = hash2(x0, y1, seed);
  const v11 = hash2(x1, y1, seed);
  const nx0 = v00 + (v10 - v00) * sx;
  const nx1 = v01 + (v11 - v01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function periodicFbm(u, v, basePeriod, octaves, seed) {
  let amp = 0.5;
  let period = basePeriod;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * periodicNoise2D(u, v, period, seed + i * 97);
    norm += amp;
    period *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function writeRgbPng(rawRgbBuffer, width, height, outPath) {
  execFileSync(
    'convert',
    ['-size', `${width}x${height}`, '-depth', '8', 'rgb:-', '-strip', outPath],
    { input: rawRgbBuffer }
  );
}

function writeGray8Png(rawGrayBuffer, width, height, outPath) {
  execFileSync(
    'convert',
    ['-size', `${width}x${height}`, '-depth', '8', 'gray:-', '-strip', outPath],
    { input: rawGrayBuffer }
  );
}

function writeGray16Png(rawGray16BEBuffer, width, height, outPath) {
  execFileSync(
    'convert',
    ['-size', `${width}x${height}`, '-depth', '16', '-endian', 'MSB', 'gray:-', '-strip', outPath],
    { input: rawGray16BEBuffer }
  );
}

function readRgbRaw(imagePath, size) {
  return execFileSync('convert', [imagePath, '-resize', `${size}x${size}!`, '-depth', '8', 'rgb:-'], {
    maxBuffer: size * size * 4 + 1024,
  });
}

function derivePbrFromAlbedo(albedoPngPath, outDir, size, strength = 2.6, baseRoughness = 0.78) {
  const rgb = readRgbRaw(albedoPngPath, size);
  const count = size * size;
  const heightFloat = new Float32Array(count);

  let minL = Infinity;
  let maxL = -Infinity;
  for (let i = 0; i < count; i++) {
    const p = i * 3;
    const lum = (0.299 * rgb[p] + 0.587 * rgb[p + 1] + 0.114 * rgb[p + 2]) / 255;
    heightFloat[i] = lum;
    if (lum < minL) minL = lum;
    if (lum > maxL) maxL = lum;
  }
  const span = Math.max(0.05, maxL - minL);
  for (let i = 0; i < count; i++) {
    heightFloat[i] = (heightFloat[i] - minL) / span;
  }

  const heightBuf = Buffer.alloc(count);
  const normalBuf = Buffer.alloc(count * 3);
  const roughBuf = Buffer.alloc(count);
  const aoBuf = Buffer.alloc(count);

  const at = (x, y) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heightFloat[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const h = heightFloat[i];
      heightBuf[i] = clampByte(h * 255);

      // Toroidal 3x3 Sobel for OpenGL +Y tangent-space normal
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);
      // OpenGL +Y normal: Y points up in UV space (image y goes down, so +dY raises ny)
      let nx = -dX * strength;
      let ny = dY * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const np = i * 3;
      normalBuf[np] = clampByte((nx * 0.5 + 0.5) * 255);
      normalBuf[np + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      normalBuf[np + 2] = clampByte((nz * 0.5 + 0.5) * 255);

      // Cavity AO & Roughness
      const avgNeighbors = (tl + t + tr + l + r + bl + b + br) / 8;
      const cavity = Math.max(0, avgNeighbors - h);
      const ao = Math.max(0.25, Math.min(1, 1.0 - cavity * 2.2 - (1 - h) * 0.15));
      aoBuf[i] = clampByte(ao * 255);

      const rough = Math.max(0.2, Math.min(0.98, baseRoughness + (1 - h) * 0.16 - cavity * 0.1));
      roughBuf[i] = clampByte(rough * 255);
    }
  }

  writeGray8Png(heightBuf, size, size, path.join(outDir, 'height.png'));
  writeRgbPng(normalBuf, size, size, path.join(outDir, 'normal.png'));
  writeGray8Png(roughBuf, size, size, path.join(outDir, 'roughness.png'));
  writeGray8Png(aoBuf, size, size, path.join(outDir, 'ao.png'));

  // Measure horizontal & vertical edge continuity
  let edgeDiffSum = 0;
  for (let y = 0; y < size; y++) {
    const lIdx = (y * size) * 3;
    const rIdx = (y * size + (size - 1)) * 3;
    edgeDiffSum +=
      Math.abs(rgb[lIdx] - rgb[rIdx]) +
      Math.abs(rgb[lIdx + 1] - rgb[rIdx + 1]) +
      Math.abs(rgb[lIdx + 2] - rgb[rIdx + 2]);
  }
  const meanEdgeDelta = Number((edgeDiffSum / (size * 3)).toFixed(2));
  return { minL: Number(minL.toFixed(3)), maxL: Number(maxL.toFixed(3)), meanEdgeDelta };
}

function generateProceduralAlbedo(id, cA, cB, cC, seed, size, mode) {
  const buf = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = periodicFbm(u, v, 6, 5, seed);
      const n2 = periodicFbm(u, v, 18, 3, seed + 501);
      let t = n1 * 0.72 + n2 * 0.28;
      if (mode === 'slate') {
        const layer = Math.sin((u * 3 + v * 5 + n1 * 1.4) * Math.PI * 2) * 0.5 + 0.5;
        t = t * 0.6 + layer * 0.4;
      } else if (mode === 'gravel') {
        const pebble = Math.pow(periodicNoise2D(u, v, 24, seed + 77), 1.6);
        t = t * 0.55 + pebble * 0.45;
      }
      const p = (y * size + x) * 3;
      const mixA = t < 0.5 ? t * 2 : 1;
      const mixB = t >= 0.5 ? (t - 0.5) * 2 : 0;
      const r = (cA[0] + (cB[0] - cA[0]) * mixA) * (1 - mixB) + cC[0] * mixB;
      const g = (cA[1] + (cB[1] - cA[1]) * mixA) * (1 - mixB) + cC[1] * mixB;
      const b = (cA[2] + (cB[2] - cA[2]) * mixA) * (1 - mixB) + cC[2] * mixB;
      buf[p] = clampByte(r);
      buf[p + 1] = clampByte(g);
      buf[p + 2] = clampByte(b);
    }
  }
  return buf;
}

function generateBrushMask(type, size = 512) {
  const buf = Buffer.alloc(size * size);
  for (let y = 0; y < size; y++) {
    const ny = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      const r = Math.hypot(nx, ny);
      const ang = Math.atan2(ny, nx);
      const n = periodicFbm(x / size, y / size, 6, 4, 303);
      let val = 0;

      if (type === 'hard-round') {
        val = r < 0.78 ? 1 : r < 0.86 ? 1 - (r - 0.78) / 0.08 : 0;
      } else if (type === 'soft-round') {
        const u = Math.min(1, r / 0.92);
        val = 1 - u * u * (3 - 2 * u);
      } else if (type === 'oval') {
        const er = Math.hypot(nx * 0.88, ny * 1.45);
        const u = Math.min(1, er / 0.88);
        val = 1 - u * u * (3 - 2 * u);
      } else if (type === 'chisel') {
        const d = Math.max(Math.abs(nx * 0.9 + ny * 0.35) * 1.15, Math.abs(ny * 1.45));
        val = d < 0.65 ? 1 : d < 0.85 ? 1 - (d - 0.65) / 0.2 : 0;
      } else if (type === 'ridge') {
        const fall = Math.max(0, 1 - r / 0.92);
        const spine = Math.exp(-Math.pow((ny + (n - 0.5) * 0.45) * 3.8, 2));
        val = fall * spine;
      } else if (type === 'crack') {
        const fall = Math.max(0, 1 - r / 0.9);
        const vein = Math.max(0, 1 - Math.abs(n - 0.5) * 9.0);
        val = fall * vein;
      } else if (type === 'chipped-edge') {
        const edge = 0.76 - (n - 0.5) * 0.36;
        val = r < edge ? 1 : Math.max(0, 1 - (r - edge) / 0.14);
      } else if (type === 'cloud') {
        const fall = Math.max(0, 1 - r / 0.92);
        val = Math.pow(fall, 1.3) * (0.45 + n * 0.75);
      } else if (type === 'grass-clump') {
        const blades = Math.sin(ang * 14 + n * 4) * 0.5 + 0.5;
        const fall = Math.max(0, 1 - r / 0.88);
        val = fall * (0.35 + 0.65 * blades);
      } else if (type === 'leaf-cluster') {
        const lobes = Math.cos(ang * 5 + n * 2.5) * 0.18 + 0.7;
        val = r < lobes ? Math.max(0.2, 1 - r * 0.4) * (0.5 + 0.5 * n) : 0;
      } else if (type === 'speckle') {
        const fall = Math.max(0, 1 - r / 0.92);
        const grain = periodicNoise2D(x / size, y / size, 32, 919);
        val = fall * (grain > 0.52 ? (grain - 0.52) * 2.1 : 0);
      }

      buf[y * size + x] = clampByte(Math.max(0, Math.min(1, val)) * 255);
    }
  }
  return buf;
}

function generateBrushTile(type, size = 512) {
  const buf = Buffer.alloc(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = periodicFbm(u, v, 8, 4, 411);
      const n2 = periodicFbm(u, v, 24, 3, 733);
      let val = n1;
      if (type === 'rock-grain') val = n1 * 0.55 + n2 * 0.45;
      else if (type === 'fine-cracks') val = 1 - Math.min(1, Math.abs(n1 - 0.5) * 7.5);
      else if (type === 'gravel-flecks') val = Math.pow(periodicNoise2D(u, v, 28, 121), 1.8);
      else if (type === 'grass-fibres') val = periodicFbm(u * 2, v * 0.5, 16, 3, 522);
      else if (type === 'leaf-noise') val = Math.max(0, Math.min(1, (n2 - 0.3) * 1.7));
      else if (type === 'soil-grain') val = n1 * 0.4 + n2 * 0.6;
      else if (type === 'erosion-streaks') val = periodicFbm(u * 0.5, v * 2.5, 10, 4, 833);
      else if (type === 'sparse-speckles') {
        const g = periodicNoise2D(u, v, 36, 991);
        val = g > 0.72 ? (g - 0.72) * 3.5 : 0;
      }
      buf[y * size + x] = clampByte(Math.max(0, Math.min(1, val)) * 255);
    }
  }
  return buf;
}

function generateHeightMap16(type, size = 512) {
  const buf = Buffer.alloc(size * size * 2);
  for (let y = 0; y < size; y++) {
    const ny = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      const n = periodicFbm(x / size, y / size, 4, 5, 606);
      let h = n;
      if (type === 'rolling-hills') {
        h = n * 0.8 + 0.1;
      } else if (type === 'plateau') {
        const d = Math.hypot(nx * 0.9, ny * 0.9) + (n - 0.5) * 0.35;
        h = Math.max(0, Math.min(1, 1 - Math.pow(d, 2.6)));
        h = Math.min(0.85, h * 1.15);
      } else if (type === 'valley-erosion') {
        const trough = Math.exp(-Math.pow((nx + (n - 0.5) * 0.5) * 2.4, 2));
        h = Math.max(0, Math.min(1, (1 - trough) * 0.78 + n * 0.22));
      }
      const u16 = Math.max(0, Math.min(65535, Math.round(h * 65535)));
      buf.writeUInt16BE(u16, (y * size + x) * 2);
    }
  }
  return buf;
}

async function main() {
  const dirs = [
    path.join(PUBLIC_ASSETS, 'textures'),
    path.join(PUBLIC_ASSETS, 'brush-masks'),
    path.join(PUBLIC_ASSETS, 'brush-tiles'),
    path.join(PUBLIC_ASSETS, 'height-maps'),
    path.join(PUBLIC_ASSETS, 'provenance'),
  ];
  for (const d of dirs) await fs.mkdir(d, { recursive: true });

  const logEntries = [];
  const dateStr = new Date().toISOString();
  const modelNote = 'AI Studio generate_image (Gemini 4 Hydrogen session; 6-call turn cap)';

  // 1. Convert & derive PBR sets for the 4 AI-generated material albedos
  const aiMaterials = [
    {
      id: 'alpine-rock',
      src: 'src/assets/images/alpine_rock_albedo_1796587271398.jpg',
      roughness: 0.82,
      prompt: 'Seamless top-down orthographic scan of weathered alpine grey limestone rock surface.',
    },
    {
      id: 'granite',
      src: 'src/assets/images/granite_rock_albedo_1796587271442.jpg',
      roughness: 0.76,
      prompt: 'Seamless top-down orthographic scan of speckled natural grey and feldspar granite rock surface.',
    },
    {
      id: 'sandstone',
      src: 'src/assets/images/sandstone_surface_albedo_1796587272745.jpg',
      roughness: 0.84,
      prompt: 'Seamless top-down orthographic scan of natural warm ochre and terracotta sedimentary sandstone surface.',
    },
    {
      id: 'moss-lichen',
      src: 'src/assets/images/moss_soil_albedo_1796587273255.jpg',
      roughness: 0.88,
      prompt: 'Seamless top-down orthographic scan of natural forest moss, lichen patches, and dark organic loam soil.',
    },
  ];

  for (const mat of aiMaterials) {
    const outDir = path.join(PUBLIC_ASSETS, 'textures', mat.id);
    await fs.mkdir(outDir, { recursive: true });
    const albedoPath = path.join(outDir, 'albedo.png');
    execFileSync('convert', [path.join(ROOT, mat.src), '-resize', '1024x1024!', '-strip', albedoPath]);
    const stats = derivePbrFromAlbedo(albedoPath, outDir, 1024, 2.8, mat.roughness);

    logEntries.push({
      assetId: `textures/${mat.id}/albedo`,
      category: 'textures',
      origin: 'ai-generated',
      modelId: modelNote,
      generatedAt: dateStr,
      prompt: mat.prompt,
      dimensions: '1024x1024',
      bitDepth: '8-bit sRGB PNG',
      validation: stats,
    });
    for (const mapName of ['normal', 'roughness', 'height', 'ao']) {
      logEntries.push({
        assetId: `textures/${mat.id}/${mapName}`,
        category: 'textures',
        origin: 'derived',
        derivedFrom: `textures/${mat.id}/albedo`,
        processing:
          mapName === 'normal'
            ? 'Toroidal 3x3 Sobel gradient, OpenGL +Y tangent-space normal'
            : `Deterministic luminance/cavity extraction (${mapName})`,
        normalConvention: mapName === 'normal' ? 'OpenGL +Y' : undefined,
        dimensions: '1024x1024',
      });
    }
  }

  // 2. Convert AI-generated height-map and brush-mask
  const ridgeOut = path.join(PUBLIC_ASSETS, 'height-maps', 'ridge.png');
  execFileSync('convert', [
    path.join(ROOT, 'src/assets/images/ridge_height_map_1796587273582.jpg'),
    '-resize',
    '1024x1024!',
    '-colorspace',
    'Gray',
    '-depth',
    '16',
    '-strip',
    ridgeOut,
  ]);
  logEntries.push({
    assetId: 'height-maps/ridge',
    category: 'height-maps',
    origin: 'ai-generated',
    modelId: modelNote,
    generatedAt: dateStr,
    prompt: 'Top-down orthographic grayscale mountain ridge heightmap.',
    dimensions: '1024x1024',
    bitDepth: '16-bit Grayscale PNG (converted from 1024x1024 JPEG)',
  });

  const rockMaskOut = path.join(PUBLIC_ASSETS, 'brush-masks', 'rock-cluster.png');
  execFileSync('convert', [
    path.join(ROOT, 'src/assets/images/rock_brush_mask_1796587273579.jpg'),
    '-resize',
    '512x512!',
    '-colorspace',
    'Gray',
    '-depth',
    '8',
    '-strip',
    rockMaskOut,
  ]);
  logEntries.push({
    assetId: 'brush-masks/rock-cluster',
    category: 'brush-masks',
    origin: 'ai-generated',
    modelId: modelNote,
    generatedAt: dateStr,
    prompt: 'Centered isolated black-and-white rock cluster sculpting brush alpha mask.',
    dimensions: '512x512',
    bitDepth: '8-bit Grayscale PNG',
  });

  // 3. Procedural starter PBR map sets for the remaining 4 materials (explicitly labeled procedural-starter)
  const procMaterials = [
    { id: 'slate', cA: [48, 54, 62], cB: [76, 84, 94], cC: [102, 110, 120], seed: 101, mode: 'slate', rough: 0.68 },
    { id: 'compact-soil', cA: [72, 54, 40], cB: [104, 80, 60], cC: [130, 106, 82], seed: 202, mode: 'soil', rough: 0.9 },
    { id: 'loam', cA: [52, 42, 32], cB: [84, 68, 48], cC: [112, 94, 66], seed: 303, mode: 'soil', rough: 0.92 },
    { id: 'weathered-gravel', cA: [90, 86, 80], cB: [128, 122, 112], cC: [164, 156, 144], seed: 404, mode: 'gravel', rough: 0.86 },
  ];

  for (const pm of procMaterials) {
    const outDir = path.join(PUBLIC_ASSETS, 'textures', pm.id);
    await fs.mkdir(outDir, { recursive: true });
    const albedoPath = path.join(outDir, 'albedo.png');
    const rgb = generateProceduralAlbedo(pm.id, pm.cA, pm.cB, pm.cC, pm.seed, 1024, pm.mode);
    writeRgbPng(rgb, 1024, 1024, albedoPath);
    const stats = derivePbrFromAlbedo(albedoPath, outDir, 1024, 2.4, pm.rough);
    logEntries.push({
      assetId: `textures/${pm.id}/*`,
      category: 'textures',
      origin: 'procedural-starter',
      processing: 'Toroidal periodic fBm albedo + derived OpenGL +Y normal/roughness/height/ao (awaiting AI batch replacement)',
      dimensions: '1024x1024',
      validation: stats,
    });
  }

  // 4. Procedural starter brush masks (11 remaining) + brush tiles (8) + height-maps (3)
  const procMasks = [
    'hard-round',
    'soft-round',
    'oval',
    'chisel',
    'ridge',
    'crack',
    'chipped-edge',
    'cloud',
    'grass-clump',
    'leaf-cluster',
    'speckle',
  ];
  for (const m of procMasks) {
    writeGray8Png(generateBrushMask(m, 512), 512, 512, path.join(PUBLIC_ASSETS, 'brush-masks', `${m}.png`));
    logEntries.push({
      assetId: `brush-masks/${m}`,
      category: 'brush-masks',
      origin: 'procedural-starter',
      dimensions: '512x512',
      bitDepth: '8-bit Grayscale PNG',
    });
  }

  const procTiles = [
    'rock-grain',
    'fine-cracks',
    'gravel-flecks',
    'grass-fibres',
    'leaf-noise',
    'soil-grain',
    'erosion-streaks',
    'sparse-speckles',
  ];
  for (const t of procTiles) {
    writeGray8Png(generateBrushTile(t, 512), 512, 512, path.join(PUBLIC_ASSETS, 'brush-tiles', `${t}.png`));
    logEntries.push({
      assetId: `brush-tiles/${t}`,
      category: 'brush-tiles',
      origin: 'procedural-starter',
      dimensions: '512x512',
      bitDepth: '8-bit Grayscale PNG (seamless toroidal)',
    });
  }

  for (const hm of ['rolling-hills', 'plateau', 'valley-erosion']) {
    writeGray16Png(generateHeightMap16(hm, 512), 512, 512, path.join(PUBLIC_ASSETS, 'height-maps', `${hm}.png`));
    logEntries.push({
      assetId: `height-maps/${hm}`,
      category: 'height-maps',
      origin: 'procedural-starter',
      dimensions: '512x512',
      bitDepth: '16-bit Grayscale PNG',
    });
  }

  const provenance = {
    schemaVersion: 1,
    generatedAt: dateStr,
    modelNote,
    summary: {
      aiGeneratedPrimaryFiles: 6,
      derivedSecondaryPbrMaps: 16,
      proceduralStarterEntries: procMaterials.length + procMasks.length + procTiles.length + 3,
      totalPbrSets: 8,
      totalBrushMasks: 12,
      totalBrushTiles: 8,
      totalHeightMaps: 4,
    },
    entries: logEntries,
  };

  await fs.writeFile(
    path.join(PUBLIC_ASSETS, 'provenance', 'generation-log.json'),
    `${JSON.stringify(provenance, null, 2)}\n`,
    'utf8'
  );
  console.log('Built complete public/assets library + provenance log.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
