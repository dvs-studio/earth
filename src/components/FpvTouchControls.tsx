import React, { useRef, useState } from 'react';
import { Footprints, LogOut, Mouse } from 'lucide-react';
import { FpvInputMode } from '../engine/types';

interface FpvTouchControlsProps {
  visible: boolean;
  inputMode: FpvInputMode;
  pointerLocked: boolean;
  isTouchDevice: boolean;
  onMoveStick: (dx: number, dz: number) => void;
  onLookDrag: (yawDeltaPx: number, pitchDeltaPx: number) => void;
  onRequestPointerLock: () => void;
  onExitFpv: () => void;
}

export const FpvTouchControls: React.FC<FpvTouchControlsProps> = ({
  visible,
  inputMode,
  pointerLocked,
  isTouchDevice,
  onMoveStick,
  onLookDrag,
  onRequestPointerLock,
  onExitFpv,
}) => {
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const movePointerIdRef = useRef<number | null>(null);
  const moveCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookPointerIdRef = useRef<number | null>(null);
  const lookLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  if (!visible) return null;

  const showTouchPads =
    inputMode === 'touch' || (inputMode === 'auto' && isTouchDevice);

  return (
    <>
      {/* Top-center compact FPV HUD bar clear of topbars */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-[#14181d]/95 border border-[#303a47] rounded-[var(--radius-panel)] px-3 py-1.5 shadow-lg text-xs max-w-[calc(100%-1.5rem)]">
        <Footprints className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
        <span className="text-[#dce3eb] truncate">
          {showTouchPads
            ? 'Walk Mode · Left Stick Move · Right Pad Look'
            : pointerLocked
              ? 'Walk Mode · WASD Move · Shift Run · Esc Release'
              : 'Walk Mode · Click viewport to lock mouse or press Exit'}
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

      {/* Touch Dual Virtual Controls (>=44px targets, portrait & landscape safe) */}
      {showTouchPads && (
        <div
          className="pointer-events-none absolute inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 flex items-end justify-between gap-4"
          aria-label="FPV Touch Navigation Controls"
        >
          {/* Left Virtual Movement Joystick */}
          <div
            role="application"
            aria-label="FPV Movement Joystick"
            className="pointer-events-auto relative w-28 h-28 rounded-full bg-[#12161b]/85 border-2 border-[#364252] touch-none select-none grid place-items-center shadow-lg"
            onPointerDown={(e) => {
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              movePointerIdRef.current = e.pointerId;
              moveCenterRef.current = {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (movePointerIdRef.current !== e.pointerId) return;
              e.stopPropagation();
              const maxR = 38;
              const dxRaw = e.clientX - moveCenterRef.current.x;
              const dyRaw = e.clientY - moveCenterRef.current.y;
              const dist = Math.hypot(dxRaw, dyRaw);
              const clamped = dist > maxR ? maxR / dist : 1;
              const nx = dxRaw * clamped;
              const ny = dyRaw * clamped;
              setKnobOffset({ x: nx, y: ny });
              onMoveStick(nx / maxR, ny / maxR);
            }}
            onPointerUp={(e) => {
              if (movePointerIdRef.current !== e.pointerId) return;
              movePointerIdRef.current = null;
              setKnobOffset({ x: 0, y: 0 });
              onMoveStick(0, 0);
            }}
            onPointerCancel={() => {
              movePointerIdRef.current = null;
              setKnobOffset({ x: 0, y: 0 });
              onMoveStick(0, 0);
            }}
          >
            <div className="w-11 h-11 rounded-full bg-[#38bdf8]/20 border border-[#38bdf8]/60 pointer-events-none" />
            <div
              className="absolute w-11 h-11 rounded-full bg-[#38bdf8] border-2 border-[#08131d] shadow pointer-events-none"
              style={{
                transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
              }}
            />
          </div>

          {/* Right Look Pad */}
          <div
            role="application"
            aria-label="FPV Look Touch Pad"
            className="pointer-events-auto w-32 h-28 rounded-[var(--radius-panel)] bg-[#12161b]/85 border-2 border-[#364252] touch-none select-none flex flex-col items-center justify-center text-[10px] text-[#8d96a3] shadow-lg"
            onPointerDown={(e) => {
              e.stopPropagation();
              lookPointerIdRef.current = e.pointerId;
              lookLastRef.current = { x: e.clientX, y: e.clientY };
              e.currentTarget.setPointerCapture(e.pointerId);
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
              if (lookPointerIdRef.current === e.pointerId) {
                lookPointerIdRef.current = null;
              }
            }}
            onPointerCancel={() => {
              lookPointerIdRef.current = null;
            }}
          >
            <span className="font-semibold text-[#dce3eb]">LOOK PAD</span>
            <span>Drag to turn camera</span>
          </div>
        </div>
      )}
    </>
  );
};
