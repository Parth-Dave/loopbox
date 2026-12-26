/* Save to My songs, for the two project lessons (docs/redesign/15, decision 5). The song goes into
   the same song library the Studio saves to; the song that was open in the Studio stays open. */
import { gridOf, remapPattern } from '../core/song/actions';
import { SongLibrary } from '../core/song/library';
import { defaultGrid, gridsFor, meterOf } from '../core/song/meter';
import type { Song } from '../core/song/types';
import { appBuild } from '../platform/site';
import { openSongStore, tabChannel } from '../platform/storage';

/** The lesson's song with the Studio's step counts: lessons use one step a beat, the Studio's
    grids start at eight a bar in 4/4. */
export function forStudio(song: Song, title: string): Song {
  const meter = meterOf(song);
  const grids = gridsFor(meter);
  const target = grids.includes(song.stepsPerBar) ? song.stepsPerBar : (grids.find((g) => g % song.stepsPerBar === 0) ?? defaultGrid(meter));
  return {
    ...song,
    title,
    stepsPerBar: target,
    tracks: song.tracks.map((t) => ({
      ...t,
      blocks: t.blocks.map((b) => {
        const { grid: _grid, ...rest } = b;
        return { ...rest, pattern: remapPattern(b.pattern, gridOf(song, b), target) };
      }),
    })),
  };
}

/** Adds a copy of the song to My songs. False when this browser refused to store it. */
export async function saveToMySongs(song: Song, title: string): Promise<boolean> {
  try {
    const lib = new SongLibrary(openSongStore(), { build: appBuild });
    const open = (await lib.open())?.current;
    const id = await lib.add(forStudio(song, title));
    if (open) await lib.setCurrent(open);
    const channel = tabChannel();
    channel?.postMessage({ tab: 'learn', kind: 'library', id });
    channel?.close();
    return true;
  } catch {
    return false;
  }
}
