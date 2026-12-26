/* Small picture of a Strudel code block (Picture grid shape used by Block/MiniBlock),
   drawn from the pattern's real queryArc onsets rather than its saved step grid.
   Pure JS in Node-safe code.ts; no DOM used here. */
import type { Picture } from '../../core/song/picture';
import type { Block, Track } from '../../core/song/types';
import { instrument } from '../../core/audio/instruments';
import { midi, readPattern } from './code';

const cache = new Map<string, Picture>();
const MAX_CACHE = 256;

const labelOf = (v: Record<string, unknown>): string => {
  const s = v.s !== undefined ? String(v.s) : String(v.note ?? v.n ?? 'note');
  return s.replace(/^loopbox_/, '');
};

/** Draws `code` over `block.bars` Strudel cycles (one cycle per block bar, matching Schedule). */
export function codeBlockPicture(code: string, track: Track, block: Block): Picture {
  const key = `${track.type}|${block.bars}|${block.grid ?? ''}|${code}`;
  const known = cache.get(key);
  if (known) return known;
  const cols = Math.max(32, block.bars * (block.grid ?? 16));
  const def = instrument(track.type);
  const drums: string[] = [];
  const raw: { x: number; laneKey: string; w: number; pitch?: number }[] = [];

  const read = readPattern(code);
  if ('problem' in read) throw new Error('bad pattern code');
  // Throws on later-cycle query errors are handled by the caller (fall back to saved steps).
  // Valid patterns with no hits (such as `silence` or all rests) return an empty picture below.
  const cycleCount = Math.max(1, block.bars);
  const found = read.pattern.queryArc(0, cycleCount).filter((h: any) => h.hasOnset && h.hasOnset() && h.whole);
  for (const h of found) {
    const begin = Number(h.whole.begin) / cycleCount;
    const end = Number(h.whole.end) / cycleCount;
    if (!Number.isFinite(begin) || !Number.isFinite(end)) continue;
    const b = Math.min(1 - 1e-4, Math.max(0, begin));
    const e = Math.min(1, Math.max(b + 0.004, end));
    const v = (h.value ?? {}) as Record<string, unknown>;
    const noteVal = v.note ?? v.n;
    const isDrum = noteVal === undefined || (v.s !== undefined && noteVal === undefined);
    if (isDrum) {
      const label = labelOf(v);
      let lane = drums.indexOf(label);
      if (lane < 0 && drums.length < 12) { lane = drums.length; drums.push(label); }
      if (lane < 0) continue;
      raw.push({ x: b * cols, laneKey: 'd' + lane, w: (e - b) * cols });
    } else {
      const vals = Array.isArray(noteVal) ? noteVal : [noteVal];
      for (const nv of vals) {
        const pitch = midi(nv);
        if (!Number.isFinite(pitch)) continue;
        raw.push({ x: b * cols, laneKey: 'p' + pitch, w: (e - b) * cols, pitch });
      }
    }
  }

  const at: Picture['at'] = [];
  const used = new Set<string>();
  const seenKey = (x: number, y: number): boolean => {
    const k = `${x.toFixed(3)}:${y}`;
    if (used.has(k)) return false;
    used.add(k);
    return true;
  };

  if (def.kind === 'drum' || drums.length) {
    const rows = Math.max(1, drums.length);
    for (const r of raw) {
      const x = Math.max(0, Math.min(cols - 1.3, r.x));
      const len = Math.max(1.3, Math.min(cols - x, r.w));
      const y = drums.length ? rows - 1 - Number(r.laneKey.slice(1)) : 0;
      if (seenKey(x, y)) at.push([Number(x.toFixed(3)), y, Number(len.toFixed(3))]);
    }
    const out = { cols, rows, at };
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
    cache.set(key, out);
    return out;
  }

  // Notes: map distinct pitches high-to-low into at most 12 rows.
  const pitches = [...new Set(raw.map((r) => r.pitch!).filter((n) => Number.isFinite(n)))].sort((a, b) => b - a);
  if (!pitches.length) {
    const empty = { cols, rows: 1, at: [] as Picture['at'] };
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
    cache.set(key, empty);
    return empty;
  }
  const rows = Math.min(12, pitches.length);
  const rowOf = (pitch: number): number => {
    const idx = pitches.indexOf(pitch);
    if (idx >= 0) return Math.min(rows - 1, Math.round((idx / Math.max(1, pitches.length - 1)) * (rows - 1)));
    return rows - 1;
  };
  for (const r of raw) {
    const x = Math.max(0, Math.min(cols - 1.3, r.x));
    const len = Math.max(1.3, Math.min(cols - x, r.w));
    const y = rowOf(r.pitch!);
    if (seenKey(x, y)) at.push([Number(x.toFixed(3)), y, Number(len.toFixed(3))]);
  }
  const out = { cols, rows, at };
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
  cache.set(key, out);
  return out;
}
