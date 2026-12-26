/* The share string (docs/redesign/07, "Share string"; DEC-019).

   loopbox.party/#s=<letter><base64url>. The string rebuilds the whole song
   with no server, and is the same in every browser: it is built from whole
   numbers in a fixed order, by our own code, with no compressor, text encoder,
   locale, time or random number involved. Equal songs give equal strings, and a
   string that is read and written again comes out unchanged.

   Only what differs from the defaults is written (rule R11). The reader turns
   the bytes into a raw song and passes it to the one repairing reader
   (core/song/read.ts), so a shared song is repaired by the same rules as a
   saved one. A string is input from a stranger: every length is checked before
   it is read, and nothing past the end is ever read. */
import { INSTRUMENTS, kitOf } from '../audio/instruments/registry';
import '../audio/instruments';
import type { InstrumentDef, SoundSettings } from '../audio/instruments/types';
import { notesOf } from '../notes';
import { isDrumPattern, type Pattern } from '../patterns';
import { DEFAULT_PROG, SONG_FIELDS } from './fields';
import { idOf, numberOf } from './ids';
import { defaultGrid, fitProgression, meterOf } from './meter';
import { readSong, type Notice, type ReadResult, type Refusal, type StoredPattern } from './read';
import { MOVES } from './types';
import type { BlockEffect, EffectUse, Song, Track } from './types';

/** The format letter. A later format takes the next letter; every reader keeps reading this one. */
export const SHARE_LETTER = 'A';

/** Safety limits on reading a string from someone else. They are not limits on the songs people make. */
export const SHARE_LIMITS = { chars: 400_000, tracks: 256, bars: 20_000, cells: 65_536, effects: 64 } as const;

/** Patterns that a "difference" pattern can be written against: this many before it. */
const DIFF_BACK = 32;
const STYLE_NO = SONG_FIELDS.find((field) => field.key === 'style')!.no;

type Obj = Record<string, unknown>;
const def = (key: string): unknown => SONG_FIELDS.find((f) => f.key === key)!.def;

/* ---------- bytes ---------- */

class Out {
  bytes: number[] = [];
  u(n: number): void {
    let v = Math.max(0, Math.floor(n));
    while (v >= 128) {
      this.bytes.push((v % 128) | 128);
      v = Math.floor(v / 128);
    }
    this.bytes.push(v);
  }
  raw(b: readonly number[]): void {
    for (const x of b) this.bytes.push(x);
  }
  blob(b: readonly number[]): void {
    this.u(b.length);
    this.raw(b);
  }
}

const zig = (n: number): number => (n >= 0 ? n * 2 : -n * 2 - 1);
const unzig = (u: number): number => (u % 2 ? -(u + 1) / 2 : u / 2);

/** A record: fields in rising number, each `u key` (number * 4 + kind) then its value. */
class Rec {
  out = new Out();
  num(no: number, v: number): void {
    this.out.u(no * 4);
    this.out.u(v);
  }
  bytes(no: number, b: readonly number[]): void {
    this.out.u(no * 4 + 1);
    this.out.blob(b);
  }
  text(no: number, s: string): void {
    this.bytes(no, utf8(s));
  }
  rec(no: number, r: Rec): void {
    this.bytes(no, r.out.bytes);
  }
  packed(no: number, list: readonly number[]): void {
    const o = new Out();
    for (const v of list) o.u(v);
    this.bytes(no, o.bytes);
  }
}

/** Ran past the end of the bytes. */
class Cut extends Error {}
/** Made by a newer version in a way this one cannot read. */
class Newer extends Error {}
/** Bigger than a shared song may be. */
class TooBig extends Error {}

class In {
  constructor(private b: readonly number[], public pos = 0, private end = b.length) {}
  done(): boolean {
    return this.pos >= this.end;
  }
  left(): number {
    return this.end - this.pos;
  }
  byte(): number {
    if (this.pos >= this.end) throw new Cut();
    return this.b[this.pos++]!;
  }
  u(): number {
    let n = 0;
    let mul = 1;
    for (let i = 0; i < 5; i++) {
      const x = this.byte();
      n += (x & 127) * mul;
      if (x < 128) return n;
      mul *= 128;
    }
    throw new Cut();
  }
  blob(): In {
    const len = this.u();
    if (len > this.left()) throw new Cut();
    const sub = new In(this.b, this.pos, this.pos + len);
    this.pos += len;
    return sub;
  }
  rest(): number[] {
    const out = this.b.slice(this.pos, this.end) as number[];
    this.pos = this.end;
    return out;
  }
}

