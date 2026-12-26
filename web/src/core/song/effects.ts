/* Effects in a song: where each one sits, which ones are heard on a step, and the
   ways to add, change, move and remove them. Every function takes a song and
   returns a new one, like core/song/actions.ts, so undo and saving just work.

   Places: the whole song, a run of the song's bars (every instrument), all of an
   instrument or a run of its bars, a block, a bar of a block, a step.
   Different effects stack. When the same effect is set at more than one place, the
   smaller place is heard (docs/redesign/14, E2):
     - on the song's bars, the shorter run wins; on the same bars, the one on one
       instrument wins over the one on every instrument;
     - an effect on a block's notes (block, bar of a block, step) wins over all of those,
       and inside a block the narrower span wins.
   A step can so change or switch off (amount 0) what its block sets, and "bar 12, every
   instrument" is heard over what an instrument sets for the whole song (13, D1).
   On one instrument (or on every instrument) runs of one kind never overlap: placing one joins
   a run with the same settings and trims one with others (14, E3). One on all bars stays whole
   under a run, so the bars around it sound as they did; placed on all bars, it replaces the runs. */
import { effect } from '../audio/effects/registry';
import { instrument } from '../audio/instruments';
import { blockAt, blockById, gridOf, trackById, trackName } from './actions';
import { milli } from './fields';
import { fxId, isBarSpan } from './fxlist';
import type { BarEffect, Block, BlockEffect, EffectUse, Song, Span, Track, TrackEffect } from './types';

export type FxLevel = 'song' | 'songBar' | 'track' | 'block' | 'bar' | 'step';

/** Where an effect sits. `barInBlock` and `step` count inside the block. `bar` and `to` are
    song bars (`to` not included): a run of the song's bars, every instrument (no `to`: one
    bar), or a run of an instrument's bars (no `bar`: all of it). */
export type FxTarget =
  | { level: 'song' }
  | { level: 'songBar'; bar: number; to?: number }
  | { level: 'track'; trackId: string; bar?: number; to?: number }
  | { level: 'block'; trackId: string; blockId: string }
  | { level: 'bar'; trackId: string; blockId: string; barInBlock: number }
  | { level: 'step'; trackId: string; blockId: string; step: number };

/** An effect that is heard at some point, and the level it came from. */
export interface Heard {
  use: EffectUse;
  level: FxLevel;
  /** Start and end in song bars, including fractional bars for block steps. */
  from: number;
  to: number;
}

/** Used by the picker and every placement path, including move, copy and drag. */
export function effectFits(song: Song, target: FxTarget, type: string): boolean {
  const def = effect(type);
  if (!def) return false;
  const scope = target.level === 'track' && target.bar !== undefined ? 'run' : target.level;
  if (def.scopes && !def.scopes.includes(scope)) return false;
  const track = 'trackId' in target ? trackById(song, target.trackId) : undefined;
  return !def.skipDrums || !track || instrument(track.type).kind !== 'drum';
}

const plain = (u: EffectUse): EffectUse => {
  const out: EffectUse = { id: u.id, type: u.type, amount: u.amount };
  if (u.extra !== undefined) out.extra = u.extra;
  if (u.move) out.move = u.move;
  if (u.speed !== undefined) out.speed = u.speed;
  return out;
};

/** The level of an effect on a block. */
export function blockFxLevel(f: BlockEffect, grid: number): 'block' | 'bar' | 'step' {
  if (!f.span) return 'block';
  return isBarSpan(f.span, grid) ? 'bar' : 'step';
}

function spanOf(target: FxTarget, grid: number): { from: number; to: number } | undefined {
  if (target.level === 'bar') return { from: target.barInBlock * grid, to: (target.barInBlock + 1) * grid };
  if (target.level === 'step') return { from: target.step, to: target.step + 1 };
  return undefined;
}

const sameSpan = (a?: { from: number; to: number }, b?: { from: number; to: number }): boolean =>
  (!a && !b) || (!!a && !!b && a.from === b.from && a.to === b.to);

/* ---------- reading ---------- */

/**
 * What is heard on one step of one instrument: each effect type at most once,
 * the innermost level winning. `bar` is the song bar; `step` counts in the
 * block's grid from the block's start. Effects with amount 0 are switched off.
 */
