import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildSurfaceNetsMesh } from './SurfaceNets';
import { sharedBrushMaskSampler } from './BrushMaskSampler';
import {
  CELL_SIZE,
  GRID_SIZE,
  HALF_WORLD,
  SDF_DIMS,
  SDF_ORIGIN,
  SDF_VOXEL_SIZE,
  TILE_CELLS,
  TILES_PER_SIDE,
  TerrainDocument,
  WORLD_SIZE,
} from './TerrainDocument';
import {
  BrushSettings,
  DiagnosticsState,
  HeightDisplacementSettings,
  InteractionMode,
  MaterialChannel,
  MaterialTool,
  PathTool,
  Point3,
  ScatterKind,
  ScatterTool,
  SplinePath,
  TerrainTool,
  TextureMixerLayer,
  ViewOverlay,
  VolumetricTool,
  WorkspaceMode,
} from './types';

export interface ActiveToolContext {
  workspace: WorkspaceMode;
  interactionMode: InteractionMode;
  terrainTool: TerrainTool;
  materialTool: MaterialTool;
  materialChannel: MaterialChannel;
  volumetricTool: VolumetricTool;
  pathTool: PathTool;
  scatterTool: ScatterTool;
  scatterKind: ScatterKind;
  brush: BrushSettings;
  overlay: ViewOverlay;
  showChunkBounds: boolean;
}

export interface ViewportCallbacks {
  onHeightSampled: (height: number) => void;
  onDocumentMutated: () => void;
  onDiagnostics: (diag: DiagnosticsState) => void;
  onHoverPoint: (pt: Point3 | null, slopeDeg: number | null) => void;
  onActivePathUpdated: () => void;
}

const _vec3A = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);

function detectSoftwareWebGL(): { isSoftware: boolean; rendererName: string; floatTex: boolean } {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return { isSoftware: true, rendererName: 'No WebGL 2', floatTex: false };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || 'WebGL 2 Device');
    const floatTex = Boolean(gl.getExtension('EXT_color_buffer_float'));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftware = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { isSoftware, rendererName: gpu, floatTex };
  } catch {
    return { isSoftware: true, rendererName: 'Unknown WebGL', floatTex: false };
  }
}

function createProceduralRockTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let s = 1337;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < size * size; i++) {
    const n = 205 + Math.floor((rand() - 0.5) * 44);
    const p = i * 4;
    img.data[p] = n;
    img.data[p + 1] = n;
    img.data[p + 2] = n;
    img.data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.needsUpdate = true;
  return tex;
}

export class TerrainViewportController {
  private container: HTMLElement;
  private doc: TerrainDocument;
  private callbacks: ViewportCallbacks;
  private toolContext: ActiveToolContext;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private rendererName: string;
  private floatTextures: boolean;

  private exportRoot: THREE.Group;
  private terrainGroup: THREE.Group;
  private tileMeshes: THREE.Mesh[] = [];
  private chunkBoundsGroup: THREE.Group;
  private terrainMaterial: THREE.MeshStandardMaterial;
  private fallbackWhiteTex: THREE.DataTexture;
  private textureLoader = new THREE.TextureLoader();
  private loadedTextureCache = new Map<string, THREE.Texture>();
  private terrainShaderUniforms: {
    uOverlayMode: { value: number };
    uWorldSize: { value: number };
    uChannelTex0: { value: THREE.Texture };
    uChannelTex1: { value: THREE.Texture };
    uChannelTex2: { value: THREE.Texture };
    uChannelTex3: { value: THREE.Texture };
    uChannelTexEnabled: { value: THREE.Vector4 };
    uChannelScale: { value: THREE.Vector4 };
    uChannelSharpness: { value: THREE.Vector4 };
    uChannelOpacity: { value: THREE.Vector4 };
    uHeightTex: { value: THREE.Texture };
    uHeightTexEnabled: { value: number };
    uDispScale: { value: number };
    uBumpStrength: { value: number };
  };

  private volumetricGroup: THREE.Group;
  private volumetricMesh: THREE.Mesh | null = null;
  private volumetricMaterial: THREE.MeshStandardMaterial;
  private volumetricTriangles = 0;

  private waterMesh: THREE.Mesh;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  private scatterGroup: THREE.Group;
  private pathsGroup: THREE.Group;
  private brushRing: THREE.Line;
  private volumetricBrushSphere: THREE.Mesh;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private isSculpting = false;
  private lastBrushPos: Point3 | null = null;
  private strokeOriginPos: Point3 | null = null;
  private activeHeightTouched = new Map<number, number>();
  private activeWeightTouched = new Map<number, number>();
  private activeSdfTouched = new Map<number, number>();
  private activePathId: string | null = null;

  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private lastRenderMs = 0;
  private disposed = false;

  // Smooth camera transition state
  private cameraTargetPos: THREE.Vector3 | null = null;
  private cameraTargetLook: THREE.Vector3 | null = null;
  private lastAnimTime = performance.now();

