import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Flower2,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Shuffle,
  Sprout,
  Timer,
  Trash2,
  Trees,
  Unlock,
} from 'lucide-react';
import {
  ProceduralVegetationTemplate,
  ScatterKind,
  VegetationParticleLayer,
  VegetationSourceKind,
  VegetationSystemState,
} from '../engine/types';
import { estimateVegetationMemoryBytes } from '../engine/VegetationSystem';

interface VegetationParticlePanelProps {
  vegetationSystem: VegetationSystemState;
  pendingSprayCount: number;
  pendingSpraySecondsLeft: number | null;
  activeSpraySourceKind: VegetationSourceKind;
  onChangeActiveSpraySourceKind: (k: VegetationSourceKind) => void;
  scatterKind: ScatterKind;
  onSelectScatterKind: (k: ScatterKind) => void;
  onForceGroupPendingSpray: () => void;
  onDiscardPendingSpray: () => void;
  onOpenCardAuthoring: (tplId: string | null) => void;
  onCreateWholeFieldLayer: (sourceKind: VegetationSourceKind) => void;
  onSelectActiveLayer: (id: string) => void;
  onSelectActiveTemplate: (id: string) => void;
  onUpdateLayer: (id: string, patch: Partial<VegetationParticleLayer>, label?: string) => void;
  onRegenerateLayer: (id: string) => void;
  onClearLayerExclusion: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onChangeSprayIdleDelay: (sec: number) => void;
}

const GLB_OPTIONS: Array<{ id: ScatterKind; label: string }> = [
  { id: 'pine', label: 'Alpine Pine (GLB)' },
  { id: 'oak', label: 'Broadleaf Oak (GLB)' },
  { id: 'shrub', label: 'Meadow Shrub (GLB)' },
  { id: 'rock', label: 'Granite Boulder (GLB)' },
];

