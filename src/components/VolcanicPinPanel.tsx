import React from 'react';
import {
  Crosshair,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Mountain,
  Shuffle,
  Trash2,
  Unlock,
} from 'lucide-react';
import { deriveVentHornitoLayout } from '../engine/VolcanicPins';
import { CraterPinParams, VolcanicPin, VolcanicTool } from '../engine/types';

interface VolcanicPinPanelProps {
  volcanicTool: VolcanicTool;
  pins: VolcanicPin[];
  selectedPinId: string | null;
  hasHoverHit: boolean;
  onSelectPin: (id: string) => void;
  onUpdatePin: (id: string, patch: Partial<VolcanicPin>, label?: string) => void;
  onDeletePin: (id: string) => void;
  onSnapPinToHover: (id: string) => void;
}

const MiniSlider: React.FC<{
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

export const VolcanicPinPanel: React.FC<VolcanicPinPanelProps> = ({
  volcanicTool,
  pins,
  selectedPinId,
  hasHoverHit,
  onSelectPin,
  onUpdatePin,
  onDeletePin,
  onSnapPinToHover,
}) => {
  const selected = pins.find((p) => p.id === selectedPinId) ?? pins[pins.length - 1] ?? null;

  const updateCrater = (pin: Extract<VolcanicPin, { pinType: 'crater' }>, patch: Partial<CraterPinParams>) => {
    onUpdatePin(
      pin.id,
      { craterParams: { ...pin.craterParams, ...patch } },
      'Adjust Crater Parameters'
    );
  };

  return (
    <section id="inspector-section-volcanic" className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] flex items-center gap-1.5">
          <Flame className="w-3 h-3 text-[#f97316]" />
          <span>Volcanic Feature Pins</span>
        </div>
        <span className="text-[10px] text-[#c7cdd6] tabular-nums">
          {pins.length} placed
        </span>
      </div>

      <div className="npanel-subsurface border border-[#242931] rounded-[var(--radius-btn)] p-2.5 text-[11px] text-[#9aa3af] space-y-1">
        <div className="text-[#e6e8eb] font-medium flex items-center gap-1.5">
          {volcanicTool === 'pin-vent-hornito' ? (
            <>
              <Flame className="w-3.5 h-3.5 text-[#f97316]" />
              <span>Click visible Surface or Cave to pin Vent &amp; Hornito (1–3)</span>
            </>
          ) : (
            <>
              <Mountain className="w-3.5 h-3.5 text-[#f43f5e]" />
              <span>Click visible Surface or Cave to pin Procedural Crater (1)</span>
            </>
          )}
        </div>
        <p className="text-[10px] text-[#7e8794] leading-snug">
          Pins are non-destructive persistent handles oriented to the clicked normal and merged cleanly on GLB export.
        </p>
      </div>

      {/* Pin List */}
      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
        {pins.length === 0 ? (
          <div className="npanel-subsurface border border-dashed border-[#2b323b] rounded-[var(--radius-btn)] p-3 text-center text-[11px] text-[#7e8794]">
            No volcanic pins yet. Click anywhere on Terrain or Cave geometry in Tool mode.
          </div>
        ) : (
          pins.map((pin) => {
            const active = selected?.id === pin.id;
            const layout = pin.pinType === 'vent-hornito' ? deriveVentHornitoLayout(pin.seed) : null;
            return (
              <div
                key={pin.id}
                className={`flex items-center gap-1.5 px-2 py-1.5 rounded-[var(--radius-btn)] border text-xs ${
                  active
                    ? 'bg-[#222933] border-[#3d4d61] text-white'
                    : 'bg-[#121519] border-[#242a32] text-[#c7cdd6] hover:bg-[#191d23]'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePin(pin.id, { enabled: !pin.enabled }, 'Toggle Volcanic Pin Visibility')
                  }
                  aria-label={pin.enabled ? `Hide ${pin.name}` : `Show ${pin.name}`}
                  className="p-1 text-[#9aa3af] hover:text-white cursor-pointer shrink-0"
                >
                  {pin.enabled ? (
                    <Eye className="w-3.5 h-3.5 text-[#38bdf8]" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-[#64748b]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onSelectPin(pin.id)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="font-medium truncate flex items-center gap-1.5">
                    {pin.pinType === 'vent-hornito' ? (
                      <Flame className="w-3 h-3 text-[#f97316] shrink-0" />
                    ) : (
                      <Mountain className="w-3 h-3 text-[#f43f5e] shrink-0" />
                    )}
                    <span className="truncate">{pin.name}</span>
                  </div>
                  <div className="text-[10px] text-[#8d96a3] flex items-center gap-2 tabular-nums">
                    <span className="capitalize">
                      {pin.domain} ·{' '}
                      {pin.pinType === 'vent-hornito'
                        ? `${layout?.structureCount ?? 1} hornito${(layout?.structureCount ?? 1) > 1 ? 's' : ''}`
                        : '1 crater'}
                    </span>
                    <span>Blend {Math.round(pin.hostBlend * 100)}%</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onDeletePin(pin.id)}
                  aria-label={`Delete ${pin.name}`}
                  className="p-1 text-[#7e8794] hover:text-[#f43f5e] cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Selected Pin Controls */}
      {selected && (
        <div className="space-y-3 npanel-subsurface border border-[#262d36] rounded-[var(--radius-panel)] p-3">
          <div className="flex items-center justify-between gap-2">
            <input
              type="text"
              value={selected.name}
              aria-label="Volcanic Pin Name"
              onChange={(e) => onUpdatePin(selected.id, { name: e.target.value }, 'Rename Volcanic Pin')}
              className="flex-1 min-w-0 bg-[#111315] border border-[#2a313b] rounded-[var(--radius-input)] px-2 py-1 text-xs font-medium text-white"
            />
            <span className="text-[10px] uppercase tracking-wider text-[#f59e0b] px-1.5 py-0.5 border border-[#423421] bg-[#211b13] rounded shrink-0">
              {selected.domain}
            </span>
          </div>

          {/* Reposition & Alignment */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
                Placement &amp; Rotation
              </span>
              <button
                type="button"
                disabled={!hasHoverHit}
                onClick={() => onSnapPinToHover(selected.id)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-btn)] bg-[#1b222a] hover:bg-[#232d38] disabled:opacity-40 text-[10.5px] text-[#38bdf8] border border-[#2f4558] cursor-pointer"
              >
                <Crosshair className="w-3 h-3" />
                <span>Move to Hover</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-[11px] tabular-nums">
              {(['x', 'y', 'z'] as const).map((axis) => (
                <label key={axis} className="space-y-0.5">
                  <span className="text-[10px] uppercase text-[#7e8794]">{axis} (m)</span>
                  <input
                    type="number"
                    step={0.25}
                    value={Number(selected.position[axis].toFixed(2))}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (Number.isFinite(val)) {
                        onUpdatePin(
                          selected.id,
                          { position: { ...selected.position, [axis]: val } },
                          'Reposition Volcanic Pin'
                        );
                      }
                    }}
                    className="w-full bg-[#111315] border border-[#2a313b] rounded-[var(--radius-input)] px-1.5 py-1 text-right text-white"
                  />
                </label>
              ))}
            </div>

            <MiniSlider
              label="Tangent Rotation"
              value={selected.rotationDeg}
              min={0}
              max={360}
              step={5}
              unit="°"
              onChange={(rotationDeg) => onUpdatePin(selected.id, { rotationDeg }, 'Rotate Volcanic Pin')}
            />
          </div>

          {/* Seed & Lock */}
          <div className="space-y-2 pt-2 border-t border-[#222830]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#9aa3af]">Procedural Seed</span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  value={selected.seed}
                  disabled={selected.seedLocked}
                  onChange={(e) => {
                    const seed = parseInt(e.target.value, 10);
                    if (Number.isFinite(seed)) {
                      onUpdatePin(selected.id, { seed }, 'Change Volcanic Pin Seed');
                    }
                  }}
                  className="w-20 bg-[#111315] border border-[#2a313b] disabled:opacity-55 rounded-[var(--radius-input)] px-2 py-1 text-right text-xs text-white tabular-nums"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePin(
                      selected.id,
                      { seedLocked: !selected.seedLocked },
                      'Toggle Pin Seed Lock'
                    )
                  }
                  title={selected.seedLocked ? 'Unlock Seed' : 'Lock Seed'}
                  aria-label="Toggle Seed Lock"
                  className={`p-1.5 rounded-[var(--radius-btn)] border cursor-pointer ${
                    selected.seedLocked
                      ? 'bg-[#2b2419] border-[#524023] text-[#f59e0b]'
                      : 'bg-[#161a20] border-[#2c343e] text-[#9aa3af] hover:text-white'
                  }`}
                >
                  {selected.seedLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  disabled={selected.seedLocked}
                  onClick={() =>
                    onUpdatePin(
                      selected.id,
                      { seed: Math.floor(Math.random() * 89999) + 1000 },
                      'Reroll Volcanic Pin Seed'
                    )
                  }
                  title="Reroll Seed"
                  aria-label="Reroll Pin Seed"
                  className="p-1.5 rounded-[var(--radius-btn)] bg-[#161a20] border border-[#2c343e] text-[#c7cdd6] hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Host Surface Blend */}
          <div className="pt-2 border-t border-[#222830]">
            <MiniSlider
              label="Host Blend"
              value={selected.hostBlend}
              min={0.05}
              max={1.0}
              step={0.05}
              onChange={(hostBlend) =>
                onUpdatePin(selected.id, { hostBlend }, 'Adjust Volcanic Host Blend')
              }
            />
          </div>

          {/* Type-specific section */}
          {selected.pinType === 'vent-hornito' ? (
            (() => {
              const layout = deriveVentHornitoLayout(selected.seed);
              return (
                <div className="pt-2 border-t border-[#222830] text-[11px] text-[#8d96a3] space-y-1">
                  <div className="flex items-center justify-between text-[#e6e8eb]">
                    <span>Seeded Structures</span>
                    <span className="font-medium text-[#f97316] tabular-nums">
                      {layout.structureCount} {layout.structureCount === 1 ? 'vent/hornito' : 'hornitos'}
                    </span>
                  </div>
                  <p className="text-[10px] text-[#7e8794] leading-snug">
                    Internal depth ({layout.internalSeedDepth.toFixed(2)} m) and Pure Clay substrate are automatically derived from the pin seed with no manual depth or paint controls.
                  </p>
                </div>
              );
            })()
          ) : (
            <div className="space-y-2.5 pt-2 border-t border-[#222830]">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
                Crater Parameters (1 Crater / Pin)
              </div>
              <MiniSlider
                label="Rim Radius"
                value={selected.craterParams.rimRadius}
                min={3.0}
                max={20.0}
                step={0.5}
                unit=" m"
                onChange={(rimRadius) => updateCrater(selected, { rimRadius })}
              />
              <MiniSlider
                label="Rim Height"
                value={selected.craterParams.rimHeight}
                min={0.4}
                max={7.0}
                step={0.2}
                unit=" m"
                onChange={(rimHeight) => updateCrater(selected, { rimHeight })}
              />
              <MiniSlider
                label="Bowl Depth"
                value={selected.craterParams.bowlDepth}
                min={0.5}
                max={9.0}
                step={0.25}
                unit=" m"
                onChange={(bowlDepth) => updateCrater(selected, { bowlDepth })}
              />
              <MiniSlider
                label="Wall Steepness"
                value={selected.craterParams.wallSteepness}
                min={0.4}
                max={2.5}
                step={0.05}
                onChange={(wallSteepness) => updateCrater(selected, { wallSteepness })}
              />
              <MiniSlider
                label="Rim Irregularity"
                value={selected.craterParams.rimIrregularity}
                min={0}
                max={1}
                step={0.05}
                onChange={(rimIrregularity) => updateCrater(selected, { rimIrregularity })}
              />
              <MiniSlider
                label="Central Cone"
                value={selected.craterParams.centralConeHeight}
                min={0}
                max={2.5}
                step={0.05}
                unit=" m"
                onChange={(centralConeHeight) => updateCrater(selected, { centralConeHeight })}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
};
