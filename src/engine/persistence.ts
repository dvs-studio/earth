import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import {
  detectTunnelPerimeterApertures,
  generateBridgeMesh,
  generateRoadMesh,
} from './PathSystem';
import { CELL_SIZE, GRID_SIZE, TerrainDocument, WORLD_SIZE } from './TerrainDocument';
import { ProjectManifestV1, SceneExportOptions } from './types';
import {
  buildCompositeVegetationCardTexture,
  compileProceduralCardCluster,
  generateStarterFlowerBlossomRgba,
  generateStarterGrassBladeRgba,
  groupVegetationForExport,
} from './VegetationSystem';
import { buildVolcanicPinMesh } from './VolcanicPins';
import {
  buildFlatWaterExportMesh,
  buildFourSidedPerimeterFillMesh,
  buildWaterExportMaterialSpec,
  generatePureClayRgba,
  PERIMETER_FILL_NODE_NAME,
  PURE_CLAY_MATERIAL_NAME,
  TERRAIN_EXPORT_GROUP_NAME,
  WATER_SURFACE_NODE_NAME,
} from './WaterAndExport';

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

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c ^= bytes[i];
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcInput = out.subarray(4, 8 + data.length);
  dv.setUint32(8 + data.length, crc32(crcInput), false);
  return out;
}

/**
 * Encodes a 2D heightfield array as a valid 16-bit grayscale PNG (colorType=0, bitDepth=16).
 */
export function encodeHeightmap16BitPng(
  heights: Float32Array,
  width = GRID_SIZE,
  height = GRID_SIZE
): { pngBytes: Uint8Array; minY: number; maxY: number } {
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < heights.length; i++) {
    if (heights[i] < minY) minY = heights[i];
    if (heights[i] > maxY) maxY = heights[i];
  }
  if (!Number.isFinite(minY)) minY = 0;
  if (!Number.isFinite(maxY)) maxY = 1;
  const range = Math.max(1e-4, maxY - minY);

  const rowStride = 1 + width * 2; // filter byte (0) + uint16BE samples
  const raw = new Uint8Array(rowStride * height);
  for (let y = 0; y < height; y++) {
    const rowOff = y * rowStride;
    raw[rowOff] = 0; // None filter
    for (let x = 0; x < width; x++) {
      const h = heights[y * width + x];
      const norm = Math.max(0, Math.min(1, (h - minY) / range));
      const u16 = Math.round(norm * 65535);
      const pxOff = rowOff + 1 + x * 2;
      raw[pxOff] = (u16 >>> 8) & 0xff;
      raw[pxOff + 1] = u16 & 0xff;
    }
  }

  // Uncompressed zlib stream wrapping stored DEFLATE blocks (max 65535 bytes per block)
  const blocks: Uint8Array[] = [new Uint8Array([0x78, 0x01])];
  const maxBlock = 65535;
  for (let off = 0; off < raw.length; off += maxBlock) {
    const end = Math.min(raw.length, off + maxBlock);
    const len = end - off;
    const isFinal = end >= raw.length ? 1 : 0;
    const hdr = new Uint8Array(5);
    hdr[0] = isFinal;
    hdr[1] = len & 0xff;
    hdr[2] = (len >>> 8) & 0xff;
    const nlen = (~len) & 0xffff;
    hdr[3] = nlen & 0xff;
    hdr[4] = (nlen >>> 8) & 0xff;
    blocks.push(hdr, raw.subarray(off, end));
  }
  const adler = new Uint8Array(4);
  new DataView(adler.buffer).setUint32(0, adler32(raw), false);
  blocks.push(adler);

  const zlibLen = blocks.reduce((acc, b) => acc + b.length, 0);
  const zlibData = new Uint8Array(zlibLen);
  let cursor = 0;
  for (const b of blocks) {
    zlibData.set(b, cursor);
    cursor += b.length;
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 16; // 16-bit depth
  ihdr[9] = 0; // Grayscale
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = pngChunk('IHDR', ihdr);
  const idatChunk = pngChunk('IDAT', zlibData);
  const iendChunk = pngChunk('IEND', new Uint8Array(0));

  const pngBytes = new Uint8Array(sig.length + ihdrChunk.length + idatChunk.length + iendChunk.length);
  let p = 0;
  for (const part of [sig, ihdrChunk, idatChunk, iendChunk]) {
    pngBytes.set(part, p);
    p += part.length;
  }

  return { pngBytes, minY, maxY };
}