export function effectsAt(song: Song, track: Track, bar: number, step = -1): Map<string, Heard> {
  const out = new Map<string, Heard>();
  const put = (u: EffectUse, level: FxLevel, from: number, to: number, run = false): void => {
    const def = effect(u.type);
    if (!def || (def.skipDrums && instrument(track.type).kind === 'drum')) return;
    if (def.scopes && !def.scopes.includes(run ? 'run' : level)) return;
    out.set(u.type, { use: u, level, from, to });
  };
  // On the song's bars: longer runs first, and every instrument before one, so the smaller place wins.
  const outer: { u: EffectUse; level: FxLevel; from: number; to: number; one: number; run?: boolean }[] = [];
  for (const u of song.fx ?? []) outer.push({ u, level: 'song', from: 0, to: song.length, one: 0 });
  for (const u of track.fx ?? []) {
    const r = trackRun(song, u);
    if (bar >= r.from && bar < r.to) outer.push({ u, level: 'track', from: r.from, to: r.to, one: 1, run: !r.all });
  }
  for (const u of song.barFx ?? []) if (bar >= u.bar && bar < barEnd(u)) outer.push({ u, level: 'songBar', from: u.bar, to: barEnd(u), one: 0 });
  outer.sort((a, b) => (b.to - b.from) - (a.to - a.from) || a.one - b.one);
  for (const o of outer) put(o.u, o.level, o.from, o.to, o.run);
  const block = blockAt(track, bar);
  if (block?.fx) {
    const grid = gridOf(song, block);
    const at = step >= 0 ? step : (bar - block.start) * grid;
    // Wider spans first, so the narrower (inner) ones win.
    const hits = block.fx
      .filter((f) => !f.span || (at >= f.span.from && at < f.span.to))
      .sort((a, b) => width(b, block, grid) - width(a, block, grid) || RANK[blockFxLevel(a, grid)] - RANK[blockFxLevel(b, grid)]);
    for (const f of hits) put(f, blockFxLevel(f, grid), block.start + (f.span?.from ?? 0) / grid, block.start + (f.span ? f.span.to / grid : block.bars));
  }
  for (const [k, h] of out) if (!(h.use.amount > 0) || !effect(k)) out.delete(k);
  return out;
}

/** On a one-bar block a bar is as wide as the block: the bar is still the inner one. */
const RANK = { block: 0, bar: 1, step: 2 } as const;

function width(f: BlockEffect, block: Block, grid: number): number {
  return f.span ? f.span.to - f.span.from : block.bars * grid;
}

/** The end of a run of the song's bars (not included). */
const barEnd = (f: BarEffect): number => f.to ?? f.bar + 1;

/** The bars an effect on an instrument covers. */
function trackRun(song: Song, f: TrackEffect): { from: number; to: number; all: boolean } {
  return f.bar === undefined ? { from: 0, to: song.length, all: true } : { from: f.bar, to: f.to ?? f.bar + 1, all: false };
}

/** The effects set at this place (the chips shown for it). For a run of the song's bars, the
    ones covering it; for an instrument, all of its own; for a run of its bars, the ones covering it. */
export function effectsOn(song: Song, target: FxTarget): EffectUse[] {
  if (target.level === 'song') return song.fx ?? [];
  if (target.level === 'songBar') {
    const to = target.to ?? target.bar + 1;
    return (song.barFx ?? []).filter((f) => f.bar <= target.bar && barEnd(f) >= to);
  }
  const t = trackById(song, target.trackId);
  if (!t) return [];
  if (target.level === 'track') {
    if (target.bar === undefined) return t.fx ?? [];
    const from = target.bar;
    const to = target.to ?? from + 1;
    return (t.fx ?? []).filter((f) => {
      const r = trackRun(song, f);
      return r.from <= from && r.to >= to;
    });
  }
  const b = blockById(t, target.blockId);
  if (!b) return [];
  const span = spanOf(target, gridOf(song, b));
  return (b.fx ?? []).filter((f) => sameSpan(f.span, span));
}

/** Where the effect with this id sits, and the effect itself. */
export function findEffect(song: Song, id: string): { use: EffectUse; target: FxTarget } | null {
  for (const u of song.fx ?? []) if (u.id === id) return { use: u, target: { level: 'song' } };
  for (const u of song.barFx ?? []) {
    if (u.id !== id) continue;
    return { use: u, target: barEnd(u) === u.bar + 1 ? { level: 'songBar', bar: u.bar } : { level: 'songBar', bar: u.bar, to: barEnd(u) } };
  }
  for (const t of song.tracks) {
    for (const u of t.fx ?? []) {
      if (u.id !== id) continue;
      return { use: u, target: u.bar === undefined ? { level: 'track', trackId: t.id } : { level: 'track', trackId: t.id, bar: u.bar, to: u.to ?? u.bar + 1 } };
    }
    for (const b of t.blocks) {
      for (const f of b.fx ?? []) {
        if (f.id !== id) continue;
        const grid = gridOf(song, b);
        const level = blockFxLevel(f, grid);
        const base = { trackId: t.id, blockId: b.id };
        if (level === 'block') return { use: f, target: { level, ...base } };
        if (level === 'bar') return { use: f, target: { level, ...base, barInBlock: f.span!.from / grid } };
        return { use: f, target: { level, ...base, step: f.span!.from } };
      }
    }
  }
  return null;
}

/* ---------- changing ---------- */

function mapTrack(song: Song, trackId: string, f: (t: Track) => Track): Song {
  let changed = false;
  const tracks = song.tracks.map((t) => {
    if (t.id !== trackId) return t;
    const n = f(t);
    if (n !== t) changed = true;
    return n;
  });
  return changed ? { ...song, tracks } : song;
}

function setList<T extends object, K extends keyof T>(o: T, key: K, list: unknown[] | undefined): T {
  const next = { ...o };
  if (list?.length) (next as Record<K, unknown>)[key] = list;
  else delete next[key];
  return next;
}

