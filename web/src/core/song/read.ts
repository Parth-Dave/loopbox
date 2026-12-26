/* The one reader for songs (docs/redesign/07, "The repairing reader"; DEC-018).
   Browser storage, song files and share strings all come through here.

   It never throws and never refuses a song for one bad part: a missing value
   gets its default, a value out of range is moved to the nearest allowed one,
   and a part it cannot understand is dropped at the smallest size possible
   (one effect, one block, one instrument) with a notice. What it does not know,
   it keeps (rule R7), so an older copy of the app does not strip what a newer
   one wrote.

   It accepts a song in memory form, and tracks in the small stored form that
   core/song/stored.ts writes (a list of different patterns plus blocks that
   point at them). Its output is always memory form, in the same shape the
   actions in core/song/actions.ts build. */
import { effect } from '../audio/effects/registry';
import { INSTRUMENTS, firstPresetName, presetSound } from '../audio/instruments/registry';
import '../audio/instruments';
import type { InstrumentDef, SoundSettings } from '../audio/instruments/types';
import { HELD_ONSET, HOLD, toLane } from '../notes';
import type { Pattern } from '../patterns';
import { ROWS } from '../theory';
import {
  BLOCK_KEYS, DEFAULT_PROG, EFFECT_FIELDS, EFFECT_KEYS, MAX_PARTIALS, SONG_FIELDS, SONG_OTHER_KEYS, TRACK_FIELDS, TRACK_OTHER_KEYS,
  milli, readScalar, type ScalarField,
} from './fields';
import { defaultGrid, fitProgression, meterOf, validMeter } from './meter';
import { readSections } from './sections';
import { MOVES, SONG_VERSION, type Block, type BlockEffect, type EffectUse, type SavedSound, type Song, type Track, type TrackEffect } from './types';

export interface Notice {
  kind: 'dropped' | 'changed' | 'newer';
  /** Plain words, for the person: "An effect this version does not know was left out of Bass, bar 4". */
  what: string;
}

export type Refusal = 'empty' | 'not-a-song' | 'cut-off' | 'too-big' | 'newer' | 'nothing-playable';

export type ReadResult = { ok: true; song: Song; notices: Notice[] } | { ok: false; reason: Refusal };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** One pattern of the small stored form: how many steps, and per row the steps that are on. */
export interface StoredPattern {
  len: number;
  on: Record<string, number[]>;
  /** Explicit gates, as [step, length] pairs, absent in older records. */
  lengths?: Record<string, [number, number][]>;
}

class Reader {
  notices: Notice[] = [];
  private ids = new Set<string>();
  private next = 0;

  note(kind: Notice['kind'], what: string): void {
    this.notices.push({ kind, what });
  }

  /** The id as it was, when it is a usable one; otherwise a new one. New ids contain ":", which uid() never makes, so they cannot clash. */
  id(raw: unknown, prefix: string): string {
    if (typeof raw === 'string' && raw && !this.ids.has(raw)) {
      this.ids.add(raw);
      return raw;
    }
    let id: string;
    do id = `${prefix}:${++this.next}`;
    while (this.ids.has(id));
    this.ids.add(id);
    return id;
  }

  scalars(out: Obj, raw: Obj, fields: readonly ScalarField[], where: string): void {
    for (const f of fields) {
      const r = readScalar(f, raw[f.key]);
      if (r.changed) this.note('changed', `${where}: ${f.key} could not be read as saved and was set to ${JSON.stringify(r.value)}`);
      if (raw[f.key] === undefined && f.optional) delete out[f.key];
      else out[f.key] = r.value;
    }
  }
}

/** Keys of `raw` that this version does not know, copied as they are. */
function others(raw: Obj, known: readonly string[]): Obj {
  const out: Obj = {};
  for (const k of Object.keys(raw)) if (!known.includes(k)) out[k] = raw[k];
  return out;
}

