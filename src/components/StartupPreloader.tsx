import React from 'react';
import { AlertTriangle, Check, Layers, RefreshCw } from 'lucide-react';

export interface PreloaderPhase {
  id: string;
  label: string;
  status: 'pending' | 'active' | 'done' | 'error';
  detail?: string;
}

interface StartupPreloaderProps {
  visible: boolean;
  phases: PreloaderPhase[];
  progressPct: number;
  reducedMotion: boolean;
  errorMessage: string | null;
  onRetry: () => void;
  onContinueSafe: () => void;
}

export const StartupPreloader: React.FC<StartupPreloaderProps> = ({
  visible,
  phases,
  progressPct,
  reducedMotion,
  errorMessage,
  onRetry,
  onContinueSafe,
}) => {
  if (!visible) return null;

  const activePhase = phases.find((p) => p.status === 'active') ?? phases[phases.length - 1];

  return (
    <div
      className="fixed inset-0 z-90 bg-[#0d1014] text-[#e6e8eb] flex items-center justify-center p-4"
      role="status"
      aria-live="polite"
      aria-label="Initializing Landscaper 3D Workspace"
    >
      <div className="w-full max-w-md bg-[#15191f] border border-[#2d3540] rounded-[var(--radius-panel)] p-6 shadow-2xl space-y-5">
        <div className="flex items-center gap-3.5">
          <div
            className={`w-11 h-11 rounded-[var(--radius-panel)] bg-[#192935] border border-[#2e5268] grid place-items-center shrink-0 ${
              reducedMotion ? '' : 'preloader-emblem'
            }`}
          >
            <Layers className="w-5 h-5 text-[#38bdf8]" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7e8794]">
              Terrain &amp; Volumetric Studio
            </div>
            <h1 className="text-base font-semibold text-white tracking-tight">
              Landscaper 3D
            </h1>
          </div>
        </div>

        {/* Truthful phase progress bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#b8c1cc] truncate">
              {errorMessage
                ? 'Startup interrupted'
                : activePhase?.label ?? 'Preparing workspace...'}
            </span>
            <span className="tabular-nums text-[#38bdf8] font-medium">
              {Math.round(progressPct)}%
            </span>
          </div>
          <div className="h-2 w-full bg-[#0f1318] border border-[#252c35] rounded-full overflow-hidden">
            <div
              className={`h-full bg-[#38bdf8] ${reducedMotion ? '' : 'transition-[width] duration-200 ease-out'}`}
              style={{ width: `${Math.max(4, Math.min(100, progressPct))}%` }}
            />
          </div>
        </div>

        {/* Staged checklist */}
        <ul className="space-y-1.5 text-xs">
          {phases.map((phase) => (
            <li
              key={phase.id}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-btn)] bg-[#111419] border border-[#222830]"
            >
              <div className="flex items-center gap-2 min-w-0">
                {phase.status === 'done' ? (
                  <Check className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                ) : phase.status === 'error' ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-[#f43f5e] shrink-0" />
                ) : (
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      phase.status === 'active'
                        ? 'bg-[#38bdf8]'
                        : 'bg-[#38414e]'
                    }`}
                  />
                )}
                <span
                  className={`truncate ${
                    phase.status === 'done'
                      ? 'text-[#dce3eb]'
                      : phase.status === 'active'
                        ? 'text-white font-medium'
                        : phase.status === 'error'
                          ? 'text-[#fda4af]'
                          : 'text-[#7e8794]'
                  }`}
                >
                  {phase.label}
                </span>
              </div>
              {phase.detail && (
                <span className="text-[10px] text-[#7e8794] truncate max-w-[140px]">
                  {phase.detail}
                </span>
              )}
            </li>
          ))}
        </ul>

        {errorMessage && (
          <div className="p-3 rounded-[var(--radius-btn)] bg-[#2a161b] border border-[#5c2634] text-xs text-[#fecdd3] space-y-2.5">
            <div>{errorMessage}</div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onRetry}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-[var(--radius-btn)] bg-[#38bdf8] text-[#08131d] font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Initialization</span>
              </button>
              <button
                type="button"
                onClick={onContinueSafe}
                className="min-h-[38px] px-3 rounded-[var(--radius-btn)] bg-[#1f2630] border border-[#35404d] text-[#dce3eb] cursor-pointer"
              >
                Continue with Defaults
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
