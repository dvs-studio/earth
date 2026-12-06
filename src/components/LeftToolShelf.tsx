import React, { useRef } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Blend,
  Crosshair,
  Eraser,
  Info,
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
import { TOOL_DESCRIPTORS, ToolDescriptor } from '../engine/toolDescriptors';
import {
  MaterialChannel,
  MaterialTool,
  PathTool,
  ScatterTool,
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
  volumetricTool: VolumetricTool;
  onSelectVolumetricTool: (t: VolumetricTool) => void;
  pathTool: PathTool;
  onSelectPathTool: (t: PathTool) => void;
  scatterTool: ScatterTool;
  onSelectScatterTool: (t: ScatterTool) => void;
  onApplyAutoBiome: () => void;
  onFillMaterial: (ch: MaterialChannel) => void;
  onShowToolHelp: (descriptor: ToolDescriptor, mode: 'hover' | 'card') => void;
  onHideHoverHelp: () => void;
}

const TERRAIN_TOOLS: ReadonlyArray<{
  id: TerrainTool;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'raise', label: 'Raise', icon: ArrowUpFromLine },
  { id: 'lower', label: 'Lower', icon: ArrowDownToLine },
  { id: 'flatten', label: 'Flatten', icon: Minus },
  { id: 'smooth', label: 'Smooth', icon: Blend },
  { id: 'terrace', label: 'Terrace', icon: SquareStack },
  { id: 'noise', label: 'Noise', icon: Sparkles },
  { id: 'sample', label: 'Sample', icon: Crosshair },
];