function readEffect(r: Reader, raw: unknown, where: string): EffectUse | null {
  if (!isObj(raw) || typeof raw.type !== 'string') {
    r.note('dropped', `An effect that could not be read was left out of ${where}`);
    return null;
  }
  if (!effect(raw.type)) {
    r.note('dropped', `An effect this version does not know ("${raw.type}") was left out of ${where}`);
    return null;
  }
  const out: Obj = { ...others(raw, EFFECT_KEYS), type: raw.type };
  r.scalars(out, raw, EFFECT_FIELDS, `${where}, ${raw.type}`);
  if (MOVES.some((move) => move === raw.move)) out.move = raw.move;
  out.id = r.id(raw.id, 'fx');
  return out as unknown as EffectUse;
}

function readEffects(r: Reader, raw: unknown, where: string): EffectUse[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    r.note('dropped', `Effects on ${where} could not be read and were left out`);
    return undefined;
  }
  const out = raw.map((u) => readEffect(r, u, where)).filter((u): u is EffectUse => !!u);
  return out.length ? out : undefined;
}

/** An instrument's effects: on all of it, or on a run of its bars (`bar`, `to`; checked against
    the song's length once that is known). */
function readTrackEffects(r: Reader, raw: unknown, where: string): TrackEffect[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    r.note('dropped', `Effects on ${where} could not be read and were left out`);
    return undefined;
  }
  const out: TrackEffect[] = [];
  for (const x of raw) {
    const u = readEffect(r, x, where) as TrackEffect | null;
    if (!u) continue;
    const { bar, to } = x as Obj;
    if (bar !== undefined || to !== undefined) {
      if (!(isInt(bar) && bar >= 0 && isInt(to) && to > bar)) {
        r.note('dropped', `An effect on some bars of ${where} could not be read and was left out`);
        continue;
      }
      u.bar = bar;
      u.to = to;
    }
    out.push(u);
  }
  return out.length ? out : undefined;
}

function readBlockEffects(r: Reader, raw: unknown, steps: number, where: string): BlockEffect[] | undefined {
  if (raw === undefined) return undefined;
  const list = Array.isArray(raw) ? raw : [];
  const out: BlockEffect[] = [];
  for (const u of list) {
    const base = readEffect(r, u, where) as BlockEffect | null;
    if (!base) continue;
    const span = (u as Obj).span;
    if (span !== undefined) {
      const ok = isObj(span) && isInt(span.from) && isInt(span.to) && span.from >= 0 && span.to > span.from && span.to <= steps;
      if (!ok) {
        r.note('dropped', `An effect on part of ${where} did not fit the block and was left out`);
        continue;
      }
      base.span = { from: span.from as number, to: span.to as number };
    }
    out.push(base);
  }
  if (!Array.isArray(raw)) r.note('dropped', `Effects on ${where} could not be read and were left out`);
  return out.length ? out : undefined;
}

/** A lane of on/off steps, cut or padded to `steps`. Returns the same array when nothing needed changing. */
function readLane(raw: unknown, steps: number, held = false): { lane: number[]; changed: boolean } {
  if (!Array.isArray(raw)) return { lane: new Array<number>(steps).fill(0), changed: raw !== undefined };
  let changed = raw.length !== steps;
  const lane = new Array<number>(steps).fill(0);
  let holding = false;
  for (let i = 0; i < Math.min(steps, raw.length); i++) {
    const cell = raw[i];
    if (held && (cell === HELD_ONSET || (cell === HOLD && holding))) {
      lane[i] = cell;
      holding = true;
    } else {
      lane[i] = held && cell === HOLD ? 0 : cell ? 1 : 0;
      holding = false;
    }
    changed ||= cell !== lane[i];
  }
  return { lane: changed ? lane : raw as number[], changed };
}

