import { describe, expect, it } from 'vitest';
import { addBar, defaultSong } from '../../web/src/core/song/actions';
import { addEffect } from '../../web/src/core/song/effects';
import type { Song } from '../../web/src/core/song/types';
import { layoutRail, RAIL_PAD } from '../../web/src/kit/rail';
import { blockFxWords, outerFxWords } from '../../web/src/workspaces/effects/text';

const drums = (s: Song) => s.tracks[0]!;
const block0 = (s: Song) => drums(s).blocks[0]!;
const T = (s: Song) => ({ trackId: drums(s).id, blockId: block0(s).id });

describe('effect rail layout', () => {
  it('draws a line for a whole block, a tick for one step, and a mark where each kind starts', () => {
    const r = layoutRail([{ type: 'crush', from: 0, to: 16 }, { type: 'roll', from: 6, to: 7 }, { type: 'roll', from: 10, to: 11 }], 16, 69, 10);
    expect(r.covers).toEqual([{ x: RAIL_PAD, w: 59 }]);
    expect(r.pips).toHaveLength(2);
    expect(r.marks.map((m) => m.type)).toEqual(['crush', 'roll']);
    expect(r.more).toBeNull();
    // The Roll mark is centred over its first step.
    const step = 59 / 16;
    expect(r.marks[1]!.x).toBeCloseTo(RAIL_PAD + 6 * step + step / 2 - 5);
  });

  it('never lets marks overlap or leave the block, and says how many did not fit', () => {
    const items = ['crush', 'roll', 'loud', 'octave', 'soft'].map((type, i) => ({ type, from: i, to: i + 1 }));
    for (const width of [56, 69, 78]) {
      const r = layoutRail(items, 16, width, 10);
      for (let i = 1; i < r.marks.length; i++) expect(r.marks[i]!.x).toBeGreaterThanOrEqual(r.marks[i - 1]!.x + 10);
      const last = r.marks[r.marks.length - 1]!;
      expect(r.marks.length + (r.more?.n ?? 0)).toBe(5);
      expect(last.x + 10).toBeLessThanOrEqual(width - RAIL_PAD);
      if (width < 78) {
        expect(r.more).not.toBeNull();
        expect(r.more!.x).toBeGreaterThanOrEqual(last.x + 10);
        expect(r.more!.x + 13).toBeLessThanOrEqual(width - RAIL_PAD + 2);
      } else {
        expect(r.more).toBeNull();
      }
    }
  });

  it('shows the bar of a two-bar block that an effect covers', () => {
    const r = layoutRail([{ type: 'soft', from: 16, to: 32 }], 32, 143, 10);
    expect(r.covers[0]!.x).toBeCloseTo(RAIL_PAD + 133 / 2);
    expect(r.covers[0]!.w).toBeCloseTo(133 / 2);
    expect(r.marks[0]!.x).toBeCloseTo(RAIL_PAD + 133 / 2);
  });
});

describe('effects in words', () => {
  it('names each kind once, with the bars and steps it sits on', () => {
    let s = defaultSong();
    s = addEffect(s, { level: 'step', ...T(s), step: 2 }, 'roll');
    s = addEffect(s, { level: 'step', ...T(s), step: 10 }, 'roll');
    s = addEffect(s, { level: 'block', ...T(s) }, 'crush');
    expect(blockFxWords(s, block0(s))).toEqual(['Roll on steps 3 and 11', 'Crush']);
  });

  it('lists what a block hears from its instrument, its bar of the song and the song', () => {
    let s = addBar(defaultSong());
    s = addEffect(s, { level: 'track', trackId: drums(s).id }, 'drive');
    s = addEffect(s, { level: 'songBar', bar: 0 }, 'muffle');
    s = addEffect(s, { level: 'songBar', bar: 1 }, 'crush');
    s = addEffect(s, { level: 'song' }, 'echo');
    const words = outerFxWords(s, drums(s), block0(s));
    expect(words[0]).toMatch(/^Drive, on all of /);
    expect(words).toContain('Muffle, on bar 1 (every instrument)');
    expect(words.some((w) => w.startsWith('Crush'))).toBe(false);
    expect(words[words.length - 1]).toBe('Echo, on the whole song');
  });
});
