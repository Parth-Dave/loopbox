/* One place that understands tap, hold, hold-and-drag, flick up and right-click.
   Use it as a Svelte action:  <button use:gestures={{ onTap, onHold }}>
   Every gesture also needs a visible button or key somewhere; this file only
   recognises the movement. Thresholds live in motion.ts. */
import { FLICK_MS, FLICK_PX, HOLD_DRAG_PX, HOLD_MS, HOLD_SLOP_PX, MOUSE_DRAG_PX, MOVE_PX, buzz } from './motion';

export interface DragInfo {
  /** Pointer position on screen. */
  x: number;
  y: number;
  /** Distance moved since the press began. */
  dx: number;
  dy: number;
  /** Alt (Option) is held: a drag that copies moves instead. */
  alt?: boolean;
}

export interface GestureHandlers {
  /** A quick press and release. Also fired for Enter or Space on the focused element. */
  onTap?(): void;
  /** The finger rested for HOLD_MS without moving. When the element can also be dragged,
      this waits for the finger to lift, so that hold-then-drag stays possible. */
  onHold?(): void;
  /** The hold was recognised (the element should look lifted) and, later, it ended. */
  onHoldStart?(): void;
  onHoldEnd?(): void;
  /** A quick upward stroke. */
  onFlickUp?(): void;
  /** Touch: moved after a hold. Mouse: moved with the button down. */
  onDragStart?(info: DragInfo): void;
  onDragMove?(info: DragInfo): void;
  /** `cancelled` is true when the system took the gesture away. */
  onDragEnd?(info: DragInfo, cancelled: boolean): void;
  /** Right-click with a mouse. */
  onMenu?(info: DragInfo): void;
  /** Touch drags start as soon as the finger moves, with no hold first (for handles and sliders). */
  dragAtOnce?: boolean;
  /** A small handle: it keeps the pointer from the press, so a quick move off it still drags it. */
  grab?: boolean;
}

