export type WorkspaceMode =
  | 'terrain'
  | 'materials'
  | 'volumetric'
  | 'paths'
  | 'volcanic'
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

export type MaterialTool =
  | 'paint'
  | 'mixer'
  | 'texture-fill'
  | 'auto-biome'
  | 'fill'
  | 'smooth-weights';

export type VolumetricTool =
  | 'add-solid'
  | 'carve-void'
  | 'smooth-sdf'
  | 'pick-cave-surface'
  | 'paint-cave-colour'
  | 'paint-cave-displacement'
  | 'mixer-cave';

export type PathKind =
  | 'road'
  | 'river'
  | 'footpath'
  | 'shoreline'
  | 'bridge'
  | 'cave-tunnel';

export type PathTool =
  | 'draw-road'
  | 'draw-river'
  | 'draw-footpath'
  | 'draw-shoreline'
  | 'draw-bridge'
  | 'draw-cave-tunnel';

export type ScatterTool =
  | 'paint-scatter'
  | 'erase-scatter'
  | 'spray-vegetation'
  | 'erase-vegetation-zone';

export type VolcanicPinType = 'vent-hornito' | 'crater';
export type VolcanicTool = 'pin-vent-hornito' | 'pin-crater';

export interface CraterPinParams {
  rimRadius: number; // 3.5 .. 18m
  rimHeight: number; // 0.6 .. 6.5m
  bowlDepth: number; // 0.8 .. 8.5m
  wallSteepness: number; // 0.4 .. 2.5
  rimIrregularity: number; // 0 .. 1
  centralConeHeight: number; // 0 .. 2.2m
}

export interface VolcanicPinBase {
  id: string;
  name: string;
  enabled: boolean;
  domain: LayerDomain;
  ownerId: string;
  position: Point3;
  surfaceNormal: Point3;
  rotationDeg: number;
  seed: number;
  seedLocked: boolean;
  hostBlend: number; // 0.05 .. 1.0 transition blend into host Surface/Cave
}

export interface VentHornitoPin extends VolcanicPinBase {
  pinType: 'vent-hornito';
  // Strictly no manual depth, radius, or paint/material controls (derived internally from seed).
}

export interface CraterPin extends VolcanicPinBase {
  pinType: 'crater';
  craterParams: CraterPinParams;
}

export type VolcanicPin = VentHornitoPin | CraterPin;

export type InteractionMode = 'tool' | 'orbit';
export type NavigationCameraMode = 'orbit' | 'fpv';
export type FpvInputMode = 'auto' | 'mouse' | 'touch';
export type MaxTextureWidthOption = 2048 | 1024 | 512 | 256;

export interface AppPreferences {
  textureOptimizationEnabled: boolean;
  maxTextureWidth: MaxTextureWidthOption;
  toolButtonMinSize: number; // Default 60 CSS px (editable 44..88)
  interfaceScale: number; // Default 1.0 (editable 0.8..1.35)
  nPanelBgOpacity: number; // 0.20 .. 0.99
  navigationInputMode: FpvInputMode;
  fpvMoveSpeed: number;
  fpvLookSensitivity: number;
  fpvEdgeShadowOpacity: number; // 0 .. 1 (black edge shadow in touch FPV)
  fpvEdgeGlowColor: string; // Hex accent color for second gradient in touch FPV
  fpvEdgeGlowOpacity: number; // 0 .. 1 (accent glow opacity in touch FPV)
  orbitPolarLockEnabled: boolean; // false = unlocked under-arch/cave viewing
  diagnosticPreloaderEnabled: boolean; // true = show startup diagnostic progress overlay
  skySystemEnabled: boolean; // Master switch for all visible sky and cloud backgrounds
}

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
  /** Paint workspace eraser toggle; never changes sculpt/tool semantics. */
  eraseMode?: boolean;
}

export type MixerBlendMode = 'normal' | 'height-biased' | 'multiply' | 'add-clamped';
export type MixerMaskSource = 'weight-channel' | 'height' | 'slope' | 'noise';