/** Does this place exist in the song? */
function valid(song: Song, target: FxTarget): boolean {
  if (target.level === 'song') return true;
  const runOk = (bar: number, to: number | undefined): boolean =>
    Number.isInteger(bar) && bar >= 0 && bar < song.length && (to === undefined || (Number.isInteger(to) && to > bar && to <= song.length));
  if (target.level === 'songBar') return runOk(target.bar, target.to);
  const t = trackById(song, target.trackId);
  if (!t) return false;
  if (target.level === 'track') return target.bar === undefined || runOk(target.bar, target.to);
  const b = blockById(t, target.blockId);
  if (!b) return false;
  const grid = gridOf(song, b);
  if (target.level === 'bar') return Number.isInteger(target.barInBlock) && target.barInBlock >= 0 && target.barInBlock < b.bars;
  if (target.level === 'step') return Number.isInteger(target.step) && target.step >= 0 && target.step < b.bars * grid;
  return true;
}

/** Puts an effect use at a place. An effect of the same kind already there is replaced. */
function place(song: Song, target: FxTarget, use: EffectUse): Song {
  if (!valid(song, target) || !effectFits(song, target, use.type)) return song;
  const u = plain(use);
  if (target.level === 'song' || target.level === 'songBar' || target.level === 'track') return placeRun(song, target, u);
  return mapTrack(song, target.trackId, (t) => {
    return {
      ...t,
      blocks: t.blocks.map((b) => {
        if (b.id !== target.blockId) return b;
        const span = spanOf(target, gridOf(song, b));
        const f: BlockEffect = span ? { ...u, span } : u;
        return setList(b, 'fx', [...(b.fx ?? []).filter((o) => !(o.type === u.type && sameSpan(o.span, span))), f]);
      }),
    };
  });
}

/** A run of the song's bars, on one instrument or on every one (`scope` null). `all`: the whole
    song as it grows (the song's effects, or all of an instrument). */
export interface Run {
  scope: string | null;
  from: number;
  to: number;
  all: boolean;
}

/** The run an effect on the song's bars covers, or null for an effect on a block's notes. */
export function runOf(song: Song, target: FxTarget): Run | null {
  if (target.level === 'song') return { scope: null, from: 0, to: song.length, all: true };
  if (target.level === 'songBar') return { scope: null, from: target.bar, to: target.to ?? target.bar + 1, all: false };
  if (target.level === 'track') {
    return target.bar === undefined
      ? { scope: target.trackId, from: 0, to: song.length, all: true }
      : { scope: target.trackId, from: target.bar, to: target.to ?? target.bar + 1, all: false };
  }
  return null;
}

/** The place for a run: the whole song, "bars 3–4, every instrument", all of Bass, "Bass, bars 3–8". */
export function runTarget(run: Run): FxTarget {
  if (run.scope === null) {
    if (run.all) return { level: 'song' };
    return run.to === run.from + 1 ? { level: 'songBar', bar: run.from } : { level: 'songBar', bar: run.from, to: run.to };
  }
  return run.all ? { level: 'track', trackId: run.scope } : { level: 'track', trackId: run.scope, bar: run.from, to: run.to };
}

/** Every effect on the song's bars with this scope, with its run. */
function runsIn(song: Song, scope: string | null): { use: EffectUse; run: Run }[] {
  if (scope === null) {
    return [
      ...(song.fx ?? []).map((use) => ({ use, run: { scope, from: 0, to: song.length, all: true } })),
      ...(song.barFx ?? []).map((use) => ({ use, run: { scope, from: use.bar, to: barEnd(use), all: false } })),
    ];
  }
  const t = trackById(song, scope);
  return (t?.fx ?? []).map((use) => ({ use, run: { ...trackRun(song, use), scope } }));
}

/** Writes back every effect of one scope on the song's bars. */
function writeRuns(song: Song, scope: string | null, items: { use: EffectUse; run: Run }[]): Song {
  const byStart = (a: { run: Run }, b: { run: Run }): number => a.run.from - b.run.from;
  if (scope === null) {
    const whole = items.filter((x) => x.run.all).map((x) => plain(x.use));
    const bars: BarEffect[] = items
      .filter((x) => !x.run.all)
      .sort(byStart)
      .map((x) => (x.run.to === x.run.from + 1 ? { ...plain(x.use), bar: x.run.from } : { ...plain(x.use), bar: x.run.from, to: x.run.to }));
    return setList(setList(song, 'fx', whole), 'barFx', bars);
  }
  const all = items.filter((x) => x.run.all).map((x) => plain(x.use) as TrackEffect);
  const runs = items.filter((x) => !x.run.all).sort(byStart).map((x): TrackEffect => ({ ...plain(x.use), bar: x.run.from, to: x.run.to }));
  return mapTrack(song, scope, (t) => setList(t, 'fx', [...all, ...runs]));
}

const sameSettings = (a: EffectUse, b: EffectUse): boolean => a.amount === b.amount && a.extra === b.extra && a.move === b.move && a.speed === b.speed;

