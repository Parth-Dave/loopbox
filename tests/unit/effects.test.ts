import { describe, expect, it } from 'vitest';
import { allEffects, effect, rollRepeats, velocityOf } from '../../web/src/core/audio/effects/registry';
import { crushLevels, fxTargets, muffleHz } from '../../web/src/core/audio/effects/sound';
import { Sequencer } from '../../web/src/core/audio/sequencer';
import {
  addBar, addTrack, copyBlock, defaultSong, editBlock, removeBar, setBlockGrid, setBlockLength, setGrid,
} from '../../web/src/core/song/actions';
import {
  addEffect, blockMarks, effectsAt, effectsOn, findEffect, moveEffect, removeEffect, setEffect, typesUsed,
  type FxTarget,
} from '../../web/src/core/song/effects';
import { cleanEffects, loadSong, memoryKV, SongSaver } from '../../web/src/core/song/persist';
import type { Song } from '../../web/src/core/song/types';
import { seeded } from './helpers/legacy';
import { withoutIds } from './helpers/song';

const drums = (s: Song) => s.tracks[0]!;
const block0 = (s: Song) => drums(s).blocks[0]!;
const at = (s: Song, bar: number, step = -1) => effectsAt(s, drums(s), bar, step);
const T = (s: Song) => ({ trackId: drums(s).id, blockId: block0(s).id });

describe('effect list', () => {
  it('has every effect on the redesign board, with words and a drawing', () => {
    expect(allEffects().map((e) => e.label)).toEqual([
      'Echo', 'Crush', 'Drive', 'Muffle', 'Thin', 'Dust', 'Hall', 'Spread', 'Pan', 'Swirl', 'Pump', 'Chop',
      'Sweep', 'Rise', 'Swell', 'Stop', 'Loud', 'Soft', 'Roll', 'Octave up', 'Arp', 'Dive', 'Backwards', 'Chance', 'Every few',
    ]);
    for (const e of allEffects()) {
      expect(e.draw?.(0.5, 0.5), e.id).toBeDefined();
      expect(e.blurb.length).toBeGreaterThan(3);
      for (const v of [0, 0.5, 1]) expect(e.words(v)).toBeTruthy();
    }
    expect(effect('echo')!.extra!.label).toBe('Time');
  });

  it('maps amounts to plain numbers', () => {
    expect(velocityOf(0, 0)).toBe(1);
    expect(velocityOf(1, 0)).toBe(2);
    expect(velocityOf(0, 1)).toBeCloseTo(0.2);
    expect([0, 0.4, 0.9].map(rollRepeats)).toEqual([2, 3, 4]);
    expect(crushLevels(0)).toBe(64);
    expect(crushLevels(1)).toBe(4);
    expect(muffleHz(0)).toBe(4000);
    expect(muffleHz(1)).toBeCloseTo(300);
  });

  it('leaves the sound alone when no effect is heard', () => {
    const t = fxTargets(new Map());
    expect(t.driveWet).toBe(0);
    expect(t.crushWet).toBe(0);
    expect(t.muffle).toBe(20000);
    expect(t.echo).toBe(0);
  });
});

