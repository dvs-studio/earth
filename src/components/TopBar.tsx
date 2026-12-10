import React from 'react';
import {
  Activity,
  Box,
  Download,
  Flame,
  FolderOpen,
  Layers,
  Mountain,
  Paintbrush,
  Redo2,
  Route,
  Save,
  Settings,
  Sun,
  Trees,
  Undo2,
} from 'lucide-react';
import { WorkspaceMode } from '../engine/types';

interface TopBarProps {
  projectName: string;
  onRenameProject: (name: string) => void;
  isDirtySave: boolean;
  lastSavedLabel: string;
  workspace: WorkspaceMode;
  onSelectWorkspace: (ws: WorkspaceMode) => void;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel?: string;
  redoLabel?: string;
  onUndo: () => void;
  onRedo: () => void;
  onSaveProject: () => void;
  onOpenProjectClick: () => void;
  onOpenSettings: () => void;
  onToggleDiagnostics: () => void;
}

const WORKSPACES: ReadonlyArray<{
  id: WorkspaceMode;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'terrain', label: 'Terrain', icon: Mountain },
  { id: 'materials', label: 'Materials', icon: Paintbrush },
  { id: 'volumetric', label: 'Volumetric', icon: Box },
  { id: 'paths', label: 'Paths', icon: Route },
  { id: 'volcanic', label: 'Volcanic', icon: Flame },
  { id: 'scatter', label: 'Scatter', icon: Trees },
  { id: 'environment', label: 'Environment', icon: Sun },
  { id: 'export', label: 'Export', icon: Download },
];

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  onRenameProject,
  isDirtySave,
  lastSavedLabel,
  workspace,
  onSelectWorkspace,
  canUndo,
  canRedo,
  undoLabel,
  redoLabel,
  onUndo,
  onRedo,
  onSaveProject,
  onOpenProjectClick,
  onOpenSettings,
  onToggleDiagnostics,
}) => {
  return (
    <header className="h-11 bg-[#16191d] border-b border-[#282e36] px-2.5 flex items-center justify-between gap-2 shrink-0 z-20">
      {/* Left: App Identity + Project Name + File Ops */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-1.5 pr-2 border-r border-[#282e36] shrink-0">
          <Layers className="w-4 h-4 text-[#38bdf8]" />
          <span className="text-xs font-semibold tracking-wide text-[#e6e8eb] hidden sm:inline">
            LANDSCAPER 3D
          </span>
        </div>

        <input
          type="text"
          value={projectName}
          onChange={(e) => onRenameProject(e.target.value)}
          aria-label="Project Name"
          className="bg-[#111315] border border-[#282e36] focus:border-[#38bdf8] rounded-[var(--radius-input)] px-2 py-1 text-xs font-medium text-[#e6e8eb] w-24 sm:w-36 outline-none truncate"
        />

        <span
          className="text-[11px] text-[#8d96a3] hidden lg:inline shrink-0"
          title="Local IndexedDB autosave status"
        >
          {isDirtySave ? 'Modified' : lastSavedLabel}
        </span>

        <div className="flex items-center gap-1 pl-1 border-l border-[#282e36]">
          <button
            type="button"
            onClick={onOpenProjectClick}
            title="Open .earth.json project file"
            className="flex items-center gap-1 px-2 py-1 rounded-[var(--radius-btn)] text-xs text-[#c7cdd6] hover:bg-[#232830] hover:text-white transition-colors cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Open</span>
          </button>
          <button
            type="button"
            onClick={onSaveProject}
            title="Save .earth.json project file"
            className="flex items-center gap-1 px-2 py-1 rounded-[var(--radius-btn)] text-xs text-[#c7cdd6] hover:bg-[#232830] hover:text-white transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Save</span>
          </button>
        </div>
      </div>

      {/* Center: Workspace Switcher */}
      <nav
        aria-label="Authoring Workspaces"
        className="flex items-center gap-0.5 bg-[#111315] p-0.5 rounded-[var(--radius-btn)] border border-[#282e36] overflow-x-auto"
      >
        {WORKSPACES.map((ws) => {
          const Icon = ws.icon;
          const active = workspace === ws.id;
          return (
            <button
              key={ws.id}
              type="button"
              onClick={() => onSelectWorkspace(ws.id)}
              aria-pressed={active}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-btn)] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#222933] text-[#38bdf8] border border-[#324256]'
                  : 'text-[#9aa3af] hover:text-[#e6e8eb] hover:bg-[#1b1f25] border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">{ws.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right: Undo/Redo + Settings + Diagnostics */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title={undoLabel ? `Undo: ${undoLabel} (Ctrl+Z)` : 'Undo (Ctrl+Z)'}
          aria-label="Undo"
          className="p-1.5 rounded-[var(--radius-btn)] text-[#c7cdd6] hover:bg-[#232830] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title={redoLabel ? `Redo: ${redoLabel} (Ctrl+Y)` : 'Redo (Ctrl+Y)'}
          aria-label="Redo"
          className="p-1.5 rounded-[var(--radius-btn)] text-[#c7cdd6] hover:bg-[#232830] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <div className="h-4 w-px bg-[#282e36] mx-1" />

        <button
          type="button"
          onClick={onOpenSettings}
          title="Workspace & Runtime Settings"
          aria-label="Open Settings"
          className="flex items-center gap-1 px-2 py-1 rounded-[var(--radius-btn)] text-xs text-[#9aa3af] hover:bg-[#232830] hover:text-[#e6e8eb] transition-colors cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5 text-[#38bdf8]" />
          <span className="hidden xl:inline">Settings</span>
        </button>

        <button
          type="button"
          onClick={onToggleDiagnostics}
          title="Renderer & Engine Diagnostics"
          aria-label="Open Diagnostics"
          className="flex items-center gap-1.5 px-2 py-1 rounded-[var(--radius-btn)] text-xs text-[#9aa3af] hover:bg-[#232830] hover:text-[#e6e8eb] transition-colors cursor-pointer"
        >
          <Activity className="w-3.5 h-3.5 text-[#34d399]" />
          <span className="hidden sm:inline">Diagnostics</span>
        </button>
      </div>
    </header>
  );
};