export function gestures(node: HTMLElement, initial: GestureHandlers) {
  let h = initial;
  let id = -1;
  let x0 = 0;
  let y0 = 0;
  let t0 = 0;
  let pointerType = '';
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  let held = false;
  let dragging = false;
  let moved = false;
  let flicked = false;

  const info = (e: PointerEvent | MouseEvent): DragInfo => ({ x: e.clientX, y: e.clientY, dx: e.clientX - x0, dy: e.clientY - y0, alt: e.altKey });
  const far = (d: DragInfo, px: number): boolean => Math.hypot(d.dx, d.dy) > px;

  /** While a finger rests, before it counts as a hold: the element draws a ring that fills (D5). */
  function holding(on: boolean): void {
    if (on) node.setAttribute('data-holding', '');
    else node.removeAttribute('data-holding');
  }

  function reset(): void {
    clearTimeout(holdTimer);
    holding(false);
    id = -1;
    held = dragging = moved = flicked = false;
  }

  function startDrag(e: PointerEvent): void {
    dragging = true;
    try {
      node.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic events cannot be captured; dragging still works while the pointer stays over the page */
    }
    h.onDragStart?.(info(e));
  }

  function down(e: PointerEvent): void {
    if (e.button !== 0 || id !== -1) return;
    id = e.pointerId;
    x0 = e.clientX;
    y0 = e.clientY;
    t0 = performance.now();
    pointerType = e.pointerType;
    held = dragging = moved = flicked = false;
    // A small handle keeps the pointer, so moving off it before the drag counts still drags it.
    if (h.grab && h.onDragStart) {
      try {
        node.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic events cannot be captured */
      }
    }
    if (pointerType !== 'mouse' && (h.onHold || h.onDragStart)) {
      if (!h.dragAtOnce) holding(true);
      holdTimer = setTimeout(() => {
        holding(false);
        if (id === -1 || moved) return;
        held = true;
        buzz();
        h.onHoldStart?.();
        if (!h.onDragStart) h.onHold?.();
      }, HOLD_MS);
    }
  }

  function move(e: PointerEvent): void {
    if (e.pointerId !== id) return;
    const d = info(e);
    if (dragging) {
      h.onDragMove?.(d);
      return;
    }
    if (pointerType === 'mouse') {
      if (h.onDragStart && far(d, MOUSE_DRAG_PX)) startDrag(e);
      return;
    }
    if (held) {
      if (h.onDragStart && far(d, HOLD_DRAG_PX)) startDrag(e);
      return;
    }
    if (h.dragAtOnce && h.onDragStart && far(d, MOVE_PX)) {
      clearTimeout(holdTimer);
      holding(false);
      startDrag(e);
      return;
    }
    if (far(d, HOLD_SLOP_PX)) {
      moved = true;
      clearTimeout(holdTimer);
      holding(false);
      const quick = performance.now() - t0 < FLICK_MS;
      if (!flicked && quick && d.dy < -FLICK_PX && Math.abs(d.dy) > Math.abs(d.dx) * 1.2) {
        flicked = true;
        h.onFlickUp?.();
      }
    }
  }

  function up(e: PointerEvent): void {
    if (e.pointerId !== id) return;
    const d = info(e);
    const wasDragging = dragging;
    const wasHeld = held;
    const wasMoved = moved;
    reset();
    if (wasHeld) h.onHoldEnd?.();
    if (wasDragging) {
      buzz();
      h.onDragEnd?.(d, false);
    } else if (wasHeld) {
      if (h.onDragStart) h.onHold?.();
      // A hold is handled here too: the click that follows would otherwise land on the sheet
      // or list the hold just opened (the notes sheet's chord strip, Undo under its list).
      handled = e.pointerType === 'touch';
    } else if (!wasMoved && !far(d, MOVE_PX) && h.onTap) {
      h.onTap();
      // The tap is handled here. The browser's click that follows would land on whatever
      // appeared under the finger meanwhile (the peek card's Unmute, say), so it is stopped.
      handled = e.pointerType === 'touch';
    }
  }

  function cancel(e: PointerEvent): void {
    if (e.pointerId !== id) return;
    const d = info(e);
    const wasDragging = dragging;
    const wasHeld = held;
    reset();
    if (wasHeld) h.onHoldEnd?.();
    if (wasDragging) h.onDragEnd?.(d, true);
    // A phone's own long-press can take the finger away after our hold was recognised.
    // The person did hold, so the hold still opens what it opens.
    else if (wasHeld && h.onDragStart) h.onHold?.();
  }

  /** Pointer presses are handled above; a click with no pointer behind it came from the keyboard. */
  function click(e: MouseEvent): void {
    if (e.detail === 0) h.onTap?.();
  }

  function menu(e: MouseEvent): void {
    e.preventDefault(); // also stops the long-press menu on phones
    if (pointerType === 'mouse' || pointerType === '') {
      x0 = e.clientX;
      y0 = e.clientY;
      h.onMenu?.(info(e));
    }
  }

  let handled = false;
  function touchEnd(e: TouchEvent): void {
    if (handled && e.cancelable) e.preventDefault();
    handled = false;
  }

  /** Once a hold has begun, the finger is ours: stop the page from scrolling under it. */
  function touchMove(e: TouchEvent): void {
    if ((held || dragging) && e.cancelable) e.preventDefault();
  }

  node.addEventListener('pointerdown', down);
  node.addEventListener('pointermove', move);
  node.addEventListener('pointerup', up);
  node.addEventListener('pointercancel', cancel);
  node.addEventListener('click', click);
  node.addEventListener('contextmenu', menu);
  node.addEventListener('touchmove', touchMove, { passive: false });
  node.addEventListener('touchend', touchEnd, { passive: false });

  return {
    update(next: GestureHandlers) {
      h = next;
    },
    destroy() {
      reset();
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', cancel);
      node.removeEventListener('click', click);
      node.removeEventListener('contextmenu', menu);
      node.removeEventListener('touchmove', touchMove);
      node.removeEventListener('touchend', touchEnd);
    },
  };
}
