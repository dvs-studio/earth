import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Footprints,
  Grid,
  Hand,
  Images,
  MousePointer,
  Orbit,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import { AssetCategory, AssetGalleryModal } from './components/AssetGalleryModal';
import { CaveExportModal } from './components/CaveExportModal';
import { DiagnosticsModal } from './components/DiagnosticsModal';
import { FpvTouchControls } from './components/FpvTouchControls';
import { BrushPresetOption, LeftScenePanel, SAMPLE_PROJECTS } from './components/LeftScenePanel';
import { LeftToolShelf } from './components/LeftToolShelf';
import { NewCaveModal } from './components/NewCaveModal';
import { RightInspector } from './components/RightInspector';
import { SampleConfirmModal } from './components/SampleConfirmModal';
import { SettingsModal } from './components/SettingsModal';
import { PreloaderPhase, StartupPreloader } from './components/StartupPreloader';
import { TextureSelectionModal, TextureSelectionSource } from './components/TextureSelectionModal';
import { ToolHelpCard } from './components/ToolHelpCard';
import { TopBar } from './components/TopBar';
import { VegetationCardAuthoringModal } from './components/VegetationCardAuthoringModal';
import { deriveCaveExportMaps, encodeUint8Base64, NewCaveOptions } from './engine/CaveSystem';
import {
  attachGrayscaleDisplacementToLayer,
  bakeCaveMixerRecipeToLayer,
  createDefaultUnifiedRecipe,
  SURFACE_TERRAIN_OWNER_ID,
} from './engine/LayerSystem';
import {
  exportConfiguredSceneAsGlb,
  exportHeightmapPng,
  exportProjectEarthFile,
  importHeightmapImage,
  loadAutosave,
  saveAutosave,
  triggerDownload,
} from './engine/persistence';
import {
  applyVisualPreferencesToRoot,
  DEFAULT_PREFERENCES,
  loadPreferences,
  savePreferences,
} from './engine/preferences';
import {
  GRID_SIZE,
  SDF_DIMS,
  SDF_ORIGIN,
  SDF_VOXEL_SIZE,
  TerrainDocument,
  WORLD_SIZE,
} from './engine/TerrainDocument';
import { ActiveToolContext, TerrainViewportController } from './engine/TerrainViewportController';
import { bakeCompositeMixerMaps } from './engine/TextureMixer';
import { TOOL_DESCRIPTORS, ToolDescriptor } from './engine/toolDescriptors';
import { DEFAULT_PAINT_PATH_GUIDE } from './engine/PathSystem';
import {
  createDefaultGlbJitter,
  createDefaultProceduralVegetationTemplate,
  createDefaultWholeFieldConfig,
  decodeExclusionMask,
  distributeWholeFieldInstances,
  paintExclusionMaskAt,
} from './engine/VegetationSystem';
import { normalizeSceneExportOptions } from './engine/WaterAndExport';
import {
  AppPreferences,
  AssetManifestItem,
  BrushSettings,
  CaveDocumentData,
  CaveFormationInstance,
  CaveOpeningBlendSettings,
  DiagnosticsState,
  EnvironmentSettings,
  ErosionSettings,
  HeightDisplacementSettings,
  InteractionMode,
  LayerDomain,
  MaterialChannel,
  MaterialTool,
  NavigationCameraMode,
  PaintPathGuideState,
  PathTool,
  Point3,
  ProceduralVegetationTemplate,
  ScatterKind,
  ScatterRuleSettings,
  ScatterTool,
  SceneExportOptions,
  SplinePath,
  TerrainPreset,
  TerrainTool,
  TextureFillOptions,
  TextureMixerLayer,
  UnifiedMaterialLayer,
  UnifiedMixerRecipe,
  VegetationParticleInstance,
  VegetationParticleLayer,
  VegetationSourceKind,
  VegetationSystemState,
  ViewOverlay,
  VolcanicPin,
  VolcanicTool,
  VolumetricTool,
  WorkspaceMode,
} from './engine/types';

type GalleryTarget =
  | 'mask'
  | 'tile'
  | 'height'
  | { mixerLayerId: string }
  | { recipeSourceIndex: number }
  | { attachDispLayerId: string };

type PendingMixerGuard =
  | { kind: 'layer'; id: string }
  | { kind: 'workspace'; next: WorkspaceMode }
  | { kind: 'materialTool'; tool: MaterialTool }
  | { kind: 'volumetricTool'; tool: VolumetricTool };

const INITIAL_PHASES: PreloaderPhase[] = [
  { id: 'webgl', label: 'Probing WebGL 2 renderer & texture limits', status: 'active' },
  { id: 'prefs', label: 'Restoring saved workspace preferences', status: 'pending' },
  { id: 'manifest', label: 'Validating asset manifest index', status: 'pending' },
  { id: 'essential', label: 'Preloading starter terrain materials & brush mask', status: 'pending' },
  { id: 'shaders', label: 'Compiling terrain shaders & checking autosave', status: 'pending' },
];

async function rgbaToPngBlob(rgba: Uint8ClampedArray, size: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (!ctx) {
      reject(new Error('2D context unavailable'));
      return;
    }
    const img = ctx.createImageData(size, size);
    img.data.set(rgba);
    ctx.putImageData(img, 0, 0);
    c.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG encode failed'));
    }, 'image/png');
  });
}

