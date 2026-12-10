import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Mountain,
  Plus,
  RotateCcw,
  Shuffle,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { ALL_CAVE_SURFACE_CLASSES, DEFAULT_CAVE_OPENING_BLEND } from '../engine/LayerSystem';
import {
  CaveDocumentData,
  CaveOpeningBlendSettings,
  CaveSurfaceClass,
  LayerDomain,
  MaterialChannel,
  MixerBlendMode,
  MixerMaskSource,
  UnifiedMaterialLayer,
  UnifiedMixerRecipe,
} from '../engine/types';
import { AssetCategory } from './AssetGalleryModal';

const AVAILABLE_PBR_MATERIALS = [
  'moss-lichen',
  'meadow-turf',
  'alpine-rock',
  'sandstone',
  'granite',
  'basalt',
  'mud-soil',
  'cobble',
] as const;

interface LayerManagerPanelProps {
  layers: UnifiedMaterialLayer[];
  activeLayerId: string | null;
  isMixerActive: boolean;
  draftRecipe: UnifiedMixerRecipe | null;
  mixerDirty: boolean;
  caveData: CaveDocumentData;
  caveOpeningBlend: CaveOpeningBlendSettings;
  defaultFilter?: 'all' | LayerDomain;
  onSelectActiveLayer: (id: string) => void;
  onChangeLayer: (id: string, patch: Partial<UnifiedMaterialLayer>, label?: string) => void;
  onAddLayer: (domain: LayerDomain) => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onMoveLayer: (id: string, dir: -1 | 1) => void;
  onFlattenSelected: (ids: string[]) => { ok: boolean; error?: string };
  onAttachDisplacementFromGallery: (layerId: string) => void;
  onOpenGalleryForSource: (
    category: AssetCategory,
    target: { mixerLayerId: string } | { recipeSourceIndex: number }
  ) => void;
  onPreviewMixerRecipe: (nextRecipe: UnifiedMixerRecipe) => void;
  onApplyMixerRecipe: () => void;
  onCancelMixerPreview: () => void;
  onChangeCaveData: (label: string, next: CaveDocumentData) => void;
  onChangeCaveOpeningBlend: (label: string, next: CaveOpeningBlendSettings) => void;
}

const CompactSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  disabled?: boolean;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, unit = '', disabled = false, onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-[#9aa3af]">{label}</span>
      <span className="text-[#e6e8eb] font-medium tabular-nums">
        {Number.isInteger(step) ? Math.round(value) : value.toFixed(2)}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full studio-slider disabled:opacity-40"
    />
  </div>
);