interface Field { no: number; v?: number; b?: In }

function fieldsOf(inp: In): Field[] {
  const out: Field[] = [];
  while (!inp.done()) {
    const key = inp.u();
    const no = Math.floor(key / 4);
    const kind = key % 4;
    if (kind === 0) out.push({ no, v: inp.u() });
    else if (kind === 1) out.push({ no, b: inp.blob() });
    else throw new Newer();
  }
  return out;
}

function packedOf(b: In): number[] {
  const out: number[] = [];
  while (!b.done()) out.push(b.u());
  return out;
}

/* ---------- text, base64url, check ---------- */

function utf8(s: string): number[] {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

function fromUtf8(b: readonly number[]): string {
  let s = '';
  for (let i = 0; i < b.length; ) {
    const x = b[i]!;
    const need = x < 0x80 ? 0 : x >= 0xf0 && x < 0xf8 ? 3 : x >= 0xe0 ? 2 : x >= 0xc0 ? 1 : -1;
    if (need < 0 || i + need >= b.length) {
      s += '�';
      i++;
      continue;
    }
    let c = need === 0 ? x : x & (0x3f >> need);
    let ok = true;
    for (let k = 1; k <= need; k++) {
      const y = b[i + k];
      if (y === undefined || (y & 0xc0) !== 0x80) { ok = false; break; }
      c = c * 64 + (y & 63);
    }
    if (!ok || c > 0x10ffff || (c >= 0xd800 && c <= 0xdfff)) {
      s += '�';
      i++;
      continue;
    }
    s += String.fromCodePoint(c);
    i += need + 1;
  }
  return s;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function toB64(b: readonly number[]): string {
  let s = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i]! << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    s += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]!;
    if (i + 1 < b.length) s += B64[(n >> 6) & 63]!;
    if (i + 2 < b.length) s += B64[n & 63]!;
  }
  return s;
}

function fromB64(s: string): number[] | null {
  if (s.length % 4 === 1) return null;
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const ch of s) {
    const v = B64.indexOf(ch);
    if (v < 0) return null;
    acc = ((acc << 6) | v) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 255);
    }
  }
  return out;
}

/** FNV-1a, 32 bits. */
function fnv(b: readonly number[]): number {
  let h = 0x811c9dc5;
  for (const x of b) h = Math.imul(h ^ x, 0x01000193) >>> 0;
  return h >>> 0;
}

/* ---------- patterns ---------- */

/** A pattern as the share string sees it: its length, its own grid, and the cells that are on. */
interface Cells {
  bars: number;
  grid?: number;
  /** Steps in one bar: the block's own grid or the song's. */
  per: number;
  cells: number[];
  lengths?: Map<number, number>;
}

function cellsOf(p: Pattern, steps: number): Pick<Cells, 'cells' | 'lengths'> {
  const out: number[] = [];
  const lengths = new Map<number, number>();
  const add = (row: number, lane: number[]): void => {
    for (const { step, length } of notesOf(lane)) {
      if (step >= steps) break;
      const cell = row * steps + step;
      out.push(cell);
      if (length !== undefined) lengths.set(cell, Math.min(steps - step, length));
    }
  };
  if (isDrumPattern(p)) {
    for (const k of Object.keys(p)) {
      const no = numberOf('drumRow', k);
      if (no !== undefined) add(no - 1, p[k]!);
    }
  } else p.forEach((lane, i) => add(i, lane));
  return { cells: out.sort((a, b) => a - b), ...(lengths.size ? { lengths } : {}) };
}

function listBytes(cells: readonly number[]): number[] {
  const o = new Out();
  o.u(cells.length);
  let prev = -1;
  for (const c of cells) {
    o.u(prev < 0 ? c : c - prev - 1);
    prev = c;
  }
  return o.bytes;
}

function pictureBytes(cells: readonly number[]): number[] {
  const b: number[] = [];
  for (const c of cells) {
    const i = c >> 3;
    while (b.length <= i) b.push(0);
    b[i]! |= 1 << (c & 7);
  }
  const o = new Out();
  o.blob(b);
  return o.bytes;
}

