import React from 'react';
import { AssetGallery } from './AssetGallery';
import type { LibraryAsset, LibraryAssetKind } from '../engine/assetLibrary';
import {
  Box,
  Check,
  Download,
  Droplets,
  Layers,
  FileJson,
  ImageDown,
  ImageUp,
  Mountain,
  Play,
  Plus,
  Route,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  BrushSettings,
  EnvironmentSettings,
  ErosionSettings,
  FalloffCurve,
  QualityTier,
  ScatterRuleSettings,
  SplinePath,
  TerrainTool,
  WorkspaceMode,
} from '../engine/types';

interface RightInspectorProps {
  workspace: WorkspaceMode;
  terrainTool: TerrainTool;
  brush: BrushSettings;
  onChangeBrush: (patch: Partial<BrushSettings>) => void;
  onSelectLibraryAsset: (asset: LibraryAsset) => void;
  onBakeDisplacement: () => void;
  erosion: ErosionSettings;
  onChangeErosion: (patch: Partial<ErosionSettings>) => void;
  onRunErosion: () => void;
  onSeedArch: () => void;
  onClearVolumetric: () => void;
  volumetricTriangles: number;
  paths: SplinePath[];
  activePathId: string | null;
  onSelectPath: (id: string) => void;
  onUpdatePath: (id: string, patch: Partial<SplinePath>) => void;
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
  onExportHeightmap16Bit: () => void;
  onImportHeightmapClick: () => void;
  onExportProject: () => void;
  exportStatus: string | null;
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
  onSelectLibraryAsset,
  onBakeDisplacement,
  erosion,
  onChangeErosion,
  onRunErosion,
  onSeedArch,
  onClearVolumetric,
  volumetricTriangles,
  paths,
  activePathId,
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
  onExportHeightmap16Bit,
  onImportHeightmapClick,
  onExportProject,
  exportStatus,
}) => {
  const [galleryOpen, setGalleryOpen] = React.useState(false);
  const [galleryKind, setGalleryKind] = React.useState<LibraryAssetKind>('brush-mask');
  const openGallery = (kind: LibraryAssetKind) => {
    setGalleryKind(kind);
    setGalleryOpen(true);
  };

  const showBrush =
    workspace === 'terrain' ||
    workspace === 'materials' ||
    workspace === 'volumetric' ||
    workspace === 'scatter';

  return (
    <>
    <aside className="landscaper-inspector bg-[#16191d] border-l border-[#282e36] overflow-y-auto shrink-0 z-10 p-3 space-y-5">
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
                    className={`py-1 rounded text-[11px] capitalize border cursor-pointer ${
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
                  className="w-20 bg-[#111315] border border-[#282e36] rounded px-2 py-0.5 text-right text-xs text-white tabular-nums"
                />
              </div>
            </div>
          )}

          <section className="space-y-2 pt-3 border-t border-[#282e36]">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">Image-based Brush Shape</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" onClick={() => openGallery('brush-mask')}
                className="min-h-[48px] rounded border border-[#33485e] bg-[#1b2732] px-2 text-left text-[11px] text-[#c8e8f2]">
                <span className="block font-semibold">Alpha Mask</span>
                <span className="block truncate text-[#8fa8b6]">{brush.maskName || 'Choose image'}</span>
              </button>
              <button type="button" onClick={() => openGallery('brush-tile')}
                className="min-h-[48px] rounded border border-[#3c4654] bg-[#202630] px-2 text-left text-[11px] text-[#d4dbe4]">
                <span className="block font-semibold">Brush Tile</span>
                <span className="block truncate text-[#9aa3af]">{brush.maskMode === 'tile' ? brush.maskName : 'Choose pattern'}</span>
              </button>
            </div>
            <label className="flex min-h-[38px] items-center justify-between text-xs text-[#c7cdd6]">
              <span>Use alpha texture</span>
              <input type="checkbox" checked={brush.maskEnabled} onChange={(e) => onChangeBrush({ maskEnabled: e.target.checked })} className="accent-[#38bdf8] w-4 h-4" />
            </label>
            {brush.maskEnabled && (
              <>
                <div className="grid grid-cols-2 gap-1">
                  {(['stamp', 'tile'] as const).map((mode) => (
                    <button key={mode} type="button" aria-pressed={brush.maskMode === mode}
                      onClick={() => onChangeBrush({ maskMode: mode })}
                      className={`min-h-[40px] rounded border text-xs capitalize ${brush.maskMode === mode ? 'border-[#367087] bg-[#1b303b] text-[#7dd3ec]' : 'border-[#303844] bg-[#171c22] text-[#a9b4c0]'}`}>
                      {mode === 'stamp' ? 'Single Stamp' : 'Repeating Tile'}
                    </button>
                  ))}
                </div>
                {brush.maskMode === 'tile' && (
                  <SliderField label="Tile Repeat" value={brush.maskRepeat} min={1} max={12} step={1} onChange={(maskRepeat) => onChangeBrush({ maskRepeat })} />
                )}
                <SliderField label="Mask Rotation" value={brush.maskRotation} min={-180} max={180} step={5} unit="°" onChange={(maskRotation) => onChangeBrush({ maskRotation })} />
                <label className="flex min-h-[38px] items-center justify-between text-xs text-[#c7cdd6]">
                  <span>Invert alpha</span>
                  <input type="checkbox" checked={brush.maskInvert} onChange={(e) => onChangeBrush({ maskInvert: e.target.checked })} className="accent-[#38bdf8] w-4 h-4" />
                </label>
              </>
            )}
          </section>

          {(workspace === 'terrain' || workspace === 'materials') && (
            <section className="space-y-2 pt-3 border-t border-[#282e36]">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">Terrain Selection Masks</div>
              <label className="flex min-h-[38px] items-center justify-between text-xs text-[#c7cdd6]">
                <span>Limit by slope and elevation</span>
                <input type="checkbox" checked={brush.terrainMaskEnabled} onChange={(e) => onChangeBrush({ terrainMaskEnabled: e.target.checked })} className="accent-[#38bdf8] w-4 h-4" />
              </label>
              {brush.terrainMaskEnabled && (
                <>
                  <SliderField label="Minimum Slope" value={brush.slopeMinDeg} min={0} max={85} step={1} unit="°" onChange={(slopeMinDeg) => onChangeBrush({ slopeMinDeg })} />
                  <SliderField label="Maximum Slope" value={brush.slopeMaxDeg} min={0} max={85} step={1} unit="°" onChange={(slopeMaxDeg) => onChangeBrush({ slopeMaxDeg })} />
                  <SliderField label="Minimum Elevation" value={brush.maskHeightMin} min={-25} max={50} step={1} unit=" m" onChange={(maskHeightMin) => onChangeBrush({ maskHeightMin })} />
                  <SliderField label="Maximum Elevation" value={brush.maskHeightMax} min={-25} max={60} step={1} unit=" m" onChange={(maskHeightMax) => onChangeBrush({ maskHeightMax })} />
                </>
              )}
            </section>
          )}
        </section>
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
                className={`py-1.5 rounded text-xs capitalize border cursor-pointer ${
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
            className="w-full flex items-center justify-center gap-2 py-2 rounded bg-[#222b36] hover:bg-[#2a3645] text-[#38bdf8] border border-[#33485e] text-xs font-medium transition-colors cursor-pointer"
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
            className="w-full flex items-center justify-center gap-2 py-2 rounded bg-[#2b2419] hover:bg-[#382e1f] text-[#f59e0b] border border-[#524023] text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Generate Stone Arch</span>
          </button>

          <button
            type="button"
            onClick={onClearVolumetric}
            className="w-full flex items-center justify-center gap-2 py-1.5 rounded bg-[#1d171a] hover:bg-[#291e23] text-[#f43f5e] border border-[#452631] text-xs cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear SDF Volume</span>
          </button>
        </section>
      )}

      {/* PBR surface, height and bump texture controls */}
      {workspace === 'materials' && (
        <section className="space-y-3 pt-4 border-t border-[#282e36]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] flex items-center gap-1.5">
            <Layers className="w-3 h-3 text-[#34d399]" /><span>Triplanar PBR Layer</span>
          </div>
          <button type="button" onClick={() => openGallery('texture')}
            className="w-full min-h-[50px] rounded border border-[#315448] bg-[#1b2b27] px-3 text-left text-xs text-[#9ce1c6]">
            <span className="block font-semibold">Surface Texture</span>
            <span className="block truncate text-[#91aa9f]">{brush.surfaceTextureEnabled ? brush.surfaceTextureName : 'Choose albedo texture'}</span>
          </button>
          <label className="flex min-h-[38px] items-center justify-between text-xs text-[#c7cdd6]">
            <span>Apply to active material channel</span>
            <input type="checkbox" checked={brush.surfaceTextureEnabled} onChange={(e) => onChangeBrush({ surfaceTextureEnabled: e.target.checked })} className="accent-[#34d399] w-4 h-4" />
          </label>
          <SliderField label="World Texture Scale" value={brush.textureScale} min={0.01} max={0.4} step={0.01} onChange={(textureScale) => onChangeBrush({ textureScale })} />
          <div className="pt-2 border-t border-[#282e36]">
            <button type="button" onClick={() => openGallery('height')}
              className="w-full min-h-[50px] rounded border border-[#46506a] bg-[#222638] px-3 text-left text-xs text-[#c5c9f1]">
              <span className="block font-semibold">Height / Displacement Map</span>
              <span className="block truncate text-[#a1a5c3]">{brush.heightTextureEnabled ? brush.heightTextureName : 'Choose grayscale height image'}</span>
            </button>
            <label className="flex min-h-[38px] items-center justify-between text-xs text-[#c7cdd6]">
              <span>Enable height detail</span>
              <input type="checkbox" checked={brush.heightTextureEnabled} onChange={(e) => onChangeBrush({ heightTextureEnabled: e.target.checked })} className="accent-[#a5a9ed] w-4 h-4" />
            </label>
            <label className="flex min-h-[38px] items-center justify-between text-xs text-[#c7cdd6]">
              <span>Displace terrain geometry</span>
              <input type="checkbox" checked={brush.displacementEnabled} onChange={(e) => onChangeBrush({ displacementEnabled: e.target.checked })} className="accent-[#a5a9ed] w-4 h-4" />
            </label>
            <SliderField label="Displacement Height" value={brush.displacementScale} min={0} max={12} step={0.25} unit=" m" onChange={(displacementScale) => onChangeBrush({ displacementScale })} />
            <SliderField label="Bump Detail" value={brush.bumpStrength} min={0} max={3} step={0.05} onChange={(bumpStrength) => onChangeBrush({ bumpStrength })} />
            <button type="button" onClick={onBakeDisplacement} disabled={!brush.heightTextureData}
              className="w-full min-h-[42px] mt-2 rounded border border-[#665b36] bg-[#342d1d] text-xs font-semibold text-[#f3d78b] disabled:opacity-40">
              Bake Height into Terrain (Undoable)
            </button>
            <p className="text-[10px] leading-relaxed text-[#808b9a]">Live displacement and bump are shader previews. Baking commits the grayscale height map to editable terrain elevations.</p>
          </div>
        </section>
      )}

      {/* Spline Paths Inspector */}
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
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#1e232a] hover:bg-[#272e37] text-[#e6e8eb] border border-[#323a45] text-xs cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>New Spline</span>
            </button>
            <button
              type="button"
              onClick={onBakePaths}
              disabled={paths.length === 0}
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#222b36] hover:bg-[#2b3746] disabled:opacity-40 text-[#38bdf8] border border-[#33485e] text-xs font-medium cursor-pointer"
            >
              <Mountain className="w-3.5 h-3.5" />
              <span>Bake to Mesh</span>
            </button>
          </div>

          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {paths.length === 0 ? (
              <p className="text-xs text-[#7e8794] bg-[#111315] p-2.5 rounded border border-[#242931]">
                Click in the 3D viewport to place spline control points.
              </p>
            ) : (
              paths.map((p) => (
                <div key={p.id} className={`flex items-center justify-between rounded border px-2.5 py-2 text-xs ${activePathId === p.id ? 'bg-[#292217] border-[#8a622c]' : 'bg-[#111315] border-[#242931]'}`}>
                  <button type="button" onClick={() => onSelectPath(p.id)} aria-pressed={activePathId === p.id} className="min-w-0 flex-1 text-left">
                    <span className="block truncate font-medium text-[#e6e8eb]">{p.name}</span>
                    <span className="block text-[11px] text-[#7e8794] tabular-nums">{p.points.length} nodes · {p.width}m wide</span>
                  </button>
                  <button type="button" onClick={() => onDeletePath(p.id)} aria-label={`Delete ${p.name}`} className="ml-2 min-h-[40px] min-w-[40px] grid place-items-center text-[#8d96a3] hover:text-[#f43f5e]">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          {paths.find((path) => path.id === activePathId) && (() => {
            const activePath = paths.find((path) => path.id === activePathId)!;
            return (
              <div className="space-y-3 rounded border border-[#3b3326] bg-[#1b1a17] p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#d7a85d]">Selected Path Profile</div>
                <SliderField label="Path Width" value={activePath.width} min={1} max={24} step={0.5} unit=" m" onChange={(width) => onUpdatePath(activePath.id, { width })} />
                <SliderField label={activePath.kind === 'river' ? 'Bank Width' : 'Shoulder Width'} value={activePath.shoulderWidth} min={0} max={18} step={0.5} unit=" m" onChange={(shoulderWidth) => onUpdatePath(activePath.id, { shoulderWidth })} />
                <SliderField label={activePath.kind === 'river' ? 'Channel Depth' : 'Elevation Offset'} value={activePath.depthOffset} min={-8} max={4} step={0.25} unit=" m" onChange={(depthOffset) => onUpdatePath(activePath.id, { depthOffset })} />
                <div className="text-[10px] text-[#8e969f]">Select a path to edit its profile. Continue clicking the viewport to add points to the selected path.</div>
              </div>
            );
          })()}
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
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded bg-[#241f33] hover:bg-[#2f2844] text-[#a78bfa] border border-[#453966] text-xs font-medium cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Populate</span>
            </button>
            <button
              type="button"
              onClick={onClearScatter}
              className="px-2.5 py-2 rounded bg-[#1d171a] hover:bg-[#291e23] text-[#f43f5e] border border-[#452631] text-xs cursor-pointer"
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
                  className={`py-1 rounded text-xs capitalize border cursor-pointer ${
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
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded bg-[#222b36] hover:bg-[#2a3645] text-[#38bdf8] border border-[#33485e] text-xs font-medium cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export GLB (Binary glTF 2.0)</span>
          </button>

          <button
            type="button"
            onClick={() => onExportGlb(false)}
            className="w-full flex items-center justify-center gap-2 py-2 rounded bg-[#1b1f25] hover:bg-[#232830] text-[#e6e8eb] border border-[#2d343e] text-xs cursor-pointer"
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
            className="w-full flex items-center justify-center gap-2 py-2 rounded bg-[#1b1f25] hover:bg-[#232830] text-[#e6e8eb] border border-[#2d343e] text-xs cursor-pointer"
          >
            <ImageDown className="w-3.5 h-3.5 text-[#34d399]" />
            <span>Export Heightmap PNG + Meta</span>
          </button>

          <button
            type="button"
            onClick={onExportHeightmap16Bit}
            className="w-full flex items-center justify-center gap-2 py-2 rounded bg-[#1b1f25] hover:bg-[#232830] text-[#e6e8eb] border border-[#2d343e] text-xs cursor-pointer"
          >
            <ImageDown className="w-3.5 h-3.5 text-[#34d399]" />
            <span>Export 16-bit Heightmap PNG</span>
          </button>

          <button
            type="button"
            onClick={onImportHeightmapClick}
            className="w-full flex items-center justify-center gap-2 py-2 rounded bg-[#1b1f25] hover:bg-[#232830] text-[#e6e8eb] border border-[#2d343e] text-xs cursor-pointer"
          >
            <ImageUp className="w-3.5 h-3.5 text-[#f59e0b]" />
            <span>Import Heightmap Image</span>
          </button>

          <button
            type="button"
            onClick={onExportProject}
            className="w-full flex items-center justify-center gap-2 py-2 rounded bg-[#1b1f25] hover:bg-[#232830] text-[#e6e8eb] border border-[#2d343e] text-xs cursor-pointer"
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
    <AssetGallery
      open={galleryOpen}
      initialKind={galleryKind}
      onClose={() => setGalleryOpen(false)}
      onSelect={(asset) => {
        onSelectLibraryAsset(asset);
        setGalleryOpen(false);
      }}
    />
    </>
  );
};
