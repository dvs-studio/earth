import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CubeCrossAssignment, CubeCrossGridSettings, CubeMapFace } from '../engine/types';
import { DEFAULT_CUBE_CROSS_ASSIGNMENTS, DEFAULT_CUBE_CROSS_GRID } from '../engine/EnvironmentSystem';
import { validateCubeCrossAssignments } from '../engine/environmentValidation';

interface CubeCrossAssignmentModalProps {
  open: boolean;
  imageDataUrl: string | null;
  assignments?: CubeCrossAssignment[];
  grid?: CubeCrossGridSettings;
  onPreviewChange?: (assignments: CubeCrossAssignment[], grid: CubeCrossGridSettings) => void;
  onClose: () => void;
  onApply: (assignments: CubeCrossAssignment[], grid: CubeCrossGridSettings) => void;
}

const FACES: Array<{ id: CubeMapFace; label: string }> = [
  { id: 'px', label: '+X · Right' },
  { id: 'nx', label: '−X · Left' },
  { id: 'py', label: '+Y · Top' },
  { id: 'ny', label: '−Y · Bottom' },
  { id: 'pz', label: '+Z · Front' },
  { id: 'nz', label: '−Z · Back' },
];

export const CubeCrossAssignmentModal: React.FC<CubeCrossAssignmentModalProps> = ({
  open,
  imageDataUrl,
  assignments,
  grid,
  onPreviewChange,
  onClose,
  onApply,
}) => {
  const [cells, setCells] = useState<CubeCrossAssignment[]>(
    assignments?.length ? assignments : DEFAULT_CUBE_CROSS_ASSIGNMENTS
  );
  const [fit, setFit] = useState<CubeCrossGridSettings>(grid ?? DEFAULT_CUBE_CROSS_GRID);
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [menuPoint, setMenuPoint] = useState<{ x: number; y: number } | null>(null);
  const [livePreview, setLivePreview] = useState(true);
  const initializedOpenRef = useRef(false);
  const previewTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      initializedOpenRef.current = false;
      if (previewTimerRef.current !== null) {
        window.clearTimeout(previewTimerRef.current);
        previewTimerRef.current = null;
      }
      return;
    }
    if (!initializedOpenRef.current) {
      initializedOpenRef.current = true;
      setCells(
        assignments?.length
          ? structuredClone(assignments)
          : structuredClone(DEFAULT_CUBE_CROSS_ASSIGNMENTS)
      );
      setFit({ ...(grid ?? DEFAULT_CUBE_CROSS_GRID) });
      setSelectedCell(null);
      setMenuPoint(null);
    }
  }, [open, assignments, grid]);

  const assignedByCell = useMemo(() => new Map(cells.map((cell) => [cell.cellIndex, cell])), [cells]);
  const validation = useMemo(() => validateCubeCrossAssignments(cells, fit), [cells, fit]);

  useEffect(() => {
    if (!open || !livePreview || !onPreviewChange || !validation.valid) return;
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
    }
    previewTimerRef.current = window.setTimeout(() => {
      onPreviewChange(cells, fit);
    }, 65);
    return () => {
      if (previewTimerRef.current !== null) {
        window.clearTimeout(previewTimerRef.current);
        previewTimerRef.current = null;
      }
    };
  }, [open, livePreview, cells, fit, validation.valid, onPreviewChange]);

  if (!open || !imageDataUrl) return null;

  const patchCell = (cellIndex: number, patch: Partial<CubeCrossAssignment>) => {
    setCells((prev) => {
      const next = prev.filter((cell) => cell.cellIndex !== cellIndex);
      const current = prev.find((cell) => cell.cellIndex === cellIndex);
      if (current || patch.face) {
        next.push({
          cellIndex,
          face: patch.face ?? current?.face ?? 'pz',
          rotationDeg: patch.rotationDeg ?? current?.rotationDeg ?? 0,
        });
      }
      return next.sort((a, b) => a.cellIndex - b.cellIndex);
    });
  };

  const cellRect = (index: number) => ({
    left: `${(fit.offsetX + (index % 4) * fit.cellWidth) * 100}%`,
    top: `${(fit.offsetY + Math.floor(index / 4) * fit.cellHeight) * 100}%`,
    width: `${fit.cellWidth * 100}%`,
    height: `${fit.cellHeight * 100}%`,
  });

  const duplicateLabels = validation.duplicateFaces.map(
    (id) => FACES.find((f) => f.id === id)?.label ?? id
  );
  const missingLabels = validation.missingFaces.map(
    (id) => FACES.find((f) => f.id === id)?.label ?? id
  );

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/75 flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Cube Map UV Assignment"
    >
      <div className="w-full max-w-3xl max-h-[94dvh] flex flex-col overflow-hidden rounded-xl border border-[#394654] bg-[#151a20] text-[#e6e8eb] shadow-2xl">
        <header className="px-4 py-3 border-b border-[#29323d] flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Cube Map UV Assignment · Live Sky Preview</h2>
            <p className="text-[11px] text-[#8d96a3]">
              Auto-fit uses a 4×3 left cross. Right-click a square to assign its cube face or rotation; Cancel restores the prior sky.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#9dddf5] cursor-pointer">
              <input
                type="checkbox"
                checked={livePreview}
                onChange={(e) => setLivePreview(e.target.checked)}
                className="accent-[#38bdf8] w-3.5 h-3.5"
              />
              <span>Live 3D Preview</span>
            </label>
            <button
              type="button"
              onClick={onClose}
              className="min-h-9 px-3 rounded bg-[#252d37] hover:bg-[#313b48] text-xs cursor-pointer"
            >
              Close
            </button>
          </div>
        </header>
        <div className="p-3 overflow-y-auto space-y-3">
          <div className="relative mx-auto w-full max-w-[640px] aspect-[4/3] rounded border border-[#415064] overflow-hidden bg-[#080b0f]">
            <img src={imageDataUrl} alt="Cube-map cross source" className="absolute inset-0 w-full h-full object-fill" />
            {Array.from({ length: 12 }, (_, index) => {
              const assigned = assignedByCell.get(index);
              const faceLabel = FACES.find((face) => face.id === assigned?.face)?.label ?? 'Unassigned';
              return (
                <button
                  key={index}
                  type="button"
                  style={cellRect(index)}
                  onClick={() => setSelectedCell(index)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    const rect = event.currentTarget.parentElement?.getBoundingClientRect();
                    if (!rect) return;
                    setSelectedCell(index);
                    setMenuPoint({
                      x: Math.min(rect.width - 190, Math.max(8, event.clientX - rect.left)),
                      y: Math.min(rect.height - 230, Math.max(8, event.clientY - rect.top)),
                    });
                  }}
                  className={`absolute border-2 ${
                    selectedCell === index
                      ? 'border-[#fbbf24] bg-[#fbbf24]/10'
                      : 'border-[#38bdf8]/75 bg-[#0b1622]/15'
                  } hover:bg-[#38bdf8]/15 text-[10px] sm:text-xs font-semibold text-white drop-shadow [text-shadow:0_1px_3px_#000]`}
                  title="Right-click to assign a cube face"
                >
                  {faceLabel}
                  {assigned && assigned.rotationDeg !== 0 ? ` (${assigned.rotationDeg}°)` : ''}
                </button>
              );
            })}
            {menuPoint && selectedCell !== null && (
              <div
                className="absolute z-10 w-48 p-2 rounded-lg border border-[#445264] bg-[#111821] shadow-2xl space-y-1"
                style={{ left: menuPoint.x, top: menuPoint.y }}
              >
                <div className="text-[10px] uppercase tracking-wider text-[#8d96a3] px-1">
                  Assign selected square
                </div>
                {FACES.map((face) => (
                  <button
                    key={face.id}
                    type="button"
                    onClick={() => {
                      patchCell(selectedCell, { face: face.id });
                      setMenuPoint(null);
                    }}
                    className="w-full min-h-8 px-2 text-left rounded text-xs hover:bg-[#253344]"
                  >
                    {face.label}
                  </button>
                ))}
                <div className="pt-1 border-t border-[#2b3541]">
                  <label className="block text-[10px] text-[#9aa3af] mb-1">Face rotation</label>
                  <select
                    value={assignedByCell.get(selectedCell)?.rotationDeg ?? 0}
                    onChange={(event) =>
                      patchCell(selectedCell, {
                        rotationDeg: Number(event.target.value) as 0 | 90 | 180 | 270,
                      })
                    }
                    className="w-full min-h-8 px-2 rounded bg-[#1a222c] border border-[#354252] text-xs"
                  >
                    {[0, 90, 180, 270].map((deg) => (
                      <option key={deg} value={deg}>
                        {deg}°
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCells((prev) => prev.filter((cell) => cell.cellIndex !== selectedCell));
                    setMenuPoint(null);
                  }}
                  className="w-full min-h-8 text-left px-2 text-xs text-[#fca5a5] hover:bg-[#2b2023]"
                >
                  Clear assignment
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {([
              ['Horizontal offset', 'offsetX', -0.12, 0.12, 0.002],
              ['Vertical offset', 'offsetY', -0.12, 0.12, 0.002],
              ['Cell width', 'cellWidth', 0.2, 0.3, 0.001],
              ['Cell height', 'cellHeight', 0.27, 0.4, 0.001],
            ] as const).map(([label, key, min, max, step]) => (
              <label key={key} className="space-y-1 text-[10px] text-[#9aa3af]">
                <span>{label}</span>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={fit[key]}
                  onChange={(event) =>
                    setFit((prev) => ({ ...prev, [key]: Number(event.target.value) }))
                  }
                  className="w-full"
                />
                <span className="block tabular-nums text-[#c7cdd6]">{fit[key].toFixed(3)}</span>
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className={validation.valid ? 'text-[#34d399]' : 'text-[#fbbf24]'}>
              {duplicateLabels.length > 0 ? `Duplicates: ${duplicateLabels.join(', ')} · ` : ''}
              {missingLabels.length > 0
                ? `Missing: ${missingLabels.join(', ')}`
                : 'All six cube faces assigned once.'}
            </div>
            <button
              type="button"
              onClick={() => {
                setFit(DEFAULT_CUBE_CROSS_GRID);
                setCells(structuredClone(DEFAULT_CUBE_CROSS_ASSIGNMENTS));
              }}
              className="min-h-8 px-2.5 rounded bg-[#222b36] border border-[#33485e] text-[#9dddf5] cursor-pointer"
            >
              Auto Fit / Reset Cross
            </button>
          </div>
        </div>
        <footer className="px-4 py-3 border-t border-[#29323d] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-9 px-3 rounded bg-[#242b34] hover:bg-[#2f3844] text-xs cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!validation.valid}
            onClick={() => {
              onApply(cells, fit);
              onClose();
            }}
            className="min-h-9 px-4 rounded bg-[#38bdf8] text-[#08131b] disabled:opacity-40 text-xs font-semibold cursor-pointer"
          >
            Apply Cube Map
          </button>
        </footer>
      </div>
    </div>
  );
};