/**
 * Puts an effect on a run of the song's bars (14, E3): an effect of the same kind on the same
 * scope with the same settings that touches or overlaps it joins it; one with other settings
 * gives way on the bars they share (it is trimmed, split in two, or goes).
 */
function placeRun(song: Song, target: FxTarget, u: EffectUse): Song {
  const run = runOf(song, target)!;
  const others = runsIn(song, run.scope).filter((x) => x.use.id !== u.id);
  const keep = others.filter((x) => x.use.type !== u.type);
  let same = others.filter((x) => x.use.type === u.type);
  let mine = { ...run };
  for (let again = true; again; ) {
    again = false;
    for (const o of same) {
      if (!sameSettings(o.use, u) || o.run.from > mine.to || mine.from > o.run.to) continue;
      mine = { ...mine, from: Math.min(mine.from, o.run.from), to: Math.max(mine.to, o.run.to), all: mine.all || o.run.all };
      same = same.filter((x) => x !== o);
      again = true;
      break;
    }
  }
  if (mine.all) mine = { ...mine, from: 0, to: song.length };
  const rest: { use: EffectUse; run: Run }[] = [];
  for (const o of same) {
    // One on all bars (the whole song, all of an instrument) stays whole under a run: the run is
    // shorter, so it is heard on its bars, and the other bars sound as they did.
    if (!(o.run.from < mine.to && mine.from < o.run.to) || (o.run.all && !mine.all)) {
      rest.push(o);
      continue;
    }
    if (mine.all) continue;
    const pieces = [
      { from: o.run.from, to: mine.from },
      { from: mine.to, to: o.run.to },
    ].filter((x) => x.to > x.from);
    pieces.forEach((x, i) => rest.push({ use: { ...o.use, id: i === 0 ? o.use.id : fxId() }, run: { scope: run.scope, from: x.from, to: x.to, all: false } }));
  }
  return writeRuns(song, run.scope, [...keep, ...rest, { use: u, run: mine }]);
}

/** Takes the effect with this id out of the song, wherever it is. */
export function removeEffect(song: Song, id: string): Song {
  const at = findEffect(song, id);
  if (!at) return song;
  const t = at.target;
  if (t.level === 'song') return setList(song, 'fx', (song.fx ?? []).filter((f) => f.id !== id));
  if (t.level === 'songBar') return setList(song, 'barFx', (song.barFx ?? []).filter((f) => f.id !== id));
  return mapTrack(song, t.trackId, (x) => {
    if (t.level === 'track') return setList(x, 'fx', (x.fx ?? []).filter((f) => f.id !== id));
    return { ...x, blocks: x.blocks.map((b) => (b.id === t.blockId ? setList(b, 'fx', (b.fx ?? []).filter((f) => f.id !== id)) : b)) };
  });
}

/** Adds an effect at a place, with its usual amount. If that effect is already there, the song is unchanged. */
export function addEffect(song: Song, target: FxTarget, type: string, id: string = fxId()): Song {
  const def = effect(type);
  if (!def || effectsOn(song, target).some((f) => f.type === type)) return song;
  const use: EffectUse = { id, type, amount: def.amount };
  if (def.extra) use.extra = def.extra.default;
  return place(song, target, use);
}

/** Changes an effect's amount or its extra control. */
export function setEffect(song: Song, id: string, change: { amount?: number; extra?: number; move?: import('./types').MoveId | null; speed?: number }): Song {
  const at = findEffect(song, id);
  if (!at) return song;
  const clamp = (v: number): number => milli(Math.max(0, Math.min(1, v)));
  const amount = change.amount === undefined ? at.use.amount : clamp(change.amount);
  const extra = change.extra === undefined ? at.use.extra : clamp(change.extra);
  const move = change.move === undefined ? at.use.move : change.move ?? undefined;
  const speed = !move ? undefined : change.speed === undefined ? at.use.speed : clamp(change.speed);
  if (amount === at.use.amount && extra === at.use.extra && move === at.use.move && speed === at.use.speed) return song;
  const updated = { ...at.use, amount, extra, move, speed };
  if (extra === undefined) delete updated.extra;
  if (!move) delete updated.move;
  if (speed === undefined) delete updated.speed;
  return place(song, at.target, updated);
}

/** The same effect in the same place, as another kind: Loud to Soft in the louder and softer lane (docs/redesign/10, B5). */
export function retypeEffect(song: Song, id: string, type: string): Song {
  const at = findEffect(song, id);
  if (!at || at.use.type === type || !effectFits(song, at.target, type)) return song;
  return place(removeEffect(song, id), at.target, { ...at.use, type });
}

/** Moves an effect to another place ("Applies to"). It keeps its id and settings. */
export function moveEffect(song: Song, id: string, target: FxTarget): Song {
  const at = findEffect(song, id);
  if (!at || !valid(song, target) || !effectFits(song, target, at.use.type)) return song;
  if (JSON.stringify(at.target) === JSON.stringify(target)) return song;
  return place(removeEffect(song, id), target, at.use);
}

