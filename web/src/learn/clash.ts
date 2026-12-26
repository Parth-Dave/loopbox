/* "Why does this sound off?" (docs/redesign/20, section 5): the first note in a bar that rubs
   against the chord under it, said in words, and the bar with that note moved onto the chord. */
import { instrument } from '../core/audio/instruments';
import { beatsOf, blockAt, gridOf, harmonyOf, setStep, trackById } from '../core/song/actions';
import { laneOf } from '../core/song/beside';
import type { Song } from '../core/song/types';
import { chordForStep, clashesWith, mod12, noteName, rowNotes, rubsAgainst } from '../core/theory';

export interface Clash {
  step: number;
  row: number;
  /** "**Beat 2: F over the G chord.** F sits right next to G, so the two rub. Move it up to G…" */
  words: string;
  /** The song with the note moved to the nearest note of its chord. */
  fixed: Song;
}

export function firstClash(song: Song, trackId: string, bar = 0): Clash | null {
  const track = trackById(song, trackId);
  const def = track && instrument(track.type);
  const block = track && blockAt(track, bar);
  if (!track || !def || def.kind !== 'notes' || !block || !Array.isArray(block.pattern)) return null;
  const grid = gridOf(song, block);
  const per = Math.max(1, grid / (song.prog.length || 4));
  const notes = rowNotes(def.base, song.key, song.scale);
  const at = (bar - block.start) * grid;
  for (let s = 0; s < grid; s += per) {
    const chord = chordForStep(s, harmonyOf(song), grid);
    for (let row = 0; row < notes.length; row++) {
      if (!laneOf(block.pattern, row)?.[at + s]) continue;
      const pitch = notes[row]!;
      if (!clashesWith(pitch, chord)) continue;
      const rub = rubsAgainst(pitch, chord)!;
      const dots = notes.map((n, r) => ({ r, ok: chord.pcs.includes(mod12(n)) })).filter((x) => x.ok).map((x) => x.r);
      const to = dots.slice().sort((a, b) => Math.abs(a - row) - Math.abs(b - row))[0];
      const up = dots.filter((r) => r > row).sort((a, b) => a - b)[0];
      const down = dots.filter((r) => r < row).sort((a, b) => b - a)[0];
      let fixed = setStep(song, trackId, block.id, row, at + s, false);
      if (to !== undefined) fixed = setStep(fixed, trackId, block.id, to, at + s, true);
      const name = noteName(pitch);
      const beat = Math.floor((s * beatsOf(song)) / grid) + 1;
      const gap = Math.abs(mod12(pitch) - mod12(rub));
      const near = Math.min(gap, 12 - gap) <= 2; // next door in the scale
      const why = near ? `${name} sits right next to ${noteName(rub)}, so the two rub.` : `${name} isn't one of the ${chord.name} chord's notes, so it sounds unsettled.`;
      const move =
        up !== undefined && down !== undefined
          ? `Move it up to ${noteName(notes[up]!)} or down to ${noteName(notes[down]!)}, the dots, and it settles.`
          : to !== undefined
            ? `Move it to ${noteName(notes[to]!)}, a dot, and it settles.`
            : '';
      return { step: s, row, words: `**Beat ${beat}: ${name} over the ${chord.name} chord.** ${why} ${move}`.trim(), fixed };
    }
  }
  return null;
}
