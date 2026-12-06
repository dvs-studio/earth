import React from 'react';
import { Box, Layers, Sprout, X } from 'lucide-react';
import {
  MaterialChannel,
  ScatterKind,
  TerrainPreset,
  WorkspaceMode,
} from '../engine/types';

interface LeftScenePanelProps {
  workspace: WorkspaceMode;
  materialChannel: MaterialChannel;
  onSelectMaterialChannel: (c: MaterialChannel) => void;
  scatterKind: ScatterKind;
  onSelectScatterKind: (k: ScatterKind) => void;
  onApplyPreset: (preset: TerrainPreset) => void;
  onCloseMobile?: () => void;
}

export const MATERIAL_CHANNELS: ReadonlyArray<{
  id: MaterialChannel;
  name: string;
  swatch: string;
}> = [
  { id: 0, name: 'Alpine Grass', swatch: '#4a6e32' },
  { id: 1, name: 'Granite Rock', swatch: '#68645e' },
  { id: 2, name: 'River Sand', swatch: '#b9a378' },
  { id: 3, name: 'Summit Snow', swatch: '#dce5ee' },
];

const PRESETS: ReadonlyArray<{ id: TerrainPreset; label: string }> = [
  { id: 'alpine', label: 'Alpine Peaks' },
  { id: 'canyon', label: 'Canyon & Mesa' },
  { id: 'archipelago', label: 'Archipelago' },
  { id: 'rolling', label: 'Rolling Hills' },
  { id: 'flat', label: 'Blank Plane' },
];

export const LeftScenePanel: React.FC<LeftScenePanelProps> = ({
  workspace,
  materialChannel,
  onSelectMaterialChannel,
  scatterKind,
  onSelectScatterKind,
  onApplyPreset,
  onCloseMobile,
}) => {
  return (
    <aside
      aria-label="Scene & Layers Panel"
      className="w-56 max-w-[85vw] bg-[#16191d] border-r border-[#282e36] flex flex-col justify-between overflow-y-auto shrink-0 z-30 max-[899px]:absolute max-[899px]:inset-y-0 max-[899px]:left-0 max-[899px]:shadow-2xl"
    >
      <div className="p-2.5 space-y-4">
        <div className="flex items-center justify-between min-[900px]:hidden pb-2 border-b border-[#282e36]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9aa3af]">
            Scene & Layers
          </span>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close Scene Panel"
              className="min-w-[40px] min-h-[40px] grid place-items-center rounded text-[#9aa3af] hover:text-white hover:bg-[#232830] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Workspace-contextual collections / surface layers */}
        {workspace === 'materials' && (
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] px-1 mb-1.5">
              Surface Channels
            </div>
            <div className="space-y-1">
              {MATERIAL_CHANNELS.map((ch) => {
                const active = materialChannel === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onSelectMaterialChannel(ch.id)}
                    className={`w-full min-h-[40px] flex items-center gap-2.5 px-2.5 rounded text-xs cursor-pointer ${
                      active
                        ? 'bg-[#222933] text-white border border-[#384759]'
                        : 'text-[#c7cdd6] hover:bg-[#1e232a] border border-transparent'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-sm border border-black/40 shrink-0"
                      style={{ backgroundColor: ch.swatch }}
                    />
                    <span>{ch.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {workspace === 'scatter' && (
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] px-1 mb-1.5">
              Asset Collection
            </div>
            <div className="space-y-1">
              {(
                [
                  { id: 'pine', label: 'Alpine Pine', icon: Box },
                  { id: 'oak', label: 'Broadleaf Oak', icon: Box },
                  { id: 'rock', label: 'Granite Boulder', icon: Box },
                  { id: 'shrub', label: 'Meadow Shrub', icon: Sprout },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectScatterKind(item.id)}
                    className={`w-full min-h-[40px] flex items-center gap-2 px-2.5 rounded text-xs cursor-pointer ${
                      scatterKind === item.id
                        ? 'bg-[#222933] text-white border border-[#384759]'
                        : 'text-[#c7cdd6] hover:bg-[#1e232a] border border-transparent'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 text-[#8d96a3]" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {workspace === 'volumetric' && (
          <p className="text-[11px] text-[#8d96a3] px-1 leading-relaxed">
            Surface Nets signed distance volume spans the central 48m zone (negative inside solid).
          </p>
        )}

        {workspace === 'paths' && (
          <p className="text-[11px] text-[#8d96a3] px-1 leading-relaxed">
            Click terrain surface points to plot spline waypoints, edit profile sliders on the right, then bake to terrain.
          </p>
        )}

        {/* Landscape Presets */}
        <div className={workspace === 'terrain' || workspace === 'environment' || workspace === 'export' ? '' : 'pt-3 border-t border-[#282e36]'}>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] px-1 mb-1.5 flex items-center gap-1.5">
            <Layers className="w-3 h-3" />
            <span>Terrain Presets</span>
          </div>
          <div className="grid grid-cols-1 gap-1">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onApplyPreset(p.id)}
                className="w-full min-h-[38px] text-left px-2.5 rounded text-xs text-[#b7bec8] hover:text-white hover:bg-[#1e232a] border border-transparent hover:border-[#2d3540] transition-colors cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Keyboard Reference Footer */}
      <div className="p-2.5 border-t border-[#282e36] bg-[#13161a] text-[11px] text-[#7e8794] space-y-1">
        <div className="flex justify-between">
          <span>Sculpt / Apply</span>
          <span className="text-[#c7cdd6]">Left Drag</span>
        </div>
        <div className="flex justify-between">
          <span>Orbit Camera</span>
          <span className="text-[#c7cdd6]">Right / Alt Drag</span>
        </div>
        <div className="flex justify-between">
          <span>Invert Brush</span>
          <span className="text-[#c7cdd6]">Hold Shift</span>
        </div>
        <div className="flex justify-between">
          <span>Brush Radius</span>
          <span className="text-[#c7cdd6]">[ / ]</span>
        </div>
      </div>
    </aside>
  );
};
