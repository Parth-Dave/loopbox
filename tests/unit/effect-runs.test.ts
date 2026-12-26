/* Effects on a run of the song's bars, and dragging them (docs/redesign/14, TASK-016).
   An 8-bar song: Drums (two 4-bar blocks), Bass (a block in every bar), Lead (bars 3–4 and
   7–8), Piano (bars 1–4), as on effect-drag-board.html. Bars are counted from 0 here. */
import { describe, expect, it } from 'vitest';
import { addBar, addTrack, blockAt, defaultSong, duplicateBar, insertBar, removeBar, setBlockLength } from '../../web/src/core/song/actions';
import {
  addEffect, copyEffectTo, dropNotes, effectsAt, findEffect, landing, moveEffect, overridesOf, placeWords, runOf, setEffect, setRun, takeOffBars, type FxTarget,
} from '../../web/src/core/song/effects';
import { commands } from '../../web/src/core/song/commands';
import { readSong } from '../../web/src/core/song/read';
import { readShare, writeShare } from '../../web/src/core/song/share';
import type { Song, Track } from '../../web/src/core/song/types';
import { placesFor } from '../../web/src/workspaces/effects/text';
import { seeded } from './helpers/legacy';

function song8(): Song {
  let s = defaultSong();
  while (s.length < 8) s = addBar(s);
  s = addTrack(s, 'bass', seeded(2));
  s = addTrack(s, 'lead', seeded(3));
  s = addTrack(s, 'piano', seeded(4));
  const t = (i: number) => s.tracks[i]!;
  // Drums: bars 1–4 and 5–8.
  s = setBlockLength(s, t(0).id, blockAt(t(0), 0)!.id, 4);
  s = setBlockLength(s, t(0).id, blockAt(t(0), 4)!.id, 4);
  // Lead: bars 3–4 and 7–8 only.
  s = { ...s, tracks: s.tracks.map((x, i) => (i === 2 ? { ...x, blocks: x.blocks.filter((b) => [2, 6].includes(b.start)) } : x)) };
  s = setBlockLength(s, t(2).id, blockAt(t(2), 2)!.id, 2);
  s = setBlockLength(s, t(2).id, blockAt(t(2), 6)!.id, 2);
  // Piano: bars 1–4.
  s = { ...s, tracks: s.tracks.map((x, i) => (i === 3 ? { ...x, blocks: x.blocks.filter((b) => b.start === 0) } : x)) };
  s = setBlockLength(s, t(3).id, blockAt(t(3), 0)!.id, 4);
  return s;
}
const ids = (s: Song) => ({ drums: s.tracks[0]!.id, bass: s.tracks[1]!.id, lead: s.tracks[2]!.id, piano: s.tracks[3]!.id });
const tr = (s: Song, id: string): Track => s.tracks.find((t) => t.id === id)!;
/** The bars (from 0) of an instrument where `type` is heard at `amount`. */
const heard = (s: Song, trackId: string, type: string, amount?: number): number[] =>
  Array.from({ length: s.length }, (_, b) => b).filter((b) => {
    const h = effectsAt(s, tr(s, trackId), b).get(type);
    return !!h && (amount === undefined || h.use.amount === amount);
  });

/** An effect of a kind at a place, with an amount: made on a free place, then moved there, as
    "Plays on" does (adding where the same kind already covers the place opens that one instead). */
function put(s: Song, target: FxTarget, id: string, amount: number, type = 'muffle'): Song {
  const p = blockAt(tr(s, ids(s).piano), 0)!;
  s = setEffect(addEffect(s, { level: 'block', trackId: ids(s).piano, blockId: p.id }, type, id), id, { amount });
  return moveEffect(s, id, target);
}

/** Muffle on all of Bass, at 0.5. */
function allOfBass(): Song {
  const s = song8();
  return setEffect(addEffect(s, { level: 'track', trackId: ids(s).bass }, 'muffle', 'm1'), 'm1', { amount: 0.5 });
}

