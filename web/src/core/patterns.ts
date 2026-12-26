/* Pattern helpers: empty patterns, "new idea" generators, and variations.
   Ported from the classic app's js/patterns.js. Differences from the original:
   - nothing reads a global song; harmony and the instrument are passed in
   - the random source is passed in, so tests can repeat a result
   - a pattern can be any number of steps (one or more bars, any grid)
   - nothing is changed in place; every function returns a new pattern
   With one 16-step bar and the same random numbers, results match the original. */
import type { DrumInstrument, InstrumentDef, NoteInstrument } from './audio/instruments/types';
import { notesOf, toLane } from './notes';
import {
  BEATS_PER_BAR, DEFAULT_STEPS_PER_BAR, ROWS, chordAt, chordForStep, grooveByName, mod12, rowNotes, type Harmony,
} from './theory';

/** Drums: one on/off lane per drum row id. */
export type DrumPattern = Record<string, number[]>;
/** Notes: one lane per scale row, lowest first. See notes.ts for the cell values. */
export type NotePattern = number[][];
export type Pattern = DrumPattern | NotePattern;

/** Returns a number from 0 (inclusive) to 1 (exclusive), like Math.random. */
export type Rng = () => number;

export interface PatternShape {
  /** Total steps in the pattern. Default: one bar. */
  steps?: number;
  /** Steps in one bar (the song's grid). Default 16. */
  stepsPerBar?: number;
  /** Beats in one bar (the meter's top number). Default 4; ideas use the harmony's chord count when left out. */
  beats?: number;
}
export interface IdeaOptions extends PatternShape {
  rng?: Rng;
  /** Drums: the rows the instrument shows (docs/redesign/12). Default: the classic five. Other rows get no hits. */
  rows?: readonly string[];
  feel?: IdeaFeel;
}

interface Phrasing {
  /** Attacks in sixteenths of a four-beat bar. */
  at: readonly number[];
  length?: number;
  /** Probability of varying a note away from a chord's root. */
  movement?: number;
}

export interface IdeaFeel {
  groove: string;
  bass: Phrasing;
  lead: Phrasing;
  chords: Phrasing;
  /** How far a note can move in Mutate. */
  reach: 1 | 2;
}

interface Shape { steps: number; stepsPerBar: number; stepsPerBeat: number; beats: number; bars: number }

function shapeOf(o: PatternShape = {}): Shape {
  const stepsPerBar = o.stepsPerBar ?? DEFAULT_STEPS_PER_BAR;
  const steps = o.steps ?? stepsPerBar;
  const beats = o.beats ?? BEATS_PER_BAR;
  return { steps, stepsPerBar, stepsPerBeat: stepsPerBar / beats, beats, bars: Math.max(1, Math.ceil(steps / stepsPerBar)) };
}

/** Turns a position written in sixteenths (four to a beat) into the nearest step on this grid, in bar `bar`.
    Returns -1 when the position is past the last beat of the bar (a 4/4 idea in a shorter bar). */
function fit(step16: number, sh: Shape, bar = 0): number {
  const inBar = Math.round((step16 * sh.stepsPerBeat) / 4);
  return inBar >= sh.stepsPerBar ? -1 : bar * sh.stepsPerBar + inBar;
}

function zeros(n: number): number[] {
  return new Array<number>(n).fill(0);
}

export function isDrumPattern(p: Pattern): p is DrumPattern {
  return !Array.isArray(p);
}

export function patternSteps(p: Pattern): number {
  if (Array.isArray(p)) return p[0]?.length ?? 0;
  const first = Object.keys(p)[0];
  return first ? p[first]!.length : 0;
}

export function clonePattern<T extends Pattern>(p: T): T {
  if (Array.isArray(p)) return p.map((lane) => lane.slice()) as T;
  const out: DrumPattern = {};
  for (const k of Object.keys(p)) out[k] = (p as DrumPattern)[k]!.slice();
  return out as T;
}

