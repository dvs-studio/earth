import React, { useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronRight,
  FolderKanban,
  Paintbrush,
  Sparkles,
  Sprout,
  X,
} from 'lucide-react';
import {
  BrushSettings,
  MaterialChannel,
  ScatterKind,
  TerrainPreset,
  WorkspaceMode,
} from '../engine/types';

export interface BrushPresetOption {
  id: string;
  label: string;
  radius: number;
  strength: number;
  falloff: BrushSettings['falloff'];
}

export const BRUSH_PRESETS: readonly BrushPresetOption[] = [
  { id: 'soft-sculpt', label: 'Soft Sculpt', radius: 11, strength: 0.4, falloff: 'smoothstep' },
  { id: 'crisp-ridge', label: 'Crisp Ridge', radius: 6, strength: 0.7, falloff: 'sharp' },
  { id: 'plateau-grade', label: 'Plateau Pad', radius: 14, strength: 0.6, falloff: 'plateau' },
  { id: 'detail-touch', label: 'Fine Detail', radius: 3.5, strength: 0.35, falloff: 'linear' },
];

export const SAMPLE_PROJECTS: ReadonlyArray<{
  id: TerrainPreset;
  label: string;
  subtitle: string;
  accent: string;
  skyTop: string;
  ridgePath: string;
  waterLineY?: number;
}> = [
  {
    id: 'alpine',
    label: 'Alpine Peaks',
    subtitle: 'Ridged basin + snowline & pines',
    accent: '#38bdf8',
    skyTop: '#162536',
    ridgePath: 'M0,38 L18,22 L32,29 L50,10 L68,26 L84,15 L100,32 L100,52 L0,52 Z',
    waterLineY: 42,
  },
  {
    id: 'canyon',
    label: 'Canyon & Mesa',
    subtitle: 'Terraced strata + carved river channel',
    accent: '#f59e0b',
    skyTop: '#2b1e16',
    ridgePath: 'M0,18 L24,18 L34,40 L52,40 L62,22 L80,22 L90,34 L100,34 L100,52 L0,52 Z',
    waterLineY: 43,
  },
  {
    id: 'archipelago',
    label: 'Archipelago',
    subtitle: 'Island crest surrounded by deep ocean',
    accent: '#34d399',
    skyTop: '#132630',
    ridgePath: 'M0,45 L22,42 L38,24 L52,16 L66,28 L82,42 L100,45 L100,52 L0,52 Z',
    waterLineY: 39,
  },
  {
    id: 'rolling',
    label: 'Rolling Hills',
    subtitle: 'Soft pastoral contours & shrubs',
    accent: '#a3e635',
    skyTop: '#18241d',
    ridgePath: 'M0,36 Q25,22 50,32 T100,26 L100,52 L0,52 Z',
  },
  {
    id: 'flat',
    label: 'Blank Plane',
    subtitle: 'Clean 2m study datum',
    accent: '#94a3b8',
    skyTop: '#181c22',
    ridgePath: 'M0,36 L100,36 L100,52 L0,52 Z',
  },
];

