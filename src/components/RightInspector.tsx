import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Droplets,
  Eye,
  EyeOff,
  FileJson,
  ImageDown,
  ImageUp,
  Layers,
  Lock,
  Mountain,
  PaintBucket,
  Pin,
  PinOff,
  Play,
  Plus,
  Route,
  Scissors,
  Shuffle,
  Sliders,
  Sparkles,
  Stamp,
  Trash2,
  Unlock,
  Wand2,
  X,
} from 'lucide-react';
import {
  BrushSettings,
  CaveDocumentData,
  CaveSurfaceAssignment,
  CaveSurfaceClass,
  EnvironmentSettings,
  EnvironmentCloudLayer,
  EnvironmentSkyMode,
  CubeMapFace,
  ErosionSettings,
  FalloffCurve,
  HeightDisplacementSettings,
  MaterialTool,
  MixerBlendMode,
  MixerMaskSource,
  OceanModifierSettings,
  PathKind,
  QualityTier,
  ScatterRuleSettings,
  SceneExportOptions,
  SplinePath,
  TerrainTool,
  TextureFillOptions,
  TextureMixerLayer,
  TunnelProfileShape,
  WaterSurfaceMode,
  WorkspaceMode,
} from '../engine/types';
import {
  buildFourSidedPerimeterFillMesh,
  capOceanSubdivision,
  clampWaterRadius,
  LANDSCAPE_WATER_BASE_RADIUS,
  MAX_ADDED_OCEAN_DISTANCE,
  normalizeOceanModifier,
  PURE_CLAY_MATERIAL_NAME,
  resolveOceanAddedDistance,
  resolveWaterSurfaceMode,
  validatePerimeterFillMesh,
} from '../engine/WaterAndExport';
import { AssetCategory } from './AssetGalleryModal';
import { CubeCrossAssignmentModal } from './CubeCrossAssignmentModal';
import { DEFAULT_CLOUD_LAYERS, DEFAULT_CUBE_CROSS_ASSIGNMENTS, DEFAULT_CUBE_CROSS_GRID } from '../engine/EnvironmentSystem';

const CAVE_MATERIALS = [
  'cobble',
  'mud-soil',
  'alpine-rock',
  'basalt',
  'sandstone',
  'moss-lichen',
  'granite',
] as const;

interface RightInspectorProps {
  workspace: WorkspaceMode;
  terrainTool: TerrainTool;
  materialTool: MaterialTool;
  brush: BrushSettings;
  onChangeBrush: (patch: Partial<BrushSettings>) => void;
  onOpenGallery: (
    category: AssetCategory,
    target: 'mask' | 'tile' | 'height' | { mixerLayerId: string }
  ) => void;
  mixerLayers: TextureMixerLayer[];
  onChangeMixerLayer: (id: string, patch: Partial<TextureMixerLayer>) => void;
  onMoveMixerLayer: (id: string, dir: -1 | 1) => void;
  onRandomizeMixerSeed: (id: string) => void;
  onAddMixerLayer: () => void;
  onDuplicateMixerLayer: (id: string) => void;
  onDeleteMixerLayer: (id: string) => void;
  onBakeCompositeMixer: () => void;
  onFlattenMixerStack: () => void;
  textureFillOptions: TextureFillOptions;
  onChangeTextureFillOptions: (patch: Partial<TextureFillOptions>) => void;
  heightDisplacement: HeightDisplacementSettings;
  onChangeHeightDisplacement: (patch: Partial<HeightDisplacementSettings>) => void;
  onBakeHeightDisplacement: () => void;
  erosion: ErosionSettings;
  onChangeErosion: (patch: Partial<ErosionSettings>) => void;
  onRunErosion: () => void;
  onSeedArch: () => void;
  onClearVolumetric: () => void;
  volumetricTriangles: number;
  caveData: CaveDocumentData;
  onChangeCaveData: (label: string, next: CaveDocumentData) => void;
  onOpenNewCaveModal: () => void;
  onOpenCaveExportModal: () => void;
  paths: SplinePath[];
  selectedPathId: string | null;
  onSelectPath: (id: string) => void;
  onUpdatePath: (id: string, patch: Partial<Omit<SplinePath, 'id'>>) => void;
  onInsertPathPoint: (id: string, afterIdx: number) => void;
  onDeletePathPoint: (id: string, idx: number) => void;
  onReversePath: (id: string) => void;
  onSmoothPath: (id: string) => void;
  onFinishPath: () => void;
  onBakePaths: () => void;
  onGeneratePathMesh: (id: string) => void;
  onGenerateTunnelSdf: (id?: string) => void;
  tunnelWarning: string | null;
  onDeletePath: (id: string) => void;
  scatterRules: ScatterRuleSettings;
  onChangeScatterRules: (patch: Partial<ScatterRuleSettings>) => void;
  onRunAutoScatter: () => void;
  onClearScatter: () => void;
  scatterCount: number;
  environment: EnvironmentSettings;
  onChangeEnvironment: (patch: Partial<EnvironmentSettings>) => void;
  isSoftwareGl?: boolean;
  exportOptions: SceneExportOptions;
  onChangeExportOptions: (patch: Partial<SceneExportOptions>) => void;
  terrainHeights: Float32Array;
  onExportGlb: (binary: boolean) => void;
  onExportHeightmap: () => void;
  onImportHeightmapClick: () => void;
  onExportProject: () => void;
  onOpenPixelSelection: (source: 'terrain' | 'cave') => void;
  exportStatus: string | null;
  isFlyout?: boolean;
  isPinned?: boolean;
  onTogglePin?: () => void;
  focusedSection?: string | null;
  onCloseMobile?: () => void;
}

function readEnvironmentFile(file: File): Promise<string> {
  if (file.size > 16 * 1024 * 1024) {
    return Promise.reject(new Error('Environment images are limited to 16 MB each to protect project size and memory.'));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('The selected file could not be read.'));
    reader.readAsDataURL(file);
  });
}

const SliderField: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, unit = '', onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-xs">
      <span className="text-[#9aa3af]">{label}</span>
      <span className="text-[#e6e8eb] font-medium tabular-nums">
        {Number.isInteger(step) ? value : value.toFixed(2)}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full studio-slider"
    />
  </div>
);

