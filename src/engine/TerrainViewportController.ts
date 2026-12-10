import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { sharedBrushMaskSampler } from './BrushMaskSampler';
import {
  applyCaveColourPaintStamp,
  applyCaveDisplacementStamp,
  classifyCaveSurfacePoint,
  deriveCaveExportMaps,
} from './CaveSystem';
import { buildResampledTunnelFrames } from './ChunkedSdfVolume';
import {
  DEFAULT_BRIDGE_PROFILE,
  DEFAULT_RIVER_PROFILE,
  DEFAULT_ROAD_PROFILE,
  DEFAULT_TUNNEL_CONFIG,
  detectTunnelPerimeterApertures,
  evaluatePaintPathGuideSample,
  generateBridgeMesh,
  generateRoadMesh,
  normalizeRiverProfile,
  normalizeTunnelConfig,
} from './PathSystem';
import { DEFAULT_PREFERENCES } from './preferences';
import { SkyEnvironmentSystem } from './EnvironmentSystem';
import { buildSurfaceNetsMesh } from './SurfaceNets';
import {
  evaluateCombinedGrayscaleDisplacement,
  SURFACE_TERRAIN_OWNER_ID,
  syncUnifiedToLegacyState,
} from './LayerSystem';
import { buildVolcanicPinMesh, DEFAULT_CRATER_PARAMS } from './VolcanicPins';
import { mulberry32 } from './noise';
import {
  buildCompositeVegetationCardTexture,
  compileProceduralCardCluster,
  generateStarterFlowerBlossomRgba,
  generateStarterGrassBladeRgba,
} from './VegetationSystem';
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
  buildTextureCacheKey,
  computeOptimizedTextureSize,
  estimateTextureBytes,
} from './textureOptimizer';
import {
  BufferedTouchSample,
  TOUCH_BRUSH_GRACE_MS,
  TouchNavigationStateMachine,
} from './touchNavigationState';
import {
  AppPreferences,
  BrushSettings,
  CaveDocumentData,
  CaveOpeningBlendSettings,
  CaveSurfaceClass,
  DiagnosticsState,
  GlbVegetationJitterSettings,
  HeightDisplacementSettings,
  InteractionMode,
  MaterialChannel,
  MaterialTool,
  NavigationCameraMode,
  PaintPathGuideState,
  PathTool,
  Point3,
  ProceduralVegetationTemplate,
  ScatterKind,
  ScatterTool,
  SplinePath,
  TerrainTool,
  TextureFillOptions,
  TextureMixerLayer,
  UnifiedMaterialLayer,
  VegetationParticleInstance,
  VegetationSourceKind,
  ViewOverlay,
  VolcanicPin,
  VolcanicTool,
  VolumetricTool,
  WaterSurfaceMode,
  WorkspaceMode,
} from './types';
import {
  buildFourSidedPerimeterFillMesh,
  capOceanSubdivision,
  clampWaterRadius,
  generatePureClayRgba,
  LANDSCAPE_WATER_BASE_RADIUS,
  normalizeOceanModifier,
  PERIMETER_FILL_NODE_NAME,
  PURE_CLAY_MATERIAL_NAME,
  resolveWaterSurfaceMode,
  WATER_SURFACE_NODE_NAME,
} from './WaterAndExport';

export interface ActiveToolContext {
  workspace: WorkspaceMode;
  interactionMode: InteractionMode;
  terrainTool: TerrainTool;
  materialTool: MaterialTool;
  materialChannel: MaterialChannel;
  volumetricTool: VolumetricTool;
  pathTool: PathTool;
  volcanicTool?: VolcanicTool;
  selectedVolcanicPinId?: string | null;
  scatterTool: ScatterTool;
  scatterKind: ScatterKind;
  activeSpraySourceKind?: VegetationSourceKind;
  activeVegetationTemplateId?: string | null;
  activeVegetationLayerId?: string | null;
  brush: BrushSettings;
  textureFillOptions: TextureFillOptions;
  paintPathGuide?: PaintPathGuideState;
  selectedPathId?: string | null;
  overlay: ViewOverlay;
  showChunkBounds: boolean;
}

export interface ViewportCallbacks {
  onHeightSampled: (height: number) => void;
  onDocumentMutated: () => void;
  onDiagnostics: (diag: DiagnosticsState) => void;
  onHoverPoint: (
    pt: Point3 | null,
    slopeDeg: number | null,
    normal?: Point3 | null,
    isVolumetric?: boolean
  ) => void;
  onActivePathUpdated: () => void;
  onTouchOverrideChange?: (active: boolean) => void;
  onPointerLockChange?: (locked: boolean) => void;
  onCaveSurfacePicked?: (surfaceClass: CaveSurfaceClass) => void;
  onCaveEdited?: (label: string, nextCave: CaveDocumentData) => void;
  onNavigationCameraModeChange?: (mode: NavigationCameraMode) => void;
  onVolcanicPinPlaced?: (pin: VolcanicPin) => void;
  onVolcanicPinSelected?: (id: string | null) => void;
  onVegetationSprayStroke?: (
    instances: VegetationParticleInstance[],
    sourceKind: VegetationSourceKind,
    sourceId: string
  ) => void;
  onVegetationExclusionStroke?: (
    wx: number,
    wz: number,
    radius: number,
    isFirst: boolean
  ) => void;
}

const _vec3A = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);