/** The stretch of the song an effect on a block or an instrument covers, in bars from the song's start (end not included). */
export function songStretch(song: Song, id: string): { trackId: string; from: number; to: number } | null {
  const at = findEffect(song, id);
  if (at?.target.level === 'track') {
    const r = runOf(song, at.target)!;
    return { trackId: at.target.trackId, from: r.from, to: r.to };
  }
  if (!at || !('blockId' in at.target)) return null;
  const t = trackById(song, at.target.trackId);
  const b = t && blockById(t, at.target.blockId);
  if (!b) return null;
  const grid = gridOf(song, b);
  const f = at.use as BlockEffect;
  const from = f.span ? f.span.from : 0;
  const to = f.span ? f.span.to : b.bars * grid;
  return { trackId: at.target.trackId, from: b.start + from / grid, to: b.start + to / grid };
}

/** The blocks of an instrument that play somewhere in a stretch of the song. */
export function blocksIn(track: Track, from: number, to: number): Block[] {
  return track.blocks.filter((b) => b.start < to && b.start + b.bars > from);
}

/**
 * Copies an effect on a block (the whole block, a bar of it, or a step) or on a whole instrument to other instruments,
 * over the same stretch of the song, keeping its kind:
 *   - a step lands on the nearest step at the same moment in the other block's own grid;
 *   - a bar lands on that bar of the other block, even when that block is one bar long, so it
 *     stays on its bar when the block is made longer;
 *   - a whole block lands on the whole of another block lying inside the same bars, and on
 *     each shared bar of a block that only partly overlaps them.
 * An effect on a whole instrument lands on the whole of each other instrument.
 * The same effect already inside that stretch on those blocks is replaced, so the copy is what
 * is heard there on every step. An instrument with nothing playing there is left alone. The
 * copies keep the amount and extra setting.
 */
export function copyToTracks(song: Song, id: string, trackIds: readonly string[]): Song {
  const at = findEffect(song, id);
  const stretch = songStretch(song, id);
  if (!at || !stretch) return song;
  const src = at.use as BlockEffect;
  let out = song;
  if (at.target.level === 'track') {
    // An instrument's own effect (all of it, or a run of its bars) to the same bars of the others.
    // No block is needed there. The same kind on their blocks inside those bars gives way, so the
    // copy is heard on every step it covers.
    const run = runOf(song, at.target)!;
    for (const trackId of trackIds) {
      if (trackId === stretch.trackId || !trackById(out, trackId)) continue;
      const target = runTarget({ ...run, scope: trackId });
      if (!effectFits(out, target, src.type)) continue;
      out = place(out, target, { ...plain(src), id: fxId() });
      out = clearBlocksIn(out, trackId, src.type, run.all ? 0 : run.from, run.all ? Infinity : run.to);
    }
    return out;
  }
  const kind = at.target.level as 'block' | 'bar' | 'step';
  const tidy = (x: number): number => Math.round(x * 1e6) / 1e6;
  for (const trackId of trackIds) {
    if (trackId === stretch.trackId) continue;
    out = mapTrack(out, trackId, (t) => {
      if (effect(src.type)?.skipDrums && instrument(t.type).kind === 'drum') return t;
      const hit = new Set(blocksIn(t, stretch.from, stretch.to).map((b) => b.id));
      if (!hit.size) return t;
      return {
        ...t,
        blocks: t.blocks.map((b) => {
          if (!hit.has(b.id)) return b;
          const grid = gridOf(out, b);
          const total = b.bars * grid;
          const spans: (Span | undefined)[] = [];
          if (kind === 'step') {
            const one = src.span!.to - src.span!.from === 1;
            const from = Math.max(0, Math.min(total - 1, (one ? Math.round : Math.floor)(tidy((stretch.from - b.start) * grid))));
            const to = one ? from + 1 : Math.min(total, Math.max(from + 1, Math.ceil(tidy((stretch.to - b.start) * grid))));
            spans.push({ from, to });
          } else if (kind === 'block' && b.start >= stretch.from && b.start + b.bars <= stretch.to) {
            spans.push(undefined);
          } else {
            for (let bar = Math.max(b.start, stretch.from); bar < Math.min(b.start + b.bars, stretch.to); bar++) {
              spans.push({ from: (bar - b.start) * grid, to: (bar - b.start + 1) * grid });
            }
          }
          const inside = (o: BlockEffect): boolean =>
            spans.some((sp) => (!sp ? true : !!o.span && o.span.from >= sp.from && o.span.to <= sp.to));
          const kept = (b.fx ?? []).filter((o) => !(o.type === src.type && inside(o)));
          const added = spans.map((sp): BlockEffect => ({ ...plain(src), id: fxId(), ...(sp ? { span: sp } : {}) }));
          return setList(b, 'fx', [...kept, ...added]);
        }),
      };
    });
  }
  return out;
}

