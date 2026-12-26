import { describe, expect, it } from 'vitest';
import { s, setStringParser } from '@strudel/core';
import { mini } from '@strudel/mini';
import { expo } from '../../web/src/core/audio/instruments/params';
import { crushLevels, muffleHz } from '../../web/src/core/audio/effects/sound';
import { addBar, addTrack, defaultSong } from '../../web/src/core/song/actions';
import { addEffect } from '../../web/src/core/song/effects';
import { writeBlock, writeSong } from '../../web/src/core/strudel';
import { checkCode } from '../../web/src/platform/strudel/code';
import { seeded } from './helpers/legacy';

setStringParser(mini);

const fmt = (x: number): string => String(Number(x.toFixed(6)));

function onsets(pattern: any): { begin: number; end: number }[] {
  return pattern.queryArc(0, 1)
    .filter((e: any) => e.hasOnset())
    .map((e: any) => ({ begin: Number(e.whole.begin), end: Number(e.whole.end) }))
    .sort((a: { begin: number }, b: { begin: number }) => a.begin - b.begin);
}

describe('writeSong export fidelity', () => {
  it('keeps writeBlock default output unchanged for defaultSong loops', () => {
    const song = defaultSong();
    const track = song.tracks[0]!;
    const block = track.blocks[0]!;
    const program = writeSong(song);
    expect(program.loops.length).toBeGreaterThan(0);
    for (const loop of program.loops) {
      expect(checkCode(loop.code), loop.code).toBeNull();
      expect(program.text.slice(loop.at, loop.at + loop.code.length)).toBe(loop.code);
      expect(loop.code).toBe(writeBlock(song, track, block));
    }
    expect(writeBlock(song, track, block)).toBe(writeBlock(song, track, block, 'loopbox'));
    const line = program.lines[0]!;
    expect(line.code).not.toContain('.swingBy');
    expect(line.code).not.toContain('.lpf');
    expect(line.code).not.toContain('.hpf');
    expect(line.code).not.toContain('.room');
    expect(line.code).not.toContain('.delay');
  });

  it('keeps writeBlock free of song swing and effect suffixes', () => {
    const song = defaultSong();
    song.swing = 0.3;
    song.fx = [{ id: 's', type: 'muffle', amount: 0.5 }];
    const track = song.tracks[0]!;
    const block = track.blocks[0]!;
    const code = writeBlock(song, track, block);
    expect(code).not.toContain('.swingBy');
    expect(code).not.toContain('.lpf');
    expect(checkCode(code)).toBeNull();
  });

  it('emits swingBy only when swing is above zero, keeping loops aligned', () => {
    const song = defaultSong();
    const plain = writeSong(song);
    expect(plain.lines[0]!.code).not.toContain('.swingBy');
    expect(plain.text).not.toContain('.swingBy');

    song.swing = 0.3;
    const swung = writeSong(song);
    const line = swung.lines[0]!;
    expect(line.code).toContain('.swingBy(0.3, 8)');
    expect(swung.text).toContain('.swingBy(0.3, 8)');
    expect(swung.text.slice(line.at, line.at + line.code.length)).toBe(line.code);
    for (const loop of swung.loops) {
      expect(checkCode(loop.code), loop.code).toBeNull();
      expect(swung.text.slice(loop.at, loop.at + loop.code.length)).toBe(loop.code);
    }
  });

  it('emitted swingBy shifts an offbeat onset by the Loopbox step swing', () => {
    const song = defaultSong();
    song.swing = 0.3;
    const line = writeSong(song).lines[0]!;
    const match = /\.swingBy\(([\d.]+),\s*(\d+)\)/.exec(line.code);
    expect(match).not.toBeNull();
    const amount = Number(match![1]);
    const subdivision = Number(match![2]);

    const plain = onsets(s('bd*16'));
    const swung = onsets((s('bd*16') as any).swingBy(amount, subdivision));
    expect(swung).toHaveLength(plain.length);

    // 16th grid, 4/4: offbeat 16th starts at 1/16 and moves by song.swing * 1/16.
    const offBeat = 1 / 16;
    expect(swung.find((e) => Math.abs(e.begin - offBeat) < 1e-9)).toBeUndefined();
    const shifted = swung.find((e) => Math.abs(e.begin - (offBeat + song.swing / 16)) < 1e-9);
    expect(shifted, 'expected shifted offbeat at 1/16 + swing/16').toBeTruthy();
    expect(shifted!.begin).toBeCloseTo(offBeat + amount / 16, 9);
    expect(shifted!.begin).toBeCloseTo(offBeat + song.swing / 16, 9);
    // Onbeat stays put.
    expect(swung.some((e) => Math.abs(e.begin - 0) < 1e-9)).toBe(true);
    expect(swung.some((e) => Math.abs(e.begin - 0.5) < 1e-9)).toBe(true);
  });

  it('writes whole-track steady effects on that track line only', () => {
    let song = addTrack(defaultSong(), 'bass', seeded(4));
    const drums = song.tracks[0]!;
    const bass = song.tracks[1]!;
    const types = ['muffle', 'thin', 'crush', 'drive', 'hall', 'echo', 'pan'] as const;
    for (const type of types) song = addEffect(song, { level: 'track', trackId: bass.id }, type, 'fx-' + type);

    const program = writeSong(song);
    const drumsLine = program.lines.find((line) => line.trackId === drums.id)!;
    const bassLine = program.lines.find((line) => line.trackId === bass.id)!;
    const expected = [
      '.lpf(' + fmt(muffleHz(0.5)) + ')',
      '.hpf(' + fmt(expo(35, 1100, 0.45)) + ')',
      '.crush(' + fmt(Math.log2(crushLevels(0.5))) + ')',
      '.distort(' + fmt(Math.log1p(12 * 0.5)) + ')',
      '.room(0.45)',
      '.delay(0.5)',
      '.pan(0.8)',
    ];
    for (const suffix of expected) expect(bassLine.code).toContain(suffix);
    for (const method of ['.lpf(', '.hpf(', '.crush(', '.distort(', '.room(', '.delay(', '.pan(']) {
      expect(drumsLine.code).not.toContain(method);
    }
    expect(program.text.slice(bassLine.at, bassLine.at + bassLine.code.length)).toBe(bassLine.code);
  });

  it('writes whole-song steady effects on every track line', () => {
    const song = addTrack(defaultSong(), 'bass', seeded(5));
    song.fx = [{ id: 'song-hall', type: 'hall', amount: 0.25 }];
    const program = writeSong(song);
    expect(program.lines.length).toBe(2);
    for (const line of program.lines) expect(line.code).toContain('.room(0.25)');
  });

  it('does not write bar-only, run-only, masked or moving effects as whole-line suffixes', () => {
    const base = addBar(addBar(defaultSong()));

    const barOnly = { ...base, barFx: [{ id: 'bar-muffle', type: 'muffle', amount: 0.5, bar: 2 }] };
    expect(writeSong(barOnly).lines[0]!.code).not.toContain('.lpf');
    expect(writeSong(barOnly).text).not.toContain('.lpf');

    const masked = {
      ...base,
      fx: [{ id: 'song-muffle', type: 'muffle', amount: 0.5 }],
      barFx: [{ id: 'bar-muffle', type: 'muffle', amount: 0.2, bar: 2 }],
    };
    expect(writeSong(masked).lines[0]!.code).not.toContain('.lpf');

    const moving = {
      ...base,
      fx: [{ id: 'moving-muffle', type: 'muffle', amount: 0.5, move: 'up' as const, speed: 0.25 }],
    };
    expect(writeSong(moving).lines[0]!.code).not.toContain('.lpf');

    const withBass = addTrack(base, 'bass', seeded(6));
    const bass = withBass.tracks[1]!;
    const runOnly = {
      ...withBass,
      tracks: withBass.tracks.map((x) => (x.id === bass.id
        ? { ...x, fx: [{ id: 'run-muffle', type: 'muffle', amount: 0.5, bar: 2, to: 3 }] }
        : x)),
    };
    const bassLine = writeSong(runOnly).lines.find((line) => line.trackId === bass.id)!;
    expect(bassLine.code).not.toContain('.lpf');
  });

  it('maps external Strudel sounds and keeps loopbox target unchanged', () => {
    let song = addTrack(defaultSong(), 'piano', seeded(2));
    song = addTrack(song, 'guitar', seeded(3));
    song = addTrack(song, 'lead', seeded(4));
    const [drums, piano, guitar, lead] = song.tracks;
    const external = writeSong(song, { target: 'strudel' });
    const lineOf = (trackId: string) => external.lines.find((line) => line.trackId === trackId)!;

    expect(lineOf(drums!.id).code).not.toContain('.bank("loopbox")');
    const drumLoops = external.loops.filter((loop) => loop.trackId === drums!.id);
    expect(drumLoops.length).toBeGreaterThan(0);
    for (const loop of drumLoops) {
      expect(loop.code).toMatch(/\bs\("/);
      expect(loop.code).not.toMatch(/\b(kick|snare|clap|hat|ohat|tomlo|tommid|tomhi|rim|ride|shaker|crash)\b/);
    }
    expect(drumLoops.some((loop) => /\b(bd|sd|cp|hh|oh)\b/.test(loop.code))).toBe(true);

    expect(lineOf(piano!.id).code).toContain('.s("gm_piano")');
    expect(lineOf(guitar!.id).code).toContain('.s("gm_acoustic_guitar_steel")');
    expect(lineOf(lead!.id).code).toContain('.s("sawtooth")');
    for (const loop of external.loops) {
      expect(checkCode(loop.code), loop.code).toBeNull();
      expect(external.text.slice(loop.at, loop.at + loop.code.length)).toBe(loop.code);
    }

    const boxed = writeSong(song);
    const boxLine = (trackId: string) => boxed.lines.find((line) => line.trackId === trackId)!;
    expect(boxLine(drums!.id).code).toContain('.bank("loopbox")');
    expect(boxLine(piano!.id).code).toContain('.s("loopbox_piano")');
    expect(boxLine(guitar!.id).code).toContain('.s("loopbox_guitar")');
    const boxDrums = boxed.loops.find((loop) => loop.trackId === drums!.id)!;
    expect(boxDrums.code).toContain('kick');
  });
});