/** The pattern of one block, fitted to its length. Rows the pattern does not have are empty (rule R8). Null when it is the wrong kind for the instrument. */
function readPattern(r: Reader, def: InstrumentDef, raw: unknown, steps: number, where: string): Pattern | null {
  let changed = false;
  if (def.kind === 'drum') {
    if (!isObj(raw)) return null;
    const out: Record<string, number[]> = {};
    let same = true;
    for (const row of def.rows) {
      const l = readLane(raw[row.id], steps);
      changed ||= l.changed;
      if (l.lane !== raw[row.id]) same = false;
      out[row.id] = l.lane;
    }
    // Rows this version does not have are kept, fitted to the same length (R7).
    for (const k of Object.keys(raw)) {
      if (k in out) continue;
      const l = readLane(raw[k], steps);
      if (l.lane !== raw[k]) same = false;
      out[k] = l.lane;
    }
    if (changed) r.note('changed', `${where}: the notes did not fit the block and were cut or filled out`);
    return same ? (raw as Pattern) : out;
  }
  if (!Array.isArray(raw)) return null;
  const rows = Math.max(ROWS, raw.length);
  const out: number[][] = [];
  let same = raw.length === rows;
  for (let i = 0; i < rows; i++) {
    const l = readLane(raw[i], steps, true);
    changed ||= l.changed;
    if (l.lane !== raw[i]) same = false;
    out.push(l.lane);
  }
  if (changed) r.note('changed', `${where}: the notes did not fit the block and were cut or filled out`);
  return same ? (raw as Pattern) : out;
}

/** A pattern of the small stored form, as lanes. Row keys are drum row ids, or note row numbers counted from the lowest. */
export function unpackPattern(def: InstrumentDef, p: StoredPattern): Pattern | null {
  if (!isObj(p) || !isInt(p.len) || p.len < 1 || !isObj(p.on)) return null;
  const lane = (key: string): number[] => {
    const on = Object.hasOwn(p.on, key) ? (p.on as Obj)[key] : undefined;
    const gates: unknown = isObj(p.lengths) && Object.hasOwn(p.lengths, key) ? p.lengths[key] : undefined;
    const lengths = new Map<number, number>();
    if (def.kind === 'notes' && Array.isArray(gates)) {
      for (const pair of gates) {
        if (Array.isArray(pair) && isInt(pair[0]) && isInt(pair[1]) && pair[1] > 0) lengths.set(pair[0], pair[1]);
      }
    }
    const steps = Array.isArray(on) ? on.filter((s): s is number => isInt(s) && s >= 0 && s < p.len) : [];
    return toLane(steps.map((step) => ({ step, length: lengths.get(step) })), p.len);
  };
  if (def.kind === 'drum') {
    const out: Record<string, number[]> = {};
    for (const row of def.rows) out[row.id] = lane(row.id);
    for (const k of Object.keys(p.on)) if (!(k in out)) out[k] = lane(k);
    return out;
  }
  let rows = ROWS;
  for (const k of Object.keys(p.on)) if (/^\d+$/.test(k)) rows = Math.max(rows, Number(k) + 1);
  return Array.from({ length: rows }, (_, i) => lane(String(i)));
}

function readSound(r: Reader, def: InstrumentDef, raw: Obj, where: string): SoundSettings {
  const out: SoundSettings = { ...(raw as SoundSettings) };
  for (const key of def.params) {
    const v = raw[key];
    if (v === undefined) continue;
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      delete out[key];
      r.note('changed', `${where}: the sound setting "${key}" could not be read and went back to its usual value`);
    } else {
      const c = Math.min(1, Math.max(0, milli(v)));
      if (c !== milli(v)) r.note('changed', `${where}: the sound setting "${key}" was out of range`);
      out[key] = c;
    }
  }
  if (def.kind === 'notes' && raw.wave !== undefined && !(typeof raw.wave === 'string' && (def.waves as string[]).includes(raw.wave))) {
    delete out.wave;
    r.note('changed', `${where}: a wave this version does not know went back to the usual one`);
  }
  if (typeof raw.sample !== 'string' || !/^sample_[a-z0-9_]{1,36}$/.test(raw.sample)) delete out.sample;
  if (raw.partials !== undefined) {
    if (Array.isArray(raw.partials) && raw.partials.every((x) => typeof x === 'number' && Number.isFinite(x))) {
      out.partials = (raw.partials as number[]).slice(0, MAX_PARTIALS).map((x) => Math.min(1, Math.max(0, milli(x))));
    } else {
      delete out.partials;
      r.note('changed', `${where}: drawn harmonics could not be read and were left out`);
    }
  }
  return out;
}

