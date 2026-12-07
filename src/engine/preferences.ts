import { AppPreferences, MaxTextureWidthOption } from './types';

const PREFS_STORAGE_KEY = 'landscaper3d.preferences.v1';

export const ALLOWED_MAX_TEXTURE_WIDTHS: readonly MaxTextureWidthOption[] = [
  2048, 1024, 512, 256,
];

export const DEFAULT_PREFERENCES: AppPreferences = {
  textureOptimizationEnabled: false, // Off by default so 1K sources stay untouched
  maxTextureWidth: 1024,
  toolButtonMinSize: 60, // Owner clarification (2026-12-07): 60x60 CSS px default
  interfaceScale: 1.0,
  nPanelBgOpacity: 0.94, // Subtle dark panel translucency preserving crisp readable contrast
  navigationInputMode: 'auto',
  fpvMoveSpeed: 14,
  fpvLookSensitivity: 1.0,
};

function sanitizeMaxWidth(value: unknown): MaxTextureWidthOption {
  const num = Number(value);
  if (num === 2048 || num === 1024 || num === 512 || num === 256) {
    return num;
  }
  return 1024;
}

export function sanitizePreferences(raw: Partial<AppPreferences> | null | undefined): AppPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PREFERENCES };
  }
  const btnMin = Number(raw.toolButtonMinSize);
  const clampedBtnMin = Number.isFinite(btnMin)
    ? Math.round(Math.max(44, Math.min(88, btnMin)))
    : DEFAULT_PREFERENCES.toolButtonMinSize;

  const uiScale = Number(raw.interfaceScale);
  const clampedUiScale = Number.isFinite(uiScale)
    ? Math.max(0.8, Math.min(1.35, uiScale))
    : DEFAULT_PREFERENCES.interfaceScale;

  const opacity = Number(raw.nPanelBgOpacity);
  const clampedOpacity = Number.isFinite(opacity)
    ? Math.max(0.76, Math.min(0.99, opacity))
    : DEFAULT_PREFERENCES.nPanelBgOpacity;

  const speed = Number(raw.fpvMoveSpeed);
  const clampedSpeed = Number.isFinite(speed)
    ? Math.max(3, Math.min(40, speed))
    : DEFAULT_PREFERENCES.fpvMoveSpeed;

  const sens = Number(raw.fpvLookSensitivity);
  const clampedSens = Number.isFinite(sens)
    ? Math.max(0.25, Math.min(3.0, sens))
    : DEFAULT_PREFERENCES.fpvLookSensitivity;

  const navMode =
    raw.navigationInputMode === 'mouse' ||
    raw.navigationInputMode === 'touch' ||
    raw.navigationInputMode === 'auto'
      ? raw.navigationInputMode
      : 'auto';

  return {
    textureOptimizationEnabled: Boolean(raw.textureOptimizationEnabled),
    maxTextureWidth: sanitizeMaxWidth(raw.maxTextureWidth),
    toolButtonMinSize: clampedBtnMin,
    interfaceScale: Number(clampedUiScale.toFixed(2)),
    nPanelBgOpacity: Number(clampedOpacity.toFixed(2)),
    navigationInputMode: navMode,
    fpvMoveSpeed: Number(clampedSpeed.toFixed(1)),
    fpvLookSensitivity: Number(clampedSens.toFixed(2)),
  };
}

export function loadPreferences(): AppPreferences {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_PREFERENCES };
    }
    const stored = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!stored) return { ...DEFAULT_PREFERENCES };
    return sanitizePreferences(JSON.parse(stored) as Partial<AppPreferences>);
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(prefs: AppPreferences): AppPreferences {
  const clean = sanitizePreferences(prefs);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(clean));
    }
  } catch {
    // Ignore quota or storage restriction failures cleanly
  }
  return clean;
}

export function applyVisualPreferencesToRoot(prefs: AppPreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--npanel-bg-alpha', String(prefs.nPanelBgOpacity));
  root.style.setProperty('--tool-btn-min', `${prefs.toolButtonMinSize}px`);
  root.style.setProperty('--ui-scale', String(prefs.interfaceScale));
}
