/* Pattern helpers for Learn's Strudel lessons: cached queryArc event summaries so Goal.met
   predicates are fast and musical (checking what a pattern plays across cycles, not just strings),
   plus mini-notation token insertion and multi-cycle preview rows.
   Layer: learn may import core and platform. */

import { blockAt, setBlockCode, trackById } from '../core/song/actions';
import { writeBlock } from '../core/strudel';
import type { Song } from '../core/song/types';
import { hits, readPattern } from '../platform/strudel/code';

export interface PEvent {
  begin: number;
  end: number;
  key: string;
  s?: string;
  note?: number;
}

const SPAN = 6;
const cache = new Map<string, { valid: boolean; events: PEvent[] }>();

/** Query the first 6 cycles of a block pattern once per distinct code string. Never throws. */
export function queryCode(code: string): { valid: boolean; events: PEvent[] } {
  const key = code.trim();
  const found = cache.get(key);
  if (found) return found;
  let out: { valid: boolean; events: PEvent[] } = { valid: false, events: [] };
  try {
    const r = readPattern(key);
    if (!('problem' in r)) {
      out = {
        valid: true,
        events: hits(r.pattern, 0, SPAN).map((h) => {
          const s = typeof h.value.s === 'string' ? h.value.s : undefined;
          const rawNote = h.value.note;
          const n = typeof rawNote === 'number' ? rawNote : Array.isArray(rawNote) && typeof rawNote[0] === 'number' ? rawNote[0] : undefined;
          return { begin: h.begin, end: Math.max(h.begin + 0.002, h.end), key: s ?? (n !== undefined ? 'n' + n : 'x'), s, note: n };
        }),
      };
    }
  } catch {
    out = { valid: false, events: [] };
  }
  if (cache.size >= 500) cache.clear();
  cache.set(key, out);
  return out;
}

/** The pattern code of the target block on a track (block.code if set, else its step writer form). */
export function trackPattern(song: Song, trackId: string): string {
  const t = trackById(song, trackId);
  const b = t ? (blockAt(t, 0) ?? t.blocks[0]) : undefined;
  if (!t || !b) return 'silence';
  return (b.code ?? writeBlock(song, t, b)).trim();
}

/** Put new Strudel code on the target block of a track (pure core setBlockCode). */
export function setTrackPattern(song: Song, trackId: string, code: string): Song {
  const t = trackById(song, trackId);
  const b = t ? (blockAt(t, 0) ?? t.blocks[0]) : undefined;
  return b ? setBlockCode(song, trackId, b.id, code) : song;
}

/** Events whose onset falls inside cycle `cycle` (0-based). */
export function eventsInCycle(code: string, cycle = 0): PEvent[] {
  const q = queryCode(code);
  if (!q.valid) return [];
  return q.events.filter((e) => e.begin >= cycle - 1e-5 && e.begin < cycle + 1 - 1e-5);
}

export function isDrumName(s: string | undefined, shortName: string, longName: string): boolean {
  return s === shortName || s === longName;
}

export function soundCount(code: string, shortName: string, longName: string, cycles = 1): number {
  let n = 0;
  for (let c = 0; c < cycles; c++) n += eventsInCycle(code, c).filter((e) => isDrumName(e.s, shortName, longName)).length;
  return n;
}

/** Multi-cycle preview rows (each normalized to 0..1 width with sublanes for simultaneous layers). */
export interface PreviewRow {
  cycle: number;
  bars: { x: number; w: number; lane: number; lanes: number }[];
}

export function previewCycles(code: string, cycles = 3): PreviewRow[] {
  const q = queryCode(code);
  if (!q.valid) return Array.from({ length: cycles }, (_, c) => ({ cycle: c, bars: [] }));
  return Array.from({ length: cycles }, (_, c) => {
    const here = q.events.filter((e) => e.begin < c + 1 - 1e-5 && e.end > c + 1e-5);
    const keys = [...new Set(here.map((e) => e.key))].sort();
    const lanes = Math.max(1, keys.length);
    return {
      cycle: c,
      bars: here.map((e) => {
        const b0 = Math.max(c, e.begin);
        const b1 = Math.min(c + 1, e.end);
        return {
          x: (b0 - c),
          w: Math.max(0.012, b1 - b0),
          lane: keys.indexOf(e.key),
          lanes,
        };
      }),
    };
  });
}

/** Insert a mini-notation token at the end of the first quoted string in code. Pure string helper. */
export function insertMiniToken(code: string, token: string): string {
  const t = token.trim();
  if (!t) return code;
  const open = code.indexOf('"');
  if (open < 0) return `s("${t}")`;
  const close = code.indexOf('"', open + 1);
  if (close < 0) return `s("${t}")`;
  const inside = code.slice(open + 1, close).trim();
  const nextInside = inside.length ? `${inside} ${t}` : t;
  return `${code.slice(0, open + 1)}${nextInside}${code.slice(close)}`;
}