describe('a run of bars', () => {
  it('narrows an effect on all of an instrument to some of its bars, and widens it again', () => {
    let s = allOfBass();
    const { bass } = ids(s);
    s = setRun(s, 'm1', 2, 8);
    expect(findEffect(s, 'm1')!.target).toEqual({ level: 'track', trackId: bass, bar: 2, to: 8 });
    expect(heard(s, bass, 'muffle')).toEqual([2, 3, 4, 5, 6, 7]);
    expect(placeWords(s, findEffect(s, 'm1')!.target)).toBe('Bass, bars 3–8');
    s = setRun(s, 'm1', 2, 4);
    expect(heard(s, bass, 'muffle')).toEqual([2, 3]);
    s = setRun(s, 'm1', 0, 8, true);
    expect(findEffect(s, 'm1')!.target).toEqual({ level: 'track', trackId: bass });
    expect(heard(s, bass, 'muffle')).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('covers a run of bars on every instrument, empty bars included', () => {
    let s = song8();
    s = addEffect(s, { level: 'songBar', bar: 2, to: 4 }, 'muffle', 'e');
    for (const t of s.tracks) expect(heard(s, t.id, 'muffle')).toEqual([2, 3]);
    expect(placeWords(s, findEffect(s, 'e')!.target)).toBe('bars 3–4, every instrument');
    expect(s.barFx).toEqual([expect.objectContaining({ bar: 2, to: 4 })]);
    // All bars of every instrument is the whole song, which grows with it.
    s = setRun(s, 'e', 0, 8, true);
    expect(findEffect(s, 'e')!.target).toEqual({ level: 'song' });
    expect(s.barFx).toBeUndefined();
  });

  it('leaves a gap: the same settings on both sides, as two pieces', () => {
    let s = allOfBass();
    const { bass } = ids(s);
    s = takeOffBars(s, 'm1', 4, 6);
    expect(heard(s, bass, 'muffle', 0.5)).toEqual([0, 1, 2, 3, 6, 7]);
    const runs = tr(s, bass).fx!.map((f) => [f.bar, f.to, f.amount]);
    expect(runs).toEqual([[0, 4, 0.5], [6, 8, 0.5]]);
    expect(tr(s, bass).fx![0]!.id).toBe('m1');
    // Taking off an end leaves one piece; taking off every bar takes it away.
    s = takeOffBars(s, 'm1', 0, 2);
    expect(heard(s, bass, 'muffle')).toEqual([2, 3, 6, 7]);
    expect(findEffect(takeOffBars(s, 'm1', 0, 8), 'm1')).toBeNull();
  });

  it('says what a gap did', () => {
    const s = allOfBass();
    expect(commands.takeOffBars.said!(s, takeOffBars(s, 'm1', 4, 6), 'm1', 4, 6)).toBe('Muffle taken off bars 5–6 of Bass; it stays on bars 1–4 and 7–8');
  });
});

describe('joining and trimming (E3)', () => {
  it('joins runs with the same effect and settings that touch or overlap', () => {
    let s = song8();
    const { lead } = ids(s);
    s = addEffect(s, { level: 'track', trackId: lead, bar: 2, to: 4 }, 'muffle', 'a');
    s = addEffect(s, { level: 'track', trackId: lead, bar: 4, to: 6 }, 'muffle', 'b');
    expect(tr(s, lead).fx!.map((f) => [f.id, f.bar, f.to])).toEqual([['b', 2, 6]]);
    // Copies made bar by bar on every instrument become one run.
    let e = song8();
    for (const bar of [3, 4, 5, 6]) e = addEffect(e, { level: 'songBar', bar }, 'echo', `e${bar}`);
    expect(e.barFx!.map((f) => [f.bar, f.to])).toEqual([[3, 7]]);
  });

  it('trims a run with other settings, splitting it when the new one sits inside', () => {
    let s = setRun(allOfBass(), 'm1', 0, 8);
    const { bass } = ids(s);
    s = put(s, { level: 'track', trackId: bass, bar: 4, to: 6 }, 'n', 0.9);
    const fx = tr(s, bass).fx!.map((f) => [f.bar, f.to, f.amount]);
    expect(fx).toEqual([[0, 4, 0.5], [4, 6, 0.9], [6, 8, 0.5]]);
    expect(heard(s, bass, 'muffle', 0.9)).toEqual([4, 5]);
    expect(heard(s, bass, 'muffle', 0.5)).toEqual([0, 1, 2, 3, 6, 7]);
    // Other kinds are left alone.
    expect(addEffect(s, { level: 'track', trackId: bass, bar: 0, to: 2 }, 'echo', 'x').tracks[1]!.fx!.filter((f) => f.type === 'muffle')).toHaveLength(3);
  });

  it('keeps one on all bars whole under a run with other settings, and lets it replace runs when it is placed', () => {
    let s = allOfBass();
    const { bass } = ids(s);
    s = put(s, { level: 'track', trackId: bass, bar: 4, to: 6 }, 'n', 0.9);
    expect(tr(s, bass).fx!.map((f) => [f.bar, f.to, f.amount])).toEqual([[undefined, undefined, 0.5], [4, 6, 0.9]]);
    expect(heard(s, bass, 'muffle', 0.9)).toEqual([4, 5]);
    expect(heard(s, bass, 'muffle', 0.5)).toEqual([0, 1, 2, 3, 6, 7]);
    // Widened back to all bars, it replaces the run.
    s = setRun(s, 'n', 0, 8, true);
    expect(tr(s, bass).fx!.map((f) => [f.id, f.bar])).toEqual([['n', undefined]]);
  });

  it('keeps one scope apart from another: every instrument does not trim an instrument', () => {
    let s = allOfBass();
    s = addEffect(s, { level: 'songBar', bar: 2, to: 4 }, 'muffle', 'e');
    expect(tr(s, ids(s).bass).fx).toHaveLength(1);
    expect(s.barFx).toHaveLength(1);
  });
});

describe('who wins (E2)', () => {
  it('hears the shorter run; on the same bars, the one on one instrument; a block over both', () => {
    let s = song8();
    const { bass, drums } = ids(s);
    s = put(s, { level: 'song' }, 'song', 0.1);
    s = put(s, { level: 'track', trackId: bass }, 'all', 0.2);
    s = put(s, { level: 'songBar', bar: 2, to: 6 }, 'four', 0.3);
    s = put(s, { level: 'track', trackId: bass, bar: 4, to: 6 }, 'two', 0.4);
    s = put(s, { level: 'songBar', bar: 5 }, 'one', 0.5);
    // The whole song's one stays whole under the runs, so the bars around them sound as they did.
    expect(s.fx).toHaveLength(1);
    expect(s.barFx!.map((f) => [f.bar, f.to])).toEqual([[2, 5], [5, undefined]]);
    const amount = (trackId: string, bar: number) => effectsAt(s, tr(s, trackId), bar).get('muffle')?.use.amount;
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((b) => amount(bass, b))).toEqual([0.2, 0.2, 0.3, 0.3, 0.4, 0.5, 0.2, 0.2]);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((b) => amount(drums, b))).toEqual([0.1, 0.1, 0.3, 0.3, 0.3, 0.5, 0.1, 0.1]);
    // An effect on a block's notes wins over the shortest run.
    const blk = blockAt(tr(s, bass), 5)!;
    s = setEffect(addEffect(s, { level: 'block', trackId: bass, blockId: blk.id }, 'muffle', 'blk'), 'blk', { amount: 0.6 });
    expect(amount(bass, 5)).toBe(0.6);
    // "What wins is shown" follows the same order.
    expect(overridesOf(s, 'all').map((o) => o.use.id).sort()).toEqual(['blk', 'four', 'one', 'two'].sort());
    expect(overridesOf(s, 'four').map((o) => o.use.id)).toEqual(['two']);
    expect(overridesOf(s, 'two').map((o) => o.use.id)).toEqual(['one', 'blk']);
    expect(overridesOf(s, 'one').map((o) => o.use.id)).toEqual(['blk']);
  });
});

