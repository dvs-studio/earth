import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Eye, Layers, X } from 'lucide-react';
import { deriveCaveExportMaps } from '../engine/CaveSystem';
import { SDF_DIMS } from '../engine/TerrainDocument';
import { triggerDownload } from '../engine/persistence';
import { CaveDocumentData } from '../engine/types';

interface CaveExportModalProps {
  open: boolean;
  caveData: CaveDocumentData;
  sdf: Float32Array;
  onChangeContribution: (patch: { sdfHeightContribution?: number; detailContribution?: number }) => void;
  onClose: () => void;
}

type PreviewMapKind =
  | 'albedo'
  | 'sdf-influence'
  | 'detail-influence'
  | 'combined-height'
  | 'normal'
  | 'roughness'
  | 'packed-orm';

function grayToRgba(gray: Uint8ClampedArray): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(gray.length * 4);
  for (let i = 0; i < gray.length; i++) {
    const v = gray[i];
    const p = i * 4;
    rgba[p] = v;
    rgba[p + 1] = v;
    rgba[p + 2] = v;
    rgba[p + 3] = 255;
  }
  return rgba;
}

function rgbaToPngBlob(rgba: Uint8ClampedArray, size: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (!ctx) {
      reject(new Error('2D context unavailable'));
      return;
    }
    const img = ctx.createImageData(size, size);
    img.data.set(rgba);
    ctx.putImageData(img, 0, 0);
    c.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG encode failed'));
    }, 'image/png');
  });
}

const PreviewCanvas: React.FC<{ rgba: Uint8ClampedArray; size: number; label: string }> = ({
  rgba,
  size,
  label,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(size, size);
    img.data.set(rgba);
    ctx.putImageData(img, 0, 0);
  }, [rgba, size]);

  return (
    <div className="bg-[#0e1116] border border-[#262d37] rounded-[var(--radius-panel)] p-2 space-y-1.5">
      <div className="text-[11px] font-medium text-[#c7cdd6] text-center">{label}</div>
      <canvas
        ref={ref}
        className="w-full aspect-square rounded border border-[#222831]"
        style={{ imageRendering: 'pixelated' }}
      />
    </div>
  );
};

