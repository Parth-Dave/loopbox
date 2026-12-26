/* The reported bug (TASK-015): "apply to the whole bar 12 for all instruments" did not
   cover the whole bar. A song with blocks of different lengths and grids around bar 12. */
import { describe, expect, it } from 'vitest';
import { addBar, addTrack, blockAt, defaultSong, setBlockGrid, setBlockLength } from '../../web/src/core/song/actions';
import { addEffect, copyToTracks, effectsAt, findEffect, overridesOf, placeWords, setEffect, type FxTarget } from '../../web/src/core/song/effects';
import { commands } from '../../web/src/core/song/commands';
import { placesFor } from '../../web/src/workspaces/effects/text';
import type { Song, Track } from '../../web/src/core/song/types';
import { seeded } from './helpers/legacy';

/** Drums: one 4-bar block over bars 9 to 12. Bass: a 2-bar block over 11 to 12, 12 steps a bar.
    Lead: 1-bar blocks, 8 steps a bar at bar 12. Piano: 1-bar blocks of 16 steps. */
function song12(): Song {
  let s = defaultSong();
  while (s.length < 12) s = addBar(s);
  s = addTrack(s, 'bass', seeded(2));
  s = addTrack(s, 'lead', seeded(3));
  s = addTrack(s, 'piano', seeded(4));
  const id = (i: number) => s.tracks[i]!.id;
  s = setBlockLength(s, id(0), blockAt(s.tracks[0]!, 8)!.id, 4);
  s = setBlockLength(s, id(1), blockAt(s.tracks[1]!, 10)!.id, 2);
  s = setBlockGrid(s, id(1), blockAt(s.tracks[1]!, 10)!.id, 12);
  s = setBlockGrid(s, id(2), blockAt(s.tracks[2]!, 11)!.id, 8);
  return s;
}
const BAR12 = 11;
const grid = (s: Song, t: Track) => blockAt(t, BAR12)!.grid ?? s.stepsPerBar;

/** The steps of bar 12 on this instrument where `type` is not heard at `amount`. */
function gaps(s: Song, t: Track, type: string, amount: number): number[] {
  const b = blockAt(t, BAR12)!;
  const g = grid(s, t);
  const out: number[] = [];
  for (let k = 0; k < g; k++) if (effectsAt(s, t, BAR12, (BAR12 - b.start) * g + k).get(type)?.use.amount !== amount) out.push(k);
  return out;
}

/** Echo on bar 12 of the drums' 4-bar block, at 0.8. */
function withEcho(s: Song): Song {
  const d = blockAt(s.tracks[0]!, BAR12)!;
  const at: FxTarget = { level: 'bar', trackId: s.tracks[0]!.id, blockId: d.id, barInBlock: 3 };
  return setEffect(addEffect(s, at, 'echo', 'e1'), 'e1', { amount: 0.8 });
}
const others = (s: Song) => s.tracks.slice(1).map((t) => t.id);

describe('copying an effect on bar 12 to every instrument', () => {
  it('is heard on every step of bar 12, and nowhere else', () => {
    const w = withEcho(song12());
    const s = copyToTracks(w, 'e1', others(w));
    for (const t of s.tracks) {
      expect(gaps(s, t, 'echo', 0.8)).toEqual([]);
      expect(effectsAt(s, t, BAR12 - 1).has('echo')).toBe(false);
    }
  });

  it('wins over the same effect set on steps inside that bar on the other instruments', () => {
    let s = withEcho(song12());
    const bass = s.tracks[1]!;
    const bb = blockAt(bass, BAR12)!;
    // The bass already has a quiet echo on step 3 of bar 12 and a switched-off one on step 7.
    s = setEffect(addEffect(s, { level: 'step', trackId: bass.id, blockId: bb.id, step: 12 + 2 }, 'echo', 'q'), 'q', { amount: 0.2 });
    s = setEffect(addEffect(s, { level: 'step', trackId: bass.id, blockId: bb.id, step: 12 + 6 }, 'echo', 'z'), 'z', { amount: 0 });
    // And an echo on step 2 of bar 11, outside the stretch: it stays.
    s = addEffect(s, { level: 'step', trackId: bass.id, blockId: bb.id, step: 1 }, 'echo', 'keep');
    const out = copyToTracks(s, 'e1', others(s));
    expect(gaps(out, out.tracks[1]!, 'echo', 0.8)).toEqual([]);
    expect(findEffect(out, 'keep')).not.toBeNull();
  });

  it('stays a bar effect on a one-bar block, so it reads "on bar 12" like the one it came from', () => {
    const w = withEcho(song12());
    const s = copyToTracks(w, 'e1', others(w));
    for (const i of [2, 3]) {
      const t = s.tracks[i]!;
      const fx = blockAt(t, BAR12)!.fx!;
      expect(fx).toHaveLength(1);
      expect(fx[0]!.span).toEqual({ from: 0, to: grid(s, t) });
      expect(findEffect(s, fx[0]!.id)!.target.level).toBe('bar');
    }
  });

  it('puts a whole-block effect on the bars it shares with a block that only partly overlaps it', () => {
    let s = song12();
    const drums = s.tracks[0]!;
    s = addEffect(s, { level: 'block', trackId: drums.id, blockId: blockAt(drums, BAR12)!.id }, 'crush', 'c1');
    const out = copyToTracks(s, 'c1', [s.tracks[1]!.id]);
    // The bass block over bars 11 to 12 lies inside bars 9 to 12: it gets the whole block.
    expect(blockAt(out.tracks[1]!, BAR12)!.fx!.map((f) => f.span)).toEqual([undefined]);
    // The bass block on bar 10 also lies inside: whole block.
    expect(blockAt(out.tracks[1]!, 9)!.fx!.map((f) => f.span)).toEqual([undefined]);
  });

  it('keeps one step one step in a block with another grid', () => {
    let s = song12();
    const piano = s.tracks[3]!;
    const bass = s.tracks[1]!;
    // Step 5 of bar 12 on the piano (16 a bar) is a third of a beat in; the bass has 12 a bar.
    s = addEffect(s, { level: 'step', trackId: piano.id, blockId: blockAt(piano, BAR12)!.id, step: 4 }, 'roll', 'r1');
    const out = copyToTracks(s, 'r1', [bass.id]);
    const f = blockAt(out.tracks[1]!, BAR12)!.fx!;
    expect(f).toHaveLength(1);
    expect(f[0]!.span!.to - f[0]!.span!.from).toBe(1);
    expect(f[0]!.span!.from).toBe(12 + 3);
  });
});

