/* Several blocks at once (docs/redesign/10, C6). */
import { describe, expect, it } from 'vitest';
import { addBar, blockAt, clearBlock, defaultSong } from '../../web/src/core/song/actions';
import { blocksAt, changeMany, copyOffset } from '../../web/src/core/song/many';
import type { Song } from '../../web/src/core/song/types';

function song(bars: number): Song {
  let s = defaultSong();
  while (s.length < bars) s = addBar(s);
  return s;
}
const on = (s: Song, bar: number) => blockAt(s.tracks[0]!, bar)?.on;

describe('several blocks at once', () => {
  it('mutes them all, then unmutes them all', () => {
    const s = song(4);
    const id = s.tracks[0]!.id;
    const spots = [{ trackId: id, bar: 0 }, { trackId: id, bar: 2 }];
    const muted = changeMany(s, spots, 'mute');
    expect([on(muted, 0), on(muted, 1), on(muted, 2)]).toEqual([false, true, false]);
    const back = changeMany(muted, spots, 'unmute');
    expect([on(back, 0), on(back, 2)]).toEqual([true, true]);
  });

  it('copies them straight after the last one, keeping their gaps, and the song grows', () => {
    const s = clearBlock(song(3), song(3).tracks[0]!.id, 1);
    const id = s.tracks[0]!.id;
    const spots = [{ trackId: id, bar: 0 }, { trackId: id, bar: 2 }];
    expect(copyOffset(s, spots)).toBe(3);
    const c = changeMany(s, spots, 'copy');
    expect(c.length).toBe(6);
    expect([!!blockAt(c.tracks[0]!, 3), !!blockAt(c.tracks[0]!, 4), !!blockAt(c.tracks[0]!, 5)]).toEqual([true, false, true]);
  });

  it('clears their notes and keeps the blocks; the same block twice counts once', () => {
    const s = song(3);
    const id = s.tracks[0]!.id;
    const spots = [{ trackId: id, bar: 0 }, { trackId: id, bar: 0 }, { trackId: id, bar: 1 }];
    expect(blocksAt(s, spots)).toHaveLength(2);
    const d = changeMany(s, spots, 'clear');
    const notes = (bar: number) => JSON.stringify(blockAt(d.tracks[0]!, bar)!.pattern).includes('1');
    expect([!!blockAt(d.tracks[0]!, 0), notes(0), notes(1), notes(2)]).toEqual([true, false, false, true]);
  });

  it('Surprise me gives each picked block a new pattern', () => {
    const s = song(2);
    const id = s.tracks[0]!.id;
    let n = 0;
    const r = changeMany(s, [{ trackId: id, bar: 0 }, { trackId: id, bar: 1 }], 'surprise', () => ((n = (n * 7 + 3) % 11) / 11));
    expect(blockAt(r.tracks[0]!, 0)!.pattern).not.toEqual(blockAt(s.tracks[0]!, 0)!.pattern);
  });
});
