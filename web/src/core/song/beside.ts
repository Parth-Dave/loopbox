/* What a notes grid shows beside its own notes: the song's chord on each beat, and where the other
   instruments play, both for the steps on screen. The Studio's notes editor and Learn's lessons draw
   them with the kit's ChordStrip and FaintRow. */
import { instrument } from '../audio/instruments';
import { isDrumPattern, type Pattern } from '../patterns';
import { chordAt, chordForStep, mod12, noteName, rowNotes } from '../theory';
import { beatsOf, blockAt, gridOf, harmonyOf, shownRows, trackName } from './actions';
import type { Song, Track } from './types';

export function laneOf(pattern: Pattern | undefined, row: string | number): number[] | undefined {
  return pattern && (isDrumPattern(pattern) ? pattern[String(row)] : pattern[Number(row)]);
}

interface GridRow {
  key: string | number;
  label: string;
  hint?: string;
  piano?: 'root' | 'key';
}

export function gridRows(song: Song, track: Track): GridRow[] {
  const def = instrument(track.type);
  if (def.kind === 'drum') return shownRows(def, track).map((row) => ({ key: row.id, label: row.label, hint: row.help }));
  const notes = rowNotes(def.base, song.key, song.scale);
  const home = mod12(notes[0] ?? 0);
  return notes.map((m, d) => ({ key: d, label: noteName(m), piano: mod12(m) === home ? 'root' as const : 'key' as const })).reverse();
}

export function guideCell(song: Song, grid: number, step: number, pitch: number | undefined): boolean {
  return song.guide && pitch !== undefined && chordForStep(step, harmonyOf(song), grid).pcs.includes(mod12(pitch));
}

/** The song's chord on each beat of steps `from` to `to` of a block with `grid` steps a bar. */
export function chordsOnSteps(song: Song, grid: number, from: number, to: number): { name: string; span: number }[] {
  const per = grid / beatsOf(song);
  const out: { name: string; span: number }[] = [];
  for (let s = from; s < to;) {
    const beat = Math.floor((s % grid) / per);
    const span = Math.min(per - (s % per), to - s);
    out.push({ name: chordAt(song.prog[beat] ?? 0, song.key, song.scale).name, span });
    s += span;
  }
  return out;
}

/** Choose a page that divides the bar, keeping beat boundaries together where the screen allows. */
export function notePageSize(grid: number, beats: number, limit: number): number {
  const perBeat = grid / beats;
  for (let size = Math.min(grid, limit); size > 1; size--) {
    if (grid % size === 0 && (size % perBeat === 0 || perBeat % size === 0)) return size;
  }
  return 1;
}

export interface OtherPart {
  id: string;
  name: string;
  ink: string;
  /** One entry per step on screen. */
  on: boolean[];
}

/** Up to `max` other instruments playing in steps `from` to `to` of a block that starts at bar
    `start` with `grid` steps a bar: where their notes fall, in this block's steps. */
export function otherParts(song: Song, trackId: string, start: number, grid: number, from: number, to: number, max = 3): OtherPart[] {
  const out: OtherPart[] = [];
  for (const t of song.tracks) {
    if (t.id === trackId || out.length >= max) continue;
    const on: boolean[] = [];
    let any = false;
    for (let s = from; s < to; s++) {
      const bar = start + Math.floor(s / grid);
      const b = blockAt(t, bar);
      let hit = false;
      if (b && b.on) {
        const g = gridOf(song, b);
        const at = (bar - b.start) * g + Math.floor(((s % grid) * g) / grid);
        const p = b.pattern;
        hit = isDrumPattern(p) ? Object.values(p).some((lane) => !!lane?.[at]) : p.some((lane) => !!lane[at]);
      }
      on.push(hit);
      any ||= hit;
    }
    if (any) out.push({ id: t.id, name: trackName(song, t), ink: instrument(t.type).ink, on });
  }
  return out;
}
