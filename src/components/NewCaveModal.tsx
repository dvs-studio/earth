import React, { useEffect, useState } from 'react';
import { Lock, Mountain, Shuffle, Unlock, X } from 'lucide-react';
import { NewCaveOptions } from '../engine/CaveSystem';
import { CaveTemplateKind, CaveVoxelPreset } from '../engine/types';

interface NewCaveModalProps {
  open: boolean;
  onConfirm: (options: NewCaveOptions) => void;
  onCancel: () => void;
}

const CAVE_MATERIAL_OPTIONS = [
  { id: 'cobble', label: 'Cobble Stone' },
  { id: 'mud-soil', label: 'Mud Soil' },
  { id: 'alpine-rock', label: 'Alpine Rock' },
  { id: 'basalt', label: 'Basalt' },
  { id: 'sandstone', label: 'Sandstone' },
  { id: 'moss-lichen', label: 'Moss & Lichen' },
  { id: 'granite', label: 'Granite' },
];

const TEMPLATES: ReadonlyArray<{ id: CaveTemplateKind; label: string; desc: string }> = [
  { id: 'natural-chamber', label: 'Natural Chamber', desc: 'Hollowed stone cavern + mouth' },
  { id: 'tunnel', label: 'Through Tunnel', desc: 'Open subterranean bore passage' },
  { id: 'chamber-tunnel', label: 'Chamber + Tunnel', desc: 'Linked central dome & passage' },
  { id: 'stone-arch', label: 'Stone Arch', desc: 'Spanning rock bridge over terrain' },
  { id: 'empty', label: 'Empty Volume', desc: 'Blank SDF canvas for hand sculpting' },
];

const VOXEL_PRESETS: ReadonlyArray<{ id: CaveVoxelPreset; label: string; badge: string }> = [
  { id: 'draft', label: 'Draft', badge: 'Fast sculpt' },
  { id: 'standard', label: 'Standard', badge: 'Balanced 49×29×49' },
  { id: 'fine', label: 'Fine Detail', badge: 'High relief' },
];