function difference(a: readonly number[], b: readonly number[]): number[] {
  const out: number[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const x = a[i];
    const y = b[j];
    if (y === undefined || (x !== undefined && x < y)) { out.push(x!); i++; }
    else if (x === undefined || y < x) { out.push(y); j++; }
    else { i++; j++; }
  }
  return out;
}

/** The shortest way to write one pattern. On a tie the lower kind wins, then the smaller `back`. */
function patternBytes(p: Cells, before: readonly Cells[]): number[] {
  const head = (kind: number): number[] => {
    const o = new Out();
    o.u(kind | (p.bars !== 1 ? 4 : 0) | (p.grid !== undefined ? 8 : 0));
    if (p.bars !== 1) o.u(p.bars);
    if (p.grid !== undefined) o.u(p.grid);
    return o.bytes;
  };
  if (p.lengths?.size) {
    const gates = new Out();
    p.cells.forEach((cell) => gates.u(p.lengths!.get(cell) ?? 0));
    return [...head(3), ...listBytes(p.cells), ...gates.bytes];
  }
  let best = [...head(0), ...pictureBytes(p.cells)];
  const list = [...head(1), ...listBytes(p.cells)];
  if (list.length < best.length) best = list;
  for (let back = 1; back <= Math.min(DIFF_BACK, before.length); back++) {
    const q = before[before.length - back]!;
    // Kind 2 toggles plain attacks. A held pattern needs its own gate list.
    if (q.bars !== p.bars || q.per !== p.per || q.lengths?.size) continue;
    const o = new Out();
    o.u(back);
    const diff = [...head(2), ...o.bytes, ...listBytes(difference(p.cells, q.cells))];
    if (diff.length < best.length) best = diff;
  }
  return best;
}

/* ---------- writing ---------- */

function effectRec(f: EffectUse & { span?: { from: number; to: number }; bar?: number; to?: number }): Rec | null {
  const n = numberOf('effect', f.type);
  if (n === undefined) return null;
  const r = new Rec();
  r.num(1, n);
  const amount = Math.round(f.amount * 1000);
  if (amount) r.num(2, amount);
  if (f.extra !== undefined) r.num(3, Math.round(f.extra * 1000) + 1);
  if (f.span) {
    if (f.span.from) r.num(4, f.span.from);
    r.num(5, f.span.to - f.span.from);
  }
  if (f.bar) r.num(6, f.bar);
  // A run of the song's bars: how many bars (docs/redesign/14). An instrument's run starting at bar 1 has no field 6.
  if (f.to !== undefined) r.num(7, f.to - (f.bar ?? 0));
  if (f.move) r.num(8, MOVES.indexOf(f.move));
  if (f.speed !== undefined) r.num(9, Math.round(f.speed * 1000));
  return r;
}

function effectsInto(r: Rec, no: number, list: readonly (EffectUse & { span?: { from: number; to: number }; bar?: number; to?: number })[] | undefined): void {
  for (const f of list ?? []) {
    const e = effectRec(f);
    if (e) r.rec(no, e);
  }
}

function soundRec(t: Track, d: InstrumentDef): Rec {
  const builtin = (name: string | null | undefined): name is string => typeof name === 'string' && Object.prototype.hasOwnProperty.call(d.presets, name);
  const baseName = builtin(t.from) ? t.from : builtin(t.soundName) ? t.soundName : undefined;
  const base: SoundSettings = baseName ? d.presets[baseName]! : {};
  const s = t.sound;
  const r = new Rec();
  const baseNo = baseName ? numberOf('sound', `${t.type}/${baseName}`) : undefined;
  if (baseNo !== undefined) r.num(1, baseNo);
  if (t.soundName !== null && t.soundName !== baseName) r.text(2, t.soundName);
  if (t.soundName === null) r.num(3, 1);
  if (s.wave !== base.wave) r.num(4, s.wave ? numberOf('wave', s.wave) ?? 0 : 0);
  const pairs: [number, number][] = [];
  for (const [k, v] of Object.entries(s)) {
    if (k === 'wave' || k === 'partials' || typeof v !== 'number') continue;
    const no = numberOf('setting', k);
    if (no !== undefined && v !== base[k]) pairs.push([no, Math.round(Math.min(1, Math.max(0, v)) * 1000)]);
  }
  if (pairs.length) r.packed(5, pairs.sort((a, b) => a[0] - b[0]).flat());
  const unset: number[] = [];
  for (const [k, v] of Object.entries(base)) {
    if (k === 'wave' || typeof v !== 'number' || s[k] !== undefined) continue;
    const no = numberOf('setting', k);
    if (no !== undefined) unset.push(no);
  }
  if (unset.length) r.packed(6, unset.sort((a, b) => a - b));
  if (Array.isArray(s.partials) && JSON.stringify(s.partials) !== JSON.stringify(base.partials)) {
    r.packed(7, s.partials.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 1000)));
  }
  if (t.from !== undefined && t.from !== baseName) r.text(8, t.from);
  if (s.sample) r.text(9, s.sample);
  if (s.sample) r.text(9, s.sample);
  return r;
}