export const CaveExportModal: React.FC<CaveExportModalProps> = ({
  open,
  caveData,
  sdf,
  onChangeContribution,
  onClose,
}) => {
  const [selectedView, setSelectedView] = useState<PreviewMapKind>('albedo');
  const [exportNote, setExportNote] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const derived = useMemo(() => {
    if (!open) return null;
    return deriveCaveExportMaps(caveData, sdf, SDF_DIMS);
  }, [open, caveData, sdf]);

  if (!open || !derived) return null;

  const mapPreviews: ReadonlyArray<{
    id: PreviewMapKind;
    label: string;
    rgba: Uint8ClampedArray;
  }> = [
    { id: 'albedo', label: 'Albedo (Merged + Sand/Clay)', rgba: derived.albedoRgba },
    { id: 'sdf-influence', label: 'Strongest SDF Height', rgba: grayToRgba(derived.sdfInfluenceGray) },
    { id: 'detail-influence', label: 'Displacement Detail', rgba: grayToRgba(derived.detailInfluenceGray) },
    { id: 'combined-height', label: 'Combined Height', rgba: grayToRgba(derived.combinedHeightGray) },
    { id: 'normal', label: 'Normal (+Y OpenGL)', rgba: derived.normalRgba },
    { id: 'roughness', label: 'Derived Roughness', rgba: grayToRgba(derived.roughnessGray) },
    { id: 'packed-orm', label: 'Packed ORM (+Spec A)', rgba: derived.packedOrmRgba },
  ];

  const activePreview = mapPreviews.find((m) => m.id === selectedView) ?? mapPreviews[0];
  const slug = caveData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'cave';

  const exportSeparateMaps = async () => {
    try {
      const files: Array<[string, Uint8ClampedArray]> = [
        ['albedo', derived.albedoRgba],
        ['normal', derived.normalRgba],
        ['combined-height', grayToRgba(derived.combinedHeightGray)],
        ['roughness', grayToRgba(derived.roughnessGray)],
        ['specular', grayToRgba(derived.specularGray)],
        ['metallic', grayToRgba(derived.metallicGray)],
      ];
      for (const [suffix, buf] of files) {
        const blob = await rgbaToPngBlob(buf, derived.size);
        triggerDownload(blob, `${slug}-${suffix}-${derived.size}.png`);
      }
      triggerDownload(
        new Blob([JSON.stringify(derived.metadata, null, 2)], { type: 'application/json' }),
        `${slug}-cave-maps-meta.json`
      );
      setExportNote(`Exported 6 separate ${derived.size}×${derived.size} cave maps + metadata JSON.`);
    } catch (err) {
      setExportNote(`Export failed: ${err instanceof Error ? err.message : 'Error'}`);
    }
  };

  const exportPackedOrm = async () => {
    try {
      const blob = await rgbaToPngBlob(derived.packedOrmRgba, derived.size);
      triggerDownload(blob, `${slug}-packed-orm-${derived.size}.png`);
      triggerDownload(
        new Blob([JSON.stringify(derived.metadata, null, 2)], { type: 'application/json' }),
        `${slug}-packed-orm-meta.json`
      );
      setExportNote(`Exported Packed ORM PNG (${derived.size}×${derived.size}) + metadata JSON.`);
    } catch (err) {
      setExportNote(`Export failed: ${err instanceof Error ? err.message : 'Error'}`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-80 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cave-export-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#16191d] border border-[#2f3742] rounded-[var(--radius-panel)] w-full max-w-3xl max-h-[calc(100dvh-2rem)] flex flex-col shadow-2xl overflow-hidden text-[#e6e8eb]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#282e36] shrink-0">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#f59e0b]" />
            <div>
              <h2 id="cave-export-title" className="text-sm font-semibold text-white">
                Cave Texture Derivation &amp; Live Export Preview
              </h2>
              <p className="text-[11px] text-[#8d96a3]">
                {caveData.name} · {derived.size} × {derived.size} · Non-destructive bake &amp; export
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Cave Texture Export"
            className="min-w-[40px] min-h-[40px] grid place-items-center rounded-[var(--radius-btn)] text-[#8d96a3] hover:text-white hover:bg-[#232830] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto text-xs">
          {/* Contribution Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#111315] border border-[#242a32] rounded-[var(--radius-panel)] p-3">
            <label className="space-y-1">
              <div className="flex justify-between">
                <span className="text-[#9aa3af]">Strongest SDF Height Influence</span>
                <span className="text-white tabular-nums">
                  {caveData.displacementDetail.sdfHeightContribution.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={caveData.displacementDetail.sdfHeightContribution}
                onChange={(e) =>
                  onChangeContribution({ sdfHeightContribution: parseFloat(e.target.value) })
                }
                className="w-full studio-slider"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between">
                <span className="text-[#9aa3af]">Scalar Displacement Detail Influence</span>
                <span className="text-white tabular-nums">
                  {caveData.displacementDetail.detailContribution.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={caveData.displacementDetail.detailContribution}
                onChange={(e) =>
                  onChangeContribution({ detailContribution: parseFloat(e.target.value) })
                }
                className="w-full studio-slider"
              />
            </label>
          </div>

          {/* Interactive Map Selector + Large Preview */}
          <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-3 items-start">
            <PreviewCanvas rgba={activePreview.rgba} size={derived.size} label={activePreview.label} />

            <div className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7e8794] flex items-center gap-1.5">
                <Eye className="w-3 h-3 text-[#38bdf8]" />
                <span>Side-by-Side Map Channels (click to inspect)</span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {mapPreviews.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedView(m.id)}
                    className={`p-1 rounded-[var(--radius-btn)] border text-left cursor-pointer ${
                      selectedView === m.id
                        ? 'border-[#38bdf8] bg-[#1a2633]'
                        : 'border-[#252b34] bg-[#111315] hover:border-[#39424f]'
                    }`}
                  >
                    <PreviewCanvas rgba={m.rgba} size={derived.size} label={m.label.split(' ')[0]} />
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-[#8d96a3] leading-relaxed">
                Roughness, Specular, and Metallic maps are derived estimates synthesized from merged colour layers over Sand-to-Clay, combined height, and paint coverage. Source cave layers remain non-destructive.
              </p>
            </div>
          </div>

          {exportNote && (
            <div className="p-2.5 rounded-[var(--radius-panel)] bg-[#13221d] border border-[#254d3f] text-xs text-[#6ee7b7]">
              {exportNote}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3 border-t border-[#282e36] bg-[#13161a] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-3 rounded-[var(--radius-btn)] bg-[#1d2229] hover:bg-[#262d36] text-[#c7cdd6] border border-[#303946] text-xs cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={exportPackedOrm}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-[var(--radius-btn)] bg-[#1d2229] hover:bg-[#272f39] text-[#e6e8eb] border border-[#323c48] text-xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#a78bfa]" />
            <span>Export Packed ORM PNG</span>
          </button>
          <button
            type="button"
            onClick={exportSeparateMaps}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-4 rounded-[var(--radius-btn)] bg-[#2b2419] hover:bg-[#3a2f20] text-[#f59e0b] border border-[#5a4626] text-xs font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Separate PBR Maps + Meta</span>
          </button>
        </div>
      </div>
    </div>
  );
};
