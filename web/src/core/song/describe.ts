/* What a change did, read by comparing the song before and after. Used for the
   undo list's words and for the places that pulse after Undo (docs/redesign/10, D2).
   Songs are never changed in place, so an unchanged part is the same object in
   both, and comparing by identity finds every changed part cheaply. */
import { KEYS, SCALES } from '../theory';
import { trackName } from './actions';
import type { Song, Track } from './types';

/** A slot that changed: the instrument and the first bar of the block (or the empty slot). */
export interface Spot {
  trackId: string;
  bar: number;
}

/** Every slot whose block appeared, went, or changed. */
export function changedSpots(before: Song, after: Song): Spot[] {
  const out: Spot[] = [];
  for (const t of after.tracks) {
    const old = before.tracks.find((o) => o.id === t.id);
    if (!old) {
      for (const b of t.blocks) out.push({ trackId: t.id, bar: b.start });
      continue;
    }
    if (old.blocks === t.blocks) continue;
    for (const b of t.blocks) if (!old.blocks.includes(b)) out.push({ trackId: t.id, bar: b.start });
    for (const b of old.blocks) {
      if (t.blocks.includes(b) || out.some((s) => s.trackId === t.id && s.bar === b.start)) continue;
      if (b.start < after.length) out.push({ trackId: t.id, bar: b.start });
    }
  }
  return out;
}

/** A few plain words for a change: "Bass, bar 3 muted", "Tempo 96 to 104". */
export function describeChange(before: Song, after: Song): string {
  if ((before.title ?? '') !== (after.title ?? '')) return 'Song renamed';
  if (before.bpm !== after.bpm) return `Tempo ${before.bpm} to ${after.bpm}`;
  if (before.key !== after.key || before.scale !== after.scale) return `Key ${KEYS[after.key]} ${SCALES[after.scale].label.toLowerCase()}`;
  if (before.prog !== after.prog) return 'Chords changed';
  if (before.swing !== after.swing) return `Swing ${after.swing ? after.swing + '%' : 'off'}`;
  if (before.length !== after.length) return after.length > before.length ? `Bar ${after.length} added` : `Bar removed`;
  if ((before.master ?? 0) !== (after.master ?? 0)) return 'Whole song volume';
  if (before.tracks.length !== after.tracks.length) return after.tracks.length > before.tracks.length ? 'Instrument added' : 'Instrument removed';
  for (const t of after.tracks) {
    const old = before.tracks.find((o) => o.id === t.id);
    if (!old || old === t) continue;
    const name = trackName(after, t);
    if (old.mute !== t.mute) return `${name} ${t.mute ? 'muted' : 'unmuted'}`;
    if (old.solo !== t.solo) return `${name} ${t.solo ? 'solo' : 'solo off'}`;
    if (old.vol !== t.vol) return `${name} volume`;
    if (old.sound !== t.sound || old.soundName !== t.soundName) return `${name} sound`;
    if (old.fx !== t.fx) return `${name} effects`;
    if (old.blocks !== t.blocks) return blockWords(name, old, t);
  }
  if (before.fx !== after.fx || before.barFx !== after.barFx) return 'Song effects';
  if (before.tracks.some((t, i) => after.tracks[i]?.id !== t.id)) return 'Instruments reordered';
  return 'A change';
}

function blockWords(name: string, old: Track, now: Track): string {
  const added = now.blocks.filter((b) => !old.blocks.includes(b));
  const gone = old.blocks.filter((b) => !now.blocks.includes(b));
  const one = added[0] ?? gone[0];
  const where = one ? `${name}, bar ${one.start + 1}` : name;
  if (added.length === 1 && gone.length === 1) {
    const a = added[0]!;
    const g = gone[0]!;
    if (a.on !== g.on) return `${where} ${a.on ? 'unmuted' : 'muted'}`;
    if (a.code !== g.code) return `${where} ${a.code === undefined ? 'back to steps' : g.code === undefined ? 'as code' : 'code'}`;
    if (a.pattern !== g.pattern) return `${where} notes`;
    if (a.fx !== g.fx) return `${where} effects`;
    return `${where} changed`;
  }
  if (added.length && !gone.length) return added.length === 1 ? `${where} added` : `${added.length} blocks added to ${name}`;
  if (gone.length && !added.length) return gone.length === 1 ? `${where} removed` : `${gone.length} blocks removed from ${name}`;
  return `${name} blocks changed`;
}