/** Effects of one kind on an instrument's blocks lying wholly inside bars `from` to `to` go. */
function clearBlocksIn(song: Song, trackId: string, type: string, from: number, to: number): Song {
  return mapTrack(song, trackId, (t) => ({
    ...t,
    blocks: t.blocks.map((b) => {
      if (!b.fx?.some((o) => o.type === type)) return b;
      const grid = gridOf(song, b);
      const inside = (o: BlockEffect): boolean => {
        const a = b.start + (o.span ? o.span.from / grid : 0);
        const z = b.start + (o.span ? o.span.to / grid : b.bars);
        return a >= from && z <= to;
      };
      const kept = b.fx.filter((o) => !(o.type === type && inside(o)));
      return kept.length === b.fx.length ? b : setList(b, 'fx', kept);
    }),
  }));
}

/** Changes the bars an effect on the song's bars covers (the Bars row, dragging its ends): from
    bar `from` up to `to` (not included), or all bars (`all`). */
export function setRun(song: Song, id: string, from: number, to: number, all = false): Song {
  const at = findEffect(song, id);
  const run = at && runOf(song, at.target);
  if (!run) return song;
  const lo = Math.max(0, Math.min(song.length - 1, from));
  const hi = Math.max(lo + 1, Math.min(song.length, to));
  return moveEffect(song, id, runTarget({ scope: run.scope, from: lo, to: hi, all }));
}

/** Leaves a gap: the effect is taken off bars `from` to `to` (not included) and stays, with the
    same settings, on the bars before and after, as two pieces (14, E1). */
export function takeOffBars(song: Song, id: string, from: number, to: number): Song {
  const at = findEffect(song, id);
  const run = at && runOf(song, at.target);
  if (!at || !run || to <= from) return song;
  const pieces = [
    { from: run.from, to: Math.min(run.to, from) },
    { from: Math.max(run.from, to), to: run.to },
  ].filter((x) => x.to > x.from);
  if (pieces.length === 1 && pieces[0]!.from === run.from && pieces[0]!.to === run.to) return song;
  const items = runsIn(song, run.scope).filter((x) => x.use.id !== id);
  pieces.forEach((x, i) => items.push({ use: { ...at.use, id: i === 0 ? id : fxId() }, run: { scope: run.scope, from: x.from, to: x.to, all: false } }));
  return writeRuns(song, run.scope, items);
}

/** Copies an effect to another place, with the same settings. On a block, the same kind inside
    that place gives way, so the copy is heard on every step it covers. */
export function copyEffectTo(song: Song, id: string, target: FxTarget, newId: string = fxId()): Song {
  const at = findEffect(song, id);
  if (!at || !valid(song, target) || !effectFits(song, target, at.use.type)) return song;
  if (JSON.stringify(at.target) === JSON.stringify(target)) return song;
  let out = place(song, target, { ...plain(at.use), id: newId });
  if ('blockId' in target) {
    out = mapTrack(out, target.trackId, (t) => ({
      ...t,
      blocks: t.blocks.map((b) => {
        if (b.id !== target.blockId) return b;
        const span = spanOf(target, gridOf(out, b));
        const inside = (o: BlockEffect): boolean => !span || (!!o.span && o.span.from >= span.from && o.span.to <= span.to);
        return setList(b, 'fx', (b.fx ?? []).filter((o) => o.id === newId || !(o.type === at.use.type && inside(o))));
      }),
    }));
  }
  return out;
}

/**
 * Where an effect lands when it is dropped with its start on bar `bar` of an instrument's row
 * (`trackId`), or of the bar numbers (null: every instrument). It keeps its length and kind:
 * a run of bars stays a run of as many bars; on a block, a step stays a step at the same moment
 * of its bar, a bar a bar, a block the whole block there. Null where nothing can take it (an
 * effect on a block's notes over a bar where nothing plays).
 */
export function landing(song: Song, id: string, trackId: string | null, bar: number): FxTarget | null {
  const at = findEffect(song, id);
  if (!at) return null;
  const fit = (target: FxTarget): FxTarget | null => effectFits(song, target, at.use.type) ? target : null;
  const run = runOf(song, at.target);
  if (run) {
    const len = run.all ? song.length : run.to - run.from;
    const from = Math.max(0, Math.min(song.length - len, bar));
    return fit(runTarget({ scope: trackId, from, to: from + len, all: run.all }));
  }
  const stretch = songStretch(song, id)!;
  const bars = Math.max(1, Math.ceil(stretch.to - stretch.from - 1e-9));
  const b0 = Math.max(0, Math.min(song.length - 1, bar));
  if (trackId === null) {
    const from = Math.max(0, Math.min(song.length - bars, b0));
    return fit(runTarget({ scope: null, from, to: from + bars, all: false }));
  }
  const t = trackById(song, trackId);
  const dest = t && blockAt(t, b0);
  if (!dest) return null;
  const base = { trackId, blockId: dest.id };
  if (at.target.level === 'block') return fit({ level: 'block', ...base });
  if (at.target.level === 'bar') return fit({ level: 'bar', ...base, barInBlock: b0 - dest.start });
  if (at.target.level === 'step') {
    const src = trackById(song, at.target.trackId)!;
    const sb = blockById(src, at.target.blockId)!;
    const sg = gridOf(song, sb);
    const g = gridOf(song, dest);
    const inBar = Math.min(g - 1, Math.round(((at.target.step % sg) / sg) * g));
    return fit({ level: 'step', ...base, step: (b0 - dest.start) * g + inBar });
  }
  return null;
}