/** The share code for a song: the letter and the base64url bytes. */
export function writeShare(song: Song): string {
  // Every different pattern, once, in the order of first use.
  const pool: Cells[] = [];
  const byKey = new Map<string, number>();
  const blockPat = new Map<object, number>();
  const tracks = song.tracks.filter((t) => INSTRUMENTS[t.type] && numberOf('instrument', t.type) !== undefined);
  const sorted = new Map(tracks.map((t) => [t, [...t.blocks].sort((a, b) => a.start - b.start)]));
  for (const t of tracks) {
    for (const b of sorted.get(t)!) {
      const per = b.grid ?? song.stepsPerBar;
      const p: Cells = { bars: b.bars, per, ...cellsOf(b.pattern, b.bars * per), ...(b.grid !== undefined ? { grid: b.grid } : {}) };
      const key = `${p.bars}/${p.grid ?? ''}/${p.cells.map((cell) => p.lengths?.has(cell) ? `${cell}:${p.lengths.get(cell)}` : cell).join(',')}`;
      let i = byKey.get(key);
      if (i === undefined) {
        i = pool.length;
        pool.push(p);
        byKey.set(key, i);
      }
      blockPat.set(b, i);
    }
  }

  const r = new Rec();
  if (song.title) r.text(1, song.title);
  if (song.bpm !== def('bpm')) r.num(2, song.bpm);
  const swing = Math.round(song.swing * 1000);
  if (swing) r.num(3, swing);
  if (song.key !== def('key')) r.num(4, song.key);
  if (song.scale !== def('scale')) r.num(5, numberOf('scale', song.scale) ?? 0);
  const meter = meterOf(song);
  if (meter.beats !== 4) r.num(6, meter.beats);
  if (meter.unit !== 4) r.num(7, meter.unit);
  if (JSON.stringify(song.prog) !== JSON.stringify(fitProgression(DEFAULT_PROG, meter.beats))) r.packed(8, song.prog);
  if (song.stepsPerBar !== defaultGrid(meter)) r.num(9, song.stepsPerBar);
  const master = Math.round((song.master ?? 0) * 10);
  if (master) r.num(10, zig(master));
  let end = 1;
  for (const t of tracks) for (const b of t.blocks) end = Math.max(end, b.start + b.bars);
  if (song.length !== end) r.num(11, song.length);
  effectsInto(r, 12, song.fx);
  effectsInto(r, 13, song.barFx);
  if (pool.length) {
    const bytes: number[] = [];
    pool.forEach((p, i) => bytes.push(...patternBytes(p, pool.slice(Math.max(0, i - DIFF_BACK), i))));
    r.bytes(14, bytes);
  }

  const used = new Set<number>();
  for (const t of tracks) {
    const d = INSTRUMENTS[t.type]!;
    const tr = new Rec();
    tr.num(1, numberOf('instrument', t.type)!);
    tr.rec(3, soundRec(t, d));
    const vol = Math.round(t.vol * 10);
    if (vol) tr.num(4, zig(vol));
    if (t.mute) tr.num(5, 1);
    if (t.solo) tr.num(6, 1);
    effectsInto(tr, 7, t.fx);
    const o = new Out();
    let cursor = 0;
    const blocks = sorted.get(t)!;
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i]!;
      if (b.start > cursor) o.u((b.start - cursor - 1) * 4 + 3);
      const pi = blockPat.get(b)!;
      const n = used.has(pi) ? pi + 1 : 0;
      used.add(pi);
      const plain = b.on && !b.fx?.length && b.code === undefined;
      if (plain) {
        let count = 1;
        while (true) {
          const next = blocks[i + count];
          const last = blocks[i + count - 1]!;
          if (!next || !next.on || next.code !== undefined || next.fx?.length || next.start !== last.start + last.bars || blockPat.get(next) !== pi) break;
          count++;
        }
        if (count >= 2) {
          o.u(n * 4 + 1);
          o.u(count - 2);
          i += count - 1;
        } else o.u(n * 4);
      } else {
        o.u(n * 4 + 2);
        const x = new Rec();
        if (!b.on) x.num(1, 1);
        effectsInto(x, 2, b.fx);
        if (b.code !== undefined) x.text(3, b.code);
        o.blob(x.out.bytes);
      }
      const last = blocks[i]!;
      cursor = last.start + last.bars;
    }
    if (o.bytes.length) tr.bytes(8, o.bytes);
    // Drums: the rows shown, when the track has chosen them (missing = the classic five).
    if (t.rows) tr.packed(9, t.rows.map((id) => numberOf('drumRow', id)).filter((n): n is number => n !== undefined));
    r.rec(15, tr);
  }
  // Named sections (C5), one record each: start, bars, name.
  for (const s of song.sections ?? []) {
    const sr = new Rec();
    if (s.start) sr.num(1, s.start);
    sr.num(2, s.bars);
    sr.text(3, s.name);
    r.rec(16, sr);
  }
  if (song.style) r.text(STYLE_NO, song.style);

  const body = r.out.bytes;
  const check = fnv(body) & 0xffff;
  return SHARE_LETTER + toB64([...body, check >> 8, check & 255]);
}