export const NewCaveModal: React.FC<NewCaveModalProps> = ({ open, onConfirm, onCancel }) => {
  const [name, setName] = useState('Limestone Cavern');
  const [template, setTemplate] = useState<CaveTemplateKind>('natural-chamber');
  const [voxelPreset, setVoxelPreset] = useState<CaveVoxelPreset>('standard');
  const [boundsRadius, setBoundsRadius] = useState(14);
  const [entranceCount, setEntranceCount] = useState(1);
  const [floorMaterialId, setFloorMaterialId] = useState('cobble');
  const [wallMaterialId, setWallMaterialId] = useState('alpine-rock');
  const [ceilingMaterialId, setCeilingMaterialId] = useState('basalt');
  const [seed, setSeed] = useState(4021);
  const [seedLocked, setSeedLocked] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-80 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-cave-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="bg-[#16191d] border border-[#2f3742] rounded-[var(--radius-panel)] w-full max-w-lg max-h-[calc(100dvh-2rem)] flex flex-col shadow-2xl overflow-hidden text-[#e6e8eb]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#282e36] shrink-0">
          <div className="flex items-center gap-2">
            <Mountain className="w-4 h-4 text-[#f59e0b]" />
            <h2 id="new-cave-modal-title" className="text-sm font-semibold text-white">
              New Volumetric Cave Setup
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel New Cave"
            className="min-w-[40px] min-h-[40px] grid place-items-center rounded-[var(--radius-btn)] text-[#8d96a3] hover:text-white hover:bg-[#232830] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto text-xs">
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[#9aa3af]">Cave Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={64}
              className="w-full bg-[#111315] border border-[#2c343e] rounded-[var(--radius-input)] px-2.5 py-2 text-xs text-white"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-[#9aa3af]">Geometry Template</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTemplate(t.id)}
                  className={`text-left p-2 rounded-[var(--radius-btn)] border cursor-pointer ${
                    template === t.id
                      ? 'bg-[#251f16] border-[#f59e0b]/70 text-white'
                      : 'bg-[#111315] border-[#282e36] text-[#c7cdd6] hover:border-[#39424f]'
                  }`}
                >
                  <div className="font-medium text-xs">{t.label}</div>
                  <div className="text-[10px] text-[#8d96a3]">{t.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-[#9aa3af]">Voxel Density Preset</span>
            <div className="grid grid-cols-3 gap-1.5">
              {VOXEL_PRESETS.map((vp) => (
                <button
                  key={vp.id}
                  type="button"
                  onClick={() => setVoxelPreset(vp.id)}
                  className={`p-2 rounded-[var(--radius-btn)] border text-center cursor-pointer ${
                    voxelPreset === vp.id
                      ? 'bg-[#1f2c38] border-[#38bdf8] text-[#38bdf8]'
                      : 'bg-[#111315] border-[#282e36] text-[#c7cdd6] hover:text-white'
                  }`}
                >
                  <div className="font-medium">{vp.label}</div>
                  <div className="text-[10px] text-[#8d96a3]">{vp.badge}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <div className="flex justify-between">
                <span className="text-[#9aa3af]">Bounds Radius</span>
                <span className="text-white tabular-nums">{boundsRadius} m</span>
              </div>
              <input
                type="range"
                min={6}
                max={22}
                step={1}
                value={boundsRadius}
                onChange={(e) => setBoundsRadius(parseInt(e.target.value, 10))}
                className="w-full studio-slider"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between">
                <span className="text-[#9aa3af]">Entrance Count</span>
                <span className="text-white tabular-nums">{entranceCount}</span>
              </div>
              <input
                type="range"
                min={0}
                max={3}
                step={1}
                value={entranceCount}
                onChange={(e) => setEntranceCount(parseInt(e.target.value, 10))}
                className="w-full studio-slider"
              />
            </label>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#242a32]">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
              Default Surface Materials (Floor / Wall / Ceiling)
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] text-[#8d96a3]">Floor</span>
                <select
                  value={floorMaterialId}
                  onChange={(e) => setFloorMaterialId(e.target.value)}
                  className="w-full bg-[#111315] border border-[#2c343e] rounded-[var(--radius-input)] px-1.5 py-1.5 text-[11px] text-white"
                >
                  {CAVE_MATERIAL_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[10px] text-[#8d96a3]">Wall</span>
                <select
                  value={wallMaterialId}
                  onChange={(e) => setWallMaterialId(e.target.value)}
                  className="w-full bg-[#111315] border border-[#2c343e] rounded-[var(--radius-input)] px-1.5 py-1.5 text-[11px] text-white"
                >
                  {CAVE_MATERIAL_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[10px] text-[#8d96a3]">Ceiling</span>
                <select
                  value={ceilingMaterialId}
                  onChange={(e) => setCeilingMaterialId(e.target.value)}
                  className="w-full bg-[#111315] border border-[#2c343e] rounded-[var(--radius-input)] px-1.5 py-1.5 text-[11px] text-white"
                >
                  {CAVE_MATERIAL_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="bg-[#111315] border border-[#242a32] rounded-[var(--radius-panel)] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-[#e6e8eb]">Material Distribution Seed</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  value={seed}
                  disabled={seedLocked}
                  onChange={(e) => setSeed(parseInt(e.target.value, 10) || 1)}
                  className="w-24 bg-[#171b20] border border-[#2c343e] rounded-[var(--radius-input)] px-2 py-1 text-right text-white tabular-nums disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setSeedLocked((v) => !v)}
                  title={seedLocked ? 'Unlock material seed' : 'Lock material seed'}
                  className="p-1.5 rounded-[var(--radius-btn)] bg-[#1b2027] border border-[#2f3844] text-[#c7cdd6] cursor-pointer"
                >
                  {seedLocked ? <Lock className="w-3.5 h-3.5 text-[#f59e0b]" /> : <Unlock className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  disabled={seedLocked}
                  onClick={() => setSeed(Math.floor(Math.random() * 89999) + 10000)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-btn)] bg-[#1b2027] border border-[#2f3844] text-[#c7cdd6] hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Reroll</span>
                </button>
              </div>
            </div>
            <p className="text-[11px] text-[#8d96a3] leading-relaxed">
              This seed controls only initial Sand-to-Clay &amp; surface material distribution. Cave SDF geometry remains deterministic for the selected template.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[#282e36] bg-[#13161a] shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[38px] px-3 rounded-[var(--radius-btn)] bg-[#1d2229] hover:bg-[#262d36] text-[#c7cdd6] border border-[#303946] text-xs cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() =>
              onConfirm({
                name,
                template,
                voxelPreset,
                boundsRadius,
                entranceCount,
                seed,
                floorMaterialId,
                wallMaterialId,
                ceilingMaterialId,
              })
            }
            className="min-h-[38px] px-4 rounded-[var(--radius-btn)] bg-[#2d2316] hover:bg-[#3c2d1b] text-[#f59e0b] border border-[#614722] text-xs font-medium cursor-pointer"
          >
            Create Cave Setup (Undoable)
          </button>
        </div>
      </div>
    </div>
  );
};
