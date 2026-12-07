import React, { useEffect } from 'react';
import { AlertTriangle, Save, Trash2, X } from 'lucide-react';
import { TerrainPreset } from '../engine/types';

interface SampleConfirmModalProps {
  open: boolean;
  preset: TerrainPreset | null;
  presetLabel: string;
  onSaveAndLoad: () => void;
  onDiscardAndLoad: () => void;
  onCancel: () => void;
}

export const SampleConfirmModal: React.FC<SampleConfirmModalProps> = ({
  open,
  preset,
  presetLabel,
  onSaveAndLoad,
  onDiscardAndLoad,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open || !preset) return null;

  return (
    <div
      className="fixed inset-0 z-80 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sample-confirm-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="bg-[#16191d] border border-[#323b47] rounded-[var(--radius-panel)] w-full max-w-md shadow-2xl overflow-hidden text-[#e6e8eb]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#282e36]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#f59e0b]" />
            <h2 id="sample-confirm-title" className="text-sm font-semibold text-white">
              Load Sample Project?
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel Load Sample"
            className="min-w-[40px] min-h-[40px] grid place-items-center rounded-[var(--radius-btn)] text-[#8d96a3] hover:text-white hover:bg-[#232830] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 text-xs text-[#c7cdd6] leading-relaxed space-y-2">
          <p>
            You have unsaved changes in the active project. Loading{' '}
            <strong className="text-white">{presetLabel}</strong> will replace the current
            terrain, volumes, paths, and scatter instances.
          </p>
          <p className="text-[#8d96a3]">
            Save your current project to a <code>.earth.json</code> file first or discard unsaved changes.
          </p>
        </div>

        <div className="px-4 py-3 border-t border-[#282e36] bg-[#13161a] flex flex-wrap justify-end gap-2 text-xs">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[40px] px-3 rounded-[var(--radius-btn)] bg-[#1d2229] hover:bg-[#252c35] border border-[#303945] text-[#cbd4df] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onDiscardAndLoad}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-[var(--radius-btn)] bg-[#2a181e] hover:bg-[#382028] border border-[#5c2b39] text-[#fda4af] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Discard &amp; Load</span>
          </button>
          <button
            type="button"
            onClick={onSaveAndLoad}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-[var(--radius-btn)] bg-[#38bdf8] hover:bg-[#5ccbfa] text-[#07131a] font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save &amp; Load</span>
          </button>
        </div>
      </div>
    </div>
  );
};
