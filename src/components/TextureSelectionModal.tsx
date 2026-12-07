import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  Crop,
  Download,
  Lasso,
  PaintBucket,
  RotateCcw,
  Square,
  Wand2,
  X,
} from 'lucide-react';
import {
  applyColorToleranceSelection,
  applyLassoSelection,
  applyRectSelection,
  clearSelectionMask,
  createEmptySelectionMask,
  extractSelectedTextureRegion,
  invertSelectionMask,
  PixelPoint,
  SelectionBooleanOp,
  selectAllMask,
} from '../engine/TextureExportSelection';
import { triggerDownload } from '../engine/persistence';

export interface TextureSelectionSource {
  title: string;
  slug: string;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

interface TextureSelectionModalProps {
  open: boolean;
  source: TextureSelectionSource | null;
  onClose: () => void;
}

type SelectionTool = 'rect' | 'lasso' | 'magic-wand';

function rgbaToPngBlob(rgba: Uint8ClampedArray, width: number, height: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    if (!ctx) {
      reject(new Error('2D canvas unavailable'));
      return;
    }
    const imgData = ctx.createImageData(width, height);
    imgData.data.set(rgba);
    ctx.putImageData(imgData, 0, 0);
    c.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG encode failed'));
    }, 'image/png');
  });
}