interface LeftScenePanelProps {
  workspace: WorkspaceMode;
  materialChannel: MaterialChannel;
  onSelectMaterialChannel: (c: MaterialChannel) => void;
  scatterKind: ScatterKind;
  onSelectScatterKind: (k: ScatterKind) => void;
  brush: BrushSettings;
  onApplyBrushPreset: (preset: BrushPresetOption) => void;
  onRequestLoadPreset: (preset: TerrainPreset) => void;
  activeCaveName?: string | null;
  onOpenNewCave?: () => void;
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

export const LeftScenePanel: React.FC<LeftScenePanelProps> = ({
  workspace,
  materialChannel,
  onSelectMaterialChannel,
  scatterKind,
  onSelectScatterKind,
  brush,
  onApplyBrushPreset,
  onRequestLoadPreset,
  activeCaveName,
  onOpenNewCave,
  onCloseMobile,
}) => {
  const [upperOpen, setUpperOpen] = useState(true);
  const [lowerOpen, setLowerOpen] = useState(true);

  return (
    <aside
      aria-label="Scene & Assets Left Panel"
      className="landscaper-leftpanel max-w-[85vw] npanel-surface border-r border-[#282e36] flex flex-col min-h-0 overflow-hidden shrink-0 z-30 max-[899px]:absolute max-[899px]:inset-y-0 max-[899px]:left-0 max-[899px]:shadow-2xl"
    >
      {/* Mobile Header */}
      <div className="flex items-center justify-between min-[900px]:hidden px-2.5 py-2 border-b border-[#282e36] shrink-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9aa3af]">
          Assets &amp; Samples
        </span>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close Scene Panel"
            className="min-w-[40px] min-h-[40px] grid place-items-center rounded-[var(--radius-btn)] text-[#9aa3af] hover:text-white hover:bg-[#232830] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Split Panel Container: Two independently scrollable regions */}
      <div className="flex-1 flex flex-col min-h-0">
        {/* UPPER SECTION: Active 3D Asset / Model / Brush Preset Selector */}
        <section
          aria-label="Active Assets & Brush Presets"
          className={`flex flex-col min-h-0 border-b border-[#282e36] ${
            upperOpen && lowerOpen ? 'flex-1 basis-1/2' : upperOpen ? 'flex-1' : 'shrink-0'
          }`}
        >
          <button
            type="button"
            onClick={() => setUpperOpen((v) => !v)}
            className="w-full min-h-[36px] px-2.5 py-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#8d96a3] hover:text-white border-b border-[#222830] shrink-0 cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Paintbrush className="w-3 h-3 text-[#38bdf8]" />
              <span>Models &amp; Brush Presets</span>
            </span>
            {upperOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>

          {upperOpen && (
            <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
              {/* Contextual Collections */}
              {workspace === 'materials' && (
                <div className="space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] px-0.5">
                    Surface Channels
                  </div>
                  {MATERIAL_CHANNELS.map((ch) => {
                    const active = materialChannel === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => onSelectMaterialChannel(ch.id)}
                        className={`w-full min-h-[38px] flex items-center gap-2 px-2.5 rounded-[var(--radius-btn)] text-xs cursor-pointer ${
                          active
                            ? 'bg-[#222933] text-white border border-[#384759]'
                            : 'text-[#c7cdd6] hover:bg-[#1e232a] border border-transparent'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-[4px] border border-black/40 shrink-0"
                          style={{ backgroundColor: ch.swatch }}
                        />
                        <span className="truncate">{ch.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {workspace === 'scatter' && (
                <div className="space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] px-0.5">
                    3D Vegetation &amp; Props
                  </div>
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
                        className={`w-full min-h-[38px] flex items-center gap-2 px-2.5 rounded-[var(--radius-btn)] text-xs cursor-pointer ${
                          scatterKind === item.id
                            ? 'bg-[#222933] text-white border border-[#384759]'
                            : 'text-[#c7cdd6] hover:bg-[#1e232a] border border-transparent'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 text-[#a78bfa]" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {workspace === 'volumetric' && (
                <div className="space-y-2 npanel-subsurface border border-[#242a32] rounded-[var(--radius-btn)] p-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
                    Active Cave Volume
                  </div>
                  <div className="text-xs font-medium text-[#e6e8eb] truncate">
                    {activeCaveName ?? 'Default Stone Study'}
                  </div>
                  {onOpenNewCave && (
                    <button
                      type="button"
                      onClick={onOpenNewCave}
                      className="w-full min-h-[36px] rounded-[var(--radius-btn)] bg-[#222b36] hover:bg-[#2a3645] border border-[#33485e] text-[11px] font-medium text-[#38bdf8] cursor-pointer"
                    >
                      + New Cave Dialog
                    </button>
                  )}
                </div>
              )}

              {/* Quick Brush Presets (always available for rapid sculpting/painting) */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] px-0.5 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#38bdf8]" />
                  <span>Brush Presets</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {BRUSH_PRESETS.map((bp) => {
                    const active =
                      Math.abs(brush.radius - bp.radius) < 0.1 &&
                      Math.abs(brush.strength - bp.strength) < 0.02 &&
                      brush.falloff === bp.falloff;
                    return (
                      <button
                        key={bp.id}
                        type="button"
                        onClick={() => onApplyBrushPreset(bp)}
                        className={`min-h-[38px] px-2 py-1.5 rounded-[var(--radius-btn)] border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#222b36] border-[#33485e] text-[#38bdf8]'
                            : 'npanel-subsurface border-[#262d36] text-[#c7cdd6] hover:border-[#36404d] hover:text-white'
                        }`}
                      >
                        <div className="text-[11px] font-medium truncate">{bp.label}</div>
                        <div className="text-[9.5px] text-[#7e8794] tabular-nums">
                          {bp.radius}m · {Math.round(bp.strength * 100)}%
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* LOWER SECTION: Sample / Example Project Browser */}
        <section
          aria-label="Sample & Example Projects"
          className={`flex flex-col min-h-0 ${
            upperOpen && lowerOpen ? 'flex-1 basis-1/2' : lowerOpen ? 'flex-1' : 'shrink-0'
          }`}
        >
          <button
            type="button"
            onClick={() => setLowerOpen((v) => !v)}
            className="w-full min-h-[36px] px-2.5 py-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#8d96a3] hover:text-white border-b border-[#222830] shrink-0 cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <FolderKanban className="w-3 h-3 text-[#34d399]" />
              <span>Sample Projects</span>
            </span>
            {lowerOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>

          {lowerOpen && (
            <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
              {SAMPLE_PROJECTS.map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => onRequestLoadPreset(proj.id)}
                  className="w-full text-left npanel-subsurface hover:bg-[#1b2027] border border-[#262d36] hover:border-[#394554] rounded-[var(--radius-btn)] p-2 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <svg
                    viewBox="0 0 100 52"
                    className="w-14 h-9 rounded-[5px] border border-[#2d3540] shrink-0"
                    aria-hidden="true"
                  >
                    <rect width="100" height="52" fill={proj.skyTop} />
                    <path d={proj.ridgePath} fill={proj.accent} fillOpacity="0.35" stroke={proj.accent} strokeWidth="2" />
                    {proj.waterLineY !== undefined && (
                      <line
                        x1="0"
                        y1={proj.waterLineY}
                        x2="100"
                        y2={proj.waterLineY}
                        stroke="#38bdf8"
                        strokeWidth="1.5"
                        strokeOpacity="0.8"
                      />
                    )}
                  </svg>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[#e6e8eb] truncate">{proj.label}</div>
                    <div className="text-[10px] text-[#8d96a3] line-clamp-2 leading-tight mt-0.5">
                      {proj.subtitle}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Compact Keyboard Reference Footer */}
      <div className="p-2 border-t border-[#282e36] npanel-footersurface text-[10.5px] text-[#7e8794] space-y-0.5 shrink-0">
        <div className="flex justify-between">
          <span>Sculpt / Apply</span>
          <span className="text-[#c7cdd6]">Left Drag</span>
        </div>
        <div className="flex justify-between">
          <span>Orbit / Pinch</span>
          <span className="text-[#c7cdd6]">Right / 2-Finger</span>
        </div>
        <div className="flex justify-between">
          <span>Invert / Radius</span>
          <span className="text-[#c7cdd6]">Shift · [ / ]</span>
        </div>
      </div>
    </aside>
  );
};