export function emptyPattern(def: DrumInstrument, steps?: number): DrumPattern;
export function emptyPattern(def: NoteInstrument, steps?: number): NotePattern;
export function emptyPattern(def: InstrumentDef, steps?: number): Pattern;
export function emptyPattern(def: InstrumentDef, steps: number = DEFAULT_STEPS_PER_BAR): Pattern {
  if (def.kind === 'drum') {
    const o: DrumPattern = {};
    for (const r of def.rows) o[r.id] = zeros(steps);
    return o;
  }
  const g: NotePattern = [];
  for (let i = 0; i < ROWS; i++) g.push(zeros(steps));
  return g;
}

/* ---------- drum rows beyond the classic five (docs/redesign/12) ---------- */

const TOMS = ['tomhi', 'tommid', 'tomlo'] as const;
/** When a row is hidden, the shown row that takes its part: the time is kept by ride or shaker without hats,
    the backbeat moves between snare, clap and rim. */
const STAND_IN: Record<string, readonly string[]> = {
  hat: ['hat', 'ride', 'shaker'],
  snare: ['snare', 'clap', 'rim'],
  clap: ['clap', 'snare', 'rim'],
};

/** The rows shown, as a set; the classic five when not given. */
function shownSet(def: DrumInstrument, rows?: readonly string[]): Set<string> {
  return new Set(rows ?? def.rows.map((r) => r.id));
}

/** The lane a part is written to: the row itself when shown, else its stand-in, else none. */
function laneFor(lane: string, shown: Set<string>): string | null {
  if (shown.has(lane)) return lane;
  for (const other of STAND_IN[lane] ?? []) if (shown.has(other)) return other;
  return null;
}

/** An empty pattern with a lane for each of the classic five and each shown row. */
function drumLanes(def: DrumInstrument, steps: number, shown: Set<string>): DrumPattern {
  const p = emptyPattern(def, steps);
  for (const id of shown) if (!p[id]) p[id] = zeros(steps);
  return p;
}

/** Leaves out the lanes past the classic five that have no hits, as saving and sharing do. */
function withoutEmptyExtras(def: DrumInstrument, p: DrumPattern): DrumPattern {
  for (const id of Object.keys(p)) if (!def.rows.some((r) => r.id === id) && p[id]!.every((v) => !v)) delete p[id];
  return p;
}

/** Turns a 16-step groove (lists of steps per drum) into a pattern, repeated in every bar.
    A crash marks only the first bar and toms play only in the last (a fill); rows that are not shown get nothing. */
export function groovePattern(def: DrumInstrument, groove: Record<string, number[]>, shape: PatternShape & { rows?: readonly string[] } = {}): DrumPattern {
  const sh = shapeOf(shape);
  const shown = shownSet(def, shape.rows);
  const p = drumLanes(def, sh.steps, shown);
  for (const [name, list] of Object.entries(groove)) {
    const lane = laneFor(name, shown);
    const a = lane ? p[lane] : undefined;
    if (!a) continue;
    for (let bar = 0; bar < sh.bars; bar++) {
      if (name === 'crash' && bar > 0) continue;
      if ((TOMS as readonly string[]).includes(name) && bar < sh.bars - 1) continue;
      for (const s of list) {
        const at = fit(s, sh, bar);
        if (at >= 0 && at < sh.steps) a[at] = 1;
      }
    }
  }
  return withoutEmptyExtras(def, p);
}

/** The song's chords, one per beat. The top row is left free. */
export function chordPattern(def: NoteInstrument, h: Harmony, shape: PatternShape = {}): NotePattern {
  const sh = shapeOf({ beats: h.prog.length || BEATS_PER_BAR, ...shape });
  const p = emptyPattern(def, sh.steps);
  const notes = rowNotes(def.base, h.key, h.scale);
  for (let bar = 0; bar < sh.bars; bar++) {
    for (let i = 0; i < sh.beats; i++) {
      const at = bar * sh.stepsPerBar + Math.round(i * sh.stepsPerBeat);
      if (at >= sh.steps) continue;
      const pcs = chordAt(h.prog[i % h.prog.length] ?? 0, h.key, h.scale).pcs;
      for (let d = 0; d < ROWS - 1; d++) if (pcs.indexOf(mod12(notes[d]!)) >= 0) p[d]![at] = 1;
    }
  }
  return p;
}

