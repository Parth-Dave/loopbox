/* Small songs for lessons, made of the same tracks, blocks and patterns as a Studio song, so the
   Studio's engine plays them and the Studio's grid and lane draw them. Plus the reading and
   writing helpers that lesson goals and questions use (all through core song functions). */
import { firstPresetName, instrument, presetSound } from '../../core/audio/instruments';
import { isOnset } from '../../core/notes';
import { isDrumPattern, type DrumPattern, type NotePattern, type Pattern } from '../../core/patterns';
import { blockAt, gridOf, setStep, trackById } from '../../core/song/actions';
import { DEFAULT_METER, type Meter } from '../../core/song/meter';
import { SONG_VERSION, type Block, type Song, type Track } from '../../core/song/types';
import { chordAt, mod12, ROWS, rowNotes, type ScaleId } from '../../core/theory';
import type { Goal, Rng } from './types';

/** The drums a lesson shows: the three taught first, top to bottom as the Studio draws them. */
export const KIT = ['hat', 'snare', 'kick'];

/** Lesson track ids, by instrument. The Chords instrument's type is `pad`. */
export const T = { drums: 'drums', bass: 'bass', lead: 'lead', chords: 'chords' } as const;
const TYPE: Record<string, string> = { drums: 'drums', bass: 'bass', lead: 'lead', chords: 'pad' };

export interface PartSpec {
  id: keyof typeof T;
  /** One pattern per bar, each its own block (an empty bar has null)… */
  bars?: (Pattern | null)[];
  /** …or one pattern for a block over every bar. */
  block?: Pattern;
  rows?: string[];
}

export interface SongSpec {
  bpm?: number;
  key?: number;
  scale?: ScaleId;
  /** One scale degree per beat. */
  prog?: number[];
  meter?: Meter;
  /** Steps in a bar. Lessons before "Splitting the beat" use one step per beat. */
  grid?: number;
  bars?: number;
  guide?: boolean;
  title?: string;
}

let made = 0;
const blockId = (): string => 'lb' + (made++).toString(36);

function track(spec: PartSpec, bars: number): Track {
  const type = TYPE[spec.id]!;
  const def = instrument(type);
  const name = firstPresetName(def);
  const blocks: Block[] = spec.bars
    ? spec.bars.flatMap((pattern, start) => (pattern ? [{ id: blockId(), start, bars: 1, on: true, pattern }] : []))
    : spec.block
      ? [{ id: blockId(), start: 0, bars, on: true, pattern: spec.block }]
      : [];
  const t: Track = { id: spec.id, type, soundName: name, from: name, sound: presetSound(def, name), vol: 0, mute: false, solo: false, blocks };
  if (def.kind === 'drum') t.rows = spec.rows ?? KIT;
  return t;
}

export function song(spec: SongSpec, parts: PartSpec[]): Song {
  const meter = spec.meter ?? DEFAULT_METER;
  const grid = spec.grid ?? meter.beats;
  const bars = spec.bars ?? Math.max(1, ...parts.map((p) => p.bars?.length ?? 1));
  const s: Song = {
    v: SONG_VERSION,
    bpm: spec.bpm ?? 100,
    swing: 0,
    key: spec.key ?? 0,
    scale: spec.scale ?? 'major',
    prog: spec.prog ?? new Array<number>(meter.beats).fill(0),
    guide: spec.guide ?? false,
    stepsPerBar: grid,
    length: bars,
    tracks: parts.map((p) => track(p, bars)),
    mySounds: {},
  };
  if (meter.beats !== 4 || meter.unit !== 4) s.meter = { ...meter };
  if (spec.title) s.title = spec.title;
  return s;
}

/* ---------- patterns ---------- */

/** Drum hits by row, as step lists, over `steps` steps. Every row the lesson shows gets a lane. */
export function beat(steps: number, hits: Partial<Record<string, number[]>>, rows: string[] = KIT): DrumPattern {
  const p: DrumPattern = {};
  for (const r of new Set([...rows, ...Object.keys(hits)])) {
    const lane = new Array<number>(steps).fill(0);
    for (const s of hits[r] ?? []) if (s >= 0 && s < steps) lane[s] = 1;
    p[r] = lane;
  }
  return p;
}

