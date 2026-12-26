import { describe, expect, it } from 'vitest';
import { defaultSong, gridOf } from '../../web/src/core/song/actions';
import { barSeconds } from '../../web/src/core/audio/render';
import { checkCode, hits, readPattern } from '../../web/src/platform/strudel/code';
import { Schedule } from '../../web/src/platform/strudel/schedule';
import type { StrudelAudio } from '../../web/src/platform/strudel/audio';

const onsets = (code: string): number[] => {
  const r = readPattern(code);
  if ('problem' in r) throw Error(r.problem.message);
  return hits(r.pattern, 0, 1).map((h) => Number(h.begin.toFixed(5)));
};

describe('extra Strudel items supported in block code', () => {
  it('plays Strudel controls that Loopbox renders: tremolo, phaser, delay time, room size and speed', () => {
    for (const code of [
      's("bd ~ sd ~").tremolo(6).tremolodepth(0.7)',
      's("hh*8").phaserrate(2).phaserdepth(0.6)',
      's("snare").delay(0.4).delaytime(0.3).delayfeedback(0.5)',
      'note("60").room(0.6).roomsize(0.8)',
      's("sample_marimba").speed(1.5)',
      's("sample_marimba").speed(1.5)',
      'note("60").lpf(900).room(0.3)',
    ]) expect(checkCode(code), code).toBeNull();
  });

  it('bounds the new sound controls so extreme values are rejected', () => {
    for (const code of [
      's("bd").tremolo(9999)',
      's("bd").tremolo(0)',
      's("bd").tremolodepth(2)',
      's("bd").delaytime(0)',
      's("bd").delaytime(99)',
      's("bd").delayfeedback(0.95)',
      's("bd").roomsize(4)',
      's("bd").speed(100)',
      's("bd").speed("fast")',
      'note("60").pan(3)',
    ]) expect(checkCode(code), code).not.toBeNull();
  });

  it('supports curly mini groups, struct, mask and jux(rev) with exact onset positions', () => {
    for (const code of [
      's("{bd sd}*2")',
      's("bd*4").struct("x ~ x ~")',
      's("bd*4").mask("x ~ x ~")',
      's("bd ~ sd ~").jux(rev)',
      's("bd(3,8)")',
    ]) expect(checkCode(code), code).toBeNull();

    // struct keeps hits where mini pattern has a non-rest at each step.
    expect(onsets('s("bd*4").struct("x ~ x ~")')).toEqual([0, 0.5]);
    // jux(rev) plays original on left (pan 0) and reversed on right (pan 1).
    const jux = readPattern('s("bd ~ sd ~").jux(rev)');
    if ('problem' in jux) throw Error(jux.problem.message);
    const js = hits(jux.pattern, 0, 1);
    expect(js).toHaveLength(4);
    expect(js.map((h) => h.value.pan).sort()).toEqual([0, 0, 1, 1]);
    // Strudel's rev reflects within its cycle window: original side plays bd/sd, reversed side mirrors them.
    expect(js.filter((h) => h.value.pan === 0).map((h) => h.begin).sort()).toEqual([0, 0.5]);
    expect(js.filter((h) => h.value.pan === 1).map((h) => h.begin).sort()).toEqual([0.25, 0.75]);
  });

  it('rejects unsafe struct/mask/jux arguments and curly depth abuse', () => {
    for (const code of [
      's("bd").struct("x".repeat(500))',
      's("bd").struct(window.x)',
      's("bd").mask(123)',
      's("bd").jux(window.alert)',
      's("' + '{'.repeat(12) + 'bd' + '}'.repeat(12) + '")',
      's("bd").struct("bd*999")',
    ]) expect(checkCode(code), code).not.toBeNull();
  });

  it('schedules new control patterns through Schedule without errors', () => {
    const song = defaultSong();
    const t = song.tracks.find((t) => t.type === 'drums')!;
    song.tracks = [t];
    song.swing = 0;
    t.blocks[0]!.code = 's("bd(3,8), ~ hh*4").speed(1.2).tremolo(8).tremolodepth(0.5)';
    const triggered: number[] = [];
    const fake = { trigger: (_v: unknown, _t: unknown, time: number) => { triggered.push(time); } } as unknown as StrudelAudio;
    const schedule = new Schedule(fake);
    schedule.reset(0);
    const grid = gridOf(song, t.blocks[0]!);
    const bar = barSeconds(song);
    for (let i = 0; i < grid; i++) schedule.step(song, (i / grid) * bar, 1, song.length - 1);
    expect(triggered.length).toBeGreaterThanOrEqual(3);
    expect(triggered.every(Number.isFinite)).toBe(true);
  });
});