describe('dragging an effect (landing, copy, notes)', () => {
  it('lands a run on another instrument or on the bar numbers with the same length', () => {
    let s = allOfBass();
    const { bass, lead } = ids(s);
    s = setRun(s, 'm1', 2, 4);
    expect(landing(s, 'm1', lead, 2)).toEqual({ level: 'track', trackId: lead, bar: 2, to: 4 });
    expect(landing(s, 'm1', null, 2)).toEqual({ level: 'songBar', bar: 2, to: 4 });
    // It stays inside the song.
    expect(landing(s, 'm1', bass, 7)).toEqual({ level: 'track', trackId: bass, bar: 6, to: 8 });
  });

  it('copies to Lead, replacing Lead’s own Muffle there, and says so', () => {
    let s = setRun(allOfBass(), 'm1', 2, 4);
    const { lead } = ids(s);
    s = put(s, { level: 'track', trackId: lead, bar: 2, to: 4 }, 'lm', 0.9);
    const at = landing(s, 'm1', lead, 2)!;
    expect(dropNotes(s, 'm1', at).replaces).toBe("replaces Lead's own Muffle there");
    const after = copyEffectTo(s, 'm1', at, 'copy');
    expect(heard(after, lead, 'muffle', 0.5)).toEqual([2, 3]);
    expect(findEffect(after, 'lm')).toBeNull();
    expect(commands.copyEffectTo.said!(s, after, 'm1', at, 'copy')).toBe('Muffle copied to Lead, bars 3–4. It replaced the Muffle that was there');
    // The source stays: a drag copies, as a block drag does.
    expect(findEffect(after, 'm1')).not.toBeNull();
  });

  it('copies onto the bar numbers for every instrument, naming a smaller place that still wins', () => {
    let s = setRun(allOfBass(), 'm1', 2, 4);
    const { drums } = ids(s);
    const d = blockAt(tr(s, drums), 3)!;
    // Drums' own Muffle on step 3 of bar 4.
    s = addEffect(s, { level: 'step', trackId: drums, blockId: d.id, step: 3 * 16 + 2 }, 'muffle', 'dm');
    const at = landing(s, 'm1', null, 2)!;
    expect(dropNotes(s, 'm1', at).stillWins).toBe("Drums' own Muffle on step 3 of bar 4 still wins there");
    const after = copyEffectTo(s, 'm1', at, 'every');
    expect(commands.copyEffectTo.said!(s, after, 'm1', at, 'every')).toBe('Muffle copied to bars 3–4, every instrument');
  });

  it('moves a rail mark to another block keeping its kind, and not where nothing plays', () => {
    let s = song8();
    const { drums, piano, lead } = ids(s);
    const d = blockAt(tr(s, drums), 3)!;
    s = addEffect(s, { level: 'step', trackId: drums, blockId: d.id, step: 3 * 16 + 2 }, 'muffle', 'dm');
    const p = blockAt(tr(s, piano), 3)!;
    const at = landing(s, 'dm', piano, 3)!;
    expect(at).toEqual({ level: 'step', trackId: piano, blockId: p.id, step: 3 * 16 + 2 });
    const after = copyEffectTo(s, 'dm', at, 'pm');
    expect(commands.copyEffectTo.said!(s, after, 'dm', at, 'pm')).toBe('Muffle copied to step 3 of bar 4 of Piano');
    expect(landing(s, 'dm', lead, 0)).toBeNull();
    expect(landing(s, 'dm', null, 3)).toEqual({ level: 'songBar', bar: 3 });
    // A bar stays a bar.
    const bar: FxTarget = { level: 'bar', trackId: drums, blockId: d.id, barInBlock: 1 };
    s = addEffect(s, bar, 'echo', 'de');
    expect(landing(s, 'de', piano, 2)).toEqual({ level: 'bar', trackId: piano, blockId: p.id, barInBlock: 2 });
  });

  it('says a move on the song’s bars, and a join', () => {
    let s = allOfBass();
    const { lead } = ids(s);
    s = setRun(s, 'm1', 2, 4);
    const to: FxTarget = { level: 'track', trackId: lead, bar: 4, to: 6 };
    s = put(s, { level: 'track', trackId: lead, bar: 2, to: 4 }, 'lm', 0.5);
    const after = moveEffect(s, 'm1', to);
    expect(commands.moveEffect.said!(s, after, 'm1', to)).toBe('Muffle now on Lead, bars 3–6. It joined with the Muffle on bars 3–4');
  });
});