/** A fresh idea for this instrument: a beat, a bassline, a melody, or the song's chords. */
export function genPattern(def: InstrumentDef, h: Harmony, opts: IdeaOptions = {}): Pattern {
  const rng = opts.rng ?? Math.random;
  const sh = shapeOf({ beats: h.prog.length || BEATS_PER_BAR, ...opts });
  if (opts.feel) {
    if (def.kind === 'notes') return phrasedPattern(def, h, opts.feel, sh, rng);
    const groove = grooveByName(opts.feel.groove);
    if (groove) {
      const p = groovePattern(def, groove, { ...sh, rows: opts.rows });
      return rng() < 0.7 ? mutate(def, p, opts) : p;
    }
  }
  const rnd = (p: number): boolean => rng() < p;
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rng() * a.length)]!;

  if (def.kind === 'drum') {
    const shown = shownSet(def, opts.rows);
    const p = drumLanes(def, sh.steps, shown);
    // With the classic five shown every part lands on its own row, as in the classic app.
    const set = (name: string, at: number, v: number): void => {
      const lane = laneFor(name, shown);
      const a = lane ? p[lane] : undefined;
      if (a && at >= 0 && at < sh.steps) a[at] = v;
    };
    // Hats sit on half beats where the grid has them, otherwise on the beat.
    const halfBeat = sh.stepsPerBeat % 2 === 0 ? sh.stepsPerBeat / 2 : sh.stepsPerBeat;
    for (let s = 0; s < sh.steps; s++) {
      const inBar = s % sh.stepsPerBar;
      if (inBar % sh.stepsPerBeat === 0 ? rnd(0.88) : rnd(0.1)) set('kick', s, 1);
      if (inBar % halfBeat === 0 ? rnd(0.8) : rnd(0.25)) set('hat', s, 1);
    }
    const back = pick(['snare', 'clap'] as const);
    for (let bar = 0; bar < sh.bars; bar++) {
      set(back, fit(4, sh, bar), 1);
      set(back, fit(12, sh, bar), 1);
    }
    // An extra snare near the end of the pattern.
    if (rnd(0.4)) set('snare', fit(pick([7, 10, 15] as const), sh, sh.bars - 1), 1);
    if (rnd(0.6)) {
      const o = pick([2, 6, 10, 14] as const);
      for (let bar = 0; bar < sh.bars; bar++) {
        set('ohat', fit(o, sh, bar), 1);
        set('hat', fit(o, sh, bar), 0);
      }
    }
    extraDrums(p, shown, sh, rng);
    return withoutEmptyExtras(def, p);
  }

  if (def.idea === 'chords') return chordPattern(def, h, sh);

  // Melodies lean on the notes of the chord playing at that beat.
  const p = emptyPattern(def, sh.steps);
  const mono = !!def.mono;
  let deg = mono ? 0 : 4;
  const dens = mono ? 0.4 : 0.34;
  const notes = rowNotes(def.base, h.key, h.scale);
  for (let s = 0; s < sh.steps; s++) {
    const strong = (s % sh.stepsPerBar) % sh.stepsPerBeat === 0;
    if (!(strong ? rnd(mono ? 0.95 : 0.75) : rnd(dens))) continue;
    const pcs = chordForStep(s, h, sh.stepsPerBar).pcs;
    const tones: number[] = [];
    let rootRow = -1;
    for (let d = 0; d < ROWS; d++) {
      const pc = mod12(notes[d]!);
      if (pcs.indexOf(pc) >= 0) tones.push(d);
      if (pc === pcs[0] && rootRow < 0) rootRow = d;
    }
    if (mono && strong && rootRow >= 0) deg = rootRow;
    else if (tones.length && rnd(strong ? 0.9 : 0.55)) {
      const from = deg;
      tones.sort((a, b) => Math.abs(a - from) - Math.abs(b - from));
      deg = tones[rnd(0.65) ? 0 : Math.min(1, tones.length - 1)]!;
    } else deg = Math.max(0, Math.min(ROWS - 1, deg + pick([-1, 1] as const)));
    p[deg]![s] = 1;
  }
  return p;
}

