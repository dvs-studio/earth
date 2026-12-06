import React from 'react';
import { HelpCircle, X } from 'lucide-react';
import { ToolDescriptor } from '../engine/toolDescriptors';

interface ToolHelpCardProps {
  descriptor: ToolDescriptor | null;
  mode: 'hover' | 'card' | null;
  onClose: () => void;
}

export const ToolHelpCard: React.FC<ToolHelpCardProps> = ({ descriptor, mode, onClose }) => {
  if (!descriptor || !mode) return null;

  return (
    <div
      role="dialog"
      aria-label={`${descriptor.name} tool guide`}
      className="fixed z-50 left-3 right-3 sm:left-auto sm:right-4 bottom-12 sm:bottom-10 sm:w-96 max-w-full bg-[#151a20] border border-[#35404d] rounded-lg shadow-2xl p-3.5 text-xs text-[#dce3eb] pointer-events-auto"
    >
      <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#28303b]">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-[#38bdf8] shrink-0" />
          <div>
            <div className="font-semibold text-sm text-white">{descriptor.name}</div>
            <div className="text-[10px] uppercase tracking-wider text-[#8d9aa8]">
              {descriptor.workspace} Tool{descriptor.shortcut ? ` · ${descriptor.shortcut}` : ''}
            </div>
          </div>
        </div>
        {mode === 'card' && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Dismiss tool help"
            className="min-w-[36px] min-h-[36px] grid place-items-center rounded text-[#9aa6b4] hover:text-white hover:bg-[#232a34] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="pt-2.5 space-y-2 leading-relaxed">
        <p className="text-[#e6ebf0]">{descriptor.purpose}</p>
        <div className="text-[#a9b4c0]">
          <span className="text-[#79d6f0] font-medium">When to use: </span>
          {descriptor.whenToUse}
        </div>
        <div className="bg-[#101419] border border-[#242c35] rounded p-2 text-[#cbd4df]">
          <span className="text-[#f59e0b] font-medium">Example: </span>
          {descriptor.example}
        </div>
        <div className="grid grid-cols-1 gap-1 text-[11px] text-[#96a3b0] pt-1">
          <div>
            <strong className="text-[#cbd4df]">Controls:</strong> {descriptor.controls}
          </div>
          <div>
            <strong className="text-[#cbd4df]">Modifiers:</strong> {descriptor.modifiers}
          </div>
          <div>
            <strong className="text-[#cbd4df]">Brush tip:</strong> {descriptor.brushTip}
          </div>
          <div>
            <strong className="text-[#cbd4df]">Undo:</strong> {descriptor.undoBehavior}
          </div>
        </div>
      </div>
    </div>
  );
};
