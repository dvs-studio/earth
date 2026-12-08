import React, { useMemo, useRef, useState } from 'react';
import { Footprints, LogOut, Mouse } from 'lucide-react';
import { FpvInputMode } from '../engine/types';

interface FpvTouchControlsProps {
  visible: boolean;
  inputMode: FpvInputMode;
  pointerLocked: boolean;
  isTouchDevice: boolean;
  edgeShadowOpacity: number;
  edgeGlowColor: string;
  edgeGlowOpacity: number;
  onMoveStick: (dx: number, dz: number) => void;
  onLookDrag: (yawDeltaPx: number, pitchDeltaPx: number) => void;
  onRequestPointerLock: () => void;
  onExitFpv: () => void;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { r: 56, g: 189, b: 248 };
  const n = parseInt(clean, 16);
  if (!Number.isFinite(n)) return { r: 56, g: 189, b: 248 };
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

export const FpvTouchControls: React.FC<FpvTouchControlsProps> = ({
  visible,
  inputMode,
  pointerLocked,
  isTouchDevice,
  edgeShadowOpacity,
  edgeGlowColor,
  edgeGlowOpacity,
  onMoveStick,
  onLookDrag,
  onRequestPointerLock,
  onExitFpv,
}) => {
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [leftActive, setLeftActive] = useState(false);
  const movePointerIdRef = useRef<number | null>(null);
  const moveOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookPointerIdRef = useRef<number | null>(null);
  const lookLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const rgb = useMemo(() => hexToRgb(edgeGlowColor), [edgeGlowColor]);

  if (!visible) return null;

  const showTouchPads =
    inputMode === 'touch' || (inputMode === 'auto' && isTouchDevice);

  const shadowAlpha = Math.max(0, Math.min(1, edgeShadowOpacity));
  const glowAlpha = Math.max(0, Math.min(1, edgeGlowOpacity));

  // Dual-gradient bottom edge indicators: black shadow layer + configurable color glow layer
  const leftEdgeBackground = [
    `radial-gradient(ellipse 92% 72% at 0% 100%, rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${glowAlpha}) 0%, rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(glowAlpha * 0.28).toFixed(3)}) 44%, transparent 74%)`,
    `radial-gradient(ellipse 100% 78% at 0% 100%, rgba(0, 0, 0, ${shadowAlpha}) 0%, rgba(0, 0, 0, ${(shadowAlpha * 0.45).toFixed(3)}) 48%, transparent 78%)`,
  ].join(', ');

  const rightEdgeBackground = [
    `radial-gradient(ellipse 92% 72% at 100% 100%, rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${glowAlpha}) 0%, rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(glowAlpha * 0.28).toFixed(3)}) 44%, transparent 74%)`,
    `radial-gradient(ellipse 100% 78% at 100% 100%, rgba(0, 0, 0, ${shadowAlpha}) 0%, rgba(0, 0, 0, ${(shadowAlpha * 0.45).toFixed(3)}) 48%, transparent 78%)`,
  ].join(', ');

  return (
    <>
      {/* Top-center compact FPV HUD bar */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-[#14181d]/95 border border-[#303a47] rounded-[var(--radius-panel)] px-3 py-1.5 shadow-lg text-xs max-w-[calc(100%-1.5rem)]">
        <Footprints className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
        <span className="text-[#dce3eb] truncate">
          {showTouchPads
            ? 'Walk Mode · Left Half Move · Right Half Look'
            : pointerLocked
              ? 'Walk Mode · WASD Move · Wheel Move · Shift+Wheel Strafe · Esc Release'
              : 'Walk Mode · Drag Look · Wheel Move · Shift+Wheel Strafe'}
        </span>
        {!showTouchPads && !pointerLocked && (
          <button
            type="button"
            onClick={onRequestPointerLock}
            className="min-h-[32px] inline-flex items-center gap-1 px-2 rounded-[var(--radius-btn)] bg-[#1f2c38] hover:bg-[#293a49] text-[#38bdf8] border border-[#334c61] text-[11px] font-medium cursor-pointer shrink-0"
          >
            <Mouse className="w-3 h-3" />
            <span>Lock Look</span>
          </button>
        )}
        <button
          type="button"
          onClick={onExitFpv}
          className="min-h-[32px] inline-flex items-center gap-1 px-2.5 rounded-[var(--radius-btn)] bg-[#2a191e] hover:bg-[#3a2028] text-[#fda4af] border border-[#592c39] text-[11px] font-medium cursor-pointer shrink-0"
        >
          <LogOut className="w-3 h-3" />
          <span>Exit FPV</span>
        </button>
      </div>

      {/* Touchscreen ONLY: Full Left-Half Move & Full Right-Half Look Floating Zones + Dual-Gradient Edge Shadows */}
      {showTouchPads && (
        <>
          {/* Interactive Half-Viewport Touch Zones */}
          <div
            className="absolute inset-0 z-20 flex"
            aria-label="FPV Touchscreen Half-Viewport Controls"
          >
            {/* Left Half: Auto-floating movement control anchored to touch-down point */}
            <div
              role="application"
              aria-label="FPV Left Viewport Movement Zone"
              className="w-1/2 h-full touch-none select-none pointer-events-auto"
              onPointerDown={(e) => {
                e.stopPropagation();
                movePointerIdRef.current = e.pointerId;
                moveOriginRef.current = { x: e.clientX, y: e.clientY };
                setLeftActive(true);
                setKnobOffset({ x: 0, y: 0 });
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore capture restriction
                }
              }}
              onPointerMove={(e) => {
                if (movePointerIdRef.current !== e.pointerId) return;
                e.stopPropagation();
                const maxDragR = 52;
                const indicatorMaxR = 24;
                const dxRaw = e.clientX - moveOriginRef.current.x;
                const dyRaw = e.clientY - moveOriginRef.current.y;
                const dist = Math.hypot(dxRaw, dyRaw);
                const clampRatio = dist > maxDragR ? maxDragR / dist : 1;
                const nx = (dxRaw * clampRatio) / maxDragR;
                const ny = (dyRaw * clampRatio) / maxDragR;
                setKnobOffset({ x: nx * indicatorMaxR, y: ny * indicatorMaxR });
                onMoveStick(nx, ny);
              }}
              onPointerUp={(e) => {
                if (movePointerIdRef.current !== e.pointerId) return;
                movePointerIdRef.current = null;
                setLeftActive(false);
                setKnobOffset({ x: 0, y: 0 });
                onMoveStick(0, 0);
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              }}
              onPointerCancel={(e) => {
                if (movePointerIdRef.current !== e.pointerId) return;
                movePointerIdRef.current = null;
                setLeftActive(false);
                setKnobOffset({ x: 0, y: 0 });
                onMoveStick(0, 0);
              }}
            />

            {/* Right Half: Auto-floating camera look control */}
            <div
              role="application"
              aria-label="FPV Right Viewport Look Zone"
              className="w-1/2 h-full touch-none select-none pointer-events-auto"
              onPointerDown={(e) => {
                e.stopPropagation();
                lookPointerIdRef.current = e.pointerId;
                lookLastRef.current = { x: e.clientX, y: e.clientY };
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore capture restriction
                }
              }}
              onPointerMove={(e) => {
                if (lookPointerIdRef.current !== e.pointerId) return;
                e.stopPropagation();
                const dx = e.clientX - lookLastRef.current.x;
                const dy = e.clientY - lookLastRef.current.y;
                lookLastRef.current = { x: e.clientX, y: e.clientY };
                onLookDrag(dx, dy);
              }}
              onPointerUp={(e) => {
                if (lookPointerIdRef.current !== e.pointerId) return;
                lookPointerIdRef.current = null;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              }}
              onPointerCancel={(e) => {
                if (lookPointerIdRef.current === e.pointerId) {
                  lookPointerIdRef.current = null;
                }
              }}
            />
          </div>

          {/* Bottom-Left Dual-Gradient Edge Shadow + Retained Circular Knob Indicator */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 bottom-0 z-25 w-52 h-40 max-[640px]:w-40 max-[640px]:h-32"
            style={{ backgroundImage: leftEdgeBackground }}
          >
            <div
              className={`absolute left-3.5 bottom-[max(0.85rem,env(safe-area-inset-bottom))] w-20 h-20 rounded-full border grid place-items-center transition-colors ${
                leftActive ? 'bg-black/45 border-white/30' : 'bg-black/30 border-white/15'
              }`}
            >
              <div
                className="w-8 h-8 rounded-full border-2 shadow-md transition-transform duration-75"
                style={{
                  transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
                  backgroundColor: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${leftActive ? 0.92 : 0.68})`,
                  borderColor: 'rgba(10, 15, 22, 0.85)',
                }}
              />
            </div>
          </div>

          {/* Bottom-Right Dual-Gradient Edge Shadow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 bottom-0 z-25 w-52 h-40 max-[640px]:w-40 max-[640px]:h-32"
            style={{ backgroundImage: rightEdgeBackground }}
          />
        </>
      )}
    </>
  );
};
