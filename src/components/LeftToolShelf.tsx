import React from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Blend,
  Box,
  Crosshair,
  Eraser,
  Layers,
  Minus,
  PaintBucket,
  Paintbrush,
  Plus,
  Route,
  Sparkles,
  SquareStack,
  Trees,
  Waves,
} from 'lucide-react';
import {
  MaterialChannel,
  MaterialTool,
  PathTool,
  ScatterKind,
  ScatterTool,
  TerrainPreset,
  TerrainTool,
  VolumetricTool,
  WorkspaceMode,
} from '../engine/types';

interface LeftToolShelfProps {
  workspace: WorkspaceMode;
  terrainTool: TerrainTool;
  onSelectTerrainTool: (t: TerrainTool) => void;
  materialTool: MaterialTool;
  onSelectMaterialTool: (t: MaterialTool) => void;
  materialChannel: MaterialChannel;
  onSelectMaterialChannel: (c: MaterialChannel) => void;
  volumetricTool: VolumetricTool;
  onSelectVolumetricTool: (t: VolumetricTool) => void;
  pathTool: PathTool;
  onSelectPathTool: (t: PathTool) => void;
  scatterTool: ScatterTool;
  onSelectScatterTool: (t: ScatterTool) => void;
  scatterKind: ScatterKind;
  onSelectScatterKind: (k: ScatterKind) => void;
  onApplyPreset: (preset: TerrainPreset) => void;
  onApplyAutoBiome: () => void;
  onFillMaterial: (ch: MaterialChannel) => void;
}

const TERRAIN_TOOLS: ReadonlyArray<{
  id: TerrainTool;
  label: string;
  hint: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'raise', label: 'Raise', hint: 'Elevate terrain (Shift inverts)', icon: ArrowUpFromLine },
  { id: 'lower', label: 'Lower', hint: 'Carve valleys & basins', icon: ArrowDownToLine },
  { id: 'flatten', label: 'Flatten', hint: 'Level toward target height', icon: Minus },
  { id: 'smooth', label: 'Smooth', hint: 'Soften sharp ridges', icon: Blend },
  { id: 'terrace', label: 'Terrace', hint: 'Stepped geological strata', icon: SquareStack },
  { id: 'noise', label: 'Noise', hint: 'Deterministic fBm detail', icon: Sparkles },
  { id: 'sample', label: 'Sample', hint: 'Pick target elevation', icon: Crosshair },
];

