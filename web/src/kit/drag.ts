/* Dragging inside a picture: reports the pointer as 0 to 1 across and up the
   element, so a picture can turn a drag into settings. One drag is one gesture
   (`start` then moves then `end`), so it is one undo step. */
export interface DragHandlers {
  /** Return false to ignore this press (for example, it missed every handle). */
  start?(x: number, y: number, e: PointerEvent): boolean | void;
  move(x: number, y: number, e: PointerEvent): void;
  end?(): void;
}

export function dragXY(node: HTMLElement | SVGElement, handlers: DragHandlers) {
  let h = handlers;
  let active = false;
  const at = (e: PointerEvent): [number, number] => {
    const r = node.getBoundingClientRect();
    const x = (e.clientX - r.left) / Math.max(1, r.width);
    const y = 1 - (e.clientY - r.top) / Math.max(1, r.height);
    return [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))];
  };
  const down = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    const [x, y] = at(e);
    if (h.start?.(x, y, e) === false) return;
    e.preventDefault();
    active = true;
    node.setPointerCapture(e.pointerId);
    h.move(x, y, e);
  };
  const move = (e: PointerEvent): void => {
    if (!active) return;
    const [x, y] = at(e);
    h.move(x, y, e);
  };
  const up = (): void => {
    if (!active) return;
    active = false;
    h.end?.();
  };
  node.addEventListener('pointerdown', down as EventListener);
  node.addEventListener('pointermove', move as EventListener);
  node.addEventListener('pointerup', up);
  node.addEventListener('pointercancel', up);
  return {
    update(next: DragHandlers) {
      h = next;
    },
    destroy() {
      node.removeEventListener('pointerdown', down as EventListener);
      node.removeEventListener('pointermove', move as EventListener);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', up);
    },
  };
}

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, Math.round(v * 1000) / 1000));
