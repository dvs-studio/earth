export type WorkspaceMode =
  | 'terrain'
  | 'materials'
  | 'volumetric'
  | 'paths'
  | 'scatter'
  | 'environment'
  | 'export';

export type TerrainTool =
  | 'raise'
  | 'lower'
  | 'flatten'
  | 'smooth'
  | 'terrace'
  | 'noise'
  | 'sample';

export type MaterialTool = 'paint' | 'auto-biome' | 'fill' | 'smooth-weights';

export type VolumetricTool = 'add-solid' | 'carve-void' | 'smooth-sdf';

export type PathTool = 'draw-road' | 'draw-river';

export type ScatterTool = 'paint-scatter' | 'erase-scatter';

export type InteractionMode = 'tool' | 'orbit';

export type MaterialChannel = 0 | 1 | 2 | 3; // 0: Grass, 1: Rock, 2: Sand, 3: Snow

export type FalloffCurve = 'smoothstep' | 'linear' | 'sharp' | 'plateau';

export type ViewOverlay = 'lit' | 'elevation' | 'slope' | 'contours' | 'wireframe';

export type TerrainPreset = 'alpine' | 'canyon' | 'archipelago' | 'rolling' | 'flat';

export type QualityTier = 'basic' | 'standard' | 'advanced';

export type MaskPatternMode = 'stamp' | 'tile';

export interface BrushMaskSettings {
  enabled: boolean;
  assetId: string | null;
  assetName: string | null;
  assetUrl: string | null;
  mode: MaskPatternMode;
  rotationDeg: number;
  repeat: number;
  invert: boolean;
  influence: number;
}

export interface TerrainConstraints {
  enabled: boolean;
  minHeight: number;
  maxHeight: number;
  minSlopeDeg: number;
  maxSlopeDeg: number;
}

export interface BrushSettings {
  radius: number;
  strength: number;
  falloff: FalloffCurve;
  spacing: number;
  targetHeight: number;
  terraceStep: number;
  terraceSharpness: number;
  noiseScale: number;
  noiseSeed: number;
  mask: BrushMaskSettings;
  constraints: TerrainConstraints;
}

export type MixerBlendMode = 'normal' | 'height-biased' | 'multiply' | 'add-clamped';
export type MixerMaskSource = 'weight-channel' | 'height' | 'slope' | 'noise';

export interface TextureMixerLayer {
  id: string;
  name: string;
  enabled: boolean;
  solo: boolean;
  materialId: string;
  worldScale: number;
  triplanarSharpness: number;
  opacity: number;
  maskSource: MixerMaskSource;
  weightChannel: MaterialChannel;
  blendMode: MixerBlendMode;
  heightInfluence: number;
  randomAmount: number;
  seed: number;
  seedLocked: boolean;
}

export interface HeightDisplacementSettings {
  assetId: string | null;
  assetName: string | null;
  assetUrl: string | null;
  previewEnabled: boolean;
  displacementScale: number;
  bumpStrength: number;
}

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

export interface SplinePath {
  id: string;
  name: string;
  kind: 'road' | 'river';
  width: number;
  shoulderWidth: number;
  depthOffset: number;
  points: Point3[];
}

export type ScatterKind = 'pine' | 'oak' | 'rock' | 'shrub';

export interface ScatterInstance {
  id: string;
  kind: ScatterKind;
  x: number;
  y: number;
  z: number;
  scale: number;
  yaw: number;
  tint: number;
}

export interface ScatterRuleSettings {
  kind: ScatterKind;
  density: number;
  minSlopeDeg: number;
  maxSlopeDeg: number;
  minHeight: number;
  maxHeight: number;
  minSpacing: number;
  seed: number;
}

export interface EnvironmentSettings {
  waterEnabled: boolean;
  waterLevel: number;
  sunAzimuth: number;
  sunElevation: number;
  fogDensity: number;
  exposure: number;
  qualityTier: QualityTier;
}

export interface ErosionSettings {
  mode: 'hydraulic' | 'thermal';
  iterations: number;
  strength: number;
  talusAngle: number;
}

export interface ChunkMetadata {
  id: number;
  tileX: number;
  tileZ: number;
  revision: number;
  dirty: boolean;
  minY: number;
  maxY: number;
}

export interface DiagnosticsState {
  backend: 'WebGL 2' | 'WebGPU';
  rendererName: string;
  isSoftwareGl: boolean;
  floatTextures: boolean;
  maxAnisotropy: number;
  residentChunks: number;
  dirtyChunks: number;
  vertexCount: number;
  volumetricTriangles: number;
  scatterCount: number;
  frameTimeMs: number;
  gridSize: number;
  worldSize: number;
}

export interface HistoryDelta {
  id: string;
  label: string;
  timestamp: number;
  heightIndices?: Uint32Array;
  beforeHeights?: Float32Array;
  afterHeights?: Float32Array;
  weightIndices?: Uint32Array;
  beforeWeights?: Float32Array;
  afterWeights?: Float32Array;
  sdfIndices?: Uint32Array;
  beforeSdf?: Float32Array;
  afterSdf?: Float32Array;
  beforePaths?: SplinePath[];
  afterPaths?: SplinePath[];
  beforeScatter?: ScatterInstance[];
  afterScatter?: ScatterInstance[];
}

export interface AssetManifestItem {
  id: string;
  name: string;
  category: 'brush-masks' | 'brush-tiles' | 'textures' | 'height-maps';
  relativePath: string;
  url: string;
  format?: string;
  maps?: Record<string, string>;
  origin?: string;
  dimensions?: string | null;
  tileable?: boolean;
}

export interface AssetManifest {
  version: number;
  generatedAt: string;
  totalCount: number;
  categories: {
    'brush-masks': AssetManifestItem[];
    'brush-tiles': AssetManifestItem[];
    textures: AssetManifestItem[];
    'height-maps': AssetManifestItem[];
  };
}

export interface ProjectManifestV1 {
  format: 'landscaper-3d-earth';
  version: number;
  projectUuid: string;
  name: string;
  createdAt: string;
  modifiedAt: string;
  units: 'metres';
  axisConvention: 'y-up-right-handed';
  gridSize: number;
  tileCells: number;
  worldSize: number;
  cellSize: number;
  sdfDims: [number, number, number];
  sdfOrigin: [number, number, number];
  sdfVoxelSize: number;
  environment: EnvironmentSettings;
  heightsBase64: string;
  weightsBase64: string;
  sdfBase64: string;
  paths: SplinePath[];
  scatter: ScatterInstance[];
  mixerLayers?: TextureMixerLayer[];
  heightDisplacement?: HeightDisplacementSettings;
}
