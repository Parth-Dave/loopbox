import { describe, expect, it } from 'vitest';
import { defaultSong } from '../../web/src/core/song/actions';
import { addEffect, setEffect } from '../../web/src/core/song/effects';
import { barSeconds } from '../../web/src/core/audio/render';
import { checkCode, midi } from '../../web/src/platform/strudel/code';
import { Schedule } from '../../web/src/platform/strudel/schedule';
import type { StrudelAudio } from '../../web/src/platform/strudel/audio';
import type { Song, Track } from '../../web/src/core/song/types';

interface HitRecord { bar: number; step: number; s?: string; note?: unknown; time: number; gate: number }

/** Runs `bars` bars of `schedule` from a clean reset at the song's grid resolution. */
function runSchedule(song: Song, bars: number, from = 0): HitRecord[] {
  const hits: HitRecord[] = [];
  const fake = {
    trigger: (value: Record<string, any>, _t: Track, time: number, gate: number) => {
      hits.push({ bar: Math.floor(value.bar ?? 0), step: Math.round(((value.bar ?? 0) % 1) * 16), s: value.s, note: value.note, time, gate });
    },
    noise: () => ({ stop() {} }),
  } as unknown as StrudelAudio;
  const schedule = new Schedule(fake);
  schedule.reset(from);
  const grid = song.stepsPerBar;
  const barSec = barSeconds(song) / 1;
  for (let i = 0; i < bars * grid; i++) schedule.step(song, (i / grid) * barSec, 1, song.length - 1);
  return hits;
}

describe('Strudel Schedule rules', () => {
  it('never throws on invalid note names and skips non-finite pitches', () => {
    expect(Number.isNaN(midi('foo'))).toBe(true);
    expect(midi('C4')).toBe(60);
    const song = defaultSong();
    song.tracks = [song.tracks.find((t) => t.type === 'drums')!];
    const t = song.tracks[0]!;
    t.blocks[0]!.code = 'note("foo bar")';
    expect(() => runSchedule(song, 1)).not.toThrow();
  });

  it('plays a code block in block-local cycles and repeats them identically inside a loop range', () => {
    const song = defaultSong();
    const t = song.tracks.find((t) => t.type === 'drums')!;
    song.tracks = [t];
    song.length = 4;
    t.blocks = [{ ...t.blocks[0]!, id: 'code-late', start: 2, bars: 2, code: 's("<kick hat snare clap>")' }];
    const fake = { calls: [] as string[], trigger(v: Record<string, any>) { this.calls.push(String(v.s)); } };
    const schedule = new Schedule(fake as unknown as StrudelAudio);
    schedule.clock.setLoop({ start: 2, bars: 2 });
    schedule.reset(2);
    const grid = song.stepsPerBar;
    const perBar: string[][] = [[], [], [], []];
    for (let bar = 0; bar < 4; bar++) {
      const before = fake.calls.length;
      for (let s = 0; s < grid; s++) schedule.step(song, s / grid, 1, song.length - 1);
      perBar[bar] = fake.calls.slice(before);
    }
    expect(perBar[0]).toEqual(['loopbox_kick']);
    expect(perBar[1]).toEqual(['loopbox_hat']);
    expect(perBar[2]).toEqual(['loopbox_kick']);
    expect(perBar[3]).toEqual(['loopbox_hat']);
  });

  it('fires Every-few fills on the same song bar of every loop pass, not on playback-cycle count', () => {
    let song = defaultSong();
    const t = song.tracks.find((t) => t.type === 'drums')!;
    t.blocks = [{ ...t.blocks[0]!, id: 'all-bars', start: 0, bars: 4, code: 's("kick")' }];
    song = { ...song, length: 4, tracks: [t] };
    song = addEffect(song, { level: 'track', trackId: t.id }, 'every', 'every-1');
    song = setEffect(song, 'every-1', { amount: 0.05 });

    const fake = { counts: [] as number[], count: 0, trigger() { this.count++; } };
    const schedule = new Schedule(fake as unknown as StrudelAudio);
    schedule.clock.setLoop({ start: 0, bars: 4 });
    schedule.reset(0);
    const grid = song.stepsPerBar;
    for (let pass = 0; pass < 2; pass++) {
      for (let bar = 0; bar < 4; bar++) {
        fake.count = 0;
        for (let s = 0; s < grid; s++) schedule.step(song, s / grid, 1, song.length - 1);
        fake.counts.push(fake.count);
      }
    }
    // everyBars(0.05) = 2 bars: fill on bars 1 and 3 of each 4-bar pass. Both loop passes must match.
    expect(fake.counts.slice(0, 4)).toEqual(fake.counts.slice(4, 8));
    expect(fake.counts[1]).toBeGreaterThan(fake.counts[0]!);
    expect(fake.counts[3]).toBeGreaterThan(fake.counts[0]!);
  });

  it('does not squeeze a multi-bar block pattern into one bar on an Every-few fill', () => {
    let song = defaultSong();
    const t = song.tracks.find((t) => t.type === 'drums')!;
    // 2-bar block with one kick at the start of bar 0 (step 0) and one kick at start of bar 1 (step 16).
    const lane = Array(32).fill(0);
    lane[0] = 1; lane[16] = 1;
    t.blocks = [{ ...t.blocks[0]!, id: 'two-bar', start: 0, bars: 2, pattern: { kick: lane } }];
    song.tracks = [t];
    song.length = 2;
    song = addEffect(song, { level: 'track', trackId: t.id }, 'every', 'every-2');
    song = setEffect(song, 'every-2', { amount: 0.05 });
    const hits = runSchedule(song, 2);
    // Every bar 1 (second bar of each 2-bar group) doubles bar 1's own rhythm: bar 0 keeps 1 kick,
    // fill bar 1 keeps bar 1's kick at phase 0 doubled within the bar — never pulls bar 0's kick in.
    const bar0 = hits.filter((h) => h.bar === 0);
    const bar1 = hits.filter((h) => h.bar === 1);
    expect(bar0.length).toBe(1);
    expect(bar1.length).toBe(2); // bar 1's single kick doubled within bar 1, not other bars squeezed in
    expect(bar1.every((h) => h.bar === 1)).toBe(true);
  });



  it('keeps full note gates in the current bar when a loop is set mid-song before the bar line', () => {
    const song = defaultSong();
    const t = song.tracks.find((t) => t.type === 'drums')!;
    song.tracks = [t];
    song.length = 4;
    t.blocks = [{ ...t.blocks[0]!, start: 0, bars: 4, code: 's("kick*4")' }];
    const gates: number[] = [];
    const fake = { trigger: (_v: unknown, _t: Track, _time: number, gate: number) => { gates.push(gate); } };
    const schedule = new Schedule(fake as unknown as StrudelAudio);
    schedule.reset(0);
    // Advance to bar 2, then set a loop on bars 0-0 while playing bar 2.
    for (let i = 0; i < 2 * song.stepsPerBar; i++) schedule.step(song, i / 16, 1, song.length - 1);
    schedule.clock.setLoop({ start: 0, bars: 1 });
    gates.length = 0;
    for (let i = 0; i < song.stepsPerBar; i++) schedule.step(song, i / 16, 1, song.length - 1);
    expect(gates.length).toBe(4);
    expect(gates.every((g) => g > 0.05)).toBe(true);
  });
});

