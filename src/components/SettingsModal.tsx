import React, { useEffect } from 'react';
import { RefreshCw, RotateCcw, Settings, X } from 'lucide-react';
import { ALLOWED_MAX_TEXTURE_WIDTHS, DEFAULT_PREFERENCES } from '../engine/preferences';
import { AppPreferences, FpvInputMode, MaxTextureWidthOption } from '../engine/types';

interface SettingsModalProps {
  open: boolean;
  preferences: AppPreferences;
  cachedDerivativeCount: number;
  maxDeviceTextureSize?: number;
  onChangePreferences: (patch: Partial<AppPreferences>) => void;
  onRebuildTextureCache: () => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  preferences,
  cachedDerivativeCount,
  maxDeviceTextureSize,
  onChangePreferences,
  onRebuildTextureCache,
  onResetDefaults,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-80 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#16191d] border border-[#2f3742] rounded-[var(--radius-panel)] w-full max-w-lg max-h-[calc(100dvh-2rem)] flex flex-col shadow-2xl overflow-hidden text-[#e6e8eb]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#282e36] shrink-0">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-[#38bdf8]" />
            <h2 id="settings-modal-title" className="text-sm font-semibold text-white">
              Workspace & Runtime Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="min-w-[40px] min-h-[40px] grid place-items-center rounded-[var(--radius-btn)] text-[#8d96a3] hover:text-white hover:bg-[#232830] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-5 overflow-y-auto text-xs">
          {/* Runtime Texture Optimisation */}
          <section className="space-y-2.5 bg-[#111315] border border-[#242931] rounded-[var(--radius-panel)] p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-semibold text-[#e6e8eb]">Texture optimisation</div>
                <p className="text-[11px] text-[#8d96a3] mt-0.5 leading-relaxed">
                  Off by default to keep original 1K source textures crisp. When enabled, creates cached
                  runtime downsampled derivatives only — source files, paint-layer sizes, UVs, and exports
                  are never altered.
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="Texture optimisation"
                checked={preferences.textureOptimizationEnabled}
                onChange={(e) =>
                  onChangePreferences({ textureOptimizationEnabled: e.target.checked })
                }
                className="accent-[#38bdf8] w-4 h-4 mt-1 shrink-0 cursor-pointer"
              />
            </div>