describe('where effects are heard', () => {
  it('covers everything inside the place it is put', () => {
    let s = addBar(defaultSong());
    s = addEffect(s, { level: 'song' }, 'crush');
    s = addEffect(s, { level: 'songBar', bar: 1 }, 'muffle');
    s = addEffect(s, { level: 'track', trackId: drums(s).id }, 'drive');
    s = addEffect(s, { level: 'step', ...T(s), step: 3 }, 'roll');
    expect([...at(s, 0).keys()].sort()).toEqual(['crush', 'drive']);
    expect([...at(s, 1).keys()].sort()).toEqual(['crush', 'drive', 'muffle']);
    expect(at(s, 0, 3).has('roll')).toBe(true);
    expect(at(s, 0, 4).has('roll')).toBe(false);
  });

  it('stacks different effects and lets the innermost one of the same kind win', () => {
    let s = defaultSong();
    s = addEffect(s, { level: 'block', ...T(s) }, 'loud');
    s = addEffect(s, { level: 'bar', ...T(s), barInBlock: 0 }, 'soft');
    s = addEffect(s, { level: 'step', ...T(s), step: 2 }, 'loud');
    const stepId = effectsOn(s, { level: 'step', ...T(s), step: 2 })[0]!.id;
    s = setEffect(s, stepId, { amount: 0.9 });
    expect(at(s, 0, 0).get('loud')!.level).toBe('block');
    expect(at(s, 0, 0).get('soft')!.level).toBe('bar');
    expect(at(s, 0, 2).get('loud')!.use.amount).toBe(0.9);
    expect(at(s, 0, 2).get('loud')!.level).toBe('step');
    // A step can switch off what its block sets.
    s = setEffect(s, stepId, { amount: 0 });
    expect(at(s, 0, 2).has('loud')).toBe(false);
    expect(at(s, 0, 1).has('loud')).toBe(true);
  });

  it('adds each effect once per place, and changes, moves and removes it', () => {
    let s = defaultSong();
    const place: FxTarget = { level: 'block', ...T(s) };
    s = addEffect(s, place, 'echo', 'e1');
    expect(addEffect(s, place, 'echo')).toBe(s);
    expect(addEffect(s, place, 'nope')).toBe(s);
    expect(findEffect(s, 'e1')!.use).toMatchObject({ type: 'echo', amount: 0.5, extra: 0.5 });
    s = setEffect(s, 'e1', { extra: 0.9, amount: 2 });
    expect(findEffect(s, 'e1')!.use).toMatchObject({ amount: 1, extra: 0.9 });
    s = moveEffect(s, 'e1', { level: 'song' });
    expect(findEffect(s, 'e1')!.target).toEqual({ level: 'song' });
    expect(block0(s).fx).toBeUndefined();
    expect(s.fx).toHaveLength(1);
    s = removeEffect(s, 'e1');
    expect(s.fx).toBeUndefined();
    expect(typesUsed(s).size).toBe(0);
  });

  it('hears a bar of the song over what an instrument sets for the whole song (D1)', () => {
    let s = addBar(defaultSong());
    s = setEffect(addEffect(s, { level: 'track', trackId: drums(s).id }, 'muffle', 'inst'), 'inst', { amount: 0.2 });
    s = setEffect(addEffect(s, { level: 'songBar', bar: 1 }, 'muffle', 'bar'), 'bar', { amount: 0.9 });
    expect(at(s, 0).get('muffle')!.use.id).toBe('inst');
    expect(at(s, 1).get('muffle')!.use.id).toBe('bar');
  });

  it('reports marks for the block strip', () => {
    let s = defaultSong();
    s = addEffect(s, { level: 'block', ...T(s) }, 'crush');
    s = addEffect(s, { level: 'step', ...T(s), step: 4 }, 'roll');
    const m = blockMarks(s, block0(s));
    expect(m.whole.map((u) => u.type)).toEqual(['crush']);
    expect(m.spans).toEqual([{ from: 4, to: 5, type: 'roll', level: 'step' }]);
  });
});

describe('effects survive edits', () => {
  const withStep = (step = 3): Song => {
    const s = defaultSong();
    return addEffect(addEffect(s, { level: 'step', ...T(s), step }, 'roll'), { level: 'block', ...T(s) }, 'drive');
  };

  it('copies with the block, under new ids', () => {
    const src = withStep();
    const s = copyBlock(src, drums(src).id, 0, 2);
    const [a, b] = drums(s).blocks;
    expect(b!.fx!.map((f) => f.type)).toEqual(['roll', 'drive']);
    expect(b!.fx![0]!.id).not.toBe(a!.fx![0]!.id);
    expect(at(s, 2, 3).has('roll')).toBe(true);
  });

  it('repeats into new bars and is cut off when the block gets shorter', () => {
    let s = withStep(3);
    s = setBlockLength(s, drums(s).id, block0(s).id, 2);
    expect(at(s, 1, 16 + 3).has('roll')).toBe(true);
    s = setBlockLength(s, drums(s).id, block0(s).id, 1);
    expect(block0(s).fx!.filter((f) => f.span)).toHaveLength(1);
  });

  it('moves to the nearest step when the grid changes, and slides with the notes', () => {
    let s = withStep(4);
    s = setBlockGrid(s, drums(s).id, block0(s).id, 8);
    expect(effectsOn(s, { level: 'step', ...T(s), step: 2 })[0]!.type).toBe('roll');
    s = setGrid(withStep(4), 32);
    expect(effectsOn(s, { level: 'step', ...T(s), step: 8 })[0]!.type).toBe('roll');
    const late = withStep(15);
    s = editBlock(late, drums(late).id, block0(late).id, 'right');
    expect(effectsOn(s, { level: 'step', ...T(s), step: 0 })[0]!.type).toBe('roll');
  });

  it('keeps a bar effect on its bar when the notes slide', () => {
    let s = defaultSong();
    s = addEffect(s, { level: 'bar', ...T(s), barInBlock: 0 }, 'soft');
    s = editBlock(s, drums(s).id, block0(s).id, 'left');
    expect(effectsOn(s, { level: 'bar', ...T(s), barInBlock: 0 })).toHaveLength(1);
  });

  it('follows a removed bar', () => {
    let s = defaultSong();
    s = setBlockLength(s, drums(s).id, block0(s).id, 3);
    s = addEffect(s, { level: 'bar', ...T(s), barInBlock: 2 }, 'muffle');
    s = addEffect(s, { level: 'bar', ...T(s), barInBlock: 1 }, 'crush');
    s = addEffect(s, { level: 'songBar', bar: 2 }, 'echo');
    s = addEffect(s, { level: 'songBar', bar: 1 }, 'drive');
    s = removeBar(s, 1);
    expect(at(s, 1).has('muffle')).toBe(true);
    expect(at(s, 1).has('echo')).toBe(true);
    expect(typesUsed(s).has('crush')).toBe(false);
    expect(typesUsed(s).has('drive')).toBe(false);
  });
});

