/* Pure view-model for the Strudel pattern visualiser (piano roll and punchcard).
   Events come from the real Strudel `queryArc` hits of each block's code, queried
   one local cycle per song bar exactly like platform/strudel/schedule.ts `part()`:
   a block at b.start plays local cycle `bar - b.start` in song bar `bar`, so a
   multi-bar block written with `.slow(b.bars)` yields its own bar's onsets. */
import { instrument } from '../../core/audio/instruments/registry';
import { blockAt, trackName } from '../../core/song/actions';
import type { Song } from '../../core/song/types';
import { writeBlock } from '../../core/strudel';
import { hits, midi, readPattern, type Hit, type StrudelPattern } from '../../platform/strudel/code';

export type VisEventKind = 'note' | 'drum';

/** One onset drawn in the window. `begin`/`end` are in cycles relative to the window start. */
export interface VisEvent {
  begin: number;
  end: number;
  /** Note events use 0 (the component maps pitch into the band); drum events index `VisTrack.lanes`. */
  lane: number;
  /** Note name (e.g. "C4") for notes, sound name without `loopbox_` for drums. */
  label: string;
  kind: VisEventKind;
  /** MIDI pitch, present for `kind === 'note'`. */
  pitch?: number;
  /** Strudel pan control (0..1), when finite. */
  pan?: number;
}

export interface VisTrack {
  trackId: string;
  label: string;
  /** Print ink name from the instrument registry (e.g. "cobalt"). */
  ink: string;
  events: VisEvent[];
  /** Unique drum sound labels in order of appearance; `lane` indexes this array. Empty for note-only tracks. */
  lanes: string[];
  pitchMin: number;
  pitchMax: number;
}

export const VIS_MAX_EVENTS = 600;
export const VIS_MIN_SPAN = 0.012;
export const VIS_MAX_CYCLES = 16;
const FALLBACK_PITCH_MIN = 48;
const FALLBACK_PITCH_MAX = 72;

interface RawEvent {
  begin: number;
  end: number;
  label: string;
  kind: VisEventKind;
  pitch?: number;
  pan?: number;
}

function labelCompare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function soundLabel(raw: unknown): string {
  return String(raw).replace(/^loopbox_/, '');
}

/**
 * Normalised horizontal playhead position (0..1) for a bar position inside the
 * window `[from, from + cycles]`, or null when stopped (`posBars === null`) or outside.
 */
export function visWindow(from: number, cycles: number, posBars: number | null): number | null {
  if (posBars === null || !Number.isFinite(posBars)) return null;
  if (!Number.isFinite(from) || !Number.isFinite(cycles) || !(cycles > 0)) return null;
  const x = (posBars - from) / cycles;
  if (x < 0 || x > 1) return null;
  return x;
}

/**
 * Build the visual tracks for a song window. Pure and deterministic for a given song.
 * `from` is clamped to >= 0 and `cycles` to 1..16. Muted (or non-solo while another is soloed)
 * tracks, muted blocks and empty windows are omitted.
 */
