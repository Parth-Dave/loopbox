/* Comparing songs as music. Block and effect ids are made fresh each time a
   song is opened (they are not stored: docs/redesign/07, rule R11), so a song
   read back from storage equals the saved one apart from those ids. */
import type { Song } from '../../../web/src/core/song/types';

type Obj = Record<string, unknown>;

function strip(v: unknown, inBlockOrEffect: boolean): unknown {
  if (Array.isArray(v)) return v.map((x) => strip(x, inBlockOrEffect));
  if (!v || typeof v !== 'object') return v;
  const out: Obj = {};
  for (const [k, x] of Object.entries(v as Obj)) {
    if (k === 'id' && inBlockOrEffect) continue;
    const child = k === 'blocks' || k === 'fx' || k === 'barFx' ? true : k === 'tracks' ? false : inBlockOrEffect;
    out[k] = strip(x, child);
  }
  return out;
}

/** The song without block and effect ids. Instrument ids stay: they name the stored records. */
export function withoutIds(song: Song | null | undefined): unknown {
  return song ? strip(song, false) : song;
}