export function exportHeightmapPng(doc: TerrainDocument): { minY: number; maxY: number } {
  const { pngBytes, minY, maxY } = encodeHeightmap16BitPng(doc.heights, GRID_SIZE, GRID_SIZE);
  const slug = doc.projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'landscape';
  const pngCopy = new Uint8Array(pngBytes.length);
  pngCopy.set(pngBytes);
  const pngBlob = new Blob([pngCopy.buffer], { type: 'image/png' });
  triggerDownload(pngBlob, `${slug}-heightmap-${GRID_SIZE}x${GRID_SIZE}-16bit.png`);

  // Sidecar metadata JSON (PROJECT_FORMAT_AND_INTERCHANGE.md §6)
  const meta = {
    dimensions: [GRID_SIZE, GRID_SIZE],
    bitDepth: 16,
    colorType: 'grayscale',
    worldSizeMetres: WORLD_SIZE,
    sampleSpacingMetres: CELL_SIZE,
    origin: [-WORLD_SIZE / 2, 0, -WORLD_SIZE / 2],
    minHeightMetres: minY,
    maxHeightMetres: maxY,
    axisConvention: 'y-up-right-handed',
  };
  const metaBlob = new Blob([JSON.stringify(meta, null, 2)], { type: 'application/json' });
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

export async function exportConfiguredSceneAsGlb(params: {
  doc: TerrainDocument;
  sourceExportRoot: THREE.Object3D;
  options: SceneExportOptions;
  pureClayTex?: THREE.DataTexture | null;
  isSoftwareGl?: boolean;
  waterWaveTimeSec?: number;
  binary?: boolean;
}): Promise<{ exportedNodes: string[]; triangleCount: number }> {
  const {
    doc,
    sourceExportRoot,
    options,
    pureClayTex = null,
    binary = true,
  } = params;

  const tempGroup = new THREE.Group();
  tempGroup.name = 'LandscaperExportScene';
  const tempGeos: THREE.BufferGeometry[] = [];
  const tempMats: THREE.Material[] = [];
  const tempTexs: THREE.Texture[] = [];
  const exportedNodes: string[] = [];
  let triangleCount = 0;

  try {
    if (options.includeTerrainHeight) {
      const terrainCarrier = new THREE.Group();
      terrainCarrier.name = TERRAIN_EXPORT_GROUP_NAME;
      for (const child of sourceExportRoot.children) {
        if (
          child.name === WATER_SURFACE_NODE_NAME ||
          child.name === PERIMETER_FILL_NODE_NAME ||
          child.name === 'PathMeshes' ||
          child.name === 'VegetationGroups'
        ) {
          continue;
        }
        const clone = child.clone(true);
        terrainCarrier.add(clone);
      }
      tempGroup.add(terrainCarrier);
      exportedNodes.push(TERRAIN_EXPORT_GROUP_NAME);
    }

    // Export standalone Road and Bridge construction meshes cleanly without mutating terrain
    for (const path of doc.paths) {
      if (path.enabled === false || path.points.length < 2) continue;
      if (path.kind !== 'road' && path.kind !== 'bridge') continue;
      const built =
        path.kind === 'road'
          ? generateRoadMesh(path, (wx, wz) => doc.sampleHeightBilinear(wx, wz))
          : generateBridgeMesh(path, (wx, wz) => doc.sampleHeightBilinear(wx, wz));
      if (!built || built.triangleCount === 0) continue;

      const meshGeo = new THREE.BufferGeometry();
      meshGeo.setAttribute('position', new THREE.BufferAttribute(built.positions, 3));
      meshGeo.setAttribute('normal', new THREE.BufferAttribute(built.normals, 3));
      meshGeo.setAttribute('uv', new THREE.BufferAttribute(built.uvs, 2));
      meshGeo.setIndex(new THREE.BufferAttribute(built.indices, 1));
      meshGeo.computeVertexNormals();
      meshGeo.computeBoundingBox();
      meshGeo.computeBoundingSphere();

      const meshMat = new THREE.MeshStandardMaterial({
        name: `${built.name}_Mat_${built.materialId}`,
        color: new THREE.Color(path.kind === 'bridge' ? '#7a624b' : '#585e68'),
        roughness: 0.85,
        metalness: 0.06,
        side: THREE.DoubleSide,
      });

      const node = new THREE.Mesh(meshGeo, meshMat);
      node.name = built.name;
      tempGroup.add(node);
      tempGeos.push(meshGeo);
      tempMats.push(meshMat);
      exportedNodes.push(built.name);
      triangleCount += built.triangleCount;
    }

    if (options.includeWaterSurface) {
      const waterBuilt = buildFlatWaterExportMesh(doc.environment);
      const waterSpec = buildWaterExportMaterialSpec(doc.environment);
      const waterGeo = new THREE.BufferGeometry();
      waterGeo.setAttribute('position', new THREE.BufferAttribute(waterBuilt.positions, 3));
      waterGeo.setAttribute('normal', new THREE.BufferAttribute(waterBuilt.normals, 3));
      waterGeo.setAttribute('uv', new THREE.BufferAttribute(waterBuilt.uvs, 2));
      waterGeo.setIndex(new THREE.BufferAttribute(waterBuilt.indices, 1));
      waterGeo.computeBoundingBox();
      waterGeo.computeBoundingSphere();

      const waterExportMat = new THREE.MeshStandardMaterial({
        name: waterSpec.name,
        color: new THREE.Color(waterSpec.colorHex),
        roughness: waterSpec.roughness,
        metalness: waterSpec.metalness,
        transparent: waterSpec.transparent,
        opacity: waterSpec.opacity,
        depthWrite: waterSpec.depthWrite,
        side: THREE.DoubleSide,
      });

      const waterExportMesh = new THREE.Mesh(waterGeo, waterExportMat);
      waterExportMesh.name = WATER_SURFACE_NODE_NAME;
      tempGroup.add(waterExportMesh);

      tempGeos.push(waterGeo);
      tempMats.push(waterExportMat);
      exportedNodes.push(WATER_SURFACE_NODE_NAME);
      triangleCount += waterBuilt.triangleCount;
    }

    if (options.perimeterFill.enabled) {
      const bottomY = options.perimeterFill.bottomLevel - options.perimeterFill.downwardDepth;
      const apertures = detectTunnelPerimeterApertures(doc.paths, WORLD_SIZE, bottomY);
      const fillBuilt = buildFourSidedPerimeterFillMesh(
        doc.heights,
        GRID_SIZE,
        WORLD_SIZE,
        options.perimeterFill,
        apertures
      );
      const fillGeo = new THREE.BufferGeometry();
      fillGeo.setAttribute('position', new THREE.BufferAttribute(fillBuilt.positions, 3));
      fillGeo.setAttribute('normal', new THREE.BufferAttribute(fillBuilt.normals, 3));
      fillGeo.setAttribute('uv', new THREE.BufferAttribute(fillBuilt.uvs, 2));
      fillGeo.setIndex(new THREE.BufferAttribute(fillBuilt.indices, 1));
      fillGeo.computeBoundingBox();
      fillGeo.computeBoundingSphere();

      let clayMap = pureClayTex;
      if (!clayMap) {
        const size = 128;
        clayMap = new THREE.DataTexture(generatePureClayRgba(size), size, size, THREE.RGBAFormat);
        clayMap.colorSpace = THREE.SRGBColorSpace;
        clayMap.wrapS = THREE.RepeatWrapping;
        clayMap.wrapT = THREE.RepeatWrapping;
        clayMap.needsUpdate = true;
        tempTexs.push(clayMap);
      }

      const clayMat = new THREE.MeshStandardMaterial({
        name: PURE_CLAY_MATERIAL_NAME,
        map: clayMap,
        roughness: 0.9,
        metalness: 0.02,
      });

      const fillMesh = new THREE.Mesh(fillGeo, clayMat);
      fillMesh.name = PERIMETER_FILL_NODE_NAME;
      tempGroup.add(fillMesh);

      tempGeos.push(fillGeo);
      tempMats.push(clayMat);
      exportedNodes.push(PERIMETER_FILL_NODE_NAME);
      triangleCount += fillBuilt.triangleCount;
    }

    const enabledVolcanic = doc.volcanicPins.filter((p) => p.enabled !== false);
    if (enabledVolcanic.length > 0) {
      let clayMap = pureClayTex;
      if (!clayMap) {
        const size = 128;
        clayMap = new THREE.DataTexture(generatePureClayRgba(size), size, size, THREE.RGBAFormat);
        clayMap.colorSpace = THREE.SRGBColorSpace;
        clayMap.wrapS = THREE.RepeatWrapping;
        clayMap.wrapT = THREE.RepeatWrapping;
        clayMap.needsUpdate = true;
        tempTexs.push(clayMap);
      }

      const volcanicGroup = new THREE.Group();
      volcanicGroup.name = 'VolcanicFeatures';
      const volcanicMat = new THREE.MeshStandardMaterial({
        name: 'VolcanicPureClaySubstrateMat',
        map: clayMap,
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.03,
        side: THREE.DoubleSide,
      });
      tempMats.push(volcanicMat);

      for (const pin of enabledVolcanic) {
        const built = buildVolcanicPinMesh(pin);
        if (built.triangleCount === 0) continue;
        const vGeo = new THREE.BufferGeometry();
        vGeo.setAttribute('position', new THREE.BufferAttribute(built.positions, 3));
        vGeo.setAttribute('normal', new THREE.BufferAttribute(built.normals, 3));
        vGeo.setAttribute('uv', new THREE.BufferAttribute(built.uvs, 2));
        vGeo.setAttribute('color', new THREE.BufferAttribute(built.colors, 3));
        vGeo.setIndex(new THREE.BufferAttribute(built.indices, 1));
        vGeo.computeVertexNormals();
        vGeo.computeBoundingBox();
        vGeo.computeBoundingSphere();

        const vMesh = new THREE.Mesh(vGeo, volcanicMat);
        vMesh.name = `VolcanicPin_${pin.pinType}_${pin.id}`;
        volcanicGroup.add(vMesh);
        tempGeos.push(vGeo);
        triangleCount += built.triangleCount;
      }

      if (volcanicGroup.children.length > 0) {
        tempGroup.add(volcanicGroup);
        exportedNodes.push('VolcanicFeatures');
      }
    }

    const vegExportGroups = groupVegetationForExport(doc.vegetationSystem.particleLayers);
    if (vegExportGroups.length > 0) {
      const vegRoot = new THREE.Group();
      vegRoot.name = 'VegetationGroups';
      const dummyObj = new THREE.Object3D();

      for (const grp of vegExportGroups) {
        if (grp.sourceKind === 'procedural-cards' && grp.templateId) {
          const tpl = doc.vegetationSystem.templates.find((t) => t.id === grp.templateId);
          if (!tpl) continue;
          const compiled = compileProceduralCardCluster(tpl);
          const gRgba = generateStarterGrassBladeRgba(128);
          const fRgba = generateStarterFlowerBlossomRgba(128);
          const atlas = buildCompositeVegetationCardTexture(gRgba, 128, 128, fRgba, 128, 128, tpl, 128);
          const tex = new THREE.DataTexture(atlas.rgba, atlas.width, atlas.height, THREE.RGBAFormat);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.needsUpdate = true;
          tempTexs.push(tex);

          const posArr: number[] = [];
          const normArr: number[] = [];
          const uvArr: number[] = [];
          const colArr: number[] = [];
          const idxArr: number[] = [];
          let vOffset = 0;

          for (const q of compiled.cardQuads) {
            const halfW = q.width * 0.5;
            const yaw = (q.yawDeg * Math.PI) / 180;
            const tilt = (q.tiltDeg * Math.PI) / 180;
            const cosY = Math.cos(yaw);
            const sinY = Math.sin(yaw);
            const topShift = Math.sin(tilt) * q.height;
            const u0 = q.isFlower ? 0.52 : 0.02;
            const u1 = q.isFlower ? 0.98 : 0.48;

            const corners = [
              [-halfW, 0, 0, u0, 1],
              [halfW, 0, 0, u1, 1],
              [halfW, q.height, topShift, u1, 0],
              [-halfW, q.height, topShift, u0, 0],
            ];
            const nx = -sinY;
            const nz = cosY;
            for (const [lx, ly, lz, u, v] of corners) {
              const rx = lx * cosY - lz * sinY + q.offsetX;
              const rz = lx * sinY + lz * cosY + q.offsetZ;
              posArr.push(rx, ly, rz);
              normArr.push(nx, 0.25, nz);
              uvArr.push(u, v);
              colArr.push(q.colorMul[0], q.colorMul[1], q.colorMul[2]);
            }
            idxArr.push(
              vOffset,
              vOffset + 1,
              vOffset + 2,
              vOffset,
              vOffset + 2,
              vOffset + 3
            );
            vOffset += 4;
          }

          const cardGeo = new THREE.BufferGeometry();
          cardGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
          cardGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
          cardGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
          cardGeo.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
          cardGeo.setIndex(idxArr);
          cardGeo.computeVertexNormals();
          cardGeo.computeBoundingBox();
          cardGeo.computeBoundingSphere();
          tempGeos.push(cardGeo);

          const cardMat = new THREE.MeshStandardMaterial({
            name: `${grp.groupName}_Mat`,
            map: tex,
            vertexColors: true,
            alphaTest: tpl.alphaThreshold,
            side: THREE.DoubleSide,
            roughness: 0.85,
            metalness: 0.02,
          });
          tempMats.push(cardMat);

          const instMesh = new THREE.InstancedMesh(cardGeo, cardMat, grp.instances.length);
          instMesh.name = grp.groupName;
          grp.instances.forEach((inst, i) => {
            dummyObj.position.set(inst.x, inst.y, inst.z);
            dummyObj.rotation.set(0, inst.yaw, 0);
            dummyObj.scale.setScalar(inst.scale);
            dummyObj.updateMatrix();
            instMesh.setMatrixAt(i, dummyObj.matrix);
          });
          instMesh.instanceMatrix.needsUpdate = true;
          vegRoot.add(instMesh);
          exportedNodes.push(grp.groupName);
          triangleCount += compiled.cardQuads.length * 2 * grp.instances.length;
        } else if (grp.sourceKind === 'glb-vegetation') {
          const proxyGeo = new THREE.ConeGeometry(0.85, 2.2, 6);
          proxyGeo.translate(0, 1.1, 0);
          tempGeos.push(proxyGeo);
          const proxyMat = new THREE.MeshStandardMaterial({
            name: `${grp.groupName}_Mat`,
            color: new THREE.Color(grp.glbKind === 'rock' ? '#706e6a' : '#2f5e36'),
            roughness: 0.88,
            metalness: 0.04,
          });
          tempMats.push(proxyMat);

          const instMesh = new THREE.InstancedMesh(proxyGeo, proxyMat, grp.instances.length);
          instMesh.name = grp.groupName;
          grp.instances.forEach((inst, i) => {
            dummyObj.position.set(inst.x, inst.y, inst.z);
            dummyObj.rotation.set(0, inst.yaw, 0);
            dummyObj.scale.setScalar(inst.scale);
            dummyObj.updateMatrix();
            instMesh.setMatrixAt(i, dummyObj.matrix);
          });
          instMesh.instanceMatrix.needsUpdate = true;
          vegRoot.add(instMesh);
          exportedNodes.push(grp.groupName);
          triangleCount += 6 * 2 * grp.instances.length;
        }
      }

      if (vegRoot.children.length > 0) {
        tempGroup.add(vegRoot);
      }
    }

    if (exportedNodes.length === 0) {
      throw new Error('Select at least one export component (Terrain, Water, or Clay Perimeter Fill).');
    }

    await exportSceneAsGlb(tempGroup, doc.projectName, binary);
    return { exportedNodes, triangleCount };
  } finally {
    tempGeos.forEach((g) => g.dispose());
    tempMats.forEach((m) => m.dispose());
    tempTexs.forEach((t) => t.dispose());
  }
}