/** Notes by step: a row (scale degree, 0 at the bottom), several rows, or null for a rest.
    `every` spaces them: 1 puts one on every step, 2 on every other step. */
export function tune(steps: number, at: (number | number[] | null)[], every = 1): NotePattern {
  const p: NotePattern = Array.from({ length: ROWS }, () => new Array<number>(steps).fill(0));
  at.forEach((v, i) => {
    const s = i * every;
    if (v === null || s >= steps) return;
    for (const r of Array.isArray(v) ? v : [v]) if (r >= 0 && r < ROWS) p[r]![s] = 1;
  });
  return p;
}

/** The rows of the grid (0 at the bottom) that play a chord's notes, for a note instrument. */
export function chordRows(type: string, key: number, scale: ScaleId, degree: number): number[] {
  const def = instrument(type);
  const base = def.kind === 'notes' ? def.base : 48;
  const pcs = chordAt(degree, key, scale).pcs;
  const notes = rowNotes(base, key, scale);
  const out: number[] = [];
  for (let d = 0; d < ROWS - 1; d++) if (pcs.includes(mod12(notes[d]!))) out.push(d);
  return out;
}

/** The root's row of a chord in the lower octave. */
export function rootRow(degree: number): number {
  return ((degree % 7) + 7) % 7;
}

/* ---------- reading a lesson song ---------- */

export function blockFor(s: Song, trackId: string, bar = 0): Block | undefined {
  const t = trackById(s, trackId);
  return t && blockAt(t, bar);
}

/** Where the steps of `bar` begin inside its block, and how many there are. */
function barSteps(s: Song, b: Block, bar: number): { at: number; grid: number } {
  const grid = gridOf(s, b);
  return { at: (bar - b.start) * grid, grid };
}

/** The steps of a bar (counted from the bar's start) where a drum row or a note row plays. */
export function hitsOf(s: Song, trackId: string, row: string | number, bar = 0): number[] {
  const b = blockFor(s, trackId, bar);
  if (!b) return [];
  const { at, grid } = barSteps(s, b, bar);
  const lane = isDrumPattern(b.pattern) ? b.pattern[String(row)] : b.pattern[Number(row)];
  const out: number[] = [];
  for (let i = 0; i < grid; i++) if (isOnset(lane?.[at + i])) out.push(i);
  return out;
}

/** The rows playing at one step of a bar, lowest first. */
export function rowsAt(s: Song, trackId: string, step: number, bar = 0): number[] {
  const b = blockFor(s, trackId, bar);
  if (!b || isDrumPattern(b.pattern)) return [];
  const { at } = barSteps(s, b, bar);
  const out: number[] = [];
  b.pattern.forEach((lane, r) => isOnset(lane[at + step]) && out.push(r));
  return out;
}

/** The pitch classes playing at one step of a bar. */
export function pcsAt(s: Song, trackId: string, step: number, bar = 0): number[] {
  const t = trackById(s, trackId);
  const def = t && instrument(t.type);
  if (!def || def.kind !== 'notes') return [];
  const notes = rowNotes(def.base, s.key, s.scale);
  return [...new Set(rowsAt(s, trackId, step, bar).map((r) => mod12(notes[r]!)))];
}

/** The pitch class a row of a notes track plays. */
export function pcOfRow(s: Song, trackId: string, row: number): number {
  const t = trackById(s, trackId);
  const def = t && instrument(t.type);
  if (!def || def.kind !== 'notes') return -1;
  return mod12(rowNotes(def.base, s.key, s.scale)[row]!);
}

/** A bar's pattern as text, to compare two bars. */
export function barText(s: Song, trackId: string, bar: number): string {
  const b = blockFor(s, trackId, bar);
  if (!b) return '';
  const { at, grid } = barSteps(s, b, bar);
  const lanes = isDrumPattern(b.pattern) ? Object.keys(b.pattern).sort().map((k) => (b.pattern as DrumPattern)[k]!) : b.pattern;
  return lanes.map((l) => l.slice(at, at + grid).map((v) => (v ? 1 : 0)).join('')).join('|');
}

