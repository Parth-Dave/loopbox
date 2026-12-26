/* When a phone shows the gesture pictures under the song (docs/redesign/10, D6): a short song, until hidden. */
import type { Song } from '../../core/song/types';

/** Blocks in the song, the measure of "short". */
export function blockCount(song: Song): number {
  return song.tracks.reduce((n, t) => n + t.blocks.length, 0);
}

export const TEACH_UNTIL = 4;
