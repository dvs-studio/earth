import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ImagePlus,
  Lock,
  RotateCw,
  Shuffle,
  Sprout,
  SunMoon,
  Unlock,
  X,
} from 'lucide-react';
import {
  buildCompositeVegetationCardTexture,
  compileProceduralCardCluster,
  generateStarterFlowerBlossomRgba,
  generateStarterGrassBladeRgba,
  normalizeProceduralTemplate,
  validatePngCardBuffer,
} from '../engine/VegetationSystem';
import {
  ProceduralVegetationTemplate,
  VegetationCardInputConfig,
  VegetationCardLayout,
} from '../engine/types';

interface VegetationCardAuthoringModalProps {
  open: boolean;
  template: ProceduralVegetationTemplate | null;
  onSave: (template: ProceduralVegetationTemplate) => void;
  onClose: () => void;
}

const CARD_PREVIEW_MODES = [
  { id: 'single', label: 'Single Card' },
  { id: 'unit', label: '1m Unit Group' },
  { id: 'terrain', label: 'Terrain Scale' },
] as const;

export const VegetationCardAuthoringModal: React.FC<VegetationCardAuthoringModalProps> = ({
  open,
  template,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<ProceduralVegetationTemplate | null>(null);
  const [checkerTheme, setCheckerTheme] = useState<'dark' | 'light'>('dark');
  const [previewMode, setPreviewMode] = useState<'single' | 'unit' | 'terrain'>('unit');
  const [grassRgba, setGrassRgba] = useState<{ w: number; h: number; data: Uint8Array | Uint8ClampedArray }>(() => ({
    w: 128,
    h: 128,
    data: generateStarterGrassBladeRgba(128),
  }));
  const [flowerRgba, setFlowerRgba] = useState<{ w: number; h: number; data: Uint8Array | Uint8ClampedArray }>(() => ({
    w: 128,
    h: 128,
    data: generateStarterFlowerBlossomRgba(128),
  }));
  const [uploadError, setUploadError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open || !template) return;
    setDraft(structuredClone(template));
    setUploadError(null);

    const decodeImageUrl = (
      url: string | null,
      fallback: () => Uint8Array,
      setter: React.Dispatch<React.SetStateAction<{ w: number; h: number; data: Uint8Array | Uint8ClampedArray }>>
    ) => {
      if (!url) {
        setter({ w: 128, h: 128, data: fallback() });
        return;
      }
      const img = new Image();
      img.onload = () => {
        const w = Math.min(256, Math.max(16, img.naturalWidth || 128));
        const h = Math.min(256, Math.max(16, img.naturalHeight || 128));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        setter({ w, h, data: ctx.getImageData(0, 0, w, h).data });
      };
      img.src = url;
    };

    decodeImageUrl(template.grassInput.imageDataUrl, () => generateStarterGrassBladeRgba(128), setGrassRgba);
    decodeImageUrl(template.flowerInput.imageDataUrl, () => generateStarterFlowerBlossomRgba(128), setFlowerRgba);
  }, [open, template]);

  const compiled = useMemo(
    () => (draft ? compileProceduralCardCluster(draft) : null),
    [draft]
  );

  useEffect(() => {
    if (!open || !draft || !compiled || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const cw = canvas.width;
    const ch = canvas.height;

    // Draw checker background (never baked into exported alpha card)
    const cell = 14;
    for (let y = 0; y < ch; y += cell) {
      for (let x = 0; x < cw; x += cell) {
        const alt = ((x / cell) + (y / cell)) % 2 === 0;
        if (checkerTheme === 'dark') {
          ctx.fillStyle = alt ? '#171b21' : '#20262f';
        } else {
          ctx.fillStyle = alt ? '#e4e8ee' : '#cfd6e0';
        }
        ctx.fillRect(x, y, cell, cell);
      }
    }

    const atlas = buildCompositeVegetationCardTexture(
      grassRgba.data,
      grassRgba.w,
      grassRgba.h,
      flowerRgba.data,
      flowerRgba.w,
      flowerRgba.h,
      draft,
      128
    );

    const off = document.createElement('canvas');
    off.width = atlas.width;
    off.height = atlas.height;
    const octx = off.getContext('2d');
    if (!octx) return;
    const imgData = octx.createImageData(atlas.width, atlas.height);
    imgData.data.set(atlas.rgba);
    octx.putImageData(imgData, 0, 0);

    if (previewMode === 'single') {
      const tileW = 128;
      ctx.drawImage(off, 0, 0, tileW, tileW, 22, 16, 118, 118);
      ctx.drawImage(off, tileW, 0, tileW, tileW, 160, 16, 118, 118);
      ctx.fillStyle = checkerTheme === 'dark' ? '#cbd5e1' : '#1e293b';
      ctx.font = '11px sans-serif';
      ctx.fillText('Grass Card', 52, 148);
      ctx.fillText('Flower Card', 188, 148);
      return;
    }

    // Unit (1m crossed group) or Terrain Scale (multiple clumps across horizon)
    const clusterCenters =
      previewMode === 'unit'
        ? [{ cx: cw * 0.5, baseY: ch * 0.88, scale: 86 }]
        : [
            { cx: cw * 0.24, baseY: ch * 0.80, scale: 42 },
            { cx: cw * 0.52, baseY: ch * 0.86, scale: 52 },
            { cx: cw * 0.78, baseY: ch * 0.78, scale: 40 },
            { cx: cw * 0.38, baseY: ch * 0.72, scale: 34 },
            { cx: cw * 0.66, baseY: ch * 0.70, scale: 32 },
          ];

    if (previewMode === 'terrain') {
      ctx.fillStyle = 'rgba(72, 92, 58, 0.42)';
      ctx.fillRect(0, ch * 0.65, cw, ch * 0.35);
    }

    for (const c of clusterCenters) {
      const sorted = [...compiled.cardQuads].sort((a, b) => a.offsetZ - b.offsetZ);
      for (const q of sorted) {
        const sx = q.isFlower ? 128 : 0;
        const drawW = q.width * c.scale * Math.max(0.35, Math.abs(Math.cos((q.yawDeg * Math.PI) / 180)) + 0.35);
        const drawH = q.height * c.scale;
        const px = c.cx + q.offsetX * c.scale * 0.9;
        const py = c.baseY + q.offsetZ * c.scale * 0.28;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate((q.tiltDeg * Math.PI) / 180);
        ctx.drawImage(off, sx, 0, 128, 128, -drawW * 0.5, -drawH, drawW, drawH);
        ctx.restore();
      }
    }
  }, [open, draft, compiled, checkerTheme, previewMode, grassRgba, flowerRgba]);

  if (!open || !draft) return null;

  const handlePngUpload = (kind: 'grass' | 'flower', file?: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.png') && file.type !== 'image/png') {
      setUploadError(`Expected a transparent PNG file for ${kind} input.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || 128;
        const h = img.naturalHeight || 128;
        const sampleW = Math.min(256, w);
        const sampleH = Math.min(256, h);
        const c = document.createElement('canvas');
        c.width = sampleW;
        c.height = sampleH;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, sampleW, sampleH);
        const rgba = ctx.getImageData(0, 0, sampleW, sampleH).data;
        const rep = validatePngCardBuffer(w, h, rgba, file.size);
        if (!rep.valid && rep.error) {
          setUploadError(rep.error);
          return;
        }
        setUploadError(null);
        const nextInput: VegetationCardInputConfig = {
          ...(kind === 'grass' ? draft.grassInput : draft.flowerInput),
          imageDataUrl: dataUrl,
          fileName: file.name,
          width: w,
          height: h,
          hasAlphaChannel: rep.hasAlphaChannel,
          alphaCoverageRatio: rep.alphaCoverageRatio,
          opaqueBackgroundWarning: rep.opaqueBackgroundWarning,
        };
        if (kind === 'grass') {
          setGrassRgba({ w: sampleW, h: sampleH, data: rgba });
          setDraft((prev) => (prev ? { ...prev, grassInput: nextInput } : prev));
        } else {
          setFlowerRgba({ w: sampleW, h: sampleH, data: rgba });
          setDraft((prev) => (prev ? { ...prev, flowerInput: nextInput } : prev));
        }
      };
      img.onerror = () => setUploadError(`Could not decode ${file.name}.`);
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const renderInputCard = (kind: 'grass' | 'flower', cfg: VegetationCardInputConfig) => {
    const updateInput = (patch: Partial<VegetationCardInputConfig>) => {
      setDraft((prev) => {
        if (!prev) return prev;
        return kind === 'grass'
          ? { ...prev, grassInput: { ...prev.grassInput, ...patch } }
          : { ...prev, flowerInput: { ...prev.flowerInput, ...patch } };
      });
    };

    return (
      <div className="npanel-subsurface border border-[#2a313a] rounded-[var(--radius-btn)] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white">
              {kind === 'grass' ? '1. Grass Blade / Tuft PNG' : '2. Flower Blossom / Petal PNG'}
            </div>
            <div className="text-[10px] text-[#8d96a3] truncate tabular-nums">
              {cfg.fileName} · {cfg.width}×{cfg.height} · Alpha {(cfg.alphaCoverageRatio * 100).toFixed(0)}%
            </div>
          </div>
          <label className="min-h-[30px] px-2.5 flex items-center gap-1 rounded-[var(--radius-btn)] bg-[#1c2631] hover:bg-[#243241] border border-[#2e4960] text-[11px] text-[#38bdf8] cursor-pointer shrink-0">
            <ImagePlus className="w-3.5 h-3.5" />
            <span>Choose PNG</span>
            <input
              type="file"
              accept="image/png"
              className="hidden"
              onChange={(e) => {
                handlePngUpload(kind, e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        {cfg.opaqueBackgroundWarning && (
          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#2b2016] border border-[#5e4022] text-[10px] text-[#fbbf24]">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Opaque background detected (&ge;99% solid alpha). Use transparent RGBA PNGs.</span>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5 text-[10px]">
          <button
            type="button"
            onClick={() => updateInput({ fitMode: cfg.fitMode === 'contain' ? 'cover' : 'contain' })}
            className="min-h-[26px] rounded bg-[#161a20] border border-[#2c343e] text-[#c7cdd6] hover:text-white cursor-pointer"
          >
            Fit: {cfg.fitMode}
          </button>
          <button
            type="button"
            onClick={() =>
              updateInput({ rotationDeg: ((cfg.rotationDeg + 90) % 360) as 0 | 90 | 180 | 270 })
            }
            className="min-h-[26px] rounded bg-[#161a20] border border-[#2c343e] text-[#c7cdd6] hover:text-white flex items-center justify-center gap-1 cursor-pointer tabular-nums"
          >
            <RotateCw className="w-3 h-3" />
            <span>{cfg.rotationDeg}°</span>
          </button>
          <button
            type="button"
            onClick={() => {
              updateInput({
                imageDataUrl: null,
                fileName: kind === 'grass' ? 'starter-grass-tuft.png' : 'starter-flower-blossom.png',
                width: 128,
                height: 128,
                opaqueBackgroundWarning: false,
                cropX: 0,
                cropY: 0,
                cropW: 1,
                cropH: 1,
                rotationDeg: 0,
              });
              if (kind === 'grass') setGrassRgba({ w: 128, h: 128, data: generateStarterGrassBladeRgba(128) });
              else setFlowerRgba({ w: 128, h: 128, data: generateStarterFlowerBlossomRgba(128) });
            }}
            className="min-h-[26px] rounded bg-[#161a20] border border-[#2c343e] text-[#9aa3af] hover:text-white cursor-pointer"
          >
            Starter
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 text-[10px]">
          <label className="space-y-0.5 text-[#9aa3af]">
            <div className="flex justify-between tabular-nums">
              <span>Crop Width</span>
              <span>{Math.round(cfg.cropW * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.25}
              max={1}
              step={0.05}
              value={cfg.cropW}
              onChange={(e) => {
                const w = parseFloat(e.target.value);
                updateInput({ cropW: w, cropX: Math.min(cfg.cropX, 1 - w) });
              }}
              className="w-full studio-slider"
            />
          </label>
          <label className="space-y-0.5 text-[#9aa3af]">
            <div className="flex justify-between tabular-nums">
              <span>Crop X Offset</span>
              <span>{Math.round(cfg.cropX * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={Math.max(0, 1 - cfg.cropW)}
              step={0.05}
              value={cfg.cropX}
              onChange={(e) => updateInput({ cropX: parseFloat(e.target.value) })}
              className="w-full studio-slider"
            />
          </label>
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Procedural Vegetation Card Authoring"
      className="fixed inset-0 z-50 bg-black/70 grid place-items-center p-3"
    >
      <div className="w-full max-w-4xl max-h-[92dvh] flex flex-col npanel-surface border border-[#2e3642] rounded-[var(--radius-panel)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#282e36]">
          <div className="flex items-center gap-2">
            <Sprout className="w-4 h-4 text-[#34d399]" />
            <h2 className="text-sm font-semibold text-white">Procedural Vegetation Card Authoring</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close card authoring"
            className="min-w-[32px] min-h-[32px] grid place-items-center rounded-[var(--radius-btn)] text-[#9aa3af] hover:text-white hover:bg-[#232830] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Left column: PNG inputs & live light/dark preview */}
          <div className="space-y-3">
            <label className="block space-y-1 text-xs">
              <span className="text-[#9aa3af]">Template Name</span>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="w-full bg-[#161a20] border border-[#2c343e] rounded px-2.5 py-1.5 text-white text-xs"
              />
            </label>

            {renderInputCard('grass', draft.grassInput)}
            {renderInputCard('flower', draft.flowerInput)}

            {uploadError && (
              <div className="px-2.5 py-1.5 rounded bg-[#2d1a22] border border-[#5a2937] text-xs text-[#fda4af]">
                {uploadError}
              </div>
            )}

            <div className="npanel-subsurface border border-[#2a313a] rounded-[var(--radius-btn)] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1">
                  {CARD_PREVIEW_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPreviewMode(m.id)}
                      className={`px-2 py-1 rounded text-[10px] cursor-pointer ${
                        previewMode === m.id
                          ? 'bg-[#222b36] text-[#38bdf8] border border-[#33485e]'
                          : 'bg-[#161a20] text-[#9aa3af] border border-[#262d36]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setCheckerTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                  className="px-2 py-1 rounded bg-[#161a20] border border-[#2c343e] text-[10px] text-[#c7cdd6] flex items-center gap-1 cursor-pointer"
                >
                  <SunMoon className="w-3 h-3" />
                  <span>{checkerTheme === 'dark' ? 'Dark Checker' : 'Light Checker'}</span>
                </button>
              </div>
              <canvas
                ref={canvasRef}
                width={300}
                height={160}
                className="w-full h-40 rounded border border-[#252c34]"
              />
              <div className="text-[10px] text-[#8d96a3] flex justify-between tabular-nums">
                <span>Compiled 1-unit cards: {compiled?.cardQuads.length ?? 0}</span>
                <span>Unit Radius: {(compiled?.boundingRadius ?? 0.8).toFixed(2)} m</span>
              </div>
            </div>
          </div>

          {/* Right column: procedural 1-unit grouping parameters */}
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="text-xs text-[#9aa3af]">Card Layout</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'crossed-2', label: 'Crossed ×2' },
                    { id: 'crossed-3', label: 'Star ×3' },
                    { id: 'cluster-4', label: 'Cluster ×4' },
                  ] as Array<{ id: VegetationCardLayout; label: string }>
                ).map((lay) => (
                  <button
                    key={lay.id}
                    type="button"
                    onClick={() => setDraft({ ...draft, cardLayout: lay.id })}
                    className={`min-h-[30px] rounded-[var(--radius-btn)] text-[11px] border cursor-pointer ${
                      draft.cardLayout === lay.id
                        ? 'bg-[#1c2b28] text-[#34d399] border-[#2d7a64]'
                        : 'bg-[#161a20] text-[#9aa3af] border-[#282e36]'
                    }`}
                  >
                    {lay.label}
                  </button>
                ))}
              </div>
            </div>

            {(
              [
                ['Blade / Tuft Cards', 'bladeTuftCount', 2, 12, 1, ''],
                ['Weight / Density', 'weightDensity', 0.2, 1, 0.05, ''],
                ['Flower Proportion', 'flowerProportion', 0, 1, 0.05, ''],
                ['Rotation Variation', 'rotationVariation', 0, 1, 0.05, ''],
                ['Directional Variation', 'directionalVariation', 0, 1, 0.05, ''],
                ['Clump Radius', 'clumpRadius', 0.1, 0.85, 0.05, ' m'],
                ['Height Min', 'heightMin', 0.2, 2.0, 0.05, ' m'],
                ['Height Max', 'heightMax', 0.3, 2.5, 0.05, ' m'],
                ['Width Min', 'widthMin', 0.2, 1.8, 0.05, ' m'],
                ['Width Max', 'widthMax', 0.3, 2.2, 0.05, ' m'],
                ['Blade Lean', 'leanAmount', 0, 1, 0.05, ''],
                ['Season / Color Shift', 'colorSeasonShift', -1, 1, 0.05, ''],
                ['Alpha Cutoff', 'alphaThreshold', 0.08, 0.8, 0.02, ''],
                ['Alpha Softness', 'alphaSoftness', 0, 0.45, 0.02, ''],
                ['Mip Edge Padding', 'edgeDilationPx', 0, 4, 1, ' px'],
              ] as const
            ).map(([label, key, min, max, step, unit]) => {
              const val = draft[key] as number;
              return (
                <div key={key} className="space-y-0.5">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#9aa3af]">{label}</span>
                    <span className="text-white tabular-nums">
                      {Number.isInteger(step) ? val : val.toFixed(2)}
                      {unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={val}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      setDraft((prev) => {
                        if (!prev) return prev;
                        const next = { ...prev, [key]: v };
                        if (key === 'heightMin' && next.heightMax < v) next.heightMax = v;
                        if (key === 'heightMax' && next.heightMin > v) next.heightMin = v;
                        if (key === 'widthMin' && next.widthMax < v) next.widthMax = v;
                        if (key === 'widthMax' && next.widthMin > v) next.widthMin = v;
                        return next;
                      });
                    }}
                    className="w-full studio-slider"
                  />
                </div>
              );
            })}

            <div className="flex items-center gap-2 pt-1">
              <label className="flex-1 flex items-center justify-between gap-2 text-xs text-[#9aa3af]">
                <span>Seed</span>
                <input
                  type="number"
                  value={draft.seed}
                  disabled={draft.seedLocked}
                  onChange={(e) =>
                    setDraft({ ...draft, seed: Math.round(parseFloat(e.target.value) || 1) })
                  }
                  className="w-24 bg-[#161a20] border border-[#2c343e] rounded px-2 py-1 text-right text-white tabular-nums disabled:opacity-50"
                />
              </label>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, seedLocked: !draft.seedLocked })}
                title={draft.seedLocked ? 'Unlock Seed' : 'Lock Seed'}
                className="min-w-[32px] min-h-[32px] grid place-items-center rounded bg-[#1a2027] border border-[#2c343e] text-[#c7cdd6] cursor-pointer"
              >
                {draft.seedLocked ? <Lock className="w-3.5 h-3.5 text-[#f59e0b]" /> : <Unlock className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                disabled={draft.seedLocked}
                onClick={() =>
                  setDraft({ ...draft, seed: Math.floor(Math.random() * 89999) + 1000 })
                }
                className="min-h-[32px] px-2.5 flex items-center gap-1 rounded bg-[#1a2027] border border-[#2c343e] text-xs text-[#c7cdd6] hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Reroll</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-2.5 border-t border-[#282e36]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] px-3 rounded-[var(--radius-btn)] bg-[#1b2027] border border-[#2c343f] text-xs text-[#c7cdd6] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(normalizeProceduralTemplate(draft));
              onClose();
            }}
            className="min-h-[34px] px-4 flex items-center gap-1.5 rounded-[var(--radius-btn)] bg-[#1f4d3f] hover:bg-[#25604e] border border-[#2d7a64] text-xs font-medium text-[#d1fae5] cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Compile &amp; Save 1-Unit Template</span>
          </button>
        </div>
      </div>
    </div>
  );
};
