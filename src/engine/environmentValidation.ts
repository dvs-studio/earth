import {
  CubeCrossAssignment,
  CubeCrossGridSettings,
  CubeMapFace,
  EnvironmentCloudLayer,
  EnvironmentSettings,
  EnvironmentSkyMode,
} from './types';

export const SKY_MODES: readonly EnvironmentSkyMode[] = [
  'procedural',
  'cube',
  'cross',
  'hdri',
  'gradient',
  'space',
] as const;

export const CUBE_FACE_ORDER: readonly CubeMapFace[] = ['px', 'nx', 'py', 'ny', 'pz', 'nz'] as const;

export const DEFAULT_CLOUD_LAYERS_CONFIG: EnvironmentCloudLayer[] = [
  {
    id: 'cloud-low',
    name: 'Low Cumulus',
    type: 'cumulus',
    enabled: true,
    coverage: 0.48,
    opacity: 0.62,
    scale: 5.2,
    softness: 0.26,
    altitude: 138,
    speed: 0.012,
    windDirectionDeg: 28,
  },
  {
    id: 'cloud-mid',
    name: 'Mid Stratus',
    type: 'stratus',
    enabled: true,
    coverage: 0.42,
    opacity: 0.30,
    scale: 3.8,
    softness: 0.42,
    altitude: 176,
    speed: 0.007,
    windDirectionDeg: 42,
  },
  {
    id: 'cloud-high',
    name: 'High Cirrus',
    type: 'cirrus',
    enabled: false,
    coverage: 0.34,
    opacity: 0.38,
    scale: 10.5,
    softness: 0.58,
    altitude: 224,
    speed: 0.019,
    windDirectionDeg: 12,
  },
];

export interface CubeCrossValidationReport {
  valid: boolean;
  missingFaces: CubeMapFace[];
  duplicateFaces: CubeMapFace[];
  outOfBoundsCells: number[];
  validGrid: boolean;
  assignedCount: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function validateCubeCrossAssignments(
  assignments: CubeCrossAssignment[],
  grid: CubeCrossGridSettings
): CubeCrossValidationReport {
  const counts: Record<CubeMapFace, number> = {
    px: 0,
    nx: 0,
    py: 0,
    ny: 0,
    pz: 0,
    nz: 0,
  };
  const outOfBoundsCells: number[] = [];

  for (const a of assignments) {
    if (a.cellIndex < 0 || a.cellIndex >= 12 || !Number.isInteger(a.cellIndex)) {
      outOfBoundsCells.push(a.cellIndex);
    }
    if (a.face in counts) {
      counts[a.face] += 1;
    }
  }

  const missingFaces = CUBE_FACE_ORDER.filter((f) => counts[f] === 0);
  const duplicateFaces = CUBE_FACE_ORDER.filter((f) => counts[f] > 1);
  const validGrid =
    Number.isFinite(grid.offsetX) &&
    Number.isFinite(grid.offsetY) &&
    Number.isFinite(grid.cellWidth) &&
    Number.isFinite(grid.cellHeight) &&
    grid.cellWidth > 0.05 &&
    grid.cellWidth <= 0.5 &&
    grid.cellHeight > 0.05 &&
    grid.cellHeight <= 0.5;

  const valid =
    missingFaces.length === 0 &&
    duplicateFaces.length === 0 &&
    outOfBoundsCells.length === 0 &&
    validGrid;

  return {
    valid,
    missingFaces,
    duplicateFaces,
    outOfBoundsCells,
    validGrid,
    assignedCount: assignments.length,
  };
}

export function normalizeCloudLayers(layers?: EnvironmentCloudLayer[]): EnvironmentCloudLayer[] {
  const src = layers?.length ? layers : DEFAULT_CLOUD_LAYERS_CONFIG;
  return src.slice(0, 3).map((layer, index) => {
    const fallback = DEFAULT_CLOUD_LAYERS_CONFIG[index] ?? DEFAULT_CLOUD_LAYERS_CONFIG[0];
    const type =
      layer.type === 'cirrus' || layer.type === 'stratus' || layer.type === 'cumulus'
        ? layer.type
        : fallback.type;
    return {
      id: layer.id || fallback.id,
      name: layer.name || fallback.name,
      type,
      enabled: Boolean(layer.enabled),
      coverage: clamp(Number.isFinite(layer.coverage) ? layer.coverage : fallback.coverage, 0.05, 0.95),
      opacity: clamp(Number.isFinite(layer.opacity) ? layer.opacity : fallback.opacity, 0, 1),
      scale: clamp(Number.isFinite(layer.scale) ? layer.scale : fallback.scale, 0.5, 24),
      softness: clamp(Number.isFinite(layer.softness) ? layer.softness : fallback.softness, 0.05, 1),
      altitude: clamp(Number.isFinite(layer.altitude) ? layer.altitude : fallback.altitude, 20, 900),
      speed: clamp(Number.isFinite(layer.speed) ? layer.speed : fallback.speed, 0, 0.08),
      windDirectionDeg: ((Number.isFinite(layer.windDirectionDeg) ? layer.windDirectionDeg : fallback.windDirectionDeg) % 360 + 360) % 360,
      textureDataUrl: layer.textureDataUrl,
      textureName: layer.textureName,
    };
  });
}

export interface SkyModeVisibilityState {
  activeMode: EnvironmentSkyMode;
  skySystemEnabled: boolean;
  proceduralVisible: boolean;
  gradientVisible: boolean;
  spaceVisible: boolean;
  textureSkyboxMode: 'cube' | 'cross' | 'hdri' | null;
  cloudsGroupVisible: boolean;
  activeCloudLayerCount: number;
  volumetricCloudsSupported: false;
}

export function resolveSkyModeVisibility(
  env: Partial<EnvironmentSettings>,
  skySystemEnabled = true
): SkyModeVisibilityState {
  const rawMode = env.skyMode ?? 'procedural';
  const activeMode: EnvironmentSkyMode = SKY_MODES.includes(rawMode) ? rawMode : 'procedural';
  const clouds = normalizeCloudLayers(env.cloudLayers);
  const cloudsEnabled = skySystemEnabled && env.cloudsEnabled !== false;
  return {
    activeMode,
    skySystemEnabled,
    proceduralVisible: skySystemEnabled && activeMode === 'procedural',
    gradientVisible: skySystemEnabled && activeMode === 'gradient',
    spaceVisible: skySystemEnabled && activeMode === 'space',
    textureSkyboxMode:
      skySystemEnabled && (activeMode === 'cube' || activeMode === 'cross' || activeMode === 'hdri')
        ? activeMode
        : null,
    cloudsGroupVisible: cloudsEnabled,
    activeCloudLayerCount: cloudsEnabled ? clouds.filter((l) => l.enabled).length : 0,
    volumetricCloudsSupported: false,
  };
}

export function buildFlatWaterExportEnvironment(env: EnvironmentSettings): EnvironmentSettings {
  return {
    ...env,
    waterSurfaceMode: 'plane',
    waterWaveAnimation: false,
    waterOpacity: clamp(Number.isFinite(env.waterOpacity ?? 0.8) ? env.waterOpacity ?? 0.8 : 0.8, 0.02, 0.98),
    waterRoughness: clamp(Number.isFinite(env.waterRoughness ?? 0.14) ? env.waterRoughness ?? 0.14 : 0.14, 0.02, 1.0),
  };
}
