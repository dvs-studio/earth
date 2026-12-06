import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Droplets,
  Eye,
  FileJson,
  ImageDown,
  ImageUp,
  Layers,
  Lock,
  Mountain,
  Play,
  Plus,
  Route,
  Shuffle,
  Sliders,
  Sparkles,
  Stamp,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  BrushSettings,
  EnvironmentSettings,
  ErosionSettings,
  FalloffCurve,
  HeightDisplacementSettings,
  MixerBlendMode,
  MixerMaskSource,
  QualityTier,
  ScatterRuleSettings,
  SplinePath,
  TerrainTool,
  TextureMixerLayer,
  WorkspaceMode,
} from '../engine/types';
import { AssetCategory } from './AssetGalleryModal';

interface RightInspectorProps {
  workspace: WorkspaceMode;
  terrainTool: TerrainTool;
  brush: BrushSettings;
  onChangeBrush: (patch: Partial<BrushSettings>) => void;
  onOpenGallery: (category: AssetCategory, target: 'mask' | 'tile' | 'height' | { mixerLayerId: string }) => void;
  mixerLayers: TextureMixerLayer[];
  onChangeMixerLayer: (id: string, patch: Partial<TextureMixerLayer>) => void;
  onMoveMixerLayer: (id: string, dir: -1 | 1) => void;
  onRandomizeMixerSeed: (id: string) => void;
  heightDisplacement: HeightDisplacementSettings;
  onChangeHeightDisplacement: (patch: Partial<HeightDisplacementSettings>) => void;
  onBakeHeightDisplacement: () => void;
  erosion: ErosionSettings;
  onChangeErosion: (patch: Partial<ErosionSettings>) => void;
  onRunErosion: () => void;
  onSeedArch: () => void;
  onClearVolumetric: () => void;
  volumetricTriangles: number;
  paths: SplinePath[];
  selectedPathId: string | null;
  onSelectPath: (id: string) => void;
  onUpdatePath: (id: string, patch: Partial<Pick<SplinePath, 'width' | 'shoulderWidth' | 'depthOffset'>>) => void;
  onFinishPath: () => void;
  onBakePaths: () => void;
  onDeletePath: (id: string) => void;
  scatterRules: ScatterRuleSettings;
  onChangeScatterRules: (patch: Partial<ScatterRuleSettings>) => void;
  onRunAutoScatter: () => void;
  onClearScatter: () => void;
  scatterCount: number;
  environment: EnvironmentSettings;
  onChangeEnvironment: (patch: Partial<EnvironmentSettings>) => void;
  onExportGlb: (binary: boolean) => void;
  onExportHeightmap: () => void;
  onImportHeightmapClick: () => void;
  onExportProject: () => void;
  exportStatus: string | null;
  onCloseMobile?: () => void;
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
  brush,
  onChangeBrush,
  onOpenGallery,
  mixerLayers,
  onChangeMixerLayer,
  onMoveMixerLayer,
  onRandomizeMixerSeed,
  heightDisplacement,
  onChangeHeightDisplacement,
  onBakeHeightDisplacement,
  erosion,
  onChangeErosion,
  onRunErosion,
  onSeedArch,
  onClearVolumetric,
  volumetricTriangles,
  paths,
  selectedPathId,
  onSelectPath,
  onUpdatePath,
  onFinishPath,
  onBakePaths,
  onDeletePath,
  scatterRules,
  onChangeScatterRules,
  onRunAutoScatter,
  onClearScatter,
  scatterCount,
  environment,
  onChangeEnvironment,
  onExportGlb,
  onExportHeightmap,
  onImportHeightmapClick,
  onExportProject,
  exportStatus,
  onCloseMobile,
}) => {
  const [constraintsOpen, setConstraintsOpen] = useState(false);
  const [advancedLayerId, setAdvancedLayerId] = useState<string | null>(null);

  const showBrush =
    workspace === 'terrain' ||
    workspace === 'materials' ||
    workspace === 'volumetric' ||
    workspace === 'scatter';

  const selectedPath = paths.find((p) => p.id === selectedPathId) ?? paths[paths.length - 1] ?? null;

  return (
    <aside
      aria-label="Contextual Inspector Panel"
      className="landscaper-inspector w-72 max-w-[88vw] bg-[#16191d] border-l border-[#282e36] overflow-y-auto shrink-0 z-30 p-3 space-y-5 max-[899px]:absolute max-[899px]:inset-y-0 max-[899px]:right-0 max-[899px]:shadow-2xl"
    >
      <div className="flex items-center justify-between min-[900px]:hidden pb-2 border-b border-[#282e36]">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9aa3af]">
          {workspace} Inspector
        </span>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close Inspector Panel"
            className="min-w-[40px] min-h-[40px] grid place-items-center rounded text-[#9aa3af] hover:text-white hover:bg-[#232830] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Shared Brush Inspector */}
      {showBrush && (
        <section className="space-y-3">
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
                    className={`min-h-[34px] rounded text-[11px] capitalize border cursor-pointer ${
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
                  className="w-20 bg-[#111315] border border-[#282e36] rounded px-2 py-1 text-right text-xs text-white tabular-nums"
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

            <div className="flex items-center gap-2 bg-[#111315] border border-[#242931] rounded p-2">
              <div className="w-10 h-10 rounded bg-[#0c0f13] border border-[#28303a] overflow-hidden shrink-0 grid place-items-center">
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
                className="min-h-[36px] px-2.5 rounded bg-[#222b36] hover:bg-[#2a3645] text-[#38bdf8] border border-[#33485e] text-[11px] font-medium cursor-pointer shrink-0"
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
                  className={`min-h-[34px] rounded text-xs capitalize border cursor-pointer ${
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
                Slope & Elevation Filters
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
              <div className="space-y-2.5 bg-[#111315] border border-[#242931] rounded p-2.5">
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

      {/* Layered Texture Mixer + Height Relief Preview & Bake */}
      {workspace === 'materials' && (
        <>
          <section className="space-y-3 pt-4 border-t border-[#282e36]">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] flex items-center gap-1.5">
              <Layers className="w-3 h-3 text-[#34d399]" />
              <span>Texture Mixer Stack</span>
            </div>

            <div className="space-y-2">
              {mixerLayers.map((layer, index) => {
                const isAdvOpen = advancedLayerId === layer.id;
                const thumbUrl = `/assets/textures/${layer.materialId}/albedo.png`;
                return (
                  <div
                    key={layer.id}
                    className="bg-[#111315] border border-[#242931] rounded p-2.5 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <img
                        src={thumbUrl}
                        alt={layer.name}
                        className="w-8 h-8 rounded border border-[#2c343e] object-cover shrink-0 bg-[#0d1116]"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-medium text-[#e6e8eb] truncate">
                          {layer.name}
                        </div>
                        <div className="text-[10px] text-[#7e8794]">
                          Ch {layer.weightChannel + 1} · {layer.materialId}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenGallery('textures', { mixerLayerId: layer.id })
                        }
                        className="px-2 py-1 rounded bg-[#1b222a] hover:bg-[#232c36] border border-[#303a46] text-[10px] text-[#79d6f0] cursor-pointer"
                      >
                        Pick PBR
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onChangeMixerLayer(layer.id, { enabled: !layer.enabled })}
                          className={`px-2 py-0.5 rounded border cursor-pointer ${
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
                          className={`px-2 py-0.5 rounded border cursor-pointer ${
                            layer.solo
                              ? 'bg-[#2b2419] text-[#f59e0b] border-[#524023]'
                              : 'bg-[#181b20] text-[#8d96a3] border-[#282e36]'
                          }`}
                        >
                          Solo
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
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
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-[#8d96a3]">Blend</span>
                        <select
                          value={layer.blendMode}
                          onChange={(e) =>
                            onChangeMixerLayer(layer.id, { blendMode: e.target.value as MixerBlendMode })
                          }
                          className="w-full bg-[#161a20] border border-[#2a313b] rounded px-1.5 py-1 text-[11px] text-[#e6e8eb]"
                        >
                          <option value="normal">Normal</option>
                          <option value="height-biased">Height-Biased</option>
                          <option value="multiply">Multiply</option>
                          <option value="add-clamped">Add-Clamped</option>
                        </select>
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-[#8d96a3]">Mask Source</span>
                        <select
                          value={layer.maskSource}
                          onChange={(e) =>
                            onChangeMixerLayer(layer.id, { maskSource: e.target.value as MixerMaskSource })
                          }
                          className="w-full bg-[#161a20] border border-[#2a313b] rounded px-1.5 py-1 text-[11px] text-[#e6e8eb]"
                        >
                          <option value="weight-channel">Paint Channel</option>
                          <option value="slope">Slope</option>
                          <option value="height">Elevation</option>
                          <option value="noise">World Noise</option>
                        </select>
                      </label>
                    </div>

                    <SliderField
                      label="Opacity"
                      value={layer.opacity}
                      min={0}
                      max={1}
                      step={0.05}
                      onChange={(opacity) => onChangeMixerLayer(layer.id, { opacity })}
                    />

                    <SliderField
                      label="World Scale"
                      value={layer.worldScale}
                      min={0.02}
                      max={0.25}
                      step={0.01}
                      onChange={(worldScale) => onChangeMixerLayer(layer.id, { worldScale })}
                    />

                    <button
                      type="button"
                      onClick={() => setAdvancedLayerId(isAdvOpen ? null : layer.id)}
                      className="w-full flex items-center justify-between text-[11px] text-[#8d96a3] hover:text-white pt-1 cursor-pointer"
                    >
                      <span className="flex items-center gap-1">
                        <Sliders className="w-3 h-3" />
                        <span>Triplanar & Seed Controls</span>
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
                            onChangeMixerLayer(layer.id, { triplanarSharpness })
                          }
                        />
                        <SliderField
                          label="Height Influence"
                          value={layer.heightInfluence}
                          min={0}
                          max={1}
                          step={0.05}
                          onChange={(heightInfluence) =>
                            onChangeMixerLayer(layer.id, { heightInfluence })
                          }
                        />
                        <SliderField
                          label="Anti-Tiling Random"
                          value={layer.randomAmount}
                          min={0}
                          max={1}
                          step={0.05}
                          onChange={(randomAmount) =>
                            onChangeMixerLayer(layer.id, { randomAmount })
                          }
                        />
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-[#8d96a3] tabular-nums">Seed: {layer.seed}</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                onChangeMixerLayer(layer.id, { seedLocked: !layer.seedLocked })
                              }
                              title={layer.seedLocked ? 'Unlock seed' : 'Lock seed'}
                              className="p-1.5 rounded bg-[#1a2027] border border-[#2c343e] text-[#c7cdd6] cursor-pointer"
                            >
                              {layer.seedLocked ? <Lock className="w-3 h-3 text-[#f59e0b]" /> : <Unlock className="w-3 h-3" />}
                            </button>
                            <button
                              type="button"
                              disabled={layer.seedLocked}
                              onClick={() => onRandomizeMixerSeed(layer.id)}
                              className="flex items-center gap-1 px-2 py-1 rounded bg-[#1a2027] border border-[#2c343e] text-[11px] text-[#c7cdd6] hover:text-white disabled:opacity-40 cursor-pointer"
                            >
                              <Shuffle className="w-3 h-3" />
                              <span>Randomise</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-3 pt-4 border-t border-[#282e36]">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] flex items-center gap-1.5">
              <Mountain className="w-3 h-3 text-[#38bdf8]" />
              <span>Height Relief Preview & Bake</span>
            </div>

            <div className="flex items-center gap-2 bg-[#111315] border border-[#242931] rounded p-2">
              <div className="w-10 h-10 rounded bg-[#0c0f13] border border-[#28303a] overflow-hidden shrink-0 grid place-items-center">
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
                className="min-h-[36px] px-2.5 rounded bg-[#222b36] hover:bg-[#2a3645] text-[#38bdf8] border border-[#33485e] text-[11px] font-medium cursor-pointer"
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
              className="w-full min-h-[38px] flex items-center justify-center gap-2 py-2 rounded bg-[#222b36] hover:bg-[#2a3645] disabled:opacity-40 text-[#38bdf8] border border-[#33485e] text-xs font-medium cursor-pointer"
            >
              <Mountain className="w-3.5 h-3.5" />
              <span>Bake Relief to Terrain (Undoable)</span>
            </button>
          </section>
        </>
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
                className={`min-h-[34px] rounded text-xs capitalize border cursor-pointer ${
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
            className="w-full min-h-[38px] flex items-center justify-center gap-2 py-2 rounded bg-[#222b36] hover:bg-[#2a3645] text-[#38bdf8] border border-[#33485e] text-xs font-medium transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Bake {erosion.mode === 'hydraulic' ? 'Hydraulic' : 'Thermal'} Erosion</span>
          </button>
        </section>
      )}

      {/* Volumetric SDF Inspector */}
      {workspace === 'volumetric' && (
        <section className="space-y-3 pt-4 border-t border-[#282e36]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] flex items-center gap-1.5">
            <Box className="w-3 h-3 text-[#f59e0b]" />
            <span>Surface Nets SDF Volume</span>
          </div>

          <div className="bg-[#111315] border border-[#242931] rounded p-2.5 text-xs space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#8d96a3]">Volume Grid</span>
              <span className="text-[#e6e8eb]">49 × 29 × 49</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8d96a3]">Active Triangles</span>
              <span className="text-[#f59e0b] font-medium">{volumetricTriangles.toLocaleString()}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onSeedArch}
            className="w-full min-h-[38px] flex items-center justify-center gap-2 py-2 rounded bg-[#2b2419] hover:bg-[#382e1f] text-[#f59e0b] border border-[#524023] text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Generate Stone Arch</span>
          </button>

          <button
            type="button"
            onClick={onClearVolumetric}
            className="w-full min-h-[38px] flex items-center justify-center gap-2 py-1.5 rounded bg-[#1d171a] hover:bg-[#291e23] text-[#f43f5e] border border-[#452631] text-xs cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear SDF Volume</span>
          </button>
        </section>
      )}

      {/* Spline Paths Inspector (with editable profile sliders) */}
      {workspace === 'paths' && (
        <section className="space-y-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] flex items-center gap-1.5">
            <Route className="w-3 h-3 text-[#f59e0b]" />
            <span>Spline Paths ({paths.length})</span>
          </div>

          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={onFinishPath}
              className="flex-1 min-h-[38px] flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#1e232a] hover:bg-[#272e37] text-[#e6e8eb] border border-[#323a45] text-xs cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>New Spline</span>
            </button>
            <button
              type="button"
              onClick={onBakePaths}
              disabled={paths.length === 0}
              className="flex-1 min-h-[38px] flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#222b36] hover:bg-[#2b3746] disabled:opacity-40 text-[#38bdf8] border border-[#33485e] text-xs font-medium cursor-pointer"
            >
              <Mountain className="w-3.5 h-3.5" />
              <span>Bake to Mesh</span>
            </button>
          </div>

          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {paths.length === 0 ? (
              <p className="text-xs text-[#7e8794] bg-[#111315] p-2.5 rounded border border-[#242931]">
                Click in the 3D viewport to place spline control points.
              </p>
            ) : (
              paths.map((p) => {
                const isSelected = selectedPath?.id === p.id;
                return (
                  <div
                    key={p.id}
                    onClick={() => onSelectPath(p.id)}
                    className={`flex items-center justify-between border rounded px-2.5 py-2 text-xs cursor-pointer ${
                      isSelected
                        ? 'bg-[#1a222b] border-[#38bdf8]/60'
                        : 'bg-[#111315] border-[#242931] hover:border-[#323a45]'
                    }`}
                  >
                    <div>
                      <div className="font-medium text-[#e6e8eb]">{p.name}</div>
                      <div className="text-[11px] text-[#7e8794] tabular-nums">
                        {p.points.length} nodes · {p.width.toFixed(1)}m wide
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
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
                Selected Profile: {selectedPath.name}
              </div>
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
                label="Shoulder / Bank"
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
                min={-3}
                max={2.5}
                step={0.05}
                unit=" m"
                onChange={(depthOffset) => onUpdatePath(selectedPath.id, { depthOffset })}
              />
            </div>
          )}
        </section>
      )}

      {/* Scatter Rules Inspector */}
      {workspace === 'scatter' && (
        <section className="space-y-3 pt-4 border-t border-[#282e36]">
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
              className="flex-1 min-h-[38px] flex items-center justify-center gap-1.5 py-2 rounded bg-[#241f33] hover:bg-[#2f2844] text-[#a78bfa] border border-[#453966] text-xs font-medium cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Populate</span>
            </button>
            <button
              type="button"
              onClick={onClearScatter}
              className="min-h-[38px] min-w-[38px] grid place-items-center rounded bg-[#1d171a] hover:bg-[#291e23] text-[#f43f5e] border border-[#452631] text-xs cursor-pointer"
              title="Clear all scatter instances"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      )}

      {/* Environment & Lighting Inspector */}
      {workspace === 'environment' && (
        <section className="space-y-4">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
            Water & Atmosphere
          </div>

          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span className="text-[#c7cdd6]">Enable Water Plane</span>
            <input
              type="checkbox"
              checked={environment.waterEnabled}
              onChange={(e) => onChangeEnvironment({ waterEnabled: e.target.checked })}
              className="accent-[#38bdf8] w-4 h-4"
            />
          </label>

          {environment.waterEnabled && (
            <SliderField
              label="Water Elevation"
              value={environment.waterLevel}
              min={-6}
              max={16}
              step={0.2}
              unit=" m"
              onChange={(waterLevel) => onChangeEnvironment({ waterLevel })}
            />
          )}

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
                  className={`min-h-[34px] rounded text-xs capitalize border cursor-pointer ${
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
        <section className="space-y-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
            3D Scene Interchange
          </div>

          <button
            type="button"
            onClick={() => onExportGlb(true)}
            className="w-full min-h-[40px] flex items-center justify-center gap-2 py-2.5 rounded bg-[#222b36] hover:bg-[#2a3645] text-[#38bdf8] border border-[#33485e] text-xs font-medium cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export GLB (Binary glTF 2.0)</span>
          </button>

          <button
            type="button"
            onClick={() => onExportGlb(false)}
            className="w-full min-h-[40px] flex items-center justify-center gap-2 py-2 rounded bg-[#1b1f25] hover:bg-[#232830] text-[#e6e8eb] border border-[#2d343e] text-xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export glTF (JSON)</span>
          </button>

          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] pt-3 border-t border-[#282e36]">
            Heightfield & Project Data
          </div>

          <button
            type="button"
            onClick={onExportHeightmap}
            className="w-full min-h-[40px] flex items-center justify-center gap-2 py-2 rounded bg-[#1b1f25] hover:bg-[#232830] text-[#e6e8eb] border border-[#2d343e] text-xs cursor-pointer"
          >
            <ImageDown className="w-3.5 h-3.5 text-[#34d399]" />
            <span>Export 16-bit PNG + Meta</span>
          </button>

          <button
            type="button"
            onClick={onImportHeightmapClick}
            className="w-full min-h-[40px] flex items-center justify-center gap-2 py-2 rounded bg-[#1b1f25] hover:bg-[#232830] text-[#e6e8eb] border border-[#2d343e] text-xs cursor-pointer"
          >
            <ImageUp className="w-3.5 h-3.5 text-[#f59e0b]" />
            <span>Import Heightmap Image</span>
          </button>

          <button
            type="button"
            onClick={onExportProject}
            className="w-full min-h-[40px] flex items-center justify-center gap-2 py-2 rounded bg-[#1b1f25] hover:bg-[#232830] text-[#e6e8eb] border border-[#2d343e] text-xs cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5 text-[#a78bfa]" />
            <span>Download .earth.json Project</span>
          </button>

          {exportStatus && (
            <div className="p-2.5 rounded bg-[#13221d] border border-[#254d3f] text-xs text-[#6ee7b7]">
              {exportStatus}
            </div>
          )}
        </section>
      )}
    </aside>
  );
};