function phrasedPattern(def: NoteInstrument, harmony: Harmony, feel: IdeaFeel, shape: Shape, rng: Rng): NotePattern {
  const setting = def.mono ? feel.bass : def.idea === 'chords' ? feel.chords : feel.lead;
  const scale = rowNotes(def.base, harmony.key, harmony.scale);
  const lanes = scale.map(() => [] as { step: number; length?: number }[]);
  const length = setting.length === undefined ? undefined : Math.max(1, Math.round(setting.length * shape.stepsPerBeat / 4));
  for (let bar = 0; bar < shape.bars; bar++) {
    for (const s of setting.at) {
      const step = fit(s, shape, bar);
      if (step < 0 || step >= shape.steps) continue;
      const chord = chordForStep(step, harmony, shape.stepsPerBar).pcs;
      const rows = scale.flatMap((note, row) => row < ROWS - 1 && chord.includes(mod12(note)) ? [row] : []);
      if (!rows.length) continue;
      if (def.idea === 'chords') {
        for (const row of rows) lanes[row]!.push({ step, length });
      } else {
        const root = rows.find((row) => mod12(scale[row]!) === chord[0]) ?? rows[0]!;
        const row = rng() < (setting.movement ?? 0) ? rows[Math.floor(rng() * rows.length)]! : root;
        lanes[row]!.push({ step, length });
      }
    }
  }
  return lanes.map((notes) => toLane(notes, shape.steps));
}

/** The rows past the classic five, each in its usual job. Runs after the classic beat and draws no random
    numbers for rows that are not shown, so with only the classic five the beat matches the classic app. */
function extraDrums(p: DrumPattern, shown: Set<string>, sh: Shape, rng: Rng): void {
  const rnd = (x: number): boolean => rng() < x;
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rng() * a.length)]!;
  const lane = (id: string): number[] | undefined => (shown.has(id) ? p[id] : undefined);
  const halfBeat = sh.stepsPerBeat % 2 === 0 ? sh.stepsPerBeat / 2 : sh.stepsPerBeat;

  // Ride: sometimes it keeps the time instead of the closed hat.
  const ride = lane('ride');
  const hat = lane('hat');
  if (ride && hat && rnd(0.35)) {
    for (let s = 0; s < sh.steps; s++) if (hat[s]) { ride[s] = 1; hat[s] = 0; }
  }
  // Shaker: a soft rattle in the gaps between the half beats.
  const shaker = lane('shaker');
  if (shaker && shaker.every((v) => !v) && rnd(0.5)) {
    for (let s = 0; s < sh.steps; s++) if ((s % sh.stepsPerBar) % halfBeat !== 0 && rnd(0.6)) shaker[s] = 1;
  }
  // Rim: now and then, one click near the end of a beat.
  const rim = lane('rim');
  if (rim && rim.every((v) => !v) && rnd(0.4)) {
    const at = fit(Math.floor(rng() * sh.beats) * 4 + pick([2, 3] as const), sh, Math.floor(rng() * sh.bars));
    if (at >= 0 && at < sh.steps) rim[at] = 1;
  }
  // Crash: the first beat of the block, which is where a phrase starts. Always on longer blocks.
  const crash = lane('crash');
  if (crash && (sh.bars > 1 || rnd(0.4))) crash[0] = 1;
  // Toms: a fill on the last beat of the last bar, high to low; hats, ride, shaker and backbeat rest under it.
  const toms = TOMS.filter((t) => shown.has(t));
  if (toms.length && rnd(sh.bars > 1 ? 0.6 : 0.35)) {
    const shape = pick([[0, 1, 2, 3], [0, 2, 3], [2, 3], [1, 2, 3]] as const);
    const last = (sh.beats - 1) * 4;
    shape.forEach((q, i) => {
      const at = fit(last + q, sh, sh.bars - 1);
      if (at < 0 || at >= sh.steps) return;
      const tom = toms[Math.min(toms.length - 1, Math.floor((i * toms.length) / shape.length))]!;
      for (const k of ['hat', 'ohat', 'ride', 'shaker', 'snare', 'clap', 'rim']) { const a = lane(k); if (a) a[at] = 0; }
      p[tom]![at] = 1;
    });
  }
}

