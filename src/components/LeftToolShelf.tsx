import React, { useRef } from 'react';
import {
  Anchor,
  ArrowDownToLine,
  ArrowUpFromLine,
  Blend,
  Box,
  Crosshair,
  Droplet,
  Eraser,
  Flame,
  Footprints,
  Info,
  Layers,
  Minus,
  Mountain,
  PaintBucket,
  Paintbrush,
  Palette,
  Pipette,
  Plus,
  Route,
  ShieldBan,
  SlidersHorizontal,
  Sparkles,
  SprayCan,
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
  VolcanicTool,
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
  volcanicTool: VolcanicTool;
  onSelectVolcanicTool: (t: VolcanicTool) => void;
  scatterTool: ScatterTool;
  onSelectScatterTool: (t: ScatterTool) => void;
  onApplyAutoBiome: () => void;
  onFillMaterial: (ch: MaterialChannel) => void;
  onOpenNewCave: () => void;
  onOpenToolFlyout: (toolId: string) => void;
  onFocusMaterialSection?: (section: 'texture-fill' | 'mixer') => void;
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
  volcanicTool,
  onSelectVolcanicTool,
  scatterTool,
  onSelectScatterTool,
  onApplyAutoBiome,
  onFillMaterial,
  onOpenNewCave,
  onOpenToolFlyout,
  onFocusMaterialSection,
  onShowToolHelp,
  onHideHoverHelp,
}) => {
  const hoverTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const suppressNextClickRef = useRef(false);
  const lastTapRef = useRef<{ toolId: string; ts: number }>({ toolId: '', ts: 0 });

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

  /**
   * 65% visual scale inside guaranteed >= 44x44 CSS px touch hit targets (DBG-0010).
   * Single tap selects tool; double tap / double click opens contextual Right N-panel flyout;
   * 560ms long-press shows ToolHelpCard without activating the tool.
   */
  const renderToolButton = (
    toolId: string,
    label: string,
    Icon: React.FC<{ className?: string }>,
    active: boolean,
    activeVisualClass: string,
    onSelect: () => void
  ) => {
    const desc = TOOL_DESCRIPTORS[toolId];
    return (
      <div key={toolId} className="inline-flex items-center shrink-0">
        <button
          type="button"
          onClick={() => {
            if (suppressNextClickRef.current) {
              suppressNextClickRef.current = false;
              return;
            }
            const now = performance.now();
            const isDouble =
              lastTapRef.current.toolId === toolId && now - lastTapRef.current.ts <= 340;
            lastTapRef.current = { toolId, ts: now };
            onSelect();
            if (isDouble) {
              onOpenToolFlyout(toolId);
            }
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
          title={`${label} (double-tap to open tool flyout)`}
          className="tool-shelf-btn inline-flex items-center justify-center px-0.5 cursor-pointer group"
        >
          <span
            className={`tool-shelf-inner inline-flex items-center gap-1.5 font-medium whitespace-nowrap border rounded-[var(--radius-btn)] transition-colors ${
              active
                ? `${activeVisualClass} border-[#33485e]`
                : 'bg-[#14181c] text-[#c7cdd6] border-[#2a313b] group-hover:bg-[#1e242c]'
            }`}
          >
            <Icon className="w-3 h-3 shrink-0" />
            <span>{label}</span>
          </span>
        </button>
        {desc && (
          <button
            type="button"
            onClick={() => onShowToolHelp(desc, 'card')}
            aria-label={`Help for ${label}`}
            title={`Show ${label} guide`}
            className="min-h-[44px] min-w-[36px] -ml-1 inline-flex items-center justify-center cursor-pointer group"
          >
            <span className="h-[28px] w-[24px] inline-flex items-center justify-center rounded-[var(--radius-btn)] bg-[#14181c] border border-[#28303a] text-[#7e8794] group-hover:text-[#79d6f0] group-hover:bg-[#1e242c]">
              <Info className="w-2.5 h-2.5" />
            </span>
          </button>
        )}
      </div>
    );
  };

  const renderActionPill = (
    key: string,
    label: string,
    Icon: React.FC<{ className?: string }>,
    iconColorClass: string,
    onClick: () => void
  ) => (
    <button
      key={key}
      type="button"
      onClick={onClick}
      className="tool-shelf-btn inline-flex items-center justify-center px-0.5 cursor-pointer group shrink-0"
    >
      <span className="tool-shelf-inner inline-flex items-center gap-1.5 font-medium whitespace-nowrap border border-[#2a313b] bg-[#14181c] text-[#c7cdd6] group-hover:bg-[#1e242c] rounded-[var(--radius-btn)]">
        <Icon className={`w-3 h-3 shrink-0 ${iconColorClass}`} />
        <span>{label}</span>
      </span>
    </button>
  );

  return (
    <section
      aria-label="Contextual Tool Shelf"
      className="w-full min-h-[64px] bg-[#16191d] border-b border-[#282e36] px-3 py-1.5 flex flex-nowrap items-center gap-3 overflow-x-auto viewport-slider-track overscroll-x-contain shrink-0 z-20"
    >
      <div className="text-[9.5px] font-semibold uppercase tracking-wider text-[#7e8794] pr-2 border-r border-[#2d343e] shrink-0 whitespace-nowrap">
        {workspace}
      </div>

      <div className="flex flex-nowrap items-center gap-2 min-w-max">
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
          <div className="flex flex-nowrap items-center gap-1.5 bg-[#12161b] border border-[#28313b] rounded-[var(--radius-btn)] px-2 py-1">
            <span className="text-[9.5px] font-semibold uppercase tracking-wider text-[#7e8794] pr-1.5 border-r border-[#27303a] whitespace-nowrap">
              Material Fill &amp; Mixer
            </span>
            {renderToolButton(
              'paint',
              'Paint Weight',
              Paintbrush,
              materialTool === 'paint',
              'bg-[#1c2b28] text-[#34d399]',
              () => onSelectMaterialTool('paint')
            )}
            {renderToolButton(
              'texture-fill',
              'Material Fill',
              PaintBucket,
              materialTool === 'texture-fill',
              'bg-[#192b36] text-[#38bdf8]',
              () => {
                onSelectMaterialTool('texture-fill');
                onFocusMaterialSection?.('texture-fill');
              }
            )}
            {renderToolButton(
              'mixer',
              'Material Mixer',
              Palette,
              materialTool === 'mixer',
              'bg-[#222b36] text-[#38bdf8]',
              () => {
                onSelectMaterialTool('mixer');
                onFocusMaterialSection?.('mixer');
              }
            )}
            {renderActionPill(
              'auto-biome',
              'Auto-Biome',
              Sparkles,
              'text-[#34d399]',
              onApplyAutoBiome
            )}
            {renderActionPill(
              'fill-layer',
              'Fill Channel',
              Layers,
              'text-[#9aa3af]',
              () => onFillMaterial(materialChannel)
            )}
            <div className="h-6 w-px bg-[#28313b] mx-0.5 shrink-0" />          </div>
        )}

        {workspace === 'volumetric' && (
          <>
            {renderActionPill('new-cave', 'New Cave', Box, 'text-[#38bdf8]', onOpenNewCave)}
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
              'Carve Void',
              Eraser,
              volumetricTool === 'carve-void',
              'bg-[#2b2419] text-[#f59e0b]',
              () => onSelectVolumetricTool('carve-void')
            )}
            {renderToolButton(
              'smooth-sdf',
              'Smooth SDF',
              Blend,
              volumetricTool === 'smooth-sdf',
              'bg-[#2b2419] text-[#f59e0b]',
              () => onSelectVolumetricTool('smooth-sdf')
            )}
            {renderToolButton(
              'pick-cave-surface',
              'Pick Surface',
              Pipette,
              volumetricTool === 'pick-cave-surface',
              'bg-[#1c2b28] text-[#34d399]',
              () => onSelectVolumetricTool('pick-cave-surface')
            )}
            {renderToolButton(
              'paint-cave-colour',
              'Cave Paint',
              Palette,
              volumetricTool === 'paint-cave-colour',
              'bg-[#192836] text-[#38bdf8]',
              () => onSelectVolumetricTool('paint-cave-colour')
            )}
            {renderToolButton(
              'paint-cave-displacement',
              'Detail Disp',
              Sparkles,
              volumetricTool === 'paint-cave-displacement',
              'bg-[#291e33] text-[#c084fc]',
              () => onSelectVolumetricTool('paint-cave-displacement')
            )}
            {renderToolButton(
              'mixer-cave',
              'Material Mixer',
              SlidersHorizontal,
              volumetricTool === 'mixer-cave',
              'bg-[#222b36] text-[#38bdf8]',
              () => onSelectVolumetricTool('mixer-cave')
            )}
          </>
        )}

        {workspace === 'paths' && (
          <>
            {renderToolButton(
              'draw-road',
              'Road',
              Route,
              pathTool === 'draw-road',
              'bg-[#2b2419] text-[#f59e0b]',
              () => onSelectPathTool('draw-road')
            )}
            {renderToolButton(
              'draw-river',
              'River',
              Waves,
              pathTool === 'draw-river',
              'bg-[#192833] text-[#38bdf8]',
              () => onSelectPathTool('draw-river')
            )}
            {renderToolButton(
              'draw-footpath',
              'Footpath',
              Footprints,
              pathTool === 'draw-footpath',
              'bg-[#242921] text-[#a3e635]',
              () => onSelectPathTool('draw-footpath')
            )}
            {renderToolButton(
              'draw-shoreline',
              'Shoreline',
              Droplet,
              pathTool === 'draw-shoreline',
              'bg-[#182830] text-[#67e8f9]',
              () => onSelectPathTool('draw-shoreline')
            )}
            {renderToolButton(
              'draw-bridge',
              'Bridge',
              Anchor,
              pathTool === 'draw-bridge',
              'bg-[#292233] text-[#c084fc]',
              () => onSelectPathTool('draw-bridge')
            )}
            {renderToolButton(
              'draw-cave-tunnel',
              'Cave Tunnel',
              Box,
              pathTool === 'draw-cave-tunnel',
              'bg-[#2e1e1c] text-[#fb7185]',
              () => onSelectPathTool('draw-cave-tunnel')
            )}
          </>
        )}

        {workspace === 'volcanic' && (
          <>
            {renderToolButton(
              'pin-vent-hornito',
              'Vent & Hornito Pin',
              Flame,
              volcanicTool === 'pin-vent-hornito',
              'bg-[#2b1f16] text-[#f97316]',
              () => onSelectVolcanicTool('pin-vent-hornito')
            )}
            {renderToolButton(
              'pin-crater',
              'Crater Pin',
              Mountain,
              volcanicTool === 'pin-crater',
              'bg-[#2d1a22] text-[#f43f5e]',
              () => onSelectVolcanicTool('pin-crater')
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
            {renderToolButton(
              'spray-vegetation',
              'Spray Vegetation',
              SprayCan,
              scatterTool === 'spray-vegetation',
              'bg-[#182e24] text-[#34d399]',
              () => onSelectScatterTool('spray-vegetation')
            )}
            {renderToolButton(
              'erase-vegetation-zone',
              'Exclusion Zone',
              ShieldBan,
              scatterTool === 'erase-vegetation-zone',
              'bg-[#2b2419] text-[#f59e0b]',
              () => onSelectScatterTool('erase-vegetation-zone')
            )}
          </>
        )}

        {(workspace === 'environment' || workspace === 'export') && (
          <span className="text-[11px] text-[#8d96a3] px-1 whitespace-nowrap">
            Use the right inspector panel to adjust{' '}
            {workspace === 'environment'
              ? 'Water Level, Ocean modifier, wave/texture animation, radius, solar rig & quality tier'
              : 'GLB (Terrain, Water & Clay Perimeter Fill), 16-bit PNG, texture selection & .earth.json exports'}
            .
          </span>
        )}
      </div>
    </section>
  );
};