describe('the ladder for an effect on the song’s bars', () => {
  it('reads its run on this instrument, on every instrument, and the whole song', () => {
    const all = allOfBass();
    const s = setRun(all, 'm1', 2, 8);
    const at = findEffect(s, 'm1')!.target;
    expect(placesFor(s, at).map((p) => `${p.label} / ${p.sub}`)).toEqual(['Bars 3–8 / of Bass', 'Bars 3–8 / every instrument', 'Whole song / every instrument']);
    expect(placesFor(all, { level: 'track', trackId: ids(all).bass }).map((p) => p.label)).toEqual(['All of Bass', 'Whole song']);
    expect(runOf(s, at)).toEqual({ scope: ids(s).bass, from: 2, to: 8, all: false });
  });
});

describe('bars added and removed', () => {
  it('moves and stretches runs, and a copied bar extends a run ending on it', () => {
    let s = song8();
    const { bass } = ids(s);
    s = addEffect(s, { level: 'track', trackId: bass, bar: 2, to: 4 }, 'muffle', 'r');
    s = addEffect(s, { level: 'songBar', bar: 5, to: 7 }, 'echo', 'e');
    s = insertBar(s, 3);
    expect([tr(s, bass).fx![0]!.bar, tr(s, bass).fx![0]!.to]).toEqual([2, 5]);
    expect([s.barFx![0]!.bar, s.barFx![0]!.to]).toEqual([6, 8]);
    s = removeBar(s, 0);
    expect([tr(s, bass).fx![0]!.bar, tr(s, bass).fx![0]!.to]).toEqual([1, 4]);
    s = duplicateBar(s, 3);
    expect([tr(s, bass).fx![0]!.bar, tr(s, bass).fx![0]!.to]).toEqual([1, 5]);
    // A one-bar run on every instrument removed with its bar goes.
    let one = addEffect(song8(), { level: 'songBar', bar: 4 }, 'echo', 'o');
    one = removeBar(one, 4);
    expect(one.barFx).toBeUndefined();
  });
});