function detectSoftwareWebGL(): {
  isSoftware: boolean;
  rendererName: string;
  floatTex: boolean;
  maxTexSize: number;
} {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) {
      return { isSoftware: true, rendererName: 'No WebGL 2', floatTex: false, maxTexSize: 2048 };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || 'WebGL 2 Device');
    const floatTex = Boolean(gl.getExtension('EXT_color_buffer_float'));
    const maxTexSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftware = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { isSoftware, rendererName: gpu, floatTex, maxTexSize };
  } catch {
    return { isSoftware: true, rendererName: 'Unknown WebGL', floatTex: false, maxTexSize: 2048 };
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

const MAX_DERIVATIVE_CACHE_ENTRIES = 48;

export class TerrainViewportController {
  private container: HTMLElement;
  private doc: TerrainDocument;
  private callbacks: ViewportCallbacks;
  private toolContext: ActiveToolContext;
  private preferences: AppPreferences;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private fpvDofComposer: EffectComposer | null = null;
  private mixerVisualRevision = 0;
  private isSoftwareGl: boolean;
  private rendererName: string;
  private floatTextures: boolean;
  private maxTextureSize: number;

  private exportRoot: THREE.Group;
  private terrainGroup: THREE.Group;
  private tileMeshes: THREE.Mesh[] = [];
  private chunkBoundsGroup: THREE.Group;
  private terrainMaterial: THREE.MeshStandardMaterial;
  private fallbackWhiteTex: THREE.DataTexture;
  private textureLoader = new THREE.TextureLoader();
  private loadedTextureCache = new Map<string, THREE.Texture>();
  private derivativeTextureCache = new Map<string, { tex: THREE.Texture; bytes: number }>();

  private terrainShaderUniforms: {
    uOverlayMode: { value: number };
    uWorldSize: { value: number };
    uChannelTex0: { value: THREE.Texture };
    uChannelTex1: { value: THREE.Texture };
    uChannelTex2: { value: THREE.Texture };
    uChannelTex3: { value: THREE.Texture };
    uChannelTexEnabled: { value: THREE.Vector4 };
    uChannelColor0: { value: THREE.Color };
    uChannelColor1: { value: THREE.Color };
    uChannelColor2: { value: THREE.Color };
    uChannelColor3: { value: THREE.Color };
    uChannelColorEnabled: { value: THREE.Vector4 };
    uChannelScale: { value: THREE.Vector4 };
    uChannelSharpness: { value: THREE.Vector4 };
    uChannelOpacity: { value: THREE.Vector4 };
    uChannelRand0: { value: THREE.Vector4 };
    uChannelRand1: { value: THREE.Vector4 };
    uChannelRand2: { value: THREE.Vector4 };
    uChannelRand3: { value: THREE.Vector4 };
    uChannelExtra: { value: THREE.Vector4 };
    uChannelSeed: { value: THREE.Vector4 };
    uHeightTex: { value: THREE.Texture };
    uHeightTexEnabled: { value: number };
    uDispScale: { value: number };
    uBumpStrength: { value: number };
  };

  private volumetricGroup: THREE.Group;
  private volumetricMesh: THREE.Mesh | null = null;
  private volumetricMaterial: THREE.MeshStandardMaterial;
  private caveAlbedoTex: THREE.DataTexture | null = null;
  private caveBumpTex: THREE.DataTexture | null = null;
  private volumetricTriangles = 0;

  private waterMesh: THREE.Mesh;
  private waterDepthTex: THREE.DataTexture;
  private currentWaterRadius = LANDSCAPE_WATER_BASE_RADIUS;
  private currentWaterMode: WaterSurfaceMode = 'plane';
  private currentWaterSubdiv = 1;
  private perimeterPreviewMesh: THREE.Mesh;
  private pureClayTex: THREE.DataTexture;
  private waterShaderUniforms: {
    uWaterWaveTime: { value: number };
    uWaterTexTime: { value: number };
    uOceanSeed: { value: number };
    uWaterTint: { value: THREE.Color };
    uWaterDeepTint: { value: THREE.Color };
    uWaterOpacity: { value: number };
    uWaterReflectionStrength: { value: number };
    uWaterWaveScale: { value: number };
    uWaterWaveSpeed: { value: number };
    uWaterShoreDepth: { value: number };
    uWaterLevel: { value: number };
    uWaterRadius: { value: number };
    uWaterSurfaceMode: { value: number };
    uWaveScale: { value: number };
    uWaveAmp: { value: number };
    uWaveDirRad: { value: number };
    uWaveSpeed: { value: number };
    uWaveDetail: { value: number };
    uWorldSize: { value: number };
    uTerrainHeightTex: { value: THREE.DataTexture };
  };

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private skySystem: SkyEnvironmentSystem;

  private scatterGroup: THREE.Group;
  private vegetationGroup: THREE.Group;
  private vegetationTemplateTextures = new Map<string, { sig: string; tex: THREE.DataTexture }>();
  private vegetationSourcePixelCache = new Map<string, { w: number; h: number; rgba: Uint8Array }>();
  private vegetationSourcePendingUrls = new Set<string>();
  private pendingSprayInstances: VegetationParticleInstance[] = [];
  private pendingSpraySourceKind: VegetationSourceKind = 'procedural-cards';
  private pendingSpraySourceId = '';
  private pathsGroup: THREE.Group;
  private pathMeshesGroup: THREE.Group;
  private volcanicGroup: THREE.Group;
  private brushRing: THREE.Line;
  private volcanicHoverRing: THREE.Line;
  private volumetricBrushSphere: THREE.Mesh;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private isSculpting = false;
  private lastBrushPos: Point3 | null = null;
  private strokeOriginPos: Point3 | null = null;
  private activeHeightTouched = new Map<number, number>();
  private activeWeightTouched = new Map<number, number>();
  private activeSdfTouched = new Map<number, number>();
  private caveStrokeBefore: CaveDocumentData | null = null;
  private caveStrokeDirty = false;
  private activePathId: string | null = null;
  private draggingPathPoint: { pathId: string; pointIndex: number } | null = null;

  // Touch 800 ms grace + 2-finger hand override state
  private touchNav = new TouchNavigationStateMachine();
  private pendingTouchGraceTimer: number | null = null;
  private pendingTouchPointerId: number | null = null;

  // Navigation & FPV Walk Mode state
  private navigationMode: NavigationCameraMode = 'orbit';
  private savedOrbitPose: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
  private fpvYaw = 0;
  private fpvPitch = 0;
  private fpvKeys = new Set<string>();
  private fpvStick = { dx: 0, dz: 0 };
  private fpvDragLooking = false;
  private fpvDragPointerId: number | null = null;
  private fpvDragLast = { x: 0, y: 0 };
  private pointerLocked = false;

  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private lastRenderMs = 0;
  private avgRenderMs = 0;
  private waterWaveTime = 0;
  private waterTexTime = 0;
  private disposed = false;

  // Smooth camera transition state
  private cameraTargetPos: THREE.Vector3 | null = null;
  private cameraTargetLook: THREE.Vector3 | null = null;
  private lastAnimTime = performance.now();

  constructor(
    container: HTMLElement,
    doc: TerrainDocument,
    initialContext: ActiveToolContext,
    callbacks: ViewportCallbacks,
    initialPreferences: AppPreferences = { ...DEFAULT_PREFERENCES }
  ) {
    this.container = container;
    this.doc = doc;
    this.toolContext = initialContext;
    this.callbacks = callbacks;
    this.preferences = { ...initialPreferences };

    const probe = detectSoftwareWebGL();
    this.isSoftwareGl = probe.isSoftware;
    this.rendererName = probe.rendererName;
    this.floatTextures = probe.floatTex;
    this.maxTextureSize = probe.maxTexSize;

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color('#1a222c');
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2('#1a222c', doc.environment.fogDensity);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.35, 2400);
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

    // Depth-of-field is deliberately FPV-only. Orbit/normal editing stays sharp,
    // and software renderers skip the extra full-screen passes entirely.
    if (!this.isSoftwareGl) {
      this.fpvDofComposer = new EffectComposer(this.renderer);
      this.fpvDofComposer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.fpvDofComposer.setSize(width, height);
      this.fpvDofComposer.addPass(new RenderPass(this.scene, this.camera));
      const farBokehPass = new BokehPass(this.scene, this.camera, {
        // Focus is measured along the camera view direction. Only scenery farther
        // than this plane receives blur; the nearby working area stays crisp.
        focus: 55.0,
        aperture: 0.0012,
        maxblur: 0.012,
      });
      const stockBokehShader = farBokehPass.materialBokeh.fragmentShader;
      const farOnlyBokehShader = stockBokehShader.replace(
        'vec2 dofblur = vec2 ( clamp( factor * aperture, -maxblur, maxblur ) );',
        'vec2 dofblur = vec2( clamp( max( 0.0, -factor ) * aperture, 0.0, maxblur ) );'
      );
      if (farOnlyBokehShader !== stockBokehShader) {
        farBokehPass.materialBokeh.fragmentShader = farOnlyBokehShader;
        farBokehPass.materialBokeh.needsUpdate = true;
      } else {
        console.warn('[Landscaper3D] Far-only Bokeh shader patch did not match; using stock DOF.');
      }
      this.fpvDofComposer.addPass(farBokehPass);
    }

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
    this.skySystem = new SkyEnvironmentSystem(this.scene, this.sunLight);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 6, 0);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.applyOrbitPolarConstraints();
    this.controls.minDistance = 8;
    this.controls.maxDistance = 950;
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

    this.vegetationGroup = new THREE.Group();
    this.vegetationGroup.name = 'VegetationGroups';
    this.exportRoot.add(this.vegetationGroup);

    this.pathMeshesGroup = new THREE.Group();
    this.pathMeshesGroup.name = 'PathMeshes';
    this.exportRoot.add(this.pathMeshesGroup);

    this.pathsGroup = new THREE.Group();
    this.pathsGroup.name = 'SplinePaths';
    this.scene.add(this.pathsGroup);

    this.volcanicGroup = new THREE.Group();
    this.volcanicGroup.name = 'VolcanicPinsViewport';
    this.scene.add(this.volcanicGroup);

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
      uChannelColor0: { value: new THREE.Color('#ffffff') },
      uChannelColor1: { value: new THREE.Color('#ffffff') },
      uChannelColor2: { value: new THREE.Color('#ffffff') },
      uChannelColor3: { value: new THREE.Color('#ffffff') },
      uChannelColorEnabled: { value: new THREE.Vector4(0, 0, 0, 0) },
      uChannelScale: { value: new THREE.Vector4(0.08, 0.07, 0.09, 0.075) },
      uChannelSharpness: { value: new THREE.Vector4(4, 5, 3.5, 4.5) },
      uChannelOpacity: { value: new THREE.Vector4(1, 1, 1, 1) },
      uChannelRand0: { value: new THREE.Vector4(0, 0, 0, 0.12) },
      uChannelRand1: { value: new THREE.Vector4(0, 0, 0, 0.14) },
      uChannelRand2: { value: new THREE.Vector4(0, 0, 0, 0.1) },
      uChannelRand3: { value: new THREE.Vector4(0, 0, 0, 0.1) },
      uChannelExtra: { value: new THREE.Vector4(0.25, 0.3, 0.2, 0.22) },
      uChannelSeed: { value: new THREE.Vector4(101, 202, 303, 404) },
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
      color: new THREE.Color('#ffffff'),
      roughness: 0.84,
      metalness: 0.05,
      map: microTex,
      side: THREE.DoubleSide,
      envMapIntensity: 0.52,
    });

    // Water elevation depth texture (129 x 129 RGBA storing normalized terrain elevation)
    const depthData = new Uint8Array(GRID_SIZE * GRID_SIZE * 4);
    this.waterDepthTex = new THREE.DataTexture(depthData, GRID_SIZE, GRID_SIZE, THREE.RGBAFormat);
    this.waterDepthTex.magFilter = THREE.LinearFilter;
    this.waterDepthTex.minFilter = THREE.LinearFilter;
    this.waterDepthTex.wrapS = THREE.ClampToEdgeWrapping;
    this.waterDepthTex.wrapT = THREE.ClampToEdgeWrapping;
    this.waterDepthTex.needsUpdate = true;

    const initMode = resolveWaterSurfaceMode(doc.environment);
    const initMod = normalizeOceanModifier(doc.environment.oceanModifier, doc.environment.oceanSeed ?? 7421);
    const initRadius = clampWaterRadius(
      doc.environment.waterRadius ?? LANDSCAPE_WATER_BASE_RADIUS,
      HALF_WORLD
    ).effective;
    const initSubdiv =
      initMode === 'plane'
        ? 1
        : capOceanSubdivision(initMod.subdivision, doc.environment.qualityTier, this.isSoftwareGl).effective;

    this.currentWaterMode = initMode;
    this.currentWaterRadius = initRadius;
    this.currentWaterSubdiv = initSubdiv;

    this.waterShaderUniforms = {
      uWaterWaveTime: { value: 0 },
      uWaterTexTime: { value: 0 },
      uOceanSeed: { value: initMod.seed },
      uWaterTint: { value: new THREE.Color(doc.environment.waterTint ?? '#2c7e9c') },
      uWaterDeepTint: { value: new THREE.Color(doc.environment.waterDeepTint ?? '#0e3550') },
      uWaterOpacity: { value: doc.environment.waterOpacity ?? 0.72 },
      uWaterReflectionStrength: { value: doc.environment.waterReflectionStrength ?? 0.75 },
      uWaterWaveScale: { value: doc.environment.waterWaveScale ?? 1.0 },
      uWaterWaveSpeed: { value: doc.environment.waterWaveSpeed ?? 1.0 },
      uWaterShoreDepth: { value: doc.environment.waterShoreDepth ?? 2.4 },
      uWaterLevel: { value: doc.environment.waterLevel },
      uWaterRadius: { value: initRadius },
      uWaterSurfaceMode: { value: initMode === 'ocean' ? 1 : 0 },
      uWaveScale: { value: initMod.waveScale },
      uWaveAmp: { value: initMod.waveAmplitude },
      uWaveDirRad: { value: THREE.MathUtils.degToRad(initMod.waveDirectionDeg) },
      uWaveSpeed: { value: initMod.waveSpeed },
      uWaveDetail: { value: initMod.waveDetail },
      uWorldSize: { value: WORLD_SIZE },
      uTerrainHeightTex: { value: this.waterDepthTex },
    };

    const waterGeo = new THREE.PlaneGeometry(initRadius * 2, initRadius * 2, initSubdiv, initSubdiv);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      name: 'WaterSurfaceMaterial',
      color: new THREE.Color('#2c7e9c'),
      roughness: doc.environment.waterRoughness ?? 0.14,
      metalness: 0.08,
      transparent: true,
      opacity: doc.environment.waterOpacity ?? 0.72,
      clearcoat: this.isSoftwareGl ? 0 : 0.85,
      clearcoatRoughness: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.configureWaterShader(waterMat);
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.name = WATER_SURFACE_NODE_NAME;
    this.waterMesh.renderOrder = 2;
    this.waterMesh.receiveShadow = !this.isSoftwareGl;
    this.exportRoot.add(this.waterMesh);

    // Pure-Clay Four-Sided Perimeter Depth Preview Mesh (dedicated material outside terrain mixer stack)
    const claySize = 128;
    const clayRgba = generatePureClayRgba(claySize);
    this.pureClayTex = new THREE.DataTexture(clayRgba, claySize, claySize, THREE.RGBAFormat);
    this.pureClayTex.colorSpace = THREE.SRGBColorSpace;
    this.pureClayTex.wrapS = THREE.RepeatWrapping;
    this.pureClayTex.wrapT = THREE.RepeatWrapping;
    this.pureClayTex.magFilter = THREE.LinearFilter;
    this.pureClayTex.minFilter = THREE.LinearMipmapLinearFilter;
    this.pureClayTex.generateMipmaps = true;
    this.pureClayTex.needsUpdate = true;

    const perimeterMat = new THREE.MeshStandardMaterial({
      name: PURE_CLAY_MATERIAL_NAME,
      map: this.pureClayTex,
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.45,
    });
    this.perimeterPreviewMesh = new THREE.Mesh(new THREE.BufferGeometry(), perimeterMat);
    this.perimeterPreviewMesh.name = PERIMETER_FILL_NODE_NAME;
    this.perimeterPreviewMesh.visible = false;
    this.scene.add(this.perimeterPreviewMesh);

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

    // Volcanic Surface-Aligned Hover Ring
    const vRingGeo = new THREE.BufferGeometry();
    const vPts: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      vPts.push(Math.cos(ang) * 1.4, 0.08, Math.sin(ang) * 1.4);
    }
    vRingGeo.setAttribute('position', new THREE.Float32BufferAttribute(vPts, 3));
    this.volcanicHoverRing = new THREE.Line(
      vRingGeo,
      new THREE.LineBasicMaterial({
        color: 0xf97316,
        depthTest: true,
        transparent: true,
        opacity: 0.92,
      })
    );
    this.volcanicHoverRing.visible = false;
    this.volcanicHoverRing.renderOrder = 11;
    this.scene.add(this.volcanicHoverRing);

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
    this.syncCaveVisuals();
    this.rebuildScatterInstances();
    this.rebuildVegetationLayers();
    this.rebuildPathOverlays();
    this.rebuildVolcanicPins();
    this.syncEnvironment();
    this.applyOverlaySettings();

    this.syncMixerVisuals(this.doc.textureMixerLayers, this.doc.heightDisplacement);

    this.bindEvents();
    this.requestRender();
    this.emitDiagnostics();
  }

  public getProbeInfo(): {
    backend: 'WebGL 2';
    rendererName: string;
    isSoftwareGl: boolean;
    maxTextureSize: number;
  } {
    return {
      backend: 'WebGL 2',
      rendererName: this.rendererName,
      isSoftwareGl: this.isSoftwareGl,
      maxTextureSize: this.maxTextureSize,
    };
  }

  public compileShaders(): void {
    if (!this.disposed && !this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private applyOrbitPolarConstraints(): void {
    this.controls.minPolarAngle = 0.04;
    this.controls.maxPolarAngle = this.preferences.orbitPolarLockEnabled
      ? Math.PI / 2 - 0.04
      : Math.PI - 0.04;
  }

  public setPreferences(next: AppPreferences): void {
    const texChanged =
      next.textureOptimizationEnabled !== this.preferences.textureOptimizationEnabled ||
      next.maxTextureWidth !== this.preferences.maxTextureWidth;
    const polarChanged = next.orbitPolarLockEnabled !== this.preferences.orbitPolarLockEnabled;
    const skyEnabledChanged = next.skySystemEnabled !== this.preferences.skySystemEnabled;
    this.preferences = { ...next };
    if (polarChanged) {
      this.applyOrbitPolarConstraints();
      this.controls.update();
      this.requestRender();
    }
    if (texChanged) {
      this.recalculateTextureCache();
    }
    if (skyEnabledChanged) this.syncEnvironment();
    this.emitDiagnostics();
  }

  public recalculateTextureCache(): void {
    this.derivativeTextureCache.forEach(({ tex }) => tex.dispose());
    this.derivativeTextureCache.clear();
    this.syncMixerVisuals(this.doc.textureMixerLayers, this.doc.heightDisplacement);
    this.emitDiagnostics();
  }

  private getOrCreateOptimizedDerivative(
    url: string,
    srgb: boolean,
    sourceTex: THREE.Texture
  ): THREE.Texture {
    if (!this.preferences.textureOptimizationEnabled) {
      return sourceTex;
    }
    const img = sourceTex.image as { width?: number; height?: number } | undefined;
    const srcW = img?.width ?? 0;
    const srcH = img?.height ?? 0;
    if (srcW <= 0 || srcH <= 0 || srcW <= this.preferences.maxTextureWidth) {
      return sourceTex;
    }

    const cacheKey = buildTextureCacheKey(
      url,
      srgb,
      this.preferences.textureOptimizationEnabled,
      this.preferences.maxTextureWidth
    );
    const existing = this.derivativeTextureCache.get(cacheKey);
    if (existing) {
      // Touch LRU ordering
      this.derivativeTextureCache.delete(cacheKey);
      this.derivativeTextureCache.set(cacheKey, existing);
      return existing.tex;
    }

    const { width, height } = computeOptimizedTextureSize(
      srcW,
      srcH,
      this.preferences.textureOptimizationEnabled,
      this.preferences.maxTextureWidth
    );
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return sourceTex;

    ctx.drawImage(sourceTex.image as CanvasImageSource, 0, 0, width, height);
    const derived = new THREE.CanvasTexture(canvas);
    derived.wrapS = sourceTex.wrapS;
    derived.wrapT = sourceTex.wrapT;
    derived.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    derived.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    derived.needsUpdate = true;

    const bytes = estimateTextureBytes(width, height, true);
    if (this.derivativeTextureCache.size >= MAX_DERIVATIVE_CACHE_ENTRIES) {
      const oldestKey = this.derivativeTextureCache.keys().next().value;
      if (oldestKey) {
        const oldest = this.derivativeTextureCache.get(oldestKey);
        oldest?.tex.dispose();
        this.derivativeTextureCache.delete(oldestKey);
      }
    }
    this.derivativeTextureCache.set(cacheKey, { tex: derived, bytes });
    return derived;
  }

  private async getOrLoadTexture(url: string, srgb: boolean): Promise<THREE.Texture | null> {
    const key = `${srgb ? 'srgb' : 'lin'}:${url}`;
    let baseTex = this.loadedTextureCache.get(key);
    if (!baseTex) {
      try {
        baseTex = await this.textureLoader.loadAsync(url);
        baseTex.wrapS = THREE.RepeatWrapping;
        baseTex.wrapT = THREE.RepeatWrapping;
        baseTex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        baseTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        baseTex.needsUpdate = true;
        this.loadedTextureCache.set(key, baseTex);
      } catch {
        return null;
      }
    }
    return this.getOrCreateOptimizedDerivative(url, srgb, baseTex);
  }

  public syncMixerVisuals(
    layers: TextureMixerLayer[],
    displacement: HeightDisplacementSettings
  ): void {
    const revision = ++this.mixerVisualRevision;
    const anySolo = layers.some((l) => l.enabled && l.solo);
    const channelLayer: Array<TextureMixerLayer | undefined> = [
      undefined,
      undefined,
      undefined,
      undefined,
    ];
    for (const layer of layers) {
      if (!layer.enabled) continue;
      if (anySolo && !layer.solo) continue;
      channelLayer[layer.weightChannel] = layer;
    }

    const scales = [0.08, 0.07, 0.09, 0.075];
    const sharp = [4, 5, 3.5, 4.5];
    const op = [1, 1, 1, 1];
    const enabledArr = [0, 0, 0, 0];
    const colorEnabledArr = [0, 0, 0, 0];
    const colorUniforms = [
      this.terrainShaderUniforms.uChannelColor0,
      this.terrainShaderUniforms.uChannelColor1,
      this.terrainShaderUniforms.uChannelColor2,
      this.terrainShaderUniforms.uChannelColor3,
    ];
    const randArr = [0.25, 0.3, 0.2, 0.22];
    const seedArr = [101, 202, 303, 404];
    const randVecs = [
      this.terrainShaderUniforms.uChannelRand0,
      this.terrainShaderUniforms.uChannelRand1,
      this.terrainShaderUniforms.uChannelRand2,
      this.terrainShaderUniforms.uChannelRand3,
    ];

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
      randArr[c] = layer.randomAmount;
      seedArr[c] = layer.seed;
      randVecs[c].value.set(
        layer.offsetX ?? 0,
        layer.offsetY ?? 0,
        THREE.MathUtils.degToRad(layer.rotationDeg ?? 0),
        layer.colorVar ?? 0
      );

      if (layer.paintColor && /^#[0-9a-fA-F]{6}$/.test(layer.paintColor)) {
        colorUniforms[c].value.set(layer.paintColor);
        colorEnabledArr[c] = 1;
      }

      if (layer.materialId) {
        const url = `/assets/textures/${layer.materialId}/albedo.png`;
        this.getOrLoadTexture(url, true).then((tex) => {
          if (this.disposed || !tex || revision !== this.mixerVisualRevision) return;
          texUniforms[c].value = tex;
          const vec = this.terrainShaderUniforms.uChannelTexEnabled.value;
          vec.setComponent(c, 1);
          this.requestRender();
          this.emitDiagnostics();
        });
      }
    }

    this.terrainShaderUniforms.uChannelTexEnabled.value.fromArray(enabledArr);
    this.terrainShaderUniforms.uChannelColorEnabled.value.fromArray(colorEnabledArr);
    this.terrainShaderUniforms.uChannelScale.value.fromArray(scales);
    this.terrainShaderUniforms.uChannelSharpness.value.fromArray(sharp);
    this.terrainShaderUniforms.uChannelOpacity.value.fromArray(op);
    this.terrainShaderUniforms.uChannelExtra.value.fromArray(randArr);
    this.terrainShaderUniforms.uChannelSeed.value.fromArray(seedArr);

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

  public syncUnifiedVisuals(
    layers: UnifiedMaterialLayer[],
    displacement: HeightDisplacementSettings,
    caveOpeningBlend?: CaveOpeningBlendSettings,
    caveOverride?: CaveDocumentData
  ): void {
    const synced = syncUnifiedToLegacyState(
      layers,
      this.doc.textureMixerLayers,
      caveOverride ?? this.doc.caveData
    );
    this.syncMixerVisuals(synced.mixerLayers, displacement);

    // Apply combined Layer Fill grayscale displacement if any visible surface layer carries a displacement payload
    const surfaceDisp = evaluateCombinedGrayscaleDisplacement(layers, 64, 'surface');
    if (surfaceDisp.contributingLayerIds.length > 0 && !displacement.previewEnabled) {
      const sz = surfaceDisp.resolution;
      const buf = new Uint8Array(sz * sz * 4);
      for (let i = 0; i < sz * sz; i++) {
        const g = Math.max(0, Math.min(255, Math.round(surfaceDisp.normalizedHeight[i] * 255)));
        const p4 = i * 4;
        buf[p4] = g;
        buf[p4 + 1] = g;
        buf[p4 + 2] = g;
        buf[p4 + 3] = 255;
      }
      const dispTex = new THREE.DataTexture(buf, sz, sz, THREE.RGBAFormat);
      dispTex.wrapS = THREE.ClampToEdgeWrapping;
      dispTex.wrapT = THREE.ClampToEdgeWrapping;
      dispTex.magFilter = THREE.LinearFilter;
      dispTex.minFilter = THREE.LinearFilter;
      dispTex.needsUpdate = true;
      this.terrainShaderUniforms.uHeightTex.value = dispTex;
      this.terrainShaderUniforms.uHeightTexEnabled.value = 1;
      this.terrainShaderUniforms.uBumpStrength.value = 0.65;
    }

    this.syncCaveVisuals(synced.caveData, caveOpeningBlend);
  }

  public syncCaveVisuals(
    caveDataOverride?: CaveDocumentData,
    caveOpeningBlend?: CaveOpeningBlendSettings
  ): void {
    const targetCave = caveDataOverride ?? this.doc.caveData;
    const derived = deriveCaveExportMaps(targetCave, this.doc.sdf, SDF_DIMS);
    const size = derived.size;

    const nextAlbedo = new THREE.DataTexture(derived.albedoRgba, size, size, THREE.RGBAFormat);
    nextAlbedo.colorSpace = THREE.SRGBColorSpace;
    nextAlbedo.wrapS = THREE.ClampToEdgeWrapping;
    nextAlbedo.wrapT = THREE.ClampToEdgeWrapping;
    nextAlbedo.magFilter = THREE.LinearFilter;
    nextAlbedo.minFilter = THREE.LinearFilter;
    nextAlbedo.needsUpdate = true;

    const prevAlbedo = this.caveAlbedoTex;
    this.caveAlbedoTex = nextAlbedo;
    this.volumetricMaterial.map = nextAlbedo;
    prevAlbedo?.dispose();

    const bumpBuf = new Uint8Array(size * size * 4);
    const continuityBoost =
      caveOpeningBlend && caveOpeningBlend.enabled && caveOpeningBlend.previewEnabled
        ? 1 + caveOpeningBlend.materialContinuity * 0.25
        : 1;
    for (let i = 0; i < size * size; i++) {
      const v = Math.min(255, Math.round(derived.combinedHeightGray[i] * continuityBoost));
      const p4 = i * 4;
      bumpBuf[p4] = v;
      bumpBuf[p4 + 1] = v;
      bumpBuf[p4 + 2] = v;
      bumpBuf[p4 + 3] = 255;
    }
    const nextBump = new THREE.DataTexture(bumpBuf, size, size, THREE.RGBAFormat);
    nextBump.wrapS = THREE.ClampToEdgeWrapping;
    nextBump.wrapT = THREE.ClampToEdgeWrapping;
    nextBump.magFilter = THREE.LinearFilter;
    nextBump.minFilter = THREE.LinearFilter;
    nextBump.needsUpdate = true;

    const prevBump = this.caveBumpTex;
    this.caveBumpTex = nextBump;
    if (targetCave.displacementDetail.visible) {
      this.volumetricMaterial.bumpMap = nextBump;
      this.volumetricMaterial.bumpScale = 0.65 * targetCave.displacementDetail.detailContribution;
    } else {
      this.volumetricMaterial.bumpMap = null;
      this.volumetricMaterial.bumpScale = 0;
    }
    prevBump?.dispose();

    this.volumetricMaterial.needsUpdate = true;
    this.requestRender();
    this.emitDiagnostics();
  }

  private worldToCaveUv(pt: Point3): { u: number; v: number } {
    const spanX = (SDF_DIMS[0] - 1) * SDF_VOXEL_SIZE;
    const spanZ = (SDF_DIMS[2] - 1) * SDF_VOXEL_SIZE;
    const u = Math.max(0, Math.min(1, (pt.x - SDF_ORIGIN[0]) / spanX));
    const v = Math.max(0, Math.min(1, (pt.z - SDF_ORIGIN[2]) / spanZ));
    return { u, v };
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
      shader.uniforms.uChannelColor0 = this.terrainShaderUniforms.uChannelColor0;
      shader.uniforms.uChannelColor1 = this.terrainShaderUniforms.uChannelColor1;
      shader.uniforms.uChannelColor2 = this.terrainShaderUniforms.uChannelColor2;
      shader.uniforms.uChannelColor3 = this.terrainShaderUniforms.uChannelColor3;
      shader.uniforms.uChannelColorEnabled = this.terrainShaderUniforms.uChannelColorEnabled;
      shader.uniforms.uChannelScale = this.terrainShaderUniforms.uChannelScale;
      shader.uniforms.uChannelSharpness = this.terrainShaderUniforms.uChannelSharpness;
      shader.uniforms.uChannelOpacity = this.terrainShaderUniforms.uChannelOpacity;
      shader.uniforms.uChannelRand0 = this.terrainShaderUniforms.uChannelRand0;
      shader.uniforms.uChannelRand1 = this.terrainShaderUniforms.uChannelRand1;
      shader.uniforms.uChannelRand2 = this.terrainShaderUniforms.uChannelRand2;
      shader.uniforms.uChannelRand3 = this.terrainShaderUniforms.uChannelRand3;
      shader.uniforms.uChannelExtra = this.terrainShaderUniforms.uChannelExtra;
      shader.uniforms.uChannelSeed = this.terrainShaderUniforms.uChannelSeed;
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
          uniform vec4 uChannelColorEnabled;
          uniform vec3 uChannelColor0;
          uniform vec3 uChannelColor1;
          uniform vec3 uChannelColor2;
          uniform vec3 uChannelColor3;
          uniform vec4 uChannelScale;
          uniform vec4 uChannelSharpness;
          uniform vec4 uChannelOpacity;
          uniform vec4 uChannelRand0;
          uniform vec4 uChannelRand1;
          uniform vec4 uChannelRand2;
          uniform vec4 uChannelRand3;
          uniform vec4 uChannelExtra;
          uniform vec4 uChannelSeed;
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
          vec2 transformPlaneUv(vec2 uv, vec4 randParams, float randAmt, float seedVal) {
            vec2 p = uv + randParams.xy;
            float c = cos(randParams.z);
            float s = sin(randParams.z);
            p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
            if (randAmt > 0.01) {
              vec2 cell = floor(p * 0.5);
              float jx = hashTri(cell + vec2(seedVal * 0.013, 3.1)) - 0.5;
              float jy = hashTri(cell + vec2(7.7, seedVal * 0.019)) - 0.5;
              p += vec2(jx, jy) * randAmt * 0.35;
            }
            return p;
          }
          vec3 sampleTriplanarRand(sampler2D tex, vec3 wPos, vec3 wNorm, float scale, float sharp, vec4 randP, float randAmt, float seedVal) {
            vec3 bw = pow(abs(normalize(wNorm)), vec3(max(1.0, sharp)));
            bw /= max(dot(bw, vec3(1.0)), 0.0001);
            vec3 cx = texture2D(tex, transformPlaneUv(wPos.zy * scale, randP, randAmt, seedVal)).rgb;
            vec3 cy = texture2D(tex, transformPlaneUv(wPos.xz * scale, randP, randAmt, seedVal)).rgb;
            vec3 cz = texture2D(tex, transformPlaneUv(wPos.xy * scale, randP, randAmt, seedVal)).rgb;
            vec3 col = cx * bw.x + cy * bw.y + cz * bw.z;
            float cVar = (hashTri(floor(wPos.xz * 0.15) + vec2(seedVal * 0.01)) - 0.5) * randP.w;
            return clamp(col * (1.0 + cVar), vec3(0.0), vec3(1.0));
          }`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 blendW = abs(normalize(vWorldNormal));
          blendW = pow(blendW, vec3(4.0));
          blendW /= max(dot(blendW, vec3(1.0)), 0.0001);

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
            grassCol = mix(grassCol, sampleTriplanarRand(uChannelTex0, vWorldPos, vWorldNormal, uChannelScale.x, uChannelSharpness.x, uChannelRand0, uChannelExtra.x, uChannelSeed.x), uChannelOpacity.x);
          }
          if (uChannelTexEnabled.y > 0.5) {
            rockCol = mix(rockCol, sampleTriplanarRand(uChannelTex1, vWorldPos, vWorldNormal, uChannelScale.y, uChannelSharpness.y, uChannelRand1, uChannelExtra.y, uChannelSeed.y), uChannelOpacity.y);
          }
          if (uChannelTexEnabled.z > 0.5) {
            sandCol = mix(sandCol, sampleTriplanarRand(uChannelTex2, vWorldPos, vWorldNormal, uChannelScale.z, uChannelSharpness.z, uChannelRand2, uChannelExtra.z, uChannelSeed.z), uChannelOpacity.z);
          }
          if (uChannelTexEnabled.w > 0.5) {
            snowCol = mix(snowCol, sampleTriplanarRand(uChannelTex3, vWorldPos, vWorldNormal, uChannelScale.w, uChannelSharpness.w, uChannelRand3, uChannelExtra.w, uChannelSeed.w), uChannelOpacity.w);
          }
          if (uChannelColorEnabled.x > 0.5) grassCol = uChannelColor0;
          if (uChannelColorEnabled.y > 0.5) rockCol = uChannelColor1;
          if (uChannelColorEnabled.z > 0.5) sandCol = uChannelColor2;
          if (uChannelColorEnabled.w > 0.5) snowCol = uChannelColor3;

          vec4 w = max(vWeights * uChannelOpacity, vec4(0.0));
          float wSum = max(w.x + w.y + w.z + w.w, 0.0001);
          w /= wSum;
          vec3 litAlbedo = grassCol * w.x + rockCol * w.y + sandCol * w.z + snowCol * w.w;

          if (uOverlayMode == 1) {
            float t = clamp((vWorldPos.y + 4.0) / 26.0, 0.0, 1.0);
            vec3 lowC = vec3(0.11, 0.32, 0.48);
            vec3 midC = vec3(0.24, 0.58, 0.36);
            vec3 highC = vec3(0.85, 0.62, 0.24);
            vec3 peakC = vec3(0.94, 0.95, 0.97);
            litAlbedo = t < 0.33
              ? mix(lowC, midC, t / 0.33)
              : (t < 0.72 ? mix(midC, highC, (t - 0.33) / 0.39) : mix(highC, peakC, (t - 0.72) / 0.28));
          } else if (uOverlayMode == 2) {
            float slope = 1.0 - clamp(normalize(vWorldNormal).y, 0.0, 1.0);
            float sNorm = clamp(slope * 2.4, 0.0, 1.0);
            litAlbedo = mix(vec3(0.18, 0.55, 0.38), vec3(0.88, 0.26, 0.22), sNorm);
          } else if (uOverlayMode == 3) {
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

  private configureWaterShader(mat: THREE.MeshPhysicalMaterial): void {
    mat.customProgramCacheKey = () => 'landscaper-water-shader-v2';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWaterWaveTime = this.waterShaderUniforms.uWaterWaveTime;
      shader.uniforms.uWaterTexTime = this.waterShaderUniforms.uWaterTexTime;
      shader.uniforms.uOceanSeed = this.waterShaderUniforms.uOceanSeed;
      shader.uniforms.uWaterTint = this.waterShaderUniforms.uWaterTint;
      shader.uniforms.uWaterDeepTint = this.waterShaderUniforms.uWaterDeepTint;
      shader.uniforms.uWaterOpacity = this.waterShaderUniforms.uWaterOpacity;
      shader.uniforms.uWaterReflectionStrength = this.waterShaderUniforms.uWaterReflectionStrength;
      shader.uniforms.uWaterWaveScale = this.waterShaderUniforms.uWaterWaveScale;
      shader.uniforms.uWaterWaveSpeed = this.waterShaderUniforms.uWaterWaveSpeed;
      shader.uniforms.uWaterShoreDepth = this.waterShaderUniforms.uWaterShoreDepth;
      shader.uniforms.uWaterLevel = this.waterShaderUniforms.uWaterLevel;
      shader.uniforms.uWaterRadius = this.waterShaderUniforms.uWaterRadius;
      shader.uniforms.uWaterSurfaceMode = this.waterShaderUniforms.uWaterSurfaceMode;
      shader.uniforms.uWaveScale = this.waterShaderUniforms.uWaveScale;
      shader.uniforms.uWaveAmp = this.waterShaderUniforms.uWaveAmp;
      shader.uniforms.uWaveDirRad = this.waterShaderUniforms.uWaveDirRad;
      shader.uniforms.uWaveSpeed = this.waterShaderUniforms.uWaveSpeed;
      shader.uniforms.uWaveDetail = this.waterShaderUniforms.uWaveDetail;
      shader.uniforms.uWorldSize = this.waterShaderUniforms.uWorldSize;
      shader.uniforms.uTerrainHeightTex = this.waterShaderUniforms.uTerrainHeightTex;

      const waveHelperGlsl = `
        uniform float uWaterWaveTime;
        uniform float uOceanSeed;
        uniform float uWaterSurfaceMode;
        uniform float uWaveScale;
        uniform float uWaveAmp;
        uniform float uWaveDirRad;
        uniform float uWaveSpeed;
        uniform float uWaveDetail;

        float evalOceanDisp(vec2 xz) {
          if (uWaterSurfaceMode < 0.5 || uWaveAmp <= 0.00001) return 0.0;
          float sum = 0.0;
          float normWeight = 0.0;
          float seedFrac = mod(uOceanSeed, 97.0) / 97.0 - 0.5;
          for (int oct = 0; oct < 4; oct++) {
            float fOct = float(oct);
            if (fOct >= uWaveDetail) break;
            float signVal = mod(fOct, 2.0) < 0.5 ? 1.0 : -1.0;
            float ang = uWaveDirRad + signVal * 0.24 * fOct + seedFrac * 0.18 * fOct;
            vec2 dir = vec2(cos(ang), sin(ang));
            float freq = (0.14 + fOct * 0.11) * max(0.2, uWaveScale);
            float spd = (0.9 + fOct * 0.35) * uWaveSpeed;
            float phase = uOceanSeed * 0.037 + fOct * 1.91;
            float w = 1.0 / pow(1.85, fOct);
            sum += sin(dot(xz, dir) * freq + uWaterWaveTime * spd + phase) * w;
            normWeight += w;
          }
          return (sum / max(0.0001, normWeight)) * uWaveAmp;
        }
      `;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          ${waveHelperGlsl}
          varying vec3 vWaterWorldPos;`
        )
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          if (uWaterSurfaceMode > 0.5 && uWaveAmp > 0.00001) {
            vec2 xz0 = (modelMatrix * vec4(position, 1.0)).xz;
            float eps = 0.35;
            float hL = evalOceanDisp(xz0 + vec2(-eps, 0.0));
            float hR = evalOceanDisp(xz0 + vec2(eps, 0.0));
            float hD = evalOceanDisp(xz0 + vec2(0.0, -eps));
            float hU = evalOceanDisp(xz0 + vec2(0.0, eps));
            objectNormal = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));
          }`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          if (uWaterSurfaceMode > 0.5) {
            vec2 xzPos = (modelMatrix * vec4(transformed, 1.0)).xz;
            transformed.y += evalOceanDisp(xzPos);
          }
          vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uWaterTexTime;
          uniform float uOceanSeed;
          uniform float uWaterSurfaceMode;
          uniform vec3 uWaterTint;
          uniform vec3 uWaterDeepTint;
          uniform float uWaterOpacity;
          uniform float uWaterReflectionStrength;
          uniform float uWaterWaveScale;
          uniform float uWaterWaveSpeed;
          uniform float uWaterShoreDepth;
          uniform float uWaterLevel;
          uniform float uWaterRadius;
          uniform float uWorldSize;
          uniform sampler2D uTerrainHeightTex;
          varying vec3 vWaterWorldPos;

          float waterWave(vec2 p, float t, float seedVal) {
            vec2 flowA = vec2(t * 0.018, -t * 0.011);
            vec2 flowB = vec2(-t * 0.013, t * 0.021);
            float s1 = sin((p.x + flowA.x) * 0.42 + seedVal * 0.03)
                     * cos((p.y + flowA.y) * 0.36 - t * 0.92);
            float s2 = sin(((p.x + flowB.x) + (p.y + flowB.y)) * 0.78 - t * 1.37 + seedVal * 0.07);
            float s3 = sin((p.x * 0.37 - p.y * 0.91) + t * 0.61 + seedVal * 0.011);
            return (s1 * 0.48 + s2 * 0.32 + s3 * 0.20) * 0.5 + 0.5;
          }`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float boundDist = max(abs(vWaterWorldPos.x), abs(vWaterWorldPos.z));
          if (boundDist > uWaterRadius + 0.001) {
            discard;
          }
          float edgeMask = 1.0 - smoothstep(max(0.0, uWaterRadius - 0.35), uWaterRadius, boundDist);
          float halfWorld = uWorldSize * 0.5;
          float outsideTerrain = max(0.0, boundDist - halfWorld);
          vec2 tUv = clamp((vWaterWorldPos.xz / uWorldSize) + 0.5, 0.004, 0.996);
          float hEncoded = texture2D(uTerrainHeightTex, tUv).r;
          float bedY = hEncoded * 85.0 - 25.0;
          float insideDepth = max(0.0, uWaterLevel - bedY);
          float openOceanFactor = smoothstep(0.0, 4.0, outsideTerrain);
          float waterDepth = mix(insideDepth, max(insideDepth, uWaterShoreDepth), openOceanFactor);
          float depthT = clamp(waterDepth / max(0.2, uWaterShoreDepth), 0.0, 1.0);

          float tAnim = uWaterTexTime * uWaterWaveSpeed;
          vec2 waterUv = vWaterWorldPos.xz * max(0.05, uWaterWaveScale);
          float rippleA = waterWave(waterUv, tAnim, uOceanSeed);
          float rippleB = waterWave(waterUv * 1.83 + vec2(5.7, -3.2), tAnim * 0.73, uOceanSeed + 31.0);
          float rip = rippleA * 0.62 + rippleB * 0.38;
          float shoreLine = (1.0 - smoothstep(0.05, max(0.55, uWaterShoreDepth * 0.38), waterDepth)) * (1.0 - openOceanFactor);

          vec3 baseWater = mix(uWaterTint, uWaterDeepTint, smoothstep(0.0, 1.0, depthT));
          baseWater += vec3(0.075, 0.115, 0.14) * (rip - 0.5) * uWaterReflectionStrength;
          baseWater = mix(baseWater, vec3(0.62, 0.56, 0.43), shoreLine * 0.30);
          float crestFoam = (uWaterSurfaceMode > 0.5 ? 1.0 : 0.0) * smoothstep(0.84, 0.97, rip) * 0.075;
          baseWater = mix(baseWater, vec3(0.78, 0.83, 0.84), crestFoam);

          diffuseColor.rgb = baseWater;
          float shallowFade = mix(0.62, 1.0, smoothstep(0.0, max(0.6, uWaterShoreDepth * 0.6), waterDepth));
          diffuseColor.a = clamp(mix(uWaterOpacity * 0.24, uWaterOpacity, depthT) * shallowFade, 0.06, 0.98) * edgeMask;`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          float wMicroH = (rippleA - 0.5) * 0.025 + (rippleB - 0.5) * 0.012;
          vec3 wMicroN = normalize(vec3(dFdx(wMicroH) * 18.0, 1.0, dFdy(wMicroH) * 18.0));
          vec3 wViewMicroN = normalize((viewMatrix * vec4(wMicroN, 0.0)).xyz);
          normal = normalize(mix(normal, wViewMicroN, clamp(0.28 * uWaterReflectionStrength, 0.0, 0.65)));
          vec3 wViewDir = normalize(vViewPosition);
          float wViewFacing = clamp(dot(normal, wViewDir), 0.0, 1.0);
          float wFresnel = pow(1.0 - wViewFacing, 4.0);
          vec3 wSunHalf = normalize(normalize((viewMatrix * vec4(0.35, 0.86, 0.22, 0.0)).xyz) + wViewDir);
          float wMicroSpec = pow(max(0.0, dot(normal, wSunHalf)), 22.0);
          diffuseColor.rgb += vec3(0.46, 0.63, 0.72) * wFresnel * uWaterReflectionStrength * 0.45;
          diffuseColor.rgb += vec3(0.26, 0.34, 0.38) * wMicroSpec * uWaterReflectionStrength * 0.28;
          diffuseColor.a = clamp(diffuseColor.a + wFresnel * 0.22 * edgeMask, 0.06, 0.98);`
        );
    };
  }

  private syncWaterTerrainTex(): void {
    const data = this.waterDepthTex.image.data as Uint8Array;
    for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
      const h = this.doc.heights[i];
      const norm = Math.max(0, Math.min(1, (h + 25) / 85));
      const byte = Math.round(norm * 255);
      const p4 = i * 4;
      data[p4] = byte;
      data[p4 + 1] = byte;
      data[p4 + 2] = byte;
      data[p4 + 3] = 255;
    }
    this.waterDepthTex.needsUpdate = true;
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

        const boxHelper = new THREE.LineSegments(
          new THREE.EdgesGeometry(
            new THREE.BoxGeometry(TILE_CELLS * CELL_SIZE, 28, TILE_CELLS * CELL_SIZE)
          ),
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

    this.syncWaterTerrainTex();
    if (this.doc.exportOptions.perimeterFill.previewInViewport) {
      this.syncPerimeterPreview();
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

      // Compute normalized cave planar UVs aligned 1:1 with worldToCaveUv()
      const vertCount = result.positions.length / 3;
      const uvs = new Float32Array(vertCount * 2);
      const spanX = (SDF_DIMS[0] - 1) * SDF_VOXEL_SIZE;
      const spanZ = (SDF_DIMS[2] - 1) * SDF_VOXEL_SIZE;
      for (let i = 0; i < vertCount; i++) {
        uvs[i * 2] = Math.max(0, Math.min(1, (result.positions[i * 3] - SDF_ORIGIN[0]) / spanX));
        uvs[i * 2 + 1] = Math.max(0, Math.min(1, (result.positions[i * 3 + 2] - SDF_ORIGIN[2]) / spanZ));
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(new THREE.BufferAttribute(result.indices, 1));
      geo.computeBoundingBox();
      geo.computeBoundingSphere();

      this.volumetricMesh = new THREE.Mesh(geo, this.volumetricMaterial);
      this.volumetricMesh.name = 'VolumetricSurfaceNetsMesh';
      this.volumetricMesh.castShadow = !this.isSoftwareGl;
      this.volumetricMesh.receiveShadow = !this.isSoftwareGl;
      this.volumetricGroup.add(this.volumetricMesh);
    }

    this.syncCaveVisuals();
    this.requestRender();
    this.emitDiagnostics();
  }

  public rebuildScatterInstances(): void {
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

  public setPendingSprayPreview(
    instances: VegetationParticleInstance[],
    sourceKind: VegetationSourceKind,
    sourceId: string
  ): void {
    this.pendingSprayInstances = instances;
    this.pendingSpraySourceKind = sourceKind;
    this.pendingSpraySourceId = sourceId;
    this.rebuildVegetationLayers();
  }

  private getOrDecodeVegetationSourceRgba(
    imageDataUrl: string | null,
    fallbackKind: 'grass' | 'flower'
  ): { w: number; h: number; rgba: Uint8Array } {
    if (!imageDataUrl) {
      const data =
        fallbackKind === 'grass'
          ? generateStarterGrassBladeRgba(128)
          : generateStarterFlowerBlossomRgba(128);
      return { w: 128, h: 128, rgba: data };
    }
    const cached = this.vegetationSourcePixelCache.get(imageDataUrl);
    if (cached) return cached;

    if (!this.vegetationSourcePendingUrls.has(imageDataUrl) && typeof Image !== 'undefined') {
      this.vegetationSourcePendingUrls.add(imageDataUrl);
      const img = new Image();
      img.onload = () => {
        this.vegetationSourcePendingUrls.delete(imageDataUrl);
        if (this.disposed) return;
        const w = Math.min(256, Math.max(16, img.naturalWidth || 128));
        const h = Math.min(256, Math.max(16, img.naturalHeight || 128));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx2d = canvas.getContext('2d');
        if (ctx2d) {
          ctx2d.clearRect(0, 0, w, h);
          ctx2d.drawImage(img, 0, 0, w, h);
          const raw = ctx2d.getImageData(0, 0, w, h).data;
          this.vegetationSourcePixelCache.set(imageDataUrl, {
            w,
            h,
            rgba: new Uint8Array(raw),
          });
          this.rebuildVegetationLayers();
        }
      };
      img.onerror = () => {
        this.vegetationSourcePendingUrls.delete(imageDataUrl);
      };
      img.src = imageDataUrl;
    }

    const fallback =
      fallbackKind === 'grass'
        ? generateStarterGrassBladeRgba(128)
        : generateStarterFlowerBlossomRgba(128);
    return { w: 128, h: 128, rgba: fallback };
  }

  private getOrBuildVegetationAtlasTexture(tpl: ProceduralVegetationTemplate): THREE.DataTexture {
    const grassSrc = this.getOrDecodeVegetationSourceRgba(tpl.grassInput.imageDataUrl, 'grass');
    const flowerSrc = this.getOrDecodeVegetationSourceRgba(tpl.flowerInput.imageDataUrl, 'flower');
    const sig = JSON.stringify({
      gUrl: tpl.grassInput.imageDataUrl ? `${tpl.grassInput.imageDataUrl.length}:${grassSrc.w}x${grassSrc.h}` : 'starter',
      gCrop: [tpl.grassInput.cropX, tpl.grassInput.cropY, tpl.grassInput.cropW, tpl.grassInput.cropH, tpl.grassInput.fitMode, tpl.grassInput.rotationDeg],
      fUrl: tpl.flowerInput.imageDataUrl ? `${tpl.flowerInput.imageDataUrl.length}:${flowerSrc.w}x${flowerSrc.h}` : 'starter',
      fCrop: [tpl.flowerInput.cropX, tpl.flowerInput.cropY, tpl.flowerInput.cropW, tpl.flowerInput.cropH, tpl.flowerInput.fitMode, tpl.flowerInput.rotationDeg],
      s: tpl.colorSeasonShift,
      at: tpl.alphaThreshold,
      as: tpl.alphaSoftness,
      ed: tpl.edgeDilationPx,
    });

    const cached = this.vegetationTemplateTextures.get(tpl.id);
    if (cached && cached.sig === sig) {
      return cached.tex;
    }

    const atlas = buildCompositeVegetationCardTexture(
      grassSrc.rgba,
      grassSrc.w,
      grassSrc.h,
      flowerSrc.rgba,
      flowerSrc.w,
      flowerSrc.h,
      tpl,
      128
    );

    if (cached) {
      cached.tex.dispose();
    }
    const tex = new THREE.DataTexture(atlas.rgba, atlas.width, atlas.height, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    this.vegetationTemplateTextures.set(tpl.id, { sig, tex });
    return tex;
  }

  private buildCompiledCardClusterGeometry(tpl: ProceduralVegetationTemplate): THREE.BufferGeometry {
    const compiled = compileProceduralCardCluster(tpl);
    const quads = compiled.cardQuads;
    const positions = new Float32Array(quads.length * 4 * 3);
    const normals = new Float32Array(quads.length * 4 * 3);
    const uvs = new Float32Array(quads.length * 4 * 2);
    const colors = new Float32Array(quads.length * 4 * 3);
    const indices: number[] = [];

    for (let qi = 0; qi < quads.length; qi++) {
      const q = quads[qi];
      const hw = q.width * 0.5;
      const h = q.height;
      const yawRad = (q.yawDeg * Math.PI) / 180;
      const tiltRad = (q.tiltDeg * Math.PI) / 180;
      const cosY = Math.cos(yawRad);
      const sinY = Math.sin(yawRad);
      const topZ = Math.sin(tiltRad) * h * 0.45;
      const topY = Math.cos(tiltRad) * h;

      const localCorners: Array<[number, number, number]> = [
        [-hw, 0, 0],
        [hw, 0, 0],
        [-hw, topY, topZ],
        [hw, topY, topZ],
      ];

      const uMin = q.isFlower ? 0.504 : 0.004;
      const uMax = q.isFlower ? 0.996 : 0.496;
      // DataTexture defaults flipY=false (row 0 top = v=0, row H-1 bottom = v=1)
      const uvCorners: Array<[number, number]> = [
        [uMin, 1.0],
        [uMax, 1.0],
        [uMin, 0.0],
        [uMax, 0.0],
      ];

      const nx = sinY * 0.92;
      const ny = 0.39;
      const nz = cosY * 0.92;
      const baseV = qi * 4;

      for (let c = 0; c < 4; c++) {
        const [lx, ly, lz] = localCorners[c];
        const rx = lx * cosY - lz * sinY + q.offsetX;
        const rz = lx * sinY + lz * cosY + q.offsetZ;
        const vIdx = baseV + c;

        positions[vIdx * 3] = rx;
        positions[vIdx * 3 + 1] = ly;
        positions[vIdx * 3 + 2] = rz;

        normals[vIdx * 3] = nx;
        normals[vIdx * 3 + 1] = ny;
        normals[vIdx * 3 + 2] = nz;

        uvs[vIdx * 2] = uvCorners[c][0];
        uvs[vIdx * 2 + 1] = uvCorners[c][1];

        colors[vIdx * 3] = q.colorMul[0];
        colors[vIdx * 3 + 1] = q.colorMul[1];
        colors[vIdx * 3 + 2] = q.colorMul[2];
      }

      indices.push(baseV, baseV + 1, baseV + 2, baseV + 2, baseV + 1, baseV + 3);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeBoundingSphere();
    return geo;
  }

  private emitGlbProxyInstancesToGroup(
    kind: ScatterKind,
    entries: Array<{ x: number; z: number; yaw: number; scale: number; tint: number }>,
    targetGroup: THREE.Group,
    previewOnly: boolean
  ): void {
    if (entries.length === 0) return;

    const addInstanced = (meshes: THREE.InstancedMesh[]) => {
      meshes.forEach((m) => {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
        targetGroup.add(m);
      });
    };

    const previewOpacity = previewOnly ? 0.72 : 1.0;

    if (kind === 'pine') {
      const trunkGeo = new THREE.CylinderGeometry(0.12, 0.22, 1.5, 6);
      trunkGeo.translate(0, 0.75, 0);
      const trunkMat = new THREE.MeshStandardMaterial({
        color: 0x4b3626,
        roughness: 0.92,
        metalness: 0.02,
        transparent: previewOnly,
        opacity: previewOpacity,
      });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, entries.length);
      const tier1Geo = new THREE.ConeGeometry(1.15, 1.9, 7);
      tier1Geo.translate(0, 2.0, 0);
      const tier2Geo = new THREE.ConeGeometry(0.92, 1.65, 7);
      tier2Geo.translate(0, 3.05, 0);
      const foliageMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.85,
        metalness: 0.02,
        transparent: previewOnly,
        opacity: previewOpacity,
      });
      const t1 = new THREE.InstancedMesh(tier1Geo, foliageMat, entries.length);
      const t2 = new THREE.InstancedMesh(tier2Geo, foliageMat.clone(), entries.length);
      trunks.castShadow = t1.castShadow = t2.castShadow = !this.isSoftwareGl;

      entries.forEach((p, i) => {
        const y = this.doc.sampleHeightBilinear(p.x, p.z);
        _vec3A.set(p.x, y, p.z);
        _quat.setFromAxisAngle(_up, p.yaw);
        _scale.setScalar(p.scale);
        _mat4.compose(_vec3A, _quat, _scale);
        trunks.setMatrixAt(i, _mat4);
        t1.setMatrixAt(i, _mat4);
        t2.setMatrixAt(i, _mat4);
        _color.setRGB(0.14 * p.tint, 0.28 * p.tint, 0.16 * p.tint);
        t1.setColorAt(i, _color);
        _color.setRGB(0.18 * p.tint, 0.34 * p.tint, 0.19 * p.tint);
        t2.setColorAt(i, _color);
      });
      addInstanced([trunks, t1, t2]);
    } else if (kind === 'oak') {
      const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 1.7, 7);
      trunkGeo.translate(0, 0.85, 0);
      const trunkMat = new THREE.MeshStandardMaterial({
        color: 0x564130,
        roughness: 0.9,
        metalness: 0.02,
        transparent: previewOnly,
        opacity: previewOpacity,
      });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, entries.length);
      const canopyGeo = new THREE.IcosahedronGeometry(1.15, 1);
      canopyGeo.translate(0, 2.55, 0);
      const canopyMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.82,
        metalness: 0.02,
        transparent: previewOnly,
        opacity: previewOpacity,
      });
      const c1 = new THREE.InstancedMesh(canopyGeo, canopyMat, entries.length);
      trunks.castShadow = c1.castShadow = !this.isSoftwareGl;

      entries.forEach((p, i) => {
        const y = this.doc.sampleHeightBilinear(p.x, p.z);
        _vec3A.set(p.x, y, p.z);
        _quat.setFromAxisAngle(_up, p.yaw);
        _scale.setScalar(p.scale);
        _mat4.compose(_vec3A, _quat, _scale);
        trunks.setMatrixAt(i, _mat4);
        c1.setMatrixAt(i, _mat4);
        _color.setRGB(0.24 * p.tint, 0.39 * p.tint, 0.16 * p.tint);
        c1.setColorAt(i, _color);
      });
      addInstanced([trunks, c1]);
    } else if (kind === 'rock') {
      const rockGeo = new THREE.DodecahedronGeometry(0.95, 0);
      rockGeo.scale(1.15, 0.72, 0.95);
      rockGeo.translate(0, 0.32, 0);
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.92,
        metalness: 0.06,
        flatShading: true,
        transparent: previewOnly,
        opacity: previewOpacity,
      });
      const r1 = new THREE.InstancedMesh(rockGeo, rockMat, entries.length);
      r1.castShadow = r1.receiveShadow = !this.isSoftwareGl;
      entries.forEach((p, i) => {
        const y = this.doc.sampleHeightBilinear(p.x, p.z);
        _vec3A.set(p.x, y, p.z);
        _quat.setFromAxisAngle(_up, p.yaw);
        _scale.setScalar(p.scale);
        _mat4.compose(_vec3A, _quat, _scale);
        r1.setMatrixAt(i, _mat4);
        _color.setRGB(0.42 * p.tint, 0.40 * p.tint, 0.38 * p.tint);
        r1.setColorAt(i, _color);
      });
      addInstanced([r1]);
    } else {
      const puffGeo = new THREE.DodecahedronGeometry(0.55, 1);
      puffGeo.scale(1.15, 0.78, 1.05);
      puffGeo.translate(0, 0.35, 0);
      const shrubMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.86,
        metalness: 0.02,
        transparent: previewOnly,
        opacity: previewOpacity,
      });
      const s1 = new THREE.InstancedMesh(puffGeo, shrubMat, entries.length);
      s1.castShadow = !this.isSoftwareGl;
      entries.forEach((p, i) => {
        const y = this.doc.sampleHeightBilinear(p.x, p.z);
        _vec3A.set(p.x, y, p.z);
        _quat.setFromAxisAngle(_up, p.yaw);
        _scale.setScalar(p.scale);
        _mat4.compose(_vec3A, _quat, _scale);
        s1.setMatrixAt(i, _mat4);
        _color.setRGB(0.24 * p.tint, 0.38 * p.tint, 0.16 * p.tint);
        s1.setColorAt(i, _color);
      });
      addInstanced([s1]);
    }
  }

  public rebuildVegetationLayers(): void {
    while (this.vegetationGroup.children.length > 0) {
      const child = this.vegetationGroup.children[0] as THREE.Mesh;
      this.vegetationGroup.remove(child);
      child.geometry?.dispose();
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
      else child.material?.dispose();
    }

    const veg = this.doc.vegetationSystem;
    const cardBuckets = new Map<
      string,
      { tplId: string; previewOnly: boolean; instances: VegetationParticleInstance[] }
    >();
    const glbBuckets = new Map<
      string,
      {
        kind: ScatterKind;
        previewOnly: boolean;
        entries: Array<{ x: number; z: number; yaw: number; scale: number; tint: number }>;
      }
    >();

    const hashId = (s: string): number => {
      let h = 2166136261;
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return h >>> 0;
    };

    const resolveJitteredGlb = (
      inst: VegetationParticleInstance,
      jitter: GlbVegetationJitterSettings | null
    ) => {
      if (!jitter) {
        return { x: inst.x, z: inst.z, yaw: inst.yaw, scale: inst.scale, tint: inst.tint };
      }
      const rng = mulberry32(hashId(inst.id) || 19);
      const jx = (rng() - 0.5) * 2 * jitter.positionJitter;
      const jz = (rng() - 0.5) * 2 * jitter.positionJitter;
      const jScale = Math.max(0.25, inst.scale * (1 + (rng() - 0.5) * 2 * jitter.scaleJitter));
      const jYaw = inst.yaw + (((rng() - 0.5) * 2 * jitter.rotationJitterDeg) * Math.PI) / 180;
      const wx = Math.max(-HALF_WORLD + 0.35, Math.min(HALF_WORLD - 0.35, inst.x + jx));
      const wz = Math.max(-HALF_WORLD + 0.35, Math.min(HALF_WORLD - 0.35, inst.z + jz));
      return { x: wx, z: wz, yaw: jYaw, scale: jScale, tint: inst.tint };
    };

    for (const layer of veg.particleLayers) {
      if (!layer.visible || layer.instances.length === 0) continue;
      if (layer.sourceKind === 'procedural-cards') {
        const tplId = layer.templateId || veg.activeTemplateId || veg.templates[0]?.id || 'veg-tpl-meadow-1';
        const key = `${tplId}:${layer.previewOnly ? 'prev' : 'exp'}`;
        let b = cardBuckets.get(key);
        if (!b) {
          b = { tplId, previewOnly: layer.previewOnly, instances: [] };
          cardBuckets.set(key, b);
        }
        b.instances.push(...layer.instances);
      } else {
        const kind = layer.glbKind || 'shrub';
        const key = `${kind}:${layer.previewOnly ? 'prev' : 'exp'}`;
        let b = glbBuckets.get(key);
        if (!b) {
          b = { kind, previewOnly: layer.previewOnly, entries: [] };
          glbBuckets.set(key, b);
        }
        for (const inst of layer.instances) {
          b.entries.push(resolveJitteredGlb(inst, layer.glbJitter));
        }
      }
    }

    if (this.pendingSprayInstances.length > 0) {
      if (this.pendingSpraySourceKind === 'procedural-cards') {
        const tplId =
          this.pendingSpraySourceId ||
          veg.activeTemplateId ||
          veg.templates[0]?.id ||
          'veg-tpl-meadow-1';
        const key = `${tplId}:pending`;
        let b = cardBuckets.get(key);
        if (!b) {
          b = { tplId, previewOnly: true, instances: [] };
          cardBuckets.set(key, b);
        }
        b.instances.push(...this.pendingSprayInstances);
      } else {
        const kind = (this.pendingSpraySourceId as ScatterKind) || 'shrub';
        const key = `${kind}:pending`;
        let b = glbBuckets.get(key);
        if (!b) {
          b = { kind, previewOnly: true, entries: [] };
          glbBuckets.set(key, b);
        }
        for (const inst of this.pendingSprayInstances) {
          b.entries.push({ x: inst.x, z: inst.z, yaw: inst.yaw, scale: inst.scale, tint: inst.tint });
        }
      }
    }

    cardBuckets.forEach((bucket) => {
      const tpl = veg.templates.find((t) => t.id === bucket.tplId) ?? veg.templates[0];
      if (!tpl || bucket.instances.length === 0) return;

      const atlasTex = this.getOrBuildVegetationAtlasTexture(tpl);
      const geo = this.buildCompiledCardClusterGeometry(tpl);
      const mat = new THREE.MeshStandardMaterial({
        map: atlasTex,
        alphaTest: tpl.alphaThreshold,
        side: THREE.DoubleSide,
        roughness: 0.86,
        metalness: 0.02,
        vertexColors: true,
        transparent: bucket.previewOnly,
        opacity: bucket.previewOnly ? 0.85 : 1.0,
      });

      const imesh = new THREE.InstancedMesh(geo, mat, bucket.instances.length);
      imesh.name = `VegCards_${tpl.id}`;
      imesh.castShadow = false;
      imesh.receiveShadow = !this.isSoftwareGl;

      bucket.instances.forEach((inst, idx) => {
        const y = this.doc.sampleHeightBilinear(inst.x, inst.z);
        _vec3A.set(inst.x, y, inst.z);
        _quat.setFromAxisAngle(_up, inst.yaw);
        _scale.setScalar(inst.scale);
        _mat4.compose(_vec3A, _quat, _scale);
        imesh.setMatrixAt(idx, _mat4);
        _color.setRGB(inst.tint, inst.tint, inst.tint);
        imesh.setColorAt(idx, _color);
      });

      imesh.instanceMatrix.needsUpdate = true;
      if (imesh.instanceColor) imesh.instanceColor.needsUpdate = true;
      imesh.computeBoundingSphere();
      this.vegetationGroup.add(imesh);
    });

    glbBuckets.forEach((bucket) => {
      this.emitGlbProxyInstancesToGroup(
        bucket.kind,
        bucket.entries,
        this.vegetationGroup,
        bucket.previewOnly
      );
    });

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
    const portalGeo = new THREE.TorusGeometry(0.9, 0.14, 8, 18);

    for (const path of this.doc.paths) {
      const color =
        path.kind === 'river'
          ? 0x38bdf8
          : path.kind === 'cave-tunnel'
            ? 0xf43f5e
            : path.kind === 'bridge'
              ? 0xa78bfa
              : path.kind === 'footpath'
                ? 0x34d399
                : 0xf59e0b;

      const pts = path.points.map((p) => new THREE.Vector3(p.x, p.y + 0.35, p.z));
      if (pts.length >= 2) {
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineBasicMaterial({ color });
        this.pathsGroup.add(new THREE.Line(lineGeo, lineMat));
      }

      const nodeMat = new THREE.MeshBasicMaterial({ color });
      path.points.forEach((rawPt, idx) => {
        const marker = new THREE.Mesh(nodeGeo, nodeMat);
        marker.position.set(rawPt.x, rawPt.y + 0.35, rawPt.z);
        marker.userData = { pathId: path.id, pointIndex: idx };
        this.pathsGroup.add(marker);
      });

      // River asymmetrical bank corridor preview lines
      if (path.kind === 'river' && path.points.length >= 2) {
        const river = normalizeRiverProfile(path.riverProfile);
        const frames = buildResampledTunnelFrames(path, 1.0);
        if (frames.length >= 2) {
          const halfBed = river.bedWidth * 0.5;
          const asymL = 1 - Math.max(-0.85, Math.min(0.85, river.asymmetry)) * 0.45;
          const asymR = 1 + Math.max(-0.85, Math.min(0.85, river.asymmetry)) * 0.45;
          const reachL = halfBed + river.bankLeftWidth * asymL;
          const reachR = halfBed + river.bankRightWidth * asymR;
          const leftPts: THREE.Vector3[] = [];
          const rightPts: THREE.Vector3[] = [];
          for (const fr of frames) {
            const lx = fr.position.x - fr.right.x * reachL;
            const lz = fr.position.z - fr.right.z * reachL;
            const rx = fr.position.x + fr.right.x * reachR;
            const rz = fr.position.z + fr.right.z * reachR;
            leftPts.push(new THREE.Vector3(lx, this.doc.sampleHeightBilinear(lx, lz) + 0.25, lz));
            rightPts.push(new THREE.Vector3(rx, this.doc.sampleHeightBilinear(rx, rz) + 0.25, rz));
          }
          const bankMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 });
          this.pathsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(leftPts), bankMat));
          this.pathsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(rightPts), bankMat.clone()));
        }
      }

      // Cave Tunnel ghost cross-section wireframes + terrain entry markers
      if (path.kind === 'cave-tunnel' && path.points.length >= 2) {
        const frames = buildResampledTunnelFrames(path, 1.6);
        const wireMat = new THREE.LineBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.45,
        });
        for (let i = 0; i < frames.length; i += 2) {
          const fr = frames[i];
          const ringPts: THREE.Vector3[] = [];
          const segs = 12;
          for (let k = 0; k <= segs; k++) {
            const ang = (k / segs) * Math.PI * 2;
            const lx = Math.cos(ang) * fr.halfWidth;
            const ly = Math.sin(ang) * fr.halfHeight;
            ringPts.push(
              new THREE.Vector3(
                fr.position.x + fr.right.x * lx + fr.up.x * ly,
                fr.position.y + fr.right.y * lx + fr.up.y * ly,
                fr.position.z + fr.right.z * lx + fr.up.z * ly
              )
            );
          }
          this.pathsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ringPts), wireMat));
        }

        // Intersection / portal indicators where tunnel meets ground height
        const pMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
        for (const endPt of [path.points[0], path.points[path.points.length - 1]]) {
          const ring = new THREE.Mesh(portalGeo, pMat);
          ring.position.set(endPt.x, endPt.y + 0.35, endPt.z);
          ring.rotation.x = Math.PI / 2;
          this.pathsGroup.add(ring);
        }
      }
    }

    // Opt-in cave formations overlay/preview meshes
    if (this.doc.tunnelFormations.length > 0) {
      const formMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#8e7f70'),
        roughness: 0.88,
        metalness: 0.04,
        side: THREE.DoubleSide,
      });
      for (const inst of this.doc.tunnelFormations) {
        const parentPath = this.doc.paths.find((p) => p.id === inst.pathId);
        if (!parentPath || parentPath.enabled === false) continue;
        const tCfg = normalizeTunnelConfig(parentPath.tunnelConfig);
        if (!tCfg.formations.visible) continue;

        const tipR = Math.max(0.02, inst.radius * (1 - inst.taper));
        const geo = new THREE.CylinderGeometry(tipR, inst.radius, inst.length, 7);
        const mesh = new THREE.Mesh(geo, formMat);
        if (inst.kind === 'stalactite') {
          geo.translate(0, -inst.length * 0.5, 0);
          mesh.rotation.x = Math.PI; // point tip downward
          mesh.rotation.y = (inst.yawDeg * Math.PI) / 180;
        } else {
          mesh.rotation.y = (inst.yawDeg * Math.PI) / 180;
          mesh.rotation.z = 0.65;
        }
        mesh.position.set(inst.x, inst.y, inst.z);
        mesh.castShadow = !this.isSoftwareGl;
        mesh.receiveShadow = !this.isSoftwareGl;
        this.pathsGroup.add(mesh);
      }
    }

    // Remove orphaned standalone path meshes whose source spline no longer exists
    for (let i = this.pathMeshesGroup.children.length - 1; i >= 0; i--) {
      const ch = this.pathMeshesGroup.children[i] as THREE.Mesh;
      const pid = ch.userData?.pathId as string | undefined;
      if (pid && !this.doc.paths.some((p) => p.id === pid && p.enabled !== false)) {
        this.pathMeshesGroup.remove(ch);
        ch.geometry?.dispose();
        if (Array.isArray(ch.material)) ch.material.forEach((m) => m.dispose());
        else ch.material?.dispose();
      }
    }

    this.requestRender();
  }

  public generateStandalonePathMesh(pathId: string): boolean {
    const path = this.doc.paths.find((p) => p.id === pathId);
    if (!path || path.points.length < 2) return false;

    const legacyName = `PathMesh_${path.id}`;
    for (let i = this.pathMeshesGroup.children.length - 1; i >= 0; i--) {
      const c = this.pathMeshesGroup.children[i] as THREE.Mesh;
      if (c.userData?.pathId === path.id || c.name === legacyName) {
        this.pathMeshesGroup.remove(c);
        c.geometry?.dispose();
        if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
        else c.material?.dispose();
      }
    }

    if (path.kind === 'road' || path.kind === 'bridge') {
      const built =
        path.kind === 'road'
          ? generateRoadMesh(path, (wx, wz) => this.doc.sampleHeightBilinear(wx, wz))
          : generateBridgeMesh(path, (wx, wz) => this.doc.sampleHeightBilinear(wx, wz));
      if (!built || built.triangleCount === 0) return false;

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(built.positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(built.normals, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(built.uvs, 2));
      geo.setIndex(new THREE.BufferAttribute(built.indices, 1));
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      geo.computeBoundingSphere();

      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(path.kind === 'bridge' ? '#7a624b' : '#585e68'),
        roughness: 0.85,
        metalness: 0.06,
        side: THREE.DoubleSide,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = built.name;
      mesh.userData = { pathId: path.id };
      mesh.castShadow = !this.isSoftwareGl;
      mesh.receiveShadow = !this.isSoftwareGl;
      this.pathMeshesGroup.add(mesh);
      this.requestRender();
      this.emitDiagnostics();
      return true;
    }

    const frames = buildResampledTunnelFrames(path, 0.75);
    if (frames.length < 2) return false;

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const thickness = 0.25;

    for (let i = 0; i < frames.length; i++) {
      const fr = frames[i];
      const halfW = fr.halfWidth;
      const yLift = path.depthOffset + 0.12;
      const leftTop = new THREE.Vector3(
        fr.position.x - fr.right.x * halfW,
        fr.position.y + yLift + thickness,
        fr.position.z - fr.right.z * halfW
      );
      const rightTop = new THREE.Vector3(
        fr.position.x + fr.right.x * halfW,
        fr.position.y + yLift + thickness,
        fr.position.z + fr.right.z * halfW
      );
      positions.push(leftTop.x, leftTop.y, leftTop.z, rightTop.x, rightTop.y, rightTop.z);
      normals.push(0, 1, 0, 0, 1, 0);
      const vCoord = fr.arcDist * 0.25;
      uvs.push(0, vCoord, 1, vCoord);

      if (i > 0) {
        const a = (i - 1) * 2;
        const b = a + 1;
        const c = i * 2;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const color =
      path.kind === 'river'
        ? '#2d82a3'
        : path.kind === 'footpath'
          ? '#7c6b54'
          : '#5d636c';

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness: path.kind === 'river' ? 0.2 : 0.85,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = legacyName;
    mesh.userData = { pathId: path.id };
    mesh.castShadow = !this.isSoftwareGl;
    mesh.receiveShadow = !this.isSoftwareGl;
    this.pathMeshesGroup.add(mesh);
    this.requestRender();
    this.emitDiagnostics();
    return true;
  }

  public rebuildVolcanicPins(): void {
    while (this.volcanicGroup.children.length > 0) {
      const ch = this.volcanicGroup.children[0] as THREE.Object3D;
      this.volcanicGroup.remove(ch);
      if ('geometry' in ch && (ch as THREE.Mesh).geometry) {
        (ch as THREE.Mesh).geometry.dispose();
      }
      if ('material' in ch && (ch as THREE.Mesh).material) {
        const mat = (ch as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      }
    }

    if (this.doc.volcanicPins.length === 0) {
      this.requestRender();
      return;
    }

    const handleGeo = new THREE.OctahedronGeometry(0.55, 0);
    const featureMat = new THREE.MeshStandardMaterial({
      map: this.pureClayTex,
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.03,
      side: THREE.DoubleSide,
      envMapIntensity: 0.45,
    });

    for (const pin of this.doc.volcanicPins) {
      if (pin.enabled !== false) {
        const built = buildVolcanicPinMesh(pin);
        if (built.triangleCount > 0) {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(built.positions, 3));
          geo.setAttribute('normal', new THREE.BufferAttribute(built.normals, 3));
          geo.setAttribute('uv', new THREE.BufferAttribute(built.uvs, 2));
          geo.setAttribute('color', new THREE.BufferAttribute(built.colors, 3));
          geo.setIndex(new THREE.BufferAttribute(built.indices, 1));
          geo.computeVertexNormals();
          geo.computeBoundingBox();
          geo.computeBoundingSphere();

          const mesh = new THREE.Mesh(geo, featureMat.clone());
          mesh.name = `VolcanicFeature_${pin.id}`;
          mesh.castShadow = !this.isSoftwareGl;
          mesh.receiveShadow = !this.isSoftwareGl;
          this.volcanicGroup.add(mesh);
        }
      }

      const selected = this.toolContext.selectedVolcanicPinId === pin.id;
      const handleColor =
        pin.enabled === false
          ? 0x64748b
          : selected
            ? 0xfbbf24
            : pin.pinType === 'vent-hornito'
              ? 0xf97316
              : 0xf43f5e;
      const handleMat = new THREE.MeshBasicMaterial({
        color: handleColor,
        transparent: true,
        opacity: pin.enabled === false ? 0.55 : 0.95,
      });
      const handleMesh = new THREE.Mesh(handleGeo.clone(), handleMat);
      handleMesh.position.set(
        pin.position.x + pin.surfaceNormal.x * 0.55,
        pin.position.y + pin.surfaceNormal.y * 0.55,
        pin.position.z + pin.surfaceNormal.z * 0.55
      );
      handleMesh.scale.setScalar(selected ? 1.25 : 0.92);
      handleMesh.userData = { volcanicPinId: pin.id };
      this.volcanicGroup.add(handleMesh);
    }

    handleGeo.dispose();
    featureMat.dispose();
    this.requestRender();
    this.emitDiagnostics();
  }

  public getWaterWaveTime(): number {
    return this.waterWaveTime;
  }

  public getPureClayTexture(): THREE.DataTexture {
    return this.pureClayTex;
  }

  public syncPerimeterPreview(): void {
    const pf = this.doc.exportOptions.perimeterFill;
    if (!pf.previewInViewport) {
      this.perimeterPreviewMesh.visible = false;
      return;
    }
    const bottomY = pf.bottomLevel - pf.downwardDepth;
    const apertures = detectTunnelPerimeterApertures(this.doc.paths, WORLD_SIZE, bottomY);
    const built = buildFourSidedPerimeterFillMesh(
      this.doc.heights,
      GRID_SIZE,
      WORLD_SIZE,
      pf,
      apertures
    );
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(built.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(built.normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(built.uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(built.indices, 1));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    this.perimeterPreviewMesh.geometry.dispose();
    this.perimeterPreviewMesh.geometry = geo;
    this.perimeterPreviewMesh.visible = true;
    this.requestRender();
  }

  public syncEnvironment(): void {
    const env = this.doc.environment;
    const mode = resolveWaterSurfaceMode(env);
    const mod = normalizeOceanModifier(env.oceanModifier, env.oceanSeed ?? 7421);
    const effectiveRadius = clampWaterRadius(
      env.waterRadius ?? LANDSCAPE_WATER_BASE_RADIUS,
      HALF_WORLD
    ).effective;
    const subdivInfo = capOceanSubdivision(mod.subdivision, env.qualityTier, this.isSoftwareGl);
    const targetSubdiv = mode === 'plane' ? 1 : subdivInfo.effective;

    if (
      Math.abs(effectiveRadius - this.currentWaterRadius) > 1e-4 ||
      mode !== this.currentWaterMode ||
      targetSubdiv !== this.currentWaterSubdiv
    ) {
      const nextGeo = new THREE.PlaneGeometry(
        effectiveRadius * 2,
        effectiveRadius * 2,
        targetSubdiv,
        targetSubdiv
      );
      nextGeo.rotateX(-Math.PI / 2);
      this.waterMesh.geometry.dispose();
      this.waterMesh.geometry = nextGeo;
      this.currentWaterRadius = effectiveRadius;
      this.currentWaterMode = mode;
      this.currentWaterSubdiv = targetSubdiv;
    }

    this.waterMesh.visible = env.waterEnabled;
    this.waterMesh.position.y = env.waterLevel;

    const waterMat = this.waterMesh.material as THREE.MeshPhysicalMaterial;
    waterMat.roughness = env.waterRoughness ?? 0.14;
    waterMat.opacity = env.waterOpacity ?? 0.72;

    this.waterShaderUniforms.uWaterLevel.value = env.waterLevel;
    this.waterShaderUniforms.uWaterRadius.value = effectiveRadius;
    this.waterShaderUniforms.uWaterSurfaceMode.value = mode === 'ocean' ? 1 : 0;
    this.waterShaderUniforms.uOceanSeed.value = mod.seed;
    this.waterShaderUniforms.uWaterTint.value.set(env.waterTint ?? '#2c7e9c');
    this.waterShaderUniforms.uWaterDeepTint.value.set(env.waterDeepTint ?? '#0e3550');
    this.waterShaderUniforms.uWaterOpacity.value = env.waterOpacity ?? 0.72;
    this.waterShaderUniforms.uWaterReflectionStrength.value = env.waterReflectionStrength ?? 0.75;
    this.waterShaderUniforms.uWaterWaveScale.value = env.waterWaveScale ?? 1.0;
    this.waterShaderUniforms.uWaterWaveSpeed.value = env.waterWaveSpeed ?? 1.0;
    this.waterShaderUniforms.uWaterShoreDepth.value = env.waterShoreDepth ?? 2.4;
    this.waterShaderUniforms.uWaveScale.value = mod.waveScale;
    this.waterShaderUniforms.uWaveAmp.value = mod.waveAmplitude;
    this.waterShaderUniforms.uWaveDirRad.value = THREE.MathUtils.degToRad(mod.waveDirectionDeg);
    this.waterShaderUniforms.uWaveSpeed.value = mod.waveSpeed;
    this.waterShaderUniforms.uWaveDetail.value = mod.waveDetail;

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
    this.skySystem.sync(env, this.preferences.skySystemEnabled);

    const shadowOn = !this.isSoftwareGl && env.qualityTier !== 'basic';
    this.renderer.shadowMap.enabled = shadowOn;
    this.sunLight.castShadow = shadowOn;

    this.requestRender();
  }

  public updateToolContext(next: ActiveToolContext): void {
    const selChanged = next.selectedVolcanicPinId !== this.toolContext.selectedVolcanicPinId;
    this.toolContext = next;
    this.chunkBoundsGroup.visible = next.showChunkBounds;
    if (next.brush.mask.enabled && next.brush.mask.assetUrl) {
      sharedBrushMaskSampler.preload(next.brush.mask.assetUrl);
    }
    this.applyOverlaySettings();
    if (selChanged) {
      this.rebuildVolcanicPins();
    } else {
      this.requestRender();
    }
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

  public setNavigationCameraMode(mode: NavigationCameraMode): void {
    if (mode === this.navigationMode) return;
    if (mode === 'fpv') {
      this.savedOrbitPose = {
        pos: this.camera.position.clone(),
        target: this.controls.target.clone(),
      };
      this.controls.enabled = false;
      this.cameraTargetPos = null;
      this.cameraTargetLook = null;
      this.navigationMode = 'fpv';

      // Extract yaw/pitch from current look direction
      const dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      this.fpvYaw = Math.atan2(-dir.x, -dir.z);
      this.fpvPitch = Math.max(-1.2, Math.min(1.2, Math.asin(Math.max(-0.98, Math.min(0.98, dir.y)))));

      const startX = Math.max(-HALF_WORLD + 4, Math.min(HALF_WORLD - 4, this.camera.position.x * 0.4));
      const startZ = Math.max(-HALF_WORLD + 4, Math.min(HALF_WORLD - 4, this.camera.position.z * 0.4));
      const groundY = this.doc.sampleHeightBilinear(startX, startZ);
      this.camera.position.set(startX, groundY + 1.75, startZ);
      this.applyFpvOrientation();
      this.brushRing.visible = false;
      this.volumetricBrushSphere.visible = false;
    } else {
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
      this.fpvKeys.clear();
      this.fpvStick = { dx: 0, dz: 0 };
      this.fpvDragLooking = false;
      this.fpvDragPointerId = null;
      this.navigationMode = 'orbit';
      this.camera.rotation.set(0, 0, 0);
      if (this.savedOrbitPose) {
        this.camera.position.copy(this.savedOrbitPose.pos);
        this.controls.target.copy(this.savedOrbitPose.target);
      }
      this.controls.enabled = true;
      this.controls.update();
    }
    this.callbacks.onNavigationCameraModeChange?.(this.navigationMode);
    this.requestRender();
  }

  private applyFpvOrientation(): void {
    const euler = new THREE.Euler(this.fpvPitch, this.fpvYaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);
  }

  public requestFpvPointerLock(): void {
    if (this.navigationMode !== 'fpv') return;
    try {
      this.renderer.domElement.requestPointerLock();
    } catch {
      // Ignore browser gesture rejections
    }
  }

  public applyFpvMoveStick(dx: number, dz: number): void {
    this.fpvStick = { dx, dz };
    if (Math.abs(dx) > 0.02 || Math.abs(dz) > 0.02) {
      this.requestRender();
    }
  }

  public applyFpvLookDelta(yawDeltaPx: number, pitchDeltaPx: number): void {
    if (this.navigationMode !== 'fpv') return;
    const sens = 0.0028 * this.preferences.fpvLookSensitivity;
    this.fpvYaw -= yawDeltaPx * sens;
    this.fpvPitch = Math.max(-1.42, Math.min(1.42, this.fpvPitch - pitchDeltaPx * sens));
    this.applyFpvOrientation();
    this.requestRender();
  }

  private stepFpvMovement(dt: number): boolean {
    if (this.navigationMode !== 'fpv') return false;
    let forwardInput = -this.fpvStick.dz;
    let rightInput = this.fpvStick.dx;

    if (this.fpvKeys.has('KeyW') || this.fpvKeys.has('ArrowUp')) forwardInput += 1;
    if (this.fpvKeys.has('KeyS') || this.fpvKeys.has('ArrowDown')) forwardInput -= 1;
    if (this.fpvKeys.has('KeyD') || this.fpvKeys.has('ArrowRight')) rightInput += 1;
    if (this.fpvKeys.has('KeyA') || this.fpvKeys.has('ArrowLeft')) rightInput -= 1;

    const len = Math.hypot(forwardInput, rightInput);
    if (len < 1e-3) return false;

    const runMult = this.fpvKeys.has('ShiftLeft') || this.fpvKeys.has('ShiftRight') ? 1.85 : 1.0;
    const speed = this.preferences.fpvMoveSpeed * runMult;
    const normF = forwardInput / Math.max(1, len);
    const normR = rightInput / Math.max(1, len);

    const sinY = Math.sin(this.fpvYaw);
    const cosY = Math.cos(this.fpvYaw);
    const moveX = (-sinY * normF + cosY * normR) * speed * dt;
    const moveZ = (-cosY * normF - sinY * normR) * speed * dt;

    const currX = this.camera.position.x;
    const currZ = this.camera.position.z;
    const currGround = this.doc.sampleHeightBilinear(currX, currZ);

    const candX = Math.max(-HALF_WORLD + 2, Math.min(HALF_WORLD - 2, currX + moveX));
    const candZ = Math.max(-HALF_WORLD + 2, Math.min(HALF_WORLD - 2, currZ + moveZ));
    const nextGround = this.doc.sampleHeightBilinear(candX, candZ);
    const horizDist = Math.hypot(candX - currX, candZ - currZ);

    // Block ultra-steep upward cliffs (> ~58 deg) & solid SDF rock walls
    let finalX = candX;
    let finalZ = candZ;
    let finalY = nextGround + 1.75;

    const slopeTan = horizDist > 1e-4 ? (nextGround - currGround) / horizDist : 0;
    const sdfVal = this.doc.sampleSdfWorld(candX, nextGround + 0.9, candZ);
    if (slopeTan > 1.6 || sdfVal < -0.15) {
      // Slide / reject blocked step cleanly
      finalX = currX;
      finalZ = currZ;
      finalY = currGround + 1.75;
    }

    this.camera.position.set(finalX, finalY, finalZ);
    this.applyFpvOrientation();
    return true;
  }

  public stepFpvScroll(deltaY: number, shiftKey: boolean, deltaX = 0): void {
    if (this.navigationMode !== 'fpv') return;
    const rawDelta = shiftKey && Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
    if (Math.abs(rawDelta) < 1e-3) return;
    const stepMag = Math.max(-3.0, Math.min(3.0, rawDelta / 100)) * Math.max(1.2, this.preferences.fpvMoveSpeed * 0.18);
    const forwardAmt = shiftKey ? 0 : -stepMag;
    const rightAmt = shiftKey ? Math.sign(rawDelta) * Math.abs(stepMag) : 0;

    const sinY = Math.sin(this.fpvYaw);
    const cosY = Math.cos(this.fpvYaw);
    const moveX = -sinY * forwardAmt + cosY * rightAmt;
    const moveZ = -cosY * forwardAmt - sinY * rightAmt;

    const currX = this.camera.position.x;
    const currZ = this.camera.position.z;
    const currGround = this.doc.sampleHeightBilinear(currX, currZ);
    const candX = Math.max(-HALF_WORLD + 2, Math.min(HALF_WORLD - 2, currX + moveX));
    const candZ = Math.max(-HALF_WORLD + 2, Math.min(HALF_WORLD - 2, currZ + moveZ));
    const nextGround = this.doc.sampleHeightBilinear(candX, candZ);
    const horizDist = Math.hypot(candX - currX, candZ - currZ);
    const slopeTan = horizDist > 1e-4 ? (nextGround - currGround) / horizDist : 0;
    const sdfVal = this.doc.sampleSdfWorld(candX, nextGround + 0.9, candZ);

    if (slopeTan <= 1.6 && sdfVal >= -0.15) {
      this.camera.position.set(candX, nextGround + 1.75, candZ);
      this.applyFpvOrientation();
      this.requestRender();
    }
  }

  public animateCameraPreset(preset: 'perspective' | 'top' | 'front' | 'canyon' | 'iso'): void {
    if (this.navigationMode === 'fpv') {
      this.setNavigationCameraMode('orbit');
    }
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

  private updateBrushPreview(hitPoint: Point3 | null, normal: Point3 | null = null): void {
    if (
      this.navigationMode === 'fpv' ||
      !hitPoint ||
      this.toolContext.interactionMode === 'orbit'
    ) {
      this.brushRing.visible = false;
      this.volumetricBrushSphere.visible = false;
      this.volcanicHoverRing.visible = false;
      return;
    }

    const ws = this.toolContext.workspace;
    if (ws === 'volcanic') {
      this.brushRing.visible = false;
      this.volumetricBrushSphere.visible = false;
      this.volcanicHoverRing.visible = true;
      this.volcanicHoverRing.position.set(hitPoint.x, hitPoint.y, hitPoint.z);
      const nVec = normal
        ? _vec3A.set(normal.x, normal.y, normal.z).normalize()
        : _vec3A.set(0, 1, 0);
      _quat.setFromUnitVectors(_up, nVec);
      this.volcanicHoverRing.quaternion.copy(_quat);
      const scale = this.toolContext.volcanicTool === 'pin-crater' ? 2.4 : 1.1;
      this.volcanicHoverRing.scale.setScalar(scale);
      (this.volcanicHoverRing.material as THREE.LineBasicMaterial).color.setHex(
        this.toolContext.volcanicTool === 'pin-crater' ? 0xf43f5e : 0xf97316
      );
      return;
    }
    this.volcanicHoverRing.visible = false;

    if (ws === 'volumetric') {
      this.brushRing.visible = false;
      if (
        this.toolContext.volumetricTool === 'mixer-cave' ||
        this.toolContext.volumetricTool === 'pick-cave-surface'
      ) {
        this.volumetricBrushSphere.visible = false;
        return;
      }
      this.volumetricBrushSphere.visible = true;
      this.volumetricBrushSphere.position.set(hitPoint.x, hitPoint.y, hitPoint.z);
      this.volumetricBrushSphere.scale.setScalar(
        Math.max(1.2, this.toolContext.brush.radius * 0.65)
      );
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
    if (
      ws === 'environment' ||
      ws === 'export' ||
      (ws === 'materials' && this.toolContext.materialTool === 'mixer')
    ) {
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

  private raycastTerrainOrVolume(
    clientX: number,
    clientY: number
  ): { point: Point3; normal: Point3 | null; isVolumetric: boolean } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const targets: THREE.Object3D[] = [...this.tileMeshes];
    if (
      (this.toolContext.workspace === 'volumetric' || this.toolContext.workspace === 'volcanic') &&
      this.volumetricMesh &&
      this.volumetricMesh.visible
    ) {
      targets.push(this.volumetricMesh);
    }
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;
    const h0 = hits[0];
    const p = h0.point;
    let n: Point3 | null = null;
    if (h0.face) {
      const nWorld = h0.face.normal.clone();
      const normMat = new THREE.Matrix3().getNormalMatrix(h0.object.matrixWorld);
      nWorld.applyMatrix3(normMat).normalize();
      if (nWorld.dot(this.raycaster.ray.direction) > 0) {
        nWorld.negate();
      }
      n = { x: nWorld.x, y: nWorld.y, z: nWorld.z };
    }
    return {
      point: { x: p.x, y: p.y, z: p.z },
      normal: n,
      isVolumetric: h0.object === this.volumetricMesh,
    };
  }

  private raycastVolcanicPinHandle(clientX: number, clientY: number): string | null {
    if (this.toolContext.workspace !== 'volcanic') return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const handles = this.volcanicGroup.children.filter((c) => Boolean(c.userData?.volcanicPinId));
    const hits = this.raycaster.intersectObjects(handles, false);
    if (hits.length === 0) return null;
    return String(hits[0].object.userData.volcanicPinId);
  }

  private raycastPathNodeHandle(
    clientX: number,
    clientY: number
  ): { pathId: string; pointIndex: number } | null {
    if (this.toolContext.workspace !== 'paths') return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const handles = this.pathsGroup.children.filter((c) => c.userData?.pathId);
    const hits = this.raycaster.intersectObjects(handles, false);
    if (hits.length === 0) return null;
    const ud = hits[0].object.userData;
    return { pathId: ud.pathId, pointIndex: ud.pointIndex };
  }

  private handleSculptPoint(
    pt: Point3,
    normal: Point3 | null,
    isFirst: boolean,
    shiftKey: boolean,
    isVolumetric = false
  ): void {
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
      if (ctx.materialTool === 'mixer') {
        // Mixer is a parameter operation on the selected persistent surface-material layer,
        // not a viewport paint/weight stroke and never creates a new layer.
        this.lastBrushPos = null;
        return;
      }
      if (ctx.materialTool === 'texture-fill' && isFirst) {
        const dirty = this.doc.applyTextureFillBucket(
          pt.x,
          pt.z,
          ctx.materialChannel,
          ctx.textureFillOptions,
          ctx.brush
        );
        if (dirty.length > 0) {
          this.rebuildTiles(dirty);
          this.callbacks.onDocumentMutated();
        }
        return;
      }
      const prev = this.lastBrushPos ?? pt;
      const guidePath = ctx.paintPathGuide?.pathId
        ? this.doc.paths.find((p) => p.id === ctx.paintPathGuide?.pathId && p.points.length >= 2)
        : undefined;
      const paintGuideArg =
        guidePath && ctx.paintPathGuide
          ? { path: guidePath, state: ctx.paintPathGuide }
          : undefined;
      let effPt = pt;
      if (paintGuideArg && paintGuideArg.state.snapEnabled) {
        const snap = evaluatePaintPathGuideSample(
          paintGuideArg.path,
          pt.x,
          pt.z,
          paintGuideArg.state.falloffWidth,
          paintGuideArg.state.flowTiling
        );
        effPt = { ...pt, x: snap.snappedX, z: snap.snappedZ };
      }
      const dirtyTiles = this.doc.applyMaterialBrushSegment(
        ctx.materialChannel,
        prev.x,
        prev.z,
        effPt.x,
        effPt.z,
        ctx.brush,
        this.activeWeightTouched,
        origin.x,
        origin.z,
        paintGuideArg,
        ctx.brush.eraseMode === true || shiftKey
      );
      if (dirtyTiles.length > 0) {
        this.rebuildTiles(dirtyTiles);
      }
      this.lastBrushPos = effPt;
    } else if (ctx.workspace === 'volumetric') {
      if (ctx.volumetricTool === 'mixer-cave') {
        // Material Mixer is a parameter/recipe operation, never a viewport brush stroke.
        this.lastBrushPos = null;
        return;
      }
      if (ctx.volumetricTool === 'pick-cave-surface' && isFirst) {
        const tunnels = this.doc.paths.filter((p) => p.kind === 'cave-tunnel');
        const surfaceClass = classifyCaveSurfacePoint(
          pt,
          normal ?? { x: 0, y: 1, z: 0 },
          (wx, wy, wz) => this.doc.sampleSdfWorld(wx, wy, wz),
          tunnels
        );
        this.callbacks.onCaveSurfacePicked?.(surfaceClass);
        return;
      }

      if (ctx.volumetricTool === 'paint-cave-colour') {
        if (isFirst && !this.caveStrokeBefore) {
          this.caveStrokeBefore = structuredClone(this.doc.caveData);
        }
        const { u, v } = this.worldToCaveUv(pt);
        const radiusNorm = Math.max(0.03, (ctx.brush.radius / 48) * 0.5);
        this.doc.caveData = applyCaveColourPaintStamp(
          this.doc.caveData,
          u,
          v,
          radiusNorm,
          ctx.brush.strength,
          ctx.brush.eraseMode === true || shiftKey
        );
        this.caveStrokeDirty = true;
        this.syncCaveVisuals();
        this.lastBrushPos = pt;
        return;
      }

      if (ctx.volumetricTool === 'paint-cave-displacement') {
        if (isFirst && !this.caveStrokeBefore) {
          this.caveStrokeBefore = structuredClone(this.doc.caveData);
        }
        const { u, v } = this.worldToCaveUv(pt);
        const radiusNorm = Math.max(0.03, (ctx.brush.radius / 48) * 0.5);
        this.doc.caveData = applyCaveDisplacementStamp(
          this.doc.caveData,
          u,
          v,
          radiusNorm,
          ctx.brush.strength,
          shiftKey
        );
        this.caveStrokeDirty = true;
        this.syncCaveVisuals();
        this.lastBrushPos = pt;
        return;
      }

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
      const kindMap: Record<PathTool, SplinePath['kind']> = {
        'draw-road': 'road',
        'draw-river': 'river',
        'draw-footpath': 'footpath',
        'draw-shoreline': 'shoreline',
        'draw-bridge': 'bridge',
        'draw-cave-tunnel': 'cave-tunnel',
      };
      const kind = kindMap[ctx.pathTool] ?? 'road';
      let path: SplinePath | undefined = this.doc.paths.find((p) => p.id === this.activePathId);
      if (!path) {
        path = {
          id: `path-${Date.now()}`,
          name: `${kind.replace('-', ' ')} ${this.doc.paths.length + 1}`,
          kind,
          width: kind === 'river' ? 5.5 : kind === 'footpath' ? 2.4 : 4.2,
          height: kind === 'cave-tunnel' ? 3.8 : undefined,
          shoulderWidth: kind === 'cave-tunnel' ? 2.0 : 3.5,
          depthOffset: kind === 'river' ? -0.9 : kind === 'bridge' ? 1.8 : 0.05,
          tension: 0.5,
          profileShape: kind === 'cave-tunnel' ? 'arched' : undefined,
          roofCurvature: kind === 'cave-tunnel' ? 0.65 : undefined,
          floorFlatness: kind === 'cave-tunnel' ? 0.75 : undefined,
          portalRadius: kind === 'cave-tunnel' ? 1.2 : undefined,
          roadProfile: kind === 'road' ? structuredClone(DEFAULT_ROAD_PROFILE) : undefined,
          bridgeProfile: kind === 'bridge' ? structuredClone(DEFAULT_BRIDGE_PROFILE) : undefined,
          riverProfile: kind === 'river' ? structuredClone(DEFAULT_RIVER_PROFILE) : undefined,
          tunnelConfig: kind === 'cave-tunnel' ? structuredClone(DEFAULT_TUNNEL_CONFIG) : undefined,
          points: [],
        };
        this.doc.paths.push(path);
        this.activePathId = path.id;
      }
      path.points.push({ x: pt.x, y: pt.y, z: pt.z, chamberScale: 1.0 });
      this.rebuildPathOverlays();
      this.callbacks.onActivePathUpdated();
    } else if (ctx.workspace === 'scatter') {
      if (ctx.scatterTool === 'spray-vegetation') {
        const sourceKind: VegetationSourceKind = ctx.activeSpraySourceKind ?? 'procedural-cards';
        const sourceId =
          sourceKind === 'glb-vegetation'
            ? ctx.scatterKind
            : ctx.activeVegetationTemplateId ||
              this.doc.vegetationSystem.activeTemplateId ||
              'veg-tpl-meadow-1';
        const count = isFirst ? 5 : 3;
        const spawned: VegetationParticleInstance[] = [];
        const stampSeed = Math.floor(
          ((pt.x + HALF_WORLD) * 73856093) ^ ((pt.z + HALF_WORLD) * 19349663) ^ Date.now()
        ) >>> 0;
        const rng = mulberry32(stampSeed || 907);

        for (let i = 0; i < count; i++) {
          const ang = rng() * Math.PI * 2;
          const rad = Math.sqrt(rng()) * ctx.brush.radius * 0.88;
          const wx = Math.max(-HALF_WORLD + 0.5, Math.min(HALF_WORLD - 0.5, pt.x + Math.cos(ang) * rad));
          const wz = Math.max(-HALF_WORLD + 0.5, Math.min(HALF_WORLD - 0.5, pt.z + Math.sin(ang) * rad));
          if (ctx.brush.mask.enabled && ctx.brush.mask.assetUrl) {
            const mw = sharedBrushMaskSampler.sample(
              ctx.brush.mask,
              wx,
              wz,
              pt.x,
              pt.z,
              ctx.brush.radius,
              origin.x,
              origin.z
            );
            if (mw < 0.2) continue;
          }
          const wy = this.doc.sampleHeightBilinear(wx, wz);
          if (this.doc.environment.waterEnabled && wy < this.doc.environment.waterLevel + 0.12) {
            continue;
          }
          const gx = Math.max(0, Math.min(GRID_SIZE - 1, Math.round((wx + HALF_WORLD) / CELL_SIZE)));
          const gz = Math.max(0, Math.min(GRID_SIZE - 1, Math.round((wz + HALF_WORLD) / CELL_SIZE)));
          const [, ny] = this.doc.sampleNormal(gx, gz);
          const slopeDeg = (Math.acos(Math.max(-1, Math.min(1, ny))) * 180) / Math.PI;
          if (slopeDeg > 58) continue;

          spawned.push({
            id: `spray-${Date.now()}-${Math.floor(rng() * 1e6)}-${i}`,
            x: wx,
            y: wy,
            z: wz,
            yaw: rng() * Math.PI * 2,
            scale: 0.78 + rng() * 0.48,
            tint: 0.85 + rng() * 0.28,
            variantIdx: i % 4,
            sourceId,
          });
        }
        if (spawned.length > 0) {
          this.callbacks.onVegetationSprayStroke?.(spawned, sourceKind, sourceId);
        }
        return;
      }

      if (ctx.scatterTool === 'erase-vegetation-zone') {
        this.callbacks.onVegetationExclusionStroke?.(pt.x, pt.z, ctx.brush.radius, isFirst);
        return;
      }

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
    } else if (ctx.workspace === 'volcanic' && isFirst) {
      const pinType = ctx.volcanicTool === 'pin-crater' ? 'crater' : 'vent-hornito';
      const domain = isVolumetric ? 'cave' : 'surface';
      const ownerId = isVolumetric ? this.doc.caveData.id : SURFACE_TERRAIN_OWNER_ID;
      const seed = Math.floor(Math.random() * 89999) + 1000;
      const surfaceNormal = normal ?? { x: 0, y: 1, z: 0 };
      const idxLabel = this.doc.volcanicPins.filter((p) => p.pinType === pinType).length + 1;
      const rawPin: VolcanicPin =
        pinType === 'crater'
          ? {
              id: `vpin-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              pinType: 'crater',
              name: `Crater ${idxLabel}`,
              enabled: true,
              domain,
              ownerId,
              position: { ...pt },
              surfaceNormal: { ...surfaceNormal },
              rotationDeg: 0,
              seed,
              seedLocked: false,
              hostBlend: 0.68,
              craterParams: structuredClone(DEFAULT_CRATER_PARAMS),
            }
          : {
              id: `vpin-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              pinType: 'vent-hornito',
              name: `Vent & Hornito ${idxLabel}`,
              enabled: true,
              domain,
              ownerId,
              position: { ...pt },
              surfaceNormal: { ...surfaceNormal },
              rotationDeg: 0,
              seed,
              seedLocked: false,
              hostBlend: 0.68,
            };
      const added = this.doc.addVolcanicPin(rawPin);
      this.rebuildVolcanicPins();
      this.callbacks.onVolcanicPinPlaced?.(added);
      this.callbacks.onDocumentMutated();
    }
  }

  private clearPendingTouchGrace(): void {
    if (this.pendingTouchGraceTimer !== null) {
      window.clearTimeout(this.pendingTouchGraceTimer);
      this.pendingTouchGraceTimer = null;
    }
    this.pendingTouchPointerId = null;
  }

  private cancelPendingOrActiveStroke(): void {
    this.clearPendingTouchGrace();
    if (this.isSculpting) {
      this.isSculpting = false;
      this.lastBrushPos = null;
      this.strokeOriginPos = null;
      this.activeHeightTouched.clear();
      this.activeWeightTouched.clear();
      this.activeSdfTouched.clear();
      if (this.caveStrokeBefore) {
        this.doc.caveData = this.caveStrokeBefore;
        this.caveStrokeBefore = null;
        this.caveStrokeDirty = false;
        this.syncCaveVisuals();
      }
    }
  }

  private commitCompletedStroke(): void {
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
      this.doc.commitSdfStroke(
        `Volumetric: ${this.toolContext.volumetricTool}`,
        this.activeSdfTouched
      );
      this.activeSdfTouched.clear();
      this.callbacks.onDocumentMutated();
    }
    if (this.caveStrokeDirty && this.caveStrokeBefore) {
      const nextCave = structuredClone(this.doc.caveData);
      this.doc.caveData = this.caveStrokeBefore;
      this.caveStrokeBefore = null;
      this.caveStrokeDirty = false;
      this.callbacks.onCaveEdited?.(`Paint Cave (${this.toolContext.volumetricTool})`, nextCave);
    }
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    const beginSculpt = (
      pointerId: number,
      hit: Point3,
      normal: Point3 | null,
      shiftKey: boolean,
      isVolumetric = false
    ) => {
      this.controls.enabled = false;
      this.isSculpting = true;
      this.lastBrushPos = hit;
      this.strokeOriginPos = hit;
      this.activeHeightTouched.clear();
      this.activeWeightTouched.clear();
      this.activeSdfTouched.clear();
      try {
        dom.setPointerCapture(pointerId);
      } catch {
        // Ignore capture failure on cancelled pointer
      }
      this.handleSculptPoint(hit, normal, true, shiftKey, isVolumetric);
      this.updateBrushPreview(hit, normal);
      this.requestRender();
    };

    const replayBufferedTouchSamples = (pointerId: number, samples: BufferedTouchSample[]) => {
      for (const s of samples) {
        const hitInfo = this.raycastTerrainOrVolume(s.clientX, s.clientY);
        if (!hitInfo) continue;
        if (!this.isSculpting) {
          beginSculpt(pointerId, hitInfo.point, hitInfo.normal, s.shiftKey, hitInfo.isVolumetric);
        } else {
          this.handleSculptPoint(
            hitInfo.point,
            hitInfo.normal,
            false,
            s.shiftKey,
            hitInfo.isVolumetric
          );
          this.updateBrushPreview(hitInfo.point, hitInfo.normal);
        }
      }
      this.requestRender();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (this.navigationMode === 'fpv') {
        if (e.pointerType !== 'touch' && !this.pointerLocked && (e.button === 0 || e.button === 2)) {
          this.fpvDragLooking = true;
          this.fpvDragPointerId = e.pointerId;
          this.fpvDragLast = { x: e.clientX, y: e.clientY };
          try {
            dom.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture failure
          }
        }
        return;
      }

      if (e.pointerType === 'touch') {
        const canSculpt =
          this.toolContext.interactionMode === 'tool' &&
          this.toolContext.workspace !== 'environment' &&
          this.toolContext.workspace !== 'export';

        const res = this.touchNav.onPointerDown(
          e.pointerId,
          e.pointerType,
          e.clientX,
          e.clientY,
          e.shiftKey,
          canSculpt ? 'tool' : 'orbit',
          performance.now()
        );

        if (res.cancelledGraceBrush) {
          this.cancelPendingOrActiveStroke();
        }
        if (res.enteredHandOverride || this.touchNav.phase === 'hand-override') {
          this.controls.enabled = true;
          this.callbacks.onTouchOverrideChange?.(true);
          return;
        }

        if (!canSculpt || this.touchNav.phase !== 'grace') {
          this.controls.enabled = true;
          return;
        }

        const hitInfo = this.raycastTerrainOrVolume(e.clientX, e.clientY);
        if (!hitInfo) {
          this.controls.enabled = true;
          return;
        }

        // Start 800 ms touch-only grace window before committing brush stroke (DBG-0012)
        this.controls.enabled = false;
        this.pendingTouchPointerId = e.pointerId;
        this.pendingTouchGraceTimer = window.setTimeout(() => {
          this.pendingTouchGraceTimer = null;
          const pid = this.pendingTouchPointerId;
          this.pendingTouchPointerId = null;
          const replay = this.touchNav.pollGraceExpiration(performance.now());
          if (replay && replay.length > 0 && pid !== null) {
            replayBufferedTouchSamples(pid, replay);
          }
        }, TOUCH_BRUSH_GRACE_MS);
        return;
      }

      // Reset touch tracking if a non-touch pointer begins
      if (this.touchNav.activePointers.size === 0 && this.touchNav.phase !== 'idle') {
        this.touchNav.reset();
        this.callbacks.onTouchOverrideChange?.(false);
      }

      // Path node dragging takes priority if hovering a node marker in Paths workspace
      if (e.button === 0 && this.toolContext.workspace === 'paths' && this.toolContext.interactionMode === 'tool') {
        const handle = this.raycastPathNodeHandle(e.clientX, e.clientY);
        if (handle) {
          this.draggingPathPoint = handle;
          this.controls.enabled = false;
          dom.setPointerCapture(e.pointerId);
          return;
        }
      }

      // Existing volcanic virtual pin handle click selects the handle without placing a duplicate
      if (
        e.button === 0 &&
        this.toolContext.workspace === 'volcanic' &&
        this.toolContext.interactionMode === 'tool'
      ) {
        const pickedPinId = this.raycastVolcanicPinHandle(e.clientX, e.clientY);
        if (pickedPinId) {
          this.callbacks.onVolcanicPinSelected?.(pickedPinId);
          return;
        }
      }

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

      const hitInfo = this.raycastTerrainOrVolume(e.clientX, e.clientY);
      if (!hitInfo) {
        this.controls.enabled = true;
        return;
      }
      beginSculpt(e.pointerId, hitInfo.point, hitInfo.normal, e.shiftKey, hitInfo.isVolumetric);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.navigationMode === 'fpv') {
        if (this.pointerLocked) {
          this.applyFpvLookDelta(e.movementX, e.movementY);
        } else if (this.fpvDragLooking && e.pointerId === this.fpvDragPointerId && e.pointerType !== 'touch') {
          const dx = e.clientX - this.fpvDragLast.x;
          const dy = e.clientY - this.fpvDragLast.y;
          this.fpvDragLast = { x: e.clientX, y: e.clientY };
          this.applyFpvLookDelta(dx, dy);
        }
        return;
      }

      if (this.draggingPathPoint) {
        const hitInfo = this.raycastTerrainOrVolume(e.clientX, e.clientY);
        if (hitInfo) {
          const p = this.doc.paths.find((x) => x.id === this.draggingPathPoint?.pathId);
          const ptObj = p?.points[this.draggingPathPoint.pointIndex];
          if (ptObj) {
            ptObj.x = hitInfo.point.x;
            ptObj.y = hitInfo.point.y;
            ptObj.z = hitInfo.point.z;
            this.rebuildPathOverlays();
          }
        }
        return;
      }

      if (e.pointerType === 'touch') {
        const moveRes = this.touchNav.onPointerMove(
          e.pointerId,
          e.clientX,
          e.clientY,
          e.shiftKey,
          performance.now()
        );
        if (this.touchNav.phase === 'hand-override') {
          this.controls.enabled = true;
          return;
        }
        if (moveRes.promotedFromGrace) {
          this.clearPendingTouchGrace();
          replayBufferedTouchSamples(e.pointerId, moveRes.promotedFromGrace);
          return;
        }
        if (moveRes.paintSample) {
          const hitInfo = this.raycastTerrainOrVolume(
            moveRes.paintSample.clientX,
            moveRes.paintSample.clientY
          );
          if (hitInfo) {
            const gx = Math.round(this.doc.worldToGridX(hitInfo.point.x));
            const gz = Math.round(this.doc.worldToGridZ(hitInfo.point.z));
            const slopeDeg = (Math.atan(this.doc.sampleSlope(gx, gz)) * 180) / Math.PI;
            this.callbacks.onHoverPoint(
              hitInfo.point,
              slopeDeg,
              hitInfo.normal,
              hitInfo.isVolumetric
            );
            this.updateBrushPreview(hitInfo.point, hitInfo.normal);
            if (!this.isSculpting) {
              beginSculpt(
                e.pointerId,
                hitInfo.point,
                hitInfo.normal,
                moveRes.paintSample.shiftKey,
                hitInfo.isVolumetric
              );
            } else {
              this.handleSculptPoint(
                hitInfo.point,
                hitInfo.normal,
                false,
                moveRes.paintSample.shiftKey,
                hitInfo.isVolumetric
              );
            }
          }
          this.requestRender();
        }
        return;
      }

      const hitInfo = this.raycastTerrainOrVolume(e.clientX, e.clientY);
      if (hitInfo) {
        const gx = Math.round(this.doc.worldToGridX(hitInfo.point.x));
        const gz = Math.round(this.doc.worldToGridZ(hitInfo.point.z));
        const slopeDeg = (Math.atan(this.doc.sampleSlope(gx, gz)) * 180) / Math.PI;
        this.callbacks.onHoverPoint(
          hitInfo.point,
          slopeDeg,
          hitInfo.normal,
          hitInfo.isVolumetric
        );
      } else {
        this.callbacks.onHoverPoint(null, null, null, false);
      }
      this.updateBrushPreview(hitInfo?.point ?? null, hitInfo?.normal ?? null);

      if (this.isSculpting && hitInfo) {
        this.handleSculptPoint(
          hitInfo.point,
          hitInfo.normal,
          false,
          e.shiftKey,
          hitInfo.isVolumetric
        );
      }
      this.requestRender();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (this.navigationMode === 'fpv') {
        if (this.fpvDragLooking && e.pointerId === this.fpvDragPointerId) {
          this.fpvDragLooking = false;
          this.fpvDragPointerId = null;
          if (dom.hasPointerCapture(e.pointerId)) {
            dom.releasePointerCapture(e.pointerId);
          }
        }
        return;
      }

      if (
        e.type === 'lostpointercapture' &&
        !this.touchNav.activePointers.has(e.pointerId) &&
        !this.isSculpting &&
        !this.draggingPathPoint
      ) {
        return;
      }

      if (this.draggingPathPoint) {
        this.draggingPathPoint = null;
        if (dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId);
        this.controls.enabled = true;
        this.callbacks.onActivePathUpdated();
        return;
      }

      if (e.pointerType === 'touch') {
        if (!this.touchNav.activePointers.has(e.pointerId)) {
          return;
        }
        this.clearPendingTouchGrace();
        const isCancel = e.type === 'pointercancel' || e.type === 'lostpointercapture';
        const res = this.touchNav.onPointerEnd(e.pointerId, isCancel);

        if (res.singleTapBuffered && res.singleTapBuffered.length > 0 && !isCancel) {
          replayBufferedTouchSamples(e.pointerId, res.singleTapBuffered);
        }

        if (this.isSculpting) {
          this.isSculpting = false;
          this.lastBrushPos = null;
          this.strokeOriginPos = null;
          if (isCancel) {
            this.activeHeightTouched.clear();
            this.activeWeightTouched.clear();
            this.activeSdfTouched.clear();
            if (this.caveStrokeBefore) {
              this.doc.caveData = this.caveStrokeBefore;
              this.caveStrokeBefore = null;
              this.caveStrokeDirty = false;
              this.syncCaveVisuals();
            }
          } else {
            this.commitCompletedStroke();
          }
        }

        if (res.restoredToolMode !== null || this.touchNav.activePointers.size === 0) {
          this.callbacks.onTouchOverrideChange?.(false);
          this.controls.enabled = true;
        }
        if (dom.hasPointerCapture(e.pointerId)) {
          dom.releasePointerCapture(e.pointerId);
        }
        return;
      }

      if (this.isSculpting) {
        this.isSculpting = false;
        this.lastBrushPos = null;
        this.strokeOriginPos = null;
        if (dom.hasPointerCapture(e.pointerId)) {
          dom.releasePointerCapture(e.pointerId);
        }
        this.commitCompletedStroke();
      }
      this.controls.enabled = true;
    };

    const onPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === dom;
      this.callbacks.onPointerLockChange?.(this.pointerLocked);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (this.navigationMode === 'fpv') {
        this.fpvKeys.add(e.code);
        if (e.code === 'Escape' && this.pointerLocked) {
          document.exitPointerLock();
        }
        this.requestRender();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.fpvKeys.delete(e.code);
    };

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      this.cancelPendingOrActiveStroke();
    };

    const onContextRestored = () => {
      this.rebuildAllTiles();
      this.rebuildVolumetricMesh();
      this.rebuildScatterInstances();
      this.rebuildVegetationLayers();
      this.rebuildVolcanicPins();
      this.syncCaveVisuals();
      this.requestRender();
    };

    const onWheel = (e: WheelEvent) => {
      if (this.navigationMode === 'fpv') {
        e.preventDefault();
        this.stepFpvScroll(e.deltaY, e.shiftKey, e.deltaX);
      }
    };

    const onResize = () => this.resize();

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('lostpointercapture', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('contextmenu', (ev) => ev.preventDefault());
    dom.addEventListener('webglcontextlost', onContextLost);
    dom.addEventListener('webglcontextrestored', onContextRestored);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);

    this.cleanupListeners = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('lostpointercapture', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('webglcontextlost', onContextLost);
      dom.removeEventListener('webglcontextrestored', onContextRestored);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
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
    this.fpvDofComposer?.setSize(width, height);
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
      const env = this.doc.environment;
      const waterMode = resolveWaterSurfaceMode(env);
      if (this.skySystem.update(dt, env, this.camera, this.preferences.skySystemEnabled)) {
        keepAnimating = true;
      }
      if (env.waterEnabled && waterMode === 'ocean' && env.waterWaveAnimation) {
        this.waterWaveTime += dt;
        this.waterShaderUniforms.uWaterWaveTime.value = this.waterWaveTime;
        keepAnimating = true;
      }
      if (env.waterEnabled && env.waterTextureAnimation) {
        this.waterTexTime += dt;
        this.waterShaderUniforms.uWaterTexTime.value = this.waterTexTime;
        keepAnimating = true;
      }

      if (this.navigationMode === 'fpv') {
        if (this.stepFpvMovement(dt)) {
          keepAnimating = true;
        }
      } else {
        if (this.cameraTargetPos && this.cameraTargetLook) {
          const lambda = 7.5;
          this.camera.position.x = THREE.MathUtils.damp(
            this.camera.position.x,
            this.cameraTargetPos.x,
            lambda,
            dt
          );
          this.camera.position.y = THREE.MathUtils.damp(
            this.camera.position.y,
            this.cameraTargetPos.y,
            lambda,
            dt
          );
          this.camera.position.z = THREE.MathUtils.damp(
            this.camera.position.z,
            this.cameraTargetPos.z,
            lambda,
            dt
          );
          this.controls.target.x = THREE.MathUtils.damp(
            this.controls.target.x,
            this.cameraTargetLook.x,
            lambda,
            dt
          );
          this.controls.target.y = THREE.MathUtils.damp(
            this.controls.target.y,
            this.cameraTargetLook.y,
            lambda,
            dt
          );
          this.controls.target.z = THREE.MathUtils.damp(
            this.controls.target.z,
            this.cameraTargetLook.z,
            lambda,
            dt
          );
          if (this.camera.position.distanceTo(this.cameraTargetPos) < 0.25) {
            this.cameraTargetPos = null;
            this.cameraTargetLook = null;
          } else {
            keepAnimating = true;
          }
        }
        this.controls.update();
      }

      const t0 = performance.now();
      if (this.navigationMode === 'fpv' && this.fpvDofComposer) {
        this.fpvDofComposer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      this.lastRenderMs = Math.max(0.1, performance.now() - t0);
      this.avgRenderMs =
        this.avgRenderMs === 0 ? this.lastRenderMs : this.avgRenderMs * 0.85 + this.lastRenderMs * 0.15;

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
    const sdfResidentChunks = this.doc.chunkedSdf.chunks.size;
    const sdfDirtyChunks = this.doc.chunkedSdf.dirtyCount();

    let texBytes = GRID_SIZE * GRID_SIZE * 4 + this.doc.caveData.textureSize ** 2 * 8;
    this.loadedTextureCache.forEach((t) => {
      const img = t.image as { width?: number; height?: number } | undefined;
      if (img?.width && img?.height) {
        texBytes += estimateTextureBytes(img.width, img.height, true);
      }
    });
    this.derivativeTextureCache.forEach((entry) => {
      texBytes += entry.bytes;
    });

    this.callbacks.onDiagnostics({
      backend: 'WebGL 2',
      rendererName: this.rendererName,
      isSoftwareGl: this.isSoftwareGl,
      floatTextures: this.floatTextures,
      maxAnisotropy: this.renderer.capabilities.getMaxAnisotropy(),
      maxTextureSize: this.maxTextureSize,
      residentChunks: this.doc.chunks.length,
      dirtyChunks: dirtyCount,
      sdfResidentChunks,
      sdfDirtyChunks,
      vertexCount: GRID_SIZE * GRID_SIZE,
      volumetricTriangles: this.volumetricTriangles,
      scatterCount: this.doc.scatter.length,
      frameTimeMs: Number(this.lastRenderMs.toFixed(1)),
      avgFrameTimeMs: Number(this.avgRenderMs.toFixed(1)),
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometryCount: this.renderer.info.memory.geometries,
      textureCount: this.renderer.info.memory.textures,
      cachedDerivativeTextures: this.derivativeTextureCache.size,
      estimatedTextureMemoryMB: Number((texBytes / (1024 * 1024)).toFixed(2)),
      gridSize: GRID_SIZE,
      worldSize: WORLD_SIZE,
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.clearPendingTouchGrace();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.cleanupListeners();
    this.controls.dispose();
    this.fpvDofComposer?.dispose();
    this.fpvDofComposer = null;
    this.skySystem.dispose();
    this.tileMeshes.forEach((m) => m.geometry.dispose());
    this.terrainMaterial.dispose();
    this.volumetricMaterial.dispose();
    this.caveAlbedoTex?.dispose();
    this.caveBumpTex?.dispose();
    this.waterDepthTex.dispose();
    this.fallbackWhiteTex.dispose();
    this.loadedTextureCache.forEach((t) => t.dispose());
    this.loadedTextureCache.clear();
    this.derivativeTextureCache.forEach(({ tex }) => tex.dispose());
    this.derivativeTextureCache.clear();
    this.waterMesh.geometry.dispose();
    (this.waterMesh.material as THREE.Material).dispose();
    this.perimeterPreviewMesh.geometry.dispose();
    (this.perimeterPreviewMesh.material as THREE.Material).dispose();
    this.pureClayTex.dispose();
    this.brushRing.geometry.dispose();
    (this.brushRing.material as THREE.Material).dispose();
    this.volcanicHoverRing.geometry.dispose();
    (this.volcanicHoverRing.material as THREE.Material).dispose();
    while (this.volcanicGroup.children.length > 0) {
      const ch = this.volcanicGroup.children[0] as THREE.Object3D;
      this.volcanicGroup.remove(ch);
      if ('geometry' in ch && (ch as THREE.Mesh).geometry) (ch as THREE.Mesh).geometry.dispose();
      if ('material' in ch && (ch as THREE.Mesh).material) {
        const mat = (ch as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      }
    }
    while (this.vegetationGroup.children.length > 0) {
      const ch = this.vegetationGroup.children[0] as THREE.Object3D;
      this.vegetationGroup.remove(ch);
      if ('geometry' in ch && (ch as THREE.Mesh).geometry) (ch as THREE.Mesh).geometry.dispose();
      if ('material' in ch && (ch as THREE.Mesh).material) {
        const mat = (ch as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      }
    }
    this.vegetationTemplateTextures.forEach((entry) => entry.tex.dispose());
    this.vegetationTemplateTextures.clear();
    this.vegetationSourcePixelCache.clear();
    this.volumetricBrushSphere.geometry.dispose();
    (this.volumetricBrushSphere.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
