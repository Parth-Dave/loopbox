/* Named Strudel pattern transformations a player can apply to a block's pattern with one tap.
   Pure string builders only (core never imports the sandbox parser or Strudel runtime): every move
   here uses only functions allowed by platform/strudel/code.ts's readPattern whitelist and is
   verified against checkCode and queryArc in tests/unit/strudel-moves.test.ts.

   In Strudel a pattern is a value over time: fast/slow/ply/rev/palindrome change time, late/early/
   swingBy shift placement, euclid/struct/mask/degradeBy shape which events sound, and jux/every
   compose the pattern across stereo and cycles. */

export interface StrudelMove {
  id: string;
  label: string;
  /** Strudel function shown beside the label so players learn the language name. */
  strudel: string;
  group: 'Time' | 'Structure & chance' | 'Stereo & cycles';
  hint: string;
  /** Pure expression wrapper around `base` (already trimmed). */
  wrap: (base: string) => string;
}

export const STRUDEL_MOVES: StrudelMove[] = [
  {
    id: 'fast2',
    label: 'Double',
    strudel: 'fast(2)',
    group: 'Time',
    hint: 'Pattern runs twice as fast inside each cycle — pitch stays the same (fast(2)).',
    wrap: (b) => `${b}.fast(2)`,
  },
  {
    id: 'slow2',
    label: 'Half time',
    strudel: 'slow(2)',
    group: 'Time',
    hint: 'Pattern stretches over two cycles at half speed (slow(2)).',
    wrap: (b) => `${b}.slow(2)`,
  },
  {
    id: 'ply2',
    label: 'Roll',
    strudel: 'ply(2)',
    group: 'Time',
    hint: 'Splits each note or hit into two inside its own time slot (ply(2)).',
    wrap: (b) => `${b}.ply(2)`,
  },
  {
    id: 'rev',
    label: 'Reverse',
    strudel: 'rev',
    group: 'Time',
    hint: 'Events play backwards inside the cycle (rev).',
    wrap: (b) => `${b}.rev()`,
  },
  {
    id: 'palindrome',
    label: 'Mirror',
    strudel: 'palindrome',
    group: 'Time',
    hint: 'Plays forward then backwards like a mirror (palindrome).',
    wrap: (b) => `${b}.palindrome()`,
  },
  {
    id: 'late',
    label: 'Laid back',
    strudel: 'late(0.06)',
    group: 'Time',
    hint: 'Shifts the whole pattern slightly late behind the beat (late(0.06)).',
    wrap: (b) => `${b}.late(0.06)`,
  },
  {
    id: 'early',
    label: 'Pushed',
    strudel: 'early(0.06)',
    group: 'Time',
    hint: 'Shifts the whole pattern slightly ahead of the beat (early(0.06)).',
    wrap: (b) => `${b}.early(0.06)`,
  },
  {
    id: 'swing',
    label: 'Strudel swing',
    strudel: 'swingBy(0.12, 4)',
    group: 'Time',
    hint: 'Delays offbeats for a swung groove (swingBy(0.12, 4)).',
    wrap: (b) => `${b}.swingBy(0.12, 4)`,
  },
  {
    id: 'euclid38',
    label: 'Euclid 3:8',
    strudel: 'euclid(3, 8)',
    group: 'Structure & chance',
    hint: 'Spreads the pattern into 3 evenly spaced hits over 8 steps (euclid(3, 8)).',
    wrap: (b) => `${b}.euclid(3, 8)`,
  },
  {
    id: 'euclid58',
    label: 'Euclid 5:8',
    strudel: 'euclid(5, 8)',
    group: 'Structure & chance',
    hint: 'Spreads the pattern into 5 evenly spaced hits over 8 steps (euclid(5, 8)).',
    wrap: (b) => `${b}.euclid(5, 8)`,
  },
  {
    id: 'struct',
    label: 'Shape',
    strudel: 'struct("x ~ x x ~ x ~ x")',
    group: 'Structure & chance',
    hint: 'Re-places the notes onto an x-and-rest rhythm skeleton (struct).',
    wrap: (b) => `${b}.struct("x ~ x x ~ x ~ x")`,
  },
  {
    id: 'mask',
    label: 'Mask',
    strudel: 'mask("x ~ x ~ x x ~ x")',
    group: 'Structure & chance',
    hint: 'Keeps notes only on the lit slots of an x-and-rest mask (mask).',
    wrap: (b) => `${b}.mask("x ~ x ~ x x ~ x")`,
  },
  {
    id: 'degrade',
    label: 'Chance 75%',
    strudel: 'degradeBy(0.25)',
    group: 'Structure & chance',
    hint: 'Each event has a 75% chance to play — looser, humanised density (degradeBy(0.25)).',
    wrap: (b) => `${b}.degradeBy(0.25)`,
  },
  {
    id: 'jux',
    label: 'Stereo flip',
    strudel: 'jux(rev)',
    group: 'Stereo & cycles',
    hint: 'Plays forward on the left and reversed on the right (jux(rev)).',
    wrap: (b) => `${b}.jux(rev)`,
  },
  {
    id: 'every4rev',
    label: 'Every 4th flips',
    strudel: 'every(4, rev)',
    group: 'Stereo & cycles',
    hint: 'Normal for three cycles, reversed on every fourth (every(4, rev)).',
    wrap: (b) => `${b}.every(4, rev)`,
  },
  {
    id: 'first4rev',
    label: 'First of 4 flips',
    strudel: 'firstOf(4, rev)',
    group: 'Stereo & cycles',
    hint: 'Reverses on the first of every four cycles (firstOf(4, rev)).',
    wrap: (b) => `${b}.firstOf(4, rev)`,
  },
];

export function getStrudelMove(id: string): StrudelMove | undefined {
  return STRUDEL_MOVES.find((m) => m.id === id);
}

/** Applies a named move to a block pattern expression. Unknown ids return the code unchanged. */
export function applyPatternMove(code: string, moveId: string): string {
  const move = getStrudelMove(moveId);
  const base = code.trim();
  if (!move || !base) return code;
  return `(${base})\n  ${move.wrap('').trimStart()}`;
}
