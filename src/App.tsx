import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Grid,
  Hand,
  Images,
  MousePointer,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import { AssetCategory, AssetGalleryModal } from './components/AssetGalleryModal';
import { DiagnosticsModal } from './components/DiagnosticsModal';
import { LeftScenePanel } from './components/LeftScenePanel';
import { LeftToolShelf } from './components/LeftToolShelf';
import { RightInspector } from './components/RightInspector';
import { ToolHelpCard } from './components/ToolHelpCard';
import { TopBar } from './components/TopBar';
import {
  exportHeightmapPng,
  exportProjectEarthFile,
  exportSceneAsGlb,
  importHeightmapImage,
  loadAutosave,
  saveAutosave,
} from './engine/persistence';
import { GRID_SIZE, TerrainDocument, WORLD_SIZE } from './engine/TerrainDocument';
import { ActiveToolContext, TerrainViewportController } from './engine/TerrainViewportController';
import { ToolDescriptor } from './engine/toolDescriptors';
import {
  AssetManifestItem,
  BrushSettings,
  DiagnosticsState,
  EnvironmentSettings,
  ErosionSettings,
  HeightDisplacementSettings,
  InteractionMode,
  MaterialChannel,
  MaterialTool,
  PathTool,
  Point3,
  ScatterKind,
  ScatterRuleSettings,
  ScatterTool,
  SplinePath,
  TerrainPreset,
  TerrainTool,
  TextureMixerLayer,
  ViewOverlay,
  VolumetricTool,
  WorkspaceMode,
} from './engine/types';