            {preferences.textureOptimizationEnabled && (
              <div className="pt-2.5 border-t border-[#242931] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[#9aa3af]">Maximum texture width</span>
                  <span className="text-[11px] text-[#7e8794] tabular-nums">
                    Cached: {cachedDerivativeCount}
                    {maxDeviceTextureSize ? ` · GPU max ${maxDeviceTextureSize}px` : ''}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Maximum texture width">
                  {ALLOWED_MAX_TEXTURE_WIDTHS.map((width) => {
                    const active = preferences.maxTextureWidth === width;
                    return (
                      <button
                        key={width}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() =>
                          onChangePreferences({ maxTextureWidth: width as MaxTextureWidthOption })
                        }
                        className={`min-h-[38px] rounded-[var(--radius-btn)] border text-xs tabular-nums cursor-pointer ${
                          active
                            ? 'bg-[#222b36] text-[#38bdf8] border-[#33485e] font-medium'
                            : 'bg-[#16191d] text-[#9aa3af] border-[#2a313b] hover:text-white'
                        }`}
                      >
                        {width} px
                      </button>
                    );
                  })}
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={onRebuildTextureCache}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 rounded-[var(--radius-btn)] bg-[#1a2027] hover:bg-[#232b34] border border-[#2f3742] text-[11px] text-[#c7cdd6] cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Refresh Runtime Cache</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Tool Button Size & Interface Scale (2026-12-07 D-018) */}
          <section className="space-y-3 bg-[#111315] border border-[#242931] rounded-[var(--radius-panel)] p-3.5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-[#e6e8eb]">Minimum tool button size</div>
                  <p className="text-[11px] text-[#8d96a3] mt-0.5">
                    Horizontal tool shelf hit target &amp; minimum footprint (default 60×60 CSS px).
                  </p>
                </div>
                <span className="text-[#38bdf8] font-medium tabular-nums">
                  {preferences.toolButtonMinSize} px
                </span>
              </div>
              <input
                type="range"
                aria-label="Minimum tool button size"
                min={44}
                max={88}
                step={2}
                value={preferences.toolButtonMinSize}
                onChange={(e) =>
                  onChangePreferences({ toolButtonMinSize: parseInt(e.target.value, 10) })
                }
                className="w-full studio-slider"
              />
            </div>

            <div className="pt-2.5 border-t border-[#242931] space-y-1.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-[#e6e8eb]">Interface scale</div>
                  <p className="text-[11px] text-[#8d96a3] mt-0.5">
                    Scales side panels, labels, controls, and spacing coherently without clipping.
                  </p>
                </div>
                <span className="text-[#38bdf8] font-medium tabular-nums">
                  {Math.round(preferences.interfaceScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label="Interface scale"
                min={0.8}
                max={1.35}
                step={0.05}
                value={preferences.interfaceScale}
                onChange={(e) =>
                  onChangePreferences({ interfaceScale: parseFloat(e.target.value) })
                }
                className="w-full studio-slider"
              />
            </div>
          </section>

          {/* N-panel Background Opacity */}
          <section className="space-y-2.5 bg-[#111315] border border-[#242931] rounded-[var(--radius-panel)] p-3.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-[#e6e8eb]">N-panel background opacity</div>
                <p className="text-[11px] text-[#8d96a3] mt-0.5">
                  Adjusts panel backdrop opacity only while keeping labels, icons, and focus rings crisp.
                </p>
              </div>
              <span className="text-[#38bdf8] font-medium tabular-nums">
                {Math.round(preferences.nPanelBgOpacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              aria-label="N-panel background opacity"
              min={0.76}
              max={0.99}
              step={0.01}
              value={preferences.nPanelBgOpacity}
              onChange={(e) =>
                onChangePreferences({ nPanelBgOpacity: parseFloat(e.target.value) })
              }
              className="w-full studio-slider"
            />
          </section>

          {/* Navigation & First-Person Walk Defaults */}
          <section className="space-y-3 bg-[#111315] border border-[#242931] rounded-[var(--radius-panel)] p-3.5">
            <div className="font-semibold text-[#e6e8eb]">First-Person (FPV) Navigation</div>

            <div className="space-y-1.5">
              <div className="text-[11px] text-[#9aa3af]">Input Control Mode</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'auto', label: 'Auto Detect' },
                    { id: 'mouse', label: 'Mouse / Keys' },
                    { id: 'touch', label: 'Touch Pads' },
                  ] as ReadonlyArray<{ id: FpvInputMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangePreferences({ navigationInputMode: opt.id })}
                    className={`min-h-[36px] rounded-[var(--radius-btn)] border text-xs cursor-pointer ${
                      preferences.navigationInputMode === opt.id
                        ? 'bg-[#222b36] text-[#38bdf8] border-[#33485e] font-medium'
                        : 'bg-[#16191d] text-[#9aa3af] border-[#2a313b] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#9aa3af]">Walk Speed</span>
                <span className="tabular-nums text-[#e6e8eb]">{preferences.fpvMoveSpeed.toFixed(1)} m/s</span>
              </div>
              <input
                type="range"
                min={4}
                max={32}
                step={1}
                value={preferences.fpvMoveSpeed}
                onChange={(e) =>
                  onChangePreferences({ fpvMoveSpeed: parseFloat(e.target.value) })
                }
                className="w-full studio-slider"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#9aa3af]">Look Sensitivity</span>
                <span className="tabular-nums text-[#e6e8eb]">{preferences.fpvLookSensitivity.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={2.5}
                step={0.05}
                value={preferences.fpvLookSensitivity}
                onChange={(e) =>
                  onChangePreferences({ fpvLookSensitivity: parseFloat(e.target.value) })
                }
                className="w-full studio-slider"
              />
            </div>
          </section>
        </div>

        <div className="px-4 py-3 border-t border-[#282e36] flex items-center justify-between gap-2 shrink-0 bg-[#13161a]">
          <button
            type="button"
            onClick={onResetDefaults}
            disabled={
              JSON.stringify(preferences) === JSON.stringify(DEFAULT_PREFERENCES)
            }
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-[var(--radius-btn)] bg-[#1c2128] hover:bg-[#242b34] disabled:opacity-40 border border-[#2f3742] text-xs text-[#c7cdd6] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-[var(--radius-btn)] bg-[#38bdf8] hover:bg-[#5ccbfa] text-[#09131c] font-semibold text-xs cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
