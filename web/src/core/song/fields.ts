/* The one description of what a song holds (docs/redesign/07, "One table
   describes the song"). The reader, the stored form and the share string all
   take their defaults, limits and field numbers from here.

   Rules (DEC-018): a field is only ever added; its default is what the song
   did before the field existed and never changes; a field number is never
   reused. */
import { SCALES } from '../theory';
import { MAX_BPM, MAX_DB, MAX_SWING, MAX_TITLE, MIN_BPM, MIN_DB } from './types';

export type FieldKind =
  /** Whole number. */
  | 'int'
  /** 0 to 1 (or another range) in thousandths. */
  | 'milli'
  /** dB in tenths. */
  | 'tenth'
  | 'bool'
  | 'text'
  /** A scale id. */
  | 'scale';

export interface ScalarField {
  key: string;
  /** Number in the share string; 0 = not shared. */
  no: number;
  kind: FieldKind;
  /** Value when missing. Never changes once shipped. */
  def: number | string | boolean;
  min?: number;
  max?: number;
  /** Wraps around instead of stopping at the ends (key: 12). */
  wrap?: number;
  maxLen?: number;
  /** Left out of the song in memory when missing, as it is today (meter, master, title). */
  optional?: boolean;
}

/** The starter song's chords, one per beat of 4/4. A song with another meter gets them stretched or cut (fitProgression). */
export const DEFAULT_PROG: readonly number[] = [0, 0, 5, 6];

export const SONG_FIELDS: readonly ScalarField[] = [
  { key: 'title', no: 1, kind: 'text', def: '', maxLen: MAX_TITLE, optional: true },
  { key: 'bpm', no: 2, kind: 'int', def: 120, min: MIN_BPM, max: MAX_BPM },
  { key: 'swing', no: 3, kind: 'milli', def: 0, min: 0, max: MAX_SWING },
  { key: 'key', no: 4, kind: 'int', def: 9, wrap: 12 },
  { key: 'scale', no: 5, kind: 'scale', def: 'minor' },
  { key: 'master', no: 10, kind: 'tenth', def: 0, min: MIN_DB, max: MAX_DB, optional: true },
  { key: 'guide', no: 0, kind: 'bool', def: true },
  { key: 'style', no: 17, kind: 'text', def: '', maxLen: 32, optional: true },
];

/** Song fields that are not plain values, with their share numbers. */
export const SONG_NO = {
  meterBeats: 6,
  meterUnit: 7,
  prog: 8,
  stepsPerBar: 9,
  length: 11,
  fx: 12,
  barFx: 13,
  patterns: 14,
  tracks: 15,
  sections: 16,
} as const;

/** Keys a song may hold besides the fields above. Anything else is kept as it is (rule R7). */
export const SONG_OTHER_KEYS = ['v', 'meter', 'prog', 'stepsPerBar', 'length', 'tracks', 'mySounds', 'fx', 'barFx', 'sections'] as const;

export const TRACK_FIELDS: readonly ScalarField[] = [
  { key: 'vol', no: 4, kind: 'tenth', def: 0, min: MIN_DB, max: MAX_DB },
  { key: 'mute', no: 5, kind: 'bool', def: false },
  { key: 'solo', no: 6, kind: 'bool', def: false },
];

export const TRACK_NO = {
  type: 1,
  // 2 is kept free.
  sound: 3,
  fx: 7,
  blocks: 8,
  /** Drums: the rows shown, as drum row numbers. */
  rows: 9,
} as const;

export const TRACK_OTHER_KEYS = ['id', 'type', 'soundName', 'from', 'sound', 'blocks', 'fx', 'rows'] as const;

export const BLOCK_KEYS = ['id', 'start', 'bars', 'on', 'grid', 'pattern', 'fx', 'code'] as const;

export const EFFECT_FIELDS: readonly ScalarField[] = [
  { key: 'amount', no: 2, kind: 'milli', def: 0, min: 0, max: 1 },
  { key: 'extra', no: 3, kind: 'milli', def: 0, min: 0, max: 1, optional: true },
  { key: 'speed', no: 9, kind: 'milli', def: 0, min: 0, max: 1, optional: true },
];

export const EFFECT_NO = { type: 1, spanFrom: 4, spanLength: 5, bar: 6, to: 7, move: 8, speed: 9 } as const;

export const EFFECT_KEYS = ['id', 'type', 'amount', 'extra', 'span', 'bar', 'to', 'move', 'speed'] as const;

/** Sound settings are 0 to 1 in thousandths; drawn harmonics are at most this many. */
export const MAX_PARTIALS = 32;

/** Rounds a value onto the grid its kind uses: whole numbers, thousandths, or tenths. */
export function onGrid(kind: FieldKind, v: number): number {
  if (kind === 'int') return Math.round(v);
  if (kind === 'milli') return Math.round(v * 1000) / 1000;
  if (kind === 'tenth') return Math.round(v * 10) / 10;
  return v;
}

/** Thousandths, for sound settings and effect amounts. */
export function milli(v: number): number {
  return Math.round(v * 1000) / 1000;
}

export function tenth(v: number): number {
  return Math.round(v * 10) / 10;
}

export type Repaired<T> = { value: T; changed: boolean };

/** Reads one plain value: missing gives the default (no notice); a bad or out-of-range value is repaired and reported. */
export function readScalar(f: ScalarField, raw: unknown): Repaired<number | string | boolean> {
  if (raw === undefined) return { value: f.def, changed: false };
  switch (f.kind) {
    case 'bool':
      return typeof raw === 'boolean' ? { value: raw, changed: false } : { value: f.def, changed: true };
    case 'text': {
      if (typeof raw !== 'string') return { value: f.def, changed: true };
      // Line breaks and control characters are removed; a title is one line of plain text.
      // eslint-disable-next-line no-control-regex
      let v = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
      const max = f.maxLen ?? Infinity;
      if ([...v].length > max) v = [...v].slice(0, max).join('').trim();
      return { value: v, changed: v !== raw };
    }
    case 'scale':
      return typeof raw === 'string' && raw in SCALES ? { value: raw, changed: false } : { value: f.def, changed: true };
    default: {
      if (typeof raw !== 'number' || !Number.isFinite(raw)) return { value: f.def, changed: true };
      let v = onGrid(f.kind, raw);
      if (f.wrap) v = ((v % f.wrap) + f.wrap) % f.wrap;
      let changed = v !== onGrid(f.kind, raw);
      if (f.min !== undefined && v < f.min) { v = f.min; changed = true; }
      if (f.max !== undefined && v > f.max) { v = f.max; changed = true; }
      return { value: v, changed };
    }
  }
}
