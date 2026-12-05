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

export type BrushPatternMode = 'stamp' | 'tile';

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
  /** Grayscale alpha texture used by terrain, material, volume and scatter brushes. */
  maskEnabled: boolean;
  maskMode: BrushPatternMode;
  maskId: string;
  maskName: string;
  maskData?: Float32Array;
  maskWidth: number;
  maskHeight: number;
  maskRepeat: number;
  maskRotation: number;
  maskInvert: boolean;
  /** Optional height/slope constraints for terrain and material painting. */
  terrainMaskEnabled: boolean;
  slopeMinDeg: number;
  slopeMaxDeg: number;
  maskHeightMin: number;
  maskHeightMax: number;
  /** Preview-only triplanar surface texture. */
  surfaceTextureUrl: string | null;
  surfaceTextureName: string;
  surfaceTextureEnabled: boolean;
  textureScale: number;
  /** Grayscale height map can drive live vertex displacement and bump detail. */
  heightTextureUrl: string | null;
  heightTextureName: string;
  heightTextureData?: Float32Array;
  heightTextureWidth: number;
  heightTextureHeight: number;
  heightTextureEnabled: boolean;
  displacementEnabled: boolean;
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

export type ScatterKind = 'pine' | 'oak' | 'shrub' | 'rock';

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
}