  constructor(
    container: HTMLElement,
    doc: TerrainDocument,
    initialContext: ActiveToolContext,
    callbacks: ViewportCallbacks
  ) {
    this.container = container;
    this.doc = doc;
    this.toolContext = initialContext;
    this.callbacks = callbacks;

    const probe = detectSoftwareWebGL();
    this.isSoftwareGl = probe.isSoftware;
    this.rendererName = probe.rendererName;
    this.floatTextures = probe.floatTex;

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color('#1a222c');
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2('#1a222c', doc.environment.fogDensity);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.4, 900);
    this.camera.position.set(78, 56, 86);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = doc.environment.exposure;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Studio RoomEnvironment reflection map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-point warm/cool outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight('#9ec5e8', '#3a342a', 0.65);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff2da', 2.4);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 260;
    const d = 82;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight('#6da3d6', 0.55);
    this.rimLight.position.set(-70, 35, -65);
    this.scene.add(this.rimLight);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 6, 0);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 240;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };

    this.controls.addEventListener('change', () => {
      this.requestRender();
    });
    this.controls.addEventListener('start', () => {
      this.cameraTargetPos = null;
      this.cameraTargetLook = null;
    });

    this.exportRoot = new THREE.Group();
    this.exportRoot.name = 'LandscaperScene';
    this.scene.add(this.exportRoot);

    this.terrainGroup = new THREE.Group();
    this.terrainGroup.name = 'TerrainChunks';
    this.exportRoot.add(this.terrainGroup);

    this.volumetricGroup = new THREE.Group();
    this.volumetricGroup.name = 'VolumetricSDF';
    this.exportRoot.add(this.volumetricGroup);

    this.scatterGroup = new THREE.Group();
    this.scatterGroup.name = 'ScatterInstances';
    this.exportRoot.add(this.scatterGroup);

    this.pathsGroup = new THREE.Group();
    this.pathsGroup.name = 'SplinePaths';
    this.scene.add(this.pathsGroup);

    this.chunkBoundsGroup = new THREE.Group();
    this.chunkBoundsGroup.visible = initialContext.showChunkBounds;
    this.scene.add(this.chunkBoundsGroup);

    const whitePx = new Uint8Array([255, 255, 255, 255]);
    this.fallbackWhiteTex = new THREE.DataTexture(whitePx, 1, 1, THREE.RGBAFormat);
    this.fallbackWhiteTex.needsUpdate = true;

    this.terrainShaderUniforms = {
      uOverlayMode: { value: 0 },
      uWorldSize: { value: WORLD_SIZE },
      uChannelTex0: { value: this.fallbackWhiteTex },
      uChannelTex1: { value: this.fallbackWhiteTex },
      uChannelTex2: { value: this.fallbackWhiteTex },
      uChannelTex3: { value: this.fallbackWhiteTex },
      uChannelTexEnabled: { value: new THREE.Vector4(0, 0, 0, 0) },
      uChannelScale: { value: new THREE.Vector4(0.08, 0.07, 0.09, 0.075) },
      uChannelSharpness: { value: new THREE.Vector4(4, 5, 3.5, 4.5) },
      uChannelOpacity: { value: new THREE.Vector4(1, 1, 1, 1) },
      uHeightTex: { value: this.fallbackWhiteTex },
      uHeightTexEnabled: { value: 0 },
      uDispScale: { value: 0 },
      uBumpStrength: { value: 0 },
    };

    const microTex = createProceduralRockTexture();
    microTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    this.terrainMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.04,
      map: microTex,
      envMapIntensity: 0.55,
    });
    this.configureTerrainShader(this.terrainMaterial);

    this.volumetricMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#736b62'),
      roughness: 0.88,
      metalness: 0.06,
      map: microTex,
      side: THREE.DoubleSide,
      envMapIntensity: 0.5,
    });

    // Water plane
    const waterGeo = new THREE.PlaneGeometry(WORLD_SIZE + 24, WORLD_SIZE + 24, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1d5c7a'),
      roughness: 0.14,
      metalness: 0.1,
      transparent: true,
      opacity: 0.78,
      clearcoat: this.isSoftwareGl ? 0 : 0.85,
      clearcoatRoughness: 0.12,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.name = 'WaterSurface';
    this.waterMesh.receiveShadow = !this.isSoftwareGl;
    this.exportRoot.add(this.waterMesh);

    // Terrain Brush Ring Cursor
    const ringGeo = new THREE.BufferGeometry();
    const segs = 64;
    const ringPos = new Float32Array((segs + 1) * 3);
    ringGeo.setAttribute('position', new THREE.BufferAttribute(ringPos, 3));
    const ringMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      depthTest: true,
      transparent: true,
      opacity: 0.92,
    });
    this.brushRing = new THREE.Line(ringGeo, ringMat);
    this.brushRing.visible = false;
    this.brushRing.renderOrder = 10;
    this.scene.add(this.brushRing);

    // Volumetric 3D Sphere Gizmo
    const sphereGeo = new THREE.SphereGeometry(1, 24, 16);
    const sphereMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    });
    this.volumetricBrushSphere = new THREE.Mesh(sphereGeo, sphereMat);
    this.volumetricBrushSphere.visible = false;
    this.scene.add(this.volumetricBrushSphere);

    this.initTileMeshes();
    this.rebuildAllTiles();
    this.rebuildVolumetricMesh();
    this.rebuildScatterInstances();
    this.rebuildPathOverlays();
    this.syncEnvironment();
    this.applyOverlaySettings();

    this.syncMixerVisuals(this.doc.textureMixerLayers, this.doc.heightDisplacement);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.requestRender();
    this.emitDiagnostics();
  }

  private async getOrLoadTexture(url: string, srgb: boolean): Promise<THREE.Texture | null> {
    const key = `${srgb ? 'srgb' : 'lin'}:${url}`;
    const cached = this.loadedTextureCache.get(key);
    if (cached) return cached;
    try {
      const tex = await this.textureLoader.loadAsync(url);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      tex.needsUpdate = true;
      this.loadedTextureCache.set(key, tex);
      return tex;
    } catch {
      return null;
    }
  }

  public syncMixerVisuals(
    layers: TextureMixerLayer[],
    displacement: HeightDisplacementSettings
  ): void {
    const anySolo = layers.some((l) => l.enabled && l.solo);
    const channelLayer: Array<TextureMixerLayer | undefined> = [undefined, undefined, undefined, undefined];
    for (const layer of layers) {
      if (!layer.enabled) continue;
      if (anySolo && !layer.solo) continue;
      channelLayer[layer.weightChannel] = layer;
    }

    const scales = [0.08, 0.07, 0.09, 0.075];
    const sharp = [4, 5, 3.5, 4.5];
    const op = [1, 1, 1, 1];
    const enabledArr = [0, 0, 0, 0];

    const texUniforms = [
      this.terrainShaderUniforms.uChannelTex0,
      this.terrainShaderUniforms.uChannelTex1,
      this.terrainShaderUniforms.uChannelTex2,
      this.terrainShaderUniforms.uChannelTex3,
    ];

    for (let c = 0; c < 4; c++) {
      const layer = channelLayer[c];
      if (!layer) {
        op[c] = 0;
        continue;
      }
      scales[c] = layer.worldScale;
      sharp[c] = layer.triplanarSharpness;
      op[c] = layer.opacity;
      if (layer.materialId) {
        const url = `/assets/textures/${layer.materialId}/albedo.png`;
        this.getOrLoadTexture(url, true).then((tex) => {
          if (this.disposed || !tex) return;
          texUniforms[c].value = tex;
          const vec = this.terrainShaderUniforms.uChannelTexEnabled.value;
          vec.setComponent(c, 1);
          this.requestRender();
        });
        const cached = this.loadedTextureCache.get(`srgb:${url}`);
        if (cached) {
          texUniforms[c].value = cached;
          enabledArr[c] = 1;
        }
      }
    }

    this.terrainShaderUniforms.uChannelTexEnabled.value.fromArray(enabledArr);
    this.terrainShaderUniforms.uChannelScale.value.fromArray(scales);
    this.terrainShaderUniforms.uChannelSharpness.value.fromArray(sharp);
    this.terrainShaderUniforms.uChannelOpacity.value.fromArray(op);

    if (displacement.previewEnabled && displacement.assetUrl) {
      this.terrainShaderUniforms.uDispScale.value = displacement.displacementScale;
      this.terrainShaderUniforms.uBumpStrength.value = displacement.bumpStrength;
      this.getOrLoadTexture(displacement.assetUrl, false).then((tex) => {
        if (this.disposed || !tex) return;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        this.terrainShaderUniforms.uHeightTex.value = tex;
        this.terrainShaderUniforms.uHeightTexEnabled.value = 1;
        this.requestRender();
      });
    } else {
      this.terrainShaderUniforms.uHeightTexEnabled.value = 0;
      this.terrainShaderUniforms.uDispScale.value = 0;
      this.terrainShaderUniforms.uBumpStrength.value = 0;
    }
    this.requestRender();
  }

  public async bakeCurrentHeightDisplacement(): Promise<number[]> {
    const url = this.doc.heightDisplacement.assetUrl;
    const scale = this.doc.heightDisplacement.displacementScale;
    if (!url || Math.abs(scale) < 1e-4) return [];

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load height relief map for bake'));
      el.src = url;
    });

    const w = Math.min(256, img.naturalWidth || 129);
    const h = Math.min(256, img.naturalHeight || 129);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    const samples = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      samples[i] = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255;
    }

    const dirtyTiles = this.doc.bakeHeightArray(
      samples,
      w,
      h,
      scale,
      `Bake Height Relief (${this.doc.heightDisplacement.assetName || 'map'})`
    );
    if (dirtyTiles.length > 0) {
      this.doc.heightDisplacement.previewEnabled = false;
      this.syncMixerVisuals(this.doc.textureMixerLayers, this.doc.heightDisplacement);
      this.rebuildTiles(dirtyTiles);
      this.rebuildScatterInstances();
    }
    return dirtyTiles;
  }

  private configureTerrainShader(mat: THREE.MeshStandardMaterial): void {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uOverlayMode = this.terrainShaderUniforms.uOverlayMode;
      shader.uniforms.uWorldSize = this.terrainShaderUniforms.uWorldSize;
      shader.uniforms.uChannelTex0 = this.terrainShaderUniforms.uChannelTex0;
      shader.uniforms.uChannelTex1 = this.terrainShaderUniforms.uChannelTex1;
      shader.uniforms.uChannelTex2 = this.terrainShaderUniforms.uChannelTex2;
      shader.uniforms.uChannelTex3 = this.terrainShaderUniforms.uChannelTex3;
      shader.uniforms.uChannelTexEnabled = this.terrainShaderUniforms.uChannelTexEnabled;
      shader.uniforms.uChannelScale = this.terrainShaderUniforms.uChannelScale;
      shader.uniforms.uChannelSharpness = this.terrainShaderUniforms.uChannelSharpness;
      shader.uniforms.uChannelOpacity = this.terrainShaderUniforms.uChannelOpacity;
      shader.uniforms.uHeightTex = this.terrainShaderUniforms.uHeightTex;
      shader.uniforms.uHeightTexEnabled = this.terrainShaderUniforms.uHeightTexEnabled;
      shader.uniforms.uDispScale = this.terrainShaderUniforms.uDispScale;
      shader.uniforms.uBumpStrength = this.terrainShaderUniforms.uBumpStrength;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec4 aWeights;
          uniform float uWorldSize;
          uniform sampler2D uHeightTex;
          uniform float uHeightTexEnabled;
          uniform float uDispScale;
          varying vec4 vWeights;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vWeights = aWeights;
          vec4 wpBase = modelMatrix * vec4(transformed, 1.0);
          if (uHeightTexEnabled > 0.5) {
            vec2 hUv = clamp((wpBase.xz / uWorldSize) + 0.5, 0.0, 1.0);
            float hSample = texture2D(uHeightTex, hUv).r;
            transformed.y += (hSample - 0.5) * uDispScale;
          }
          vec4 wp = modelMatrix * vec4(transformed, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform int uOverlayMode;
          uniform float uWorldSize;
          uniform sampler2D uChannelTex0;
          uniform sampler2D uChannelTex1;
          uniform sampler2D uChannelTex2;
          uniform sampler2D uChannelTex3;
          uniform vec4 uChannelTexEnabled;
          uniform vec4 uChannelScale;
          uniform vec4 uChannelSharpness;
          uniform vec4 uChannelOpacity;
          uniform sampler2D uHeightTex;
          uniform float uHeightTexEnabled;
          uniform float uBumpStrength;
          varying vec4 vWeights;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;

          float hashTri(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }
          float noiseTri(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hashTri(i), hashTri(i + vec2(1.0, 0.0)), f.x),
              mix(hashTri(i + vec2(0.0, 1.0)), hashTri(i + vec2(1.0, 1.0)), f.x),
              f.y
            );
          }
          vec3 sampleTriplanarTex(sampler2D tex, vec3 wPos, vec3 wNorm, float scale, float sharp) {
            vec3 bw = pow(abs(normalize(wNorm)), vec3(max(1.0, sharp)));
            bw /= max(dot(bw, vec3(1.0)), 0.0001);
            vec3 cx = texture2D(tex, wPos.zy * scale).rgb;
            vec3 cy = texture2D(tex, wPos.xz * scale).rgb;
            vec3 cz = texture2D(tex, wPos.xy * scale).rgb;
            return cx * bw.x + cy * bw.y + cz * bw.z;
          }`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 blendW = abs(normalize(vWorldNormal));
          blendW = pow(blendW, vec3(4.0));
          blendW /= max(dot(blendW, vec3(1.0)), 0.0001);

          // Procedural triplanar micro-variation (fallback + subtle macro break-up)
          float nXY = noiseTri(vWorldPos.xy * 0.45);
          float nYZ = noiseTri(vWorldPos.yz * 0.45);
          float nXZ = noiseTri(vWorldPos.xz * 0.45);
          float triDetail = nYZ * blendW.x + nXZ * blendW.y + nXY * blendW.z;
          float strata = sin(vWorldPos.y * 2.1 + triDetail * 2.5) * 0.5 + 0.5;

          vec3 grassCol = mix(vec3(0.20, 0.34, 0.16), vec3(0.32, 0.45, 0.21), triDetail);
          vec3 rockCol = mix(vec3(0.30, 0.29, 0.28), vec3(0.45, 0.43, 0.40), strata * 0.65 + triDetail * 0.35);
          vec3 sandCol = mix(vec3(0.66, 0.58, 0.43), vec3(0.76, 0.68, 0.52), triDetail);
          vec3 snowCol = mix(vec3(0.84, 0.89, 0.94), vec3(0.96, 0.98, 1.00), triDetail);

          if (uChannelTexEnabled.x > 0.5) {
            grassCol = mix(grassCol, sampleTriplanarTex(uChannelTex0, vWorldPos, vWorldNormal, uChannelScale.x, uChannelSharpness.x), uChannelOpacity.x);
          }
          if (uChannelTexEnabled.y > 0.5) {
            rockCol = mix(rockCol, sampleTriplanarTex(uChannelTex1, vWorldPos, vWorldNormal, uChannelScale.y, uChannelSharpness.y), uChannelOpacity.y);
          }
          if (uChannelTexEnabled.z > 0.5) {
            sandCol = mix(sandCol, sampleTriplanarTex(uChannelTex2, vWorldPos, vWorldNormal, uChannelScale.z, uChannelSharpness.z), uChannelOpacity.z);
          }
          if (uChannelTexEnabled.w > 0.5) {
            snowCol = mix(snowCol, sampleTriplanarTex(uChannelTex3, vWorldPos, vWorldNormal, uChannelScale.w, uChannelSharpness.w), uChannelOpacity.w);
          }

          vec4 w = max(vWeights * uChannelOpacity, vec4(0.0));
          float wSum = max(w.x + w.y + w.z + w.w, 0.0001);
          w /= wSum;
          vec3 litAlbedo = grassCol * w.x + rockCol * w.y + sandCol * w.z + snowCol * w.w;

          if (uOverlayMode == 1) {
            // Elevation hypsometric ramp
            float t = clamp((vWorldPos.y + 4.0) / 26.0, 0.0, 1.0);
            vec3 lowC = vec3(0.11, 0.32, 0.48);
            vec3 midC = vec3(0.24, 0.58, 0.36);
            vec3 highC = vec3(0.85, 0.62, 0.24);
            vec3 peakC = vec3(0.94, 0.95, 0.97);
            litAlbedo = t < 0.33
              ? mix(lowC, midC, t / 0.33)
              : (t < 0.72 ? mix(midC, highC, (t - 0.33) / 0.39) : mix(highC, peakC, (t - 0.72) / 0.28));
          } else if (uOverlayMode == 2) {
            // Slope gradient overlay
            float slope = 1.0 - clamp(normalize(vWorldNormal).y, 0.0, 1.0);
            float sNorm = clamp(slope * 2.4, 0.0, 1.0);
            litAlbedo = mix(vec3(0.18, 0.55, 0.38), vec3(0.88, 0.26, 0.22), sNorm);
          } else if (uOverlayMode == 3) {
            // Topographic contour isolines every 1.0m and 5.0m
            float major = abs(fract(vWorldPos.y * 0.2 - 0.5) - 0.5) / max(fwidth(vWorldPos.y * 0.2), 0.001);
            float minor = abs(fract(vWorldPos.y - 0.5) - 0.5) / max(fwidth(vWorldPos.y), 0.001);
            float lineMajor = 1.0 - smoothstep(0.0, 1.6, major);
            float lineMinor = 1.0 - smoothstep(0.0, 1.2, minor);
            litAlbedo = mix(litAlbedo, vec3(0.14, 0.76, 0.88), lineMinor * 0.38);
            litAlbedo = mix(litAlbedo, vec3(0.98, 0.75, 0.22), lineMajor * 0.78);
          }

          diffuseColor.rgb *= litAlbedo;`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          if (uHeightTexEnabled > 0.5 && uBumpStrength > 0.01) {
            vec2 bUv = clamp((vWorldPos.xz / uWorldSize) + 0.5, 0.0, 1.0);
            float texel = 1.0 / 256.0;
            float hL = texture2D(uHeightTex, bUv - vec2(texel, 0.0)).r;
            float hR = texture2D(uHeightTex, bUv + vec2(texel, 0.0)).r;
            float hD = texture2D(uHeightTex, bUv - vec2(0.0, texel)).r;
            float hU = texture2D(uHeightTex, bUv + vec2(0.0, texel)).r;
            vec3 bumpV = normalize(vec3((hL - hR) * uBumpStrength * 4.0, 1.0, (hD - hU) * uBumpStrength * 4.0));
            normal = normalize(mix(normal, normalize((viewMatrix * vec4(bumpV, 0.0)).xyz), clamp(uBumpStrength, 0.0, 0.85)));
          }`
        );
    };
  }

  private initTileMeshes(): void {
    this.tileMeshes = [];
    const vertsPerTileSide = TILE_CELLS + 1;
    const vertCount = vertsPerTileSide * vertsPerTileSide;

    const indices: number[] = [];
    for (let z = 0; z < TILE_CELLS; z++) {
      for (let x = 0; x < TILE_CELLS; x++) {
        const i00 = z * vertsPerTileSide + x;
        const i10 = i00 + 1;
        const i01 = i00 + vertsPerTileSide;
        const i11 = i01 + 1;
        indices.push(i00, i01, i10, i10, i01, i11);
      }
    }

    for (let tz = 0; tz < TILES_PER_SIDE; tz++) {
      for (let tx = 0; tx < TILES_PER_SIDE; tx++) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertCount * 3), 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vertCount * 3), 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vertCount * 2), 2));
        geo.setAttribute('aWeights', new THREE.BufferAttribute(new Float32Array(vertCount * 4), 4));
        geo.setIndex(indices);

        const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute;
        let k = 0;
        for (let z = 0; z <= TILE_CELLS; z++) {
          for (let x = 0; x <= TILE_CELLS; x++) {
            uvAttr.setXY(k++, x / TILE_CELLS, z / TILE_CELLS);
          }
        }

        const mesh = new THREE.Mesh(geo, this.terrainMaterial);
        mesh.name = `TerrainTile_${tx}_${tz}`;
        mesh.castShadow = !this.isSoftwareGl;
        mesh.receiveShadow = !this.isSoftwareGl;
        this.terrainGroup.add(mesh);
        this.tileMeshes.push(mesh);

        // Chunk boundary wireframe helper
        const boxHelper = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(TILE_CELLS * CELL_SIZE, 28, TILE_CELLS * CELL_SIZE)),
          new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.4 })
        );
        const cx = (tx * TILE_CELLS + TILE_CELLS * 0.5) * CELL_SIZE - HALF_WORLD;
        const cz = (tz * TILE_CELLS + TILE_CELLS * 0.5) * CELL_SIZE - HALF_WORLD;
        boxHelper.position.set(cx, 10, cz);
        this.chunkBoundsGroup.add(boxHelper);
      }
    }
  }

  public rebuildTiles(tileIds: number[]): void {
    const vertsPerSide = TILE_CELLS + 1;
    for (const id of tileIds) {
      const chunk = this.doc.chunks[id];
      const mesh = this.tileMeshes[id];
      if (!chunk || !mesh) continue;

      const geo = mesh.geometry;
      const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
      const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute;
      const weightAttr = geo.getAttribute('aWeights') as THREE.BufferAttribute;

      const startGx = chunk.tileX * TILE_CELLS;
      const startGz = chunk.tileZ * TILE_CELLS;

      let v = 0;
      for (let lz = 0; lz < vertsPerSide; lz++) {
        const gz = startGz + lz;
        const wz = this.doc.gridToWorldZ(gz);
        for (let lx = 0; lx < vertsPerSide; lx++) {
          const gx = startGx + lx;
          const wx = this.doc.gridToWorldX(gx);
          const gIdx = gz * GRID_SIZE + gx;
          const wy = this.doc.heights[gIdx];
          const [nx, ny, nz] = this.doc.sampleNormal(gx, gz);
          const wBase = gIdx * 4;

          posAttr.setXYZ(v, wx, wy, wz);
          normAttr.setXYZ(v, nx, ny, nz);
          weightAttr.setXYZW(
            v,
            this.doc.weights[wBase],
            this.doc.weights[wBase + 1],
            this.doc.weights[wBase + 2],
            this.doc.weights[wBase + 3]
          );
          v++;
        }
      }

      posAttr.needsUpdate = true;
      normAttr.needsUpdate = true;
      weightAttr.needsUpdate = true;
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      chunk.dirty = false;
    }

    this.requestRender();
    this.emitDiagnostics();
  }

  public rebuildAllTiles(): void {
    this.rebuildTiles(this.doc.chunks.map((c) => c.id));
  }

  public rebuildVolumetricMesh(): void {
    if (this.volumetricMesh) {
      this.volumetricGroup.remove(this.volumetricMesh);
      this.volumetricMesh.geometry.dispose();
      this.volumetricMesh = null;
    }

    const result = buildSurfaceNetsMesh(this.doc.sdf, SDF_DIMS, SDF_ORIGIN, SDF_VOXEL_SIZE);
    this.volumetricTriangles = result.triangleCount;

    if (result.triangleCount > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(result.positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(result.normals, 3));
      geo.setIndex(new THREE.BufferAttribute(result.indices, 1));
      geo.computeBoundingBox();
      geo.computeBoundingSphere();

      this.volumetricMesh = new THREE.Mesh(geo, this.volumetricMaterial);
      this.volumetricMesh.name = 'VolumetricSurfaceNetsMesh';
      this.volumetricMesh.castShadow = !this.isSoftwareGl;
      this.volumetricMesh.receiveShadow = !this.isSoftwareGl;
      this.volumetricGroup.add(this.volumetricMesh);
    }

    this.requestRender();
    this.emitDiagnostics();
  }

  public rebuildScatterInstances(): void {
    // Dispose previous instanced meshes
    while (this.scatterGroup.children.length > 0) {
      const child = this.scatterGroup.children[0] as THREE.Mesh;
      this.scatterGroup.remove(child);
      child.geometry?.dispose();
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
      else child.material?.dispose();
    }

    const pines = this.doc.scatter.filter((s) => s.kind === 'pine');
    const oaks = this.doc.scatter.filter((s) => s.kind === 'oak');
    const rocks = this.doc.scatter.filter((s) => s.kind === 'rock');
    const shrubs = this.doc.scatter.filter((s) => s.kind === 'shrub');

    // Composite Pine Trees: Trunk + 3 Foliage Tiers (4-part InstancedMesh hierarchy)
    if (pines.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.12, 0.22, 1.5, 6);
      trunkGeo.translate(0, 0.75, 0);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3626, roughness: 0.92, metalness: 0.02 });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, pines.length);
      trunks.castShadow = !this.isSoftwareGl;
      trunks.receiveShadow = !this.isSoftwareGl;

      const tier1Geo = new THREE.ConeGeometry(1.15, 1.9, 7);
      tier1Geo.translate(0, 2.0, 0);
      const tier2Geo = new THREE.ConeGeometry(0.92, 1.65, 7);
      tier2Geo.translate(0, 3.05, 0);
      const tier3Geo = new THREE.ConeGeometry(0.62, 1.35, 7);
      tier3Geo.translate(0, 3.95, 0);
      const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.02 });

      const t1 = new THREE.InstancedMesh(tier1Geo, foliageMat, pines.length);
      const t2 = new THREE.InstancedMesh(tier2Geo, foliageMat.clone(), pines.length);
      const t3 = new THREE.InstancedMesh(tier3Geo, foliageMat.clone(), pines.length);
      t1.castShadow = t2.castShadow = t3.castShadow = !this.isSoftwareGl;

      pines.forEach((p, i) => {
        const y = this.doc.sampleHeightBilinear(p.x, p.z);
        _vec3A.set(p.x, y, p.z);
        _quat.setFromAxisAngle(_up, p.yaw);
        _scale.setScalar(p.scale);
        _mat4.compose(_vec3A, _quat, _scale);
        trunks.setMatrixAt(i, _mat4);
        t1.setMatrixAt(i, _mat4);
        t2.setMatrixAt(i, _mat4);
        t3.setMatrixAt(i, _mat4);

        _color.setRGB(0.14 * p.tint, 0.28 * p.tint, 0.16 * p.tint);
        t1.setColorAt(i, _color);
        _color.setRGB(0.16 * p.tint, 0.32 * p.tint, 0.18 * p.tint);
        t2.setColorAt(i, _color);
        _color.setRGB(0.19 * p.tint, 0.36 * p.tint, 0.20 * p.tint);
        t3.setColorAt(i, _color);
      });

      [trunks, t1, t2, t3].forEach((m) => {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
        this.scatterGroup.add(m);
      });
    }

    // Composite Broadleaf Oak Trees: Trunk + 3 organic canopy clusters
    if (oaks.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 1.7, 7);
      trunkGeo.translate(0, 0.85, 0);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x564130, roughness: 0.9, metalness: 0.02 });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, oaks.length);

      const canopyMainGeo = new THREE.IcosahedronGeometry(1.15, 1);
      canopyMainGeo.translate(0, 2.55, 0);
      const canopySideGeo = new THREE.IcosahedronGeometry(0.78, 1);
      canopySideGeo.translate(0.65, 2.25, 0.35);
      const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.02 });

      const c1 = new THREE.InstancedMesh(canopyMainGeo, canopyMat, oaks.length);
      const c2 = new THREE.InstancedMesh(canopySideGeo, canopyMat.clone(), oaks.length);
      trunks.castShadow = c1.castShadow = c2.castShadow = !this.isSoftwareGl;

      oaks.forEach((p, i) => {
        const y = this.doc.sampleHeightBilinear(p.x, p.z);
        _vec3A.set(p.x, y, p.z);
        _quat.setFromAxisAngle(_up, p.yaw);
        _scale.setScalar(p.scale);
        _mat4.compose(_vec3A, _quat, _scale);
        trunks.setMatrixAt(i, _mat4);
        c1.setMatrixAt(i, _mat4);
        c2.setMatrixAt(i, _mat4);

        _color.setRGB(0.24 * p.tint, 0.39 * p.tint, 0.16 * p.tint);
        c1.setColorAt(i, _color);
        _color.setRGB(0.28 * p.tint, 0.43 * p.tint, 0.19 * p.tint);
        c2.setColorAt(i, _color);
      });

      [trunks, c1, c2].forEach((m) => {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
        this.scatterGroup.add(m);
      });
    }

    // Faceted Rock Outcrops: Main boulder + secondary anchor stone
    if (rocks.length > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(0.95, 0);
      rockGeo.scale(1.15, 0.72, 0.95);
      rockGeo.translate(0, 0.32, 0);
      const subRockGeo = new THREE.DodecahedronGeometry(0.45, 0);
      subRockGeo.translate(0.75, 0.18, 0.35);
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.92,
        metalness: 0.06,
        flatShading: true,
      });

      const r1 = new THREE.InstancedMesh(rockGeo, rockMat, rocks.length);
      const r2 = new THREE.InstancedMesh(subRockGeo, rockMat.clone(), rocks.length);
      r1.castShadow = r2.castShadow = !this.isSoftwareGl;
      r1.receiveShadow = r2.receiveShadow = !this.isSoftwareGl;

      rocks.forEach((p, i) => {
        const y = this.doc.sampleHeightBilinear(p.x, p.z);
        _vec3A.set(p.x, y, p.z);
        _quat.setFromAxisAngle(_up, p.yaw);
        _scale.setScalar(p.scale);
        _mat4.compose(_vec3A, _quat, _scale);
        r1.setMatrixAt(i, _mat4);
        r2.setMatrixAt(i, _mat4);

        _color.setRGB(0.42 * p.tint, 0.40 * p.tint, 0.38 * p.tint);
        r1.setColorAt(i, _color);
        _color.setRGB(0.36 * p.tint, 0.35 * p.tint, 0.33 * p.tint);
        r2.setColorAt(i, _color);
      });

      [r1, r2].forEach((m) => {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
        this.scatterGroup.add(m);
      });
    }

    // Meadow Shrubs: Composite woody base + 3 clustered foliage puffs
    if (shrubs.length > 0) {
      const puff1Geo = new THREE.DodecahedronGeometry(0.55, 1);
      puff1Geo.scale(1.15, 0.78, 1.05);
      puff1Geo.translate(0, 0.35, 0);
      const puff2Geo = new THREE.DodecahedronGeometry(0.42, 1);
      puff2Geo.translate(0.34, 0.28, 0.22);
      const puff3Geo = new THREE.DodecahedronGeometry(0.36, 1);
      puff3Geo.translate(-0.28, 0.24, -0.2);
      const shrubMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.86,
        metalness: 0.02,
      });

      const s1 = new THREE.InstancedMesh(puff1Geo, shrubMat, shrubs.length);
      const s2 = new THREE.InstancedMesh(puff2Geo, shrubMat.clone(), shrubs.length);
      const s3 = new THREE.InstancedMesh(puff3Geo, shrubMat.clone(), shrubs.length);
      s1.castShadow = s2.castShadow = s3.castShadow = !this.isSoftwareGl;

      shrubs.forEach((p, i) => {
        const y = this.doc.sampleHeightBilinear(p.x, p.z);
        _vec3A.set(p.x, y, p.z);
        _quat.setFromAxisAngle(_up, p.yaw);
        _scale.setScalar(p.scale);
        _mat4.compose(_vec3A, _quat, _scale);
        s1.setMatrixAt(i, _mat4);
        s2.setMatrixAt(i, _mat4);
        s3.setMatrixAt(i, _mat4);

        _color.setRGB(0.24 * p.tint, 0.38 * p.tint, 0.16 * p.tint);
        s1.setColorAt(i, _color);
        _color.setRGB(0.28 * p.tint, 0.43 * p.tint, 0.18 * p.tint);
        s2.setColorAt(i, _color);
        _color.setRGB(0.22 * p.tint, 0.34 * p.tint, 0.15 * p.tint);
        s3.setColorAt(i, _color);
      });

      [s1, s2, s3].forEach((m) => {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
        this.scatterGroup.add(m);
      });
    }

    this.requestRender();
    this.emitDiagnostics();
  }

  public rebuildPathOverlays(): void {
    while (this.pathsGroup.children.length > 0) {
      const c = this.pathsGroup.children[0] as THREE.Object3D;
      this.pathsGroup.remove(c);
      if ('geometry' in c && (c as THREE.Mesh).geometry) {
        (c as THREE.Mesh).geometry.dispose();
      }
      if ('material' in c && (c as THREE.Mesh).material) {
        const mat = (c as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      }
    }

    const nodeGeo = new THREE.SphereGeometry(0.55, 12, 8);
    for (const path of this.doc.paths) {
      const color = path.kind === 'river' ? 0x38bdf8 : 0xf59e0b;
      const pts = path.points.map((p) => new THREE.Vector3(p.x, p.y + 0.35, p.z));
      if (pts.length >= 2) {
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineBasicMaterial({ color });
        this.pathsGroup.add(new THREE.Line(lineGeo, lineMat));
      }
      const nodeMat = new THREE.MeshBasicMaterial({ color });
      for (const pt of pts) {
        const marker = new THREE.Mesh(nodeGeo, nodeMat);
        marker.position.copy(pt);
        this.pathsGroup.add(marker);
      }
    }
    this.requestRender();
  }

  public syncEnvironment(): void {
    const env = this.doc.environment;
    this.waterMesh.visible = env.waterEnabled;
    this.waterMesh.position.y = env.waterLevel;

    const az = THREE.MathUtils.degToRad(env.sunAzimuth);
    const el = THREE.MathUtils.degToRad(env.sunElevation);
    const dist = 110;
    this.sunLight.position.set(
      Math.cos(el) * Math.sin(az) * dist,
      Math.sin(el) * dist,
      Math.cos(el) * Math.cos(az) * dist
    );

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = env.fogDensity;
    }
    this.renderer.toneMappingExposure = env.exposure;

    const shadowOn = !this.isSoftwareGl && env.qualityTier !== 'basic';
    this.renderer.shadowMap.enabled = shadowOn;
    this.sunLight.castShadow = shadowOn;

    this.requestRender();
  }

  public updateToolContext(next: ActiveToolContext): void {
    this.toolContext = next;
    this.chunkBoundsGroup.visible = next.showChunkBounds;
    if (next.brush.mask.enabled && next.brush.mask.assetUrl) {
      sharedBrushMaskSampler.preload(next.brush.mask.assetUrl);
    }
    this.applyOverlaySettings();
    this.requestRender();
  }

  private applyOverlaySettings(): void {
    const mode = this.toolContext.overlay;
    this.terrainMaterial.wireframe = mode === 'wireframe';
    let modeInt = 0;
    if (mode === 'elevation') modeInt = 1;
    else if (mode === 'slope') modeInt = 2;
    else if (mode === 'contours') modeInt = 3;
    this.terrainShaderUniforms.uOverlayMode.value = modeInt;
  }

  public animateCameraPreset(preset: 'perspective' | 'top' | 'front' | 'canyon' | 'iso'): void {
    if (preset === 'perspective') {
      this.cameraTargetPos = new THREE.Vector3(78, 56, 86);
      this.cameraTargetLook = new THREE.Vector3(0, 6, 0);
    } else if (preset === 'top') {
      this.cameraTargetPos = new THREE.Vector3(0, 128, 0.1);
      this.cameraTargetLook = new THREE.Vector3(0, 4, 0);
    } else if (preset === 'front') {
      this.cameraTargetPos = new THREE.Vector3(0, 26, 95);
      this.cameraTargetLook = new THREE.Vector3(0, 6, 0);
    } else if (preset === 'iso') {
      this.cameraTargetPos = new THREE.Vector3(82, 82, 82);
      this.cameraTargetLook = new THREE.Vector3(0, 4, 0);
    } else {
      this.cameraTargetPos = new THREE.Vector3(24, 18, 32);
      this.cameraTargetLook = new THREE.Vector3(0, 5, 0);
    }
    this.lastAnimTime = performance.now();
    this.requestRender();
  }

  public getExportSceneRoot(): THREE.Object3D {
    return this.exportRoot;
  }

  public finishActivePath(): void {
    this.activePathId = null;
  }

  private updateBrushPreview(hitPoint: Point3 | null): void {
    if (!hitPoint || this.toolContext.interactionMode === 'orbit') {
      this.brushRing.visible = false;
      this.volumetricBrushSphere.visible = false;
      return;
    }

    const ws = this.toolContext.workspace;
    if (ws === 'volumetric') {
      this.brushRing.visible = false;
      this.volumetricBrushSphere.visible = true;
      this.volumetricBrushSphere.position.set(hitPoint.x, hitPoint.y, hitPoint.z);
      this.volumetricBrushSphere.scale.setScalar(Math.max(1.2, this.toolContext.brush.radius * 0.65));
      const mat = this.volumetricBrushSphere.material as THREE.MeshBasicMaterial;
      mat.color.setHex(
        this.toolContext.volumetricTool === 'carve-void'
          ? 0xf43f5e
          : this.toolContext.volumetricTool === 'add-solid'
            ? 0xf59e0b
            : 0x38bdf8
      );
      return;
    }

    this.volumetricBrushSphere.visible = false;
    if (ws === 'environment' || ws === 'export') {
      this.brushRing.visible = false;
      return;
    }

    this.brushRing.visible = true;
    const radius = this.toolContext.brush.radius;
    const posAttr = this.brushRing.geometry.getAttribute('position') as THREE.BufferAttribute;
    const segs = posAttr.count - 1;
    for (let i = 0; i <= segs; i++) {
      const theta = (i / segs) * Math.PI * 2;
      const rx = hitPoint.x + Math.cos(theta) * radius;
      const rz = hitPoint.z + Math.sin(theta) * radius;
      const ry = this.doc.sampleHeightBilinear(rx, rz) + 0.18;
      posAttr.setXYZ(i, rx, ry, rz);
    }
    posAttr.needsUpdate = true;

    const ringMat = this.brushRing.material as THREE.LineBasicMaterial;
    if (ws === 'materials') ringMat.color.setHex(0x34d399);
    else if (ws === 'paths') ringMat.color.setHex(0xf59e0b);
    else if (ws === 'scatter') ringMat.color.setHex(0xa78bfa);
    else if (this.toolContext.terrainTool === 'lower') ringMat.color.setHex(0xf43f5e);
    else ringMat.color.setHex(0x38bdf8);
  }

  private raycastTerrainOrVolume(clientX: number, clientY: number): Point3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const targets: THREE.Object3D[] = [...this.tileMeshes];
    if (this.toolContext.workspace === 'volumetric' && this.volumetricMesh) {
      targets.push(this.volumetricMesh);
    }
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;
    const p = hits[0].point;
    return { x: p.x, y: p.y, z: p.z };
  }

  private handleSculptPoint(pt: Point3, isFirst: boolean, shiftKey: boolean): void {
    const ctx = this.toolContext;
    const origin = this.strokeOriginPos ?? pt;
    if (ctx.workspace === 'terrain') {
      if (ctx.terrainTool === 'sample') {
        this.callbacks.onHeightSampled(Number(pt.y.toFixed(2)));
        return;
      }

      let activeTool = ctx.terrainTool;
      if (shiftKey) {
        if (activeTool === 'raise') activeTool = 'lower';
        else if (activeTool === 'lower') activeTool = 'raise';
        else activeTool = 'smooth';
      }

      if (isFirst && activeTool === 'flatten') {
        ctx.brush.targetHeight = pt.y;
        this.callbacks.onHeightSampled(Number(pt.y.toFixed(2)));
      }

      const prev = this.lastBrushPos ?? pt;
      const dirtyTiles = this.doc.applyHeightBrushSegment(
        activeTool,
        prev.x,
        prev.z,
        pt.x,
        pt.z,
        ctx.brush,
        this.activeHeightTouched,
        origin.x,
        origin.z
      );
      if (dirtyTiles.length > 0) {
        this.rebuildTiles(dirtyTiles);
      }
      this.lastBrushPos = pt;
    } else if (ctx.workspace === 'materials') {
      const prev = this.lastBrushPos ?? pt;
      const dirtyTiles = this.doc.applyMaterialBrushSegment(
        ctx.materialChannel,
        prev.x,
        prev.z,
        pt.x,
        pt.z,
        ctx.brush,
        this.activeWeightTouched,
        origin.x,
        origin.z
      );
      if (dirtyTiles.length > 0) {
        this.rebuildTiles(dirtyTiles);
      }
      this.lastBrushPos = pt;
    } else if (ctx.workspace === 'volumetric') {
      const r = Math.max(1.2, ctx.brush.radius * 0.65);
      const changed = this.doc.applyVolumetricBrush(
        ctx.volumetricTool,
        pt,
        r,
        ctx.brush.strength,
        this.activeSdfTouched,
        ctx.brush,
        origin.x,
        origin.z
      );
      if (changed) {
        this.rebuildVolumetricMesh();
      }
      this.lastBrushPos = pt;
    } else if (ctx.workspace === 'paths' && isFirst) {
      let path: SplinePath | undefined = this.doc.paths.find((p) => p.id === this.activePathId);
      if (!path) {
        path = {
          id: `path-${Date.now()}`,
          name: `${ctx.pathTool === 'draw-river' ? 'River' : 'Road'} ${this.doc.paths.length + 1}`,
          kind: ctx.pathTool === 'draw-river' ? 'river' : 'road',
          width: ctx.pathTool === 'draw-river' ? 5.5 : 4.2,
          shoulderWidth: 3.5,
          depthOffset: ctx.pathTool === 'draw-river' ? -0.9 : 0.05,
          points: [],
        };
        this.doc.paths.push(path);
        this.activePathId = path.id;
      }
      path.points.push({ x: pt.x, y: pt.y, z: pt.z });
      this.rebuildPathOverlays();
      this.callbacks.onActivePathUpdated();
    } else if (ctx.workspace === 'scatter') {
      const before = isFirst ? structuredClone(this.doc.scatter) : null;
      if (ctx.scatterTool === 'paint-scatter') {
        const added = this.doc.paintScatterAt(
          ctx.scatterKind,
          pt.x,
          pt.z,
          ctx.brush,
          origin.x,
          origin.z,
          isFirst ? 4 : 2
        );
        if (added > 0) {
          this.rebuildScatterInstances();
        }
      } else {
        const removed = this.doc.eraseScatterAt(pt.x, pt.z, ctx.brush, origin.x, origin.z);
        if (removed > 0) {
          this.rebuildScatterInstances();
        }
      }
      if (before) {
        this.doc.pushCommand({
          id: `cmd-${Date.now()}`,
          label: ctx.scatterTool === 'paint-scatter' ? `Paint ${ctx.scatterKind}` : 'Erase Scatter',
          timestamp: Date.now(),
          beforeScatter: before,
          afterScatter: structuredClone(this.doc.scatter),
        });
      }
      this.callbacks.onDocumentMutated();
    }
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      const canSculpt =
        this.toolContext.interactionMode === 'tool' &&
        e.button === 0 &&
        !e.altKey &&
        this.toolContext.workspace !== 'environment' &&
        this.toolContext.workspace !== 'export';

      if (!canSculpt) {
        this.controls.enabled = true;
        return;
      }

      const hit = this.raycastTerrainOrVolume(e.clientX, e.clientY);
      if (!hit) {
        this.controls.enabled = true;
        return;
      }

      this.controls.enabled = false;
      this.isSculpting = true;
      this.lastBrushPos = hit;
      this.strokeOriginPos = hit;
      this.activeHeightTouched.clear();
      this.activeWeightTouched.clear();
      this.activeSdfTouched.clear();
      dom.setPointerCapture(e.pointerId);
      this.handleSculptPoint(hit, true, e.shiftKey);
      this.updateBrushPreview(hit);
      this.requestRender();
    };

    const onPointerMove = (e: PointerEvent) => {
      const hit = this.raycastTerrainOrVolume(e.clientX, e.clientY);
      if (hit) {
        const gx = Math.round(this.doc.worldToGridX(hit.x));
        const gz = Math.round(this.doc.worldToGridZ(hit.z));
        const slopeDeg = (Math.atan(this.doc.sampleSlope(gx, gz)) * 180) / Math.PI;
        this.callbacks.onHoverPoint(hit, slopeDeg);
      } else {
        this.callbacks.onHoverPoint(null, null);
      }
      this.updateBrushPreview(hit);

      if (this.isSculpting && hit) {
        this.handleSculptPoint(hit, false, e.shiftKey);
      }
      this.requestRender();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (this.isSculpting) {
        this.isSculpting = false;
        this.lastBrushPos = null;
        this.strokeOriginPos = null;
        if (dom.hasPointerCapture(e.pointerId)) {
          dom.releasePointerCapture(e.pointerId);
        }
        if (this.activeHeightTouched.size > 0) {
          this.doc.commitHeightStroke(`Brush: ${this.toolContext.terrainTool}`, this.activeHeightTouched);
          this.activeHeightTouched.clear();
          this.callbacks.onDocumentMutated();
        }
        if (this.activeWeightTouched.size > 0) {
          this.doc.commitWeightStroke(
            `Paint Material ${this.toolContext.materialChannel + 1}`,
            this.activeWeightTouched
          );
          this.activeWeightTouched.clear();
          this.callbacks.onDocumentMutated();
        }
        if (this.activeSdfTouched.size > 0) {
          this.doc.commitSdfStroke(`Volumetric: ${this.toolContext.volumetricTool}`, this.activeSdfTouched);
          this.activeSdfTouched.clear();
          this.callbacks.onDocumentMutated();
        }
      }
      this.controls.enabled = true;
    };

    const onResize = () => this.resize();

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('contextmenu', (ev) => ev.preventDefault());
    window.addEventListener('resize', onResize);

    this.cleanupListeners = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('resize', onResize);
    };
  }

  private cleanupListeners: () => void = () => {};

  public resize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.requestRender();
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public requestRender(): void {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      const now = performance.now();
      const dt = Math.min(0.1, (now - this.lastAnimTime) / 1000);
      this.lastAnimTime = now;

      let keepAnimating = false;
      if (this.cameraTargetPos && this.cameraTargetLook) {
        const lambda = 7.5;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.cameraTargetPos.x, lambda, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.cameraTargetPos.y, lambda, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.cameraTargetPos.z, lambda, dt);
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.cameraTargetLook.x, lambda, dt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.cameraTargetLook.y, lambda, dt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.cameraTargetLook.z, lambda, dt);
        if (this.camera.position.distanceTo(this.cameraTargetPos) < 0.25) {
          this.cameraTargetPos = null;
          this.cameraTargetLook = null;
        } else {
          keepAnimating = true;
        }
      }

      this.controls.update();
      const t0 = performance.now();
      this.renderer.render(this.scene, this.camera);
      this.lastRenderMs = Math.max(0.1, performance.now() - t0);

      const done = () => {
        this.renderBusy = false;
        if (keepAnimating || this.renderDirty) {
          this.requestRender();
        }
      };

      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  public emitDiagnostics(): void {
    const dirtyCount = this.doc.chunks.filter((c) => c.dirty).length;
    this.callbacks.onDiagnostics({
      backend: 'WebGL 2',
      rendererName: this.rendererName,
      isSoftwareGl: this.isSoftwareGl,
      floatTextures: this.floatTextures,
      maxAnisotropy: this.renderer.capabilities.getMaxAnisotropy(),
      residentChunks: this.doc.chunks.length,
      dirtyChunks: dirtyCount,
      vertexCount: GRID_SIZE * GRID_SIZE,
      volumetricTriangles: this.volumetricTriangles,
      scatterCount: this.doc.scatter.length,
      frameTimeMs: Number(this.lastRenderMs.toFixed(1)),
      gridSize: GRID_SIZE,
      worldSize: WORLD_SIZE,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.cleanupListeners();
    this.controls.dispose();
    this.tileMeshes.forEach((m) => m.geometry.dispose());
    this.terrainMaterial.dispose();
    this.volumetricMaterial.dispose();
    this.fallbackWhiteTex.dispose();
    this.loadedTextureCache.forEach((t) => t.dispose());
    this.loadedTextureCache.clear();
    this.waterMesh.geometry.dispose();
    (this.waterMesh.material as THREE.Material).dispose();
    this.brushRing.geometry.dispose();
    (this.brushRing.material as THREE.Material).dispose();
    this.volumetricBrushSphere.geometry.dispose();
    (this.volumetricBrushSphere.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