export interface TextureMixerLayer {
  id: string;
  name: string;
  enabled: boolean;
  solo: boolean;
  locked?: boolean;
  materialId: string;
  /** Optional solid-colour brush swatch; supersedes PBR sampling when set. */
  paintColor?: string | null;
  worldScale: number;
  triplanarSharpness: number;
  opacity: number;
  maskSource: MixerMaskSource;
  weightChannel: MaterialChannel;
  blendMode: MixerBlendMode;
  heightInfluence: number;
  randomAmount: number;
  offsetX?: number;
  offsetY?: number;
  rotationDeg?: number;
  scaleVar?: number;
  colorVar?: number;
  seed: number;
  seedLocked: boolean;
}

export interface TextureFillOptions {
  mode: 'contiguous' | 'global';
  tolerance: number;
  opacity: number;
  blendMode: 'replace' | 'merge';
  respectConstraints: boolean;
  respectMask: boolean;
}

export interface HeightDisplacementSettings {
  assetId: string | null;
  assetName: string | null;
  assetUrl: string | null;
  previewEnabled: boolean;
  displacementScale: number;
  bumpStrength: number;
}

export type LayerDomain = 'surface' | 'cave';
export type LayerPayloadKind = 'surface-pbr' | 'cave-colour' | 'cave-displacement';

export interface MaterialRecipeSource {
  id: string;
  materialId: string;
  weight: number;
  worldScale: number;
  seed: number;
}

export interface SurfaceMixerMaskConfig {
  maskSource: MixerMaskSource;
  weightChannel: MaterialChannel;
  slopeMinDeg: number;
  slopeMaxDeg: number;
  slopeSoftness: number;
  altMinM: number;
  altMaxM: number;
  altSoftness: number;
  noiseScale: number;
  noiseContrast: number;
}

export interface CaveMixerMaskConfig {
  targetClasses: CaveSurfaceClass[];
  slopeMinDeg: number;
  slopeMaxDeg: number;
  curvatureBias: number;
  entranceFalloffDist: number;
  useSdfNormals: boolean;
}

export interface UnifiedMixerAutoTile {
  offsetX: number;
  offsetY: number;
  rotationDeg: number;
  scaleVar: number;
  colorVar: number;
  seamSuppression: number;
  seed: number;
  seedLocked: boolean;
  triplanarSharpness: number;
  randomAmount: number;
}

export interface UnifiedMixerRecipe {
  sources: MaterialRecipeSource[];
  autoTile: UnifiedMixerAutoTile;
  surfaceMask: SurfaceMixerMaskConfig;
  caveMask: CaveMixerMaskConfig;
  heightInfluence: number;
  blendMode: MixerBlendMode;
}

export interface GrayscaleDisplacementPayload {
  enabled: boolean;
  sourceAssetId: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  width: number;
  height: number;
  strength: number;
  dataBase64: string;
  sdfHeightContribution?: number;
  detailContribution?: number;
}

export interface UnifiedMaterialLayer {
  id: string;
  name: string;
  domain: LayerDomain;
  ownerId: string;
  payloadKind: LayerPayloadKind;
  visible: boolean;
  solo: boolean;
  locked: boolean;
  opacity: number; // 0..1 visual compositing only
  layerFill: number | null; // 0..100 grayscale displacement only; null = no displacement source
  blendMode: MixerBlendMode;
  weightChannel?: MaterialChannel;
  materialId?: string;
  /** Optional solid-colour paint source for this Surface layer. */
  paintColor?: string | null;
  rgbaBase64?: string;
  textureSize?: number;
  grayscaleDisplacement: GrayscaleDisplacementPayload | null;
  mixerRecipe: UnifiedMixerRecipe;
}

export interface CaveOpeningBlendSettings {
  enabled: boolean;
  blendDistance: number;
  smoothness: number;
  materialContinuity: number;
  previewEnabled: boolean;
}

