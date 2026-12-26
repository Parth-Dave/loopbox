/* Time signature (meter): how many beats a bar has, and which note is one beat.
   4/4 is four quarter notes; 3/4 three; 6/8 six eighth notes.

   Rules (TASK-006, docs/redesign/02-song-model.md):
   - A song chooses its meter when it is started. Songs saved before meters
     existed have no `meter` field and are 4/4, so nothing is ever retimed.
   - The song has one chord per beat, so `prog` is as long as the bar has beats.
   - Tempo counts quarter notes per minute, whatever the beat note is.
   - A bar is divided into steps. The steps on offer are those that give a whole
     number of steps per beat, from 2 to 8 steps per quarter note. */

export interface Meter {
  /** Beats in a bar (the top number). */
  beats: number;
  /** The note that counts as one beat: 2 half, 4 quarter, 8 eighth, 16 sixteenth (the bottom number). */
  unit: number;
}

export const DEFAULT_METER: Meter = { beats: 4, unit: 4 };
export const METER_UNITS = [2, 4, 8, 16] as const;
export const MAX_BEATS = 15;
/** Offered first when starting a song. */
export const COMMON_METERS: readonly Meter[] = [
  { beats: 4, unit: 4 }, { beats: 3, unit: 4 }, { beats: 6, unit: 8 }, { beats: 2, unit: 4 },
  { beats: 5, unit: 4 }, { beats: 7, unit: 8 }, { beats: 12, unit: 8 },
];

/** Tone.js counts 192 ticks to a quarter note. */
export const TICKS_PER_QUARTER = 192;
/** Steps per quarter note that a bar may be divided into: eighths, triplet eighths, sixteenths, triplet sixteenths, thirty-seconds. */
const PER_QUARTER = [2, 3, 4, 6, 8] as const;

export function meterOf(song: { meter?: Meter }): Meter {
  return song.meter ?? DEFAULT_METER;
}

export function validMeter(m: unknown): m is Meter {
  if (!m || typeof m !== 'object') return false;
  const x = m as Meter;
  return Number.isInteger(x.beats) && x.beats >= 1 && x.beats <= MAX_BEATS && (METER_UNITS as readonly number[]).includes(x.unit);
}

export function meterLabel(m: Meter): string {
  return `${m.beats}/${m.unit}`;
}

export function sameMeter(a: Meter, b: Meter): boolean {
  return a.beats === b.beats && a.unit === b.unit;
}

/** Length of one bar in quarter notes. */
export function quartersPerBar(m: Meter): number {
  return (m.beats * 4) / m.unit;
}

/** Length of one bar in Tone.js ticks. */
export function barTicks(m: Meter): number {
  return Math.round(quartersPerBar(m) * TICKS_PER_QUARTER);
}

/** The ways a bar can be divided into steps in this meter, fewest first. Each gives whole steps per beat and whole ticks per step. */
export function gridsFor(m: Meter): number[] {
  const out: number[] = [];
  for (const q of PER_QUARTER) {
    const steps = quartersPerBar(m) * q;
    if (Number.isInteger(steps) && steps % m.beats === 0 && !out.includes(steps)) out.push(steps);
  }
  return out;
}

/** Sixteenth-note steps: the usual choice for a new block. */
export function defaultGrid(m: Meter): number {
  return quartersPerBar(m) * 4;
}

export function isGridFor(m: Meter, grid: number): boolean {
  return gridsFor(m).includes(grid);
}

/** Steps per quarter note at this grid: 4 means sixteenths, 2 eighths, 3 or 6 triplets. */
export function stepsPerQuarter(m: Meter, grid: number): number {
  return grid / quartersPerBar(m);
}

export function isTripletGrid(meter: Meter, grid: number): boolean {
  return [3, 6].includes(stepsPerQuarter(meter, grid));
}

/** The length of a step at this grid, independent of which note counts as a beat. */
export function noteValue(meter: Meter, grid: number): string {
  const q = stepsPerQuarter(meter, grid);
  return isTripletGrid(meter, grid) ? '1/' + q * 8 / 3 + ' trip' : '1/' + q * 4;
}

/** A chord progression stretched or cut to one chord per beat, repeating from the start. */
export function fitProgression(prog: readonly number[], beats: number): number[] {
  const src = prog.length ? prog : [0];
  return Array.from({ length: beats }, (_, i) => src[i % src.length]!);
}