interface SongCtx {
  stepsPerBar: number;
  beats: number;
}

function validGrid(g: unknown, beats: number): g is number {
  return isInt(g) && g > 0 && g % beats === 0;
}

function readBlock(r: Reader, def: InstrumentDef, raw: Obj, pattern: unknown, ctx: SongCtx, where: string): Block | null {
  if (!isInt(raw.start) || raw.start < 0) {
    r.note('dropped', `${where}: a block with no place in the song was left out`);
    return null;
  }
  const at = `${where}, bar ${raw.start + 1}`;
  let bars = 1;
  if (raw.bars !== undefined) {
    if (isInt(raw.bars) && raw.bars >= 1) bars = raw.bars;
    else r.note('changed', `${at}: the block's length could not be read and was set to 1 bar`);
  }
  if (raw.grid !== undefined && !validGrid(raw.grid, ctx.beats)) {
    r.note('dropped', `${at}: a block with steps this song cannot play was left out`);
    return null;
  }
  const grid = (raw.grid as number | undefined) ?? ctx.stepsPerBar;
  const steps = bars * grid;
  const p = readPattern(r, def, pattern, steps, at);
  if (!p) {
    r.note('dropped', `${at}: notes that could not be read were left out`);
    return null;
  }
  const out: Obj = { ...others(raw, [...BLOCK_KEYS, 'p']), id: r.id(raw.id, 'b'), start: raw.start, bars, on: raw.on === undefined ? true : raw.on !== false, pattern: p };
  if (raw.on !== undefined && typeof raw.on !== 'boolean') r.note('changed', `${at}: whether the block is on could not be read; it is on`);
  if (typeof raw.code === 'string') out.code = raw.code;
  if (raw.grid !== undefined) out.grid = raw.grid;
  const fx = readBlockEffects(r, raw.fx, steps, at);
  if (fx) out.fx = fx;
  return out as unknown as Block;
}