export function App() {
  const docRef = useRef<TerrainDocument | null>(null);
  if (!docRef.current) {
    docRef.current = new TerrainDocument('alpine');
  }
  const doc = docRef.current;

  const viewportMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<TerrainViewportController | null>(null);
  const projectInputRef = useRef<HTMLInputElement | null>(null);
  const heightmapInputRef = useRef<HTMLInputElement | null>(null);

  const [preferences, setPreferences] = useState<AppPreferences>(() => loadPreferences());
  const [preloaderVisible, setPreloaderVisible] = useState(
    () => loadPreferences().diagnosticPreloaderEnabled
  );
  const [preloaderPhases, setPreloaderPhases] = useState<PreloaderPhase[]>(INITIAL_PHASES);
  const [preloaderProgress, setPreloaderProgress] = useState(10);
  const [preloaderError, setPreloaderError] = useState<string | null>(null);
  const [bootAttempt, setBootAttempt] = useState(0);

  const [projectName, setProjectName] = useState(doc.projectName);
  const [isDirtySave, setIsDirtySave] = useState(false);
  const [lastSavedLabel, setLastSavedLabel] = useState('Autosaved');
  const [workspace, setWorkspace] = useState<WorkspaceMode>('terrain');
  const [interactionMode, setInteractionMode] = useState<InteractionMode>('tool');
  const [navMode, setNavMode] = useState<NavigationCameraMode>('orbit');
  const [pointerLocked, setPointerLocked] = useState(false);
  const [touchOverrideActive, setTouchOverrideActive] = useState(false);

  const [terrainTool, setTerrainTool] = useState<TerrainTool>('raise');
  const [materialTool, setMaterialTool] = useState<MaterialTool>('paint');
  const [materialChannel, setMaterialChannel] = useState<MaterialChannel>(0);
  const [volumetricTool, setVolumetricTool] = useState<VolumetricTool>('add-solid');
  const [pathTool, setPathTool] = useState<PathTool>('draw-road');
  const [scatterTool, setScatterTool] = useState<ScatterTool>('paint-scatter');
  const [scatterKind, setScatterKind] = useState<ScatterKind>('pine');

  const [overlay, setOverlay] = useState<ViewOverlay>('lit');
  const [showChunkBounds, setShowChunkBounds] = useState(false);
  const [leftOpen, setLeftOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [rightOpen, setRightOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true
  );
  const [rightPinned, setRightPinned] = useState(true);
  const [rightFlyoutActive, setRightFlyoutActive] = useState(false);
  const [focusedInspectorSection, setFocusedInspectorSection] = useState<string | null>(null);

  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newCaveOpen, setNewCaveOpen] = useState(false);
  const [caveExportOpen, setCaveExportOpen] = useState(false);
  const [pendingPreset, setPendingPreset] = useState<TerrainPreset | null>(null);
  const [pixelSelectionSource, setPixelSelectionSource] = useState<TextureSelectionSource | null>(null);

  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [tunnelWarning, setTunnelWarning] = useState<string | null>(null);

  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryCategory, setGalleryCategory] = useState<AssetCategory>('brush-masks');
  const [galleryTarget, setGalleryTarget] = useState<GalleryTarget>('mask');

  const [helpState, setHelpState] = useState<{
    descriptor: ToolDescriptor | null;
    mode: 'hover' | 'card' | null;
  }>({ descriptor: null, mode: null });

  const [brush, setBrush] = useState<BrushSettings>({
    radius: 9,
    strength: 0.45,
    eraseMode: false,
    falloff: 'smoothstep',
    spacing: 0.25,
    targetHeight: 6,
    terraceStep: 2.0,
    terraceSharpness: 0.55,
    noiseScale: 1.2,
    noiseSeed: 42,
    mask: {
      enabled: false,
      assetId: 'brush-masks/rock-cluster',
      assetName: 'rock cluster',
      assetUrl: '/assets/brush-masks/rock-cluster.png',
      mode: 'stamp',
      rotationDeg: 0,
      repeat: 2,
      invert: false,
      influence: 1.0,
    },
    constraints: {
      enabled: false,
      minHeight: -20,
      maxHeight: 50,
      minSlopeDeg: 0,
      maxSlopeDeg: 90,
    },
  });

  const [textureFillOptions, setTextureFillOptions] = useState<TextureFillOptions>({
    mode: 'contiguous',
    tolerance: 0.28,
    opacity: 1.0,
    blendMode: 'replace',
    respectConstraints: true,
    respectMask: false,
  });

  const [mixerLayers, setMixerLayers] = useState<TextureMixerLayer[]>(() =>
    structuredClone(doc.textureMixerLayers)
  );
  const [unifiedLayers, setUnifiedLayers] = useState<UnifiedMaterialLayer[]>(() =>
    structuredClone(doc.unifiedLayers)
  );
  const [activeLayerId, setActiveLayerId] = useState<string | null>(() => doc.activeLayerId);
  const [caveOpeningBlend, setCaveOpeningBlend] = useState<CaveOpeningBlendSettings>(() =>
    structuredClone(doc.caveOpeningBlend)
  );
  const [draftMixerRecipe, setDraftMixerRecipe] = useState<UnifiedMixerRecipe | null>(null);
  const [mixerDirty, setMixerDirty] = useState(false);
  const [pendingMixerGuard, setPendingMixerGuard] = useState<PendingMixerGuard | null>(null);
  const [heightDisplacement, setHeightDisplacement] = useState<HeightDisplacementSettings>(() =>
    structuredClone(doc.heightDisplacement)
  );
  const [caveData, setCaveData] = useState<CaveDocumentData>(() => structuredClone(doc.caveData));

  const [erosion, setErosion] = useState<ErosionSettings>({
    mode: 'hydraulic',
    iterations: 2500,
    strength: 0.5,
    talusAngle: 0.45,
  });

  const [scatterRules, setScatterRules] = useState<ScatterRuleSettings>({
    kind: 'pine',
    density: 0.4,
    minSlopeDeg: 0,
    maxSlopeDeg: 32,
    minHeight: 2.0,
    maxHeight: 15.0,
    minSpacing: 3.5,
    seed: 1024,
  });

  const [environment, setEnvironment] = useState<EnvironmentSettings>(() => ({
    ...doc.environment,
  }));
  const [exportOptions, setExportOptions] = useState<SceneExportOptions>(() =>
    structuredClone(doc.exportOptions)
  );
  const [pathsList, setPathsList] = useState<SplinePath[]>(() => [...doc.paths]);
  const [selectedPathId, setSelectedPathId] = useState<string | null>(null);
  const [paintPathGuide, setPaintPathGuide] = useState<PaintPathGuideState>(() =>
    structuredClone(DEFAULT_PAINT_PATH_GUIDE)
  );
  const [tunnelFormations, setTunnelFormations] = useState<CaveFormationInstance[]>(() =>
    structuredClone(doc.tunnelFormations)
  );
  const [volcanicTool, setVolcanicTool] = useState<VolcanicTool>('pin-vent-hornito');
  const [volcanicPins, setVolcanicPins] = useState<VolcanicPin[]>(() =>
    structuredClone(doc.volcanicPins)
  );
  const [selectedVolcanicPinId, setSelectedVolcanicPinId] = useState<string | null>(null);
  const [vegetationSystem, setVegetationSystem] = useState<VegetationSystemState>(() =>
    structuredClone(doc.vegetationSystem)
  );
  const [activeSpraySourceKind, setActiveSpraySourceKind] =
    useState<VegetationSourceKind>('procedural-cards');
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [cardModalTemplateId, setCardModalTemplateId] = useState<string | null>(null);
  const [pendingSprayInstances, setPendingSprayInstances] = useState<VegetationParticleInstance[]>([]);
  const [pendingSprayDeadlineMs, setPendingSprayDeadlineMs] = useState<number | null>(null);
  const [pendingSpraySecondsLeft, setPendingSpraySecondsLeft] = useState<number | null>(null);
  const pendingSprayRef = useRef<VegetationParticleInstance[]>([]);
  const pendingSprayMetaRef = useRef<{ sourceKind: VegetationSourceKind; sourceId: string }>({
    sourceKind: 'procedural-cards',
    sourceId: doc.vegetationSystem.activeTemplateId ?? 'veg-tpl-meadow-1',
  });
  const lastHoverHitRef = useRef<{
    point: Point3;
    normal: Point3 | null;
    isVolumetric: boolean;
  } | null>(null);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [hoverPoint, setHoverPoint] = useState<Point3 | null>(null);
  const [hoverSlopeDeg, setHoverSlopeDeg] = useState<number | null>(null);

  const [diagnostics, setDiagnostics] = useState<DiagnosticsState>({
    backend: 'WebGL 2',
    rendererName: 'Initializing...',
    isSoftwareGl: false,
    floatTextures: false,
    maxAnisotropy: 1,
    residentChunks: 16,
    dirtyChunks: 0,
    vertexCount: GRID_SIZE * GRID_SIZE,
    volumetricTriangles: 0,
    scatterCount: doc.scatter.length,
    frameTimeMs: 0,
    gridSize: GRID_SIZE,
    worldSize: WORLD_SIZE,
  });

  const isTouchDevice =
    typeof window !== 'undefined' &&
    (('ontouchstart' in window) || navigator.maxTouchPoints > 0);
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    applyVisualPreferencesToRoot(preferences);
    savePreferences(preferences);
    controllerRef.current?.setPreferences(preferences);
  }, [preferences]);

  const buildToolContext = useCallback(
    (): ActiveToolContext => ({
      workspace,
      interactionMode,
      terrainTool,
      materialTool,
      materialChannel,
      volumetricTool,
      pathTool,
      scatterTool,
      scatterKind,
      activeSpraySourceKind,
      activeVegetationTemplateId: vegetationSystem.activeTemplateId,
      activeVegetationLayerId: vegetationSystem.activeParticleLayerId,
      volcanicTool,
      selectedVolcanicPinId,
      brush,
      textureFillOptions,
      paintPathGuide,
      selectedPathId,
      overlay,
      showChunkBounds,
    }),
    [
      workspace,
      interactionMode,
      terrainTool,
      materialTool,
      materialChannel,
      volumetricTool,
      pathTool,
      scatterTool,
      scatterKind,
      activeSpraySourceKind,
      vegetationSystem.activeTemplateId,
      vegetationSystem.activeParticleLayerId,
      volcanicTool,
      selectedVolcanicPinId,
      brush,
      textureFillOptions,
      paintPathGuide,
      selectedPathId,
      overlay,
      showChunkBounds,
    ]
  );

  const syncAfterDocChange = useCallback(() => {
    setHistoryVersion((v) => v + 1);
    setIsDirtySave(doc.isDirtySave);
    setPathsList([...doc.paths]);
    setTunnelFormations(structuredClone(doc.tunnelFormations));
    setPaintPathGuide((prev) =>
      prev.pathId && !doc.paths.some((p) => p.id === prev.pathId)
        ? { ...prev, pathId: null }
        : prev
    );
    setEnvironment({ ...doc.environment });
    setExportOptions(structuredClone(doc.exportOptions));
    setProjectName(doc.projectName);
    setMixerLayers(structuredClone(doc.textureMixerLayers));
    setUnifiedLayers(structuredClone(doc.unifiedLayers));
    setActiveLayerId(doc.activeLayerId);
    setCaveOpeningBlend(structuredClone(doc.caveOpeningBlend));
    setHeightDisplacement(structuredClone(doc.heightDisplacement));
    setCaveData(structuredClone(doc.caveData));
    setVolcanicPins(structuredClone(doc.volcanicPins));
    setSelectedVolcanicPinId((prev) =>
      prev && !doc.volcanicPins.some((p) => p.id === prev) ? null : prev
    );
    setVegetationSystem(structuredClone(doc.vegetationSystem));
  }, [doc]);

  const commitPendingSprayGroup = useCallback(() => {
    const buffered = pendingSprayRef.current;
    const meta = pendingSprayMetaRef.current;
    pendingSprayRef.current = [];
    setPendingSprayInstances([]);
    setPendingSprayDeadlineMs(null);
    setPendingSpraySecondsLeft(null);
    controllerRef.current?.setPendingSprayPreview([], meta.sourceKind, meta.sourceId);
    if (buffered.length === 0) return;

    const next = structuredClone(doc.vegetationSystem);
    const sameIdx = next.particleLayers.filter((l) => l.distributionMode === 'manual-spray').length + 1;
    const isGlb = meta.sourceKind === 'glb-vegetation';
    const glbKind = isGlb ? ((meta.sourceId as ScatterKind) || 'shrub') : null;
    const templateId = isGlb
      ? null
      : meta.sourceId || next.activeTemplateId || next.templates[0]?.id || 'veg-tpl-meadow-1';
    const tplName = isGlb
      ? `${glbKind} Sprayed Group ${sameIdx}`
      : `${next.templates.find((t) => t.id === templateId)?.name ?? 'Grass Cards'} Spray ${sameIdx}`;

    const newLayer: VegetationParticleLayer = {
      id: `veg-spray-${Date.now()}`,
      name: tplName,
      visible: true,
      previewOnly: false,
      collapsed: false,
      distributionMode: 'manual-spray',
      sourceKind: meta.sourceKind,
      templateId,
      glbKind,
      seed: Math.floor(Math.random() * 89999) + 1000,
      seedLocked: false,
      wholeField: createDefaultWholeFieldConfig(),
      glbJitter: createDefaultGlbJitter(),
      exclusionMaskBase64: undefined,
      exclusionMaskSize: 64,
      instances: buffered.map((inst) => ({ ...inst })),
    };

    next.particleLayers.push(newLayer);
    next.activeParticleLayerId = newLayer.id;
    doc.commitVegetationChange(`Group Sprayed ${isGlb ? 'GLB' : 'Cards'} (${buffered.length})`, next);
    controllerRef.current?.rebuildVegetationLayers();
    syncAfterDocChange();
    setStatusBanner(`Grouped ${buffered.length} sprayed vegetation particles into "${newLayer.name}"`);
  }, [doc, syncAfterDocChange]);

  useEffect(() => {
    const mount = viewportMountRef.current;
    if (!mount) return;

    const ctrl = new TerrainViewportController(
      mount,
      doc,
      buildToolContext(),
      {
        onHeightSampled: (height) => {
          setBrush((prev) => ({ ...prev, targetHeight: height }));
          setStatusBanner(`Sampled elevation: ${height.toFixed(2)} m`);
        },
        onDocumentMutated: () => {
          syncAfterDocChange();
        },
        onDiagnostics: (diag) => {
          setDiagnostics(diag);
        },
        onHoverPoint: (pt, slope, normal, isVolumetric) => {
          setHoverPoint(pt);
          setHoverSlopeDeg(slope);
          lastHoverHitRef.current = pt
            ? {
                point: pt,
                normal: normal ?? null,
                isVolumetric: Boolean(isVolumetric),
              }
            : null;
        },
        onVolcanicPinPlaced: (pin) => {
          setSelectedVolcanicPinId(pin.id);
          setVolcanicPins(structuredClone(doc.volcanicPins));
          setStatusBanner(
            `Placed ${pin.pinType === 'vent-hornito' ? 'Vent & Hornito Cluster' : 'Procedural Crater'} on ${pin.domain}`
          );
        },
        onVolcanicPinSelected: (id) => {
          setSelectedVolcanicPinId(id);
        },
        onActivePathUpdated: () => {
          setPathsList([...doc.paths]);
          const latest = doc.paths[doc.paths.length - 1];
          if (latest) setSelectedPathId(latest.id);
          setIsDirtySave(true);
        },
        onTouchOverrideChange: (active) => {
          setTouchOverrideActive(active);
        },
        onPointerLockChange: (locked) => {
          setPointerLocked(locked);
        },
        onCaveSurfacePicked: (surfaceClass) => {
          const nextCave: CaveDocumentData = {
            ...structuredClone(doc.caveData),
            pickedSurfaceOverride: surfaceClass,
          };
          doc.commitCaveDataChange(`Pick Cave Surface (${surfaceClass})`, nextCave);
          setCaveData(nextCave);
          setStatusBanner(`Picked cave surface class: ${surfaceClass.replace('-', ' ')}`);
          setFocusedInspectorSection('cave-mixer');
          setRightOpen(true);
        },
        onCaveEdited: (label, nextCave) => {
          doc.commitCaveDataChange(label, nextCave);
          ctrl.syncCaveVisuals();
          syncAfterDocChange();
        },
        onNavigationCameraModeChange: (mode) => {
          setNavMode(mode);
        },
        onVegetationSprayStroke: (spawned, sourceKind, sourceId) => {
          const prevMeta = pendingSprayMetaRef.current;
          if (
            pendingSprayRef.current.length > 0 &&
            (prevMeta.sourceKind !== sourceKind || prevMeta.sourceId !== sourceId)
          ) {
            commitPendingSprayGroup();
          }
          pendingSprayMetaRef.current = { sourceKind, sourceId };
          pendingSprayRef.current = [...pendingSprayRef.current, ...spawned];
          setPendingSprayInstances([...pendingSprayRef.current]);
          const delayMs = Math.max(3, Math.min(30, doc.vegetationSystem.sprayIdleGroupDelaySec || 10)) * 1000;
          setPendingSprayDeadlineMs(Date.now() + delayMs);
          setPendingSpraySecondsLeft(Math.ceil(delayMs / 1000));
          ctrl.setPendingSprayPreview(pendingSprayRef.current, sourceKind, sourceId);
        },
        onVegetationExclusionStroke: (wx, wz, radius, isFirst) => {
          const veg = doc.vegetationSystem;
          const targetId =
            (veg.activeParticleLayerId &&
            veg.particleLayers.some((l) => l.id === veg.activeParticleLayerId)
              ? veg.activeParticleLayerId
              : null) ??
            veg.particleLayers.find((l) => l.distributionMode === 'whole-field')?.id ??
            veg.particleLayers[0]?.id;

          if (!targetId) {
            if (isFirst) {
              setStatusBanner('Create a whole-field or sprayed vegetation layer first to paint exclusion zones.');
            }
            return;
          }

          const next = structuredClone(doc.vegetationSystem);
          const idx = next.particleLayers.findIndex((l) => l.id === targetId);
          if (idx < 0) return;
          const layer = next.particleLayers[idx];
          const paintRes = paintExclusionMaskAt(layer, wx, wz, radius, WORLD_SIZE, true);
          layer.exclusionMaskBase64 = paintRes.maskBase64;

          if (
            layer.distributionMode === 'whole-field' &&
            layer.wholeField.sizingMode === 'exact-count'
          ) {
            const maskBytes = decodeExclusionMask(layer);
            layer.instances = distributeWholeFieldInstances({
              layerId: layer.id,
              sourceId:
                layer.sourceKind === 'glb-vegetation'
                  ? layer.glbKind ?? 'shrub'
                  : layer.templateId ?? next.activeTemplateId ?? 'veg-tpl-meadow-1',
              config: layer.wholeField,
              seed: layer.seed,
              heights: doc.heights,
              gridSize: GRID_SIZE,
              worldSize: WORLD_SIZE,
              exclusionMask: maskBytes,
              exclusionMaskSize: layer.exclusionMaskSize,
              waterEnabled: doc.environment.waterEnabled,
              waterLevel: doc.environment.waterLevel,
            });
          } else {
            layer.instances = paintRes.keptInstances;
          }

          if (isFirst) {
            doc.commitVegetationChange(`Paint Vegetation Exclusion (${layer.name})`, next);
          } else {
            doc.vegetationSystem = next;
            const topCmd = doc.undoStack[doc.undoStack.length - 1];
            if (topCmd?.afterVegetation) {
              topCmd.afterVegetation = structuredClone(next);
            }
            doc.isDirtySave = true;
          }
          ctrl.rebuildVegetationLayers();
          syncAfterDocChange();
        },
      },
      preferences
    );
    controllerRef.current = ctrl;

    return () => {
      ctrl.dispose();
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (pendingSprayDeadlineMs === null) return;
    const timer = window.setInterval(() => {
      const remMs = pendingSprayDeadlineMs - Date.now();
      if (remMs <= 0) {
        window.clearInterval(timer);
        commitPendingSprayGroup();
      } else {
        setPendingSpraySecondsLeft(Math.max(1, Math.ceil(remMs / 1000)));
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [pendingSprayDeadlineMs, commitPendingSprayGroup]);

  // Readiness-gated startup preloader phases (DBG-0015)
  useEffect(() => {
    let cancelled = false;
    const setPhase = (id: string, status: PreloaderPhase['status'], detail?: string) => {
      setPreloaderPhases((prev) =>
        prev.map((p) => (p.id === id ? { ...p, status, detail } : p))
      );
    };

    const runStartup = async () => {
      setPreloaderError(null);
      setPreloaderPhases(INITIAL_PHASES);
      setPreloaderProgress(12);

      try {
        // Phase 1: WebGL probe
        const probe = controllerRef.current?.getProbeInfo();
        setPhase('webgl', 'done', probe ? `${probe.backend} · max ${probe.maxTextureSize}px` : 'Ready');
        setPreloaderProgress(28);

        // Phase 2: Preferences
        setPhase('prefs', 'active');
        const restoredPrefs = loadPreferences();
        if (cancelled) return;
        applyVisualPreferencesToRoot(restoredPrefs);
        setPhase('prefs', 'done');
        setPreloaderProgress(44);

        // Phase 3: Asset manifest validation
        setPhase('manifest', 'active');
        try {
          const res = await fetch('/assets/asset-manifest.json', { cache: 'no-store' });
          if (res.ok) {
            setPhase('manifest', 'done');
          } else {
            setPhase('manifest', 'done', 'Using bundled fallback');
          }
        } catch {
          setPhase('manifest', 'done', 'Offline manifest fallback');
        }
        if (cancelled) return;
        setPreloaderProgress(64);

        // Phase 4: Preload essential starter brush mask
        setPhase('essential', 'active');
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = '/assets/brush-masks/rock-cluster.png';
          window.setTimeout(resolve, 1200);
        });
        if (cancelled) return;
        setPhase('essential', 'done');
        setPreloaderProgress(82);

        // Phase 5: Compile shaders + restore IndexedDB autosave
        setPhase('shaders', 'active');
        controllerRef.current?.compileShaders();
        const saved = await loadAutosave();
        if (cancelled) return;
        if (saved && controllerRef.current) {
          try {
            doc.loadManifest(saved);
            controllerRef.current.rebuildAllTiles();
            controllerRef.current.rebuildVolumetricMesh();
            controllerRef.current.rebuildScatterInstances();
            controllerRef.current.rebuildVegetationLayers();
            controllerRef.current.rebuildPathOverlays();
            controllerRef.current.rebuildVolcanicPins();
            controllerRef.current.syncEnvironment();
            controllerRef.current.syncUnifiedVisuals(
              doc.unifiedLayers,
              doc.heightDisplacement,
              doc.caveOpeningBlend
            );
            syncAfterDocChange();
            setLastSavedLabel('Restored autosave');
          } catch {
            // Ignore incompatible autosave
          }
        }
        setPhase('shaders', 'done');
        setPreloaderProgress(100);

        window.setTimeout(() => {
          if (!cancelled) setPreloaderVisible(false);
        }, reducedMotion ? 20 : 140);
      } catch (err) {
        if (!cancelled) {
          setPreloaderVisible(true);
          setPreloaderError(err instanceof Error ? err.message : 'Initialization failed');
        }
      }
    };

    runStartup();
    return () => {
      cancelled = true;
    };
  }, [bootAttempt, doc, reducedMotion, syncAfterDocChange]);

  useEffect(() => {
    controllerRef.current?.updateToolContext(buildToolContext());
  }, [buildToolContext]);

  useEffect(() => {
    if (mixerDirty) return;
    doc.heightDisplacement = structuredClone(heightDisplacement);
    controllerRef.current?.syncUnifiedVisuals(
      doc.unifiedLayers,
      heightDisplacement,
      doc.caveOpeningBlend
    );
  }, [doc, unifiedLayers, heightDisplacement, caveOpeningBlend, mixerDirty]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      controllerRef.current?.resize();
    }, 30);
    return () => clearTimeout(timer);
  }, [leftOpen, rightOpen]);

  useEffect(() => {
    if (!isDirtySave) return;
    const timer = window.setTimeout(async () => {
      await saveAutosave(doc);
      doc.isDirtySave = false;
      setIsDirtySave(false);
      setLastSavedLabel('Autosaved');
    }, 1800);
    return () => clearTimeout(timer);
  }, [doc, isDirtySave, historyVersion]);

  const handleUndo = useCallback(() => {
    const res = doc.undo();
    if (!res) return;
    controllerRef.current?.rebuildTiles(res.affectedTiles);
    controllerRef.current?.rebuildVolumetricMesh();
    controllerRef.current?.rebuildScatterInstances();
    controllerRef.current?.rebuildVegetationLayers();
    controllerRef.current?.rebuildPathOverlays();
    controllerRef.current?.rebuildVolcanicPins();
    controllerRef.current?.syncPerimeterPreview();
    syncAfterDocChange();
    setStatusBanner(`Undid: ${res.label}`);
  }, [doc, syncAfterDocChange]);

  const handleRedo = useCallback(() => {
    const res = doc.redo();
    if (!res) return;
    controllerRef.current?.rebuildTiles(res.affectedTiles);
    controllerRef.current?.rebuildVolumetricMesh();
    controllerRef.current?.rebuildScatterInstances();
    controllerRef.current?.rebuildVegetationLayers();
    controllerRef.current?.rebuildPathOverlays();
    controllerRef.current?.rebuildVolcanicPins();
    controllerRef.current?.syncPerimeterPreview();
    syncAfterDocChange();
    setStatusBanner(`Redid: ${res.label}`);
  }, [doc, syncAfterDocChange]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === '[') {
        setBrush((prev) => ({ ...prev, radius: Math.max(1, prev.radius - 1) }));
      } else if (e.key === ']') {
        setBrush((prev) => ({ ...prev, radius: Math.min(28, prev.radius + 1) }));
      } else if (e.key.toLowerCase() === 'h' && navMode !== 'fpv') {
        setLeftOpen((prev) => {
          const next = !prev;
          setRightOpen(next);
          return next;
        });
      } else if (e.key === ' ' && navMode !== 'fpv') {
        e.preventDefault();
        setInteractionMode((m) => (m === 'tool' ? 'orbit' : 'tool'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, navMode]);

  const handleToggleLeft = () => {
    setLeftOpen((prev) => {
      const next = !prev;
      if (next && typeof window !== 'undefined' && window.innerWidth < 768) {
        setRightOpen(false);
      }
      return next;
    });
  };

  const handleToggleRight = () => {
    setRightOpen((prev) => {
      const next = !prev;
      if (next && typeof window !== 'undefined' && window.innerWidth < 768) {
        setLeftOpen(false);
      }
      if (!next) setRightFlyoutActive(false);
      return next;
    });
  };

  const handleOpenToolFlyout = (toolId: string) => {
    const desc = TOOL_DESCRIPTORS[toolId];
    setFocusedInspectorSection(desc?.inspectorSection ?? 'brush');
    setRightFlyoutActive(true);
    setRightOpen(true);
  };

  const executeLoadPreset = (preset: TerrainPreset) => {
    const dirty = doc.applyPreset(preset);
    controllerRef.current?.rebuildTiles(dirty);
    controllerRef.current?.rebuildVolumetricMesh();
    controllerRef.current?.rebuildScatterInstances();
    controllerRef.current?.rebuildVegetationLayers();
    controllerRef.current?.rebuildPathOverlays();
    controllerRef.current?.rebuildVolcanicPins();
    controllerRef.current?.syncEnvironment();
    syncAfterDocChange();
    setStatusBanner(`Loaded ${preset} terrain sample`);
  };

  const handleRequestLoadPreset = (preset: TerrainPreset) => {
    if (doc.undoStack.length > 0 || isDirtySave) {
      setPendingPreset(preset);
    } else {
      executeLoadPreset(preset);
    }
  };

  const handleRunErosion = () => {
    const dirty =
      erosion.mode === 'hydraulic'
        ? doc.runHydraulicErosion(erosion.iterations, erosion.strength)
        : doc.runThermalErosion(erosion.iterations, erosion.talusAngle, erosion.strength);
    controllerRef.current?.rebuildTiles(dirty);
    controllerRef.current?.rebuildScatterInstances();
    syncAfterDocChange();
    setStatusBanner(`Applied ${erosion.mode} erosion`);
  };

  const handleApplyAutoBiome = () => {
    const dirty = doc.applyAutoBiomeCommand();
    controllerRef.current?.rebuildTiles(dirty);
    syncAfterDocChange();
    setStatusBanner('Computed slope & elevation material weights');
  };

  const handleFillMaterial = (ch: MaterialChannel) => {
    const dirty = doc.fillMaterialChannel(ch);
    controllerRef.current?.rebuildTiles(dirty);
    syncAfterDocChange();
  };

  const handleSeedArch = () => {
    doc.seedVolumetricArch();
    controllerRef.current?.rebuildVolumetricMesh();
    syncAfterDocChange();
    setStatusBanner('Generated Surface Nets stone arch');
  };

  const handleClearVolumetric = () => {
    doc.clearVolumetricSdf();
    controllerRef.current?.rebuildVolumetricMesh();
    syncAfterDocChange();
  };

  const handleCreateNewCave = (opts: NewCaveOptions) => {
    doc.createNewCaveSetup(opts);
    controllerRef.current?.rebuildVolumetricMesh();
    syncAfterDocChange();
    setNewCaveOpen(false);
    setWorkspace('volumetric');
    setStatusBanner(`Created new cave setup: ${opts.name}`);
  };

  const handleBakePaths = () => {
    const dirty = doc.bakePathsToTerrain();
    if (dirty.length > 0) {
      controllerRef.current?.rebuildTiles(dirty);
      controllerRef.current?.rebuildPathOverlays();
      controllerRef.current?.rebuildScatterInstances();
      syncAfterDocChange();
      setStatusBanner('Baked footpath & shoreline splines into terrain (roads/bridges untouched)');
    }
  };

  const handleApplyRiverPath = (id: string) => {
    const dirty = doc.applyRiverPath(id);
    if (dirty.length > 0) {
      controllerRef.current?.rebuildTiles(dirty);
      controllerRef.current?.rebuildScatterInstances();
      controllerRef.current?.rebuildPathOverlays();
      controllerRef.current?.syncPerimeterPreview();
      if (selectedPathId === id) {
        setSelectedPathId(null);
      }
      syncAfterDocChange();
      setStatusBanner('Applied river channel carving & removed temporary guide spline (Ctrl+Z to undo)');
    }
  };

  const handleRoadLevelCorridor = (id: string) => {
    const dirty = doc.applyRoadLevelingCorridor(id);
    if (dirty.length > 0) {
      controllerRef.current?.rebuildTiles(dirty);
      controllerRef.current?.rebuildScatterInstances();
      controllerRef.current?.rebuildPathOverlays();
      controllerRef.current?.syncPerimeterPreview();
      syncAfterDocChange();
      setStatusBanner('Levelled terrain corridor beneath road spline (standalone mesh preserved)');
    }
  };

  const handleGeneratePathMesh = (id: string) => {
    if (controllerRef.current?.generateStandalonePathMesh(id)) {
      setStatusBanner('Generated standalone road/bridge construction mesh (exportable in GLB)');
    }
  };

  const handleGenerateTunnelSdf = (id?: string) => {
    const rep = doc.generateCaveTunnelSdf(id);
    if (rep.modifiedVoxels > 0) {
      controllerRef.current?.rebuildVolumetricMesh();
      controllerRef.current?.rebuildPathOverlays();
      controllerRef.current?.syncPerimeterPreview();
      syncAfterDocChange();
      if (rep.selfIntersectionCount > 0) {
        setTunnelWarning(
          `Warning: ${rep.selfIntersectionCount} overlapping tunnel bend segment(s) detected; SDF carved using unioned clearance.`
        );
      } else {
        setTunnelWarning(null);
      }
      const openSummary =
        rep.intentionalBoundaryOpenings.length > 0
          ? ` · Open portals: ${rep.intentionalBoundaryOpenings.join(', ')}`
          : '';
      setStatusBanner(
        `Carved open SDF tunnel (${rep.modifiedVoxels.toLocaleString()} voxels across ${rep.touchedChunkKeys.length} chunks)${openSummary}`
      );
    }
  };

  const handleGenerateTunnelFormations = (id: string) => {
    const generated = doc.generateFormationsForTunnel(id);
    controllerRef.current?.rebuildPathOverlays();
    syncAfterDocChange();
    setStatusBanner(
      generated.length > 0
        ? `Generated ${generated.length} seeded cave formation(s) along tunnel`
        : 'No formations spawned (ensure Formations enabled & Roughness ≥ threshold)'
    );
  };

  const handleClearTunnelFormations = (id?: string) => {
    doc.clearTunnelFormations(id);
    controllerRef.current?.rebuildPathOverlays();
    syncAfterDocChange();
    setStatusBanner('Cleared cave tunnel formations');
  };

  const handleUpdatePath = (id: string, patch: Partial<Omit<SplinePath, 'id'>>) => {
    if (doc.updateSplinePath(id, patch, true)) {
      controllerRef.current?.rebuildPathOverlays();
      controllerRef.current?.syncPerimeterPreview();
      syncAfterDocChange();
    }
  };

  const handleDeletePath = (id: string) => {
    const before = structuredClone(doc.paths);
    doc.paths = doc.paths.filter((p) => p.id !== id);
    doc.tunnelFormations = doc.tunnelFormations.filter((f) => f.pathId !== id);
    doc.pushCommand({
      id: `cmd-${Date.now()}`,
      label: 'Delete Spline Path',
      timestamp: Date.now(),
      beforePaths: before,
      afterPaths: structuredClone(doc.paths),
    });
    if (selectedPathId === id) setSelectedPathId(null);
    controllerRef.current?.rebuildPathOverlays();
    controllerRef.current?.syncPerimeterPreview();
    syncAfterDocChange();
  };

  const handleUpdateVolcanicPin = (
    id: string,
    patch: Partial<VolcanicPin>,
    label?: string
  ) => {
    if (doc.updateVolcanicPin(id, patch, label)) {
      controllerRef.current?.rebuildVolcanicPins();
      syncAfterDocChange();
    }
  };

  const handleDeleteVolcanicPin = (id: string) => {
    if (doc.deleteVolcanicPin(id)) {
      if (selectedVolcanicPinId === id) {
        setSelectedVolcanicPinId(null);
      }
      controllerRef.current?.rebuildVolcanicPins();
      syncAfterDocChange();
      setStatusBanner('Deleted volcanic feature pin (Ctrl+Z to undo)');
    }
  };

  const handleSnapVolcanicPinToHover = (id: string) => {
    const hit = lastHoverHitRef.current;
    if (!hit) return;
    if (
      doc.updateVolcanicPin(
        id,
        {
          position: { ...hit.point },
          surfaceNormal: hit.normal ? { ...hit.normal } : { x: 0, y: 1, z: 0 },
          domain: hit.isVolumetric ? 'cave' : 'surface',
          ownerId: hit.isVolumetric ? doc.caveData.id : SURFACE_TERRAIN_OWNER_ID,
        },
        'Move Volcanic Pin to Surface'
      )
    ) {
      controllerRef.current?.rebuildVolcanicPins();
      syncAfterDocChange();
      setStatusBanner(`Snapped volcanic pin to ${hit.isVolumetric ? 'cave' : 'surface'} hit`);
    }
  };

  const handleRunAutoScatter = () => {
    doc.applyAutoScatter({ ...scatterRules, kind: scatterKind }, true);
    controllerRef.current?.rebuildScatterInstances();
    syncAfterDocChange();
    setStatusBanner(`Populated ${scatterKind} scatter instances`);
  };

  const handleClearScatter = () => {
    const before = structuredClone(doc.scatter);
    doc.scatter = [];
    doc.pushCommand({
      id: `cmd-${Date.now()}`,
      label: 'Clear Scatter Layer',
      timestamp: Date.now(),
      beforeScatter: before,
      afterScatter: [],
    });
    controllerRef.current?.rebuildScatterInstances();
    syncAfterDocChange();
  };

  const computeWholeFieldForLayer = (
    layer: VegetationParticleLayer,
    vegState: VegetationSystemState
  ): VegetationParticleInstance[] => {
    const maskBytes = decodeExclusionMask(layer);
    const sourceId =
      layer.sourceKind === 'glb-vegetation'
        ? layer.glbKind ?? 'shrub'
        : layer.templateId ?? vegState.activeTemplateId ?? 'veg-tpl-meadow-1';
    return distributeWholeFieldInstances({
      layerId: layer.id,
      sourceId,
      config: layer.wholeField,
      seed: layer.seed,
      heights: doc.heights,
      gridSize: GRID_SIZE,
      worldSize: WORLD_SIZE,
      exclusionMask: maskBytes,
      exclusionMaskSize: layer.exclusionMaskSize,
      waterEnabled: doc.environment.waterEnabled,
      waterLevel: doc.environment.waterLevel,
    });
  };

  const handleDiscardPendingSpray = () => {
    const meta = pendingSprayMetaRef.current;
    pendingSprayRef.current = [];
    setPendingSprayInstances([]);
    setPendingSprayDeadlineMs(null);
    setPendingSpraySecondsLeft(null);
    controllerRef.current?.setPendingSprayPreview([], meta.sourceKind, meta.sourceId);
    setStatusBanner('Discarded ungrouped manual vegetation spray buffer');
  };

  const handleOpenCardAuthoring = (tplId: string | null) => {
    if (tplId === null) {
      const next = structuredClone(doc.vegetationSystem);
      const created = createDefaultProceduralVegetationTemplate(
        `veg-tpl-${Date.now()}`,
        `Card Mix ${next.templates.length + 1}`,
        Math.floor(Math.random() * 89999) + 1000
      );
      next.templates.push(created);
      next.activeTemplateId = created.id;
      doc.commitVegetationChange(`New Procedural Card Template (${created.name})`, next);
      syncAfterDocChange();
      setCardModalTemplateId(created.id);
      setCardModalOpen(true);
      return;
    }
    setCardModalTemplateId(tplId);
    setCardModalOpen(true);
  };

  const handleSaveCardTemplate = (savedTpl: ProceduralVegetationTemplate) => {
    const next = structuredClone(doc.vegetationSystem);
    const idx = next.templates.findIndex((t) => t.id === savedTpl.id);
    if (idx >= 0) {
      next.templates[idx] = structuredClone(savedTpl);
    } else {
      next.templates.push(structuredClone(savedTpl));
    }
    next.activeTemplateId = savedTpl.id;
    doc.commitVegetationChange(`Update Card Template (${savedTpl.name})`, next);
    controllerRef.current?.rebuildVegetationLayers();
    syncAfterDocChange();
    setCardModalOpen(false);
    setStatusBanner(`Saved procedural card template "${savedTpl.name}"`);
  };

  const handleCreateWholeFieldLayer = (sourceKind: VegetationSourceKind) => {
    const next = structuredClone(doc.vegetationSystem);
    const isGlb = sourceKind === 'glb-vegetation';
    const tplId = isGlb
      ? null
      : next.activeTemplateId || next.templates[0]?.id || 'veg-tpl-meadow-1';
    const tplName = isGlb
      ? `${scatterKind} Field`
      : `${next.templates.find((t) => t.id === tplId)?.name ?? 'Meadow'} Field`;
    const layerCount = next.particleLayers.length + 1;

    const layer: VegetationParticleLayer = {
      id: `veg-field-${Date.now()}`,
      name: `${tplName} #${layerCount}`,
      visible: true,
      previewOnly: false,
      collapsed: false,
      distributionMode: 'whole-field',
      sourceKind,
      templateId: tplId,
      glbKind: isGlb ? scatterKind : null,
      seed: Math.floor(Math.random() * 89999) + 1000,
      seedLocked: false,
      wholeField: createDefaultWholeFieldConfig(),
      glbJitter: createDefaultGlbJitter(),
      exclusionMaskBase64: undefined,
      exclusionMaskSize: 64,
      instances: [],
    };
    layer.instances = computeWholeFieldForLayer(layer, next);
    next.particleLayers.push(layer);
    next.activeParticleLayerId = layer.id;

    doc.commitVegetationChange(`Create Whole-Field Layer (${layer.name})`, next);
    controllerRef.current?.rebuildVegetationLayers();
    syncAfterDocChange();
    setStatusBanner(`Generated ${layer.instances.length} whole-field particles in "${layer.name}"`);
  };

  const handleUpdateVegetationLayer = (
    id: string,
    patch: Partial<VegetationParticleLayer>,
    label?: string
  ) => {
    const next = structuredClone(doc.vegetationSystem);
    const idx = next.particleLayers.findIndex((l) => l.id === id);
    if (idx < 0) return;
    const prev = next.particleLayers[idx];
    const updated: VegetationParticleLayer = {
      ...prev,
      ...patch,
      wholeField: patch.wholeField ? { ...prev.wholeField, ...patch.wholeField } : prev.wholeField,
      glbJitter:
        patch.glbJitter !== undefined
          ? patch.glbJitter
          : prev.glbJitter,
    };
    if (
      updated.distributionMode === 'whole-field' &&
      !patch.instances &&
      (patch.wholeField !== undefined ||
        patch.seed !== undefined ||
        patch.templateId !== undefined ||
        patch.glbKind !== undefined)
    ) {
      updated.instances = computeWholeFieldForLayer(updated, next);
    }
    next.particleLayers[idx] = updated;
    doc.commitVegetationChange(label ?? `Update Vegetation Layer (${updated.name})`, next);
    controllerRef.current?.rebuildVegetationLayers();
    syncAfterDocChange();
  };

  const handleRegenerateVegetationLayer = (id: string) => {
    const next = structuredClone(doc.vegetationSystem);
    const idx = next.particleLayers.findIndex((l) => l.id === id);
    if (idx < 0) return;
    const layer = next.particleLayers[idx];
    if (layer.distributionMode !== 'whole-field') return;
    layer.instances = computeWholeFieldForLayer(layer, next);
    doc.commitVegetationChange(`Redistribute (${layer.name})`, next);
    controllerRef.current?.rebuildVegetationLayers();
    syncAfterDocChange();
    setStatusBanner(`Redistributed ${layer.instances.length} particles in "${layer.name}"`);
  };

  const handleClearVegetationLayerExclusion = (id: string) => {
    const next = structuredClone(doc.vegetationSystem);
    const idx = next.particleLayers.findIndex((l) => l.id === id);
    if (idx < 0) return;
    const layer = next.particleLayers[idx];
    layer.exclusionMaskBase64 = undefined;
    if (layer.distributionMode === 'whole-field') {
      layer.instances = computeWholeFieldForLayer(layer, next);
    }
    doc.commitVegetationChange(`Clear Exclusion Mask (${layer.name})`, next);
    controllerRef.current?.rebuildVegetationLayers();
    syncAfterDocChange();
    setStatusBanner(`Cleared exclusion zone on "${layer.name}"`);
  };

  const handleDuplicateVegetationLayer = (id: string) => {
    const next = structuredClone(doc.vegetationSystem);
    const src = next.particleLayers.find((l) => l.id === id);
    if (!src) return;
    const copy: VegetationParticleLayer = {
      ...structuredClone(src),
      id: `veg-copy-${Date.now()}`,
      name: `${src.name} Copy`,
    };
    next.particleLayers.push(copy);
    next.activeParticleLayerId = copy.id;
    doc.commitVegetationChange(`Duplicate Vegetation Layer (${src.name})`, next);
    controllerRef.current?.rebuildVegetationLayers();
    syncAfterDocChange();
  };

  const handleDeleteVegetationLayer = (id: string) => {
    const next = structuredClone(doc.vegetationSystem);
    const removed = next.particleLayers.find((l) => l.id === id);
    if (!removed) return;
    next.particleLayers = next.particleLayers.filter((l) => l.id !== id);
    if (next.activeParticleLayerId === id) {
      next.activeParticleLayerId = next.particleLayers[0]?.id ?? null;
    }
    doc.commitVegetationChange(`Delete Vegetation Layer (${removed.name})`, next);
    controllerRef.current?.rebuildVegetationLayers();
    syncAfterDocChange();
  };

  const handleSelectActiveVegetationLayer = (id: string) => {
    const next = structuredClone(doc.vegetationSystem);
    next.activeParticleLayerId = id;
    doc.vegetationSystem = next;
    setVegetationSystem(next);
  };

  const handleSelectActiveVegetationTemplate = (id: string) => {
    const next = structuredClone(doc.vegetationSystem);
    next.activeTemplateId = id;
    doc.vegetationSystem = next;
    setVegetationSystem(next);
    controllerRef.current?.rebuildVegetationLayers();
  };

  const handleChangeSprayIdleDelay = (sec: number) => {
    const next = structuredClone(doc.vegetationSystem);
    next.sprayIdleGroupDelaySec = Math.max(3, Math.min(30, Math.round(sec)));
    doc.vegetationSystem = next;
    doc.isDirtySave = true;
    setVegetationSystem(next);
  };

  const handleChangeEnvironment = (patch: Partial<EnvironmentSettings>) => {
    doc.environment = { ...doc.environment, ...patch };
    doc.isDirtySave = true;
    setEnvironment({ ...doc.environment });
    setIsDirtySave(true);
    controllerRef.current?.syncEnvironment();
  };

  const handleChangeExportOptions = (patch: Partial<SceneExportOptions>) => {
    const merged = normalizeSceneExportOptions({
      ...doc.exportOptions,
      ...patch,
      perimeterFill: patch.perimeterFill
        ? { ...doc.exportOptions.perimeterFill, ...patch.perimeterFill }
        : doc.exportOptions.perimeterFill,
    });
    doc.exportOptions = merged;
    doc.isDirtySave = true;
    setExportOptions(structuredClone(merged));
    setIsDirtySave(true);
    controllerRef.current?.syncPerimeterPreview();
  };

  const applyPreviewToViewport = useCallback(
    (targetLayerId: string, recipe: UnifiedMixerRecipe) => {
      const tunnels = doc.paths.filter((p) => p.kind === 'cave-tunnel');
      const previewLayers = doc.unifiedLayers.map((l) => {
        if (l.id !== targetLayerId) return l;
        if (l.domain === 'cave' && l.payloadKind === 'cave-colour') {
          return bakeCaveMixerRecipeToLayer(
            l,
            recipe,
            doc.caveData,
            doc.sdf,
            SDF_DIMS,
            SDF_ORIGIN,
            SDF_VOXEL_SIZE,
            tunnels
          );
        }
        return {
          ...structuredClone(l),
          materialId: recipe.sources[0]?.materialId ?? l.materialId,
          blendMode: recipe.blendMode,
          weightChannel: recipe.surfaceMask.weightChannel,
          mixerRecipe: structuredClone(recipe),
        };
      });
      controllerRef.current?.syncUnifiedVisuals(
        previewLayers,
        heightDisplacement,
        caveOpeningBlend
      );
    },
    [doc, heightDisplacement, caveOpeningBlend]
  );

  const handlePreviewMixerRecipe = (recipe: UnifiedMixerRecipe) => {
    setDraftMixerRecipe(structuredClone(recipe));
    setMixerDirty(true);
    if (activeLayerId) {
      applyPreviewToViewport(activeLayerId, recipe);
    }
  };

  const handleApplyMixerRecipe = () => {
    if (!activeLayerId || !draftMixerRecipe) return;
    if (doc.commitUnifiedMixerRecipe(activeLayerId, draftMixerRecipe)) {
      setDraftMixerRecipe(null);
      setMixerDirty(false);
      controllerRef.current?.syncUnifiedVisuals(
        doc.unifiedLayers,
        heightDisplacement,
        doc.caveOpeningBlend
      );
      syncAfterDocChange();
      const target = doc.unifiedLayers.find((l) => l.id === activeLayerId);
      setStatusBanner(`Applied Material Mixer to ${target?.name ?? 'active layer'}`);
    }
  };

  const handleCancelMixerPreview = () => {
    setDraftMixerRecipe(null);
    setMixerDirty(false);
    controllerRef.current?.syncUnifiedVisuals(
      doc.unifiedLayers,
      heightDisplacement,
      doc.caveOpeningBlend
    );
    setStatusBanner('Discarded unapplied Material Mixer preview');
  };

  const activateLayer = (id: string) => {
    doc.activeLayerId = id;
    setActiveLayerId(id);
    const selectedLayer = doc.unifiedLayers.find((layer) => layer.id === id);
    if (selectedLayer?.domain === 'surface') {
      setMaterialChannel(selectedLayer.weightChannel ?? 0);
    }
  };

  const executeGuardTarget = (guard: PendingMixerGuard) => {
    if (guard.kind === 'layer') {
      activateLayer(guard.id);
    } else if (guard.kind === 'workspace') {
      setWorkspace(guard.next);
    } else if (guard.kind === 'materialTool') {
      setMaterialTool(guard.tool);
    } else if (guard.kind === 'volumetricTool') {
      setVolumetricTool(guard.tool);
    }
  };

  const handleSelectActiveLayer = (id: string) => {
    if (id === activeLayerId) return;
    if (mixerDirty) {
      setPendingMixerGuard({ kind: 'layer', id });
      return;
    }
    activateLayer(id);
  };

  const handleSelectWorkspace = (next: WorkspaceMode) => {
    if (next === workspace) return;
    if (mixerDirty) {
      setPendingMixerGuard({ kind: 'workspace', next });
      return;
    }
    setWorkspace(next);
  };

  const handleSelectMaterialTool = (tool: MaterialTool) => {
    if (tool === materialTool) return;
    if (mixerDirty) {
      setPendingMixerGuard({ kind: 'materialTool', tool });
      return;
    }
    setMaterialTool(tool);
  };

  const handleSelectVolumetricTool = (tool: VolumetricTool) => {
    if (tool === volumetricTool) return;
    if (mixerDirty) {
      setPendingMixerGuard({ kind: 'volumetricTool', tool });
      return;
    }
    setVolumetricTool(tool);
  };

  const handleChangeUnifiedLayer = (
    id: string,
    patch: Partial<UnifiedMaterialLayer>,
    label = 'Edit Layer'
  ) => {
    const next = doc.unifiedLayers.map((l) => (l.id === id ? { ...l, ...patch } : l));
    doc.commitUnifiedLayersChange(label, next, doc.activeLayerId);
    syncAfterDocChange();
  };

  const handleAddUnifiedLayer = (domain: LayerDomain) => {
    const seed = Math.floor(Math.random() * 9000) + 100;
    if (domain === 'cave') {
      const size = doc.caveData.textureSize || 64;
      const layer: UnifiedMaterialLayer = {
        id: `cave-col-${Date.now()}`,
        name: `Cave Layer ${doc.unifiedLayers.filter((l) => l.domain === 'cave').length + 1}`,
        domain: 'cave',
        ownerId: doc.caveData.id,
        payloadKind: 'cave-colour',
        visible: true,
        solo: false,
        locked: false,
        opacity: 0.9,
        layerFill: null,
        blendMode: 'normal',
        rgbaBase64: encodeUint8Base64(new Uint8Array(size * size * 4)),
        textureSize: size,
        grayscaleDisplacement: null,
        mixerRecipe: createDefaultUnifiedRecipe('cave', 'alpine-rock', seed),
      };
      const next = [...doc.unifiedLayers, layer];
      doc.commitUnifiedLayersChange('Add Cave Layer', next, layer.id);
      syncAfterDocChange();
      setStatusBanner(`Added Cave layer: ${layer.name}`);
      return;
    }

    const surfaceCount = doc.unifiedLayers.filter((l) => l.domain === 'surface').length;
    const ch = (surfaceCount % 4) as MaterialChannel;
    const layer: UnifiedMaterialLayer = {
      id: `mix-${Date.now()}`,
      name: `Surface Layer ${surfaceCount + 1}`,
      domain: 'surface',
      ownerId: SURFACE_TERRAIN_OWNER_ID,
      payloadKind: 'surface-pbr',
      visible: true,
      solo: false,
      locked: false,
      opacity: 0.85,
      layerFill: null,
      blendMode: 'normal',
      weightChannel: ch,
      materialId: '',
      paintColor: null,
      grayscaleDisplacement: null,
      mixerRecipe: { ...createDefaultUnifiedRecipe('surface', 'alpine-rock', seed, ch), sources: [] },
    };
    const next = [...doc.unifiedLayers, layer];
    doc.commitUnifiedLayersChange('Add Surface Layer', next, layer.id);
    setMaterialChannel(ch);
    syncAfterDocChange();
    setStatusBanner(`Added Surface layer: ${layer.name}`);
  };

  const handleDuplicateUnifiedLayer = (id: string) => {
    const idx = doc.unifiedLayers.findIndex((l) => l.id === id);
    const src = doc.unifiedLayers[idx];
    if (!src || src.payloadKind === 'cave-displacement') return;
    const dup: UnifiedMaterialLayer = {
      ...structuredClone(src),
      id: `${src.domain === 'cave' ? 'cave' : 'mix'}-${Date.now()}`,
      name: `${src.name} Copy`,
      locked: false,
    };
    const next = structuredClone(doc.unifiedLayers);
    next.splice(idx + 1, 0, dup);
    doc.commitUnifiedLayersChange(`Duplicate Layer (${src.name})`, next, dup.id);
    syncAfterDocChange();
  };

  const handleDeleteUnifiedLayer = (id: string) => {
    const target = doc.unifiedLayers.find((l) => l.id === id);
    if (!target || target.locked || target.payloadKind === 'cave-displacement') return;
    const sameDomain = doc.unifiedLayers.filter(
      (l) => l.domain === target.domain && l.payloadKind === target.payloadKind
    );
    if (sameDomain.length <= 1) return;
    if (target.domain === 'surface' && sameDomain[0]?.id === target.id) return;

    const next = doc.unifiedLayers.filter((l) => l.id !== id);
    const nextActive = doc.activeLayerId === id ? (sameDomain.find((l) => l.id !== id)?.id ?? next[0]?.id ?? null) : doc.activeLayerId;
    doc.commitUnifiedLayersChange(`Delete Layer (${target.name})`, next, nextActive);
    syncAfterDocChange();
  };

  const handleMoveUnifiedLayer = (id: string, dir: -1 | 1) => {
    const idx = doc.unifiedLayers.findIndex((l) => l.id === id);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= doc.unifiedLayers.length) return;
    const copy = structuredClone(doc.unifiedLayers);
    const [removed] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, removed);
    doc.commitUnifiedLayersChange('Reorder Layer Stack', copy, doc.activeLayerId);
    syncAfterDocChange();
  };

  const handleFlattenUnifiedLayers = (ids: string[]) => {
    const res = doc.flattenUnifiedLayers(ids);
    if (res.ok) {
      syncAfterDocChange();
      setStatusBanner('Merged selected same-domain layers (Ctrl+Z to undo)');
    }
    return { ok: res.ok, error: res.error };
  };

  const handleAttachDisplacementToLayer = (layerId: string) => {
    setGalleryTarget({ attachDispLayerId: layerId });
    setGalleryCategory('height-maps');
    setGalleryOpen(true);
  };

  const handleChangeCaveOpeningBlend = (label: string, next: CaveOpeningBlendSettings) => {
    doc.commitCaveOpeningBlendChange(label, next);
    setCaveOpeningBlend(structuredClone(next));
    controllerRef.current?.syncUnifiedVisuals(doc.unifiedLayers, heightDisplacement, next);
    syncAfterDocChange();
  };

  const sampleTerrainForBake = useCallback(
    (u: number, v: number) => {
      const wx = (u - 0.5) * WORLD_SIZE;
      const wz = (v - 0.5) * WORLD_SIZE;
      const wy = doc.sampleHeightBilinear(wx, wz);
      const gx = Math.max(0, Math.min(GRID_SIZE - 1, Math.round(doc.worldToGridX(wx))));
      const gz = Math.max(0, Math.min(GRID_SIZE - 1, Math.round(doc.worldToGridZ(wz))));
      const slopeNorm = Math.min(1, doc.sampleSlope(gx, gz) / 1.5);
      const b = (gz * GRID_SIZE + gx) * 4;
      const weights: [number, number, number, number] = [
        doc.weights[b],
        doc.weights[b + 1],
        doc.weights[b + 2],
        doc.weights[b + 3],
      ];
      return { wx, wy, wz, slopeNorm, weights };
    },
    [doc]
  );

  const handleBakeCompositeMixer = async () => {
    try {
      const res = bakeCompositeMixerMaps(mixerLayers, sampleTerrainForBake, 256);
      const slug = doc.projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'terrain';
      const albedoBlob = await rgbaToPngBlob(res.albedoRgba, res.resolution);
      const normalBlob = await rgbaToPngBlob(res.normalRgba, res.resolution);
      triggerDownload(albedoBlob, `${slug}-composite-albedo-${res.resolution}.png`);
      triggerDownload(normalBlob, `${slug}-composite-normal-${res.resolution}.png`);
      triggerDownload(
        new Blob([JSON.stringify(res.metadata, null, 2)], { type: 'application/json' }),
        `${slug}-composite-meta.json`
      );
      setExportStatus(
        `Baked ${res.resolution}×${res.resolution} Composite Albedo & Normal PNGs (editable stack preserved).`
      );
      setStatusBanner('Baked composite material maps (non-destructive)');
    } catch (err) {
      setStatusBanner(`Composite bake failed: ${err instanceof Error ? err.message : 'Error'}`);
    }
  };

  const handleOpenPixelSelection = (source: 'terrain' | 'cave') => {
    if (source === 'terrain') {
      const res = bakeCompositeMixerMaps(mixerLayers, sampleTerrainForBake, 128);
      setPixelSelectionSource({
        title: `${doc.projectName} · Terrain Composite Albedo`,
        slug: `${doc.projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'terrain'}-albedo`,
        width: res.resolution,
        height: res.resolution,
        rgba: res.albedoRgba,
      });
    } else {
      const derived = deriveCaveExportMaps(doc.caveData, doc.sdf, SDF_DIMS);
      setPixelSelectionSource({
        title: `${doc.caveData.name} · Merged Cave Albedo`,
        slug: `${doc.caveData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'cave'}-albedo`,
        width: derived.size,
        height: derived.size,
        rgba: derived.albedoRgba,
      });
    }
  };

  const handleBakeHeightDisplacement = async () => {
    try {
      const dirty = await controllerRef.current?.bakeCurrentHeightDisplacement();
      if (dirty && dirty.length > 0) {
        syncAfterDocChange();
        setStatusBanner('Baked height relief map into terrain elevation');
      }
    } catch (err) {
      setStatusBanner(`Height bake failed: ${err instanceof Error ? err.message : 'Error'}`);
    }
  };

  const handleSelectGalleryAsset = (item: AssetManifestItem) => {
    if (item.category === 'brush-masks' || item.category === 'brush-tiles') {
      setBrush((prev) => ({
        ...prev,
        mask: {
          ...prev.mask,
          enabled: true,
          assetId: item.id,
          assetName: item.name,
          assetUrl: item.url,
          mode: item.category === 'brush-tiles' ? 'tile' : 'stamp',
        },
      }));
      setStatusBanner(`Applied brush ${item.category === 'brush-tiles' ? 'tile' : 'mask'}: ${item.name}`);
    } else if (item.category === 'textures') {
      const materialSlug = item.id.replace(/^textures\//, '');
      if (typeof galleryTarget === 'object' && 'recipeSourceIndex' in galleryTarget) {
        const activeLayer = doc.unifiedLayers.find((l) => l.id === activeLayerId);
        if (activeLayer) {
          const baseRecipe = structuredClone(draftMixerRecipe ?? activeLayer.mixerRecipe);
          const idx = galleryTarget.recipeSourceIndex;
          if (baseRecipe.sources[idx]) {
            baseRecipe.sources[idx] = {
              ...baseRecipe.sources[idx],
              materialId: materialSlug,
            };
          } else {
            baseRecipe.sources.push({
              id: `src-${Date.now()}`,
              materialId: materialSlug,
              weight: 0.45,
              worldScale: activeLayer.domain === 'cave' ? 0.12 : 0.08,
              seed: Math.floor(Math.random() * 9000) + 100,
            });
          }
          handlePreviewMixerRecipe(baseRecipe);
          setStatusBanner(`Loaded ${item.name} into Material Mixer slot (${activeLayer.name})`);
        }
        return;
      }

      const targetLayerId =
        typeof galleryTarget === 'object' && 'mixerLayerId' in galleryTarget
          ? galleryTarget.mixerLayerId
          : activeLayerId ?? unifiedLayers[0]?.id;
      const targetLayer = doc.unifiedLayers.find((l) => l.id === targetLayerId);
      if (targetLayer && !targetLayer.locked) {
        const nextRecipe = structuredClone(targetLayer.mixerRecipe);
        if (nextRecipe.sources[0]) {
          nextRecipe.sources[0].materialId = materialSlug;
        } else {
          nextRecipe.sources.push({
            id: `src-${Date.now()}`,
            materialId: materialSlug,
            weight: 1,
            worldScale: targetLayer.domain === 'cave' ? 0.12 : 0.08,
            seed: Math.floor(Math.random() * 9000) + 100,
          });
        }
        handleChangeUnifiedLayer(
          targetLayer.id,
          {
            materialId: materialSlug,
            paintColor: null,
            name: item.name.replace(/\\b\\w/g, (c) => c.toUpperCase()),
            visible: true,
            mixerRecipe: nextRecipe,
          },
          `Assign Material (${item.name})`
        );
      }
      setStatusBanner(`Assigned ${item.name} PBR pack to ${targetLayer?.name ?? 'layer'}`);
    } else if (item.category === 'height-maps') {
      if (typeof galleryTarget === 'object' && 'attachDispLayerId' in galleryTarget) {
        const targetId = galleryTarget.attachDispLayerId;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const size = 64;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(img, 0, 0, size, size);
          const rgba = ctx.getImageData(0, 0, size, size).data;
          const samples = new Float32Array(size * size);
          for (let i = 0; i < size * size; i++) {
            const p = i * 4;
            samples[i] = ((0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]) / 255) - 0.5;
          }
          const next = doc.unifiedLayers.map((l) =>
            l.id === targetId
              ? attachGrayscaleDisplacementToLayer(l, samples, size, size, item.name, item.id, item.url)
              : l
          );
          doc.commitUnifiedLayersChange(`Attach Displacement (${item.name})`, next, doc.activeLayerId);
          syncAfterDocChange();
          setStatusBanner(`Attached grayscale displacement (${item.name}) to layer`);
        };
        img.onerror = () => setStatusBanner(`Failed to read grayscale source: ${item.name}`);
        img.src = item.url;
        return;
      }

      setHeightDisplacement((prev) => ({
        ...prev,
        assetId: item.id,
        assetName: item.name,
        assetUrl: item.url,
        previewEnabled: true,
      }));
      setStatusBanner(`Loaded height relief preview: ${item.name}`);
    }
  };

  const handleAddGalleryAssetAsNewLayer = (item: AssetManifestItem) => {
    if (item.category !== 'textures') return;
    const materialSlug = item.id.replace(/^textures\//, '');
    const domain: LayerDomain = workspace === 'volumetric' ? 'cave' : 'surface';
    const seed = Math.floor(Math.random() * 9000) + 100;
    const size = doc.caveData.textureSize || 64;
    const newLayer: UnifiedMaterialLayer = {
      id: `${domain === 'cave' ? 'cave' : 'mix'}-${Date.now()}`,
      name: item.name.replace(/\b\w/g, (c) => c.toUpperCase()),
      domain,
      ownerId: domain === 'cave' ? doc.caveData.id : SURFACE_TERRAIN_OWNER_ID,
      payloadKind: domain === 'cave' ? 'cave-colour' : 'surface-pbr',
      visible: true,
      solo: false,
      locked: false,
      opacity: 0.9,
      layerFill: null,
      blendMode: 'normal',
      weightChannel: domain === 'surface' ? materialChannel : undefined,
      materialId: materialSlug,
      rgbaBase64: domain === 'cave' ? encodeUint8Base64(new Uint8Array(size * size * 4)) : undefined,
      textureSize: domain === 'cave' ? size : undefined,
      grayscaleDisplacement: null,
      mixerRecipe: createDefaultUnifiedRecipe(domain, materialSlug, seed, materialChannel),
    };
    const next = [...doc.unifiedLayers, newLayer];
    doc.commitUnifiedLayersChange(`Add ${newLayer.name} Layer`, next, newLayer.id);
    syncAfterDocChange();
    setStatusBanner(`Added ${item.name} as a new ${domain} layer`);
  };

  const handleExportGlb = async (binary: boolean) => {
    const root = controllerRef.current?.getExportSceneRoot();
    if (!root) return;
    setExportStatus('Preparing glTF 2.0 export...');
    try {
      const res = await exportConfiguredSceneAsGlb({
        doc,
        sourceExportRoot: root,
        options: exportOptions,
        pureClayTex: controllerRef.current?.getPureClayTexture() ?? null,
        isSoftwareGl: diagnostics.isSoftwareGl,
        waterWaveTimeSec: controllerRef.current?.getWaterWaveTime() ?? 0,
        binary,
      });
      setExportStatus(
        `Exported ${binary ? 'GLB' : 'glTF'} (${res.exportedNodes.join(', ')}).`
      );
    } catch (err) {
      setExportStatus(`Export failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  };

  const handleExportHeightmap = () => {
    try {
      const { minY, maxY } = exportHeightmapPng(doc);
      setExportStatus(
        `Exported ${GRID_SIZE}×${GRID_SIZE} 16-bit PNG (${minY.toFixed(1)}m..${maxY.toFixed(1)}m) + metadata.`
      );
    } catch (err) {
      setExportStatus(`Heightmap export failed: ${err instanceof Error ? err.message : 'Error'}`);
    }
  };

  const handleOpenProjectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      doc.loadManifest(parsed);
      controllerRef.current?.rebuildAllTiles();
      controllerRef.current?.rebuildVolumetricMesh();
      controllerRef.current?.rebuildScatterInstances();
      controllerRef.current?.rebuildVegetationLayers();
      controllerRef.current?.rebuildPathOverlays();
      controllerRef.current?.rebuildVolcanicPins();
      controllerRef.current?.syncEnvironment();
      controllerRef.current?.syncPerimeterPreview();
      controllerRef.current?.syncUnifiedVisuals(
        doc.unifiedLayers,
        doc.heightDisplacement,
        doc.caveOpeningBlend
      );
      syncAfterDocChange();
      setStatusBanner(`Opened project: ${doc.projectName}`);
    } catch (err) {
      setStatusBanner(`Open failed: ${err instanceof Error ? err.message : 'Invalid file'}`);
    }
  };

  const handleImportHeightmapFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dirty = await importHeightmapImage(file, doc, 24);
      controllerRef.current?.rebuildTiles(dirty);
      controllerRef.current?.rebuildScatterInstances();
      syncAfterDocChange();
      setExportStatus(`Imported heightmap from ${file.name}`);
    } catch (err) {
      setExportStatus(`Import failed: ${err instanceof Error ? err.message : 'Invalid image'}`);
    }
  };

  const undoLabel = doc.undoStack[doc.undoStack.length - 1]?.label;
  const redoLabel = doc.redoStack[doc.redoStack.length - 1]?.label;
  const pendingPresetLabel =
    SAMPLE_PROJECTS.find((s) => s.id === pendingPreset)?.label ?? (pendingPreset ?? '');

  return (
    <div className="h-[100dvh] w-screen flex flex-col bg-[#111315] text-[#e6e8eb] overflow-hidden">
      <StartupPreloader
        visible={preloaderVisible}
        phases={preloaderPhases}
        progressPct={preloaderProgress}
        reducedMotion={reducedMotion}
        errorMessage={preloaderError}
        onRetry={() => setBootAttempt((n) => n + 1)}
        onContinueSafe={() => {
          setPreferences({ ...DEFAULT_PREFERENCES });
          setPreloaderVisible(false);
        }}
      />

      <input
        ref={projectInputRef}
        type="file"
        accept=".json,.earth.json"
        className="hidden"
        onChange={handleOpenProjectFile}
      />
      <input
        ref={heightmapInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleImportHeightmapFile}
      />

      <TopBar
        projectName={projectName}
        onRenameProject={(name) => {
          doc.projectName = name;
          doc.isDirtySave = true;
          setProjectName(name);
          setIsDirtySave(true);
        }}
        isDirtySave={isDirtySave}
        lastSavedLabel={lastSavedLabel}
        workspace={workspace}
        onSelectWorkspace={handleSelectWorkspace}
        canUndo={doc.undoStack.length > 0}
        canRedo={doc.redoStack.length > 0}
        undoLabel={undoLabel}
        redoLabel={redoLabel}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onSaveProject={() => {
          exportProjectEarthFile(doc);
          doc.isDirtySave = false;
          setIsDirtySave(false);
          setLastSavedLabel('Saved .earth.json');
        }}
        onOpenProjectClick={() => projectInputRef.current?.click()}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleDiagnostics={() => setDiagnosticsOpen((o) => !o)}
      />

      {/* Horizontal Contextual Tool Shelf (65% compact visual scale inside >=44px hit areas) */}
      <LeftToolShelf
        workspace={workspace}
        terrainTool={terrainTool}
        onSelectTerrainTool={setTerrainTool}
        materialTool={materialTool}
        onSelectMaterialTool={handleSelectMaterialTool}
        materialChannel={materialChannel}
        volumetricTool={volumetricTool}
        onSelectVolumetricTool={handleSelectVolumetricTool}
        pathTool={pathTool}
        onSelectPathTool={setPathTool}
        volcanicTool={volcanicTool}
        onSelectVolcanicTool={setVolcanicTool}
        scatterTool={scatterTool}
        onSelectScatterTool={setScatterTool}
        onApplyAutoBiome={handleApplyAutoBiome}
        onFillMaterial={handleFillMaterial}
        onOpenNewCave={() => setNewCaveOpen(true)}
        onOpenToolFlyout={handleOpenToolFlyout}
        onFocusMaterialSection={(sec) => {
          setFocusedInspectorSection(sec);
          setRightOpen(true);
        }}
        onShowToolHelp={(descriptor, mode) => setHelpState({ descriptor, mode })}
        onHideHoverHelp={() =>
          setHelpState((prev) => (prev.mode === 'hover' ? { descriptor: null, mode: null } : prev))
        }
      />

      {/* Viewport Controls Bar: Pinned Left N-Panel + Horizontal Scrollable Slider + Pinned Assets & Right N-Panel */}
      <div
        aria-label="Viewport Controls Bar"
        className="bg-[#13161a] border-b border-[#242a32] px-2 py-1 flex items-center gap-1.5 flex-nowrap shrink-0 z-25"
      >
        {/* Pinned Left N-Panel Toggle (excluded from slider) */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleToggleLeft}
            title="Toggle Scene & Presets Panel (H)"
            aria-label="Toggle Left Scene Panel"
            className="min-w-[40px] min-h-[38px] max-[640px]:min-w-[44px] max-[640px]:min-h-[44px] grid place-items-center rounded-[var(--radius-btn)] bg-[#181c21] border border-[#2a313a] text-[#c7cdd6] hover:text-white cursor-pointer"
          >
            {leftOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>
        </div>

        {/* Center Horizontal Scrollable Slider: Tool/Orbit · Cam/FPV · Lit PBR..Wire · 3D..Front + Grid */}
        <div
          role="region"
          aria-label="Viewport Controls Slider"
          className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto viewport-slider-track py-0.5"
        >
          {/* Sculpt Tool vs Hand Orbit switch */}
          <div className="flex items-center bg-[#181c21] border border-[#2a313a] rounded-[var(--radius-btn)] p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setInteractionMode('tool')}
              title="Active Tool Mode (Space)"
              className={`min-h-[34px] max-[640px]:min-h-[40px] flex items-center gap-1 px-2.5 rounded-[var(--radius-btn)] text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                interactionMode === 'tool' && !touchOverrideActive
                  ? 'bg-[#222b36] text-[#38bdf8] font-medium'
                  : 'text-[#9aa3af] hover:text-white'
              }`}
            >
              <MousePointer className="w-3.5 h-3.5" />
              <span>Tool</span>
            </button>
            <button
              type="button"
              onClick={() => setInteractionMode('orbit')}
              title="Orbit Navigation Mode (Space)"
              className={`min-h-[34px] max-[640px]:min-h-[40px] flex items-center gap-1 px-2.5 rounded-[var(--radius-btn)] text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                interactionMode === 'orbit' || touchOverrideActive
                  ? 'bg-[#222b36] text-[#f59e0b] font-medium'
                  : 'text-[#9aa3af] hover:text-white'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              <span>{touchOverrideActive ? 'Touch Nav' : 'Orbit'}</span>
            </button>
          </div>

          {/* Camera Navigation Mode: Cam (Orbit) vs FPV Walk */}
          <div className="flex items-center bg-[#181c21] border border-[#2a313a] rounded-[var(--radius-btn)] p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => controllerRef.current?.setNavigationCameraMode('orbit')}
              title="Free 3D Orbit Camera"
              className={`min-h-[34px] max-[640px]:min-h-[40px] flex items-center gap-1 px-2.5 rounded-[var(--radius-btn)] text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                navMode === 'orbit'
                  ? 'bg-[#222b36] text-[#38bdf8] font-medium'
                  : 'text-[#9aa3af] hover:text-white'
              }`}
            >
              <Orbit className="w-3.5 h-3.5" />
              <span>Cam</span>
            </button>
            <button
              type="button"
              onClick={() => controllerRef.current?.setNavigationCameraMode('fpv')}
              title="First-Person Walk Navigation"
              className={`min-h-[34px] max-[640px]:min-h-[40px] flex items-center gap-1 px-2.5 rounded-[var(--radius-btn)] text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                navMode === 'fpv'
                  ? 'bg-[#1c2b28] text-[#34d399] font-medium'
                  : 'text-[#9aa3af] hover:text-white'
              }`}
            >
              <Footprints className="w-3.5 h-3.5" />
              <span>FPV</span>
            </button>
          </div>

          {/* Render Overlay Modes: Lit PBR / Elev / Slope / Contours / Wire */}
          <div className="flex items-center bg-[#181c21] border border-[#2a313a] rounded-[var(--radius-btn)] p-0.5 text-xs shrink-0">
            {(
              [
                { id: 'lit', label: 'Lit PBR' },
                { id: 'elevation', label: 'Elev' },
                { id: 'slope', label: 'Slope' },
                { id: 'contours', label: 'Contours' },
                { id: 'wireframe', label: 'Wire' },
              ] as const
            ).map((ov) => (
              <button
                key={ov.id}
                type="button"
                onClick={() => setOverlay(ov.id)}
                className={`min-h-[34px] max-[640px]:min-h-[40px] px-2.5 rounded-[var(--radius-btn)] whitespace-nowrap shrink-0 cursor-pointer ${
                  overlay === ov.id
                    ? 'bg-[#222b36] text-[#38bdf8] font-medium'
                    : 'text-[#9aa3af] hover:text-white'
                }`}
              >
                {ov.label}
              </button>
            ))}
          </div>

          {/* Camera Presets: 3D / Iso / Top / Front + Chunk Bounds */}
          <div className="flex items-center bg-[#181c21] border border-[#2a313a] rounded-[var(--radius-btn)] p-0.5 text-xs shrink-0">
            <Camera className="w-3.5 h-3.5 text-[#7e8794] mx-1.5 shrink-0" />
            {(
              [
                { id: 'perspective', label: '3D' },
                { id: 'iso', label: 'Iso' },
                { id: 'top', label: 'Top' },
                { id: 'front', label: 'Front' },
              ] as const
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => controllerRef.current?.animateCameraPreset(cam.id)}
                className="min-h-[34px] max-[640px]:min-h-[40px] px-2.5 rounded-[var(--radius-btn)] text-[#9aa3af] hover:text-white hover:bg-[#232830] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {cam.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowChunkBounds((v) => !v)}
              title="Toggle 4×4 Chunk Boundaries"
              aria-label="Toggle 4x4 Chunk Boundaries"
              className={`min-h-[34px] max-[640px]:min-h-[40px] min-w-[34px] grid place-items-center rounded-[var(--radius-btn)] shrink-0 cursor-pointer ${
                showChunkBounds ? 'text-[#38bdf8] bg-[#222b36]' : 'text-[#9aa3af] hover:text-white'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Pinned Right Controls: Assets + Right N-Panel Toggle (excluded from slider) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setGalleryTarget(
                workspace === 'materials' || workspace === 'volumetric'
                  ? { mixerLayerId: activeLayerId ?? unifiedLayers[0]?.id ?? 'mix-grass' }
                  : 'mask'
              );
              setGalleryCategory(
                workspace === 'materials' || workspace === 'volumetric' ? 'textures' : 'brush-masks'
              );
              setGalleryOpen(true);
            }}
            title="Open Shared Asset Gallery"
            className="min-h-[38px] max-[640px]:min-h-[44px] flex items-center gap-1.5 px-2.5 rounded-[var(--radius-btn)] bg-[#181c21] border border-[#2a313a] text-xs text-[#c7cdd6] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Images className="w-3.5 h-3.5 text-[#79d6f0]" />
            <span className="hidden sm:inline">Assets</span>
          </button>

          <button
            type="button"
            onClick={handleToggleRight}
            title="Toggle Inspector Panel (H)"
            aria-label="Toggle Right Inspector"
            className="min-w-[40px] min-h-[38px] max-[640px]:min-w-[44px] max-[640px]:min-h-[44px] grid place-items-center rounded-[var(--radius-btn)] bg-[#181c21] border border-[#2a313a] text-[#c7cdd6] hover:text-white cursor-pointer"
          >
            {rightOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Studio Workspace */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {leftOpen && (
          <LeftScenePanel
            workspace={workspace}
            materialChannel={materialChannel}
            onSelectMaterialChannel={setMaterialChannel}
            scatterKind={scatterKind}
            onSelectScatterKind={setScatterKind}
            brush={brush}
            onApplyBrushPreset={(preset: BrushPresetOption) => {
              setBrush((prev) => ({
                ...prev,
                radius: preset.radius,
                strength: preset.strength,
                falloff: preset.falloff,
              }));
              setStatusBanner(`Applied brush preset: ${preset.label}`);
            }}
            onRequestLoadPreset={handleRequestLoadPreset}
            activeCaveName={caveData.name}
            onOpenNewCave={() => setNewCaveOpen(true)}
            onCloseMobile={() => setLeftOpen(false)}
          />
        )}

        {/* Dominant 3D Viewport */}
        <main className="flex-1 relative min-w-0 min-h-0 bg-[#141a21]">
          <div ref={viewportMountRef} className="w-full h-full" />

          <FpvTouchControls
            visible={navMode === 'fpv'}
            inputMode={preferences.navigationInputMode}
            pointerLocked={pointerLocked}
            isTouchDevice={isTouchDevice}
            edgeShadowOpacity={preferences.fpvEdgeShadowOpacity}
            edgeGlowColor={preferences.fpvEdgeGlowColor}
            edgeGlowOpacity={preferences.fpvEdgeGlowOpacity}
            onMoveStick={(dx, dz) => controllerRef.current?.applyFpvMoveStick(dx, dz)}
            onLookDrag={(dx, dy) => controllerRef.current?.applyFpvLookDelta(dx, dy)}
            onRequestPointerLock={() => controllerRef.current?.requestFpvPointerLock()}
            onExitFpv={() => controllerRef.current?.setNavigationCameraMode('orbit')}
          />

          {statusBanner && (
            <div className="viewport-status-banner absolute left-1/2 -translate-x-1/2 npanel-surface border border-[#2d3642] px-3 py-1.5 rounded-[var(--radius-panel)] text-xs text-[#c7cdd6] z-15 flex items-center gap-2">
              <span className="truncate">{statusBanner}</span>
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                aria-label="Dismiss status message"
                className="text-[#7e8794] hover:text-white cursor-pointer px-1"
              >
                ×
              </button>
            </div>
          )}
        </main>

        {rightOpen && (
          <RightInspector
            workspace={workspace}
            terrainTool={terrainTool}
            materialTool={materialTool}
            volumetricTool={volumetricTool}
            brush={brush}
            onChangeBrush={(patch) => setBrush((prev) => ({ ...prev, ...patch }))}
            onOpenGallery={(cat, target) => {
              setGalleryCategory(cat);
              setGalleryTarget(target);
              setGalleryOpen(true);
            }}
            unifiedLayers={unifiedLayers}
            activeLayerId={activeLayerId}
            draftMixerRecipe={draftMixerRecipe}
            mixerDirty={mixerDirty}
            caveOpeningBlend={caveOpeningBlend}
            onSelectActiveLayer={handleSelectActiveLayer}
            onChangeUnifiedLayer={handleChangeUnifiedLayer}
            onAddUnifiedLayer={handleAddUnifiedLayer}
            onDuplicateUnifiedLayer={handleDuplicateUnifiedLayer}
            onDeleteUnifiedLayer={handleDeleteUnifiedLayer}
            onMoveUnifiedLayer={handleMoveUnifiedLayer}
            onFlattenUnifiedLayers={handleFlattenUnifiedLayers}
            onAttachDisplacementToLayer={handleAttachDisplacementToLayer}
            onPreviewMixerRecipe={handlePreviewMixerRecipe}
            onApplyMixerRecipe={handleApplyMixerRecipe}
            onCancelMixerPreview={handleCancelMixerPreview}
            onChangeCaveOpeningBlend={handleChangeCaveOpeningBlend}
            onBakeCompositeMixer={handleBakeCompositeMixer}
            textureFillOptions={textureFillOptions}
            onChangeTextureFillOptions={(patch) =>
              setTextureFillOptions((prev) => ({ ...prev, ...patch }))
            }
            heightDisplacement={heightDisplacement}
            onChangeHeightDisplacement={(patch) =>
              setHeightDisplacement((prev) => ({ ...prev, ...patch }))
            }
            onBakeHeightDisplacement={handleBakeHeightDisplacement}
            erosion={erosion}
            onChangeErosion={(patch) => setErosion((prev) => ({ ...prev, ...patch }))}
            onRunErosion={handleRunErosion}
            onSeedArch={handleSeedArch}
            onClearVolumetric={handleClearVolumetric}
            volumetricTriangles={diagnostics.volumetricTriangles}
            caveData={caveData}
            onChangeCaveData={(label, next) => {
              doc.commitCaveDataChange(label, next);
              controllerRef.current?.syncCaveVisuals();
              syncAfterDocChange();
            }}
            onOpenNewCaveModal={() => setNewCaveOpen(true)}
            onOpenCaveExportModal={() => setCaveExportOpen(true)}
            paths={pathsList}
            selectedPathId={selectedPathId}
            onSelectPath={setSelectedPathId}
            onUpdatePath={handleUpdatePath}
            onInsertPathPoint={(id, idx) => {
              if (doc.insertSplinePoint(id, idx)) {
                controllerRef.current?.rebuildPathOverlays();
                syncAfterDocChange();
              }
            }}
            onDeletePathPoint={(id, idx) => {
              if (doc.deleteSplinePoint(id, idx)) {
                controllerRef.current?.rebuildPathOverlays();
                syncAfterDocChange();
              }
            }}
            onReversePath={(id) => {
              if (doc.reverseSplinePath(id)) {
                controllerRef.current?.rebuildPathOverlays();
                syncAfterDocChange();
              }
            }}
            onSmoothPath={(id) => {
              if (doc.smoothSplinePath(id)) {
                controllerRef.current?.rebuildPathOverlays();
                syncAfterDocChange();
              }
            }}
            onFinishPath={() => {
              controllerRef.current?.finishActivePath();
              setStatusBanner('Started new spline path');
            }}
            onBakePaths={handleBakePaths}
            onApplyRiverPath={handleApplyRiverPath}
            onRoadLevelCorridor={handleRoadLevelCorridor}
            onGeneratePathMesh={handleGeneratePathMesh}
            onGenerateTunnelSdf={handleGenerateTunnelSdf}
            onGenerateTunnelFormations={handleGenerateTunnelFormations}
            onClearTunnelFormations={handleClearTunnelFormations}
            tunnelFormations={tunnelFormations}
            tunnelWarning={tunnelWarning}
            onDeletePath={handleDeletePath}
            paintPathGuide={paintPathGuide}
            onChangePaintPathGuide={(patch) =>
              setPaintPathGuide((prev) => ({ ...prev, ...patch }))
            }
            volcanicTool={volcanicTool}
            volcanicPins={volcanicPins}
            selectedVolcanicPinId={selectedVolcanicPinId}
            hasVolcanicHoverHit={hoverPoint !== null}
            onSelectVolcanicPin={setSelectedVolcanicPinId}
            onUpdateVolcanicPin={handleUpdateVolcanicPin}
            onDeleteVolcanicPin={handleDeleteVolcanicPin}
            onSnapVolcanicPinToHover={handleSnapVolcanicPinToHover}
            scatterKind={scatterKind}
            onSelectScatterKind={setScatterKind}
            vegetationSystem={vegetationSystem}
            pendingSprayCount={pendingSprayInstances.length}
            pendingSpraySecondsLeft={pendingSpraySecondsLeft}
            activeSpraySourceKind={activeSpraySourceKind}
            onChangeActiveSpraySourceKind={setActiveSpraySourceKind}
            onForceGroupPendingSpray={commitPendingSprayGroup}
            onDiscardPendingSpray={handleDiscardPendingSpray}
            onOpenCardAuthoring={handleOpenCardAuthoring}
            onCreateWholeFieldLayer={handleCreateWholeFieldLayer}
            onSelectActiveVegetationLayer={handleSelectActiveVegetationLayer}
            onSelectActiveVegetationTemplate={handleSelectActiveVegetationTemplate}
            onUpdateVegetationLayer={handleUpdateVegetationLayer}
            onRegenerateVegetationLayer={handleRegenerateVegetationLayer}
            onClearVegetationLayerExclusion={handleClearVegetationLayerExclusion}
            onDuplicateVegetationLayer={handleDuplicateVegetationLayer}
            onDeleteVegetationLayer={handleDeleteVegetationLayer}
            onChangeSprayIdleDelay={handleChangeSprayIdleDelay}
            scatterRules={scatterRules}
            onChangeScatterRules={(patch) => setScatterRules((prev) => ({ ...prev, ...patch }))}
            onRunAutoScatter={handleRunAutoScatter}
            onClearScatter={handleClearScatter}
            scatterCount={diagnostics.scatterCount}
            environment={environment}
            onChangeEnvironment={handleChangeEnvironment}
            isSoftwareGl={diagnostics.isSoftwareGl}
            exportOptions={exportOptions}
            onChangeExportOptions={handleChangeExportOptions}
            terrainHeights={doc.heights}
            onExportGlb={handleExportGlb}
            onExportHeightmap={handleExportHeightmap}
            onImportHeightmapClick={() => heightmapInputRef.current?.click()}
            onExportProject={() => {
              exportProjectEarthFile(doc);
              setExportStatus('Downloaded .earth.json project file.');
            }}
            onOpenPixelSelection={handleOpenPixelSelection}
            exportStatus={exportStatus}
            isFlyout={rightFlyoutActive}
            isPinned={rightPinned}
            onTogglePin={() => setRightPinned((p) => !p)}
            focusedSection={focusedInspectorSection}
            onCloseMobile={() => {
              setRightOpen(false);
              setRightFlyoutActive(false);
            }}
          />
        )}
      </div>

      {/* Bottom Status & Coordinate Bar */}
      <footer className="h-7 npanel-footersurface border-t border-[#282e36] px-3 flex items-center justify-between text-[11px] text-[#8d96a3] tabular-nums shrink-0 z-20">
        <div className="flex items-center gap-4 min-w-0 truncate">
          <span className="truncate">
            {hoverPoint
              ? `X: ${hoverPoint.x.toFixed(1)}m  Y: ${hoverPoint.y.toFixed(2)}m  Z: ${hoverPoint.z.toFixed(1)}m`
              : navMode === 'fpv'
                ? 'Walk Navigation Active'
                : 'Cursor outside terrain'}
          </span>
          {hoverSlopeDeg !== null && (
            <span className="hidden sm:inline shrink-0">Slope: {hoverSlopeDeg.toFixed(1)}°</span>
          )}
        </div>

        <div className="flex items-center gap-4 shrink-0">
          {touchOverrideActive && (
            <span className="text-[#f59e0b]">2-Finger Hand Nav</span>
          )}
          <span className="hidden md:inline">
            Tiles: {diagnostics.residentChunks} (128m × 128m)
          </span>
          <span>History: {doc.undoStack.length} cmds</span>
          <span className="text-[#34d399]">{diagnostics.backend}</span>
        </div>
      </footer>

      <DiagnosticsModal
        open={diagnosticsOpen}
        onClose={() => setDiagnosticsOpen(false)}
        diagnostics={diagnostics}
        undoCount={doc.undoStack.length}
        redoCount={doc.redoStack.length}
      />

      <SettingsModal
        open={settingsOpen}
        preferences={preferences}
        cachedDerivativeCount={diagnostics.cachedDerivativeTextures ?? 0}
        maxDeviceTextureSize={diagnostics.maxTextureSize}
        onChangePreferences={(patch) =>
          setPreferences((prev) => ({ ...prev, ...patch }))
        }
        onRebuildTextureCache={() => controllerRef.current?.recalculateTextureCache()}
        onResetDefaults={() => setPreferences({ ...DEFAULT_PREFERENCES })}
        onClose={() => setSettingsOpen(false)}
      />

      <SampleConfirmModal
        open={pendingPreset !== null}
        preset={pendingPreset}
        presetLabel={pendingPresetLabel}
        onSaveAndLoad={() => {
          exportProjectEarthFile(doc);
          doc.isDirtySave = false;
          setIsDirtySave(false);
          const next = pendingPreset;
          setPendingPreset(null);
          if (next) executeLoadPreset(next);
        }}
        onDiscardAndLoad={() => {
          const next = pendingPreset;
          setPendingPreset(null);
          if (next) executeLoadPreset(next);
        }}
        onCancel={() => setPendingPreset(null)}
      />

      <NewCaveModal
        open={newCaveOpen}
        onConfirm={handleCreateNewCave}
        onCancel={() => setNewCaveOpen(false)}
      />

      <CaveExportModal
        open={caveExportOpen}
        caveData={caveData}
        sdf={doc.sdf}
        onChangeContribution={(patch) => {
          const nextCave: CaveDocumentData = {
            ...structuredClone(doc.caveData),
            displacementDetail: {
              ...doc.caveData.displacementDetail,
              ...patch,
            },
          };
          doc.commitCaveDataChange('Adjust Cave Map Contributions', nextCave);
          controllerRef.current?.syncCaveVisuals();
          setCaveData(nextCave);
        }}
        onClose={() => setCaveExportOpen(false)}
      />

      <TextureSelectionModal
        open={pixelSelectionSource !== null}
        source={pixelSelectionSource}
        onClose={() => setPixelSelectionSource(null)}
      />

      <AssetGalleryModal
        open={galleryOpen}
        initialCategory={galleryCategory}
        selectedAssetId={
          galleryTarget === 'height'
            ? heightDisplacement.assetId
            : galleryTarget === 'mask' || galleryTarget === 'tile'
              ? brush.mask.assetId
              : null
        }
        onSelectAsset={handleSelectGalleryAsset}
        onAddAsNewLayer={handleAddGalleryAssetAsNewLayer}
        onClose={() => setGalleryOpen(false)}
      />

      <VegetationCardAuthoringModal
        open={cardModalOpen}
        template={
          vegetationSystem.templates.find(
            (t) => t.id === (cardModalTemplateId ?? vegetationSystem.activeTemplateId)
          ) ??
          vegetationSystem.templates[0] ??
          null
        }
        onSave={handleSaveCardTemplate}
        onClose={() => setCardModalOpen(false)}
      />

      <ToolHelpCard
        descriptor={helpState.descriptor}
        mode={helpState.mode}
        onClose={() => setHelpState({ descriptor: null, mode: null })}
      />

      {pendingMixerGuard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Unapplied Material Mixer Preview"
          className="fixed inset-0 z-50 bg-black/65 grid place-items-center p-4"
        >
          <div className="w-full max-w-sm npanel-surface border border-[#2d3642] rounded-[var(--radius-panel)] p-4 space-y-3 shadow-2xl">
            <div className="text-sm font-semibold text-white">Unapplied Material Mixer Changes</div>
            <p className="text-xs text-[#9aa3af]">
              You have an unapplied live preview in the Material Mixer for the active layer. Apply the mix or discard the preview before switching?
            </p>
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const g = pendingMixerGuard;
                  setPendingMixerGuard(null);
                  handleApplyMixerRecipe();
                  executeGuardTarget(g);
                }}
                className="flex-1 min-h-[36px] px-3 rounded-[var(--radius-btn)] bg-[#1f4d3f] border border-[#2d7a64] text-xs font-medium text-[#d1fae5] hover:bg-[#25604e] cursor-pointer"
              >
                Apply &amp; Switch
              </button>
              <button
                type="button"
                onClick={() => {
                  const g = pendingMixerGuard;
                  setPendingMixerGuard(null);
                  handleCancelMixerPreview();
                  executeGuardTarget(g);
                }}
                className="flex-1 min-h-[36px] px-3 rounded-[var(--radius-btn)] bg-[#2a2224] border border-[#523438] text-xs text-[#fca5a5] hover:bg-[#3a2a2d] cursor-pointer"
              >
                Discard &amp; Switch
              </button>
              <button
                type="button"
                onClick={() => setPendingMixerGuard(null)}
                className="min-h-[36px] px-3 rounded-[var(--radius-btn)] bg-[#1b2027] border border-[#2c343f] text-xs text-[#c7cdd6] hover:text-white cursor-pointer"
              >
                Stay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