export const LeftToolShelf: React.FC<LeftToolShelfProps> = ({
  workspace,
  terrainTool,
  onSelectTerrainTool,
  materialTool,
  onSelectMaterialTool,
  materialChannel,
  volumetricTool,
  onSelectVolumetricTool,
  pathTool,
  onSelectPathTool,
  scatterTool,
  onSelectScatterTool,
  onApplyAutoBiome,
  onFillMaterial,
  onShowToolHelp,
  onHideHoverHelp,
}) => {
  const hoverTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const suppressNextClickRef = useRef(false);

  const clearTimers = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const renderToolButton = (
    toolId: string,
    label: string,
    Icon: React.FC<{ className?: string }>,
    active: boolean,
    activeClass: string,
    onSelect: () => void
  ) => {
    const desc = TOOL_DESCRIPTORS[toolId];
    return (
      <div key={toolId} className="inline-flex items-center shrink-0 rounded-md border border-[#2a313b] bg-[#14181c]">
        <button
          type="button"
          onClick={() => {
            if (suppressNextClickRef.current) {
              suppressNextClickRef.current = false;
              return;
            }
            onSelect();
          }}
          onMouseEnter={() => {
            if (!desc) return;
            clearTimers();
            hoverTimerRef.current = window.setTimeout(() => onShowToolHelp(desc, 'hover'), 450);
          }}
          onMouseLeave={() => {
            clearTimers();
            onHideHoverHelp();
          }}
          onFocus={() => {
            if (desc) onShowToolHelp(desc, 'hover');
          }}
          onBlur={() => onHideHoverHelp()}
          onTouchStart={() => {
            if (!desc) return;
            suppressNextClickRef.current = false;
            clearTimers();
            longPressTimerRef.current = window.setTimeout(() => {
              suppressNextClickRef.current = true;
              onShowToolHelp(desc, 'card');
            }, 560);
          }}
          onTouchEnd={() => clearTimers()}
          onTouchCancel={() => clearTimers()}
          aria-pressed={active}
          className={`min-h-[44px] flex items-center gap-2 px-3 text-xs font-medium rounded-l-md whitespace-nowrap transition-colors cursor-pointer ${
            active ? activeClass : 'text-[#c7cdd6] hover:bg-[#1e242c]'
          }`}
        >
          <Icon className="w-3.5 h-3.5 shrink-0" />
          <span>{label}</span>
        </button>
        {desc && (
          <button
            type="button"
            onClick={() => onShowToolHelp(desc, 'card')}
            aria-label={`Help for ${label}`}
            title={`Show ${label} guide`}
            className="min-h-[44px] min-w-[34px] grid place-items-center text-[#7e8794] hover:text-[#79d6f0] hover:bg-[#1e242c] border-l border-[#28303a] rounded-r-md cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  };

  return (
    <section
      aria-label="Contextual Tool Shelf"
      className="w-full bg-[#16191d] border-b border-[#282e36] px-2.5 py-1.5 flex items-center gap-2.5 overflow-x-auto shrink-0 z-20"
    >
      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] pr-2.5 border-r border-[#2d343e] shrink-0 whitespace-nowrap">
        {workspace} Tools
      </div>

      <div className="flex items-center gap-1.5 min-w-max">
        {workspace === 'terrain' &&
          TERRAIN_TOOLS.map((tool) =>
            renderToolButton(
              tool.id,
              tool.label,
              tool.icon,
              terrainTool === tool.id,
              'bg-[#222b36] text-[#38bdf8]',
              () => onSelectTerrainTool(tool.id)
            )
          )}

        {workspace === 'materials' && (
          <>
            {renderToolButton(
              'paint',
              'Paint Weight',
              Paintbrush,
              materialTool === 'paint',
              'bg-[#1c2b28] text-[#34d399]',
              () => onSelectMaterialTool('paint')
            )}
            <button
              type="button"
              onClick={onApplyAutoBiome}
              className="min-h-[44px] flex items-center gap-2 px-3 rounded-md text-xs text-[#c7cdd6] hover:bg-[#1e232a] border border-[#2a313b] bg-[#14181c] whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#34d399]" />
              <span>Auto-Biome by Slope</span>
            </button>
            <button
              type="button"
              onClick={() => onFillMaterial(materialChannel)}
              className="min-h-[44px] flex items-center gap-2 px-3 rounded-md text-xs text-[#c7cdd6] hover:bg-[#1e232a] border border-[#2a313b] bg-[#14181c] whitespace-nowrap cursor-pointer"
            >
              <PaintBucket className="w-3.5 h-3.5 text-[#9aa3af]" />
              <span>Fill Active Layer</span>
            </button>
          </>
        )}

        {workspace === 'volumetric' && (
          <>
            {renderToolButton(
              'add-solid',
              'Add Solid SDF',
              Plus,
              volumetricTool === 'add-solid',
              'bg-[#2b2419] text-[#f59e0b]',
              () => onSelectVolumetricTool('add-solid')
            )}
            {renderToolButton(
              'carve-void',
              'Carve Cave / Void',
              Eraser,
              volumetricTool === 'carve-void',
              'bg-[#2b2419] text-[#f59e0b]',
              () => onSelectVolumetricTool('carve-void')
            )}
            {renderToolButton(
              'smooth-sdf',
              'Smooth Volume',
              Blend,
              volumetricTool === 'smooth-sdf',
              'bg-[#2b2419] text-[#f59e0b]',
              () => onSelectVolumetricTool('smooth-sdf')
            )}
          </>
        )}

        {workspace === 'paths' && (
          <>
            {renderToolButton(
              'draw-road',
              'Plot Road Spline',
              Route,
              pathTool === 'draw-road',
              'bg-[#2b2419] text-[#f59e0b]',
              () => onSelectPathTool('draw-road')
            )}
            {renderToolButton(
              'draw-river',
              'Plot River Channel',
              Waves,
              pathTool === 'draw-river',
              'bg-[#192833] text-[#38bdf8]',
              () => onSelectPathTool('draw-river')
            )}
          </>
        )}

        {workspace === 'scatter' && (
          <>
            {renderToolButton(
              'paint-scatter',
              'Paint Instances',
              Trees,
              scatterTool === 'paint-scatter',
              'bg-[#241f33] text-[#a78bfa]',
              () => onSelectScatterTool('paint-scatter')
            )}
            {renderToolButton(
              'erase-scatter',
              'Erase Instances',
              Eraser,
              scatterTool === 'erase-scatter',
              'bg-[#2d1c22] text-[#f43f5e]',
              () => onSelectScatterTool('erase-scatter')
            )}
          </>
        )}

        {(workspace === 'environment' || workspace === 'export') && (
          <span className="text-xs text-[#8d96a3] px-1">
            Use the right inspector panel to adjust {workspace === 'environment' ? 'water, solar rig & quality tier' : 'GLB, 16-bit heightmap PNG, and .earth.json exports'}.
          </span>
        )}
      </div>
    </section>
  );
};