/** Total hits in a bar. */
export function countIn(s: Song, trackId: string, bar = 0): number {
  const block = blockFor(s, trackId, bar);
  if (!block) return 0;
  const { at, grid } = barSteps(s, block, bar);
  return Object.values(block.pattern).reduce((sum, lane) => sum + lane.slice(at, at + grid).filter(isOnset).length, 0);
}

/** Turns one step of a bar on or off, through the same core function the Studio's grid uses. */
export function setHit(s: Song, trackId: string, row: string | number, step: number, on: boolean, bar = 0): Song {
  const b = blockFor(s, trackId, bar);
  if (!b) return s;
  const { at } = barSteps(s, b, bar);
  return setStep(s, trackId, b.id, row, at + step, on);
}

/* ---------- goals ---------- */

/** A drum or note row that plays on exactly these steps of a bar. */
export function rowGoal(text: string, trackId: string, row: string | number, want: number[], bar = 0): Goal {
  return {
    text,
    met: (s) => hitsOf(s, trackId, row, bar).join() === want.join(),
    fix: (s) => {
      const have = hitsOf(s, trackId, row, bar);
      const missing = want.find((x) => !have.includes(x));
      if (missing !== undefined) return setHit(s, trackId, row, missing, true, bar);
      const extra = have.find((x) => !want.includes(x));
      return extra === undefined ? s : setHit(s, trackId, row, extra, false, bar);
    },
  };
}

/** A note instrument plays these rows (or a rest) on each step of a bar, and nothing else. */
export function tuneGoal(text: string, trackId: string, want: (number | null)[], bar = 0): Goal {
  const ok = (s: Song, i: number): boolean => rowsAt(s, trackId, i, bar).join() === (want[i] === null ? '' : String(want[i]));
  return {
    text,
    met: (s) => want.every((_, i) => ok(s, i)),
    fix: (s) => {
      const i = want.findIndex((_, j) => !ok(s, j));
      if (i < 0) return s;
      let next = s;
      for (const r of rowsAt(s, trackId, i, bar)) if (r !== want[i]) next = setHit(next, trackId, r, i, false, bar);
      const w = want[i];
      return w === null || w === undefined ? next : setHit(next, trackId, w, i, true, bar);
    },
  };
}

/** The notes at one step are exactly the chord on that beat of the song's progression. */
export function chordGoal(text: string, trackId: string, step: number, degree: number, bar = 0): Goal {
  return {
    text,
    met: (s) => {
      const want = chordAt(degree, s.key, s.scale).pcs;
      const have = pcsAt(s, trackId, step, bar);
      return have.length === 3 && want.every((p) => have.includes(p));
    },
    fix: (s) => {
      const t = trackById(s, trackId)!;
      const rows = chordRows(t.type, s.key, s.scale, degree).slice(0, 3);
      const have = rowsAt(s, trackId, step, bar);
      const add = rows.find((r) => !have.includes(r));
      if (add !== undefined) return setHit(s, trackId, add, step, true, bar);
      const extra = have.find((r) => !rows.includes(r));
      return extra === undefined ? s : setHit(s, trackId, extra, step, false, bar);
    },
  };
}

/** A goal that is any test of the song, with its own Show me. */
export function goal(text: string, met: (s: Song) => boolean, fix: (s: Song) => Song): Goal {
  return { text, met, fix };
}

/* ---------- random choices ---------- */

export function pick<T>(rng: Rng, a: readonly T[]): T {
  return a[Math.floor(rng() * a.length) % a.length]!;
}

export function shuffle<T>(rng: Rng, a: readonly T[]): T[] {
  const out = a.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function between(rng: Rng, lo: number, hi: number): number {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

/** A repeatable random sequence, so a lesson's check is the same each visit until "Try a new one". */
export function seeded(seed: number): Rng {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

/** Steps as beat words: [0, 2] → "1 and 3". */
export function beatWords(steps: number[], per = 1): string {
  const n = steps.map((s) => String(s / per + 1));
  return n.length <= 1 ? (n[0] ?? 'no beat') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}