describe('the innermost place wins, even on a one-bar block', () => {
  it('hears the bar effect over the whole-block one, whichever was put first', () => {
    let s = song12();
    const piano = s.tracks[3]!;
    const b = blockAt(piano, BAR12)!;
    s = setEffect(addEffect(s, { level: 'bar', trackId: piano.id, blockId: b.id, barInBlock: 0 }, 'muffle', 'bar'), 'bar', { amount: 0.9 });
    s = setEffect(addEffect(s, { level: 'block', trackId: piano.id, blockId: b.id }, 'muffle', 'blk'), 'blk', { amount: 0.1 });
    const h = effectsAt(s, s.tracks[3]!, BAR12, 0).get('muffle')!;
    expect(h.level).toBe('bar');
    expect(h.use.amount).toBe(0.9);
  });
});

describe('the model of docs/redesign/13', () => {
  it('names every place by the song: a ladder from the step out to the whole song', () => {
    const s = withEcho(song12());
    const bass = s.tracks[1]!;
    const b = blockAt(bass, BAR12)!;
    const ladder = placesFor(s, { level: 'step', trackId: bass.id, blockId: b.id, step: 12 + 2 });
    expect(ladder.map((p) => `${p.label} / ${p.sub}`)).toEqual([
      'Step 3 / of bar 12', 'Bar 12 / Bass', 'Bars 11–12 / the block', 'All of Bass / whole song', 'Bar 12 / every instrument', 'Whole song / every instrument',
    ]);
    // A one-bar block is one bar: no separate "block" choice.
    const lead = s.tracks[2]!;
    const lb = blockAt(lead, BAR12)!;
    expect(placesFor(s, { level: 'block', trackId: lead.id, blockId: lb.id }).map((p) => p.label)).toEqual(['Bar 12', 'All of Lead', 'Bar 12', 'Whole song']);
    expect(placeWords(s, findEffect(s, 'e1')!.target)).toBe('Drums, bar 12');
  });

  it('says which smaller places are heard instead of an effect', () => {
    let s = withEcho(song12());
    const d = blockAt(s.tracks[0]!, BAR12)!;
    s = addEffect(s, { level: 'step', trackId: s.tracks[0]!.id, blockId: d.id, step: 48 + 6 }, 'echo', 'st');
    s = addEffect(s, { level: 'step', trackId: s.tracks[0]!.id, blockId: d.id, step: 2 }, 'echo', 'outside');
    expect(overridesOf(s, 'e1').map((o) => o.use.id)).toEqual(['st']);
    expect(overridesOf(s, 'st')).toEqual([]);
    // "Use this one" takes them off.
    const used = commands.useEffectThere.run(s, 'e1', ['st']);
    expect(findEffect(used, 'st')).toBeNull();
    expect(commands.useEffectThere.said!(s, used, 'e1', ['st'])).toBe('The Echo on Drums, step 7 of bar 12 taken off; this one is heard there now');
  });

  it('copies an effect on a whole instrument to all of the others, and says so', () => {
    let s = song12();
    s = addEffect(s, { level: 'track', trackId: s.tracks[0]!.id }, 'drive', 'd1');
    const ids = s.tracks.slice(1).map((t) => t.id);
    const out = commands.copyEffectToTracks.run(s, 'd1', ids);
    for (const t of out.tracks.slice(1)) expect(t.fx?.map((f) => f.type)).toEqual(['drive']);
    expect(commands.copyEffectToTracks.said!(s, out, 'd1', ids)).toBe('Drive copied to all of 3 instruments');
  });

  it('says where a move put it, and when it replaced one there', () => {
    const s = withEcho(song12());
    const to: FxTarget = { level: 'songBar', bar: BAR12 };
    const out = commands.moveEffect.run(s, 'e1', to);
    expect(commands.moveEffect.said!(s, out, 'e1', to)).toBe('Echo now on bar 12, every instrument');
    const w = copyToTracks(s, 'e1', [s.tracks[1]!.id]);
    const bassCopy = blockAt(w.tracks[1]!, BAR12)!.fx![0]!.id;
    const back = commands.moveEffect.run(w, bassCopy, { level: 'track', trackId: w.tracks[1]!.id });
    expect(commands.moveEffect.said!(w, back, bassCopy, { level: 'track', trackId: w.tracks[1]!.id })).toBe('Echo now on all of Bass');
    const copied = commands.copyEffectToTracks.said!(s, w, 'e1', [s.tracks[1]!.id]);
    expect(copied).toBe('Echo copied to bar 12 of Bass');
  });
});