/** "Drums'" or "Bass's": an instrument's name, owning something. */
export function owner(name: string): string {
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}

function nameOf(song: Song, trackId: string): string {
  const t = trackById(song, trackId);
  return t ? trackName(song, t) : 'Instrument';
}

/**
 * What letting go of a dragged effect would do, for its label: the same kind there that it
 * replaces ("replaces Lead's own Muffle there") or joins, and a smaller place that keeps its
 * own one ("Drums' own Muffle on step 3 of bar 4 still wins there").
 */
export function dropNotes(song: Song, id: string, target: FxTarget): { replaces: string | null; joins: string | null; stillWins: string | null } {
  const at = findEffect(song, id);
  const none = { replaces: null, joins: null, stillWins: null };
  if (!at) return none;
  const label = effect(at.use.type)?.label ?? 'effect';
  const probe = 'fx-drop-probe';
  const after = copyEffectTo(song, id, target, probe);
  if (after === song) return none;
  const whose = (trackId: string | null): string => (trackId ? `${owner(nameOf(song, trackId))} own ${label}` : `the ${label}`);
  const scope = 'trackId' in target ? target.trackId : null;
  const news = fxNews(song, after, at.use.type, probe, at.use);
  // The smallest place that keeps its own one is named ("step 3 of bar 4" before "bars 3–4").
  const size = (o: { use: EffectUse }): number => {
    const st = songStretch(after, o.use.id);
    return st ? st.to - st.from : Infinity;
  };
  const won = overridesOf(after, probe)
    .filter((o) => o.use.id !== id)
    .sort((a, b) => size(a) - size(b))[0];
  let stillWins: string | null = null;
  if (won) {
    const who = 'trackId' in won.target ? won.target.trackId : null;
    stillWins = `${whose(who)} on ${stretchWords(after, won.target)} still wins there`;
  }
  return {
    replaces: news === 'replaced' ? `replaces ${whose(scope)} there` : null,
    joins: news === 'joined' ? `joins ${whose(scope)} there` : null,
    stillWins,
  };
}

/** What putting `use` somewhere did to the same kind already in the song: joined one with the
    same settings, replaced (or trimmed) one with others, or nothing. For the messages. */
export function fxNews(before: Song, after: Song, type: string, id: string, use: EffectUse): 'joined' | 'replaced' | null {
  const list = (s: Song): EffectUse[] => {
    const out: EffectUse[] = [...(s.fx ?? []), ...(s.barFx ?? [])];
    for (const t of s.tracks) {
      out.push(...(t.fx ?? []));
      for (const b of t.blocks) out.push(...(b.fx ?? []));
    }
    return out.filter((u) => u.type === type && u.id !== id);
  };
  // Fields compared whatever order they were written in.
  const key = (u: EffectUse): string => JSON.stringify(Object.entries(u).sort(([x], [y]) => (x < y ? -1 : 1)));
  const now = new Map(list(after).map((u) => [u.id, key(u)]));
  const changed = list(before).filter((u) => now.get(u.id) !== key(u));
  if (!changed.length) return null;
  return changed.every((u) => sameSettings(u, use)) ? 'joined' : 'replaced';
}

/** "bars 5–6": the bars of the run that `id` joined, for "It joined with the Muffle on bars 5–6". */
export function joinedBars(before: Song, after: Song, id: string): string {
  const now = findEffect(after, id);
  const run = now && runOf(after, now.target);
  if (!now || !run) return '';
  const gone = runsIn(before, run.scope).find((r) => r.use.id !== id && r.use.type === now.use.type && sameSettings(r.use, now.use) && !findEffect(after, r.use.id));
  return gone ? barsWords(gone.run.from, gone.run.to) : '';
}

/* ---------- for the screens ---------- */

/** "bar 12" or "bars 3–8", for a run of the song's bars. */
export function barsWords(bar: number, to?: number): string {
  const end = to ?? bar + 1;
  return end > bar + 1 ? `bars ${bar + 1}–${end}` : `bar ${bar + 1}`;
}

/** "step 3 of bar 12", "bar 12", "bars 11–12": a place on a block, in the song's bar numbers. */
function blockPlaceWords(song: Song, target: FxTarget): string {
  if (!('blockId' in target)) return '';
  const t = trackById(song, target.trackId);
  const b = t && blockById(t, target.blockId);
  if (!b) return '';
  const grid = gridOf(song, b);
  if (target.level === 'step') return `step ${(target.step % grid) + 1} of bar ${b.start + Math.floor(target.step / grid) + 1}`;
  if (target.level === 'bar') return `bar ${b.start + target.barInBlock + 1}`;
  return b.bars > 1 ? `bars ${b.start + 1}–${b.start + b.bars}` : `bar ${b.start + 1}`;
}