export const LayerManagerPanel: React.FC<LayerManagerPanelProps> = ({
  layers,
  activeLayerId,
  isMixerActive,
  draftRecipe,
  mixerDirty,
  caveData,
  caveOpeningBlend,
  defaultFilter = 'all',
  onSelectActiveLayer,
  onChangeLayer,
  onAddLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onMoveLayer,
  onFlattenSelected,
  onAttachDisplacementFromGallery,
  onOpenGalleryForSource,
  onPreviewMixerRecipe,
  onApplyMixerRecipe,
  onCancelMixerPreview,
  onChangeCaveData,
  onChangeCaveOpeningBlend,
}) => {
  const [domainFilter, setDomainFilter] = useState<'all' | LayerDomain>(defaultFilter);
  const [selectedMergeIds, setSelectedMergeIds] = useState<string[]>([]);
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [expandedLayerId, setExpandedLayerId] = useState<string | null>(null);
  // Only explicitly opened rows are expanded; newly added/imported layers stay compact by default.
  const [expandedLayerRows, setExpandedLayerRows] = useState<Set<string>>(() => new Set());
  const [blendPanelOpen, setBlendPanelOpen] = useState(false);
  const [basePanelOpen, setBasePanelOpen] = useState(false);

  const visibleLayers = useMemo(() => {
    if (domainFilter === 'all') return layers;
    return layers.filter((l) => l.domain === domainFilter);
  }, [layers, domainFilter]);

  const activeLayer = useMemo(
    () => layers.find((l) => l.id === activeLayerId) ?? null,
    [layers, activeLayerId]
  );

  const activeRecipe = draftRecipe ?? activeLayer?.mixerRecipe ?? null;

  const toggleMergeId = (id: string) => {
    setMergeError(null);
    setSelectedMergeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleRunMerge = () => {
    const res = onFlattenSelected(selectedMergeIds);
    if (!res.ok) {
      setMergeError(res.error ?? 'Unable to merge selected layers.');
    } else {
      setMergeError(null);
      setSelectedMergeIds([]);
    }
  };

  const updateRecipe = (updater: (prev: UnifiedMixerRecipe) => UnifiedMixerRecipe) => {
    if (!activeRecipe || !activeLayer || activeLayer.locked) return;
    onPreviewMixerRecipe(updater(structuredClone(activeRecipe)));
  };

  return (
    <div className="space-y-4">
      {/* Contextual Material Mixer Panel — shown ONLY when Mixer tool is active */}
      {isMixerActive && (
        <section
          id="inspector-section-mixer"
          className="bg-[#121820] border border-[#2d4a66] rounded-[var(--radius-panel)] p-3 space-y-3"
        >
          <div className="flex items-center justify-between border-b border-[#243444] pb-2">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#79d6f0]">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Material Mixer · Active Layer</span>
            </div>
            {mixerDirty && (
              <span className="text-[10px] font-medium text-[#f59e0b]">Live Preview</span>
            )}
          </div>

          {!activeLayer ? (
            <div className="p-2.5 rounded border border-[#4a3820] bg-[#211b13] text-[11px] text-[#f59e0b]">
              Select a Surface or Cave layer in the Shared Layer Stack below to configure its Material Mixer recipe.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 p-2 rounded-[var(--radius-btn)] bg-[#161f29] border border-[#2a394a]">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#e6e8eb] truncate">
                    {activeLayer.name}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-[#8d96a3] mt-0.5">
                    {activeLayer.domain === 'surface' ? (
                      <span className="inline-flex items-center gap-1 text-[#34d399]">
                        <Mountain className="w-3 h-3" />
                        <span>Surface Terrain</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#c084fc]">
                        <Box className="w-3 h-3" />
                        <span>Cave · {caveData.name}</span>
                      </span>
                    )}
                  </div>
                </div>
                {activeLayer.locked && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-[#f59e0b]">
                    <Lock className="w-3 h-3" />
                    <span>Locked</span>
                  </span>
                )}
              </div>

              {activeLayer.payloadKind === 'cave-displacement' ? (
                <div className="p-2.5 rounded border border-[#3e3148] bg-[#1c1623] text-[11px] text-[#d8b4fe]">
                  Displacement detail layers control relief depth via Layer Fill (0–100%). Select a Surface PBR or Cave Colour layer to edit a Material Mixer recipe.
                </div>
              ) : activeRecipe && (
                <div className="space-y-3">
                  {/* Multi-Source Gallery Recipe */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
                        Gallery Sources ({activeRecipe.sources.length})
                      </span>
                      <button
                        type="button"
                        disabled={activeLayer.locked}
                        onClick={() =>
                          updateRecipe((r) => {
                            const nextMat =
                              AVAILABLE_PBR_MATERIALS[r.sources.length % AVAILABLE_PBR_MATERIALS.length];
                            r.sources.push({
                              id: `src-${Date.now()}-${r.sources.length}`,
                              materialId: nextMat,
                              weight: 0.5,
                              worldScale: activeLayer.domain === 'cave' ? 0.12 : 0.08,
                              seed: r.autoTile.seed + r.sources.length * 29,
                            });
                            return r;
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-btn)] bg-[#1b2936] hover:bg-[#233546] disabled:opacity-40 border border-[#324d66] text-[10px] text-[#79d6f0] cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Gallery Source</span>
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {activeRecipe.sources.map((src, sIdx) => (
                        <div
                          key={src.id}
                          className="p-2 rounded-[var(--radius-btn)] npanel-subsurface border border-[#26303c] space-y-1.5"
                        >
                          <div className="flex items-center gap-2">
                            <img
                              src={`/assets/textures/${src.materialId}/albedo.png`}
                              alt={src.materialId}
                              className="w-7 h-7 rounded-[var(--radius-btn)] border border-[#2c343e] object-cover bg-[#0d1116]"
                            />
                            <select
                              value={src.materialId}
                              disabled={activeLayer.locked}
                              onChange={(e) =>
                                updateRecipe((r) => {
                                  r.sources[sIdx].materialId = e.target.value;
                                  return r;
                                })
                              }
                              className="flex-1 bg-[#161a20] border border-[#2c343e] rounded-[var(--radius-input)] px-1.5 py-1 text-[11px] text-[#e6e8eb]"
                            >
                              {AVAILABLE_PBR_MATERIALS.map((m) => (
                                <option key={m} value={m}>
                                  {m}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={activeLayer.locked}
                              onClick={() =>
                                onOpenGalleryForSource('textures', { recipeSourceIndex: sIdx })
                              }
                              className="px-2 py-1 rounded-[var(--radius-btn)] bg-[#1d2630] border border-[#303a46] text-[10px] text-[#79d6f0] cursor-pointer"
                            >
                              Gallery
                            </button>
                            {activeRecipe.sources.length > 1 && (
                              <button
                                type="button"
                                disabled={activeLayer.locked}
                                onClick={() =>
                                  updateRecipe((r) => {
                                    r.sources = r.sources.filter((_, i) => i !== sIdx);
                                    return r;
                                  })
                                }
                                aria-label="Remove recipe source"
                                className="p-1 text-[#8d96a3] hover:text-[#f43f5e] cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>

                          <CompactSlider
                            label="Source Mix Weight"
                            value={src.weight}
                            min={0.05}
                            max={1}
                            step={0.05}
                            disabled={activeLayer.locked}
                            onChange={(weight) =>
                              updateRecipe((r) => {
                                r.sources[sIdx].weight = weight;
                                return r;
                              })
                            }
                          />
                          <CompactSlider
                            label="Tile Scale"
                            value={src.worldScale}
                            min={0.02}
                            max={0.28}
                            step={0.01}
                            disabled={activeLayer.locked}
                            onChange={(worldScale) =>
                              updateRecipe((r) => {
                                r.sources[sIdx].worldScale = worldScale;
                                return r;
                              })
                            }
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Blend Mode & Auto-Tile Seam Reduction */}
                  <div className="p-2.5 rounded-[var(--radius-btn)] npanel-subsurface border border-[#242c35] space-y-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
                      Blend &amp; Seam-Reduced Auto-Tile
                    </div>
                    <label className="block space-y-1 text-[11px]">
                      <span className="text-[#9aa3af]">Blend Mode</span>
                      <select
                        value={activeRecipe.blendMode}
                        disabled={activeLayer.locked}
                        onChange={(e) =>
                          updateRecipe((r) => {
                            r.blendMode = e.target.value as MixerBlendMode;
                            return r;
                          })
                        }
                        className="w-full min-h-7 px-2 rounded bg-[#161a20] border border-[#2a313b] text-[#e6e8eb]"
                      >
                        <option value="normal">Normal</option>
                        <option value="height-biased">Height-Biased</option>
                        <option value="multiply">Multiply</option>
                        <option value="add-clamped">Add-Clamped</option>
                      </select>
                    </label>
                    <CompactSlider
                      label="Seam Suppression"
                      value={activeRecipe.autoTile.seamSuppression}
                      min={0}
                      max={1}
                      step={0.05}
                      disabled={activeLayer.locked}
                      onChange={(seamSuppression) =>
                        updateRecipe((r) => {
                          r.autoTile.seamSuppression = seamSuppression;
                          return r;
                        })
                      }
                    />
                    <CompactSlider
                      label="Anti-Tiling Jitter"
                      value={activeRecipe.autoTile.randomAmount}
                      min={0}
                      max={1}
                      step={0.05}
                      disabled={activeLayer.locked}
                      onChange={(randomAmount) =>
                        updateRecipe((r) => {
                          r.autoTile.randomAmount = randomAmount;
                          return r;
                        })
                      }
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <CompactSlider
                        label="Rotation"
                        value={activeRecipe.autoTile.rotationDeg}
                        min={-180}
                        max={180}
                        step={5}
                        unit="°"
                        disabled={activeLayer.locked}
                        onChange={(rotationDeg) =>
                          updateRecipe((r) => {
                            r.autoTile.rotationDeg = rotationDeg;
                            return r;
                          })
                        }
                      />
                      <CompactSlider
                        label="Scale Var"
                        value={activeRecipe.autoTile.scaleVar}
                        min={0}
                        max={0.6}
                        step={0.05}
                        disabled={activeLayer.locked}
                        onChange={(scaleVar) =>
                          updateRecipe((r) => {
                            r.autoTile.scaleVar = scaleVar;
                            return r;
                          })
                        }
                      />
                    </div>
                  </div>

                  {/* Domain-Contextual Masks: Surface vs Cave */}
                  {activeLayer.domain === 'surface' ? (
                    <div className="p-2.5 rounded-[var(--radius-btn)] npanel-subsurface border border-[#22362d] space-y-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#34d399]">
                        Surface Terrain Masks
                      </div>
                      <label className="block space-y-1 text-[11px]">
                        <span className="text-[#9aa3af]">Mask Source</span>
                        <select
                          value={activeRecipe.surfaceMask.maskSource}
                          disabled={activeLayer.locked}
                          onChange={(e) =>
                            updateRecipe((r) => {
                              r.surfaceMask.maskSource = e.target.value as MixerMaskSource;
                              return r;
                            })
                          }
                          className="w-full min-h-7 px-2 rounded bg-[#161a20] border border-[#2a313b] text-[#e6e8eb]"
                        >
                          <option value="weight-channel">Paint Channel</option>
                          <option value="slope">Slope Angle Range</option>
                          <option value="height">Elevation Range</option>
                          <option value="noise">World Noise</option>
                        </select>
                      </label>
                      {activeRecipe.surfaceMask.maskSource === 'weight-channel' && (
                        <div className="grid grid-cols-4 gap-1 text-[10px]">
                          {(['Grass', 'Rock', 'Sand', 'Snow'] as const).map((chLabel, idx) => (
                            <button
                              key={chLabel}
                              type="button"
                              disabled={activeLayer.locked}
                              onClick={() =>
                                updateRecipe((r) => {
                                  r.surfaceMask.weightChannel = idx as MaterialChannel;
                                  return r;
                                })
                              }
                              className={`py-1 rounded border cursor-pointer ${
                                activeRecipe.surfaceMask.weightChannel === idx
                                  ? 'bg-[#1c2b28] text-[#34d399] border-[#2b4c42]'
                                  : 'bg-[#14171c] text-[#9aa3af] border-[#282e36]'
                              }`}
                            >
                              {chLabel}
                            </button>
                          ))}
                        </div>
                      )}
                      {activeRecipe.surfaceMask.maskSource === 'slope' && (
                        <div className="space-y-1.5">
                          <CompactSlider
                            label="Min Slope"
                            value={activeRecipe.surfaceMask.slopeMinDeg}
                            min={0}
                            max={85}
                            step={1}
                            unit="°"
                            onChange={(slopeMinDeg) =>
                              updateRecipe((r) => {
                                r.surfaceMask.slopeMinDeg = slopeMinDeg;
                                return r;
                              })
                            }
                          />
                          <CompactSlider
                            label="Max Slope"
                            value={activeRecipe.surfaceMask.slopeMaxDeg}
                            min={5}
                            max={90}
                            step={1}
                            unit="°"
                            onChange={(slopeMaxDeg) =>
                              updateRecipe((r) => {
                                r.surfaceMask.slopeMaxDeg = slopeMaxDeg;
                                return r;
                              })
                            }
                          />
                        </div>
                      )}
                      {activeRecipe.surfaceMask.maskSource === 'height' && (
                        <div className="space-y-1.5">
                          <CompactSlider
                            label="Min Altitude"
                            value={activeRecipe.surfaceMask.altMinM}
                            min={-25}
                            max={50}
                            step={0.5}
                            unit=" m"
                            onChange={(altMinM) =>
                              updateRecipe((r) => {
                                r.surfaceMask.altMinM = altMinM;
                                return r;
                              })
                            }
                          />
                          <CompactSlider
                            label="Max Altitude"
                            value={activeRecipe.surfaceMask.altMaxM}
                            min={-15}
                            max={60}
                            step={0.5}
                            unit=" m"
                            onChange={(altMaxM) =>
                              updateRecipe((r) => {
                                r.surfaceMask.altMaxM = altMaxM;
                                return r;
                              })
                            }
                          />
                        </div>
                      )}
                      <CompactSlider
                        label="Height Bias Influence"
                        value={activeRecipe.heightInfluence}
                        min={0}
                        max={1}
                        step={0.05}
                        onChange={(heightInfluence) =>
                          updateRecipe((r) => {
                            r.heightInfluence = heightInfluence;
                            return r;
                          })
                        }
                      />
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-[var(--radius-btn)] npanel-subsurface border border-[#3a284b] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#c084fc]">
                          Cave SDF &amp; Class Masks
                        </span>
                        <label className="flex items-center gap-1 text-[10px] text-[#c7cdd6] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activeRecipe.caveMask.useSdfNormals}
                            onChange={(e) =>
                              updateRecipe((r) => {
                                r.caveMask.useSdfNormals = e.target.checked;
                                return r;
                              })
                            }
                            className="accent-[#c084fc]"
                          />
                          <span>SDF Normals</span>
                        </label>
                      </div>

                      {caveData.pickedSurfaceOverride && (
                        <div className="flex items-center justify-between px-2 py-1 rounded bg-[#1d2733] text-[10px] text-[#79d6f0]">
                          <span className="capitalize">
                            Picked Surface: {caveData.pickedSurfaceOverride.replace('-', ' ')}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeCaveData('Clear Picked Surface Override', {
                                ...caveData,
                                pickedSurfaceOverride: null,
                              })
                            }
                            className="underline cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-1 text-[10px]">
                        {ALL_CAVE_SURFACE_CLASSES.map((cls: CaveSurfaceClass) => {
                          const enabled = activeRecipe.caveMask.targetClasses.includes(cls);
                          return (
                            <button
                              key={cls}
                              type="button"
                              onClick={() =>
                                updateRecipe((r) => {
                                  const has = r.caveMask.targetClasses.includes(cls);
                                  r.caveMask.targetClasses = has
                                    ? r.caveMask.targetClasses.filter((c) => c !== cls)
                                    : [...r.caveMask.targetClasses, cls];
                                  return r;
                                })
                              }
                              className={`px-1.5 py-1 rounded border text-left capitalize truncate cursor-pointer ${
                                enabled
                                  ? 'bg-[#291e38] text-[#e9d5ff] border-[#523770]'
                                  : 'bg-[#14171c] text-[#8d96a3] border-[#262b33]'
                              }`}
                            >
                              {cls.replace('-', ' ')}
                            </button>
                          );
                        })}
                      </div>

                      <CompactSlider
                        label="Curvature Bias"
                        value={activeRecipe.caveMask.curvatureBias}
                        min={0}
                        max={1}
                        step={0.05}
                        onChange={(curvatureBias) =>
                          updateRecipe((r) => {
                            r.caveMask.curvatureBias = curvatureBias;
                            return r;
                          })
                        }
                      />
                      <CompactSlider
                        label="Entrance Falloff"
                        value={activeRecipe.caveMask.entranceFalloffDist}
                        min={1}
                        max={24}
                        step={0.5}
                        unit=" m"
                        onChange={(entranceFalloffDist) =>
                          updateRecipe((r) => {
                            r.caveMask.entranceFalloffDist = entranceFalloffDist;
                            return r;
                          })
                        }
                      />
                    </div>
                  )}

                  {/* Explicit Apply / Cancel */}
                  <div className="flex gap-1.5 pt-1">
                    <button
                      type="button"
                      disabled={activeLayer.locked || !mixerDirty}
                      onClick={onApplyMixerRecipe}
                      className="flex-1 min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-btn)] bg-[#1c322b] hover:bg-[#244238] disabled:opacity-40 text-[#34d399] border border-[#2b5848] text-xs font-medium cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Apply Mix to Active Layer</span>
                    </button>
                    <button
                      type="button"
                      disabled={!mixerDirty}
                      onClick={onCancelMixerPreview}
                      className="min-h-[34px] px-3 inline-flex items-center justify-center rounded-[var(--radius-btn)] bg-[#1e232b] hover:bg-[#2a303b] disabled:opacity-40 text-[#c7cdd6] border border-[#323a46] text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Unified Photoshop-Style Surface & Cave Layer Manager */}
      <section
        id="inspector-section-surface-layers"
        className="space-y-2.5 pt-3 border-t border-[#282e36]"
      >
        <div className="flex items-center justify-between gap-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] flex items-center gap-1.5">
            <Layers className="w-3 h-3 text-[#38bdf8]" />
            <span>Shared Layers ({layers.length})</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onAddLayer('surface')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-btn)] bg-[#1c2b28] hover:bg-[#243934] border border-[#2b4c42] text-[10px] text-[#34d399] cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Surface</span>
            </button>
            <button
              type="button"
              onClick={() => onAddLayer('cave')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-btn)] bg-[#251c32] hover:bg-[#312442] border border-[#4a3466] text-[10px] text-[#c084fc] cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Cave</span>
            </button>
          </div>
        </div>

        {/* Domain Filter Tabs */}
        <div className="grid grid-cols-3 gap-1 text-[11px]">
          {(['all', 'surface', 'cave'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setDomainFilter(tab)}
              className={`min-h-[28px] rounded-[var(--radius-btn)] capitalize border cursor-pointer ${
                domainFilter === tab
                  ? 'bg-[#222b36] text-[#38bdf8] border-[#33485e] font-medium'
                  : 'bg-[#121519] text-[#8d96a3] border-[#262c34]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {mergeError && (
          <div
            role="alert"
            className="flex items-start gap-2 p-2 rounded-[var(--radius-btn)] bg-[#2a191d] border border-[#612d37] text-[11px] text-[#fca5a5]"
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#f43f5e]" />
            <span>{mergeError}</span>
          </div>
        )}

        <div className="space-y-2">
          {visibleLayers.map((layer) => {
            const isTarget = activeLayerId === layer.id;
            const isCheckedForMerge = selectedMergeIds.includes(layer.id);
            const isAdvOpen = expandedLayerId === layer.id;
            const isLayerOpen = expandedLayerRows.has(layer.id);
            const primaryMat = layer.mixerRecipe.sources[0]?.materialId ?? layer.materialId ?? '';
            return (
              <div
                key={layer.id}
                className={`npanel-subsurface border rounded-[var(--radius-btn)] p-2.5 space-y-2 ${
                  isTarget ? 'border-[#38bdf8] bg-[#14202a]' : 'border-[#252b34]'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={isCheckedForMerge}
                    aria-label={`Select ${layer.name} for merge`}
                    onChange={() => toggleMergeId(layer.id)}
                    className="accent-[#38bdf8] shrink-0 cursor-pointer"
                  />
                  {layer.domain === 'surface' && (layer.paintColor ? (
                    <span
                      aria-label={`Solid paint colour ${layer.paintColor}`}
                      className="w-7 h-7 rounded-[var(--radius-btn)] border border-[#506070] shrink-0"
                      style={{ backgroundColor: layer.paintColor }}
                    />
                  ) : primaryMat ? (
                    <img
                      src={`/assets/textures/${primaryMat}/albedo.png`}
                      alt={layer.name}
                      className="w-7 h-7 rounded-[var(--radius-btn)] border border-[#2c343e] object-cover shrink-0 bg-[#0d1116]"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-[var(--radius-btn)] border border-dashed border-[#3b4653] bg-[#11161c] text-[7px] text-[#82909f] grid place-items-center shrink-0">BLANK</span>
                  ))}
                  <div className="flex-1 min-w-0">
                    <input
                      type="text"
                      value={layer.name}
                      disabled={layer.locked}
                      onChange={(e) => onChangeLayer(layer.id, { name: e.target.value }, 'Rename Layer')}
                      className="w-full bg-transparent border-b border-transparent focus:border-[#38bdf8] outline-none text-xs font-medium text-[#e6e8eb] truncate"
                    />
                    <div className="flex items-center gap-1.5 text-[10px] mt-0.5">
                      {layer.domain === 'surface' ? (
                        <span className="inline-flex items-center gap-1 text-[#34d399]">
                          <Mountain className="w-2.5 h-2.5" />
                          <span>Surface · Ch {(layer.weightChannel ?? 0) + 1}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#c084fc]">
                          <Box className="w-2.5 h-2.5" />
                          <span>
                            Cave ({caveData.name})
                            {layer.payloadKind === 'cave-displacement' ? ' · Disp' : ''}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectActiveLayer(layer.id)}
                    aria-pressed={isTarget}
                    className={`px-2 py-1 rounded-[var(--radius-btn)] border text-[10px] shrink-0 cursor-pointer ${
                      isTarget
                        ? 'bg-[#1d3242] text-[#38bdf8] border-[#38bdf8]'
                        : 'bg-[#161b21] text-[#9aa3af] border-[#2e3642]'
                    }`}
                  >
                    {isTarget ? 'Active' : 'Select'}
                  </button>
                  <button
                    type="button"
                    aria-label={isLayerOpen ? `Collapse ${layer.name}` : `Expand ${layer.name}`}
                    aria-expanded={isLayerOpen}
                    title={isLayerOpen ? 'Collapse layer controls' : 'Expand layer controls'}
                    onClick={() => setExpandedLayerRows((prev) => {
                      const next = new Set(prev);
                      if (next.has(layer.id)) next.delete(layer.id);
                      else next.add(layer.id);
                      return next;
                    })}
                    className="w-8 h-8 grid place-items-center rounded-[var(--radius-btn)] border border-[#303a46] text-[#9aa3af] hover:text-white hover:bg-[#202a34] shrink-0 cursor-pointer"
                  >
                    {isLayerOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {isLayerOpen && (
                  <div className="space-y-2 pt-2 border-t border-[#202a34]">
                {/* Visibility / Solo / Lock / Order / Duplicate / Delete */}
                <div className="flex items-center justify-between gap-1 text-[10.5px]">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeLayer(layer.id, { visible: !layer.visible }, 'Toggle Layer Visibility')
                      }
                      aria-label={`Toggle ${layer.name} visibility`}
                      className={`p-1 rounded border cursor-pointer ${
                        layer.visible
                          ? 'bg-[#1c2b28] text-[#34d399] border-[#2b4c42]'
                          : 'bg-[#181b20] text-[#7e8794] border-[#282e36]'
                      }`}
                    >
                      {layer.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeLayer(layer.id, { solo: !layer.solo }, 'Toggle Solo')}
                      className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                        layer.solo
                          ? 'bg-[#2b2419] text-[#f59e0b] border-[#524023]'
                          : 'bg-[#181b20] text-[#8d96a3] border-[#282e36]'
                      }`}
                    >
                      Solo
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeLayer(layer.id, { locked: !layer.locked }, 'Toggle Lock')}
                      className={`p-1 rounded border cursor-pointer ${
                        layer.locked
                          ? 'bg-[#2b2419] text-[#f59e0b] border-[#524023]'
                          : 'bg-[#181b20] text-[#8d96a3] border-[#282e36]'
                      }`}
                    >
                      {layer.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    </button>
                    {layer.domain === 'surface' && (
                      <button
                        type="button"
                        disabled={layer.locked}
                        onClick={() => onOpenGalleryForSource('textures', { mixerLayerId: layer.id })}
                        className="px-1.5 py-0.5 rounded bg-[#1b222a] border border-[#303a46] text-[#79d6f0] cursor-pointer disabled:opacity-40"
                      >
                        Pick PBR
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => onMoveLayer(layer.id, -1)}
                      aria-label="Move layer up"
                      className="p-1 text-[#9aa3af] hover:text-white cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onMoveLayer(layer.id, 1)}
                      aria-label="Move layer down"
                      className="p-1 text-[#9aa3af] hover:text-white cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateLayer(layer.id)}
                      title="Duplicate layer"
                      className="p-1 text-[#9aa3af] hover:text-[#38bdf8] cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={layer.locked || layer.payloadKind === 'cave-displacement'}
                      onClick={() => onDeleteLayer(layer.id)}
                      title="Delete layer"
                      className="p-1 text-[#9aa3af] hover:text-[#f43f5e] disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Visual Opacity (only affects visual compositing) */}
                {layer.payloadKind !== 'cave-displacement' && (
                  <CompactSlider
                    label="Visual Opacity"
                    value={layer.opacity}
                    min={0}
                    max={1}
                    step={0.05}
                    disabled={layer.locked}
                    onChange={(opacity) =>
                      onChangeLayer(layer.id, { opacity }, `Set Opacity (${layer.name})`)
                    }
                  />
                )}

                {/* Per-Layer Layer Fill (0..100% — ONLY grayscale displacement contribution) */}
                {layer.grayscaleDisplacement && layer.layerFill !== null ? (
                  <CompactSlider
                    label="Layer Fill (Disp)"
                    value={layer.layerFill}
                    min={0}
                    max={100}
                    step={1}
                    unit="%"
                    disabled={layer.locked}
                    onChange={(layerFill) =>
                      onChangeLayer(layer.id, { layerFill }, `Set Layer Fill (${layer.name})`)
                    }
                  />
                ) : (
                  <div className="flex items-center justify-between text-[10.5px] text-[#6d7682] py-0.5">
                    <span>Layer Fill: No displacement source</span>
                    {layer.payloadKind !== 'cave-colour' && !layer.locked && (
                      <button
                        type="button"
                        onClick={() => onAttachDisplacementFromGallery(layer.id)}
                        className="text-[#79d6f0] hover:underline cursor-pointer"
                      >
                        + Attach Disp
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setExpandedLayerId(isAdvOpen ? null : layer.id)}
                  className="w-full flex items-center justify-between text-[10.5px] text-[#8d96a3] hover:text-white pt-0.5 cursor-pointer"
                >
                  <span className="flex items-center gap-1">
                    <Sliders className="w-3 h-3" />
                    <span>Blend &amp; Seed</span>
                  </span>
                  {isAdvOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                </button>

                {isAdvOpen && (
                  <div className="pt-2 border-t border-[#222830] space-y-2 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#9aa3af]">Blend Mode</span>
                      <select
                        value={layer.blendMode}
                        disabled={layer.locked}
                        onChange={(e) =>
                          onChangeLayer(
                            layer.id,
                            { blendMode: e.target.value as MixerBlendMode },
                            `Change Blend Mode (${layer.name})`
                          )
                        }
                        className="bg-[#161a20] border border-[#2c343e] rounded px-2 py-1 text-[#e6e8eb]"
                      >
                        <option value="normal">Normal</option>
                        <option value="height-biased">Height-Biased</option>
                        <option value="multiply">Multiply</option>
                        <option value="add-clamped">Add-Clamped</option>
                      </select>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#9aa3af]">Seed</span>
                      <div className="flex items-center gap-1">
                        <span className="tabular-nums text-[#e6e8eb]">{layer.mixerRecipe.autoTile.seed}</span>
                        <button
                          type="button"
                          disabled={layer.locked || layer.mixerRecipe.autoTile.seedLocked}
                          onClick={() => {
                            const nextSeed = Math.floor(Math.random() * 90000) + 100;
                            const nextRecipe = structuredClone(layer.mixerRecipe);
                            nextRecipe.autoTile.seed = nextSeed;
                            onChangeLayer(layer.id, { mixerRecipe: nextRecipe }, 'Reroll Layer Seed');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1a2027] border border-[#2c343e] text-[#c7cdd6] cursor-pointer disabled:opacity-40"
                        >
                          <Shuffle className="w-3 h-3" />
                          <span>Reroll</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Protected Cave Base Layer — compact by default to keep the shared stack tidy. */}
        {(domainFilter === 'all' || domainFilter === 'cave') && (
          <div className="npanel-subsurface p-2.5 rounded-[var(--radius-btn)] border border-[#3a2f40] space-y-2">
            <button
              type="button"
              aria-expanded={basePanelOpen}
              onClick={() => setBasePanelOpen((open) => !open)}
              className="w-full min-h-[30px] flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <span className="min-w-0 flex items-center gap-1.5 text-[11px] font-medium text-[#e9d5ff]">
                <Lock className="w-3 h-3 text-[#f59e0b] shrink-0" />
                <span className="truncate">{caveData.substrateMode === 'clay-only' ? 'Clay-Only Base' : 'Sand-to-Clay Base'}</span>
                <span className="text-[9px] text-[#9aa3af] font-normal">Protected</span>
              </span>
              {basePanelOpen ? <ChevronDown className="w-3.5 h-3.5 text-[#9aa3af]" /> : <ChevronRight className="w-3.5 h-3.5 text-[#9aa3af]" />}
            </button>
            {basePanelOpen && (
              <div className="pt-2 border-t border-[#3a2f40] space-y-2">
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    aria-pressed={caveData.substrateMode !== 'clay-only'}
                    onClick={() => onChangeCaveData('Use Sand-to-Clay Base', { ...caveData, substrateMode: 'sand-to-clay' })}
                    className={`min-h-[34px] rounded-[var(--radius-btn)] border text-[10px] cursor-pointer ${caveData.substrateMode !== 'clay-only' ? 'bg-[#29213a] text-[#e9d5ff] border-[#69518d]' : 'bg-[#171b20] text-[#9aa3af] border-[#303743]'}`}
                  >Sand → Clay</button>
                  <button
                    type="button"
                    aria-pressed={caveData.substrateMode === 'clay-only'}
                    onClick={() => onChangeCaveData('Use Clay-Only Base', { ...caveData, substrateMode: 'clay-only' })}
                    className={`min-h-[34px] rounded-[var(--radius-btn)] border text-[10px] cursor-pointer ${caveData.substrateMode === 'clay-only' ? 'bg-[#29213a] text-[#e9d5ff] border-[#69518d]' : 'bg-[#171b20] text-[#9aa3af] border-[#303743]'}`}
                  >Clay only</button>
                </div>
                {caveData.substrateMode !== 'clay-only' ? (
                  <CompactSlider
                    label="Sand → Clay Mix"
                    value={caveData.sandToClay.mixAmount}
                    min={0}
                    max={1}
                    step={0.05}
                    onChange={(mixAmount) => onChangeCaveData('Adjust Sand-to-Clay Base', {
                      ...caveData,
                      sandToClay: { ...caveData.sandToClay, mixAmount },
                    })}
                  />
                ) : (
                  <p className="text-[10px] text-[#9aa3af]">Uniform clay base for spline-generated cave tunnels. Paint layers remain editable above this base.</p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Domain-Safe Merge / Flatten Selected */}
        <button
          type="button"
          onClick={handleRunMerge}
          disabled={selectedMergeIds.length < 2}
          className="w-full min-h-[34px] flex items-center justify-center gap-1.5 rounded-[var(--radius-btn)] bg-[#192028] hover:bg-[#232c38] disabled:opacity-40 text-[#c7cdd6] border border-[#2f3946] text-[11px] font-medium cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#38bdf8]" />
          <span>
            Merge / Flatten Selected ({selectedMergeIds.length})
          </span>
        </button>
      </section>

      {/* Non-Destructive Cave-Landscape Opening Blend */}
      <section className="pt-3 border-t border-[#282e36] space-y-2">
        <button
          type="button"
          onClick={() => setBlendPanelOpen((v) => !v)}
          className="w-full flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#9aa3af] hover:text-white cursor-pointer"
        >
          <span>Cave–Landscape Opening Blend</span>
          {blendPanelOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>

        {blendPanelOpen && (
          <div className="p-2.5 rounded-[var(--radius-btn)] npanel-subsurface border border-[#252c35] space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-1.5 text-[#c7cdd6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={caveOpeningBlend.enabled}
                  onChange={(e) =>
                    onChangeCaveOpeningBlend('Toggle Cave Opening Blend', {
                      ...caveOpeningBlend,
                      enabled: e.target.checked,
                    })
                  }
                  className="accent-[#38bdf8]"
                />
                <span>Enable Opening Blend</span>
              </label>
              <label className="flex items-center gap-1.5 text-[11px] text-[#9aa3af] cursor-pointer">
                <input
                  type="checkbox"
                  checked={caveOpeningBlend.previewEnabled}
                  onChange={(e) =>
                    onChangeCaveOpeningBlend('Toggle Opening Blend Preview', {
                      ...caveOpeningBlend,
                      previewEnabled: e.target.checked,
                    })
                  }
                  className="accent-[#38bdf8]"
                />
                <span>Live Preview</span>
              </label>
            </div>

            <CompactSlider
              label="Blend Distance"
              value={caveOpeningBlend.blendDistance}
              min={0.5}
              max={12}
              step={0.5}
              unit=" m"
              disabled={!caveOpeningBlend.enabled}
              onChange={(blendDistance) =>
                onChangeCaveOpeningBlend('Adjust Cave Opening Blend Distance', {
                  ...caveOpeningBlend,
                  blendDistance,
                })
              }
            />
            <CompactSlider
              label="Smoothness Curve"
              value={caveOpeningBlend.smoothness}
              min={0}
              max={1}
              step={0.05}
              disabled={!caveOpeningBlend.enabled}
              onChange={(smoothness) =>
                onChangeCaveOpeningBlend('Adjust Cave Opening Blend Smoothness', {
                  ...caveOpeningBlend,
                  smoothness,
                })
              }
            />
            <CompactSlider
              label="Material Continuity"
              value={caveOpeningBlend.materialContinuity}
              min={0}
              max={1}
              step={0.05}
              disabled={!caveOpeningBlend.enabled}
              onChange={(materialContinuity) =>
                onChangeCaveOpeningBlend('Adjust Cave Opening Material Continuity', {
                  ...caveOpeningBlend,
                  materialContinuity,
                })
              }
            />
            <button
              type="button"
              onClick={() =>
                onChangeCaveOpeningBlend('Reset Cave Opening Blend', {
                  ...DEFAULT_CAVE_OPENING_BLEND,
                })
              }
              className="w-full min-h-[30px] inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-btn)] bg-[#161a20] hover:bg-[#1e242c] border border-[#2b333e] text-[11px] text-[#9aa3af] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Opening Blend</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