export const VegetationParticlePanel: React.FC<VegetationParticlePanelProps> = ({
  vegetationSystem,
  pendingSprayCount,
  pendingSpraySecondsLeft,
  activeSpraySourceKind,
  onChangeActiveSpraySourceKind,
  scatterKind,
  onSelectScatterKind,
  onForceGroupPendingSpray,
  onDiscardPendingSpray,
  onOpenCardAuthoring,
  onCreateWholeFieldLayer,
  onSelectActiveLayer,
  onSelectActiveTemplate,
  onUpdateLayer,
  onRegenerateLayer,
  onClearLayerExclusion,
  onDuplicateLayer,
  onDeleteLayer,
  onChangeSprayIdleDelay,
}) => {
  const [cardsGroupOpen, setCardsGroupOpen] = useState(true);
  const [glbGroupOpen, setGlbGroupOpen] = useState(true);
  const [wholeFieldGroupOpen, setWholeFieldGroupOpen] = useState(true);
  const [manualSprayGroupOpen, setManualSprayGroupOpen] = useState(true);

  const mem = estimateVegetationMemoryBytes(vegetationSystem);
  const wholeFieldLayers = vegetationSystem.particleLayers.filter(
    (l) => l.distributionMode === 'whole-field'
  );
  const manualSprayLayers = vegetationSystem.particleLayers.filter(
    (l) => l.distributionMode === 'manual-spray'
  );

  const renderParticleLayerCard = (layer: VegetationParticleLayer) => {
    const isActive = vegetationSystem.activeParticleLayerId === layer.id;
    const isGlb = layer.sourceKind === 'glb-vegetation';
    const tpl: ProceduralVegetationTemplate | undefined = layer.templateId
      ? vegetationSystem.templates.find((t) => t.id === layer.templateId)
      : undefined;

    return (
      <div
        key={layer.id}
        className={`rounded-[var(--radius-btn)] border p-2 space-y-2 ${
          isActive
            ? 'bg-[#19222c] border-[#365370]'
            : 'npanel-subsurface border-[#262d36]'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateLayer(layer.id, { collapsed: !layer.collapsed }, 'Toggle Layer Collapse')}
            className="text-[#9aa3af] hover:text-white cursor-pointer"
            aria-label={layer.collapsed ? 'Expand particle layer' : 'Collapse particle layer'}
          >
            {layer.collapsed ? (
              <ChevronRight className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectActiveLayer(layer.id)}
            className="flex-1 min-w-0 text-left cursor-pointer"
          >
            <div className="text-xs font-medium text-white truncate">{layer.name}</div>
            <div className="text-[10px] text-[#8d96a3] truncate tabular-nums">
              {isGlb ? `GLB · ${layer.glbKind ?? 'shrub'}` : `Cards · ${tpl?.name ?? 'Template'}`} ·{' '}
              {layer.instances.length} inst
              {layer.previewOnly ? ' · Preview Only' : ''}
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onUpdateLayer(layer.id, { visible: !layer.visible }, 'Toggle Vegetation Layer Visibility')}
              title={layer.visible ? 'Hide layer (non-destructive)' : 'Show layer'}
              className="w-6 h-6 grid place-items-center rounded bg-[#14181e] border border-[#28303a] text-[#c7cdd6] hover:text-white cursor-pointer"
            >
              {layer.visible ? <Eye className="w-3 h-3 text-[#34d399]" /> : <EyeOff className="w-3 h-3 text-[#64748b]" />}
            </button>
            <button
              type="button"
              onClick={() => onDuplicateLayer(layer.id)}
              title="Duplicate layer"
              className="w-6 h-6 grid place-items-center rounded bg-[#14181e] border border-[#28303a] text-[#9aa3af] hover:text-white cursor-pointer"
            >
              <Copy className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteLayer(layer.id)}
              title="Delete layer (Undoable)"
              className="w-6 h-6 grid place-items-center rounded bg-[#23181c] border border-[#452631] text-[#f43f5e] cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {!layer.collapsed && (
          <div className="space-y-2 pt-1.5 border-t border-[#262d36]">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={layer.name}
                onChange={(e) => onUpdateLayer(layer.id, { name: e.target.value }, 'Rename Particle Layer')}
                className="flex-1 min-w-0 bg-[#14181d] border border-[#2b333d] rounded px-2 py-1 text-[11px] text-white"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateLayer(layer.id, { previewOnly: !layer.previewOnly }, 'Toggle Preview Mode')
                }
                className={`px-2 py-1 rounded text-[10px] border cursor-pointer ${
                  layer.previewOnly
                    ? 'bg-[#2c2515] text-[#fbbf24] border-[#5e4a20]'
                    : 'bg-[#14181d] text-[#8d96a3] border-[#2b333d]'
                }`}
              >
                {layer.previewOnly ? 'Preview' : 'Committed'}
              </button>
            </div>

            <div className="text-[10px] text-[#7e8794] flex justify-between tabular-nums">
              <span>Source ID: {isGlb ? `glb:${layer.glbKind}` : layer.templateId}</span>
              <span>Mode: {layer.distributionMode}</span>
            </div>

            {layer.distributionMode === 'whole-field' && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1">
                  {(['exact-count', 'target-density'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        onUpdateLayer(
                          layer.id,
                          { wholeField: { ...layer.wholeField, sizingMode: m } },
                          'Change Distribution Sizing'
                        )
                      }
                      className={`min-h-[26px] rounded text-[10px] border cursor-pointer ${
                        layer.wholeField.sizingMode === m
                          ? 'bg-[#1c2b28] text-[#34d399] border-[#2d7a64]'
                          : 'bg-[#14181d] text-[#9aa3af] border-[#262d36]'
                      }`}
                    >
                      {m === 'exact-count' ? 'Exact Count' : 'Target Density'}
                    </button>
                  ))}
                </div>

                {layer.wholeField.sizingMode === 'exact-count' ? (
                  <label className="block space-y-0.5 text-[10px]">
                    <div className="flex justify-between text-[#9aa3af] tabular-nums">
                      <span>Target Count</span>
                      <span className="text-white">{layer.wholeField.targetCount}</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={1500}
                      step={20}
                      value={layer.wholeField.targetCount}
                      onChange={(e) =>
                        onUpdateLayer(
                          layer.id,
                          {
                            wholeField: {
                              ...layer.wholeField,
                              targetCount: parseInt(e.target.value, 10),
                            },
                          },
                          'Adjust Target Count'
                        )
                      }
                      className="w-full studio-slider"
                    />
                  </label>
                ) : (
                  <label className="block space-y-0.5 text-[10px]">
                    <div className="flex justify-between text-[#9aa3af] tabular-nums">
                      <span>Density (/100m²)</span>
                      <span className="text-white">{layer.wholeField.targetDensityPer100m2.toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={20}
                      step={0.5}
                      value={layer.wholeField.targetDensityPer100m2}
                      onChange={(e) =>
                        onUpdateLayer(
                          layer.id,
                          {
                            wholeField: {
                              ...layer.wholeField,
                              targetDensityPer100m2: parseFloat(e.target.value),
                            },
                          },
                          'Adjust Target Density'
                        )
                      }
                      className="w-full studio-slider"
                    />
                  </label>
                )}

                <label className="block space-y-0.5 text-[10px]">
                  <div className="flex justify-between text-[#9aa3af] tabular-nums">
                    <span>Clumping (−Even / +Cluster)</span>
                    <span className="text-white">{layer.wholeField.clumpingFactor.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={layer.wholeField.clumpingFactor}
                    onChange={(e) =>
                      onUpdateLayer(
                        layer.id,
                        {
                          wholeField: {
                            ...layer.wholeField,
                            clumpingFactor: parseFloat(e.target.value),
                          },
                        },
                        'Adjust Clumping Factor'
                      )
                    }
                    className="w-full studio-slider"
                  />
                </label>

                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <label className="space-y-0.5 text-[#9aa3af]">
                    <div className="flex justify-between tabular-nums">
                      <span>Min Slope</span>
                      <span>{layer.wholeField.minSlopeDeg}°</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={45}
                      step={1}
                      value={layer.wholeField.minSlopeDeg}
                      onChange={(e) =>
                        onUpdateLayer(layer.id, {
                          wholeField: {
                            ...layer.wholeField,
                            minSlopeDeg: parseFloat(e.target.value),
                          },
                        })
                      }
                      className="w-full studio-slider"
                    />
                  </label>
                  <label className="space-y-0.5 text-[#9aa3af]">
                    <div className="flex justify-between tabular-nums">
                      <span>Max Slope</span>
                      <span>{layer.wholeField.maxSlopeDeg}°</span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={80}
                      step={1}
                      value={layer.wholeField.maxSlopeDeg}
                      onChange={(e) =>
                        onUpdateLayer(layer.id, {
                          wholeField: {
                            ...layer.wholeField,
                            maxSlopeDeg: parseFloat(e.target.value),
                          },
                        })
                      }
                      className="w-full studio-slider"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* GLB vegetation exposes strictly ONLY position / scale / yaw jitter */}
            {isGlb && (
              <div className="space-y-1.5 pt-1 border-t border-[#262d36]">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9aa3af]">
                  GLB Jitter Controls Only
                </div>
                {(
                  [
                    ['Position Jitter', 'positionJitter', 0, 2, 0.05, ' m'],
                    ['Scale Jitter', 'scaleJitter', 0, 0.8, 0.05, ''],
                    ['Rotation / Yaw Jitter', 'rotationJitterDeg', 0, 180, 5, '°'],
                  ] as const
                ).map(([lbl, key, min, max, step, unit]) => (
                  <label key={key} className="block space-y-0.5 text-[10px]">
                    <div className="flex justify-between text-[#9aa3af] tabular-nums">
                      <span>{lbl}</span>
                      <span className="text-white">
                        {Number.isInteger(step) ? layer.glbJitter[key] : layer.glbJitter[key].toFixed(2)}
                        {unit}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      value={layer.glbJitter[key]}
                      onChange={(e) =>
                        onUpdateLayer(
                          layer.id,
                          {
                            glbJitter: { ...layer.glbJitter, [key]: parseFloat(e.target.value) },
                          },
                          'Adjust GLB Jitter'
                        )
                      }
                      className="w-full studio-slider"
                    />
                  </label>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => onUpdateLayer(layer.id, { seedLocked: !layer.seedLocked })}
                className="w-7 h-7 grid place-items-center rounded bg-[#14181d] border border-[#2b333d] text-[#c7cdd6] cursor-pointer"
                title={layer.seedLocked ? 'Seed Locked' : 'Seed Unlocked'}
              >
                {layer.seedLocked ? <Lock className="w-3 h-3 text-[#f59e0b]" /> : <Unlock className="w-3 h-3" />}
              </button>
              <button
                type="button"
                disabled={layer.seedLocked}
                onClick={() =>
                  onUpdateLayer(layer.id, { seed: Math.floor(Math.random() * 89999) + 1000 })
                }
                className="w-7 h-7 grid place-items-center rounded bg-[#14181d] border border-[#2b333d] text-[#c7cdd6] disabled:opacity-40 cursor-pointer"
                title="Reroll Seed"
              >
                <Shuffle className="w-3 h-3" />
              </button>
              {layer.distributionMode === 'whole-field' && (
                <button
                  type="button"
                  onClick={() => onRegenerateLayer(layer.id)}
                  className="flex-1 min-h-[28px] flex items-center justify-center gap-1 rounded bg-[#1c2b28] hover:bg-[#233833] border border-[#2d7a64] text-[11px] font-medium text-[#34d399] cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Regenerate</span>
                </button>
              )}
              {layer.exclusionMaskBase64 && (
                <button
                  type="button"
                  onClick={() => onClearLayerExclusion(layer.id)}
                  className="min-h-[28px] px-2 rounded bg-[#2b2419] border border-[#524023] text-[10px] text-[#f59e0b] cursor-pointer"
                >
                  Clear Exclusion
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <section id="inspector-section-vegetation" className="space-y-3 pt-4 border-t border-[#282e36]">
      <div className="flex items-center justify-between">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
          Procedural Vegetation &amp; Particle Layers
        </div>
        <div className="text-[10px] text-[#8d96a3] tabular-nums">
          {mem.visibleInstanceCount} vis · {(mem.totalBytes / 1024).toFixed(0)} KB
        </div>
      </div>

      {/* Pending Manual Spray Buffer & 10s Settle Banner */}
      {pendingSprayCount > 0 && (
        <div className="rounded-[var(--radius-btn)] bg-[#142621] border border-[#2d7a64] p-2.5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#6ee7b7]">
            <span className="flex items-center gap-1.5 font-medium">
              <Timer className="w-3.5 h-3.5" />
              <span>Pending Spray Stroke ({pendingSprayCount})</span>
            </span>
            <span className="tabular-nums font-semibold">
              {pendingSpraySecondsLeft !== null ? `${pendingSpraySecondsLeft.toFixed(1)}s` : 'Ready'}
            </span>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={onForceGroupPendingSpray}
              className="flex-1 min-h-[30px] rounded-[var(--radius-btn)] bg-[#1f4d3f] hover:bg-[#25604e] border border-[#34d399]/50 text-xs font-medium text-[#d1fae5] cursor-pointer"
            >
              Group Now
            </button>
            <button
              type="button"
              onClick={onDiscardPendingSpray}
              className="min-h-[30px] px-2.5 rounded-[var(--radius-btn)] bg-[#23181c] border border-[#452631] text-xs text-[#fca5a5] cursor-pointer"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* Accordion 1: Procedural Grass & Flowers */}
      <div className="rounded-[var(--radius-btn)] border border-[#262d36] p-2 space-y-2">
        <button
          type="button"
          onClick={() => setCardsGroupOpen((v) => !v)}
          className="w-full flex items-center justify-between text-xs font-medium text-[#dce3eb] cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Flower2 className="w-3.5 h-3.5 text-[#34d399]" />
            <span>Procedural Grass &amp; Flowers ({vegetationSystem.templates.length})</span>
          </span>
          {cardsGroupOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>

        {cardsGroupOpen && (
          <div className="space-y-1.5">
            {vegetationSystem.templates.map((tpl) => {
              const active = vegetationSystem.activeTemplateId === tpl.id;
              return (
                <div
                  key={tpl.id}
                  className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded border text-xs ${
                    active
                      ? 'bg-[#192823] border-[#2d7a64] text-white'
                      : 'bg-[#14181e] border-[#252c35] text-[#c7cdd6]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectActiveTemplate(tpl.id);
                      onChangeActiveSpraySourceKind('procedural-cards');
                    }}
                    className="flex-1 min-w-0 text-left truncate cursor-pointer"
                  >
                    {tpl.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenCardAuthoring(tpl.id)}
                    className="px-2 py-0.5 rounded bg-[#202934] border border-[#32455a] text-[10px] text-[#38bdf8] flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Author PNG Cards</span>
                  </button>
                </div>
              );
            })}

            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => onOpenCardAuthoring(null)}
                className="flex-1 min-h-[30px] flex items-center justify-center gap-1 rounded bg-[#18222a] hover:bg-[#1f2c36] border border-[#2f4558] text-[11px] text-[#79d6f0] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>New PNG Card Template</span>
              </button>
              <button
                type="button"
                onClick={() => onCreateWholeFieldLayer('procedural-cards')}
                className="flex-1 min-h-[30px] flex items-center justify-center gap-1 rounded bg-[#182e24] hover:bg-[#1e3a2d] border border-[#2d7a64] text-[11px] text-[#34d399] cursor-pointer"
              >
                <Sprout className="w-3 h-3" />
                <span>+ Whole-Field Grass</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Accordion 2: GLB Vegetation */}
      <div className="rounded-[var(--radius-btn)] border border-[#262d36] p-2 space-y-2">
        <button
          type="button"
          onClick={() => setGlbGroupOpen((v) => !v)}
          className="w-full flex items-center justify-between text-xs font-medium text-[#dce3eb] cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Trees className="w-3.5 h-3.5 text-[#a78bfa]" />
            <span>GLB Vegetation Alternatives</span>
          </span>
          {glbGroupOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>

        {glbGroupOpen && (
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-1">
              {GLB_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onSelectScatterKind(opt.id);
                    onChangeActiveSpraySourceKind('glb-vegetation');
                  }}
                  className={`min-h-[28px] px-2 rounded text-[10px] border text-left truncate cursor-pointer ${
                    scatterKind === opt.id && activeSpraySourceKind === 'glb-vegetation'
                      ? 'bg-[#241f33] text-[#c4b5fd] border-[#534280]'
                      : 'bg-[#14181e] text-[#9aa3af] border-[#262d36]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onCreateWholeFieldLayer('glb-vegetation')}
              className="w-full min-h-[30px] flex items-center justify-center gap-1 rounded bg-[#241f33] hover:bg-[#2f2844] border border-[#453966] text-[11px] text-[#c4b5fd] cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>+ Whole-Field GLB Layer</span>
            </button>
          </div>
        )}
      </div>

      {/* Accordion 3: Whole-Field Distribution Layers */}
      <div className="rounded-[var(--radius-btn)] border border-[#262d36] p-2 space-y-2">
        <button
          type="button"
          onClick={() => setWholeFieldGroupOpen((v) => !v)}
          className="w-full flex items-center justify-between text-xs font-medium text-[#dce3eb] cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#38bdf8]" />
            <span>Whole-Field Distribution ({wholeFieldLayers.length})</span>
          </span>
          {wholeFieldGroupOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>

        {wholeFieldGroupOpen && (
          <div className="space-y-2">
            {wholeFieldLayers.length === 0 ? (
              <div className="text-[11px] text-[#7e8794]">
                No whole-field layers yet. Add a Procedural Grass or GLB Whole-Field layer above.
              </div>
            ) : (
              wholeFieldLayers.map(renderParticleLayerCard)
            )}
          </div>
        )}
      </div>

      {/* Accordion 4: Manual Spray / Placement Layers */}
      <div className="rounded-[var(--radius-btn)] border border-[#262d36] p-2 space-y-2">
        <button
          type="button"
          onClick={() => setManualSprayGroupOpen((v) => !v)}
          className="w-full flex items-center justify-between text-xs font-medium text-[#dce3eb] cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Timer className="w-3.5 h-3.5 text-[#f59e0b]" />
            <span>Manual Spray / Placement ({manualSprayLayers.length})</span>
          </span>
          {manualSprayGroupOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>

        {manualSprayGroupOpen && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-1 text-[10px]">
              <button
                type="button"
                onClick={() => onChangeActiveSpraySourceKind('procedural-cards')}
                className={`min-h-[26px] rounded border cursor-pointer ${
                  activeSpraySourceKind === 'procedural-cards'
                    ? 'bg-[#182e24] text-[#34d399] border-[#2d7a64]'
                    : 'bg-[#14181e] text-[#9aa3af] border-[#262d36]'
                }`}
              >
                Spray: PNG Cards
              </button>
              <button
                type="button"
                onClick={() => onChangeActiveSpraySourceKind('glb-vegetation')}
                className={`min-h-[26px] rounded border cursor-pointer ${
                  activeSpraySourceKind === 'glb-vegetation'
                    ? 'bg-[#241f33] text-[#c4b5fd] border-[#534280]'
                    : 'bg-[#14181e] text-[#9aa3af] border-[#262d36]'
                }`}
              >
                Spray: GLB Prop
              </button>
            </div>

            <label className="block space-y-0.5 text-[10px]">
              <div className="flex justify-between text-[#9aa3af] tabular-nums">
                <span>Spray Idle Settle Delay</span>
                <span className="text-white">{vegetationSystem.sprayIdleGroupDelaySec}s</span>
              </div>
              <input
                type="range"
                min={3}
                max={30}
                step={1}
                value={vegetationSystem.sprayIdleGroupDelaySec}
                onChange={(e) => onChangeSprayIdleDelay(parseInt(e.target.value, 10))}
                className="w-full studio-slider"
              />
            </label>

            {manualSprayLayers.length === 0 ? (
              <div className="text-[11px] text-[#7e8794]">
                Select the Spray Vegetation tool to paint custom clusters; strokes consolidate automatically after {vegetationSystem.sprayIdleGroupDelaySec}s idle.
              </div>
            ) : (
              manualSprayLayers.map(renderParticleLayerCard)
            )}
          </div>
        )}
      </div>
    </section>
  );
};