/** The link for a song on a site (for example "https://loopbox.party/"). */
export function shareLink(song: Song, site: string): string {
  return `${site.replace(/#.*$/, '')}#s=${writeShare(song)}`;
}

/* ---------- reading ---------- */

class Ctx {
  notices: Notice[] = [];
  private said = new Set<string>();
  pool: (Cells | null)[] = [];
  used = new Set<number>();
  nextNew = 0;
  bars = 0;

  note(kind: Notice['kind'], what: string): void {
    const k = kind + what;
    if (this.said.has(k)) return;
    this.said.add(k);
    this.notices.push({ kind, what });
  }
  newer(): void {
    this.note('newer', 'This song was made with a newer version of Loopbox; some parts of it were left out');
  }
}

function readPatterns(ctx: Ctx, b: In, songPer: number): void {
  while (!b.done()) {
    const head = b.u();
    const kind = head & 3;
    if (head >= 16) throw new Newer();
    const bars = head & 4 ? b.u() : 1;
    const grid = head & 8 ? b.u() : undefined;
    const per = grid ?? songPer;
    if (bars > SHARE_LIMITS.bars) throw new TooBig();
    let cells: number[] = [];
    let lengths: Map<number, number> | undefined;
    let ok = bars >= 1 && per >= 1;
    if (kind === 0) {
      const pic = b.blob();
      let i = 0;
      while (!pic.done()) {
        const x = pic.byte();
        for (let bit = 0; bit < 8; bit++) if (x & (1 << bit)) cells.push(i * 8 + bit);
        i++;
      }
    } else {
      const back = kind === 2 ? b.u() : 0;
      const count = b.u();
      if (count > b.left()) throw new Cut();
      let prev = -1;
      for (let k = 0; k < count; k++) {
        const c = prev < 0 ? b.u() : prev + b.u() + 1;
        cells.push(c);
        prev = c;
      }
      if (kind === 2) {
        const q = back >= 1 ? ctx.pool[ctx.pool.length - back] : undefined;
        if (!q || q.bars !== bars || q.per !== per || q.lengths?.size) ok = false;
        else cells = difference(cells, q.cells);
      }
      if (kind === 3) {
        lengths = new Map();
        for (const cell of cells) {
          const length = b.u();
          if (length > per * bars - cell % (per * bars)) ok = false;
          if (length) lengths.set(cell, length);
        }
      }
    }
    if (cells.some((c) => c >= SHARE_LIMITS.cells)) ok = false;
    ctx.pool.push(ok ? { bars, per, cells, ...(lengths?.size ? { lengths } : {}), ...(grid !== undefined ? { grid } : {}) } : null);
  }
}