const MATERIAL_CHANNELS: ReadonlyArray<{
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

export const LeftToolShelf: React.FC<LeftToolShelfProps> = ({
  workspace,
  terrainTool,
  onSelectTerrainTool,
  materialTool,
  onSelectMaterialTool,
  materialChannel,
  onSelectMaterialChannel,
  volumetricTool,
  onSelectVolumetricTool,
  pathTool,
  onSelectPathTool,
  scatterTool,
  onSelectScatterTool,
  scatterKind,
  onSelectScatterKind,
  onApplyPreset,
  onApplyAutoBiome,
  onFillMaterial,
}) => {
  return (
    <aside className="landscaper-tool-shelf flex flex-col shrink-0 z-10">
      <div className="p-2.5 space-y-4">
        {/* Context-Sensitive Tool Shelf */}
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] px-1 mb-1.5">
            {workspace} Tools
          </div>

          {workspace === 'terrain' && (
            <div className="space-y-1">
              {TERRAIN_TOOLS.map((tool) => {
                const Icon = tool.icon;
                const active = terrainTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => onSelectTerrainTool(tool.id)}
                    title={tool.hint}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#222b36] text-[#38bdf8] border border-[#33485e]'
                        : 'text-[#c7cdd6] hover:bg-[#1e232a] border border-transparent'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-medium">{tool.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {workspace === 'materials' && (
            <div className="space-y-3">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => onSelectMaterialTool('paint')}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs cursor-pointer ${
                    materialTool === 'paint'
                      ? 'bg-[#1c2b28] text-[#34d399] border border-[#2b4c42]'
                      : 'text-[#c7cdd6] hover:bg-[#1e232a] border border-transparent'
                  }`}
                >
                  <Paintbrush className="w-3.5 h-3.5" />
                  <span>Paint Weight Brush</span>
                </button>
                <button
                  type="button"
                  onClick={onApplyAutoBiome}
                  className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs text-[#c7cdd6] hover:bg-[#1e232a] border border-[#282e36] cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#34d399]" />
                  <span>Auto-Biome by Slope</span>
                </button>
                <button
                  type="button"
                  onClick={() => onFillMaterial(materialChannel)}
                  className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs text-[#c7cdd6] hover:bg-[#1e232a] border border-[#282e36] cursor-pointer"
                >
                  <PaintBucket className="w-3.5 h-3.5 text-[#9aa3af]" />
                  <span>Fill Active Material</span>
                </button>
              </div>

              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] px-1 mb-1.5">
                  Surface Layers
                </div>
                <div className="space-y-1">
                  {MATERIAL_CHANNELS.map((ch) => {
                    const active = materialChannel === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => onSelectMaterialChannel(ch.id)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs cursor-pointer ${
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
            </div>
          )}

          {workspace === 'volumetric' && (
            <div className="space-y-1">
              {[
                { id: 'add-solid' as VolumetricTool, label: 'Add Solid SDF', icon: Plus },
                { id: 'carve-void' as VolumetricTool, label: 'Carve Cave / Void', icon: Eraser },
                { id: 'smooth-sdf' as VolumetricTool, label: 'Smooth Volume', icon: Blend },
              ].map((t) => {
                const Icon = t.icon;
                const active = volumetricTool === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectVolumetricTool(t.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs cursor-pointer ${
                      active
                        ? 'bg-[#2b2419] text-[#f59e0b] border border-[#524023]'
                        : 'text-[#c7cdd6] hover:bg-[#1e232a] border border-transparent'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
              <p className="text-[11px] text-[#7e8794] px-1 pt-2 leading-relaxed">
                Uses signed distance fields (negative inside solid) meshed via Surface Nets inside the central 48m volume.
              </p>
            </div>
          )}

          {workspace === 'paths' && (
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => onSelectPathTool('draw-road')}
                className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs cursor-pointer ${
                  pathTool === 'draw-road'
                    ? 'bg-[#2b2419] text-[#f59e0b] border border-[#524023]'
                    : 'text-[#c7cdd6] hover:bg-[#1e232a] border border-transparent'
                }`}
              >
                <Route className="w-3.5 h-3.5" />
                <span>Plot Road Spline</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectPathTool('draw-river')}
                className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs cursor-pointer ${
                  pathTool === 'draw-river'
                    ? 'bg-[#192833] text-[#38bdf8] border border-[#2c4b63]'
                    : 'text-[#c7cdd6] hover:bg-[#1e232a] border border-transparent'
                }`}
              >
                <Waves className="w-3.5 h-3.5" />
                <span>Plot River Channel</span>
              </button>
              <p className="text-[11px] text-[#7e8794] px-1 pt-2 leading-relaxed">
                Click points in the 3D viewport to place control nodes, then bake the path profile into the heightfield.
              </p>
            </div>
          )}

          {workspace === 'scatter' && (
            <div className="space-y-3">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => onSelectScatterTool('paint-scatter')}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs cursor-pointer ${
                    scatterTool === 'paint-scatter'
                      ? 'bg-[#241f33] text-[#a78bfa] border border-[#453966]'
                      : 'text-[#c7cdd6] hover:bg-[#1e232a] border border-transparent'
                  }`}
                >
                  <Trees className="w-3.5 h-3.5" />
                  <span>Paint Instances</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectScatterTool('erase-scatter')}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs cursor-pointer ${
                    scatterTool === 'erase-scatter'
                      ? 'bg-[#2d1c22] text-[#f43f5e] border border-[#562b38]'
                      : 'text-[#c7cdd6] hover:bg-[#1e232a] border border-transparent'
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Erase Instances</span>
                </button>
              </div>

              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] px-1 mb-1.5">
                  Asset Collection
                </div>
                <div className="space-y-1">
                  {(
                    [
                      { id: 'pine', label: 'Alpine Pine' },
                      { id: 'oak', label: 'Broadleaf Oak' },
                      { id: 'shrub', label: 'Meadow Shrub' },
                      { id: 'rock', label: 'Granite Boulder' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectScatterKind(item.id)}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-xs cursor-pointer ${
                        scatterKind === item.id
                          ? 'bg-[#222933] text-white border border-[#384759]'
                          : 'text-[#c7cdd6] hover:bg-[#1e232a] border border-transparent'
                      }`}
                    >
                      <Box className="w-3 h-3 text-[#8d96a3]" />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {(workspace === 'environment' || workspace === 'export') && (
            <div className="text-xs text-[#8d96a3] px-1 leading-relaxed">
              Adjust {workspace === 'environment' ? 'water, solar lighting, and quality tier' : 'GLB, heightmap PNG, and .earth project exports'} in the inspector panel on the right.
            </div>
          )}
        </div>

        {/* Landscape Presets */}
        <div className="pt-3 border-t border-[#282e36]">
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
                className="w-full text-left px-2.5 py-1.5 rounded text-xs text-[#b7bec8] hover:text-white hover:bg-[#1e232a] border border-transparent hover:border-[#2d3540] transition-colors cursor-pointer"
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
