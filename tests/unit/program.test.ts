import { describe, expect, it } from 'vitest';
import {
  addBar, addTrack, clearBlock, defaultSong, setBlockCode, setMute, toggleBlock,
} from '../../web/src/core/song/actions';
import { writeSong } from '../../web/src/core/strudel';
import type { Program, ProgramLine } from '../../web/src/core/strudel';
import { hits } from '../../web/src/platform/strudel/code';
import { checkTrackLine, readTrackLine } from '../../web/src/platform/strudel/program';
import { seeded } from './helpers/legacy';

function loopMap(program: Program): Record<string, string> {
  return Object.fromEntries(program.loops.map((loop) => [loop.name, loop.code]));
}

/** The full `$:` line body from the program text, including its `.orbit(...).postgain(...)` suffix. */
function fullLine(program: Program, line: ProgramLine): string {
  const body = program.text.slice(line.at).split('\n')[0]!;
  expect(body.startsWith(line.code)).toBe(true);
  return body;
}

/** Three bars: drums with a silent gap in bar 2 (index 1), bass with an own-code block on bar 1. */
function gappedSong() {
  let song = addBar(addBar(defaultSong()));
  const drums = song.tracks[0]!;
  song = clearBlock(song, drums.id, 1);
  song = addTrack(song, 'bass', seeded(4));
  const bass = song.tracks[1]!;
  const first = bass.blocks.find((b) => b.start === 0)!;
  song = setBlockCode(song, bass.id, first.id, 'note("c2 e2 g2").slow(1)');
  song = setMute(song, drums.id, true);
  return song;
}

