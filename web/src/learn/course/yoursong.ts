/* Your song (docs/redesign/20, section 8): on Start here, each lesson's Try adds its piece to one
   song of the learner's own. Finish your song opens on it and saves it to My songs. */
import { blockAt, setBlockPattern, setProgression, setTempo, trackById, useChords } from '../../core/song/actions';
import type { Song } from '../../core/song/types';
import { emptyBars } from './foundations';
import { blockFor, song, T } from './songs';

export function songStart(): Song {
  return song({ bpm: 100, prog: [0, 0, 0, 0], guide: true, bars: 4, title: 'My first song' }, emptyBars(4));
}

/** Copies the made song's bar into the learner's song, in each of `to` bars. */
function bring(yours: Song, made: Song, trackId: string, from: number, to: number[]): Song {
  const src = blockFor(made, trackId, from);
  const t = trackById(yours, trackId);
  if (!src || !t) return yours;
  for (const bar of to) {
    const b = blockAt(trackById(yours, trackId)!, bar);
    if (b) yours = setBlockPattern(yours, trackId, b.id, structuredClone(src.pattern));
  }
  return yours;
}

const ALL4 = [0, 1, 2, 3];

/** What each Start here lesson's Try page adds. */
export const ADDS: Record<string, (yours: Song, made: Song) => Song> = {
  'drum-kit': (y, m) => bring(y, m, T.drums, 0, ALL4),
  'beat-tempo': (y, m) => setTempo(y, m.bpm),
  'hits-rests': (y, m) => {
    const kick = blockFor(m, T.drums, 0)?.pattern as Record<string, number[]> | undefined;
    if (!kick?.kick) return y;
    for (const bar of ALL4) {
      const b = blockAt(trackById(y, T.drums)!, bar);
      if (b && !Array.isArray(b.pattern)) y = setBlockPattern(y, T.drums, b.id, { ...b.pattern, kick: [...kick.kick] });
    }
    return y;
  },
  'bars-loops': (y, m) => bring(y, m, T.drums, 1, [3]),
  'short-tune': (y, m) => bring(y, m, T.lead, 0, ALL4),
  chords: (y, m) => {
    let s = setProgression(y, [...m.prog]);
    const t = trackById(s, T.chords);
    if (t) for (const b of t.blocks) s = useChords(s, T.chords, b.id);
    return s;
  },
  'bass-root': (y, m) => bring(y, m, T.bass, 0, ALL4),
  'repeat-change': (y, m) => bring(y, m, T.drums, 3, [3]),
};