function stored(ctx: Ctx, d: InstrumentDef, p: Cells): StoredPattern {
  const steps = p.bars * p.per;
  const on: Record<string, number[]> = {};
  const lengths: NonNullable<StoredPattern['lengths']> = {};
  for (const c of p.cells) {
    const row = Math.floor(c / steps);
    let key: string | undefined;
    if (d.kind === 'drum') {
      const id = idOf('drumRow', row + 1);
      key = id && kitOf(d).some((x) => x.id === id) ? id : undefined;
    } else key = String(row);
    if (key === undefined) {
      ctx.note('dropped', `${d.label}: notes in a row this instrument does not have were left out`);
      continue;
    }
    (on[key] ??= []).push(c % steps);
    const gate = p.lengths?.get(c);
    if (gate !== undefined && d.kind === 'notes') (lengths[key] ??= []).push([c % steps, gate]);
  }
  return Object.keys(lengths).length ? { len: steps, on, lengths } : { len: steps, on };
}

function readEffect(ctx: Ctx, b: In): Obj {
  const out: Obj = {};
  let len: number | undefined;
  let from = 0;
  let bars: number | undefined;
  for (const f of fieldsOf(b)) {
    if (f.v === undefined) { ctx.newer(); continue; }
    if (f.no === 1) out.type = idOf('effect', f.v) ?? `effect ${f.v}`;
    else if (f.no === 2) out.amount = f.v / 1000;
    else if (f.no === 3) { if (f.v >= 1) out.extra = (f.v - 1) / 1000; }
    else if (f.no === 4) from = f.v;
    else if (f.no === 5) len = f.v;
    else if (f.no === 6) out.bar = f.v;
    else if (f.no === 7) bars = f.v;
    else if (f.no === 8 && MOVES[f.v]) out.move = MOVES[f.v];
    else if (f.no === 9) out.speed = f.v / 1000;
    else ctx.newer();
  }
  out.amount ??= 0;
  if (len !== undefined) out.span = { from, to: from + len };
  if (bars !== undefined) {
    out.bar ??= 0;
    out.to = (out.bar as number) + bars;
  }
  return out;
}

function effectList(ctx: Ctx, list: Obj[], f: Field, where: string): void {
  if (!f.b) return ctx.newer();
  if (list.length >= SHARE_LIMITS.effects) return ctx.note('dropped', `Some effects on ${where} were left out: a list holds at most ${SHARE_LIMITS.effects}`);
  list.push(readEffect(ctx, f.b));
}

function readSound(ctx: Ctx, type: string, d: InstrumentDef | undefined, b: In): Obj {
  let baseName: string | undefined;
  let name: string | undefined;
  let edited = false;
  let fromName: string | undefined;
  let sound: SoundSettings = {};
  const later: (() => void)[] = [];
  for (const f of fieldsOf(b)) {
    if (f.no === 1 && f.v !== undefined) {
      const id = idOf('sound', f.v);
      const [inst, preset] = id ? id.split('/') : [];
      if (d && inst === type && preset && Object.prototype.hasOwnProperty.call(d.presets, preset)) {
        baseName = preset;
        sound = { ...d.presets[preset]! };
      } else ctx.newer();
    } else if (f.no === 2 && f.b) name = fromUtf8(f.b.rest());
    else if (f.no === 3 && f.v !== undefined) edited = f.v === 1;
    else if (f.no === 4 && f.v !== undefined) {
      const v = f.v;
      later.push(() => {
        if (v === 0) delete sound.wave;
        else {
          const w = idOf('wave', v);
          if (w) sound.wave = w as SoundSettings['wave'];
          else ctx.newer();
        }
      });
    } else if (f.no === 9 && f.b) {
      const sample = fromUtf8(f.b.rest());
      later.push(() => { sound.sample = sample; });
    } else if (f.no === 5 && f.b) {
      const list = packedOf(f.b);
      later.push(() => {
        for (let i = 0; i + 1 < list.length; i += 2) {
          const key = idOf('setting', list[i]!);
          if (key) sound[key] = list[i + 1]! / 1000;
          else ctx.newer();
        }
      });
    } else if (f.no === 6 && f.b) {
      const list = packedOf(f.b);
      later.push(() => {
        for (const no of list) {
          const key = idOf('setting', no);
          if (key) delete sound[key];
        }
      });
    } else if (f.no === 7 && f.b) {
      const list = packedOf(f.b).map((v) => v / 1000);
      later.push(() => { sound.partials = list; });
    } else if (f.no === 8 && f.b) fromName = fromUtf8(f.b.rest());
    else ctx.newer();
  }
  for (const fn of later) fn();
  const out: Obj = { sound, soundName: edited ? null : name ?? baseName ?? null };
  const from = fromName ?? baseName;
  if (from !== undefined) out.from = from;
  return out;
}

