import React from 'react';
import { X } from 'lucide-react';
import { DiagnosticsState } from '../engine/types';

interface DiagnosticsModalProps {
  open: boolean;
  onClose: () => void;
  diagnostics: DiagnosticsState;
  undoCount: number;
  redoCount: number;
}

export const DiagnosticsModal: React.FC<DiagnosticsModalProps> = ({
  open,
  onClose,
  diagnostics,
  undoCount,
  redoCount,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Engine Diagnostics"
    >
      <div className="bg-[#16191d] border border-[#2d343e] rounded-md w-full max-w-md shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#282e36]">
          <h2 className="text-sm font-semibold text-white">Renderer & Document Diagnostics</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Diagnostics"
            className="p-1 rounded text-[#8d96a3] hover:text-white hover:bg-[#232830] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs tabular-nums">
          <div className="grid grid-cols-2 gap-y-2 gap-x-4 bg-[#111315] p-3 rounded border border-[#242931]">
            <span className="text-[#8d96a3]">Graphics Backend</span>
            <span className="text-right text-[#34d399] font-medium">{diagnostics.backend}</span>

            <span className="text-[#8d96a3]">GPU Adapter</span>
            <span className="text-right text-[#e6e8eb] truncate" title={diagnostics.rendererName}>
              {diagnostics.rendererName}
            </span>

            <span className="text-[#8d96a3]">Software Rasterizer</span>
            <span className="text-right text-[#e6e8eb]">{diagnostics.isSoftwareGl ? 'Yes (paced)' : 'No'}</span>

            <span className="text-[#8d96a3]">Float Color Buffers</span>
            <span className="text-right text-[#e6e8eb]">
              {diagnostics.floatTextures ? 'Supported' : 'CPU Fallback'}
            </span>

            <span className="text-[#8d96a3]">Max Anisotropy</span>
            <span className="text-right text-[#e6e8eb]">{diagnostics.maxAnisotropy}x</span>

            <span className="text-[#8d96a3]">Last / Avg Frame</span>
            <span className="text-right text-[#38bdf8]">
              {diagnostics.frameTimeMs} / {(diagnostics.avgFrameTimeMs ?? diagnostics.frameTimeMs).toFixed(1)} ms
            </span>

            <span className="text-[#8d96a3]">Draw Calls / Tris</span>
            <span className="text-right text-[#e6e8eb]">
              {(diagnostics.drawCalls ?? 0).toLocaleString()} / {(diagnostics.triangles ?? 0).toLocaleString()}
            </span>

            <span className="text-[#8d96a3]">Geometries / Textures</span>
            <span className="text-right text-[#e6e8eb]">
              {diagnostics.geometryCount ?? 0} / {diagnostics.textureCount ?? 0}
            </span>

            <span className="text-[#8d96a3]">Derivative Cache</span>
            <span className="text-right text-[#e6e8eb]">
              {diagnostics.cachedDerivativeTextures ?? 0} tex · {(diagnostics.estimatedTextureMemoryMB ?? 0).toFixed(2)} MB
            </span>

            {diagnostics.maxTextureSize ? (
              <>
                <span className="text-[#8d96a3]">GPU Max Texture Size</span>
                <span className="text-right text-[#e6e8eb]">{diagnostics.maxTextureSize} px</span>
              </>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-y-2 gap-x-4 bg-[#111315] p-3 rounded border border-[#242931]">
            <span className="text-[#8d96a3]">Heightfield Grid</span>
            <span className="text-right text-[#e6e8eb]">
              {diagnostics.gridSize} × {diagnostics.gridSize} ({diagnostics.worldSize} m)
            </span>

            <span className="text-[#8d96a3]">Resident Tiles</span>
            <span className="text-right text-[#e6e8eb]">
              {diagnostics.residentChunks} (dirty: {diagnostics.dirtyChunks})
            </span>

            <span className="text-[#8d96a3]">SDF Chunks (16³)</span>
            <span className="text-right text-[#e6e8eb]">
              {diagnostics.sdfResidentChunks ?? 0} resident (dirty: {diagnostics.sdfDirtyChunks ?? 0})
            </span>

            <span className="text-[#8d96a3]">Heightfield Vertices</span>
            <span className="text-right text-[#e6e8eb]">{diagnostics.vertexCount.toLocaleString()}</span>

            <span className="text-[#8d96a3]">Volumetric SDF Tris</span>
            <span className="text-right text-[#f59e0b]">
              {diagnostics.volumetricTriangles.toLocaleString()}
            </span>

            <span className="text-[#8d96a3]">Scatter Instances</span>
            <span className="text-right text-[#a78bfa]">{diagnostics.scatterCount}</span>

            <span className="text-[#8d96a3]">Undo / Redo Stack</span>
            <span className="text-right text-[#e6e8eb]">
              {undoCount} / {redoCount}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