describe('saving and sharing a run', () => {
  it('comes back from the share string and the saved file', () => {
    let s = setRun(allOfBass(), 'm1', 0, 3);
    s = addEffect(s, { level: 'songBar', bar: 2, to: 5 }, 'echo', 'e');
    const back = readShare(writeShare(s));
    if (!back.ok) throw new Error('not read');
    expect(back.song.tracks[1]!.fx![0]).toMatchObject({ type: 'muffle', bar: 0, to: 3 });
    expect(back.song.barFx![0]).toMatchObject({ type: 'echo', bar: 2, to: 5 });
    const file = readSong(JSON.parse(JSON.stringify(s)));
    if (!file.ok) throw new Error('not read');
    expect(file.song.tracks[1]!.fx![0]).toMatchObject({ bar: 0, to: 3 });
    expect(file.song.barFx![0]).toMatchObject({ bar: 2, to: 5 });
  });

  it('cuts a run that runs past the song, and drops one that starts after it', () => {
    const s = allOfBass();
    const raw = JSON.parse(JSON.stringify(s));
    raw.tracks[1].fx = [{ id: 'a', type: 'muffle', amount: 0.5, bar: 6, to: 12 }, { id: 'b', type: 'echo', amount: 0.5, bar: 9, to: 10 }];
    const r = readSong(raw);
    if (!r.ok) throw new Error('not read');
    expect(r.song.tracks[1]!.fx).toEqual([expect.objectContaining({ bar: 6, to: 8 })]);
    expect(r.notices.length).toBeGreaterThan(0);
  });
});