function readTrack(r: Reader, raw: unknown, ctx: SongCtx, index: number): Track | null {
  if (!isObj(raw)) {
    r.note('dropped', `Instrument ${index + 1} could not be found and was left out`);
    return null;
  }
  const def = typeof raw.type === 'string' ? INSTRUMENTS[raw.type] : undefined;
  if (!def) {
    r.note('dropped', `An instrument this version does not know (${JSON.stringify(raw.type)}) was left out`);
    return null;
  }
  const where = def.label;
  const out: Obj = { ...others(raw, [...TRACK_OTHER_KEYS, ...TRACK_FIELDS.map((f) => f.key), 'pats']), id: r.id(raw.id, 't'), type: def.id };

  if (isObj(raw.sound)) {
    out.sound = readSound(r, def, raw.sound, where);
    out.soundName = typeof raw.soundName === 'string' ? raw.soundName : null;
  } else {
    if (raw.sound !== undefined) r.note('changed', `${where}: the sound could not be read and went back to the first built-in sound`);
    const name = firstPresetName(def);
    out.sound = presetSound(def, name);
    out.soundName = name;
    out.from = name;
  }
  if (typeof raw.from === 'string') out.from = raw.from;
  r.scalars(out, raw, TRACK_FIELDS, where);

  // Blocks: memory form (each block holds its pattern) or the small stored form (blocks point into `pats`).
  const blocks: Block[] = [];
  const list = Array.isArray(raw.blocks) ? raw.blocks : [];
  if (raw.blocks !== undefined && !Array.isArray(raw.blocks)) r.note('dropped', `${where}: the blocks could not be read and were left out`);
  if (Array.isArray(raw.pats)) {
    const pats = raw.pats as StoredPattern[];
    const cache = new Map<number, Pattern | null>();
    let next = 0;
    for (const e of list) {
      const entry: Obj = isInt(e) ? { p: e } : isObj(e) ? e : {};
      const pi = entry.p;
      if (!isInt(pi) || pi < 0 || pi >= pats.length) {
        r.note('dropped', `${where}: a block whose notes are missing was left out`);
        continue;
      }
      if (!cache.has(pi)) cache.set(pi, unpackPattern(def, pats[pi]!));
      const blockRaw: Obj = { ...entry, start: entry.start ?? next };
      const b = readBlock(r, def, blockRaw, cache.get(pi), ctx, where);
      if (!b) continue;
      next = b.start + b.bars;
      blocks.push(b);
    }
  } else {
    for (const b of list) {
      if (!isObj(b)) {
        r.note('dropped', `${where}: a block that could not be read was left out`);
        continue;
      }
      const block = readBlock(r, def, b, b.pattern, ctx, where);
      if (block) blocks.push(block);
    }
  }
  // Ordered by start, never overlapping.
  blocks.sort((a, b) => a.start - b.start);
  const kept: Block[] = [];
  for (const b of blocks) {
    const prev = kept[kept.length - 1];
    if (prev && b.start < prev.start + prev.bars) {
      r.note('dropped', `${where}, bar ${b.start + 1}: a block on top of another was left out`);
      continue;
    }
    kept.push(b);
  }
  out.blocks = kept;
  const fx = readTrackEffects(r, raw.fx, where);
  if (fx) out.fx = fx;
  // Drums: which rows are shown. Missing means the classic five; ids this version does not know are kept (R7).
  if (def.kind === 'drum' && Array.isArray(raw.rows)) {
    const rows = [...new Set(raw.rows.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 40))];
    if (rows.length !== raw.rows.length) r.note('changed', `${where}: the list of drum rows was tidied`);
    out.rows = rows;
  } else if (raw.rows !== undefined && def.kind === 'drum') r.note('changed', `${where}: the drum rows could not be read and went back to the usual five`);
  return out as unknown as Track;
}

