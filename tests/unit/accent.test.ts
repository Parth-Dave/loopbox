import { describe, expect, it } from 'vitest';
import { defaultSong } from '../../web/src/core/song/actions';
import { addEffect, effectsOn, retypeEffect, type FxTarget } from '../../web/src/core/song/effects';

describe('louder and softer on a step (B5)', () => {
  it('changing Loud to Soft keeps one effect, with the same id, on the same step', () => {
    const song = defaultSong();
    const t = song.tracks[0]!;
    const target: FxTarget = { level: 'step', trackId: t.id, blockId: t.blocks[0]!.id, step: 3 };
    const loud = addEffect(song, target, 'loud', 'a1');
    const soft = retypeEffect(loud, 'a1', 'soft');
    const here = effectsOn(soft, target);
    expect(here.map((f) => [f.id, f.type])).toEqual([['a1', 'soft']]);
  });

  it('an unknown type changes nothing', () => {
    const song = defaultSong();
    const t = song.tracks[0]!;
    const target: FxTarget = { level: 'step', trackId: t.id, blockId: t.blocks[0]!.id, step: 3 };
    const loud = addEffect(song, target, 'loud', 'a1');
    expect(retypeEffect(loud, 'a1', 'nothing')).toBe(loud);
  });
});
