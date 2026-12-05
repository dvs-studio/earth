import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Grid,
  Hand,
  MousePointer,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import { DiagnosticsModal } from './components/DiagnosticsModal';
import { LeftToolShelf } from './components/LeftToolShelf';
import { RightInspector } from './components/RightInspector';
import { TopBar } from './components/TopBar';
import { loadGrayscaleAsset } from './engine/assetLibrary';
import type { LibraryAsset } from './engine/assetLibrary';
import {
  exportHeightmap16BitPng,
  exportHeightmapPng,
  exportProjectEarthFile,
  exportSceneAsGlb,
  importHeightmapImage,
  loadAutosave,
  saveAutosave,
} from './engine/persistence';
import { GRID_SIZE, TerrainDocument, WORLD_SIZE } from './engine/TerrainDocument';
import { ActiveToolContext, TerrainViewportController } from './engine/TerrainViewportController';
import {
  BrushSettings,
  DiagnosticsState,
  EnvironmentSettings,
  ErosionSettings,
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
  ViewOverlay,
  VolumetricTool,
  WorkspaceMode,
} from './engine/types';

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
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true
  );
  const [rightOpen, setRightOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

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
    maskEnabled: false,
    maskMode: 'stamp',
    maskId: '',
    maskName: 'Radial default',
    maskWidth: 0,
    maskHeight: 0,
    maskRepeat: 3,
    maskRotation: 0,
    maskInvert: false,
    terrainMaskEnabled: false,
    slopeMinDeg: 0,
    slopeMaxDeg: 80,
    maskHeightMin: -20,
    maskHeightMax: 60,
    surfaceTextureUrl: null,
    surfaceTextureName: 'None',
    surfaceTextureEnabled: false,
    textureScale: 0.08,
    heightTextureUrl: null,
    heightTextureName: 'None',
    heightTextureWidth: 0,
    heightTextureHeight: 0,
    heightTextureEnabled: false,
    displacementEnabled: false,
    displacementScale: 3,
    bumpStrength: 0,
  });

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
  }, [doc]);

  // Mount Three.js Viewport once + attempt IndexedDB autosave restore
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
      onActivePathUpdated: (id) => {
        setSelectedPathId(id);
        setPathsList([...doc.paths]);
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

  // Push tool context updates to controller without tearing down WebGL
  useEffect(() => {
    controllerRef.current?.updateToolContext(buildToolContext());
  }, [buildToolContext]);

  // Trigger resize when side panels collapse/expand
  useEffect(() => {
    const timer = window.setTimeout(() => {
      controllerRef.current?.resize();
    }, 30);
    return () => clearTimeout(timer);
  }, [leftOpen, rightOpen]);

  // Debounced IndexedDB autosave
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

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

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
    controllerRef.current?.selectActivePath(null);
    const dirty = doc.bakePathsToTerrain();
    if (dirty.length > 0) {
      controllerRef.current?.rebuildTiles(dirty);
      controllerRef.current?.rebuildPathOverlays();
      controllerRef.current?.rebuildScatterInstances();
      syncAfterDocChange();
      setStatusBanner('Baked spline paths into heightfield & material weights');
    }
  };

  const handleSelectPath = (id: string) => {
    setSelectedPathId(id);
    controllerRef.current?.selectActivePath(id);
  };

  const handleUpdatePath = (id: string, patch: Partial<SplinePath>) => {
    controllerRef.current?.selectActivePath(id);
    const path = doc.paths.find((item) => item.id === id);
    if (!path) return;
    const before = structuredClone(doc.paths);
    Object.assign(path, patch);
    doc.pushCommand({
      id: `cmd-${Date.now()}`, label: 'Adjust Spline Path', timestamp: Date.now(),
      beforePaths: before, afterPaths: structuredClone(doc.paths),
    });
    controllerRef.current?.rebuildPathOverlays();
    syncAfterDocChange();
  };

  const handleDeletePath = (id: string) => {
    controllerRef.current?.selectActivePath(null);
    const before = structuredClone(doc.paths);
    doc.paths = doc.paths.filter((p) => p.id !== id);
    if (selectedPathId === id) {
      setSelectedPathId(null);
      controllerRef.current?.selectActivePath(null);
    }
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
      setExportStatus(`Exported ${GRID_SIZE}×${GRID_SIZE} heightmap (${minY.toFixed(1)}m..${maxY.toFixed(1)}m) + metadata.`);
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

  const handleSelectLibraryAsset = async (asset: LibraryAsset) => {
    try {
      if (asset.kind === 'brush-mask' || asset.kind === 'brush-tile') {
        const loaded = await loadGrayscaleAsset(asset.url);
        setBrush((prev) => ({
          ...prev,
          maskEnabled: true,
          maskMode: asset.kind === 'brush-tile' ? 'tile' : 'stamp',
          maskId: asset.id,
          maskName: asset.name,
          maskData: loaded.data,
          maskWidth: loaded.width,
          maskHeight: loaded.height,
        }));
        setStatusBanner(`${asset.name} applied as ${asset.kind === 'brush-tile' ? 'brush tile' : 'alpha mask'}`);
      } else if (asset.kind === 'texture') {
        setBrush((prev) => ({
          ...prev,
          surfaceTextureUrl: asset.url,
          surfaceTextureName: asset.name,
          surfaceTextureEnabled: true,
        }));
        setStatusBanner(`${asset.name} assigned to the active PBR material layer`);
      } else {
        const loaded = await loadGrayscaleAsset(asset.url);
        setBrush((prev) => ({
          ...prev,
          heightTextureUrl: asset.url,
          heightTextureName: asset.name,
          heightTextureData: loaded.data,
          heightTextureWidth: loaded.width,
          heightTextureHeight: loaded.height,
          heightTextureEnabled: true,
          displacementEnabled: true,
        }));
        setStatusBanner(`${asset.name} loaded for displacement and bump preview`);
      }
    } catch (error) {
      setStatusBanner(error instanceof Error ? error.message : 'Could not load selected asset');
    }
  };

  const handleExportHeightmap16Bit = async () => {
    try {
      await exportHeightmap16BitPng(doc);
      setExportStatus('Downloaded 16-bit PNG heightmap and metadata sidecar.');
    } catch (error) {
      setExportStatus(error instanceof Error ? error.message : '16-bit heightmap export failed');
    }
  };

  const handleBakeTextureDisplacement = () => {
    if (!brush.heightTextureData || brush.heightTextureWidth < 2 || brush.heightTextureHeight < 2) {
      setStatusBanner('Choose a height map before baking displacement');
      return;
    }
    try {
      const dirty = doc.applyHeightDisplacementMap(
        brush.heightTextureData,
        brush.heightTextureWidth,
        brush.heightTextureHeight,
        brush.displacementScale
      );
      controllerRef.current?.rebuildTiles(dirty);
      syncAfterDocChange();
      setStatusBanner(`Baked height displacement into ${dirty.length} terrain chunks · undo is available`);
    } catch (error) {
      setStatusBanner(error instanceof Error ? error.message : 'Displacement bake failed');
    }
  };

  const undoLabel = doc.undoStack[doc.undoStack.length - 1]?.label;
  const redoLabel = doc.redoStack[doc.redoStack.length - 1]?.label;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#111315] text-[#e6e8eb] overflow-hidden">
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

      {/* Context-sensitive horizontal tools shelf sits immediately below the application bar. */}
      {leftOpen && (
        <LeftToolShelf
          workspace={workspace}
          terrainTool={terrainTool}
          onSelectTerrainTool={setTerrainTool}
          materialTool={materialTool}
          onSelectMaterialTool={setMaterialTool}
          materialChannel={materialChannel}
          onSelectMaterialChannel={setMaterialChannel}
          volumetricTool={volumetricTool}
          onSelectVolumetricTool={setVolumetricTool}
          pathTool={pathTool}
          onSelectPathTool={setPathTool}
          scatterTool={scatterTool}
          onSelectScatterTool={setScatterTool}
          scatterKind={scatterKind}
          onSelectScatterKind={setScatterKind}
          onApplyPreset={handleApplyPreset}
          onApplyAutoBiome={handleApplyAutoBiome}
          onFillMaterial={handleFillMaterial}
        />
      )}

      {/* Main Studio Workspace */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* Dominant 3D Viewport */}
        <main className="flex-1 relative min-w-0 min-h-0 bg-[#141a21]">
          <div ref={viewportMountRef} className="w-full h-full" />

          {/* Top-Left Viewport Panel Toggle & Interaction Mode */}
          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 z-10">
            <button
              type="button"
              onClick={() => setLeftOpen((o) => !o)}
              title="Toggle Tool Shelf (H)"
              aria-label="Toggle Left Tool Shelf"
              className="p-1.5 rounded bg-[#16191d]/95 border border-[#2a313a] text-[#c7cdd6] hover:text-white cursor-pointer"
            >
              {leftOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
            </button>

            <div className="flex items-center bg-[#16191d]/95 border border-[#2a313a] rounded p-0.5">
              <button
                type="button"
                onClick={() => setInteractionMode('tool')}
                title="Active Tool Mode (Space)"
                className={`flex items-center gap-1 px-2 py-1 rounded text-xs cursor-pointer ${
                  interactionMode === 'tool'
                    ? 'bg-[#222b36] text-[#38bdf8]'
                    : 'text-[#9aa3af] hover:text-white'
                }`}
              >
                <MousePointer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Tool</span>
              </button>
              <button
                type="button"
                onClick={() => setInteractionMode('orbit')}
                title="Orbit Navigation Mode (Space)"
                className={`flex items-center gap-1 px-2 py-1 rounded text-xs cursor-pointer ${
                  interactionMode === 'orbit'
                    ? 'bg-[#222b36] text-[#f59e0b]'
                    : 'text-[#9aa3af] hover:text-white'
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Orbit</span>
              </button>
            </div>
          </div>

          {/* Top-Center Compact Viewport Overlay & Camera Strip */}
          <div className="absolute top-2.5 left-1/2 -translate-x-1/2 hidden md:flex items-center gap-2 z-10">
            <div className="flex items-center bg-[#16191d]/95 border border-[#2a313a] rounded p-0.5 text-xs">
              {(
                [
                  { id: 'lit', label: 'Lit PBR' },
                  { id: 'elevation', label: 'Elevation' },
                  { id: 'slope', label: 'Slope' },
                  { id: 'contours', label: 'Contours' },
                  { id: 'wireframe', label: 'Wire' },
                ] as const
              ).map((ov) => (
                <button
                  key={ov.id}
                  type="button"
                  onClick={() => setOverlay(ov.id)}
                  className={`px-2.5 py-1 rounded cursor-pointer ${
                    overlay === ov.id
                      ? 'bg-[#222b36] text-[#38bdf8] font-medium'
                      : 'text-[#9aa3af] hover:text-white'
                  }`}
                >
                  {ov.label}
                </button>
              ))}
            </div>

            <div className="flex items-center bg-[#16191d]/95 border border-[#2a313a] rounded p-0.5 text-xs">
              <Camera className="w-3.5 h-3.5 text-[#7e8794] mx-1.5" />
              {(
                [
                  { id: 'perspective', label: '3D' },
                  { id: 'top', label: 'Top' },
                  { id: 'front', label: 'Front' },
                  { id: 'isometric', label: 'Iso' },
                ] as const
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => controllerRef.current?.animateCameraPreset(cam.id)}
                  className="px-2 py-1 rounded text-[#9aa3af] hover:text-white hover:bg-[#232830] cursor-pointer"
                >
                  {cam.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowChunkBounds((v) => !v)}
                title="Toggle 4×4 Chunk Boundaries"
                className={`px-2 py-1 rounded flex items-center gap-1 cursor-pointer ${
                  showChunkBounds ? 'text-[#38bdf8] bg-[#222b36]' : 'text-[#9aa3af] hover:text-white'
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Compact camera presets remain available on touch-sized viewports. */}
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex md:hidden items-center gap-1 z-10 rounded-lg border border-[#2a313a] bg-[#16191d]/95 p-1 shadow-xl">
            {([
              { id: 'perspective', label: '3D' },
              { id: 'top', label: 'Top' },
              { id: 'front', label: 'Front' },
              { id: 'isometric', label: 'Iso' },
            ] as const).map((cam) => (
              <button key={cam.id} type="button"
                onClick={() => controllerRef.current?.animateCameraPreset(cam.id)}
                className="min-w-[42px] min-h-[42px] px-2 rounded text-xs text-[#c7cdd6] active:bg-[#263441]">
                {cam.label}
              </button>
            ))}
          </div>

          {/* Top-Right Inspector Toggle */}
          <div className="absolute top-2.5 right-2.5 z-10">
            <button
              type="button"
              onClick={() => setRightOpen((o) => !o)}
              title="Toggle Inspector (H)"
              aria-label="Toggle Right Inspector"
              className="p-1.5 rounded bg-[#16191d]/95 border border-[#2a313a] text-[#c7cdd6] hover:text-white cursor-pointer"
            >
              {rightOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
            </button>
          </div>

          {/* Transient Bottom-Center Feedback Pill */}
          {statusBanner && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-[#16191d]/95 border border-[#2d3642] px-3 py-1 rounded text-xs text-[#c7cdd6] z-10 flex items-center gap-2">
              <span>{statusBanner}</span>
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                className="text-[#7e8794] hover:text-white cursor-pointer"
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
            onSelectLibraryAsset={handleSelectLibraryAsset}
            onBakeDisplacement={handleBakeTextureDisplacement}
            erosion={erosion}
            onChangeErosion={(patch) => setErosion((prev) => ({ ...prev, ...patch }))}
            onRunErosion={handleRunErosion}
            onSeedArch={handleSeedArch}
            onClearVolumetric={handleClearVolumetric}
            volumetricTriangles={diagnostics.volumetricTriangles}
            paths={pathsList}
            activePathId={selectedPathId}
            onSelectPath={handleSelectPath}
            onUpdatePath={handleUpdatePath}
            onFinishPath={() => {
              controllerRef.current?.finishActivePath();
              setSelectedPathId(null);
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
            onExportHeightmap16Bit={handleExportHeightmap16Bit}
            onImportHeightmapClick={() => heightmapInputRef.current?.click()}
            onExportProject={() => {
              exportProjectEarthFile(doc);
              setExportStatus('Downloaded .earth.json project file.');
            }}
            exportStatus={exportStatus}
          />
        )}
      </div>

      {/* Bottom Telemetry & Coordinate Status Bar */}
      <footer className="h-7 bg-[#14171b] border-t border-[#282e36] px-3 flex items-center justify-between text-[11px] text-[#8d96a3] tabular-nums shrink-0 z-20">
        <div className="flex items-center gap-4">
          <span>
            {hoverPoint
              ? `X: ${hoverPoint.x.toFixed(1)}m  Y: ${hoverPoint.y.toFixed(2)}m  Z: ${hoverPoint.z.toFixed(1)}m`
              : 'Cursor outside terrain'}
          </span>
          {hoverSlopeDeg !== null && (
            <span className="hidden sm:inline">Slope: {hoverSlopeDeg.toFixed(1)}°</span>
          )}
        </div>

        <div className="flex items-center gap-4">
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
    </div>
  );
}

export default App;
