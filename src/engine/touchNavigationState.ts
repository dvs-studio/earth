import { InteractionMode } from './types';

export const TOUCH_BRUSH_GRACE_MS = 800;

export type TouchGesturePhase = 'idle' | 'grace' | 'painting' | 'hand-override';

export interface BufferedTouchSample {
  clientX: number;
  clientY: number;
  shiftKey: boolean;
}

/**
 * Pure deterministic state machine for the 800 ms touch-only brush-start grace window
 * and temporary two-finger Hand camera override (DBG-0012).
 *
 * Rules:
 * - Touch input with InteractionMode == 'tool' starts in 'grace' for 800 ms.
 * - If a second finger touches down during 'grace' or 'painting', any pending stroke
 *   is cancelled and mode temporarily switches to 'hand-override'.
 * - Prior tool mode is restored ONLY after activePointers.size === 0 (all fingers lifted).
 * - Mouse input remains immediate and bypasses the grace period.
 */
export class TouchNavigationStateMachine {
  public phase: TouchGesturePhase = 'idle';
  public activePointers = new Map<number, { x: number; y: number; pointerType: string }>();
  public graceStartMs = 0;
  public bufferedSamples: BufferedTouchSample[] = [];
  public savedPriorMode: InteractionMode | null = null;
  public effectiveHandOverride = false;

  public onPointerDown(
    pointerId: number,
    pointerType: string,
    x: number,
    y: number,
    shiftKey: boolean,
    userMode: InteractionMode,
    nowMs: number
  ): {
    startImmediateMouse: boolean;
    enteredHandOverride: boolean;
    cancelledGraceBrush: boolean;
  } {
    this.activePointers.set(pointerId, { x, y, pointerType });

    if (pointerType !== 'touch') {
      return {
        startImmediateMouse: userMode === 'tool' && this.activePointers.size === 1,
        enteredHandOverride: false,
        cancelledGraceBrush: false,
      };
    }

    // Two or more touches active -> immediately force Hand override
    if (this.activePointers.size >= 2) {
      const wasGraceOrPainting = this.phase === 'grace' || this.phase === 'painting';
      if (!this.effectiveHandOverride) {
        this.savedPriorMode = userMode;
        this.effectiveHandOverride = true;
      }
      this.phase = 'hand-override';
      this.bufferedSamples = [];
      return {
        startImmediateMouse: false,
        enteredHandOverride: true,
        cancelledGraceBrush: wasGraceOrPainting,
      };
    }

    // Single finger down
    if (userMode === 'tool' && this.phase === 'idle') {
      this.phase = 'grace';
      this.graceStartMs = nowMs;
      this.bufferedSamples = [{ clientX: x, clientY: y, shiftKey }];
      return {
        startImmediateMouse: false,
        enteredHandOverride: false,
        cancelledGraceBrush: false,
      };
    }

    return {
      startImmediateMouse: false,
      enteredHandOverride: false,
      cancelledGraceBrush: false,
    };
  }

  public onPointerMove(
    pointerId: number,
    x: number,
    y: number,
    shiftKey: boolean,
    nowMs: number
  ): {
    promotedFromGrace: BufferedTouchSample[] | null;
    paintSample: BufferedTouchSample | null;
  } {
    const existing = this.activePointers.get(pointerId);
    if (existing) {
      existing.x = x;
      existing.y = y;
    }

    if (this.phase === 'hand-override') {
      return { promotedFromGrace: null, paintSample: null };
    }

    if (this.phase === 'grace') {
      this.bufferedSamples.push({ clientX: x, clientY: y, shiftKey });
      if (nowMs - this.graceStartMs >= TOUCH_BRUSH_GRACE_MS) {
        this.phase = 'painting';
        const replay = [...this.bufferedSamples];
        this.bufferedSamples = [];
        return { promotedFromGrace: replay, paintSample: null };
      }
      return { promotedFromGrace: null, paintSample: null };
    }

    if (this.phase === 'painting') {
      return { promotedFromGrace: null, paintSample: { clientX: x, clientY: y, shiftKey } };
    }

    return { promotedFromGrace: null, paintSample: null };
  }

  public pollGraceExpiration(nowMs: number): BufferedTouchSample[] | null {
    if (
      this.phase === 'grace' &&
      this.activePointers.size === 1 &&
      nowMs - this.graceStartMs >= TOUCH_BRUSH_GRACE_MS
    ) {
      this.phase = 'painting';
      const replay = [...this.bufferedSamples];
      this.bufferedSamples = [];
      return replay;
    }
    return null;
  }

  public onPointerEnd(
    pointerId: number,
    cancelled: boolean
  ): {
    singleTapBuffered: BufferedTouchSample[] | null;
    endedPainting: boolean;
    restoredToolMode: InteractionMode | null;
  } {
    this.activePointers.delete(pointerId);

    // Stay in hand-override until EVERY finger has lifted
    if (this.phase === 'hand-override') {
      this.bufferedSamples = [];
      if (this.activePointers.size === 0) {
        const restored = this.savedPriorMode;
        this.savedPriorMode = null;
        this.effectiveHandOverride = false;
        this.phase = 'idle';
        return {
          singleTapBuffered: null,
          endedPainting: false,
          restoredToolMode: restored,
        };
      }
      return {
        singleTapBuffered: null,
        endedPainting: false,
        restoredToolMode: null,
      };
    }

    if (this.phase === 'grace' && this.activePointers.size === 0) {
      const replay = cancelled ? null : [...this.bufferedSamples];
      this.bufferedSamples = [];
      this.phase = 'idle';
      return {
        singleTapBuffered: replay && replay.length > 0 ? replay : null,
        endedPainting: false,
        restoredToolMode: null,
      };
    }

    if (this.phase === 'painting' && this.activePointers.size === 0) {
      this.phase = 'idle';
      return {
        singleTapBuffered: null,
        endedPainting: !cancelled,
        restoredToolMode: null,
      };
    }

    return {
      singleTapBuffered: null,
      endedPainting: false,
      restoredToolMode: null,
    };
  }

  public reset(): void {
    this.phase = 'idle';
    this.activePointers.clear();
    this.bufferedSamples = [];
    this.savedPriorMode = null;
    this.effectiveHandOverride = false;
  }
}
