/* What the parts that play a song through Strudel agree on.

   A song becomes a Strudel program (core/strudel/write.ts). One cycle is one bar. Instruments and
   effects each say how they are written (InstrumentDef.strudel, EffectDef.strudel); the writer puts
   the pieces together; platform/strudel reads the text into patterns and plays them. */
import type { EffectUse } from '../song/types';

/** loopbox: played here, with the Loopbox pack. strudel: plain Strudel, for "Open in Strudel". */
export type Target = 'loopbox' | 'strudel';

/** Strudel calls put after a pattern, dot first: ".lpf(800).lpq(4)". Empty: nothing to add. */
export type Chain = string;

export interface CodeContext {
  target: Target;
  bpm: number;
  /** Quarter notes in a bar (one cycle). */
  quarters: number;
  /** Seconds in a bar. */
  barSeconds: number;
}

/** How one sound is written: `s("sawtooth").lpf(800)`. */
export interface SoundCode {
  /** Strudel sound name, such as "sawtooth", "loopbox_piano" or "kick". */
  s: string;
  /** Drums: the bank the name is in ("loopbox", "RolandTR909"). */
  bank?: string;
  chain: Chain;
  /** Notes: how long a note with no length of its own is held, in quarter notes. */
  hold?: number;
  /** Notes: seconds to slide from one held note into the next one it touches. */
  glide?: number;
}

/** Where an effect is heard. */
export interface EffectContext extends CodeContext {
  /** The part of the effect's whole run this stretch covers, 0 to 1, and its length in bars.
      An effect that changes over time goes from `from` to `to` in `bars` cycles. */
  from: number;
  to: number;
  bars: number;
  /** Steps in a bar of the loop it is on. */
  grid: number;
  drums: boolean;
}

/** How one effect is written. */
export interface EffectCode {
  /** loop: on the loop itself, before it is placed in the song (notes and pattern tricks).
      sound: on the placed loop, for what the sound goes through. */
  stage: 'loop' | 'sound';
  /** Lower is written first. */
  order: number;
  /** It moves over its run (Sweep, Rise, Swell, Stop). The writer cuts the instrument at the run's
      edges, so `from`, `to` and `bars` always describe a whole stretch. */
  overTime?: boolean;
  chain?(use: EffectUse, ctx: EffectContext): Chain;
  /** A line of its own beside the instruments, such as Rise's rushing noise: a whole pattern, `ctx.bars` cycles long. */
  line?(use: EffectUse, ctx: EffectContext): string;
  /** Pump on Kick: the kicks in this stretch push the instrument down by `depth` and let it back in `seconds`. */
  duck?(use: EffectUse, ctx: EffectContext): { depth: number; seconds: number } | null;
}

/** One named loop: `const bassA = n("0 ~ 3 ~")`. */
export interface ProgramLoop {
  name: string;
  /** The pattern, exactly as it stands in the text at `at`. */
  code: string;
  at: number;
  trackId: string;
  /** Every block that plays it. */
  blockIds: string[];
  /** Typed by the user (Block.code). */
  own: boolean;
}

/** One `$:` line. */
export interface ProgramLine {
  /** Missing: a line of its own, such as Rise's noise. */
  trackId?: string;
  /** Its own echo, room and level meter, from 1. */
  orbit: number;
  /** The pattern without orbit and loudness, exactly as it stands in the text at `at`. The engine adds those two itself. */
  code: string;
  at: number;
  /** Loudness in dB, from the instrument's slider. */
  volume: number;
  /** Written `_$:` and not played: muted, or another instrument is on solo. */
  muted: boolean;
}

export interface Program {
  /** Bars a minute. */
  cpm: number;
  /** Bars before it starts again. */
  bars: number;
  /** A loop may use the ones before it. */
  loops: ProgramLoop[];
  lines: ProgramLine[];
  /** The whole program as shown in the Code view. */
  text: string;
}

/** Something wrong in code, with where it is (characters from the start of that code). */
export interface CodeProblem {
  message: string;
  from: number;
  to: number;
}

/** A stretch of code that is being heard now. `piece` is a loop's name, or "$" and the line's number from 0. */
export interface CodeMark {
  piece: string;
  from: number;
  to: number;
}
