/* Pure helpers for the whole-song Code view: loop rows, arrangement labels, and the
   plain-Strudel share link. Nothing here touches the DOM or Svelte state. */
import type { Program } from '../../core/strudel';

/** One editable `const name = ...` loop in the song program. */
export interface LoopRow {
  name: string;
  trackId: string;
  blockIds: string[];
  own: boolean;
  code: string;
}

/** The program's loops as editable rows, one per named loop. */
export function loopRows(program: Program): LoopRow[] {
  return program.loops.map((loop) => ({
    name: loop.name,
    trackId: loop.trackId,
    blockIds: [...loop.blockIds],
    own: loop.own,
    code: loop.code,
  }));
}

/** Apply edited loop code to every block that plays the loop. */
export function applyLoopCode(
  trackLoop: { trackId: string; blockIds: string[] },
  code: string,
  apply: (trackId: string, blockId: string, code: string) => void,
): void {
  for (const blockId of trackLoop.blockIds) apply(trackLoop.trackId, blockId, code);
}

/** Textarea row count for a loop: compact for one-liners, capped so tall code stays usable. */
export function rowDraftLines(code: string): number {
  const lines = code.split('\n').length;
  const wrapped = Math.ceil(code.length / 64);
  return Math.max(1, Math.min(6, Math.max(lines, wrapped)));
}

/** The `$:` or `_$:` prefix for an arrangement line. */
export function lineLabel(line: { muted: boolean }): string {
  return line.muted ? '_$:' : '$:';
}

/**
 * Link to open the same program in plain Strudel at strudel.cc.
 * Official format: `https://strudel.cc/#` + encodeURIComponent(base64(utf8(code))).
 */
export function strudelUrl(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return 'https://strudel.cc/#' + encodeURIComponent(btoa(binary));
}
