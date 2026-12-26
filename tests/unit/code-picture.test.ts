import { describe, expect, it } from 'vitest';
import { defaultSong, setBlockCode } from '../../web/src/core/song/actions';
import { blockPicture } from '../../web/src/workspaces/song/picture';
import { codeBlockPicture } from '../../web/src/platform/strudel/picture';

describe('code block pictures draw real Strudel onsets', () => {
  it('draws triplet code onsets at non-step positions with positive lengths and unique keys', () => {
    let song = defaultSong();
    const t = song.tracks.find((t) => t.type === 'drums')!;
    const b = t.blocks[0]!;
    song = setBlockCode(song, t.id, b.id, 's("kick*3")');
    const edited = song.tracks.find((x) => x.id === t.id)!.blocks.find((x) => x.id === b.id)!;
    const pic = blockPicture(edited, t);
    expect(pic.at.length).toBe(3);
    const xs = pic.at.map(([x]) => x / pic.cols);
    expect(xs[0]).toBeCloseTo(0, 3);
    expect(xs[1]).toBeCloseTo(1 / 3, 2);
    expect(xs[2]).toBeCloseTo(2 / 3, 2);
    for (const [, , len = 1] of pic.at) expect(len - 0.2).toBeGreaterThan(0);
    const keys = pic.at.map(([x, y]) => `${x}:${y}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('falls back to steps for invalid code and matches core picture for step blocks', () => {
    const song = defaultSong();
    const t = song.tracks[0]!;
    const b = t.blocks[0]!;
    const bad = { ...b, code: 'not valid js (' };
    expect(() => blockPicture(bad, t)).not.toThrow();
    expect(blockPicture(bad, t).at.length).toBe(blockPicture(b, t).at.length);
    expect(codeBlockPicture('s("bd")', t, b).at.length).toBe(1);
  });
});