export type TunnelProfileShape = 'circular' | 'elliptical' | 'arched' | 'rounded-box';
export type BridgeSupportMode = 'none' | 'piers' | 'arch' | 'cantilever';
export type RiverCurveInterpolation = 'smooth' | 'linear' | 'terraced';
export type RiverElevationMode = 'follow-terrain' | 'absolute-spline';
export type CaveFormationType = 'stalactites' | 'dike-intrusion' | 'mixed';

export interface RoadPathProfile {
  shoulderLeftWidth: number;
  shoulderRightWidth: number;
  crownHeight: number;
  deckThickness: number;
  edgeDrop: number;
  kerbWidth: number;
  kerbHeight: number;
  uvScale: number;
  materialId: string;
}

export interface BridgePathProfile {
  deckThickness: number;
  camber: number;
  supportMode: BridgeSupportMode;
  pierSpacing: number;
  overhangStart: number;
  overhangEnd: number;
  clearanceHeight: number;
  pierWidth: number;
  materialId: string;
}

export interface RiverBankCurvePoint {
  t: number; // 0 (channel edge) .. 1 (outer bank edge)
  y: number; // 0 (bed level) .. 1 (outer terrain rim)
}

export interface RiverPathProfile {
  bedWidth: number;
  bedDepth: number;
  bankLeftWidth: number;
  bankRightWidth: number;
  bedFlatness: number; // 0..1
  bankSteepness: number; // 0.2..3.0
  asymmetry: number; // -1..1
  edgeSoftness: number; // 0..1
  longitudinalGrade: number; // m per 10m downstream
  elevationMode: RiverElevationMode;
  bermHeight: number;
  bankNoiseAmount: number;
  bankSeed: number;
  bedMaterialChannel: MaterialChannel;
  bankMaterialChannel: MaterialChannel;
  blendWidth: number;
  curveInterpolation: RiverCurveInterpolation;
  bankCurvePoints: RiverBankCurvePoint[];
}

export interface TunnelFormationConfig {
  enabled: boolean; // opt-in only; never generated automatically
  visible: boolean;
  type: CaveFormationType;
  density: number;
  clustering: number;
  minLength: number;
  maxLength: number;
  minRadius: number;
  maxRadius: number;
  taper: number;
  tunnelClearance: number;
  seed: number;
  seedLocked: boolean;
}

export interface CaveTunnelConfig {
  smoothnessRoughness: number; // 0 = smooth surface, 1 = rough geological rock
  roughnessFormationThreshold: number; // e.g. 0.45
  openBoundaryAllowed: boolean;
  formations: TunnelFormationConfig;
}

export interface CaveFormationInstance {
  id: string;
  pathId: string;
  kind: 'stalactite' | 'dike-intrusion';
  x: number;
  y: number;
  z: number;
  length: number;
  radius: number;
  taper: number;
  dirY: number; // -1 downward for stalactite, 0/lateral for dike
  yawDeg: number;
}

export interface PaintPathGuideState {
  pathId: string | null;
  snapEnabled: boolean;
  falloffWidth: number;
  flowTiling: number;
}

export interface Point3 {
  x: number;
  y: number;
  z: number;
  width?: number;
  height?: number;
  chamberScale?: number;
  bankLeftScale?: number;
  bankRightScale?: number;
  gradeOffset?: number;
}

