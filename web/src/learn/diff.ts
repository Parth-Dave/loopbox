/* "Where it's off" (docs/redesign/20, section 4): after a wrong Check on a copy question, the first
   place the learner's grid differs from the clip, said in one line. */
import { instrument } from '../core/audio/instruments';
import { blockAt, gridOf, trackById } from '../core/song/actions';
import { gridRows, laneOf } from '../core/song/beside';
import type { Song } from '../core/song/types';
import type { Part } from './course/types';

export interface Difference {
  track: string;
  /** The row and the column on screen (counted from the part's first bar) to mark in the learner's grid. */
  row: string | number;
  col: number;
  words: string;
}

function on(s: Song, trackId: string, row: string | number, bar: number, step: number): boolean {
  const t = trackById(s, trackId);
  const b = t && blockAt(t, bar);
  if (!b) return false;
  return !!laneOf(b.pattern, row)?.[(bar - b.start) * gridOf(s, b) + step];
}

/** "beat 2", or "the "and" after beat 2" and so on, for a step of a bar. */
export function placeWords(step: number, perBeat: number): string {
  const beat = Math.floor(step / perBeat) + 1;
  const sub = step % perBeat;
  if (!sub) return `beat ${beat}`;
  if (perBeat === 2 || (perBeat === 4 && sub === 2)) return `the "and" after beat ${beat}`;
  return `just after beat ${beat}`;
}

export function firstDifference(made: Song, correct: Song, parts: Part[]): Difference | null {
  const p = parts.find((x): x is Extract<Part, { part: 'grid' }> => x.part === 'grid');
  if (!p) return null;
  const track = trackById(correct, p.track);
  const mine = trackById(made, p.track);
  if (!track || !mine) return null;
  const def = instrument(track.type);
  const first = p.bar ?? 0;
  const bars = Math.max(1, Math.min(p.bars ?? 1, correct.length - first));
  const block = blockAt(track, first);
  const grid = block ? gridOf(correct, block) : correct.stepsPerBar;
  const perBeat = Math.max(1, grid / (correct.meter?.beats ?? 4));
  const rows = gridRows(correct, track);
  const name = (row: string | number): string => {
    if (def.kind !== 'drum') return 'note';
    const label = String(rows.find((r) => r.key === row)?.label ?? row);
    return label === 'Hat' ? 'hi-hat' : label.toLowerCase();
  };
  for (let c = 0; c < bars * grid; c++) {
    const bar = first + Math.floor(c / grid);
    const step = c % grid;
    const where = `${placeWords(step, perBeat)}${bars > 1 ? ` of bar ${bar + 1}` : ''}`;
    for (const r of rows) {
      const have = on(made, p.track, r.key, bar, step);
      const want = on(correct, p.track, r.key, bar, step);
      if (have === want) continue;
      if (have) {
        // An extra hit next to a missing one is the same hit, early or late.
        const late = step > 0 && on(correct, p.track, r.key, bar, step - 1) && !on(made, p.track, r.key, bar, step - 1);
        const early = step + 1 < grid && on(correct, p.track, r.key, bar, step + 1) && !on(made, p.track, r.key, bar, step + 1);
        if (def.kind !== 'drum') {
          const right = rows.find((x) => on(correct, p.track, x.key, bar, step));
          if (right) {
            const higher = Number(r.key) > Number(right.key);
            return { track: p.track, row: r.key, col: c, words: `Your note on ${where} is too ${higher ? 'high' : 'low'}. Listen to whether the clip goes up or down there.` };
          }
        }
        if (late || early) return { track: p.track, row: r.key, col: c, words: `Your ${name(r.key)} is one step ${late ? 'late' : 'early'}, on ${where}.` };
        return { track: p.track, row: r.key, col: c, words: `The clip has no ${name(r.key)} on ${where}.` };
      }
      if (def.kind !== 'drum' && rows.some((x) => on(made, p.track, x.key, bar, step))) continue;
      if (step + 1 < grid && on(made, p.track, r.key, bar, step + 1) && !on(correct, p.track, r.key, bar, step + 1)) {
        return { track: p.track, row: r.key, col: c + 1, words: `Your ${name(r.key)} is one step late: the clip has it on ${where}.` };
      }
      return { track: p.track, row: r.key, col: c, words: `The clip has a ${name(r.key)} on ${where} that yours doesn't. The striped square is where it goes.` };
    }
  }
  return null;
}