describe('track lines of a Strudel program', () => {
  it('validates every defaultSong line and plays its loop', () => {
    const program = writeSong(defaultSong());
    const loops = loopMap(program);
    expect(program.lines.length).toBe(1);
    for (const line of program.lines) {
      expect(checkTrackLine(line.code, loops), line.code).toBeNull();
      const read = readTrackLine(fullLine(program, line), loops);
      if ('problem' in read) throw Error(read.problem.message);
      const events = hits(read.pattern, 0, 1);
      expect(events.length).toBeGreaterThan(0);
      const { value } = events[0]!;
      expect(value.orbit).toBe(line.orbit);
      expect(value.bank).toBe('loopbox');
      expect(value.postgain).toBeCloseTo(10 ** (line.volume / 20), 6);
    }
  });

  it('plays unmuted bars, leaves gaps silent and accepts own block code', () => {
    const program = writeSong(gappedSong());
    const loops = loopMap(program);
    const drumsLine = program.lines.find((line) => line.trackId === program.lines[0]!.trackId)!;
    const bassLine = program.lines.find((line) => line.trackId !== drumsLine.trackId)!;
    expect(drumsLine.muted).toBe(true);
    expect(program.loops.some((loop) => loop.own && loop.code === 'note("c2 e2 g2").slow(1)')).toBe(true);

    for (const line of program.lines) {
      expect(checkTrackLine(line.code, loops), line.code).toBeNull();
      expect(checkTrackLine(fullLine(program, line), loops), line.code).toBeNull();
    }

    const drums = readTrackLine(fullLine(program, drumsLine), loops);
    if ('problem' in drums) throw Error(drums.problem.message);
    // Drums: bar 1 plays, bar 2 is the cleared gap, bar 3 plays again.
    expect(hits(drums.pattern, 0, 1).length).toBeGreaterThan(0);
    expect(hits(drums.pattern, 1, 2)).toEqual([]);
    expect(hits(drums.pattern, 2, 3).length).toBeGreaterThan(0);

    const bass = readTrackLine(fullLine(program, bassLine), loops);
    if ('problem' in bass) throw Error(bass.problem.message);
    expect(hits(bass.pattern, 0, 1).length).toBeGreaterThan(0);
    expect(hits(bass.pattern, 1, 2).length).toBeGreaterThan(0);
    expect(hits(bass.pattern, 2, 3).length).toBeGreaterThan(0);
    expect(hits(bass.pattern, 0, 1).some((event) => event.value.note !== undefined)).toBe(true);
  });

  it('keeps a muted block section silent as an explicit silence pair', () => {
    let song = addBar(defaultSong());
    const track = song.tracks[0]!;
    song = toggleBlock(song, track.id, 1);
    const program = writeSong(song);
    const loops = loopMap(program);
    const line = program.lines[0]!;
    expect(line.code).toContain('silence');
    const read = readTrackLine(fullLine(program, line), loops);
    if ('problem' in read) throw Error(read.problem.message);
    expect(hits(read.pattern, 0, 1).length).toBeGreaterThan(0);
    expect(hits(read.pattern, 1, 2)).toEqual([]);
  });

  it('accepts arrange, silence and every whitelisted method within bounds', () => {
    const loops = { kick: 's("bd")', rest: 'silence' };
    const code =
      'arrange([2, kick], [1, rest], [1, silence])' +
      '.s("loopbox_drums").bank("loopbox").orbit(0).postgain(0)' +
      '.slow(1).fast(1).rev().lpf(1000).hpf(100).delay(0.5).room(0.2).clip(1).gain(0.8).pan(-0.5)';
    expect(checkTrackLine(code, loops)).toBeNull();
    const read = readTrackLine('arrange([2, kick], [1, silence]).bank("loopbox").orbit(2).postgain(0.25)', loops);
    if ('problem' in read) throw Error(read.problem.message);
    const firstBar = hits(read.pattern, 0, 1);
    const secondBar = hits(read.pattern, 1, 2);
    const gapBar = hits(read.pattern, 2, 3);
    expect(firstBar.length).toBeGreaterThan(0);
    expect(secondBar.length).toBeGreaterThan(0);
    expect(gapBar).toEqual([]);
    expect(firstBar[0]!.value.orbit).toBe(2);
    expect(firstBar[0]!.value.bank).toBe('loopbox');
    expect(firstBar[0]!.value.postgain).toBe(0.25);
  });

  it('keeps postgain(0) playable with a lower level', () => {
    const loops = { kick: 's("bd")' };
    const loud = readTrackLine('arrange([1, kick]).postgain(1)', loops);
    const silent = readTrackLine('arrange([1, kick]).postgain(0)', loops);
    if ('problem' in loud || 'problem' in silent) throw Error('Expected valid patterns');
    const a = hits(loud.pattern, 0, 1);
    const b = hits(silent.pattern, 0, 1);
    expect(a.length).toBeGreaterThan(0);
    expect(b.length).toBe(a.length);
    expect(b[0]!.value.postgain).toBe(0);
    expect(b[0]!.value.postgain).toBeLessThan(a[0]!.value.postgain);
  });

  it.each([
    ['arrange([1, fetch("x")])', {}],
    ['arrange([1, window.alert()])', {}],
    ['arrange([0, s("bd")])', {}],
    ['arrange([1, unknownLoop])', { kick: 's("bd")' }],
    ['arrange([1, silence]).constructor("x")()', {}],
    ['s("bd").orbit(999)', {}],
    ['arrange([1, silence]).orbit(999)', {}],
    ['arrange([1, silence]).orbit(1.5)', {}],
    ['arrange([1, silence]).postgain(9)', {}],
    ['arrange([100000, s("bd")])', {}],
    ['arrange([257, silence])', {}],
    ['[1,2]', {}],
    ['s("bd")', {}],
    ['arrange([1, silence])["s"]("x")', {}],
    ['arrange([1, silence])?.slow(1)', {}],
    ['arrange([1, silence]).unknown()', {}],
    ['arrange([1, silence]).s(window.x)', {}],
    ['arrange([1, silence]).s("x".repeat(99))', {}],
    ['arrange([1, () => silence])', {}],
    ['(function () { return 1; })()', {}],
    ['arrange([1, toString])', {}],
    ['arrange([1, constructor])', { constructor: 's("bd")' }],
    ['arrange([1, rev])', {}],
    ['arrange()', {}],
    ['arrange([1, silence], [2, silence], [3])', {}],
    ['arrange([1, silence]); s("bd")', {}],
    ['note("60")', {}],
    ['arrange([1, "s(\\"bd\\")"])', {}],
  ])('rejects %s', (code, loops) => {
    expect(checkTrackLine(code, loops)).toBeTruthy();
    expect(checkTrackLine(code, loops)!.message.length).toBeGreaterThan(0);
    expect('problem' in readTrackLine(code, loops)).toBe(true);
  });

  it('rejects arrangements over 1,024 bars and maps with non-string code', () => {
    const over = 'arrange(' + Array(5).fill('[205, silence]').join(', ') + ')';
    expect(checkTrackLine(over)).toMatchObject({ message: expect.stringContaining('1,024') });
    expect(checkTrackLine('arrange([1, kick])', { kick: 7 as unknown as string })).toBeTruthy();
  });

  it('bounds AST nodes, nesting depth and chain length', () => {
    const wide = 'arrange(' + Array(100).fill('[1, silence]').join(', ') + ')';
    expect(checkTrackLine(wide)).toMatchObject({ message: expect.stringContaining('Simplify') });
    const deep = 'arrange([1, silence])' + '.slow(1)'.repeat(40);
    expect(checkTrackLine(deep)).toMatchObject({ message: expect.stringContaining('Simplify') });
    expect(checkTrackLine('arrange([1, ' + ' '.repeat(20000) + 'silence])')).toMatchObject({
      message: expect.stringContaining('16,384'),
    });
  });
});

describe('writeSong line round-trip through readTrackLine', () => {
  it('accepts exported lines with swing, steady effects and external sounds', async () => {
    const { writeSong } = await import('../../web/src/core/strudel');
    const { addEffect } = await import('../../web/src/core/song/effects');
    const { addTrack } = await import('../../web/src/core/song/actions');
    let song = addTrack(defaultSong(), 'lead', () => 0.5);
    song.swing = 0.3;
    song = addEffect(song, { level: 'song' }, 'hall', 'hall-all');
    song = addEffect(song, { level: 'track', trackId: song.tracks[0]!.id }, 'crush', 'crush-track');
    song = addEffect(song, { level: 'track', trackId: song.tracks[0]!.id }, 'drive', 'drive-track');
    song = addEffect(song, { level: 'track', trackId: song.tracks[1]!.id }, 'muffle', 'muffle-track');
    song = addEffect(song, { level: 'track', trackId: song.tracks[0]!.id }, 'echo', 'echo-track');
    song = addEffect(song, { level: 'track', trackId: song.tracks[0]!.id }, 'pan', 'pan-track');
    for (const target of ['loopbox', 'strudel'] as const) {
      const program = writeSong(song, { target });
      const loops = Object.fromEntries(program.loops.map((l) => [l.name, l.code]));
      for (const line of program.lines) expect(checkTrackLine(line.code, loops), `${target}: ${line.code}`).toBeNull();
    }
  });
});