export interface SplinePath {
  id: string;
  name: string;
  kind: PathKind;
  width: number;
  height?: number;
  shoulderWidth: number;
  depthOffset: number;
  tension?: number;
  cornerPreservation?: number;
  profileShape?: TunnelProfileShape;
  roofCurvature?: number;
  floorFlatness?: number;
  rollDeg?: number;
  portalRadius?: number;
  enabled?: boolean;
  roadProfile?: RoadPathProfile;
  bridgeProfile?: BridgePathProfile;
  riverProfile?: RiverPathProfile;
  tunnelConfig?: CaveTunnelConfig;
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

export type VegetationCardLayout = 'crossed-2' | 'crossed-3' | 'cluster-4';
export type VegetationCardFitMode = 'contain' | 'cover';

export interface VegetationCardInputConfig {
  imageDataUrl: string | null;
  fileName: string;
  width: number;
  height: number;
  hasAlphaChannel: boolean;
  alphaCoverageRatio: number;
  opaqueBackgroundWarning: boolean;
  cropX: number; // 0 .. 0.8
  cropY: number; // 0 .. 0.8
  cropW: number; // 0.2 .. 1.0
  cropH: number; // 0.2 .. 1.0
  fitMode: VegetationCardFitMode;
  rotationDeg: 0 | 90 | 180 | 270;
}

export interface ProceduralVegetationTemplate {
  id: string;
  name: string;
  version: 1;
  grassInput: VegetationCardInputConfig;
  flowerInput: VegetationCardInputConfig;
  cardLayout: VegetationCardLayout;
  bladeTuftCount: number; // 2 .. 12 cards per 1-unit group
  weightDensity: number; // 0.1 .. 1.0
  rotationVariation: number; // 0 .. 1
  directionalVariation: number; // 0 .. 1
  heightMin: number; // 0.2 .. 2.5m
  heightMax: number; // 0.25 .. 3.0m
  widthMin: number; // 0.2 .. 2.0m
  widthMax: number; // 0.25 .. 2.5m
  leanAmount: number; // 0 .. 1
  clumpRadius: number; // 0.1 .. 0.9m within 1-unit group
  flowerProportion: number; // 0 .. 1
  colorSeasonShift: number; // -1 .. +1
  alphaThreshold: number; // 0.05 .. 0.85
  alphaSoftness: number; // 0 .. 0.5
  edgeDilationPx: number; // 0 .. 4
  seed: number;
  seedLocked: boolean;
}

export interface CompiledVegetationCardQuad {
  offsetX: number;
  offsetZ: number;
  yawDeg: number;
  tiltDeg: number;
  width: number;
  height: number;
  isFlower: boolean;
  colorMul: [number, number, number];
}

export interface CompiledVegetationCardItem {
  templateId: string;
  seed: number;
  boundingRadius: number;
  cardQuads: CompiledVegetationCardQuad[];
}

export type VegetationSourceKind = 'procedural-cards' | 'glb-vegetation';
export type VegetationParticleDistributionMode = 'whole-field' | 'manual-spray';

export interface GlbVegetationJitterSettings {
  positionJitter: number; // 0 .. 2.0m
  scaleJitter: number; // 0 .. 0.8
  rotationJitterDeg: number; // 0 .. 180 deg
}

export interface VegetationWholeFieldConfig {
  sizingMode: 'exact-count' | 'target-density';
  targetCount: number;
  targetDensityPer100m2: number;
  clumpingFactor: number; // -1 (inverse/even spacing) .. +1 (clustered)
  minSlopeDeg: number;
  maxSlopeDeg: number;
  minHeight: number;
  maxHeight: number;
  minScale: number;
  maxScale: number;
  positionJitter: number;
  yawJitterDeg: number;
}

export interface VegetationParticleInstance {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  tint: number;
  variantIdx: number;
  sourceId: string;
}

export interface VegetationParticleLayer {
  id: string;
  name: string;
  visible: boolean;
  previewOnly: boolean;
  collapsed: boolean;
  distributionMode: VegetationParticleDistributionMode;
  sourceKind: VegetationSourceKind;
  templateId: string | null;
  glbKind: ScatterKind | null;
  glbJitter: GlbVegetationJitterSettings;
  wholeField: VegetationWholeFieldConfig;
  seed: number;
  seedLocked: boolean;
  exclusionMaskSize: number; // e.g. 64
  exclusionMaskBase64?: string;
  instances: VegetationParticleInstance[];
}

export interface VegetationSystemState {
  templates: ProceduralVegetationTemplate[];
  particleLayers: VegetationParticleLayer[];
  activeParticleLayerId: string | null;
  activeTemplateId: string | null;
  sprayIdleGroupDelaySec: number; // default 10
}

export type WaterSurfaceMode = 'plane' | 'ocean';

export interface OceanModifierSettings {
  subdivision: number;
  waveScale: number;
  waveAmplitude: number;
  waveDirectionDeg: number;
  waveSpeed: number;
  waveDetail: number;
  seed: number;
}

export interface PerimeterFillExportOptions {
  enabled: boolean;
  previewInViewport: boolean;
  bottomLevel: number;
  downwardDepth: number;
  outwardExtension: number;
}

export interface SceneExportOptions {
  includeTerrainHeight: boolean;
  includeWaterSurface: boolean;
  perimeterFill: PerimeterFillExportOptions;
}

export type EnvironmentSkyMode = 'cube' | 'cross' | 'hdri' | 'procedural' | 'gradient' | 'space';
export type CubeMapFace = 'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz';

export interface CubeCrossAssignment {
  cellIndex: number;
  face: CubeMapFace;
  rotationDeg: 0 | 90 | 180 | 270;
}

export interface CubeCrossGridSettings {
  offsetX: number;
  offsetY: number;
  cellWidth: number;
  cellHeight: number;
}

export interface EnvironmentCloudLayer {
  id: string;
  name: string;
  type: 'cumulus' | 'stratus' | 'cirrus';
  enabled: boolean;
  coverage: number;
  opacity: number;
  scale: number;
  softness: number;
  altitude: number;
  speed: number;
  windDirectionDeg: number;
  textureDataUrl?: string;
  textureName?: string;
}

export interface EnvironmentSettings {
  waterEnabled: boolean;
  waterLevel: number;
  sunAzimuth: number;
  sunElevation: number;
  sunColor?: string;
  sunIntensity?: number;
  fogDensity: number;
  exposure: number;
  qualityTier: QualityTier;
  oceanSeed?: number;
  waterTint?: string;
  waterDeepTint?: string;
  waterOpacity?: number;
  waterRoughness?: number;
  waterReflectionStrength?: number;
  waterWaveScale?: number;
  waterWaveSpeed?: number;
  waterShoreDepth?: number;
  waterSurfaceMode?: WaterSurfaceMode;
  waterWaveAnimation?: boolean;
  waterTextureAnimation?: boolean;
  waterRadius?: number;
  oceanModifier?: OceanModifierSettings;
  skyMode?: EnvironmentSkyMode;
  skyTurbidity?: number;
  skyRayleigh?: number;
  skyMieCoefficient?: number;
  skyMieDirectionalG?: number;
  skyHorizonColor?: string;
  skyZenithColor?: string;
  skyNadirColor?: string;
  skyStarIntensity?: number;
  skyHdriDataUrl?: string;
  skyHdriFormat?: 'image' | 'hdr';
  skyCubeFaces?: Partial<Record<CubeMapFace, string>>;
  skyCrossImageDataUrl?: string;
  skyCrossGrid?: CubeCrossGridSettings;
  skyCrossAssignments?: CubeCrossAssignment[];
  cloudsEnabled?: boolean;
  cloudAnimationEnabled?: boolean;
  environmentAnimationEnabled?: boolean;
  sunAnimationEnabled?: boolean;
  sunAnimationSpeed?: number;
  cloudLayers?: EnvironmentCloudLayer[];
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

export type CaveTemplateKind =
  | 'natural-chamber'
  | 'tunnel'
  | 'chamber-tunnel'
  | 'stone-arch'
  | 'empty';

export type CaveVoxelPreset = 'draft' | 'standard' | 'fine';

export type CaveSurfaceClass =
  | 'floor'
  | 'side-wall'
  | 'ceiling'
  | 'overhang-underside'
  | 'entrance-rim'
  | 'tunnel-interior'
  | 'exterior';

export interface CaveSurfaceAssignment {
  surfaceClass: CaveSurfaceClass;
  label: string;
  enabled: boolean;
  materialId: string;
  secondaryMaterialId?: string;
  secondaryBlend: number;
  worldScale: number;
  randomAmount: number;
}

export interface CaveColourLayer {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  blendMode: 'normal' | 'multiply';
  rgbaBase64: string; // width x height x 4 Uint8Array
}

export interface CaveSandToClaySettings {
  mixAmount: number; // 0 = pure sand, 1 = pure clay
  randomAmount: number;
  seed: number;
  seedLocked: boolean;
  scale: number;
}

export interface CaveDisplacementDetailSettings {
  visible: boolean; // hidden by default
  strength: number;
  sdfHeightContribution: number;
  detailContribution: number;
  dataBase64: string; // float32 or uint8 scalar array encoded in float32 base64
}

export type CaveSubstrateMode = 'sand-to-clay' | 'clay-only';

export interface CaveDocumentData {
  id: string;
  name: string;
  template: CaveTemplateKind;
  voxelPreset: CaveVoxelPreset;
  boundsRadius: number;
  entranceCount: number;
  seed: number;
  seedLocked: boolean;
  mixerEnabled: boolean;
  textureSize: number; // e.g., 128x128 cave UV paint canvas
  surfaceAssignments: CaveSurfaceAssignment[];
  sandToClay: CaveSandToClaySettings;
  /** Protected non-paint base beneath all Cave colour layers; older projects default to Sand-to-Clay. */
  substrateMode?: CaveSubstrateMode;
  colourLayers: CaveColourLayer[];
  activeColourLayerId: string;
  displacementDetail: CaveDisplacementDetailSettings;
  activePaintColor: string;
  pickedSurfaceOverride: CaveSurfaceClass | null;
}

export interface DiagnosticsState {
  backend: 'WebGL 2' | 'WebGPU';
  rendererName: string;
  isSoftwareGl: boolean;
  floatTextures: boolean;
  maxAnisotropy: number;
  maxTextureSize?: number;
  residentChunks: number;
  dirtyChunks: number;
  sdfResidentChunks?: number;
  sdfDirtyChunks?: number;
  vertexCount: number;
  volumetricTriangles: number;
  scatterCount: number;
  frameTimeMs: number;
  avgFrameTimeMs?: number;
  drawCalls?: number;
  triangles?: number;
  geometryCount?: number;
  textureCount?: number;
  cachedDerivativeTextures?: number;
  estimatedTextureMemoryMB?: number;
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
  beforeMixerLayers?: TextureMixerLayer[];
  afterMixerLayers?: TextureMixerLayer[];
  beforeCave?: CaveDocumentData;
  afterCave?: CaveDocumentData;
  beforeUnifiedLayers?: UnifiedMaterialLayer[];
  afterUnifiedLayers?: UnifiedMaterialLayer[];
  beforeActiveLayerId?: string | null;
  afterActiveLayerId?: string | null;
  beforeCaveOpeningBlend?: CaveOpeningBlendSettings;
  afterCaveOpeningBlend?: CaveOpeningBlendSettings;
  beforeTunnelFormations?: CaveFormationInstance[];
  afterTunnelFormations?: CaveFormationInstance[];
  beforeVolcanicPins?: VolcanicPin[];
  afterVolcanicPins?: VolcanicPin[];
  beforeVegetation?: VegetationSystemState;
  afterVegetation?: VegetationSystemState;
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
  caveData?: CaveDocumentData;
  unifiedLayers?: UnifiedMaterialLayer[];
  activeLayerId?: string | null;
  caveOpeningBlend?: CaveOpeningBlendSettings;
  tunnelFormations?: CaveFormationInstance[];
  volcanicPins?: VolcanicPin[];
  vegetationSystem?: VegetationSystemState;
  exportOptions?: SceneExportOptions;
}
