import { describe, expect, it } from 'vitest';
import { addBar, addTrack, blockAt, clearBlock, defaultSong, setBlockGrid, setBlockLength } from '../../web/src/core/song/actions';
import { addEffect, copyToTracks, effectsAt, findEffect } from '../../web/src/core/song/effects';
import type { Song } from '../../web/src/core/song/types';
import { seeded } from './helpers/legacy';

/** Drums, bass and lead over four bars; the bass has a block in every bar. */
function band(): Song {
  let s = defaultSong();
  while (s.length < 4) s = addBar(s);
  s = addTrack(s, 'bass', seeded(2));
  s = addTrack(s, 'lead', seeded(3));
  return s;
}
const [D, B, L] = [0, 1, 2];
const tr = (s: Song, i: number) => s.tracks[i]!;
const fxOn = (s: Song, i: number, bar: number) => blockAt(tr(s, i), bar)?.fx ?? [];

describe('copying an effect to other instruments', () => {
  it('puts a whole-block effect on the other instruments’ blocks in that bar, with the same settings', () => {
    let s = band();
    const bass = blockAt(tr(s, B), 3)!;
    s = addEffect(s, { level: 'block', trackId: tr(s, B).id, blockId: bass.id }, 'crush', 'c1');
    const before = findEffect(s, 'c1')!;
    const out = copyToTracks(s, 'c1', [tr(s, D).id, tr(s, L).id]);
    for (const i of [D, L]) {
      const fx = fxOn(out, i, 3);
      expect(fx).toHaveLength(1);
      expect(fx[0]).toMatchObject({ type: 'crush', amount: before.use.amount });
      expect(fx[0]!.span).toBeUndefined();
      expect(fx[0]!.id).not.toBe('c1');
      expect(effectsAt(out, tr(out, i), 3).has('crush')).toBe(true);
      expect(effectsAt(out, tr(out, i), 2).has('crush')).toBe(false);
    }
  });

  it('maps a step to the same moment in a block with another grid', () => {
    let s = band();
    const bass = blockAt(tr(s, B), 3)!;
    s = addEffect(s, { level: 'step', trackId: tr(s, B).id, blockId: bass.id, step: 4 }, 'roll', 'r1');
    const lead = blockAt(tr(s, L), 3)!;
    s = setBlockGrid(s, tr(s, L).id, lead.id, 8);
    const out = copyToTracks(s, 'r1', [tr(s, L).id]);
    expect(fxOn(out, L, 3)[0]!.span).toEqual({ from: 2, to: 3 });
  });

  it('covers only the bar it was on when the other block is longer', () => {
    let s = band();
    const bass = blockAt(tr(s, B), 3)!;
    s = addEffect(s, { level: 'block', trackId: tr(s, B).id, blockId: bass.id }, 'drive', 'd1');
    const lead = blockAt(tr(s, L), 2)!;
    s = setBlockLength(s, tr(s, L).id, lead.id, 2);
    const out = copyToTracks(s, 'd1', [tr(s, L).id]);
    const grid = 16;
    expect(fxOn(out, L, 3)[0]!.span).toEqual({ from: grid, to: 2 * grid });
    expect(effectsAt(out, tr(out, L), 2).has('drive')).toBe(false);
    expect(effectsAt(out, tr(out, L), 3).has('drive')).toBe(true);
  });

  it('leaves an instrument with nothing playing there alone, and replaces the same effect already there', () => {
    let s = band();
    s = clearBlock(s, tr(s, D).id, 3);
    const bass = blockAt(tr(s, B), 3)!;
    const lead = blockAt(tr(s, L), 3)!;
    s = addEffect(s, { level: 'block', trackId: tr(s, L).id, blockId: lead.id }, 'muffle', 'm0');
    s = addEffect(s, { level: 'block', trackId: tr(s, B).id, blockId: bass.id }, 'muffle', 'm1');
    const drumsBefore = tr(s, D);
    const out = copyToTracks(s, 'm1', [tr(s, D).id, tr(s, L).id]);
    expect(tr(out, D)).toBe(drumsBefore);
    expect(fxOn(out, L, 3).filter((f) => f.type === 'muffle')).toHaveLength(1);
    expect(findEffect(out, 'm0')).toBeNull();
  });
});
