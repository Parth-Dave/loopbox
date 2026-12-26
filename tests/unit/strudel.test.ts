import { describe, expect, it } from 'vitest';
import { defaultSong, gridOf, setBlockCode } from '../../web/src/core/song/actions';
import { barSeconds } from '../../web/src/core/audio/render';
import { writeShare, readShare } from '../../web/src/core/song/share';
import { readSong } from '../../web/src/core/song/read';
import { writeSong } from '../../web/src/core/strudel';
import { checkCode, hits, readPattern } from '../../web/src/platform/strudel/code';
import { Schedule, gateTime } from '../../web/src/platform/strudel/schedule';
import type { StrudelAudio } from '../../web/src/platform/strudel/audio';

function scheduledTimes(code: string, swing = 0): number[] {
  const song = defaultSong();
  const t = song.tracks.find((t) => t.type === 'drums')!;
  song.tracks = [t];
  t.blocks[0]!.code = code;
  song.swing = swing;
  const times: number[] = [];
  const audio = { trigger: (_: unknown, __: unknown, time: number) => times.push(time) } as unknown as StrudelAudio;
  const schedule = new Schedule(audio);
  schedule.reset(0);
  const bar = barSeconds(song);
  const grid = gridOf(song, t.blocks[0]!);
  for (let i = 0; i < grid; i++) schedule.step(song, (i / grid) * bar, 1, 0);
  return times.map((x) => x / bar);
}

describe('Strudel patterns', () => {
  it.each(['window.close()', 'fetch("x")', 'note(1).constructor("x")()', 's("kick").fast(10000)', 'note("0*99999")', 's("kick"); alert(2)', 'n("3").unknown()'])('rejects %s', (source) => {
    expect(checkCode(source)).toBeTruthy();
  });
  it('bounds mini-notation nesting and repeats without blowing up the parser', () => {
    for (const depth of [12, 30, 100]) {
      const start = performance.now();
      expect(checkCode('s("' + '['.repeat(depth) + '0' + ']'.repeat(depth) + '")')).toBeTruthy();
      expect(performance.now() - start).toBeLessThan(200);
    }
    expect(checkCode('s("bd*129")')).toBeTruthy();
    expect(checkCode('s("bd..4")')).toBeTruthy();
    expect(checkCode('s("bd*4 hh*4")')).toBeNull();
  });
  it('reads chords, subdivisions, alternation, rests and a reversed rhythm', () => {
    const read = readPattern('note("[60,64] [67 69] ~ <72 74>").rev()');
    if ('problem' in read) throw Error(read.problem.message);
    expect(hits(read.pattern, 0, 1).map((e) => e.begin)).toEqual([0, 0.5, 0.625, 0.75, 0.75]);
    expect(hits(read.pattern, 1, 2)[0]!.value.note).toBe(74);
  });
  it('turns regular step lanes into playable Strudel', () => {
    const song = defaultSong();
    const program = writeSong(song);
    expect(program.loops.length).toBeGreaterThan(0);
    for (const loop of program.loops) {
      expect(checkCode(loop.code), loop.code).toBeNull();
      expect(program.text.slice(loop.at, loop.at + loop.code.length)).toBe(loop.code);
    }
  });
  it('keeps code and moving amounts through storage and share links', () => {
    const start = defaultSong();
    const t = start.tracks[0]!;
    const b = t.blocks[0]!;
    const code = 's("kick*3 ~ snare")';
    const song = setBlockCode(start, t.id, b.id, code);
    song.fx = [{ id: 'wave', type: 'echo', amount: 0.5, move: 'up', speed: 0.25 }];
    const shared = writeShare(song);
    for (const result of [readShare(shared), readSong(JSON.parse(JSON.stringify(song)))]) {
      if (!result.ok) throw Error('Could not read song');
      expect(result.song.tracks[0]!.blocks[0]!.code).toBe(code);
      expect(result.song.fx![0]).toMatchObject({ move: 'up', speed: 0.25 });
      expect(writeShare(result.song)).toBe(shared);
    }
  });
  it('schedules off-grid onsets at their own position in the bar, not the grid steps around them', () => {
    const times = scheduledTimes('s("kick*3")');
    expect(times).toHaveLength(3);
    expect(times[0]).toBeCloseTo(0, 6);
    expect(times[1]).toBeCloseTo(1 / 3, 6);
    expect(times[2]).toBeCloseTo(2 / 3, 6);
  });
  it('keeps code onsets free of step-grid swing', () => {
    const plain = scheduledTimes('s("kick*3")', 0);
    const swung = scheduledTimes('s("kick*3")', 0.25);
    for (let i = 0; i < plain.length; i++) expect(swung[i]).toBeCloseTo(plain[i]!, 6);
  });
  it('reads plain, dotted and triplet gate lengths for previews', () => {
    expect(gateTime('8n', 120)).toBeCloseTo(0.25, 9);
    expect(gateTime('8n.', 120)).toBeCloseTo(0.375, 9);
    expect(gateTime('8t', 120)).toBeCloseTo(1 / 6, 9);
    expect(gateTime('4n', 120)).toBeCloseTo(0.5, 9);
  });
});