/**
 * Where an effect is, in words read in a sentence: "Bass, bar 12", "Bass, step 3 of bar 12",
 * "Bass, bars 11–12", "all of Bass", "bar 12, every instrument", "the whole song".
 */
export function placeWords(song: Song, target: FxTarget): string {
  if (target.level === 'song') return 'the whole song';
  if (target.level === 'songBar') return `${barsWords(target.bar, target.to)}, every instrument`;
  const t = trackById(song, target.trackId);
  const name = t ? trackName(song, t) : 'Instrument';
  if (target.level === 'track') return target.bar === undefined ? `all of ${name}` : `${name}, ${barsWords(target.bar, target.to)}`;
  return `${name}, ${blockPlaceWords(song, target)}`;
}

/** The same stretch without the instrument, for "copied to bar 12 of Drums": "bar 12", "bars 11–12", "step 3 of bar 12", "all". */
export function stretchWords(song: Song, target: FxTarget): string {
  if (target.level === 'track') return target.bar === undefined ? 'all' : barsWords(target.bar, target.to);
  if (target.level === 'songBar') return barsWords(target.bar, target.to);
  if (target.level === 'song') return 'all';
  return blockPlaceWords(song, target);
}

const DEPTH: Record<FxLevel, number> = { song: 0, track: 1, songBar: 2, block: 3, bar: 4, step: 5 };

interface Cover { trackId: string | null; blockId: string | null; from: number; to: number; width: number; depth: number }

/** What an effect covers: an instrument (null: every one), a stretch of bars, and how deep its place is. */
function cover(song: Song, at: { use: EffectUse; target: FxTarget }): Cover {
  const depth = DEPTH[at.target.level];
  const t = at.target;
  const run = runOf(song, t);
  if (run || !('blockId' in t)) return { trackId: run!.scope, blockId: null, from: run!.from, to: run!.to, width: run!.to - run!.from, depth };
  const s = songStretch(song, at.use.id)!;
  return { trackId: t.trackId, blockId: t.blockId, from: s.from, to: s.to, width: s.to - s.from, depth };
}

/**
 * The same effect set at smaller places inside this one's reach, which are heard there instead
 * of it (the innermost wins): "Step 7 has its own Muffle". In song order.
 */
export function overridesOf(song: Song, id: string): { use: EffectUse; target: FxTarget }[] {
  const me = findEffect(song, id);
  if (!me) return [];
  const a = cover(song, me);
  const all: EffectUse[] = [...(song.fx ?? []), ...(song.barFx ?? [])];
  for (const t of song.tracks) {
    all.push(...(t.fx ?? []));
    for (const b of t.blocks) all.push(...(b.fx ?? []));
  }
  const out: { at: { use: EffectUse; target: FxTarget }; c: Cover }[] = [];
  for (const u of all) {
    if (u.id === id || u.type !== me.use.type) continue;
    const other = findEffect(song, u.id)!;
    const b = cover(song, other);
    const sameTrack = a.trackId === null || b.trackId === null || a.trackId === b.trackId;
    if (!sameTrack || !(b.from < a.to && a.from < b.to)) continue;
    // The order effectsAt hears them in: a block's notes over the song's bars; on the song's
    // bars the shorter run, then one instrument over every instrument; in a block the narrower span.
    let inner: boolean;
    if (a.blockId && a.blockId === b.blockId) inner = b.width < a.width || (b.width === a.width && b.depth > a.depth);
    else if (b.blockId || a.blockId) inner = !!b.blockId && !a.blockId;
    else inner = b.width < a.width || (b.width === a.width && b.trackId !== null && a.trackId === null);
    if (inner) out.push({ at: other, c: b });
  }
  return out.sort((x, y) => x.c.from - y.c.from).map((x) => x.at);
}

/** Takes several effects out of the song at once ("Use this one"). */
export function removeEffects(song: Song, ids: readonly string[]): Song {
  return ids.reduce((s, id) => removeEffect(s, id), song);
}

/** The effects on a block, for its marks: whole-block ones, and the steps each span covers. */
export function blockMarks(song: Song, block: Block): { whole: EffectUse[]; spans: { from: number; to: number; type: string; level: 'bar' | 'step' }[] } {
  const grid = gridOf(song, block);
  const whole: EffectUse[] = [];
  const spans: { from: number; to: number; type: string; level: 'bar' | 'step' }[] = [];
  for (const f of block.fx ?? []) {
    if (!effect(f.type)) continue;
    const level = blockFxLevel(f, grid);
    if (level === 'block') whole.push(f);
    else spans.push({ from: f.span!.from, to: f.span!.to, type: f.type, level });
  }
  return { whole, spans };
}

/** Effect types used anywhere in the song (the engine builds nodes only for these). */
export function typesUsed(song: Song): Set<string> {
  const out = new Set<string>();
  for (const u of song.fx ?? []) out.add(u.type);
  for (const u of song.barFx ?? []) out.add(u.type);
  for (const t of song.tracks) {
    for (const u of t.fx ?? []) out.add(u.type);
    for (const b of t.blocks) for (const u of b.fx ?? []) out.add(u.type);
  }
  return out;
}