export function patternVisTracks(song: Song, from = 0, cycles = 1): VisTrack[] {
  const f0 = Number.isFinite(from) ? Math.max(0, from) : 0;
  const span = Number.isFinite(cycles) ? Math.min(VIS_MAX_CYCLES, Math.max(1, cycles)) : 1;
  const anySolo = song.tracks.some((t) => t.solo);
  const firstBar = Math.floor(f0);
  const endBar = Math.min(song.length, Math.ceil(f0 + span));
  const cache = new Map<string, StrudelPattern | null>();
  const out: VisTrack[] = [];

  for (const track of song.tracks) {
    if (anySolo ? !track.solo : track.mute) continue;

    const raw: RawEvent[] = [];
    for (let bar = firstBar; bar < endBar && raw.length < VIS_MAX_EVENTS; bar++) {
      if (bar < 0) continue;
      const block = blockAt(track, bar);
      if (!block || !block.on) continue;

      let code: string;
      try {
        code = writeBlock(song, track, block, 'loopbox');
      } catch {
        continue;
      }
      let pattern = cache.get(code);
      if (pattern === undefined) {
        const parsed = readPattern(code);
        pattern = 'pattern' in parsed ? parsed.pattern : null;
        cache.set(code, pattern);
      }
      if (!pattern) continue;

      // Same local cycle as platform/strudel/schedule.ts part(): one pattern cycle is one bar of the block.
      const start = bar - block.start;
      let barHits: Hit[];
      try {
        barHits = hits(pattern, start, start + 1);
      } catch {
        barHits = [];
      }

      for (const h of barHits) {
        if (raw.length >= VIS_MAX_EVENTS) break;
        const rawBegin = bar + (h.begin - start) - f0;
        let end = bar + (h.end - start) - f0;
        if (!Number.isFinite(rawBegin) || !Number.isFinite(end)) continue;
        end = Math.max(end, rawBegin + VIS_MIN_SPAN);
        const begin = Math.max(0, rawBegin);
        end = Math.min(span, end);
        if (!(end > begin + 1e-4)) continue;

        const v = (h.value ?? {}) as Record<string, unknown>;
        const pan = typeof v.pan === 'number' && Number.isFinite(v.pan) ? v.pan : undefined;
        const rawNote = v.note !== undefined ? v.note : v.n;
        let addedNote = false;
        if (rawNote !== undefined && rawNote !== null) {
          const items = Array.isArray(rawNote) ? rawNote : [rawNote];
          for (const item of items) {
            const pitch = midi(item);
            if (!Number.isFinite(pitch)) continue;
            const label = typeof item === 'string' && item.trim() ? item.trim() : String(item);
            raw.push({ begin, end, kind: 'note', label, pitch, pan });
            addedNote = true;
            if (raw.length >= VIS_MAX_EVENTS) break;
          }
        }
        if (!addedNote && v.s !== undefined && v.s !== null) {
          const label = soundLabel(v.s);
          if (label) raw.push({ begin, end, kind: 'drum', label, pan });
        }
      }
    }

    if (!raw.length) continue;

    raw.sort((a, b) =>
      a.begin - b.begin ||
      (a.kind === b.kind ? 0 : a.kind === 'note' ? -1 : 1) ||
      labelCompare(a.label, b.label) ||
      (a.pitch ?? 0) - (b.pitch ?? 0));

    const lanes: string[] = [];
    const laneOf = new Map<string, number>();
    let minPitch = Infinity;
    let maxPitch = -Infinity;
    const events: VisEvent[] = [];
    for (const e of raw) {
      let lane = 0;
      if (e.kind === 'drum') {
        let index = laneOf.get(e.label);
        if (index === undefined) {
          index = lanes.length;
          lanes.push(e.label);
          laneOf.set(e.label, index);
        }
        lane = index;
      } else if (e.pitch !== undefined) {
        minPitch = Math.min(minPitch, e.pitch);
        maxPitch = Math.max(maxPitch, e.pitch);
      }
      const ev: VisEvent = { begin: e.begin, end: e.end, lane, label: e.label, kind: e.kind };
      if (e.pitch !== undefined) ev.pitch = e.pitch;
      if (e.pan !== undefined) ev.pan = e.pan;
      events.push(ev);
    }

    let ink = 'cobalt';
    try {
      ink = instrument(track.type).ink;
    } catch {
      // Unknown instrument: keep the neutral ink rather than failing the whole visualiser.
    }
    out.push({
      trackId: track.id,
      label: trackName(song, track),
      ink,
      events,
      lanes,
      pitchMin: Number.isFinite(minPitch) ? Math.floor(minPitch) - 1 : FALLBACK_PITCH_MIN,
      pitchMax: Number.isFinite(maxPitch) ? Math.ceil(maxPitch) + 1 : FALLBACK_PITCH_MAX,
    });
  }

  return out;
}