function readSounds(raw: unknown): Record<string, SavedSound[]> {
  if (!isObj(raw)) return {};
  const out: Record<string, SavedSound[]> = {};
  for (const [type, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue;
    const ok = list.filter((m): m is SavedSound => isObj(m) && typeof m.name === 'string' && isObj(m.params));
    if (ok.length) out[type] = ok;
  }
  return out;
}

/** Reads a song from any source. Never throws. */
export function readSong(raw: unknown): ReadResult {
  try {
    return read(raw);
  } catch {
    return { ok: false, reason: 'not-a-song' };
  }
}

function read(raw: unknown): ReadResult {
  if (raw === undefined || raw === null) return { ok: false, reason: 'empty' };
  if (!isObj(raw) || !Array.isArray(raw.tracks)) return { ok: false, reason: 'not-a-song' };
  const r = new Reader();
  const out: Obj = { ...others(raw, [...SONG_OTHER_KEYS, ...SONG_FIELDS.map((f) => f.key), 'trackIds']) };
  out.v = SONG_VERSION;
  r.scalars(out, raw, SONG_FIELDS, 'The song');

  // Meter: missing is 4/4, as before meters existed.
  if (raw.meter !== undefined) {
    if (validMeter(raw.meter)) out.meter = { beats: raw.meter.beats, unit: raw.meter.unit };
    else r.note('changed', 'The time signature could not be read; the song is in 4/4');
  }
  const meter = meterOf(out as { meter?: { beats: number; unit: number } });
  const beats = meter.beats;

  // One chord per beat.
  if (Array.isArray(raw.prog)) {
    const prog = (raw.prog as unknown[]).map((d) => (typeof d === 'number' && Number.isFinite(d) ? Math.min(6, Math.max(0, Math.round(d))) : 0));
    const fitted = prog.slice(0, beats);
    while (fitted.length < beats) fitted.push(0);
    const given = raw.prog as unknown[];
    if (fitted.length !== given.length || fitted.some((d, i) => d !== given[i])) r.note('changed', 'The chords did not fit the song and were adjusted');
    out.prog = fitted;
  } else {
    if (raw.prog !== undefined) r.note('changed', 'The chords could not be read and went back to the usual ones');
    out.prog = fitProgression(DEFAULT_PROG, beats);
  }

  if (raw.stepsPerBar === undefined) out.stepsPerBar = defaultGrid(meter);
  else if (validGrid(raw.stepsPerBar, beats) && raw.stepsPerBar >= beats) out.stepsPerBar = raw.stepsPerBar;
  else {
    out.stepsPerBar = defaultGrid(meter);
    r.note('changed', 'The steps in a bar could not be read and went back to the usual number');
  }
  const ctx: SongCtx = { stepsPerBar: out.stepsPerBar as number, beats };

  const tracks = (raw.tracks as unknown[]).map((t, i) => readTrack(r, t, ctx, i)).filter((t): t is Track => !!t);
  if (!tracks.length) return { ok: false, reason: 'nothing-playable' };
  out.tracks = tracks;

  let end = 1;
  for (const t of tracks) for (const b of t.blocks) end = Math.max(end, b.start + b.bars);
  if (raw.length === undefined) out.length = end;
  else if (isInt(raw.length) && raw.length >= end) out.length = raw.length;
  else {
    out.length = end;
    if (!(isInt(raw.length) && raw.length >= 1)) r.note('changed', 'The song length could not be read');
  }

  const fx = readEffects(r, raw.fx, 'the whole song');
  if (fx) out.fx = fx;
  if (raw.barFx !== undefined) {
    const list: Obj[] = [];
    if (!Array.isArray(raw.barFx)) r.note('dropped', 'Effects on bars of the song could not be read and were left out');
    else for (const x of raw.barFx as unknown[]) {
      const u = readEffect(r, x, 'a bar of the song');
      if (!u) continue;
      const bar = (x as Obj).bar;
      const to = (x as Obj).to;
      if (!(isInt(bar) && bar >= 0 && bar < (out.length as number))) {
        r.note('dropped', 'An effect on a bar that is not in the song was left out');
        continue;
      }
      const item: Obj = { ...(u as unknown as Obj), bar };
      if (to !== undefined && !(isInt(to) && to > bar + 1 && to <= (out.length as number))) {
        if (to !== bar + 1) r.note('changed', `An effect on bars of the song that did not fit was kept on bar ${bar + 1} only`);
      } else if (to !== undefined) item.to = to;
      list.push(item);
    }
    if (list.length) out.barFx = list;
  }
  // An instrument's effects on a run of its bars: the run must lie in the song (docs/redesign/14).
  for (const t of tracks) {
    if (!t.fx?.some((f) => f.bar !== undefined)) continue;
    const length = out.length as number;
    const kept = t.fx.filter((f) => f.bar === undefined || f.bar < length).map((f) => (f.bar === undefined || (f.to ?? 0) <= length ? f : { ...f, to: length }));
    if (kept.length < t.fx.length) r.note('dropped', 'An effect on bars that are not in the song was left out');
    if (kept.length) t.fx = kept;
    else delete t.fx;
  }

  if (raw.sections !== undefined) {
    const { list, changed } = readSections(raw.sections, out.length as number);
    if (changed) r.note('changed', 'Some section names did not fit the song and were adjusted');
    if (list.length) out.sections = list;
  }

  out.mySounds = readSounds(raw.mySounds);
  return { ok: true, song: out as unknown as Song, notices: r.notices };
}

/** True when the value opens exactly as saved, with nothing to repair. */
export function opensAsSaved(raw: unknown): boolean {
  const r = readSong(raw);
  return r.ok && r.notices.length === 0;
}
