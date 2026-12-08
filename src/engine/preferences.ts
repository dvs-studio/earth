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
  fpvEdgeShadowOpacity: 0.55,
  fpvEdgeGlowColor: '#38bdf8',
  fpvEdgeGlowOpacity: 0.35,
  orbitPolarLockEnabled: false,
  diagnosticPreloaderEnabled: true,
  skySystemEnabled: true,
};

function sanitizeMaxWidth(value: unknown): MaxTextureWidthOption {
  const num = Number(value);
  if (num === 2048 || num === 1024 || num === 512 || num === 256) {
    return num;
  }
  return 1024;
}

function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim())) {
    return value.trim().toLowerCase();
  }
  return fallback;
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

  const edgeShadowOp = Number(raw.fpvEdgeShadowOpacity);
  const clampedEdgeShadowOp = Number.isFinite(edgeShadowOp)
    ? Math.max(0, Math.min(1, edgeShadowOp))
    : DEFAULT_PREFERENCES.fpvEdgeShadowOpacity;

  const edgeGlowOp = Number(raw.fpvEdgeGlowOpacity);
  const clampedEdgeGlowOp = Number.isFinite(edgeGlowOp)
    ? Math.max(0, Math.min(1, edgeGlowOp))
    : DEFAULT_PREFERENCES.fpvEdgeGlowOpacity;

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
    fpvEdgeShadowOpacity: Number(clampedEdgeShadowOp.toFixed(2)),
    fpvEdgeGlowColor: sanitizeHexColor(raw.fpvEdgeGlowColor, DEFAULT_PREFERENCES.fpvEdgeGlowColor),
    fpvEdgeGlowOpacity: Number(clampedEdgeGlowOp.toFixed(2)),
    orbitPolarLockEnabled:
      raw.orbitPolarLockEnabled === undefined
        ? DEFAULT_PREFERENCES.orbitPolarLockEnabled
        : Boolean(raw.orbitPolarLockEnabled),
    diagnosticPreloaderEnabled:
      raw.diagnosticPreloaderEnabled === undefined
        ? DEFAULT_PREFERENCES.diagnosticPreloaderEnabled
        : Boolean(raw.diagnosticPreloaderEnabled),
    skySystemEnabled:
      raw.skySystemEnabled === undefined
        ? DEFAULT_PREFERENCES.skySystemEnabled
        : Boolean(raw.skySystemEnabled),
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
  root.style.setProperty('--fpv-edge-shadow-opacity', String(prefs.fpvEdgeShadowOpacity));
  root.style.setProperty('--fpv-edge-glow-color', prefs.fpvEdgeGlowColor);
  root.style.setProperty('--fpv-edge-glow-opacity', String(prefs.fpvEdgeGlowOpacity));
}