function readBlocks(ctx: Ctx, d: InstrumentDef, b: In): { pats: StoredPattern[]; blocks: Obj[] } {
  const pats: StoredPattern[] = [];
  const local = new Map<number, number>();
  const blocks: Obj[] = [];
  let cursor = 0;
  while (!b.done()) {
    const head = b.u();
    const type = head & 3;
    const n = Math.floor(head / 4);
    if (type === 3) {
      cursor += n + 1;
      if (cursor > SHARE_LIMITS.bars) throw new TooBig();
      continue;
    }
    const count = type === 1 ? b.u() + 2 : 1;
    let on = true;
    let code: string | undefined;
    const fx: Obj[] = [];
    if (type === 2) {
      for (const f of fieldsOf(b.blob())) {
        if (f.no === 1 && f.v !== undefined) on = f.v !== 1;
        else if (f.no === 3 && f.b) code = fromUtf8(f.b.rest());
        else if (f.no === 2) effectList(ctx, fx, f, `${d.label}, bar ${cursor + 1}`);
        else ctx.newer();
      }
    }
    let pi: number;
    if (n === 0) pi = ctx.nextNew++;
    else pi = ctx.used.has(n - 1) ? n - 1 : -1;
    const p = pi >= 0 ? ctx.pool[pi] : undefined;
    if (!p) {
      ctx.note('dropped', `${d.label}: a block whose notes are missing was left out`);
      cursor += count;
      continue;
    }
    ctx.used.add(pi);
    let li = local.get(pi);
    if (li === undefined) {
      li = pats.length;
      pats.push(stored(ctx, d, p));
      local.set(pi, li);
    }
    for (let k = 0; k < count; k++) {
      const e: Obj = { p: li, start: cursor, bars: p.bars };
      if (p.grid !== undefined) e.grid = p.grid;
      if (!on) e.on = false;
      if (code !== undefined) e.code = code;
      if (fx.length) e.fx = fx;
      blocks.push(e);
      cursor += p.bars;
      if (cursor > SHARE_LIMITS.bars) throw new TooBig();
    }
  }
  return { pats, blocks };
}

function readTrack(ctx: Ctx, b: In): Obj {
  const out: Obj = {};
  let d: InstrumentDef | undefined;
  let type = '';
  const fx: Obj[] = [];
  for (const f of fieldsOf(b)) {
    if (f.no === 1 && f.v !== undefined) {
      type = idOf('instrument', f.v) ?? `instrument ${f.v}`;
      d = INSTRUMENTS[type];
      out.type = type;
    } else if (f.no === 3 && f.b) Object.assign(out, readSound(ctx, type, d, f.b));
    else if (f.no === 4 && f.v !== undefined) out.vol = unzig(f.v) / 10;
    else if (f.no === 5 && f.v !== undefined) out.mute = f.v === 1;
    else if (f.no === 6 && f.v !== undefined) out.solo = f.v === 1;
    else if (f.no === 7) effectList(ctx, fx, f, d?.label ?? 'an instrument');
    else if (f.no === 8 && f.b) {
      if (d) Object.assign(out, readBlocks(ctx, d, f.b));
    } else if (f.no === 9 && f.b) out.rows = packedOf(f.b).map((n) => idOf('drumRow', n) ?? `row ${n}`);
    else ctx.newer();
  }
  if (fx.length) out.fx = fx;
  if (!out.blocks) out.blocks = [];
  return out;
}