/** Slides every note earlier (dir -1) or later (dir 1), wrapping around the ends. */
export function shiftSteps<T extends Pattern>(p: T, dir: number): T {
  const f = (a: number[]): number[] => {
    const n = a.length;
    return toLane(notesOf(a).map((note) => ({ ...note, step: ((note.step + dir) % n + n) % n })), n);
  };
  if (Array.isArray(p)) return p.map(f) as T;
  const out: DrumPattern = {};
  for (const k of Object.keys(p)) out[k] = f((p as DrumPattern)[k]!);
  return out as T;
}

/** Moves a melody up (dir 1) or down (dir -1) one row. Unchanged if a note would fall off the grid. */
export function shiftRows(p: NotePattern, dir: number): NotePattern {
  const rows = p.length;
  const edge = dir > 0 ? rows - 1 : 0;
  if (p[edge]!.some((v) => v)) return p;
  const steps = patternSteps(p);
  const o: NotePattern = [];
  for (let d = 0; d < rows; d++) o.push(zeros(steps));
  for (let d = 0; d < rows; d++) {
    const nd = d + dir;
    if (nd >= 0 && nd < rows) o[nd] = p[d]!.slice();
  }
  return o;
}

/** A small variation: nudges a couple of notes or drum hits. */
export function mutate<T extends Pattern>(def: InstrumentDef, p: T, opts: IdeaOptions = {}): T {
  const rng = opts.rng ?? Math.random;
  const pick = <V>(a: readonly V[]): V => a[Math.floor(rng() * a.length)]!;
  const out = clonePattern(p);
  const steps = patternSteps(out);
  if (def.kind === 'drum' && isDrumPattern(out)) {
    const sh = shapeOf({ steps, stepsPerBar: opts.stepsPerBar, beats: opts.beats });
    const shown = shownSet(def, opts.rows);
    const flip = (name: string, at: number): void => {
      const lane = laneFor(name, shown);
      if (!lane || at < 0 || at >= steps) return;
      const a = (out[lane] ??= zeros(steps));
      a[at] = a[at] ? 0 : 1;
      if (!a.some(Boolean) && !def.rows.some((r) => r.id === lane)) delete out[lane];
    };
    const hat = Math.floor(rng() * steps);
    flip('hat', opts.feel ? Math.min(steps - 1, Math.floor(hat / Math.max(1, sh.stepsPerBeat / 2)) * Math.max(1, Math.floor(sh.stepsPerBeat / 2))) : hat);
    const bar = sh.bars > 1 ? Math.floor(rng() * sh.bars) : 0;
    const at = fit(pick([3, 6, 7, 10, 11, 14, 15] as const), sh, bar);
    flip(pick(['kick', 'snare'] as const), at);
    // One more nudge on a shown row past the classic five, in that row's usual place.
    const extra = [...shown].filter((id) => !def.rows.some((r) => r.id === id));
    if (extra.length) {
      const id = pick(extra);
      if (id === 'crash') flip(id, 0);
      else if ((TOMS as readonly string[]).includes(id)) flip(id, fit((sh.beats - 1) * 4 + Math.floor(rng() * 4), sh, sh.bars - 1));
      else flip(id, fit(Math.floor(rng() * sh.beats) * 4 + pick([1, 2, 3] as const), sh, bar));
    }
    return out;
  }
  const grid = out as NotePattern;
  const rows = grid.length;
  const lanes = grid.map(notesOf);
  const on = lanes.flatMap((notes, row) => notes.map((note) => ({ row, note })));
  for (let n = 0; n < 2 && on.length; n++) {
    const { row, note } = on.splice(Math.floor(rng() * on.length), 1)[0]!;
    const nd = row + pick(opts.feel?.reach === 1 ? [-1, 1] : [-2, -1, 1, 2]);
    if (nd < 0 || nd >= rows || lanes[nd]!.some((other) => other.step <= note.step && other.step + (other.length ?? 1) > note.step)) continue;
    lanes[row] = lanes[row]!.filter((other) => other !== note);
    lanes[nd]!.push(note);
  }
  return lanes.map((notes) => toLane(notes, steps)) as T;
}
