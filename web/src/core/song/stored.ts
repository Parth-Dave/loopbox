/* The small stored form of a song (docs/redesign/07, "Only what differs is
   written"; rule R11). Browser storage keeps one record for the song's
   settings and one per instrument; an edit rewrites one instrument, so that
   record is kept small:

   - values equal to their default are left out;
   - each different pattern is written once, as the steps that are on in each
     row, and blocks point at it by number;
   - a block that follows the one before, is on, one bar long and has no
     effects is just that number;
   - block and effect ids are not stored; the reader makes new ones.

   core/song/read.ts reads this form and the older full form alike. */
import { isDrumPattern, type Pattern } from '../patterns';
import { notesOf } from '../notes';
import { SONG_FIELDS, TRACK_FIELDS } from './fields';
import type { StoredPattern } from './read';
import type { BlockEffect, EffectUse, Song, Track } from './types';

type Obj = Record<string, unknown>;

/** The song's settings record: the song without its instruments, plus their ids in order. */
export interface StoredMeta extends Obj {
  trackIds: string[];
}

export interface StoredTrack extends Obj {
  id: string;
  type: string;
  pats: StoredPattern[];
  blocks: (number | Obj)[];
}

function withoutId<T extends EffectUse>(f: T): Obj {
  const { id: _id, ...rest } = f;
  return rest;
}

export function packPattern(p: Pattern): StoredPattern {
  const on: Record<string, number[]> = {};
  const lengths: NonNullable<StoredPattern['lengths']> = {};
  let len = 0;
  const add = (key: string, lane: number[]): void => {
    len = Math.max(len, lane.length);
    const notes = notesOf(lane);
    if (notes.length) on[key] = notes.map((note) => note.step);
    const gates = notes.flatMap(({ step, length }) => length === undefined ? [] : [[step, length] as [number, number]]);
    if (gates.length) lengths[key] = gates;
  };
  if (isDrumPattern(p)) for (const k of Object.keys(p)) add(k, p[k]!);
  else p.forEach((lane, i) => add(String(i), lane));
  return Object.keys(lengths).length ? { len, on, lengths } : { len, on };
}

export function packTrack(t: Track): StoredTrack {
  const { id, type, soundName, from, sound, blocks, fx, ...rest } = t;
  const out: Obj = {};
  // Fields this version does not know are written back as they came (rule R7).
  for (const [k, v] of Object.entries(rest)) {
    const f = TRACK_FIELDS.find((x) => x.key === k);
    if (!f) out[k] = v;
    else if (v !== f.def) out[k] = v;
  }
  out.id = id;
  out.type = type;
  if (soundName !== null) out.soundName = soundName;
  if (from !== undefined) out.from = from;
  out.sound = sound;
  if (fx?.length) out.fx = fx.map(withoutId);

  const pats: StoredPattern[] = [];
  const byObject = new Map<Pattern, number>();
  const byText = new Map<string, number>();
  let next = 0;
  out.blocks = blocks.map((b) => {
    const { id: _id, start, bars, on, grid, pattern, fx: bfx, ...more } = b;
    let p = byObject.get(pattern);
    if (p === undefined) {
      const packed = packPattern(pattern);
      const text = JSON.stringify(packed);
      p = byText.get(text);
      if (p === undefined) {
        p = pats.length;
        pats.push(packed);
        byText.set(text, p);
      }
      byObject.set(pattern, p);
    }
    const e: Obj = { ...more };
    if (start !== next) e.start = start;
    next = start + bars;
    if (bars !== 1) e.bars = bars;
    if (!on) e.on = false;
    if (grid !== undefined) e.grid = grid;
    if (bfx?.length) e.fx = bfx.map((f: BlockEffect) => withoutId(f));
    return Object.keys(e).length ? { p, ...e } : p;
  });
  out.pats = pats;
  return out as StoredTrack;
}

export function packMeta(song: Song): StoredMeta {
  const { tracks, fx, barFx, ...rest } = song;
  const out: Obj = {};
  for (const [k, v] of Object.entries(rest)) {
    const f = SONG_FIELDS.find((x) => x.key === k);
    if (f && !f.optional && v === f.def) continue;
    out[k] = v;
  }
  if (fx?.length) out.fx = fx.map(withoutId);
  if (barFx?.length) out.barFx = barFx.map(withoutId);
  out.trackIds = tracks.map((t) => t.id);
  return out as StoredMeta;
}