export const TextureSelectionModal: React.FC<TextureSelectionModalProps> = ({
  open,
  source,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<SelectionTool>('rect');
  const [op, setOp] = useState<SelectionBooleanOp>('replace');
  const [tolerance, setTolerance] = useState(0.22);
  const [cropToSelection, setCropToSelection] = useState(false);
  const [maskVersion, setMaskVersion] = useState(0);
  const maskRef = useRef<Uint8Array>(new Uint8Array(0));

  const dragStartRef = useRef<PixelPoint | null>(null);
  const dragCurrRef = useRef<PixelPoint | null>(null);
  const lassoPtsRef = useRef<PixelPoint[]>([]);
  const [exportInfo, setExportInfo] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !source) return;
    const m = createEmptySelectionMask(source.width, source.height);
    selectAllMask(m);
    maskRef.current = m;
    setMaskVersion((v) => v + 1);
    setExportInfo(null);
  }, [open, source]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const extraction = useMemo(() => {
    if (!source || maskRef.current.length !== source.width * source.height) return null;
    return extractSelectedTextureRegion(
      source.rgba,
      maskRef.current,
      source.width,
      source.height,
      cropToSelection
    );
  }, [source, cropToSelection, maskVersion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !source || maskRef.current.length !== source.width * source.height) return;
    const w = source.width;
    const h = source.height;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = ctx.createImageData(w, h);
    const mask = maskRef.current;
    for (let i = 0; i < w * h; i++) {
      const p4 = i * 4;
      const selected = mask[i] > 127;
      if (selected) {
        img.data[p4] = source.rgba[p4];
        img.data[p4 + 1] = source.rgba[p4 + 1];
        img.data[p4 + 2] = source.rgba[p4 + 2];
        img.data[p4 + 3] = source.rgba[p4 + 3];
      } else {
        // Dim unselected pixels cleanly without destructive mutation
        img.data[p4] = Math.round(source.rgba[p4] * 0.35);
        img.data[p4 + 1] = Math.round(source.rgba[p4 + 1] * 0.35);
        img.data[p4 + 2] = Math.round(source.rgba[p4 + 2] * 0.35);
        img.data[p4 + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Draw crisp dashed selection border pixels
    ctx.fillStyle = '#38bdf8';
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const s = mask[y * w + x] > 127;
        if (!s) continue;
        const edge =
          x === 0 ||
          x === w - 1 ||
          y === 0 ||
          y === h - 1 ||
          mask[y * w + (x - 1)] <= 127 ||
          mask[y * w + (x + 1)] <= 127 ||
          mask[(y - 1) * w + x] <= 127 ||
          mask[(y + 1) * w + x] <= 127;
        if (edge && (x + y) % 3 !== 0) {
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }, [source, maskVersion]);

  if (!open || !source) return null;

  const getPixelCoords = (e: React.PointerEvent<HTMLCanvasElement>): PixelPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(source.width - 1, Math.floor(((e.clientX - rect.left) / rect.width) * source.width)));
    const y = Math.max(0, Math.min(source.height - 1, Math.floor(((e.clientY - rect.top) / rect.height) * source.height)));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPixelCoords(e);
    if (tool === 'magic-wand') {
      applyColorToleranceSelection(
        maskRef.current,
        source.rgba,
        source.width,
        source.height,
        pt.x,
        pt.y,
        tolerance,
        op
      );
      setMaskVersion((v) => v + 1);
      return;
    }
    dragStartRef.current = pt;
    dragCurrRef.current = pt;
    if (tool === 'lasso') {
      lassoPtsRef.current = [pt];
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current) return;
    const pt = getPixelCoords(e);
    dragCurrRef.current = pt;
    if (tool === 'lasso') {
      lassoPtsRef.current.push(pt);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const start = dragStartRef.current;
    const end = dragCurrRef.current;
    dragStartRef.current = null;
    dragCurrRef.current = null;
    if (!start || !end) return;

    if (tool === 'rect') {
      applyRectSelection(
        maskRef.current,
        source.width,
        source.height,
        { x0: start.x, y0: start.y, x1: end.x, y1: end.y },
        op
      );
      setMaskVersion((v) => v + 1);
    } else if (tool === 'lasso' && lassoPtsRef.current.length >= 3) {
      applyLassoSelection(maskRef.current, source.width, source.height, lassoPtsRef.current, op);
      lassoPtsRef.current = [];
      setMaskVersion((v) => v + 1);
    }
  };

  const handleDownloadSelected = async () => {
    if (!extraction || extraction.selectedCount === 0) return;
    try {
      const png = await rgbaToPngBlob(extraction.rgba, extraction.width, extraction.height);
      triggerDownload(png, `${source.slug}-selection-${extraction.width}x${extraction.height}.png`);
      const meta = {
        source: source.title,
        width: extraction.width,
        height: extraction.height,
        cropped: extraction.cropped,
        cropBounds: extraction.cropBounds,
        uvBounds: extraction.uvBounds,
        selectedPixels: extraction.selectedCount,
      };
      triggerDownload(
        new Blob([JSON.stringify(meta, null, 2)], { type: 'application/json' }),
        `${source.slug}-selection-meta.json`
      );
      setExportInfo(
        `Exported ${extraction.width}×${extraction.height} PNG (${extraction.selectedCount.toLocaleString()} px) + UV metadata.`
      );
    } catch (err) {
      setExportInfo(`Export failed: ${err instanceof Error ? err.message : 'Error'}`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-80 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="texture-selection-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#16191d] border border-[#2f3742] rounded-[var(--radius-panel)] w-full max-w-2xl max-h-[calc(100dvh-2rem)] flex flex-col shadow-2xl overflow-hidden text-[#e6e8eb]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#282e36] shrink-0">
          <div>
            <h2 id="texture-selection-title" className="text-sm font-semibold text-white">
              Non-Destructive Texture Pixel Selection &amp; Export
            </h2>
            <p className="text-[11px] text-[#8d96a3]">
              {source.title} · {source.width} × {source.height} px · Drag on preview to select pixels
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pixel Selection Modal"
            className="min-w-[40px] min-h-[40px] grid place-items-center rounded-[var(--radius-btn)] text-[#8d96a3] hover:text-white hover:bg-[#232830] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto text-xs">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#111315] border border-[#242a32] rounded-[var(--radius-panel)] p-2">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'rect', label: 'Rect', icon: Square },
                  { id: 'lasso', label: 'Lasso', icon: Lasso },
                  { id: 'magic-wand', label: 'Wand', icon: Wand2 },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTool(id)}
                  className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-[var(--radius-btn)] border cursor-pointer ${
                    tool === id
                      ? 'bg-[#222b36] text-[#38bdf8] border-[#33485e]'
                      : 'bg-[#171b20] text-[#9aa3af] border-[#282e36] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              {(['replace', 'add', 'subtract', 'intersect'] as SelectionBooleanOp[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setOp(mode)}
                  className={`min-h-[32px] px-2 rounded-[var(--radius-btn)] capitalize border cursor-pointer ${
                    op === mode
                      ? 'bg-[#1c2b28] text-[#34d399] border-[#2b4c42]'
                      : 'bg-[#171b20] text-[#8d96a3] border-[#282e36] hover:text-white'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  selectAllMask(maskRef.current);
                  setMaskVersion((v) => v + 1);
                }}
                className="min-h-[32px] inline-flex items-center gap-1 px-2 rounded-[var(--radius-btn)] bg-[#171b20] border border-[#282e36] text-[#c7cdd6] hover:text-white cursor-pointer"
              >
                <CheckSquare className="w-3 h-3" />
                <span>All</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  invertSelectionMask(maskRef.current);
                  setMaskVersion((v) => v + 1);
                }}
                className="min-h-[32px] inline-flex items-center gap-1 px-2 rounded-[var(--radius-btn)] bg-[#171b20] border border-[#282e36] text-[#c7cdd6] hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Invert</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  clearSelectionMask(maskRef.current);
                  setMaskVersion((v) => v + 1);
                }}
                className="min-h-[32px] px-2 rounded-[var(--radius-btn)] bg-[#1d171a] border border-[#452631] text-[#f43f5e] cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          {tool === 'magic-wand' && (
            <div className="flex items-center gap-3 bg-[#111315] border border-[#242a32] rounded-[var(--radius-panel)] px-3 py-2">
              <PaintBucket className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
              <span className="text-[#9aa3af] shrink-0">Color Tolerance</span>
              <input
                type="range"
                min={0.02}
                max={0.8}
                step={0.02}
                value={tolerance}
                onChange={(e) => setTolerance(parseFloat(e.target.value))}
                className="flex-1 studio-slider"
              />
              <span className="tabular-nums text-white w-10 text-right">
                {Math.round(tolerance * 100)}%
              </span>
            </div>
          )}

          {/* Interactive Pixel Canvas */}
          <div className="grid grid-cols-1 md:grid-cols-[1fr_200px] gap-3 items-start">
            <div className="bg-[#0b0e12] border border-[#2a323c] rounded-[var(--radius-panel)] p-2 flex items-center justify-center">
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="w-full max-w-[360px] aspect-square cursor-crosshair border border-[#242a32] touch-none"
                style={{ imageRendering: 'pixelated' }}
              />
            </div>

            <div className="space-y-3 bg-[#111315] border border-[#242a32] rounded-[var(--radius-panel)] p-3 tabular-nums">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794]">
                Selection Readout
              </div>
              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[#8d96a3]">Selected Pixels</span>
                  <span className="text-[#38bdf8] font-medium">
                    {(extraction?.selectedCount ?? 0).toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8d96a3]">Export Size</span>
                  <span className="text-white">
                    {extraction ? `${extraction.width} × ${extraction.height}` : '-'}
                  </span>
                </div>
                {extraction && extraction.selectedCount > 0 && (
                  <div className="text-[10px] text-[#8d96a3] pt-1 border-t border-[#20262e]">
                    UV: [{extraction.uvBounds.uMin.toFixed(2)}, {extraction.uvBounds.vMin.toFixed(2)}] → [
                    {extraction.uvBounds.uMax.toFixed(2)}, {extraction.uvBounds.vMax.toFixed(2)}]
                  </div>
                )}
              </div>

              <label className="flex items-center justify-between text-xs cursor-pointer pt-2 border-t border-[#20262e]">
                <span className="flex items-center gap-1.5 text-[#c7cdd6]">
                  <Crop className="w-3.5 h-3.5 text-[#f59e0b]" />
                  <span>Crop to Bounds</span>
                </span>
                <input
                  type="checkbox"
                  checked={cropToSelection}
                  onChange={(e) => setCropToSelection(e.target.checked)}
                  className="accent-[#38bdf8] w-4 h-4"
                />
              </label>

              <p className="text-[10px] text-[#7e8794] leading-relaxed">
                Unselected pixels export with alpha = 0 so your editable layer stack remains intact.
              </p>
            </div>
          </div>

          {exportInfo && (
            <div className="p-2.5 rounded-[var(--radius-panel)] bg-[#13221d] border border-[#254d3f] text-xs text-[#6ee7b7]">
              {exportInfo}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[#282e36] bg-[#13161a] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-3 rounded-[var(--radius-btn)] bg-[#1d2229] hover:bg-[#262d36] text-[#c7cdd6] border border-[#303946] text-xs cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={!extraction || extraction.selectedCount === 0}
            onClick={handleDownloadSelected}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-4 rounded-[var(--radius-btn)] bg-[#19333f] hover:bg-[#224657] disabled:opacity-40 text-[#38bdf8] border border-[#2c5e74] text-xs font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Selected PNG + UV Meta</span>
          </button>
        </div>
      </div>
    </div>
  );
};
