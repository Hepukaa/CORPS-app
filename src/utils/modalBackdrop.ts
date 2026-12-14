import type React from 'react';

interface BackdropPointerState {
  startedOnBackdrop: boolean;
  endedOnBackdrop: boolean;
  startX: number;
  startY: number;
}

const backdropPointerStates = new WeakMap<EventTarget, BackdropPointerState>();

const MAX_DELIBERATE_CLICK_DRAG_PX = 8;

/**
 * Returns event handler props for a modal/pop-up backdrop element so that
 * `onClose` is ONLY triggered by a deliberate click directly on the backdrop
 * (pointer press AND release both directly on the backdrop, with minimal
 * drag movement).
 *
 * Clicking inside a pop-up window (for example, highlighting/selecting a value
 * in an input box), dragging the cursor outside the window onto the backdrop,
 * and releasing will NOT close the pop-up.
 */
export function backdropDismissProps(onClose: () => void, enabled = true) {
  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      const isDirectPrimary =
        e.target === e.currentTarget && (e.pointerType !== 'mouse' || e.button === 0);
      backdropPointerStates.set(e.currentTarget, {
        startedOnBackdrop: isDirectPrimary,
        endedOnBackdrop: false,
        startX: e.clientX,
        startY: e.clientY,
      });
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const state = backdropPointerStates.get(e.currentTarget);
      if (!state) return;
      state.endedOnBackdrop = e.target === e.currentTarget;
    },
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => {
      backdropPointerStates.delete(e.currentTarget);
    },
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      const state = backdropPointerStates.get(e.currentTarget);
      backdropPointerStates.delete(e.currentTarget);
      if (!enabled || !state) return;
      if (!state.startedOnBackdrop || !state.endedOnBackdrop) return;
      if (e.target !== e.currentTarget) return;
      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;
      if (Math.hypot(dx, dy) > MAX_DELIBERATE_CLICK_DRAG_PX) return;
      onClose();
    },
  };
}
