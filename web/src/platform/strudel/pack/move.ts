/* What a note's voice does while it plays. functions.ts writes these into the note, moves.ts carries
   them out on the sound. Lengths are counted in notes ("this note is a quarter of the stretch"), so
   they stay right at any tempo. */
export type Move = Record<string, number>;

type Value = Record<string, any>;

/** Settings of the voice that change its colour with its loudness, and everything heard before them. */
const GRIT = ['coarse', 'crush', 'shape', 'distort'];
const BEFORE = /^(cutoff|resonance|hcutoff|hresonance|bandf|bandq|(lp|hp|bp)(attack|decay|sustain|release|env|rate|sync|depth|depthfrequency|shape|dc|skew)|ftype|fanchor|drive|vowel|coarse|crush|shape|shapevol|distort|distortvol|distorttype)$/;

/** Moves act on the finished sound, after Drive and Crush. A voice has its moves first, so those are put in a stage before them. */
export function grit(v: Value): Value {
  if (!GRIT.some((key) => key in v)) return v;
  const stage: Value = { gain: v.gain ?? 0.8 };
  const rest: Value = {};
  for (const [key, value] of Object.entries(v)) (BEFORE.test(key) ? stage : rest)[key] = value;
  return { ...rest, gain: 1, FX: [...(v.FX ?? []), stage] };
}

/** How far a stopping tape is behind, as a part of the whole stop, at progress p (0 to 1). */
export const tapeLag = (p: number): number => 0.9 * (1 - Math.exp(-0.4 * p ** 3));