type GalleryTarget = 'mask' | 'tile' | 'height' | { mixerLayerId: string };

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

  const [projectName, setProjectName] = useState(doc.projectName);
  const [isDirtySave, setIsDirtySave] = useState(false);
  const [lastSavedLabel, setLastSavedLabel] = useState('Autosaved');
  const [workspace, setWorkspace] = useState<WorkspaceMode>('terrain');
  const [interactionMode, setInteractionMode] = useState<InteractionMode>('tool');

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
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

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

  const [mixerLayers, setMixerLayers] = useState<TextureMixerLayer[]>(() =>
    structuredClone(doc.textureMixerLayers)
  );
  const [heightDisplacement, setHeightDisplacement] = useState<HeightDisplacementSettings>(() =>
    structuredClone(doc.heightDisplacement)
  );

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
      overlay,
      showChunkBounds,
    ]
  );

  const syncAfterDocChange = useCallback(() => {
    setHistoryVersion((v) => v + 1);
    setIsDirtySave(doc.isDirtySave);
    setPathsList([...doc.paths]);
    setEnvironment({ ...doc.environment });
    setProjectName(doc.projectName);
    setMixerLayers(structuredClone(doc.textureMixerLayers));
    setHeightDisplacement(structuredClone(doc.heightDisplacement));
  }, [doc]);

  useEffect(() => {
    const mount = viewportMountRef.current;
    if (!mount) return;

    const ctrl = new TerrainViewportController(mount, doc, buildToolContext(), {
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
    });
    controllerRef.current = ctrl;

    loadAutosave().then((saved) => {
      if (saved) {
        try {
          doc.loadManifest(saved);
          ctrl.rebuildAllTiles();
          ctrl.rebuildVolumetricMesh();
          ctrl.rebuildScatterInstances();
          ctrl.rebuildPathOverlays();
          ctrl.syncEnvironment();
          ctrl.syncMixerVisuals(doc.textureMixerLayers, doc.heightDisplacement);
          syncAfterDocChange();
          setLastSavedLabel('Restored autosave');
        } catch {
          // Ignore incompatible stale autosave
        }
      }
    });

    return () => {
      ctrl.dispose();
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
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
      } else if (e.key.toLowerCase() === 'h') {
        setLeftOpen((prev) => {
          const next = !prev;
          setRightOpen(next);
          return next;
        });
      } else if (e.key === ' ') {
        e.preventDefault();
        setInteractionMode((m) => (m === 'tool' ? 'orbit' : 'tool'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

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
      return next;
    });
  };

  const handleApplyPreset = (preset: TerrainPreset) => {
    const dirty = doc.applyPreset(preset);
    controllerRef.current?.rebuildTiles(dirty);
    controllerRef.current?.rebuildVolumetricMesh();
    controllerRef.current?.rebuildScatterInstances();
    controllerRef.current?.rebuildPathOverlays();
    controllerRef.current?.syncEnvironment();
    syncAfterDocChange();
    setStatusBanner(`Loaded ${preset} terrain preset`);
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

  const handleBakePaths = () => {
    const dirty = doc.bakePathsToTerrain();
    if (dirty.length > 0) {
      controllerRef.current?.rebuildTiles(dirty);
      controllerRef.current?.rebuildPathOverlays();
      controllerRef.current?.rebuildScatterInstances();
      syncAfterDocChange();
      setStatusBanner('Baked spline paths into heightfield & material weights');
    }
  };

  const handleUpdatePath = (
    id: string,
    patch: Partial<Pick<SplinePath, 'width' | 'shoulderWidth' | 'depthOffset'>>
  ) => {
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

  const handleChangeMixerLayer = (id: string, patch: Partial<TextureMixerLayer>) => {
    setMixerLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
    doc.isDirtySave = true;
    setIsDirtySave(true);
  };

  const handleMoveMixerLayer = (id: string, dir: -1 | 1) => {
    setMixerLayers((prev) => {
      const idx = prev.findIndex((l) => l.id === id);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [removed] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, removed);
      return copy;
    });
    doc.isDirtySave = true;
    setIsDirtySave(true);
  };

  const handleRandomizeMixerSeed = (id: string) => {
    setMixerLayers((prev) =>
      prev.map((l) =>
        l.id === id && !l.seedLocked ? { ...l, seed: Math.floor(Math.random() * 99999) + 1 } : l
      )
    );
    doc.isDirtySave = true;
    setIsDirtySave(true);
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
      setStatusBanner(`Assigned ${item.name} PBR pack to Texture Mixer`);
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

  const handleExportGlb = async (binary: boolean) => {
    const root = controllerRef.current?.getExportSceneRoot();
    if (!root) return;
    setExportStatus('Preparing glTF 2.0 export...');
    try {
      await exportSceneAsGlb(root, doc.projectName, binary);
      setExportStatus(`Exported ${binary ? 'GLB' : 'glTF'} successfully.`);
    } catch (err) {
      setExportStatus(`Export failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  };

  const handleExportHeightmap = () => {
    try {
      const { minY, maxY } = exportHeightmapPng(doc);
      setExportStatus(`Exported ${GRID_SIZE}×${GRID_SIZE} 16-bit PNG (${minY.toFixed(1)}m..${maxY.toFixed(1)}m) + metadata.`);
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

  return (
    <div className="h-[100dvh] w-screen flex flex-col bg-[#111315] text-[#e6e8eb] overflow-hidden">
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
        onToggleDiagnostics={() => setDiagnosticsOpen((o) => !o)}
      />

      {/* Horizontal Contextual Tool Shelf immediately below TopBar */}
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
        onShowToolHelp={(descriptor, mode) => setHelpState({ descriptor, mode })}
        onHideHoverHelp={() =>
          setHelpState((prev) => (prev.mode === 'hover' ? { descriptor: null, mode: null } : prev))
        }
      />

      {/* Non-overlapping Docked Viewport Control Strip (DBG-0002 structural fix) */}
      <div
        aria-label="Viewport Controls Bar"
        className="bg-[#13161a] border-b border-[#242a32] px-2 py-1 flex flex-wrap items-center justify-between gap-1.5 shrink-0 z-25"
      >
        {/* Left Zone: Scene panel trigger + Tool/Orbit switch */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleLeft}
            title="Toggle Scene & Presets Panel (H)"
            aria-label="Toggle Left Scene Panel"
            className="min-w-[40px] min-h-[38px] max-[640px]:min-w-[44px] max-[640px]:min-h-[44px] grid place-items-center rounded bg-[#181c21] border border-[#2a313a] text-[#c7cdd6] hover:text-white cursor-pointer"
          >
            {leftOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>

          <div className="flex items-center bg-[#181c21] border border-[#2a313a] rounded p-0.5">
            <button
              type="button"
              onClick={() => setInteractionMode('tool')}
              title="Active Tool Mode (Space)"
              className={`min-h-[34px] max-[640px]:min-h-[40px] flex items-center gap-1 px-2.5 rounded text-xs cursor-pointer ${
                interactionMode === 'tool'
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
              className={`min-h-[34px] max-[640px]:min-h-[40px] flex items-center gap-1 px-2.5 rounded text-xs cursor-pointer ${
                interactionMode === 'orbit'
                  ? 'bg-[#222b36] text-[#f59e0b] font-medium'
                  : 'text-[#9aa3af] hover:text-white'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              <span>Orbit</span>
            </button>
          </div>
        </div>

        {/* Center Zone: Overlay Modes + Camera Presets (including Iso) + Gallery shortcut */}
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
          <div className="flex items-center bg-[#181c21] border border-[#2a313a] rounded p-0.5 text-xs shrink-0">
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
                className={`min-h-[34px] max-[640px]:min-h-[40px] px-2 rounded whitespace-nowrap cursor-pointer ${
                  overlay === ov.id
                    ? 'bg-[#222b36] text-[#38bdf8] font-medium'
                    : 'text-[#9aa3af] hover:text-white'
                }`}
              >
                {ov.label}
              </button>
            ))}
          </div>

          <div className="flex items-center bg-[#181c21] border border-[#2a313a] rounded p-0.5 text-xs shrink-0">
            <Camera className="w-3.5 h-3.5 text-[#7e8794] mx-1.5 shrink-0 hidden sm:block" />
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
                className="min-h-[34px] max-[640px]:min-h-[40px] px-2 rounded text-[#9aa3af] hover:text-white hover:bg-[#232830] whitespace-nowrap cursor-pointer"
              >
                {cam.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowChunkBounds((v) => !v)}
              title="Toggle 4×4 Chunk Boundaries"
              aria-label="Toggle 4x4 Chunk Boundaries"
              className={`min-h-[34px] max-[640px]:min-h-[40px] min-w-[34px] grid place-items-center rounded cursor-pointer ${
                showChunkBounds ? 'text-[#38bdf8] bg-[#222b36]' : 'text-[#9aa3af] hover:text-white'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right Zone: Asset Library trigger + Inspector trigger */}
        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          <button
            type="button"
            onClick={() => {
              setGalleryTarget(workspace === 'materials' ? { mixerLayerId: mixerLayers[materialChannel]?.id ?? 'mix-grass' } : 'mask');
              setGalleryCategory(workspace === 'materials' ? 'textures' : 'brush-masks');
              setGalleryOpen(true);
            }}
            title="Open Shared Asset Gallery"
            className="min-h-[38px] max-[640px]:min-h-[44px] flex items-center gap-1.5 px-2.5 rounded bg-[#181c21] border border-[#2a313a] text-xs text-[#c7cdd6] hover:text-white cursor-pointer"
          >
            <Images className="w-3.5 h-3.5 text-[#79d6f0]" />
            <span className="hidden sm:inline">Assets</span>
          </button>

          <button
            type="button"
            onClick={handleToggleRight}
            title="Toggle Inspector Panel (H)"
            aria-label="Toggle Right Inspector"
            className="min-w-[40px] min-h-[38px] max-[640px]:min-w-[44px] max-[640px]:min-h-[44px] grid place-items-center rounded bg-[#181c21] border border-[#2a313a] text-[#c7cdd6] hover:text-white cursor-pointer"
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
            onApplyPreset={handleApplyPreset}
            onCloseMobile={() => setLeftOpen(false)}
          />
        )}

        {/* Dominant 3D Viewport */}
        <main className="flex-1 relative min-w-0 min-h-0 bg-[#141a21]">
          <div ref={viewportMountRef} className="w-full h-full" />

          {/* Transient Bottom-Center Feedback Banner (clear of all buttons) */}
          {statusBanner && (
            <div className="viewport-status-banner absolute left-1/2 -translate-x-1/2 bg-[#16191d]/95 border border-[#2d3642] px-3 py-1.5 rounded text-xs text-[#c7cdd6] z-15 flex items-center gap-2">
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
            paths={pathsList}
            selectedPathId={selectedPathId}
            onSelectPath={setSelectedPathId}
            onUpdatePath={handleUpdatePath}
            onFinishPath={() => {
              controllerRef.current?.finishActivePath();
              setStatusBanner('Started new spline path');
            }}
            onBakePaths={handleBakePaths}
            onDeletePath={handleDeletePath}
            scatterRules={scatterRules}
            onChangeScatterRules={(patch) => setScatterRules((prev) => ({ ...prev, ...patch }))}
            onRunAutoScatter={handleRunAutoScatter}
            onClearScatter={handleClearScatter}
            scatterCount={diagnostics.scatterCount}
            environment={environment}
            onChangeEnvironment={handleChangeEnvironment}
            onExportGlb={handleExportGlb}
            onExportHeightmap={handleExportHeightmap}
            onImportHeightmapClick={() => heightmapInputRef.current?.click()}
            onExportProject={() => {
              exportProjectEarthFile(doc);
              setExportStatus('Downloaded .earth.json project file.');
            }}
            exportStatus={exportStatus}
            onCloseMobile={() => setRightOpen(false)}
          />
        )}
      </div>

      {/* Bottom Telemetry & Coordinate Status Bar */}
      <footer className="h-7 bg-[#14171b] border-t border-[#282e36] px-3 flex items-center justify-between text-[11px] text-[#8d96a3] tabular-nums shrink-0 z-20">
        <div className="flex items-center gap-4 min-w-0 truncate">
          <span className="truncate">
            {hoverPoint
              ? `X: ${hoverPoint.x.toFixed(1)}m  Y: ${hoverPoint.y.toFixed(2)}m  Z: ${hoverPoint.z.toFixed(1)}m`
              : 'Cursor outside terrain'}
          </span>
          {hoverSlopeDeg !== null && (
            <span className="hidden sm:inline shrink-0">Slope: {hoverSlopeDeg.toFixed(1)}°</span>
          )}
        </div>

        <div className="flex items-center gap-4 shrink-0">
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