describe('note effects in the sequencer', () => {
  function stepEvents(s: Song, step: number) {
    const q = new Sequencer();
    for (let i = 0; i <= step; i++) q.advance(s);
    return q.events(s);
  }

  it('plays Loud harder, Soft gentler, and Roll several times', () => {
    let s = defaultSong();
    s = addEffect(s, { level: 'step', ...T(s), step: 0 }, 'loud');
    s = addEffect(s, { level: 'step', ...T(s), step: 4 }, 'soft');
    s = addEffect(s, { level: 'step', ...T(s), step: 8 }, 'roll');
    expect(stepEvents(s, 0)[0]!.velocity).toBe(1.5);
    expect(stepEvents(s, 4)[0]!.velocity).toBeCloseTo(0.6);
    expect(stepEvents(s, 8)[0]).toMatchObject({ what: 'kick', repeats: 3 });
    expect(stepEvents(s, 12)[0]!.velocity).toBeUndefined();
  });

  it('plays notes an octave up, and leaves drums alone', () => {
    let s = addTrack(defaultSong(), 'bass', seeded(2));
    const bass = s.tracks[1]!;
    const before = new Sequencer();
    const plain = (() => { for (let i = 0; i < 16; i++) { before.advance(s); const e = before.events(s).find((x) => x.trackId === bass.id); if (e) return { i, e }; } return null; })()!;
    expect(plain).not.toBeNull();
    s = addEffect(s, { level: 'track', trackId: bass.id }, 'octave');
    s = addEffect(s, { level: 'track', trackId: drums(s).id }, 'octave');
    const ev = stepEvents(s, plain.i);
    const up = ev.find((x) => x.trackId === bass.id)!;
    expect(up.what).toEqual((plain.e.what as number[]).map((n) => n + 12));
    const hits = stepEvents(s, 0).filter((x) => x.trackId === drums(s).id).map((x) => x.what);
    expect(hits).toContain('kick');
  });

  it('reports the sound effects heard on each instrument', () => {
    let s = defaultSong();
    s = addEffect(s, { level: 'step', ...T(s), step: 1 }, 'crush');
    s = addEffect(s, { level: 'song' }, 'loud');
    const q = new Sequencer();
    q.advance(s);
    expect(q.soundFx(s).get(drums(s).id)!.size).toBe(0);
    q.advance(s);
    expect([...q.soundFx(s).get(drums(s).id)!.keys()]).toEqual(['crush']);
  });
});

describe('saving effects', () => {
  it('saves and loads effects at every level', async () => {
    let s = addBar(defaultSong());
    s = addEffect(s, { level: 'song' }, 'echo');
    s = addEffect(s, { level: 'songBar', bar: 1 }, 'muffle');
    s = addEffect(s, { level: 'track', trackId: drums(s).id }, 'drive');
    s = addEffect(s, { level: 'step', ...T(s), step: 2 }, 'roll');
    const kv = memoryKV();
    await new SongSaver(kv).save(s);
    expect(withoutIds(await loadSong(kv))).toEqual(withoutIds(s));
  });

  it('drops effects it does not know, or that do not fit', () => {
    const s = defaultSong();
    const bad = {
      ...s,
      fx: [{ id: 'a', type: 'laser', amount: 1 }, { id: 'b', type: 'crush', amount: 0.3 }],
      barFx: [{ id: 'c', type: 'echo', amount: 0.5, bar: 9 }],
      tracks: [{ ...drums(s), blocks: [{ ...block0(s), fx: [{ id: 'd', type: 'roll', amount: 0.5, span: { from: 3, to: 99 } }] }] }],
    } as Song;
    const clean = cleanEffects(bad);
    expect(clean.fx!.map((f) => f.type)).toEqual(['crush']);
    expect(clean.barFx).toBeUndefined();
    expect(clean.tracks[0]!.blocks[0]!.fx).toBeUndefined();
  });

  it('leaves songs without effects exactly as they were', () => {
    const s = defaultSong();
    expect(cleanEffects(s)).toEqual(s);
  });
});
