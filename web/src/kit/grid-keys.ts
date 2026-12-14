/* A key press on a step grid, read into what it asks for. The Studio's notes editor and Learn's
   grids read keys the same way; each then does the edit with its own song. */

export type GridKey =
  | { kind: 'digit'; digit: number }
  | { kind: 'move'; by: number }
  | { kind: 'clear' }
  | { kind: 'page'; by: number };

export function keyDigit(code: string): number | undefined {
  const match = /^(?:Digit|Numpad)([0-9])$/.exec(code);
  return match ? Number(match[1]) : undefined;
}

/** Null for a key the grid leaves alone (with Ctrl, Alt or Meta, or in a text field). */
export function gridKey(e: KeyboardEvent, stepsPerBeat: number): GridKey | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const t = e.target as HTMLElement | null;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return null;
  const digit = keyDigit(e.code);
  if (digit !== undefined) return { kind: 'digit', digit };
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') return { kind: 'move', by: (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? stepsPerBeat : 1) };
  if (e.key === 'Backspace' || e.key === 'Delete') return { kind: 'clear' };
  if (e.key === '[' || e.key === ']') return { kind: 'page', by: e.key === ']' ? 1 : -1 };
  return null;
}
