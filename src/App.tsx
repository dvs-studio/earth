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
import { deriveCaveExportMaps, NewCaveOptions } from './engine/CaveSystem';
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
import { GRID_SIZE, SDF_DIMS, TerrainDocument, WORLD_SIZE } from './engine/TerrainDocument';
import { ActiveToolContext, TerrainViewportController } from './engine/TerrainViewportController';
import { bakeCompositeMixerMaps } from './engine/TextureMixer';
import { TOOL_DESCRIPTORS, ToolDescriptor } from './engine/toolDescriptors';
import { normalizeSceneExportOptions } from './engine/WaterAndExport';
import {
  AppPreferences,
  AssetManifestItem,
  BrushSettings,
  CaveDocumentData,
  DiagnosticsState,
  EnvironmentSettings,
  ErosionSettings,
  HeightDisplacementSettings,
  InteractionMode,
  MaterialChannel,
  MaterialTool,
  NavigationCameraMode,
  PathTool,
  Point3,
  ScatterKind,
  ScatterRuleSettings,
  ScatterTool,
  SceneExportOptions,
  SplinePath,
  TerrainPreset,
  TerrainTool,
  TextureFillOptions,
  TextureMixerLayer,
  ViewOverlay,
  VolumetricTool,
  WorkspaceMode,
} from './engine/types';