export const RightInspector: React.FC<RightInspectorProps> = ({
  workspace,
  terrainTool,
  materialTool,
  brush,
  onChangeBrush,
  onOpenGallery,
  mixerLayers,
  onChangeMixerLayer,
  onMoveMixerLayer,
  onRandomizeMixerSeed,
  onAddMixerLayer,
  onDuplicateMixerLayer,
  onDeleteMixerLayer,
  onBakeCompositeMixer,
  onFlattenMixerStack,
  textureFillOptions,
  onChangeTextureFillOptions,
  heightDisplacement,
  onChangeHeightDisplacement,
  onBakeHeightDisplacement,
  erosion,
  onChangeErosion,
  onRunErosion,
  onSeedArch,
  onClearVolumetric,
  volumetricTriangles,
  caveData,
  onChangeCaveData,
  onOpenNewCaveModal,
  onOpenCaveExportModal,
  paths,
  selectedPathId,
  onSelectPath,
  onUpdatePath,
  onInsertPathPoint,
  onDeletePathPoint,
  onReversePath,
  onSmoothPath,
  onFinishPath,
  onBakePaths,
  onGeneratePathMesh,
  onGenerateTunnelSdf,
  tunnelWarning,
  onDeletePath,
  scatterRules,
  onChangeScatterRules,
  onRunAutoScatter,
  onClearScatter,
  scatterCount,
  environment,
  onChangeEnvironment,
  isSoftwareGl = false,
  exportOptions,
  onChangeExportOptions,
  terrainHeights,
  onExportGlb,
  onExportHeightmap,
  onImportHeightmapClick,
  onExportProject,
  onOpenPixelSelection,
  exportStatus,
  isFlyout = false,
  isPinned = true,
  onTogglePin,
  focusedSection,
  onCloseMobile,
}) => {
  const asideRef = useRef<HTMLElement | null>(null);
  const [constraintsOpen, setConstraintsOpen] = useState(false);
  const [advancedLayerId, setAdvancedLayerId] = useState<string | null>(null);
  const [confirmFlatten, setConfirmFlatten] = useState(false);
  const [pointsExpanded, setPointsExpanded] = useState(false);
  const [cubeCrossOpen, setCubeCrossOpen] = useState(false);
  const [skyImportError, setSkyImportError] = useState<string | null>(null);
  const [activeSurfaceMaterialLayerId, setActiveSurfaceMaterialLayerId] = useState<string | null>(
    mixerLayers[0]?.id ?? null
  );

  useEffect(() => {
    if (!mixerLayers.some((layer) => layer.id === activeSurfaceMaterialLayerId)) {
      setActiveSurfaceMaterialLayerId(mixerLayers[0]?.id ?? null);
    }
  }, [mixerLayers, activeSurfaceMaterialLayerId]);

  const activeSurfaceMaterialLayer =
    mixerLayers.find((layer) => layer.id === activeSurfaceMaterialLayerId) ?? null;

  const importCrossImage = async (file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await readEnvironmentFile(file);
      onChangeEnvironment({
        skyMode: 'cross',
        skyCrossImageDataUrl: dataUrl,
        skyCrossGrid: DEFAULT_CUBE_CROSS_GRID,
        skyCrossAssignments: DEFAULT_CUBE_CROSS_ASSIGNMENTS,
      });
      setSkyImportError(null);
      setCubeCrossOpen(true);
    } catch (error) {
      setSkyImportError(error instanceof Error ? error.message : 'Cube-cross import failed.');
    }
  };

  const importHdriImage = async (file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await readEnvironmentFile(file);
      onChangeEnvironment({
        skyMode: 'hdri',
        skyHdriDataUrl: dataUrl,
        skyHdriFormat: file.name.toLowerCase().endsWith('.hdr') ? 'hdr' : 'image',
      });
      setSkyImportError(null);
    } catch (error) {
      setSkyImportError(error instanceof Error ? error.message : 'Panorama import failed.');
    }
  };

  const importCubeFace = async (face: CubeMapFace, file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await readEnvironmentFile(file);
      onChangeEnvironment({
        skyMode: 'cube',
        skyCubeFaces: { ...(environment.skyCubeFaces ?? {}), [face]: dataUrl },
      });
      setSkyImportError(null);
    } catch (error) {
      setSkyImportError(error instanceof Error ? error.message : 'Cube-face import failed.');
    }
  };

  useEffect(() => {
    if (!focusedSection || !asideRef.current) return;
    const target = asideRef.current.querySelector(`#inspector-section-${focusedSection}`);
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [focusedSection, workspace]);

  const showBrush =
    workspace === 'terrain' ||
    workspace === 'materials' ||
    workspace === 'volumetric' ||
    workspace === 'scatter';

  const selectedPath = paths.find((p) => p.id === selectedPathId) ?? paths[paths.length - 1] ?? null;

  const updateSurfaceAssignment = (
    surfaceClass: CaveSurfaceClass,
    patch: Partial<CaveSurfaceAssignment>
  ) => {
    const nextAssignments = caveData.surfaceAssignments.map((a) =>
      a.surfaceClass === surfaceClass ? { ...a, ...patch } : a
    );
    onChangeCaveData(`Edit Cave Material (${surfaceClass})`, {
      ...caveData,
      surfaceAssignments: nextAssignments,
    });
  };

  const addCaveColourLayer = () => {
    const size = caveData.textureSize;
    const blank = new Uint8Array(size * size * 4);
    let b64 = '';
    const chunk = 0x8000;
    for (let i = 0; i < blank.length; i += chunk) {
      b64 += String.fromCharCode(...blank.subarray(i, i + chunk));
    }
    const newLayer = {
      id: `cave-col-${Date.now()}`,
      name: `Tint Layer ${caveData.colourLayers.length + 1}`,
      visible: true,
      opacity: 1,
      blendMode: 'normal' as const,
      rgbaBase64: btoa(b64),
    };
    onChangeCaveData('Add Cave Colour Layer', {
      ...caveData,
      colourLayers: [...caveData.colourLayers, newLayer],
      activeColourLayerId: newLayer.id,
    });
  };

  const perimeterReport = useMemo(() => {
    if (
      workspace !== 'export' ||
      (!exportOptions.perimeterFill.enabled && !exportOptions.perimeterFill.previewInViewport)
    ) {
      return null;
    }
    const built = buildFourSidedPerimeterFillMesh(
      terrainHeights,
      129,
      128,
      exportOptions.perimeterFill
    );
    return validatePerimeterFillMesh(built);
  }, [workspace, exportOptions.perimeterFill, terrainHeights]);

  return (
    <aside
      ref={asideRef}
      aria-label="Contextual Inspector Panel"
      className={`landscaper-inspector max-w-[90vw] npanel-surface border-l border-[#282e36] overflow-y-auto shrink-0 z-30 p-3 space-y-5 max-[899px]:absolute max-[899px]:inset-y-0 max-[899px]:right-0 max-[899px]:shadow-2xl ${
        isFlyout && !isPinned ? 'shadow-2xl' : ''
      }`}
    >
      {/* Inspector Header (Mobile Close + Flyout Pin Controls) */}
      <div className="flex items-center justify-between pb-2 border-b border-[#282e36]">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#c7cdd6] truncate">
            {workspace} {isFlyout && !isPinned ? '· Flyout' : 'Inspector'}
          </div>
        </div>
        <div className="flex items-center gap-1">
          {onTogglePin && (
            <button
              type="button"
              onClick={onTogglePin}
              title={isPinned ? 'Unpin Panel (Flyout mode)' : 'Pin Inspector Panel Open'}
              className={`min-w-[34px] min-h-[34px] grid place-items-center rounded-[var(--radius-btn)] border cursor-pointer ${
                isPinned
                  ? 'bg-[#1c2631] text-[#38bdf8] border-[#2e4960]'
                  : 'bg-[#1a1f26] text-[#9aa3af] border-[#2b333d] hover:text-white'
              }`}
            >
              {isPinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
            </button>
          )}
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close Inspector Panel"
              className="min-w-[34px] min-h-[34px] grid place-items-center rounded-[var(--radius-btn)] text-[#9aa3af] hover:text-white hover:bg-[#232830] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Shared Brush Inspector */}
      {showBrush && (
        <section id="inspector-section-brush" className="space-y-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
            Brush Settings
          </div>

          <SliderField
            label="Radius"
            value={brush.radius}
            min={1}
            max={28}
            step={0.5}
            unit=" m"
            onChange={(radius) => onChangeBrush({ radius })}
          />

          <SliderField
            label="Strength"
            value={brush.strength}
            min={0.05}
            max={1}
            step={0.05}
            onChange={(strength) => onChangeBrush({ strength })}
          />

          {(workspace === 'terrain' || workspace === 'materials') && (
            <div className="space-y-1">
              <div className="text-xs text-[#9aa3af]">Falloff Curve</div>
              <div className="grid grid-cols-4 gap-1">
                {(['smoothstep', 'linear', 'sharp', 'plateau'] as FalloffCurve[]).map((curve) => (
                  <button
                    key={curve}
                    type="button"
                    onClick={() => onChangeBrush({ falloff: curve })}
                    className={`min-h-[34px] rounded-[var(--radius-btn)] text-[11px] capitalize border cursor-pointer ${
                      brush.falloff === curve
                        ? 'bg-[#222b36] text-[#38bdf8] border-[#33485e]'
                        : 'bg-[#111315] text-[#9aa3af] border-[#282e36] hover:text-white'
                    }`}
                  >
                    {curve === 'smoothstep' ? 'Smooth' : curve}
                  </button>
                ))}
              </div>
            </div>
          )}

          {workspace === 'terrain' && terrainTool === 'flatten' && (
            <SliderField
              label="Target Elevation"
              value={brush.targetHeight}
              min={-10}
              max={30}
              step={0.25}
              unit=" m"
              onChange={(targetHeight) => onChangeBrush({ targetHeight })}
            />
          )}

          {workspace === 'terrain' && terrainTool === 'terrace' && (
            <div className="space-y-3 pt-2 border-t border-[#242931]">
              <SliderField
                label="Step Height"
                value={brush.terraceStep}
                min={0.5}
                max={6}
                step={0.25}
                unit=" m"
                onChange={(terraceStep) => onChangeBrush({ terraceStep })}
              />
              <SliderField
                label="Step Flatness"
                value={brush.terraceSharpness}
                min={0.1}
                max={0.9}
                step={0.05}
                onChange={(terraceSharpness) => onChangeBrush({ terraceSharpness })}
              />
            </div>
          )}

          {workspace === 'terrain' && terrainTool === 'noise' && (
            <div className="space-y-3 pt-2 border-t border-[#242931]">
              <SliderField
                label="Noise Frequency"
                value={brush.noiseScale}
                min={0.3}
                max={3.5}
                step={0.1}
                onChange={(noiseScale) => onChangeBrush({ noiseScale })}
              />
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9aa3af]">Deterministic Seed</span>
                <input
                  type="number"
                  value={brush.noiseSeed}
                  onChange={(e) => onChangeBrush({ noiseSeed: parseInt(e.target.value, 10) || 1 })}
                  className="w-20 bg-[#111315] border border-[#282e36] rounded-[var(--radius-input)] px-2 py-1 text-right text-xs text-white tabular-nums"
                />
              </div>
            </div>
          )}

          {/* Shared Grayscale Alpha Mask / Tile */}
          <div className="space-y-2.5 pt-3 border-t border-[#242931]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
                <Stamp className="w-3 h-3 text-[#38bdf8]" />
                <span>Alpha Mask / Tile</span>
              </div>
              <label className="flex items-center gap-1.5 text-xs text-[#c7cdd6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={brush.mask.enabled}
                  onChange={(e) =>
                    onChangeBrush({
                      mask: { ...brush.mask, enabled: e.target.checked },
                    })
                  }
                  className="accent-[#38bdf8] w-4 h-4"
                />
                <span>Active</span>
              </label>
            </div>

            <div className="flex items-center gap-2 npanel-subsurface border border-[#242931] rounded-[var(--radius-btn)] p-2">
              <div className="w-10 h-10 rounded-[var(--radius-btn)] bg-[#0c0f13] border border-[#28303a] overflow-hidden shrink-0 grid place-items-center">
                {brush.mask.assetUrl ? (
                  <img
                    src={brush.mask.assetUrl}
                    alt={brush.mask.assetName ?? 'Mask'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[10px] text-[#6d7682]">None</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium text-[#e6e8eb] truncate capitalize">
                  {brush.mask.assetName ?? 'No mask selected'}
                </div>
                <div className="text-[10px] text-[#8d96a3] capitalize">
                  {brush.mask.mode} mode
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onOpenGallery(
                    brush.mask.mode === 'tile' ? 'brush-tiles' : 'brush-masks',
                    brush.mask.mode === 'tile' ? 'tile' : 'mask'
                  )
                }
                className="min-h-[36px] px-2.5 rounded-[var(--radius-btn)] bg-[#222b36] hover:bg-[#2a3645] text-[#38bdf8] border border-[#33485e] text-[11px] font-medium cursor-pointer shrink-0"
              >
                Gallery
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1">
              {(['stamp', 'tile'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    onChangeBrush({
                      mask: { ...brush.mask, mode: m },
                    })
                  }
                  className={`min-h-[34px] rounded-[var(--radius-btn)] text-xs capitalize border cursor-pointer ${
                    brush.mask.mode === m
                      ? 'bg-[#222b36] text-[#38bdf8] border-[#33485e]'
                      : 'bg-[#111315] text-[#9aa3af] border-[#282e36] hover:text-white'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {brush.mask.enabled && (
              <div className="space-y-2">
                <SliderField
                  label="Mask Influence"
                  value={brush.mask.influence}
                  min={0.1}
                  max={1}
                  step={0.05}
                  onChange={(influence) =>
                    onChangeBrush({ mask: { ...brush.mask, influence } })
                  }
                />
                <SliderField
                  label="Rotation"
                  value={brush.mask.rotationDeg}
                  min={0}
                  max={360}
                  step={5}
                  unit="°"
                  onChange={(rotationDeg) =>
                    onChangeBrush({ mask: { ...brush.mask, rotationDeg } })
                  }
                />
                {brush.mask.mode === 'tile' && (
                  <SliderField
                    label="Tile Repeat"
                    value={brush.mask.repeat}
                    min={1}
                    max={8}
                    step={0.5}
                    unit="×"
                    onChange={(repeat) =>
                      onChangeBrush({ mask: { ...brush.mask, repeat } })
                    }
                  />
                )}
                <label className="flex items-center justify-between text-xs text-[#c7cdd6] cursor-pointer">
                  <span>Invert Mask Alpha</span>
                  <input
                    type="checkbox"
                    checked={brush.mask.invert}
                    onChange={(e) =>
                      onChangeBrush({
                        mask: { ...brush.mask, invert: e.target.checked },
                      })
                    }
                    className="accent-[#38bdf8] w-4 h-4"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Optional Slope & Elevation Constraints */}
          <div className="pt-2 border-t border-[#242931] space-y-2">
            <button
              type="button"
              onClick={() => setConstraintsOpen((o) => !o)}
              className="w-full flex items-center justify-between text-xs text-[#c7cdd6] hover:text-white py-1 cursor-pointer"
            >
              <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
                {constraintsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                Slope &amp; Elevation Filters
              </span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded ${
                  brush.constraints.enabled ? 'bg-[#19333f] text-[#38bdf8]' : 'bg-[#22272e] text-[#8d96a3]'
                }`}
              >
                {brush.constraints.enabled ? 'On' : 'Off'}
              </span>
            </button>

            {constraintsOpen && (
              <div className="space-y-2.5 npanel-subsurface border border-[#242931] rounded-[var(--radius-btn)] p-2.5">
                <label className="flex items-center justify-between text-xs cursor-pointer">
                  <span className="text-[#c7cdd6]">Enable Filters</span>
                  <input
                    type="checkbox"
                    checked={brush.constraints.enabled}
                    onChange={(e) =>
                      onChangeBrush({
                        constraints: { ...brush.constraints, enabled: e.target.checked },
                      })
                    }
                    className="accent-[#38bdf8] w-4 h-4"
                  />
                </label>
                <SliderField
                  label="Min Height"
                  value={brush.constraints.minHeight}
                  min={-25}
                  max={40}
                  step={0.5}
                  unit=" m"
                  onChange={(minHeight) =>
                    onChangeBrush({
                      constraints: { ...brush.constraints, minHeight },
                    })
                  }
                />
                <SliderField
                  label="Max Height"
                  value={brush.constraints.maxHeight}
                  min={-10}
                  max={60}
                  step={0.5}
                  unit=" m"
                  onChange={(maxHeight) =>
                    onChangeBrush({
                      constraints: { ...brush.constraints, maxHeight },
                    })
                  }
                />
                <SliderField
                  label="Min Slope"
                  value={brush.constraints.minSlopeDeg}
                  min={0}
                  max={75}
                  step={1}
                  unit="°"
                  onChange={(minSlopeDeg) =>
                    onChangeBrush({
                      constraints: { ...brush.constraints, minSlopeDeg },
                    })
                  }
                />
                <SliderField
                  label="Max Slope"
                  value={brush.constraints.maxSlopeDeg}
                  min={5}
                  max={90}
                  step={1}
                  unit="°"
                  onChange={(maxSlopeDeg) =>
                    onChangeBrush({
                      constraints: { ...brush.constraints, maxSlopeDeg },
                    })
                  }
                />
              </div>
            )}
          </div>
        </section>
      )}

      {/* Material Tools Group: Material Fill & Material Mixer (Materials Workspace) */}
      {workspace === 'materials' && (
        <div
          id="inspector-section-material-tools"
          className="space-y-4 pt-3 border-t border-[#282e36]"
        >
          <div className="bg-[#12161c] border border-[#2a333d] rounded-[var(--radius-panel)] p-3 space-y-4">
            <div className="flex items-center justify-between border-b border-[#242c35] pb-2">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#c7cdd6]">
                Material Tools · Fill &amp; Mixer
              </div>
              <span className="text-[10px] text-[#7e8794]">Separate ops</span>
            </div>

            {materialTool === "texture-fill" && (
            <section id="inspector-section-texture-fill" className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] flex items-center gap-1.5">
                  <PaintBucket className="w-3 h-3 text-[#34d399]" />
                  <span>Material Fill (Bucket)</span>
                </div>
                {materialTool === 'texture-fill' && (
                  <span className="text-[10px] text-[#34d399] font-medium">
                    Active Tool
                  </span>
                )}
              </div>

            <div className="grid grid-cols-2 gap-1 text-xs">
              {(['contiguous', 'global'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChangeTextureFillOptions({ mode: m })}
                  className={`min-h-[32px] rounded-[var(--radius-btn)] capitalize border cursor-pointer ${
                    textureFillOptions.mode === m
                      ? 'bg-[#1c2b28] text-[#34d399] border-[#2b4c42]'
                      : 'bg-[#111315] text-[#9aa3af] border-[#282e36]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <SliderField
              label="Tolerance"
              value={textureFillOptions.tolerance}
              min={0.05}
              max={0.95}
              step={0.05}
              onChange={(tolerance) => onChangeTextureFillOptions({ tolerance })}
            />

            <SliderField
              label="Fill Opacity"
              value={textureFillOptions.opacity}
              min={0.1}
              max={1}
              step={0.05}
              onChange={(opacity) => onChangeTextureFillOptions({ opacity })}
            />

            <div className="grid grid-cols-2 gap-1 text-xs">
              {(['replace', 'merge'] as const).map((bm) => (
                <button
                  key={bm}
                  type="button"
                  onClick={() => onChangeTextureFillOptions({ blendMode: bm })}
                  className={`min-h-[30px] rounded-[var(--radius-btn)] capitalize border cursor-pointer ${
                    textureFillOptions.blendMode === bm
                      ? 'bg-[#222b36] text-[#38bdf8] border-[#33485e]'
                      : 'bg-[#111315] text-[#9aa3af] border-[#282e36]'
                  }`}
                >
                  {bm}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#c7cdd6]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={textureFillOptions.respectConstraints}
                  onChange={(e) =>
                    onChangeTextureFillOptions({ respectConstraints: e.target.checked })
                  }
                  className="accent-[#38bdf8]"
                />
                <span>Use Filters</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={textureFillOptions.respectMask}
                  onChange={(e) =>
                    onChangeTextureFillOptions({ respectMask: e.target.checked })
                  }
                  className="accent-[#38bdf8]"
                />
                <span>Use Mask</span>
              </label>
            </div>
          </section>
            )}

          {materialTool === 'mixer' && activeSurfaceMaterialLayer && (
            <section id="inspector-section-mixer" className="space-y-3 pt-4 border-t border-[#282e36]">
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] flex items-center gap-1.5">
                  <Layers className="w-3 h-3 text-[#38bdf8]" />
                  <span>Material Mixer · Active Layer Operation</span>
                </div>
                <span className="text-[10px] text-[#34d399]">Tool Active</span>
              </div>
              <p className="text-[11px] text-[#8d96a3] leading-relaxed">
                Mix settings are applied directly to the selected Surface Material Layer. This tool creates no layer of its own. Locked targets are read-only.
              </p>
              <div className="rounded border border-[#2b3947] bg-[#151d26] p-2 text-[11px]">
                <span className="text-[#8d96a3]">Target layer: </span>
                <strong className="text-[#e6e8eb]">{activeSurfaceMaterialLayer.name}</strong>
              </div>
              <label className="block space-y-1 text-[11px]">
                <span className="text-[#9aa3af]">Blend mode</span>
                <select
                  value={activeSurfaceMaterialLayer.blendMode}
                  disabled={Boolean(activeSurfaceMaterialLayer.locked)}
                  onChange={(event) => onChangeMixerLayer(activeSurfaceMaterialLayer.id, { blendMode: event.target.value as MixerBlendMode })}
                  className="w-full min-h-8 px-2 rounded bg-[#161a20] border border-[#2a313b] text-[#e6e8eb]"
                >
                  <option value="normal">Normal</option>
                  <option value="height-biased">Height-biased</option>
                  <option value="multiply">Multiply</option>
                  <option value="add-clamped">Add-clamped</option>
                </select>
              </label>
              <label className="block space-y-1 text-[11px]">
                <span className="text-[#9aa3af]">Mask source</span>
                <select
                  value={activeSurfaceMaterialLayer.maskSource}
                  disabled={Boolean(activeSurfaceMaterialLayer.locked)}
                  onChange={(event) => onChangeMixerLayer(activeSurfaceMaterialLayer.id, { maskSource: event.target.value as MixerMaskSource })}
                  className="w-full min-h-8 px-2 rounded bg-[#161a20] border border-[#2a313b] text-[#e6e8eb]"
                >
                  <option value="weight-channel">Paint channel</option>
                  <option value="slope">Slope</option>
                  <option value="height">Elevation</option>
                  <option value="noise">World noise</option>
                </select>
              </label>
              <SliderField label="Mix strength" value={activeSurfaceMaterialLayer.opacity} min={0} max={1} step={0.05} onChange={(opacity) => !activeSurfaceMaterialLayer.locked && onChangeMixerLayer(activeSurfaceMaterialLayer.id, { opacity })} />
              <SliderField label="Height influence" value={activeSurfaceMaterialLayer.heightInfluence} min={0} max={1} step={0.05} onChange={(heightInfluence) => !activeSurfaceMaterialLayer.locked && onChangeMixerLayer(activeSurfaceMaterialLayer.id, { heightInfluence })} />
            </section>
          )}

          <details id="inspector-section-surface-layers" open className="space-y-3 pt-4 border-t border-[#282e36]">
            <summary className="cursor-pointer text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">Surface Material Layers ({mixerLayers.length})</summary>
            <div className="flex items-center justify-between">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] flex items-center gap-1.5">
                <Layers className="w-3 h-3 text-[#34d399]" />
                <span>Surface Material Layers ({mixerLayers.length})</span>
              </div>
              <button
                type="button"
                onClick={onAddMixerLayer}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-btn)] bg-[#1c2b28] hover:bg-[#243934] border border-[#2b4c42] text-[11px] text-[#34d399] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Material Layer</span>
              </button>
            </div>

            <div className="space-y-2">
              {mixerLayers.map((layer, index) => {
                const isAdvOpen = advancedLayerId === layer.id;
                const thumbUrl = `/assets/textures/${layer.materialId}/albedo.png`;
                const isLocked = Boolean(layer.locked);
                return (
                  <div
                    key={layer.id}
                    className={`npanel-subsurface border rounded-[var(--radius-btn)] p-2.5 space-y-2 ${activeSurfaceMaterialLayerId === layer.id ? "border-[#38bdf8] bg-[#14202a]" : "border-[#242931]"}`}
                  >
                    <div className="flex items-center gap-2">
                      <img
                        src={thumbUrl}
                        alt={layer.name}
                        className="w-8 h-8 rounded-[var(--radius-btn)] border border-[#2c343e] object-cover shrink-0 bg-[#0d1116]"
                      />
                      <button
                        type="button"
                        onClick={() => setActiveSurfaceMaterialLayerId(layer.id)}
                        aria-pressed={activeSurfaceMaterialLayerId === layer.id}
                        className={`shrink-0 px-2 py-1 rounded border text-[10px] ${activeSurfaceMaterialLayerId === layer.id ? "border-[#38bdf8] text-[#38bdf8]" : "border-[#303a46] text-[#9aa3af]"}`}
                      >
                        {activeSurfaceMaterialLayerId === layer.id ? 'Target' : 'Select'}
                      </button>
                      <div className="flex-1 min-w-0">
                        <input
                          type="text"
                          value={layer.name}
                          disabled={isLocked}
                          onChange={(e) => onChangeMixerLayer(layer.id, { name: e.target.value })}
                          className="w-full bg-transparent border-b border-transparent focus:border-[#38bdf8] outline-none text-xs font-medium text-[#e6e8eb] truncate disabled:opacity-75"
                        />
                        <div className="text-[10px] text-[#7e8794]">
                          Ch {layer.weightChannel + 1} · {layer.materialId}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() =>
                          onOpenGallery('textures', { mixerLayerId: layer.id })
                        }
                        className="px-2 py-1 rounded-[var(--radius-btn)] bg-[#1b222a] hover:bg-[#232c36] disabled:opacity-40 border border-[#303a46] text-[10px] text-[#79d6f0] cursor-pointer"
                      >
                        Pick PBR
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onChangeMixerLayer(layer.id, { enabled: !layer.enabled })}
                          className={`px-2 py-0.5 rounded-[var(--radius-btn)] border cursor-pointer ${
                            layer.enabled
                              ? 'bg-[#1c2b28] text-[#34d399] border-[#2b4c42]'
                              : 'bg-[#181b20] text-[#7e8794] border-[#282e36]'
                          }`}
                        >
                          {layer.enabled ? 'On' : 'Off'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeMixerLayer(layer.id, { solo: !layer.solo })}
                          className={`px-2 py-0.5 rounded-[var(--radius-btn)] border cursor-pointer ${
                            layer.solo
                              ? 'bg-[#2b2419] text-[#f59e0b] border-[#524023]'
                              : 'bg-[#181b20] text-[#8d96a3] border-[#282e36]'
                          }`}
                        >
                          Solo
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeMixerLayer(layer.id, { locked: !isLocked })}
                          title={isLocked ? 'Unlock layer' : 'Lock layer'}
                          className={`p-1 rounded-[var(--radius-btn)] border cursor-pointer ${
                            isLocked
                              ? 'bg-[#2b2419] text-[#f59e0b] border-[#524023]'
                              : 'bg-[#181b20] text-[#8d96a3] border-[#282e36]'
                          }`}
                        >
                          {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        </button>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => onMoveMixerLayer(layer.id, -1)}
                          aria-label="Move layer up"
                          className="p-1 text-[#9aa3af] hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={index === mixerLayers.length - 1}
                          onClick={() => onMoveMixerLayer(layer.id, 1)}
                          aria-label="Move layer down"
                          className="p-1 text-[#9aa3af] hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateMixerLayer(layer.id)}
                          title="Duplicate layer"
                          className="p-1 text-[#9aa3af] hover:text-[#38bdf8] cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={isLocked || mixerLayers.length <= 1}
                          onClick={() => onDeleteMixerLayer(layer.id)}
                          title="Delete layer"
                          className="p-1 text-[#9aa3af] hover:text-[#f43f5e] disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <SliderField
                      label="World Scale"
                      value={layer.worldScale}
                      min={0.02}
                      max={0.25}
                      step={0.01}
                      onChange={(worldScale) => !isLocked && onChangeMixerLayer(layer.id, { worldScale })}
                    />

                    <button
                      type="button"
                      onClick={() => setAdvancedLayerId(isAdvOpen ? null : layer.id)}
                      className="w-full flex items-center justify-between text-[11px] text-[#8d96a3] hover:text-white pt-1 cursor-pointer"
                    >
                      <span className="flex items-center gap-1">
                        <Sliders className="w-3 h-3" />
                        <span>Randomise, Offset &amp; Seed</span>
                      </span>
                      {isAdvOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                    </button>

                    {isAdvOpen && (
                      <div className="space-y-2 pt-2 border-t border-[#222830]">
                        <SliderField
                          label="Triplanar Sharpness"
                          value={layer.triplanarSharpness}
                          min={1}
                          max={8}
                          step={0.5}
                          onChange={(triplanarSharpness) =>
                            !isLocked && onChangeMixerLayer(layer.id, { triplanarSharpness })
                          }
                        />
                        <SliderField
                          label="Anti-Tiling Jitter"
                          value={layer.randomAmount}
                          min={0}
                          max={1}
                          step={0.05}
                          onChange={(randomAmount) =>
                            !isLocked && onChangeMixerLayer(layer.id, { randomAmount })
                          }
                        />
                        <SliderField
                          label="Offset X"
                          value={layer.offsetX ?? 0}
                          min={-8}
                          max={8}
                          step={0.1}
                          onChange={(offsetX) =>
                            !isLocked && onChangeMixerLayer(layer.id, { offsetX })
                          }
                        />
                        <SliderField
                          label="Offset Y"
                          value={layer.offsetY ?? 0}
                          min={-8}
                          max={8}
                          step={0.1}
                          onChange={(offsetY) =>
                            !isLocked && onChangeMixerLayer(layer.id, { offsetY })
                          }
                        />
                        <SliderField
                          label="Rotation"
                          value={layer.rotationDeg ?? 0}
                          min={-180}
                          max={180}
                          step={5}
                          unit="°"
                          onChange={(rotationDeg) =>
                            !isLocked && onChangeMixerLayer(layer.id, { rotationDeg })
                          }
                        />
                        <SliderField
                          label="Scale Variation"
                          value={layer.scaleVar ?? 0}
                          min={0}
                          max={0.6}
                          step={0.05}
                          onChange={(scaleVar) =>
                            !isLocked && onChangeMixerLayer(layer.id, { scaleVar })
                          }
                        />
                        <SliderField
                          label="Color Variation"
                          value={layer.colorVar ?? 0}
                          min={0}
                          max={0.5}
                          step={0.05}
                          onChange={(colorVar) =>
                            !isLocked && onChangeMixerLayer(layer.id, { colorVar })
                          }
                        />
                        <div className="flex items-center justify-between gap-1.5 text-xs">
                          <span className="text-[#8d96a3]">Seed</span>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              value={layer.seed}
                              disabled={layer.seedLocked || isLocked}
                              onChange={(e) =>
                                onChangeMixerLayer(layer.id, {
                                  seed: parseInt(e.target.value, 10) || 1,
                                })
                              }
                              className="w-16 bg-[#161a20] border border-[#2c343e] rounded-[var(--radius-input)] px-1.5 py-0.5 text-right text-white tabular-nums disabled:opacity-50"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                onChangeMixerLayer(layer.id, { seedLocked: !layer.seedLocked })
                              }
                              title={layer.seedLocked ? 'Unlock seed' : 'Lock seed'}
                              className="p-1.5 rounded-[var(--radius-btn)] bg-[#1a2027] border border-[#2c343e] text-[#c7cdd6] cursor-pointer"
                            >
                              {layer.seedLocked ? (
                                <Lock className="w-3 h-3 text-[#f59e0b]" />
                              ) : (
                                <Unlock className="w-3 h-3" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={layer.seedLocked || isLocked}
                              onClick={() => onRandomizeMixerSeed(layer.id)}
                              className="flex items-center gap-1 px-2 py-1 rounded-[var(--radius-btn)] bg-[#1a2027] border border-[#2c343e] text-[11px] text-[#c7cdd6] hover:text-white disabled:opacity-40 cursor-pointer"
                            >
                              <Shuffle className="w-3 h-3" />
                              <span>Reroll</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="space-y-1.5 pt-1">
              <button
                type="button"
                onClick={onBakeCompositeMixer}
                className="w-full min-h-[36px] flex items-center justify-center gap-1.5 rounded-[var(--radius-btn)] bg-[#1c2b28] hover:bg-[#233833] text-[#34d399] border border-[#2b4c42] text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Bake Composite Material Stack (PNG + Meta)</span>
              </button>

              {!confirmFlatten ? (
                <button
                  type="button"
                  disabled={mixerLayers.length <= 1}
                  onClick={() => setConfirmFlatten(true)}
                  className="w-full min-h-[32px] flex items-center justify-center gap-1.5 rounded-[var(--radius-btn)] bg-[#181b20] hover:bg-[#232830] disabled:opacity-40 text-[#9aa3af] border border-[#2c343e] text-[11px] cursor-pointer"
                >
                  <span>Flatten Mixer Stack (Undoable)...</span>
                </button>
              ) : (
                <div className="p-2 rounded-[var(--radius-btn)] bg-[#251c1d] border border-[#523036] space-y-1.5 text-[11px]">
                  <div className="text-[#fca5a5]">
                    Flatten stack into base composite layer? (Undoable with Ctrl+Z)
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onFlattenMixerStack();
                        setConfirmFlatten(false);
                      }}
                      className="flex-1 py-1 rounded-[var(--radius-btn)] bg-[#52282d] text-white cursor-pointer"
                    >
                      Confirm Flatten
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmFlatten(false)}
                      className="flex-1 py-1 rounded-[var(--radius-btn)] bg-[#1f242c] text-[#c7cdd6] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </details>
          </div>

          <section className="space-y-3 pt-4 border-t border-[#282e36]">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] flex items-center gap-1.5">
              <Mountain className="w-3 h-3 text-[#38bdf8]" />
              <span>Height Relief Preview &amp; Bake</span>
            </div>

            <div className="flex items-center gap-2 npanel-subsurface border border-[#242931] rounded-[var(--radius-btn)] p-2">
              <div className="w-10 h-10 rounded-[var(--radius-btn)] bg-[#0c0f13] border border-[#28303a] overflow-hidden shrink-0 grid place-items-center">
                {heightDisplacement.assetUrl ? (
                  <img
                    src={heightDisplacement.assetUrl}
                    alt={heightDisplacement.assetName ?? 'Height map'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[10px] text-[#6d7682]">None</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium text-[#e6e8eb] truncate capitalize">
                  {heightDisplacement.assetName ?? 'No height map'}
                </div>
                <div className="text-[10px] text-[#f59e0b]">
                  {heightDisplacement.previewEnabled ? 'Shader preview active (unbaked)' : 'Preview off'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenGallery('height-maps', 'height')}
                className="min-h-[36px] px-2.5 rounded-[var(--radius-btn)] bg-[#222b36] hover:bg-[#2a3645] text-[#38bdf8] border border-[#33485e] text-[11px] font-medium cursor-pointer"
              >
                Pick
              </button>
            </div>

            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="flex items-center gap-1.5 text-[#c7cdd6]">
                <Eye className="w-3.5 h-3.5 text-[#38bdf8]" />
                <span>Live Shader Displacement</span>
              </span>
              <input
                type="checkbox"
                checked={heightDisplacement.previewEnabled}
                onChange={(e) =>
                  onChangeHeightDisplacement({ previewEnabled: e.target.checked })
                }
                className="accent-[#38bdf8] w-4 h-4"
              />
            </label>

            <SliderField
              label="Displacement Scale"
              value={heightDisplacement.displacementScale}
              min={-12}
              max={16}
              step={0.5}
              unit=" m"
              onChange={(displacementScale) => onChangeHeightDisplacement({ displacementScale })}
            />

            <SliderField
              label="Bump Detail"
              value={heightDisplacement.bumpStrength}
              min={0}
              max={1}
              step={0.05}
              onChange={(bumpStrength) => onChangeHeightDisplacement({ bumpStrength })}
            />

            <button
              type="button"
              disabled={!heightDisplacement.assetUrl}
              onClick={onBakeHeightDisplacement}
              className="w-full min-h-[38px] flex items-center justify-center gap-2 py-2 rounded-[var(--radius-btn)] bg-[#222b36] hover:bg-[#2a3645] disabled:opacity-40 text-[#38bdf8] border border-[#33485e] text-xs font-medium cursor-pointer"
            >
              <Mountain className="w-3.5 h-3.5" />
              <span>Bake Relief to Terrain (Undoable)</span>
            </button>
          </section>
        </div>
      )}

      {/* Terrain Erosion Simulation */}
      {workspace === 'terrain' && (
        <section className="space-y-3 pt-4 border-t border-[#282e36]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] flex items-center gap-1.5">
            <Droplets className="w-3 h-3 text-[#38bdf8]" />
            <span>Erosion Simulation</span>
          </div>

          <div className="grid grid-cols-2 gap-1">
            {(['hydraulic', 'thermal'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeErosion({ mode: m })}
                className={`min-h-[34px] rounded-[var(--radius-btn)] text-xs capitalize border cursor-pointer ${
                  erosion.mode === m
                    ? 'bg-[#222b36] text-[#38bdf8] border-[#33485e]'
                    : 'bg-[#111315] text-[#9aa3af] border-[#282e36] hover:text-white'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <SliderField
            label={erosion.mode === 'hydraulic' ? 'Droplets' : 'Passes'}
            value={erosion.iterations}
            min={erosion.mode === 'hydraulic' ? 500 : 5}
            max={erosion.mode === 'hydraulic' ? 8000 : 80}
            step={erosion.mode === 'hydraulic' ? 500 : 5}
            onChange={(iterations) => onChangeErosion({ iterations })}
          />

          <SliderField
            label="Erosion Strength"
            value={erosion.strength}
            min={0.1}
            max={1}
            step={0.05}
            onChange={(strength) => onChangeErosion({ strength })}
          />

          {erosion.mode === 'thermal' && (
            <SliderField
              label="Talus Threshold"
              value={erosion.talusAngle}
              min={0.1}
              max={1.2}
              step={0.05}
              onChange={(talusAngle) => onChangeErosion({ talusAngle })}
            />
          )}

          <button
            type="button"
            onClick={onRunErosion}
            className="w-full min-h-[38px] flex items-center justify-center gap-2 py-2 rounded-[var(--radius-btn)] bg-[#222b36] hover:bg-[#2a3645] text-[#38bdf8] border border-[#33485e] text-xs font-medium transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Bake {erosion.mode === 'hydraulic' ? 'Hydraulic' : 'Thermal'} Erosion</span>
          </button>
        </section>
      )}

      {/* Volumetric SDF + Cave Material Mixer + Cave Colour Stack + Displacement Detail */}
      {workspace === 'volumetric' && (
        <>
          <section id="inspector-section-volumetric" className="space-y-3 pt-4 border-t border-[#282e36]">
            <div className="flex items-center justify-between">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] flex items-center gap-1.5">
                <Box className="w-3 h-3 text-[#f59e0b]" />
                <span>Surface Nets Cave Volume</span>
              </div>
              <button
                type="button"
                onClick={onOpenNewCaveModal}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-btn)] bg-[#2b2419] hover:bg-[#382e1f] border border-[#524023] text-[11px] text-[#f59e0b] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>New Cave...</span>
              </button>
            </div>

            <div className="npanel-subsurface border border-[#242931] rounded-[var(--radius-btn)] p-2.5 text-xs space-y-1.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#8d96a3]">Cave Setup</span>
                <span className="text-[#e6e8eb] font-medium truncate max-w-[140px]">
                  {caveData.name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8d96a3]">Template / Preset</span>
                <span className="text-[#e6e8eb] capitalize">
                  {caveData.template} · {caveData.voxelPreset}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8d96a3]">Active Triangles</span>
                <span className="text-[#f59e0b] font-medium">
                  {volumetricTriangles.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={onSeedArch}
                className="flex-1 min-h-[36px] flex items-center justify-center gap-1.5 rounded-[var(--radius-btn)] bg-[#2b2419] hover:bg-[#382e1f] text-[#f59e0b] border border-[#524023] text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Stone Arch</span>
              </button>
              <button
                type="button"
                onClick={onClearVolumetric}
                className="min-h-[36px] px-2.5 flex items-center justify-center gap-1 rounded-[var(--radius-btn)] bg-[#1d171a] hover:bg-[#291e23] text-[#f43f5e] border border-[#452631] text-xs cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>
          </section>

          {/* Cave Surface Material Mixer (7 Semantic Classes) */}
          <section id="inspector-section-cave-mixer" className="space-y-2.5 pt-4 border-t border-[#282e36]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
                Cave Surface Material Mixer
              </span>
              <label className="flex items-center gap-1.5 text-xs text-[#c7cdd6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={caveData.mixerEnabled}
                  onChange={(e) =>
                    onChangeCaveData('Toggle Cave Material Mixer', {
                      ...caveData,
                      mixerEnabled: e.target.checked,
                    })
                  }
                  className="accent-[#f59e0b]"
                />
                <span>Enabled</span>
              </label>
            </div>

            {caveData.pickedSurfaceOverride && (
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-[var(--radius-btn)] bg-[#192836] border border-[#2d4c68] text-[11px] text-[#79d6f0]">
                <span className="capitalize">Picked: {caveData.pickedSurfaceOverride.replace('-', ' ')}</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeCaveData('Clear Picked Cave Surface', {
                      ...caveData,
                      pickedSurfaceOverride: null,
                    })
                  }
                  className="text-[10px] underline hover:text-white cursor-pointer"
                >
                  Clear Pick
                </button>
              </div>
            )}

            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
              {caveData.surfaceAssignments.map((a) => {
                const isPicked = caveData.pickedSurfaceOverride === a.surfaceClass;
                return (
                  <div
                    key={a.surfaceClass}
                    className={`p-2 rounded-[var(--radius-btn)] border text-xs space-y-1.5 ${
                      isPicked
                        ? 'bg-[#1a2733] border-[#38bdf8]'
                        : 'npanel-subsurface border-[#242a32]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-1.5 cursor-pointer min-w-0">
                        <input
                          type="checkbox"
                          checked={a.enabled}
                          onChange={(e) =>
                            updateSurfaceAssignment(a.surfaceClass, { enabled: e.target.checked })
                          }
                          className="accent-[#f59e0b]"
                        />
                        <span className="font-medium text-[#e6e8eb] truncate">{a.label}</span>
                      </label>
                      <select
                        value={a.materialId}
                        onChange={(e) =>
                          updateSurfaceAssignment(a.surfaceClass, { materialId: e.target.value })
                        }
                        className="bg-[#161a20] border border-[#2c343e] rounded-[var(--radius-input)] px-1.5 py-0.5 text-[11px] text-[#e6e8eb]"
                      >
                        {CAVE_MATERIALS.map((mat) => (
                          <option key={mat} value={mat}>
                            {mat}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Cave Colour Layers + Sand-to-Clay Substrate */}
          <section id="inspector-section-cave-layers" className="space-y-3 pt-4 border-t border-[#282e36]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
                Cave Colour &amp; Sand-to-Clay
              </span>
              <button
                type="button"
                onClick={addCaveColourLayer}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-btn)] bg-[#1f2c38] text-[#38bdf8] border border-[#33485e] text-[10px] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Layer</span>
              </button>
            </div>

            <div className="npanel-subsurface border border-[#242a32] rounded-[var(--radius-btn)] p-2.5 space-y-2">
              <SliderField
                label="Sand → Clay Mix"
                value={caveData.sandToClay.mixAmount}
                min={0}
                max={1}
                step={0.05}
                onChange={(mixAmount) =>
                  onChangeCaveData('Adjust Sand-to-Clay Substrate', {
                    ...caveData,
                    sandToClay: { ...caveData.sandToClay, mixAmount },
                  })
                }
              />
              <div className="flex justify-between text-[10px] text-[#7e8794]">
                <span>0.0 = Pure Sand</span>
                <span>1.0 = Pure Clay</span>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-[#20262e] text-xs">
                <span className="text-[#9aa3af]">Active Paint Color</span>
                <input
                  type="color"
                  value={caveData.activePaintColor}
                  onChange={(e) =>
                    onChangeCaveData('Set Cave Paint Color', {
                      ...caveData,
                      activePaintColor: e.target.value,
                    })
                  }
                  className="w-9 h-6 rounded border border-[#2c343e] bg-transparent cursor-pointer"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              {caveData.colourLayers.map((cl) => {
                const isActive = cl.id === caveData.activeColourLayerId;
                return (
                  <div
                    key={cl.id}
                    onClick={() =>
                      onChangeCaveData('Select Cave Colour Layer', {
                        ...caveData,
                        activeColourLayerId: cl.id,
                      })
                    }
                    className={`p-2 rounded-[var(--radius-btn)] border text-xs cursor-pointer space-y-1.5 ${
                      isActive
                        ? 'bg-[#1a222b] border-[#38bdf8]/70'
                        : 'npanel-subsurface border-[#242a32]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#e6e8eb] truncate">{cl.name}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onChangeCaveData('Toggle Cave Colour Layer', {
                              ...caveData,
                              colourLayers: caveData.colourLayers.map((x) =>
                                x.id === cl.id ? { ...x, visible: !x.visible } : x
                              ),
                            });
                          }}
                          className="p-1 text-[#9aa3af] hover:text-white cursor-pointer"
                        >
                          {cl.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Scalar Displacement Detail (Hidden by Default) + Live Cave Export */}
          <section id="inspector-section-cave-displacement" className="space-y-2.5 pt-4 border-t border-[#282e36]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
                Displacement Detail Layer
              </span>
              <button
                type="button"
                onClick={() =>
                  onChangeCaveData('Toggle Cave Displacement Visibility', {
                    ...caveData,
                    displacementDetail: {
                      ...caveData.displacementDetail,
                      visible: !caveData.displacementDetail.visible,
                    },
                  })
                }
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-btn)] border text-[10px] cursor-pointer ${
                  caveData.displacementDetail.visible
                    ? 'bg-[#1c2b28] text-[#34d399] border-[#2b4c42]'
                    : 'bg-[#181b20] text-[#8d96a3] border-[#282e36]'
                }`}
              >
                {caveData.displacementDetail.visible ? (
                  <>
                    <Eye className="w-3 h-3" />
                    <span>Visible</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3 h-3" />
                    <span>Hidden</span>
                  </>
                )}
              </button>
            </div>

            {caveData.displacementDetail.visible && (
              <SliderField
                label="Detail Paint Strength"
                value={caveData.displacementDetail.strength}
                min={0.05}
                max={1}
                step={0.05}
                onChange={(strength) =>
                  onChangeCaveData('Adjust Cave Displacement Strength', {
                    ...caveData,
                    displacementDetail: { ...caveData.displacementDetail, strength },
                  })
                }
              />
            )}

            <button
              type="button"
              onClick={onOpenCaveExportModal}
              className="w-full min-h-[38px] flex items-center justify-center gap-2 rounded-[var(--radius-btn)] bg-[#2b2419] hover:bg-[#382e1f] text-[#f59e0b] border border-[#524023] text-xs font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Cave Texture Export &amp; Live Preview...</span>
            </button>
          </section>
        </>
      )}

      {/* Spline Paths & Cave Tunnel Inspector */}
      {workspace === 'paths' && (
        <section id="inspector-section-paths" className="space-y-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] flex items-center gap-1.5">
            <Route className="w-3 h-3 text-[#f59e0b]" />
            <span>Spline Paths &amp; Tunnels ({paths.length})</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onFinishPath}
              className="min-h-[36px] flex items-center justify-center gap-1.5 py-1.5 rounded-[var(--radius-btn)] bg-[#1e232a] hover:bg-[#272e37] text-[#e6e8eb] border border-[#323a45] text-xs cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>New Spline</span>
            </button>
            <button
              type="button"
              onClick={onBakePaths}
              disabled={!paths.some((p) => p.kind !== 'cave-tunnel' && p.kind !== 'bridge' && p.points.length >= 2)}
              className="min-h-[36px] flex items-center justify-center gap-1.5 py-1.5 rounded-[var(--radius-btn)] bg-[#222b36] hover:bg-[#2b3746] disabled:opacity-40 text-[#38bdf8] border border-[#33485e] text-xs font-medium cursor-pointer"
            >
              <Mountain className="w-3.5 h-3.5" />
              <span>Bake to Terrain</span>
            </button>
          </div>

          {selectedPath && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={selectedPath.points.length < 2}
                onClick={() => onGeneratePathMesh(selectedPath.id)}
                className="min-h-[34px] flex items-center justify-center gap-1 rounded-[var(--radius-btn)] bg-[#1b222a] hover:bg-[#232c37] disabled:opacity-40 text-[#79d6f0] border border-[#2f4558] text-[11px] cursor-pointer"
              >
                <Box className="w-3.5 h-3.5" />
                <span>Generate Path Mesh</span>
              </button>
              <button
                type="button"
                disabled={selectedPath.kind !== 'cave-tunnel' || selectedPath.points.length < 2}
                onClick={() => onGenerateTunnelSdf(selectedPath.id)}
                className="min-h-[34px] flex items-center justify-center gap-1 rounded-[var(--radius-btn)] bg-[#2b2419] hover:bg-[#382e1f] disabled:opacity-40 text-[#f59e0b] border border-[#524023] text-[11px] font-medium cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Generate SDF Tunnel</span>
              </button>
            </div>
          )}

          {tunnelWarning && (
            <div className="flex items-start gap-2 p-2 rounded-[var(--radius-btn)] bg-[#2b1f14] border border-[#61421d] text-[11px] text-[#fbbf24]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{tunnelWarning}</span>
            </div>
          )}

          <div className="space-y-1.5 max-h-44 overflow-y-auto">
            {paths.length === 0 ? (
              <p className="text-xs text-[#7e8794] npanel-subsurface p-2.5 rounded-[var(--radius-btn)] border border-[#242931]">
                Click in the 3D viewport to place spline control points.
              </p>
            ) : (
              paths.map((p) => {
                const isSelected = selectedPath?.id === p.id;
                return (
                  <div
                    key={p.id}
                    onClick={() => onSelectPath(p.id)}
                    className={`flex items-center justify-between border rounded-[var(--radius-btn)] px-2.5 py-2 text-xs cursor-pointer ${
                      isSelected
                        ? 'bg-[#1a222b] border-[#38bdf8]/60'
                        : 'npanel-subsurface border-[#242931] hover:border-[#323a45]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#e6e8eb] truncate">{p.name}</div>
                      <div className="text-[11px] text-[#7e8794] tabular-nums capitalize">
                        {p.kind.replace('-', ' ')} · {p.points.length} pts · {p.width.toFixed(1)}m
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeletePath(p.id);
                      }}
                      aria-label={`Delete ${p.name}`}
                      className="p-1.5 text-[#8d96a3] hover:text-[#f43f5e] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {selectedPath && (
            <div className="space-y-2.5 pt-3 border-t border-[#242931]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] truncate">
                  Profile: {selectedPath.name}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onReversePath(selectedPath.id)}
                    title="Reverse point order"
                    className="px-1.5 py-0.5 rounded-[var(--radius-btn)] bg-[#191e24] border border-[#2c343e] text-[10px] text-[#c7cdd6] hover:text-white cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3 h-3 inline mr-1" />
                    Rev
                  </button>
                  <button
                    type="button"
                    onClick={() => onSmoothPath(selectedPath.id)}
                    title="Smooth intermediate points"
                    className="px-1.5 py-0.5 rounded-[var(--radius-btn)] bg-[#191e24] border border-[#2c343e] text-[10px] text-[#c7cdd6] hover:text-white cursor-pointer"
                  >
                    Smooth
                  </button>
                </div>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="text-[11px] text-[#9aa3af]">Path Kind</span>
                <select
                  value={selectedPath.kind}
                  onChange={(e) => onUpdatePath(selectedPath.id, { kind: e.target.value as PathKind })}
                  className="w-full bg-[#161a20] border border-[#2c343e] rounded-[var(--radius-input)] px-2 py-1 text-xs text-white"
                >
                  <option value="road">Road</option>
                  <option value="river">River</option>
                  <option value="footpath">Footpath</option>
                  <option value="shoreline">Shoreline</option>
                  <option value="bridge">Elevated Bridge (Mesh)</option>
                  <option value="cave-tunnel">Cave Tunnel (Swept SDF)</option>
                </select>
              </label>

              <SliderField
                label="Width"
                value={selectedPath.width}
                min={1.5}
                max={14}
                step={0.25}
                unit=" m"
                onChange={(width) => onUpdatePath(selectedPath.id, { width })}
              />
              <SliderField
                label="Shoulder / Blend Band"
                value={selectedPath.shoulderWidth}
                min={0.5}
                max={10}
                step={0.25}
                unit=" m"
                onChange={(shoulderWidth) => onUpdatePath(selectedPath.id, { shoulderWidth })}
              />
              <SliderField
                label="Elevation / Depth Offset"
                value={selectedPath.depthOffset}
                min={-4}
                max={4}
                step={0.05}
                unit=" m"
                onChange={(depthOffset) => onUpdatePath(selectedPath.id, { depthOffset })}
              />
              <SliderField
                label="Spline Tension"
                value={selectedPath.tension ?? 0.5}
                min={0}
                max={1}
                step={0.05}
                onChange={(tension) => onUpdatePath(selectedPath.id, { tension })}
              />

              {selectedPath.kind === 'cave-tunnel' && (
                <div className="space-y-2.5 pt-2 border-t border-[#242931]">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#f59e0b]">
                    Cave Tunnel Cross-Section
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[11px]">
                    {(['arched', 'circular', 'elliptical', 'rounded-box'] as TunnelProfileShape[]).map((sh) => (
                      <button
                        key={sh}
                        type="button"
                        onClick={() => onUpdatePath(selectedPath.id, { profileShape: sh })}
                        className={`min-h-[30px] rounded-[var(--radius-btn)] capitalize border cursor-pointer ${
                          (selectedPath.profileShape ?? 'arched') === sh
                            ? 'bg-[#2b2419] text-[#f59e0b] border-[#524023]'
                            : 'bg-[#111315] text-[#9aa3af] border-[#282e36]'
                        }`}
                      >
                        {sh.replace('-', ' ')}
                      </button>
                    ))}
                  </div>
                  <SliderField
                    label="Tunnel Height"
                    value={selectedPath.height ?? 3.8}
                    min={1.8}
                    max={10}
                    step={0.2}
                    unit=" m"
                    onChange={(height) => onUpdatePath(selectedPath.id, { height })}
                  />
                  <SliderField
                    label="Roof Curvature"
                    value={selectedPath.roofCurvature ?? 0.65}
                    min={0}
                    max={1}
                    step={0.05}
                    onChange={(roofCurvature) => onUpdatePath(selectedPath.id, { roofCurvature })}
                  />
                  <SliderField
                    label="Floor Flatness"
                    value={selectedPath.floorFlatness ?? 0.75}
                    min={0}
                    max={1}
                    step={0.05}
                    onChange={(floorFlatness) => onUpdatePath(selectedPath.id, { floorFlatness })}
                  />
                  <SliderField
                    label="Portal Rim Flare"
                    value={selectedPath.portalRadius ?? 1.2}
                    min={0}
                    max={4}
                    step={0.2}
                    unit=" m"
                    onChange={(portalRadius) => onUpdatePath(selectedPath.id, { portalRadius })}
                  />
                </div>
              )}

              {/* Control Points Editor */}
              <div className="pt-2 border-t border-[#242931]">
                <button
                  type="button"
                  onClick={() => setPointsExpanded((v) => !v)}
                  className="w-full flex items-center justify-between text-[11px] text-[#9aa3af] hover:text-white cursor-pointer"
                >
                  <span>Control Points ({selectedPath.points.length})</span>
                  {pointsExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
                {pointsExpanded && (
                  <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto">
                    {selectedPath.points.map((pt, idx) => (
                      <div
                        key={idx}
                        className="npanel-subsurface border border-[#242a32] rounded-[var(--radius-btn)] p-1.5 text-[11px] space-y-1"
                      >
                        <div className="flex items-center justify-between tabular-nums">
                          <span className="text-[#c7cdd6]">
                            #{idx + 1} ({pt.x.toFixed(1)}, {pt.y.toFixed(1)}, {pt.z.toFixed(1)})
                          </span>
                          <div className="flex items-center gap-1">
                            {idx < selectedPath.points.length - 1 && (
                              <button
                                type="button"
                                onClick={() => onInsertPathPoint(selectedPath.id, idx)}
                                title="Insert point after"
                                className="px-1 py-0.5 rounded bg-[#1b222a] text-[#38bdf8] cursor-pointer"
                              >
                                +
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={selectedPath.points.length <= 2}
                              onClick={() => onDeletePathPoint(selectedPath.id, idx)}
                              title="Delete point"
                              className="px-1 py-0.5 rounded bg-[#23191c] text-[#f43f5e] disabled:opacity-30 cursor-pointer"
                            >
                              ×
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          <label className="flex items-center justify-between gap-1 text-[10px] text-[#8d96a3]">
                            <span>Y</span>
                            <input
                              type="number"
                              step={0.25}
                              value={Number(pt.y.toFixed(2))}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                if (!Number.isFinite(val)) return;
                                const nextPts = selectedPath.points.map((p, i) =>
                                  i === idx ? { ...p, y: val } : p
                                );
                                onUpdatePath(selectedPath.id, { points: nextPts });
                              }}
                              className="w-14 bg-[#161a20] border border-[#2c343e] rounded px-1 py-0.5 text-right text-white tabular-nums"
                            />
                          </label>
                          <label className="flex items-center justify-between gap-1 text-[10px] text-[#8d96a3]">
                            <span>Chamber</span>
                            <input
                              type="number"
                              step={0.1}
                              min={0.5}
                              max={3}
                              value={Number((pt.chamberScale ?? 1).toFixed(2))}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                if (!Number.isFinite(val)) return;
                                const nextPts = selectedPath.points.map((p, i) =>
                                  i === idx ? { ...p, chamberScale: val } : p
                                );
                                onUpdatePath(selectedPath.id, { points: nextPts });
                              }}
                              className="w-14 bg-[#161a20] border border-[#2c343e] rounded px-1 py-0.5 text-right text-white tabular-nums"
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Scatter Rules Inspector */}
      {workspace === 'scatter' && (
        <section id="inspector-section-scatter" className="space-y-3 pt-4 border-t border-[#282e36]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] flex items-center justify-between">
            <span>Rule-Based Scatter</span>
            <span className="text-[#a78bfa] tabular-nums">{scatterCount} total</span>
          </div>

          <SliderField
            label="Density"
            value={scatterRules.density}
            min={0.05}
            max={1}
            step={0.05}
            onChange={(density) => onChangeScatterRules({ density })}
          />
          <SliderField
            label="Min Slope"
            value={scatterRules.minSlopeDeg}
            min={0}
            max={45}
            step={1}
            unit="°"
            onChange={(minSlopeDeg) => onChangeScatterRules({ minSlopeDeg })}
          />
          <SliderField
            label="Max Slope"
            value={scatterRules.maxSlopeDeg}
            min={5}
            max={75}
            step={1}
            unit="°"
            onChange={(maxSlopeDeg) => onChangeScatterRules({ maxSlopeDeg })}
          />
          <SliderField
            label="Min Spacing"
            value={scatterRules.minSpacing}
            min={1.5}
            max={12}
            step={0.5}
            unit=" m"
            onChange={(minSpacing) => onChangeScatterRules({ minSpacing })}
          />

          <div className="flex gap-1.5 pt-1">
            <button
              type="button"
              onClick={onRunAutoScatter}
              className="flex-1 min-h-[38px] flex items-center justify-center gap-1.5 py-2 rounded-[var(--radius-btn)] bg-[#241f33] hover:bg-[#2f2844] text-[#a78bfa] border border-[#453966] text-xs font-medium cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Populate</span>
            </button>
            <button
              type="button"
              onClick={onClearScatter}
              className="min-h-[38px] min-w-[38px] grid place-items-center rounded-[var(--radius-btn)] bg-[#1d171a] hover:bg-[#291e23] text-[#f43f5e] border border-[#452631] text-xs cursor-pointer"
              title="Clear all scatter instances"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      )}

      {/* Environment, Water Level Controls, Ocean Modifier & Atmosphere Inspector */}
      {workspace === 'environment' && (
        <section id="inspector-section-environment" className="space-y-4">
          {(() => {
            const waterMode = resolveWaterSurfaceMode(environment);
            const oceanMod = normalizeOceanModifier(
              environment.oceanModifier,
              environment.oceanSeed ?? 7421
            );
            const radiusInfo = clampWaterRadius(
              environment.waterRadius ?? LANDSCAPE_WATER_BASE_RADIUS,
              LANDSCAPE_WATER_BASE_RADIUS
            );
            const addedOceanDistance = resolveOceanAddedDistance(
              environment.waterRadius,
              LANDSCAPE_WATER_BASE_RADIUS
            );
            const subdivInfo = capOceanSubdivision(
              oceanMod.subdivision,
              environment.qualityTier,
              isSoftwareGl
            );
            const cloudLayers = environment.cloudLayers ?? DEFAULT_CLOUD_LAYERS;
            const updateOceanMod = (patch: Partial<OceanModifierSettings>) => {
              onChangeEnvironment({
                oceanModifier: { ...oceanMod, ...patch },
                ...(patch.seed !== undefined ? { oceanSeed: patch.seed } : {}),
              });
            };
            return (
              <>
                <section className="space-y-3 rounded-[var(--radius-panel)] border border-[#2b3541] bg-[#11161c] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#dce3eb]">Sky &amp; Clouds</div>
                      <p className="text-[10px] text-[#8d96a3]">One primary sky mode at a time · no volumetric clouds.</p>
                    </div>
                    <select aria-label="Primary sky mode" value={environment.skyMode ?? 'procedural'} onChange={(event) => onChangeEnvironment({ skyMode: event.target.value as EnvironmentSkyMode })} className="max-w-[155px] min-h-8 px-2 rounded bg-[#1a2027] border border-[#354252] text-xs text-[#e6e8eb]">
                      <option value="procedural">Procedural Atmosphere</option>
                      <option value="cube">Six-Face Skybox</option>
                      <option value="cross">Blender Left Cross</option>
                      <option value="hdri">HDRI / Panorama</option>
                      <option value="gradient">Custom Gradient</option>
                      <option value="space">Space / Starfield</option>
                    </select>
                  </div>

                  {environment.skyMode === 'cube' && (
                    <div className="space-y-2">
                      <p className="text-[10px] text-[#8d96a3]">Load the six square cube faces.</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([
                          ['px', '+X · Right'], ['nx', '−X · Left'], ['py', '+Y · Top'],
                          ['ny', '−Y · Bottom'], ['pz', '+Z · Front'], ['nz', '−Z · Back'],
                        ] as Array<[CubeMapFace, string]>).map(([face, label]) => (
                          <label key={face} className="min-h-9 flex items-center justify-center rounded border border-[#303b48] bg-[#1a222b] text-[10px] text-[#c7d2df] cursor-pointer">
                            {label}{environment.skyCubeFaces?.[face] ? ' ✓' : ' +'}
                            <input type="file" accept="image/*" className="hidden" onChange={(event) => void importCubeFace(face, event.target.files?.[0])} />
                          </label>
                        ))}
                      </div>
                      <div className="text-[10px] text-[#8d96a3]">{Object.values(environment.skyCubeFaces ?? {}).filter(Boolean).length}/6 cube faces loaded.</div>
                    </div>
                  )}

                  {environment.skyMode === 'cross' && (
                    <div className="space-y-2">
                      <p className="text-[10px] text-[#8d96a3]">Import one stitched 4×3 cube cross, then right-click UV squares to assign faces and rotate them.</p>
                      <div className="flex flex-wrap gap-2">
                        <label className="min-h-8 px-3 inline-flex items-center rounded bg-[#1a222b] border border-[#354252] text-xs text-[#c7d2df] cursor-pointer">
                          Import Left-Cross Image
                          <input type="file" accept="image/*" className="hidden" onChange={(event) => void importCrossImage(event.target.files?.[0])} />
                        </label>
                        <button type="button" disabled={!environment.skyCrossImageDataUrl} onClick={() => setCubeCrossOpen(true)} className="min-h-8 px-3 rounded bg-[#222b36] border border-[#33485e] text-xs text-[#9dddf5] disabled:opacity-40">Fit / Assign Faces</button>
                      </div>
                      {environment.skyCrossImageDataUrl && <div className="text-[10px] text-[#34d399]">Cross image embedded in the project.</div>}
                    </div>
                  )}

                  {environment.skyMode === 'hdri' && (
                    <div className="space-y-2">
                      <p className="text-[10px] text-[#8d96a3]">Load an equirectangular panorama. Radiance .HDR files use linear colour; common image panoramas are treated as sRGB.</p>
                      <label className="min-h-8 px-3 inline-flex items-center rounded bg-[#1a222b] border border-[#354252] text-xs text-[#c7d2df] cursor-pointer">
                        Import Panorama / .HDR
                        <input type="file" accept=".hdr,image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => void importHdriImage(event.target.files?.[0])} />
                      </label>
                      {environment.skyHdriDataUrl && <span className="ml-2 text-[10px] text-[#34d399]">Panorama loaded · {environment.skyHdriFormat === 'hdr' ? 'HDR' : 'LDR preview'}</span>}
                    </div>
                  )}

                  {environment.skyMode === 'procedural' && (
                    <div className="grid grid-cols-2 gap-2">
                      <SliderField label="Turbidity" value={environment.skyTurbidity ?? 3} min={1} max={20} step={0.5} onChange={(skyTurbidity) => onChangeEnvironment({ skyTurbidity })} />
                      <SliderField label="Rayleigh" value={environment.skyRayleigh ?? 2} min={0} max={4} step={0.1} onChange={(skyRayleigh) => onChangeEnvironment({ skyRayleigh })} />
                      <SliderField label="Mie Coefficient" value={environment.skyMieCoefficient ?? 0.005} min={0} max={0.03} step={0.001} onChange={(skyMieCoefficient) => onChangeEnvironment({ skyMieCoefficient })} />
                      <SliderField label="Mie Direction" value={environment.skyMieDirectionalG ?? 0.8} min={0} max={0.99} step={0.01} onChange={(skyMieDirectionalG) => onChangeEnvironment({ skyMieDirectionalG })} />
                    </div>
                  )}

                  {environment.skyMode === 'gradient' && (
                    <div className="grid grid-cols-3 gap-2 text-[10px] text-[#9aa3af]">
                      {([
                        ['Horizon', 'skyHorizonColor', '#e6a16c'],
                        ['Zenith', 'skyZenithColor', '#3976ad'],
                        ['Nadir', 'skyNadirColor', '#6d8190'],
                      ] as Array<[string, 'skyHorizonColor' | 'skyZenithColor' | 'skyNadirColor', string]>).map(([label, key, fallback]) => (
                        <label key={key} className="flex items-center justify-between gap-1">{label}<input type="color" value={environment[key] ?? fallback} onChange={(event) => onChangeEnvironment({ [key]: event.target.value })} className="w-8 h-6 bg-transparent" /></label>
                      ))}
                    </div>
                  )}

                  {environment.skyMode === 'space' && (
                    <SliderField label="Star Intensity" value={environment.skyStarIntensity ?? 1} min={0} max={3} step={0.1} onChange={(skyStarIntensity) => onChangeEnvironment({ skyStarIntensity })} />
                  )}

                  {skyImportError && <p role="alert" className="text-[10px] text-[#fca5a5]">{skyImportError}</p>}
                  <p className="text-[10px] text-[#7e8794]">Images are embedded in .earth project data; each import is limited to 16 MB.</p>
                </section>

                <section className="space-y-3 rounded-[var(--radius-panel)] border border-[#2b3541] bg-[#11161c] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#dce3eb]">Flat-Plane Cloud Layers</div>
                      <p className="text-[10px] text-[#8d96a3]">Three lightweight GPU shader layers; no volumetric simulation.</p>
                    </div>
                    <input type="checkbox" aria-label="Enable cloud layers" checked={environment.cloudsEnabled !== false} onChange={(event) => onChangeEnvironment({ cloudsEnabled: event.target.checked })} className="accent-[#38bdf8] w-4 h-4" />
                  </div>
                  {environment.cloudsEnabled !== false && cloudLayers.map((layer) => (
                    <details key={layer.id} open={layer.id === 'cloud-low'} className="rounded border border-[#26313d] bg-[#151c24] p-2 space-y-2">
                      <summary className="cursor-pointer text-[11px] text-[#c7d2df]">{layer.name} · {layer.type}</summary>
                      <div className="flex items-center justify-between gap-2 text-[10px] text-[#9aa3af]">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer rounded border border-[#354252] px-2 py-1 bg-[#1a222b]">
                          {layer.textureName ? 'Cloud Image ✓' : 'Import Cloud Texture'}
                          <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (event) => {
                            const file = event.target.files?.[0];
                            if (!file) return;
                            try {
                              const textureDataUrl = await readEnvironmentFile(file);
                              onChangeEnvironment({ cloudLayers: cloudLayers.map((item) => item.id === layer.id ? { ...item, textureDataUrl, textureName: file.name } : item) });
                              setSkyImportError(null);
                            } catch (error) {
                              setSkyImportError(error instanceof Error ? error.message : 'Cloud texture import failed.');
                            }
                          }} />
                        </label>
                        {layer.textureDataUrl && (
                          <button type="button" onClick={() => onChangeEnvironment({ cloudLayers: cloudLayers.map((item) => item.id === layer.id ? { ...item, textureDataUrl: undefined, textureName: undefined } : item) })} className="text-[#fca5a5] underline">Use procedural noise</button>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-[#9aa3af]">
                        <label className="flex items-center gap-2"><input type="checkbox" checked={layer.enabled} onChange={(event) => onChangeEnvironment({ cloudLayers: cloudLayers.map((item) => item.id === layer.id ? { ...item, enabled: event.target.checked } : item) })} />Visible</label>
                        <select value={layer.type} onChange={(event) => onChangeEnvironment({ cloudLayers: cloudLayers.map((item) => item.id === layer.id ? { ...item, type: event.target.value as EnvironmentCloudLayer['type'] } : item) })} className="bg-[#1a222b] border border-[#354252] rounded px-1.5 py-1 text-[10px]"><option value="cumulus">Cumulus</option><option value="stratus">Stratus</option><option value="cirrus">Cirrus</option></select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <SliderField label="Coverage" value={layer.coverage} min={0.05} max={0.95} step={0.02} onChange={(coverage) => onChangeEnvironment({ cloudLayers: cloudLayers.map((item) => item.id === layer.id ? { ...item, coverage } : item) })} />
                        <SliderField label="Opacity" value={layer.opacity} min={0} max={1} step={0.05} onChange={(opacity) => onChangeEnvironment({ cloudLayers: cloudLayers.map((item) => item.id === layer.id ? { ...item, opacity } : item) })} />
                        <SliderField label="Scale" value={layer.scale} min={0.5} max={24} step={0.5} onChange={(scale) => onChangeEnvironment({ cloudLayers: cloudLayers.map((item) => item.id === layer.id ? { ...item, scale } : item) })} />
                        <SliderField label="Softness" value={layer.softness} min={0.05} max={1} step={0.05} onChange={(softness) => onChangeEnvironment({ cloudLayers: cloudLayers.map((item) => item.id === layer.id ? { ...item, softness } : item) })} />
                        <SliderField label="Altitude" value={layer.altitude} min={20} max={900} step={5} unit=" m" onChange={(altitude) => onChangeEnvironment({ cloudLayers: cloudLayers.map((item) => item.id === layer.id ? { ...item, altitude } : item) })} />
                        <SliderField label="Cloud Speed" value={layer.speed} min={0} max={0.08} step={0.001} onChange={(speed) => onChangeEnvironment({ cloudLayers: cloudLayers.map((item) => item.id === layer.id ? { ...item, speed } : item) })} />
                      </div>
                      <SliderField label="Wind Direction" value={layer.windDirectionDeg} min={0} max={360} step={5} unit="°" onChange={(windDirectionDeg) => onChangeEnvironment({ cloudLayers: cloudLayers.map((item) => item.id === layer.id ? { ...item, windDirectionDeg } : item) })} />
                    </details>
                  ))}
                </section>



                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
                  Water Level Controls
                </div>

                <label className="flex items-center justify-between text-xs cursor-pointer">
                  <span className="text-[#c7cdd6]">Enable Water Surface</span>
                  <input
                    type="checkbox"
                    checked={environment.waterEnabled}
                    onChange={(e) => onChangeEnvironment({ waterEnabled: e.target.checked })}
                    className="accent-[#38bdf8] w-4 h-4"
                  />
                </label>

                {environment.waterEnabled && (
                  <div className="space-y-3 npanel-subsurface border border-[#242a32] rounded-[var(--radius-btn)] p-2.5">
                    <SliderField
                      label="Water Elevation"
                      value={environment.waterLevel}
                      min={-6}
                      max={16}
                      step={0.2}
                      unit=" m"
                      onChange={(waterLevel) => onChangeEnvironment({ waterLevel })}
                    />

                    <SliderField
                      label="Opacity"
                      value={environment.waterOpacity ?? 0.8}
                      min={0.05}
                      max={0.98}
                      step={0.02}
                      onChange={(waterOpacity) => onChangeEnvironment({ waterOpacity })}
                    />

                    {/* Outward Ocean Distance Extension beyond Landscape Perimeter */}
                    <div className="space-y-1.5 pt-1.5 border-t border-[#20262e]">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <label htmlFor="water-radius-input" className="text-[#9aa3af]">
                          Ocean Distance (+ Outward)
                        </label>
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-[#7e8794] tabular-nums">
                            {LANDSCAPE_WATER_BASE_RADIUS} +
                          </span>
                          <input
                            id="water-radius-input"
                            type="number"
                            min={0}
                            max={MAX_ADDED_OCEAN_DISTANCE}
                            step={1}
                            value={Math.round(addedOceanDistance * 10) / 10}
                            onChange={(e) => {
                              const raw = parseFloat(e.target.value);
                              if (Number.isFinite(raw)) {
                                onChangeEnvironment({
                                  waterRadius:
                                    LANDSCAPE_WATER_BASE_RADIUS + Math.max(0, raw),
                                });
                              }
                            }}
                            className="w-16 bg-[#161a20] border border-[#2c343e] rounded-[var(--radius-input)] px-1.5 py-0.5 text-xs text-right text-[#e6e8eb] tabular-nums"
                          />
                          <span className="text-[11px] text-[#7e8794]">m</span>
                        </div>
                      </div>
                      <input
                        type="range"
                        aria-label="Ocean Distance Extension Slider"
                        min={0}
                        max={256}
                        step={2}
                        value={Math.min(256, addedOceanDistance)}
                        onChange={(e) =>
                          onChangeEnvironment({
                            waterRadius:
                              LANDSCAPE_WATER_BASE_RADIUS + parseFloat(e.target.value),
                          })
                        }
                        className="w-full studio-slider"
                      />
                      <div className="text-[10.5px] text-[#8d96a3] flex items-center justify-between tabular-nums">
                        <span>
                          Total radius:{' '}
                          <strong className="text-[#38bdf8]">
                            {radiusInfo.effective.toFixed(1)} m
                          </strong>
                        </span>
                        <span>Landscape min: {radiusInfo.baseRadius} m</span>
                      </div>
                      {radiusInfo.clamped && (
                        <div className="text-[10.5px] text-[#f59e0b]">
                          Adjusted to safe range ({radiusInfo.baseRadius}–{radiusInfo.maxRadius} m total radius).
                        </div>
                      )}
                    </div>

                    {/* Independent Wave Animation & Texture Animation toggles */}
                    <div className="space-y-2 pt-2 border-t border-[#20262e]">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
                        Animation Controls
                      </div>
                      <div className="text-[10px] font-semibold text-[#9aa3af]">Water Animation</div>

                      <label
                        className={`flex items-start justify-between gap-2 text-xs ${
                          waterMode === 'plane' ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                        }`}
                      >
                        <div>
                          <div className="text-[#c7cdd6]">Wave Animation</div>
                          <div className="text-[10px] text-[#7e8794]">
                            {waterMode === 'plane'
                              ? 'Unavailable in Plane mode (plane remains flat)'
                              : 'Animates Ocean wave vertex displacement'}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          aria-label="Wave Animation"
                          disabled={waterMode === 'plane'}
                          checked={waterMode === 'ocean' && Boolean(environment.waterWaveAnimation)}
                          onChange={(e) =>
                            onChangeEnvironment({ waterWaveAnimation: e.target.checked })
                          }
                          className="accent-[#38bdf8] w-4 h-4 mt-0.5 shrink-0"
                        />
                      </label>

                      <label className="flex items-start justify-between gap-2 text-xs cursor-pointer">
                        <div>
                          <div className="text-[#c7cdd6]">Texture Animation</div>
                          <div className="text-[10px] text-[#7e8794]">
                            Animates surface ripple sheen independently
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          aria-label="Texture Animation"
                          checked={Boolean(environment.waterTextureAnimation)}
                          onChange={(e) =>
                            onChangeEnvironment({ waterTextureAnimation: e.target.checked })
                          }
                          className="accent-[#38bdf8] w-4 h-4 mt-0.5 shrink-0"
                        />
                      </label>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-[#20262e]">
                      <div className="text-[10px] font-semibold text-[#9aa3af]">Environment Animation</div>
                      <label className="flex items-center justify-between text-xs text-[#c7cdd6]">
                        <span>Enable Environment Animation</span>
                        <input type="checkbox" aria-label="Enable environment animation" checked={Boolean(environment.environmentAnimationEnabled)} onChange={(event) => onChangeEnvironment({ environmentAnimationEnabled: event.target.checked })} className="accent-[#38bdf8] w-4 h-4" />
                      </label>
                      <label className="flex items-center justify-between text-xs text-[#c7cdd6]">
                        <span>Cloud Animation</span>
                        <input type="checkbox" aria-label="Cloud animation" disabled={!environment.environmentAnimationEnabled || environment.cloudsEnabled === false} checked={Boolean(environment.cloudAnimationEnabled)} onChange={(event) => onChangeEnvironment({ cloudAnimationEnabled: event.target.checked })} className="accent-[#38bdf8] w-4 h-4" />
                      </label>
                      <label className="flex items-center justify-between text-xs text-[#c7cdd6]">
                        <span>Day / Night Sun Cycle</span>
                        <input type="checkbox" aria-label="Sun day-night animation" disabled={!environment.environmentAnimationEnabled} checked={Boolean(environment.sunAnimationEnabled)} onChange={(event) => onChangeEnvironment({ sunAnimationEnabled: event.target.checked })} className="accent-[#38bdf8] w-4 h-4" />
                      </label>
                      <SliderField label="Sun Cycle Speed" value={environment.sunAnimationSpeed ?? 0.15} min={0.02} max={2} step={0.02} onChange={(sunAnimationSpeed) => onChangeEnvironment({ sunAnimationSpeed })} />
                    </div>

                    <SliderField
                      label="Texture Flow Speed"
                      value={environment.waterWaveSpeed ?? 1}
                      min={0.05}
                      max={3}
                      step={0.05}
                      onChange={(waterWaveSpeed) => onChangeEnvironment({ waterWaveSpeed })}
                    />
                    <SliderField
                      label="Texture Detail Scale"
                      value={environment.waterWaveScale ?? 1}
                      min={0.1}
                      max={4}
                      step={0.1}
                      onChange={(waterWaveScale) => onChangeEnvironment({ waterWaveScale })}
                    />

                    <div className="grid grid-cols-2 gap-2 text-xs pt-1.5 border-t border-[#20262e]">
                      <label className="flex items-center justify-between">
                        <span className="text-[#9aa3af]">Shallow Tint</span>
                        <input
                          type="color"
                          value={environment.waterTint ?? '#2c7e9c'}
                          onChange={(e) => onChangeEnvironment({ waterTint: e.target.value })}
                          className="w-8 h-6 rounded border border-[#2c343e] bg-transparent cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center justify-between">
                        <span className="text-[#9aa3af]">Deep Tint</span>
                        <input
                          type="color"
                          value={environment.waterDeepTint ?? '#0e3550'}
                          onChange={(e) => onChangeEnvironment({ waterDeepTint: e.target.value })}
                          className="w-8 h-6 rounded border border-[#2c343e] bg-transparent cursor-pointer"
                        />
                      </label>
                    </div>

                    <SliderField
                      label="Roughness"
                      value={environment.waterRoughness ?? 0.14}
                      min={0.02}
                      max={0.6}
                      step={0.02}
                      onChange={(waterRoughness) => onChangeEnvironment({ waterRoughness })}
                    />
                    <SliderField
                      label="Reflection Strength"
                      value={environment.waterReflectionStrength ?? 0.75}
                      min={0}
                      max={1.5}
                      step={0.05}
                      onChange={(waterReflectionStrength) =>
                        onChangeEnvironment({ waterReflectionStrength })
                      }
                    />
                    <SliderField
                      label="Shore Transition Depth"
                      value={environment.waterShoreDepth ?? 2.4}
                      min={0.4}
                      max={6.5}
                      step={0.2}
                      unit=" m"
                      onChange={(waterShoreDepth) => onChangeEnvironment({ waterShoreDepth })}
                    />
                  </div>
                )}

                {/* Modifier Stack: Ocean Modifier */}
                <div className="space-y-2.5 npanel-subsurface border border-[#242a32] rounded-[var(--radius-btn)] p-2.5">
                  <div className="flex items-center justify-between">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
                      Modifier Stack · Ocean Modifier
                    </div>
                    <span className="text-[10px] text-[#8d96a3] capitalize">
                      {waterMode}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1 text-xs" role="radiogroup" aria-label="Water Surface Mode">
                    {(['plane', 'ocean'] as WaterSurfaceMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        role="radio"
                        aria-checked={waterMode === m}
                        onClick={() => onChangeEnvironment({ waterSurfaceMode: m })}
                        className={`min-h-[34px] rounded-[var(--radius-btn)] capitalize border cursor-pointer ${
                          waterMode === m
                            ? 'bg-[#222b36] text-[#38bdf8] border-[#33485e] font-medium'
                            : 'bg-[#111315] text-[#9aa3af] border-[#282e36] hover:text-white'
                        }`}
                      >
                        {m === 'plane' ? 'Plane (Flat)' : 'Ocean (Waves)'}
                      </button>
                    ))}
                  </div>

                  {waterMode === 'plane' ? (
                    <p className="text-[11px] text-[#8d96a3] leading-relaxed">
                      Flat 1×1 water plane without wave subdivisions or vertex displacement.
                      Texture Animation remains available above.
                    </p>
                  ) : (
                    <div className="space-y-2.5 pt-1">
                      <SliderField
                        label={`Subdivision (${subdivInfo.effective}×${subdivInfo.effective}${
                          subdivInfo.wasCapped ? ` · cap ${subdivInfo.cap}` : ''
                        })`}
                        value={oceanMod.subdivision}
                        min={8}
                        max={96}
                        step={4}
                        onChange={(subdivision) => updateOceanMod({ subdivision })}
                      />
                      <SliderField
                        label="Wave Scale / Length"
                        value={oceanMod.waveScale}
                        min={0.2}
                        max={4.0}
                        step={0.1}
                        onChange={(waveScale) => updateOceanMod({ waveScale })}
                      />
                      <SliderField
                        label="Wave Amplitude"
                        value={oceanMod.waveAmplitude}
                        min={0}
                        max={1.5}
                        step={0.05}
                        unit=" m"
                        onChange={(waveAmplitude) => updateOceanMod({ waveAmplitude })}
                      />
                      <SliderField
                        label="Wave Direction"
                        value={oceanMod.waveDirectionDeg}
                        min={0}
                        max={360}
                        step={5}
                        unit="°"
                        onChange={(waveDirectionDeg) => updateOceanMod({ waveDirectionDeg })}
                      />
                      <SliderField
                        label="Wave Speed"
                        value={oceanMod.waveSpeed}
                        min={0.1}
                        max={3.0}
                        step={0.1}
                        onChange={(waveSpeed) => updateOceanMod({ waveSpeed })}
                      />
                      <SliderField
                        label="Wave Detail (Octaves)"
                        value={oceanMod.waveDetail}
                        min={1}
                        max={4}
                        step={1}
                        onChange={(waveDetail) => updateOceanMod({ waveDetail })}
                      />
                      <div className="flex items-center justify-between pt-1 border-t border-[#20262e] text-[11px]">
                        <span className="text-[#8d96a3] tabular-nums">
                          Seed: {oceanMod.seed}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateOceanMod({
                              seed: Math.floor(Math.random() * 89999) + 1000,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-btn)] bg-[#1b222a] border border-[#2f3945] text-[#c7cdd6] hover:text-white cursor-pointer"
                        >
                          <Shuffle className="w-3 h-3" />
                          <span>Reroll Seed</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            );
          })()}

          <SliderField
            label="Sun Azimuth"
            value={environment.sunAzimuth}
            min={0}
            max={360}
            step={2}
            unit="°"
            onChange={(sunAzimuth) => onChangeEnvironment({ sunAzimuth })}
          />

          <SliderField
            label="Sun Elevation"
            value={environment.sunElevation}
            min={5}
            max={85}
            step={1}
            unit="°"
            onChange={(sunElevation) => onChangeEnvironment({ sunElevation })}
          />

          <div className="grid grid-cols-2 gap-3 items-center">
            <label className="flex items-center justify-between text-xs text-[#9aa3af]">Sun Colour
              <input type="color" value={environment.sunColor ?? '#ffffff'} onChange={(event) => onChangeEnvironment({ sunColor: event.target.value })} className="w-9 h-7 bg-transparent" />
            </label>
            <SliderField label="Sun Intensity" value={environment.sunIntensity ?? 3.3} min={0} max={8} step={0.1} onChange={(sunIntensity) => onChangeEnvironment({ sunIntensity })} />
          </div>

          <SliderField
            label="Atmospheric Fog"
            value={environment.fogDensity * 1000}
            min={0}
            max={12}
            step={0.2}
            onChange={(v) => onChangeEnvironment({ fogDensity: v / 1000 })}
          />

          <SliderField
            label="Exposure"
            value={environment.exposure}
            min={0.6}
            max={1.8}
            step={0.05}
            onChange={(exposure) => onChangeEnvironment({ exposure })}
          />

          <div className="space-y-1.5 pt-2 border-t border-[#282e36]">
            <div className="text-xs text-[#9aa3af]">Renderer Quality Tier</div>
            <div className="grid grid-cols-3 gap-1">
              {(['basic', 'standard', 'advanced'] as QualityTier[]).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => onChangeEnvironment({ qualityTier: tier })}
                  className={`min-h-[34px] rounded-[var(--radius-btn)] text-xs capitalize border cursor-pointer ${
                    environment.qualityTier === tier
                      ? 'bg-[#222b36] text-[#38bdf8] border-[#33485e]'
                      : 'bg-[#111315] text-[#9aa3af] border-[#282e36] hover:text-white'
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Export & Interchange Inspector */}
      {workspace === 'export' && (
        <section id="inspector-section-export" className="space-y-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
            3D Scene Export Components
          </div>

          <div className="npanel-subsurface border border-[#242a32] rounded-[var(--radius-btn)] p-2.5 space-y-2.5 text-xs">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[#c7cdd6]">Include Terrain Height Surface</span>
              <input
                type="checkbox"
                checked={exportOptions.includeTerrainHeight}
                onChange={(e) =>
                  onChangeExportOptions({ includeTerrainHeight: e.target.checked })
                }
                className="accent-[#38bdf8] w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[#c7cdd6]">Include Water-Level Surface</span>
              <input
                type="checkbox"
                checked={exportOptions.includeWaterSurface}
                onChange={(e) =>
                  onChangeExportOptions({ includeWaterSurface: e.target.checked })
                }
                className="accent-[#38bdf8] w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer pt-1.5 border-t border-[#20262e]">
              <span className="text-[#e6e8eb] font-medium">
                Four-Sided Clay Perimeter Fill
              </span>
              <input
                type="checkbox"
                checked={exportOptions.perimeterFill.enabled}
                onChange={(e) =>
                  onChangeExportOptions({
                    perimeterFill: {
                      ...exportOptions.perimeterFill,
                      enabled: e.target.checked,
                    },
                  })
                }
                className="accent-[#f59e0b] w-4 h-4"
              />
            </label>

            <div className="space-y-2 pt-1.5 border-t border-[#20262e]">
              <label className="flex items-center justify-between text-[11px] cursor-pointer">
                <span className="text-[#9aa3af]">Preview Closure in Viewport</span>
                <input
                  type="checkbox"
                  checked={exportOptions.perimeterFill.previewInViewport}
                  onChange={(e) =>
                    onChangeExportOptions({
                      perimeterFill: {
                        ...exportOptions.perimeterFill,
                        previewInViewport: e.target.checked,
                      },
                    })
                  }
                  className="accent-[#38bdf8] w-4 h-4"
                />
              </label>

              <SliderField
                label="Bottom Level"
                value={exportOptions.perimeterFill.bottomLevel}
                min={-16}
                max={12}
                step={0.5}
                unit=" m"
                onChange={(bottomLevel) =>
                  onChangeExportOptions({
                    perimeterFill: {
                      ...exportOptions.perimeterFill,
                      bottomLevel,
                    },
                  })
                }
              />

              <SliderField
                label="Downward Depth"
                value={exportOptions.perimeterFill.downwardDepth}
                min={0.5}
                max={24}
                step={0.5}
                unit=" m"
                onChange={(downwardDepth) =>
                  onChangeExportOptions({
                    perimeterFill: {
                      ...exportOptions.perimeterFill,
                      downwardDepth,
                    },
                  })
                }
              />

              <SliderField
                label="Outward Extension"
                value={exportOptions.perimeterFill.outwardExtension}
                min={0}
                max={12}
                step={0.25}
                unit=" m"
                onChange={(outwardExtension) =>
                  onChangeExportOptions({
                    perimeterFill: {
                      ...exportOptions.perimeterFill,
                      outwardExtension,
                    },
                  })
                }
              />

              <div className="text-[10.5px] text-[#8d96a3] bg-[#101419] border border-[#222933] rounded-[var(--radius-input)] p-2 space-y-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-sm border border-[#7c533c] shrink-0"
                    style={{ backgroundColor: '#9e5c3e' }}
                  />
                  <span className="text-[#c7cdd6] truncate">
                    Dedicated material: {PURE_CLAY_MATERIAL_NAME}
                  </span>
                </div>
                <div className="text-[10px] text-[#7e8794]">
                  Pure-clay base texture isolated on extruded perimeter depth only (never blended into terrain materials).
                </div>
                {perimeterReport && (
                  <div className="pt-1 border-t border-[#1e242c] tabular-nums space-y-0.5 text-[10px]">
                    <div className={perimeterReport.valid ? 'text-[#34d399]' : 'text-[#f43f5e]'}>
                      {perimeterReport.valid
                        ? `Valid 4-sided closure · ${perimeterReport.triangleCount} tris · corner gap ${perimeterReport.cornerGapMax.toFixed(3)}m`
                        : `Closure warning: ${perimeterReport.invertedWindingCount} inverted faces`}
                    </div>
                    <div className="text-[#9aa3af]">
                      X [{perimeterReport.bounds.minX.toFixed(1)}..{perimeterReport.bounds.maxX.toFixed(1)}] ·
                      Y [{perimeterReport.bounds.minY.toFixed(1)}..{perimeterReport.bounds.maxY.toFixed(1)}] ·
                      Z [{perimeterReport.bounds.minZ.toFixed(1)}..{perimeterReport.bounds.maxZ.toFixed(1)}] m
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onExportGlb(true)}
            className="w-full min-h-[40px] flex items-center justify-center gap-2 py-2.5 rounded-[var(--radius-btn)] bg-[#222b36] hover:bg-[#2a3645] text-[#38bdf8] border border-[#33485e] text-xs font-medium cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export GLB (Binary glTF 2.0)</span>
          </button>

          <button
            type="button"
            onClick={() => onExportGlb(false)}
            className="w-full min-h-[40px] flex items-center justify-center gap-2 py-2 rounded-[var(--radius-btn)] bg-[#1b1f25] hover:bg-[#232830] text-[#e6e8eb] border border-[#2d343e] text-xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export glTF (JSON)</span>
          </button>

          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] pt-3 border-t border-[#282e36]">
            Texture Bakes &amp; Pixel Selection
          </div>

          <button
            type="button"
            onClick={onBakeCompositeMixer}
            className="w-full min-h-[38px] flex items-center justify-center gap-2 rounded-[var(--radius-btn)] bg-[#1c2b28] hover:bg-[#233833] text-[#34d399] border border-[#2b4c42] text-xs font-medium cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Bake Terrain Composite Maps</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenPixelSelection('terrain')}
            className="w-full min-h-[38px] flex items-center justify-center gap-2 rounded-[var(--radius-btn)] bg-[#1b222a] hover:bg-[#232c37] text-[#79d6f0] border border-[#2f4558] text-xs font-medium cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Export Selected Terrain Pixels...</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenPixelSelection('cave')}
            className="w-full min-h-[38px] flex items-center justify-center gap-2 rounded-[var(--radius-btn)] bg-[#2b2419] hover:bg-[#382e1f] text-[#f59e0b] border border-[#524023] text-xs font-medium cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Export Selected Cave Pixels...</span>
          </button>

          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] pt-3 border-t border-[#282e36]">
            Heightfield &amp; Project Data
          </div>

          <button
            type="button"
            onClick={onExportHeightmap}
            className="w-full min-h-[40px] flex items-center justify-center gap-2 py-2 rounded-[var(--radius-btn)] bg-[#1b1f25] hover:bg-[#232830] text-[#e6e8eb] border border-[#2d343e] text-xs cursor-pointer"
          >
            <ImageDown className="w-3.5 h-3.5 text-[#34d399]" />
            <span>Export 16-bit PNG + Meta</span>
          </button>

          <button
            type="button"
            onClick={onImportHeightmapClick}
            className="w-full min-h-[40px] flex items-center justify-center gap-2 py-2 rounded-[var(--radius-btn)] bg-[#1b1f25] hover:bg-[#232830] text-[#e6e8eb] border border-[#2d343e] text-xs cursor-pointer"
          >
            <ImageUp className="w-3.5 h-3.5 text-[#f59e0b]" />
            <span>Import Heightmap Image</span>
          </button>

          <button
            type="button"
            onClick={onExportProject}
            className="w-full min-h-[40px] flex items-center justify-center gap-2 py-2 rounded-[var(--radius-btn)] bg-[#1b1f25] hover:bg-[#232830] text-[#e6e8eb] border border-[#2d343e] text-xs cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5 text-[#a78bfa]" />
            <span>Download .earth.json Project</span>
          </button>

          {exportStatus && (
            <div className="p-2.5 rounded-[var(--radius-btn)] bg-[#13221d] border border-[#254d3f] text-xs text-[#6ee7b7]">
              {exportStatus}
            </div>
          )}
        </section>
      )}
      <CubeCrossAssignmentModal
        open={cubeCrossOpen}
        imageDataUrl={environment.skyCrossImageDataUrl ?? null}
        assignments={environment.skyCrossAssignments}
        grid={environment.skyCrossGrid}
        onClose={() => setCubeCrossOpen(false)}
        onApply={(skyCrossAssignments, skyCrossGrid) => onChangeEnvironment({ skyCrossAssignments, skyCrossGrid, skyMode: 'cross' })}
      />
    </aside>
  );
};
