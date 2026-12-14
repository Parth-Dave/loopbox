import { describe, expect, it } from 'vitest';
import { addBar, defaultSong, toggleBlock } from '../../web/src/core/song/actions';
import { changedSpots, describeChange } from '../../web/src/core/song/describe';

describe('describeChange and changedSpots', () => {
  it('says which block was muted and where', () => {
    const song = defaultSong();
    const t = song.tracks.find((x) => x.blocks.length)!;
    const bar = t.blocks[0]!.start;
    const after = toggleBlock(song, t.id, bar);
    expect(describeChange(song, after)).toMatch(new RegExp(`bar ${bar + 1} muted$`));
    expect(changedSpots(song, after)).toEqual([{ trackId: t.id, bar }]);
  });

  it('names song-wide changes', () => {
    const song = defaultSong();
    expect(describeChange(song, { ...song, bpm: song.bpm + 4 })).toBe(`Tempo ${song.bpm} to ${song.bpm + 4}`);
    expect(describeChange(song, addBar(song))).toBe(`Bar ${song.length + 1} added`);
    expect(changedSpots(song, { ...song, bpm: 120 })).toEqual([]);
  });
});