type GalleryTarget = 'mask' | 'tile' | 'height' | { mixerLayerId: string };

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
      brush,
      textureFillOptions,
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
      brush,
      textureFillOptions,
      overlay,
      showChunkBounds,
    ]
  );

  const syncAfterDocChange = useCallback(() => {
    setHistoryVersion((v) => v + 1);
    setIsDirtySave(doc.isDirtySave);
    setPathsList([...doc.paths]);
    setEnvironment({ ...doc.environment });
    setExportOptions(structuredClone(doc.exportOptions));
    setProjectName(doc.projectName);
    setMixerLayers(structuredClone(doc.textureMixerLayers));
    setHeightDisplacement(structuredClone(doc.heightDisplacement));
    setCaveData(structuredClone(doc.caveData));
  }, [doc]);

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
        onHoverPoint: (pt, slope) => {
          setHoverPoint(pt);
          setHoverSlopeDeg(slope);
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
            controllerRef.current.rebuildPathOverlays();
            controllerRef.current.syncEnvironment();
            controllerRef.current.syncMixerVisuals(doc.textureMixerLayers, doc.heightDisplacement);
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
    doc.textureMixerLayers = structuredClone(mixerLayers);
    doc.heightDisplacement = structuredClone(heightDisplacement);
    controllerRef.current?.syncMixerVisuals(mixerLayers, heightDisplacement);
  }, [doc, mixerLayers, heightDisplacement]);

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
    controllerRef.current?.rebuildPathOverlays();
    syncAfterDocChange();
    setStatusBanner(`Undid: ${res.label}`);
  }, [doc, syncAfterDocChange]);

  const handleRedo = useCallback(() => {
    const res = doc.redo();
    if (!res) return;
    controllerRef.current?.rebuildTiles(res.affectedTiles);
    controllerRef.current?.rebuildVolumetricMesh();
    controllerRef.current?.rebuildScatterInstances();
    controllerRef.current?.rebuildPathOverlays();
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
    controllerRef.current?.rebuildPathOverlays();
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
      setStatusBanner('Baked surface paths into terrain heightfield & material weights');
    }
  };

  const handleGeneratePathMesh = (id: string) => {
    if (controllerRef.current?.generateStandalonePathMesh(id)) {
      setStatusBanner('Generated standalone path mesh (exportable in GLB)');
    }
  };

  const handleGenerateTunnelSdf = (id?: string) => {
    const rep = doc.generateCaveTunnelSdf(id);
    if (rep.modifiedVoxels > 0) {
      controllerRef.current?.rebuildVolumetricMesh();
      syncAfterDocChange();
      if (rep.selfIntersectionCount > 0) {
        setTunnelWarning(
          `Warning: ${rep.selfIntersectionCount} overlapping tunnel bend segment(s) detected; SDF carved using unioned clearance.`
        );
      } else {
        setTunnelWarning(null);
      }
      setStatusBanner(
        `Carved SDF cave tunnel (${rep.modifiedVoxels.toLocaleString()} voxels across ${rep.touchedChunkKeys.length} chunks)`
      );
    }
  };

  const handleUpdatePath = (id: string, patch: Partial<Omit<SplinePath, 'id'>>) => {
    if (doc.updateSplinePath(id, patch, true)) {
      controllerRef.current?.rebuildPathOverlays();
      syncAfterDocChange();
    }
  };

  const handleDeletePath = (id: string) => {
    const before = structuredClone(doc.paths);
    doc.paths = doc.paths.filter((p) => p.id !== id);
    doc.pushCommand({
      id: `cmd-${Date.now()}`,
      label: 'Delete Spline Path',
      timestamp: Date.now(),
      beforePaths: before,
      afterPaths: structuredClone(doc.paths),
    });
    controllerRef.current?.rebuildPathOverlays();
    syncAfterDocChange();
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

  const handleChangeMixerLayer = (id: string, patch: Partial<TextureMixerLayer>) => {
    const next = mixerLayers.map((l) => (l.id === id ? { ...l, ...patch } : l));
    doc.commitMixerLayersChange('Edit Texture Mixer Layer', next);
    setMixerLayers(next);
    setIsDirtySave(true);
  };

  const handleMoveMixerLayer = (id: string, dir: -1 | 1) => {
    const idx = mixerLayers.findIndex((l) => l.id === id);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= mixerLayers.length) return;
    const copy = structuredClone(mixerLayers);
    const [removed] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, removed);
    doc.commitMixerLayersChange('Reorder Texture Mixer Layers', copy);
    setMixerLayers(copy);
    setIsDirtySave(true);
  };

  const handleRandomizeMixerSeed = (id: string) => {
    const next = mixerLayers.map((l) =>
      l.id === id && !l.seedLocked ? { ...l, seed: Math.floor(Math.random() * 99999) + 1 } : l
    );
    doc.commitMixerLayersChange('Randomise Texture Mixer Seed', next);
    setMixerLayers(next);
    setIsDirtySave(true);
  };

  const handleAddMixerLayer = () => {
    const newLayer: TextureMixerLayer = {
      id: `mix-${Date.now()}`,
      name: `Custom Layer ${mixerLayers.length + 1}`,
      enabled: true,
      solo: false,
      locked: false,
      materialId: 'alpine-rock',
      worldScale: 0.08,
      triplanarSharpness: 4.0,
      opacity: 0.85,
      maskSource: 'weight-channel',
      weightChannel: (mixerLayers.length % 4) as MaterialChannel,
      blendMode: 'normal',
      heightInfluence: 0.4,
      randomAmount: 0.25,
      offsetX: 0,
      offsetY: 0,
      rotationDeg: 0,
      scaleVar: 0.15,
      colorVar: 0.1,
      seed: Math.floor(Math.random() * 9000) + 100,
      seedLocked: false,
    };
    const next = [...mixerLayers, newLayer];
    doc.commitMixerLayersChange('Add Texture Mixer Layer', next);
    setMixerLayers(next);
    setIsDirtySave(true);
  };

  const handleDuplicateMixerLayer = (id: string) => {
    const src = mixerLayers.find((l) => l.id === id);
    if (!src) return;
    const dup: TextureMixerLayer = {
      ...structuredClone(src),
      id: `mix-${Date.now()}`,
      name: `${src.name} Copy`,
      locked: false,
    };
    const next = [...mixerLayers, dup];
    doc.commitMixerLayersChange('Duplicate Texture Mixer Layer', next);
    setMixerLayers(next);
    setIsDirtySave(true);
  };

  const handleDeleteMixerLayer = (id: string) => {
    const target = mixerLayers.find((l) => l.id === id);
    if (!target || target.locked || mixerLayers.length <= 1) return;
    const next = mixerLayers.filter((l) => l.id !== id);
    doc.commitMixerLayersChange(`Delete Layer (${target.name})`, next);
    setMixerLayers(next);
    setIsDirtySave(true);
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

  const handleFlattenMixerStack = () => {
    const base = structuredClone(mixerLayers[0]);
    if (!base) return;
    base.name = 'Flattened Composite Base';
    base.enabled = true;
    base.solo = false;
    base.locked = false;
    const next = [base];
    doc.commitMixerLayersChange('Flatten Texture Mixer Stack', next);
    setMixerLayers(next);
    setStatusBanner('Flattened Texture Mixer stack (Ctrl+Z to undo)');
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
      const targetLayerId =
        typeof galleryTarget === 'object'
          ? galleryTarget.mixerLayerId
          : mixerLayers[materialChannel]?.id;
      if (targetLayerId) {
        handleChangeMixerLayer(targetLayerId, {
          materialId: materialSlug,
          name: item.name.replace(/\b\w/g, (c) => c.toUpperCase()),
          enabled: true,
        });
      }
      setStatusBanner(`Assigned ${item.name} PBR pack to Texture Mixer layer`);
    } else if (item.category === 'height-maps') {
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
    const newLayer: TextureMixerLayer = {
      id: `mix-${Date.now()}`,
      name: item.name.replace(/\b\w/g, (c) => c.toUpperCase()),
      enabled: true,
      solo: false,
      locked: false,
      materialId: materialSlug,
      worldScale: 0.08,
      triplanarSharpness: 4.0,
      opacity: 0.9,
      maskSource: 'weight-channel',
      weightChannel: materialChannel,
      blendMode: 'normal',
      heightInfluence: 0.4,
      randomAmount: 0.25,
      offsetX: 0,
      offsetY: 0,
      rotationDeg: 0,
      scaleVar: 0.15,
      colorVar: 0.1,
      seed: Math.floor(Math.random() * 9000) + 100,
      seedLocked: false,
    };
    const next = [...mixerLayers, newLayer];
    doc.commitMixerLayersChange(`Add ${newLayer.name} Layer`, next);
    setMixerLayers(next);
    setStatusBanner(`Added ${item.name} as a new Texture Mixer layer`);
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
      controllerRef.current?.rebuildPathOverlays();
      controllerRef.current?.syncEnvironment();
      controllerRef.current?.syncPerimeterPreview();
      controllerRef.current?.syncMixerVisuals(doc.textureMixerLayers, doc.heightDisplacement);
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
        onSelectWorkspace={setWorkspace}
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
        onSelectMaterialTool={setMaterialTool}
        materialChannel={materialChannel}
        volumetricTool={volumetricTool}
        onSelectVolumetricTool={setVolumetricTool}
        pathTool={pathTool}
        onSelectPathTool={setPathTool}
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
                workspace === 'materials'
                  ? { mixerLayerId: mixerLayers[materialChannel]?.id ?? 'mix-grass' }
                  : 'mask'
              );
              setGalleryCategory(workspace === 'materials' ? 'textures' : 'brush-masks');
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
            brush={brush}
            onChangeBrush={(patch) => setBrush((prev) => ({ ...prev, ...patch }))}
            onOpenGallery={(cat, target) => {
              setGalleryCategory(cat);
              setGalleryTarget(target);
              setGalleryOpen(true);
            }}
            mixerLayers={mixerLayers}
            onChangeMixerLayer={handleChangeMixerLayer}
            onMoveMixerLayer={handleMoveMixerLayer}
            onRandomizeMixerSeed={handleRandomizeMixerSeed}
            onAddMixerLayer={handleAddMixerLayer}
            onDuplicateMixerLayer={handleDuplicateMixerLayer}
            onDeleteMixerLayer={handleDeleteMixerLayer}
            onBakeCompositeMixer={handleBakeCompositeMixer}
            onFlattenMixerStack={handleFlattenMixerStack}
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
            onGeneratePathMesh={handleGeneratePathMesh}
            onGenerateTunnelSdf={handleGenerateTunnelSdf}
            tunnelWarning={tunnelWarning}
            onDeletePath={handleDeletePath}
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

      <ToolHelpCard
        descriptor={helpState.descriptor}
        mode={helpState.mode}
        onClose={() => setHelpState({ descriptor: null, mode: null })}
      />
    </div>
  );
}

export default App;