function readBody(ctx: Ctx, inp: In): Obj {
  const raw: Obj = {};
  const tracks: Obj[] = [];
  const fx: Obj[] = [];
  const barFx: Obj[] = [];
  const sections: Obj[] = [];
  let beats: number | undefined;
  let unit: number | undefined;
  for (const f of fieldsOf(inp)) {
    const v = f.v;
    switch (f.no) {
      case 1: if (f.b) raw.title = fromUtf8(f.b.rest()); else ctx.newer(); break;
      case 2: raw.bpm = v; break;
      case 3: if (v !== undefined) raw.swing = v / 1000; break;
      case 4: raw.key = v; break;
      case 5: if (v !== undefined) raw.scale = idOf('scale', v) ?? `scale ${v}`; break;
      case 6: beats = v; break;
      case 7: unit = v; break;
      case 8: if (f.b) raw.prog = packedOf(f.b); else ctx.newer(); break;
      case 9: raw.stepsPerBar = v; break;
      case 10: if (v !== undefined) raw.master = unzig(v) / 10; break;
      case 11:
        if (v !== undefined && v > SHARE_LIMITS.bars) throw new TooBig();
        raw.length = v;
        break;
      case 12: effectList(ctx, fx, f, 'the whole song'); break;
      case 13: effectList(ctx, barFx, f, 'a bar of the song'); break;
      case 14: {
        if (!f.b) { ctx.newer(); break; }
        const meter = { beats: beats ?? 4, unit: unit ?? 4 };
        const per = typeof raw.stepsPerBar === 'number' ? raw.stepsPerBar : defaultGrid(meter);
        readPatterns(ctx, f.b, per);
        break;
      }
      case 15:
        if (!f.b) { ctx.newer(); break; }
        if (tracks.length >= SHARE_LIMITS.tracks) throw new TooBig();
        tracks.push(readTrack(ctx, f.b));
        break;
      case 16: {
        if (!f.b) { ctx.newer(); break; }
        const sec: Obj = { start: 0 };
        for (const g of fieldsOf(f.b)) {
          if (g.no === 1) sec.start = g.v;
          else if (g.no === 2) sec.bars = g.v;
          else if (g.no === 3 && g.b) sec.name = fromUtf8(g.b.rest());
          else ctx.newer();
        }
        sections.push(sec);
        break;
      }
      case STYLE_NO: if (f.b) raw.style = fromUtf8(f.b.rest()); else ctx.newer(); break;
      default: ctx.newer();
    }
  }
  if (sections.length) raw.sections = sections;
  if (beats !== undefined || unit !== undefined) raw.meter = { beats: beats ?? 4, unit: unit ?? 4 };
  if (fx.length) raw.fx = fx;
  if (barFx.length) raw.barFx = barFx;
  raw.tracks = tracks;
  return raw;
}

/** The share code inside whatever was pasted: a whole link, "#s=…", or the code alone. */
function codeOf(text: string): string {
  let s = text.replace(/\s+/g, '');
  const at = s.indexOf('#s=');
  if (at >= 0) s = s.slice(at + 3);
  else if (s.startsWith('s=')) s = s.slice(2);
  const amp = s.indexOf('&');
  return amp >= 0 ? s.slice(0, amp) : s;
}

/** Opens a shared song: a link or a code. Never throws. */
export function readShare(text: string): ReadResult {
  const refuse = (reason: Refusal): ReadResult => ({ ok: false, reason });
  if (typeof text !== 'string') return refuse('not-a-song');
  if (text.length > SHARE_LIMITS.chars * 2) return refuse('too-big');
  const code = codeOf(text);
  if (!code) return refuse('empty');
  if (code.length > SHARE_LIMITS.chars) return refuse('too-big');
  const letter = code[0]!;
  if (letter !== SHARE_LETTER) return refuse(/[B-Z]/.test(letter) ? 'newer' : 'not-a-song');
  const bytes = fromB64(code.slice(1));
  if (!bytes) return refuse('not-a-song');
  if (bytes.length < 3) return refuse('cut-off');
  const body = bytes.slice(0, -2);
  const check = fnv(body) & 0xffff;
  if (bytes[bytes.length - 2] !== check >> 8 || bytes[bytes.length - 1] !== (check & 255)) return refuse('cut-off');
  const ctx = new Ctx();
  let raw: Obj;
  try {
    raw = readBody(ctx, new In(body));
  } catch (e) {
    if (e instanceof Newer) return refuse('newer');
    if (e instanceof TooBig) return refuse('too-big');
    return refuse('not-a-song');
  }
  const r = readSong(raw);
  return r.ok ? { ok: true, song: r.song, notices: [...ctx.notices, ...r.notices] } : r;
}