describe('effect registry off value', () => {
  it('Every few says Off at 0 and an interval above 0', async () => {
    const { effect } = await import('../../web/src/core/audio/effects/registry');
    const every = effect('every')!;
    expect(every.words(0)).toBe('Off');
    expect(every.words(0.05)).toBe('Every 2 bars');
  });
});

describe('code pattern reader bounds and whitelisted syntax', () => {
  it('accepts plain scale keys, rev callbacks and slash/weight/choice mini-notation', () => {
    for (const code of [
      'n("0 2").scale("C:minor")',
      'n("0 2").scale("C3:minor")',
      'note("0 1").every(4, rev)',
      'note("0 1").lastOf(4, rev)',
      'note("0 1").firstOf(4, rev)',
      's("bd/2 sd")',
      's("bd!2")',
      's("bd | sd")',
      's("bd").tapestop(0.5, 0, 1, 2)',
    ]) expect(checkCode(code), code).toBeNull();
  });

  it('rejects invalid pack parameters, bad scale names and rev in numeric slots', () => {
    for (const code of [
      's("bd").tapestop(1, 0, 0, 1)',
      's("bd").tapestop(0.5, 0.8, 0.2, 2)',
      's("bd").tapestop(1.5, 0, 1, 2)',
      'note("0").inkey("nonsense")',
      's("bd").pump(0.5, 0)',
      'note("[0,2]").strum("sideways", 0.5)',
      's("bd/999")',
      's("bd!999")',
      's("bd").swingBy(0.1, 0)',
      'note("60").add(rev)',
    ]) expect(checkCode(code), code).not.toBeNull();
  });
});
