import { describe, expect, it } from 'vitest';
import { instrument, type NoteInstrument } from '../../web/src/core/audio/instruments';
import { Sequencer } from '../../web/src/core/audio/sequencer';
import { chordPattern, genPattern, groovePattern, mutate, type DrumPattern, type NotePattern } from '../../web/src/core/patterns';
import {
  addTrack, defaultSong, rollBlock, setBlockGrid, setGrid, setProgression, useChords,
} from '../../web/src/core/song/actions';
import {
  barTicks, defaultGrid, fitProgression, gridsFor, isGridFor, meterLabel, meterOf, quartersPerBar, stepsPerQuarter, validMeter,
} from '../../web/src/core/song/meter';
import { loadSong, memoryKV, SongSaver, validSong } from '../../web/src/core/song/persist';
import type { Song } from '../../web/src/core/song/types';
import { chordForStep, GROOVES } from '../../web/src/core/theory';
import { seeded } from './helpers/legacy';
import { withoutIds } from './helpers/song';

const THREE = { beats: 3, unit: 4 };

describe('meter arithmetic', () => {
  it('measures bars in quarter notes and ticks', () => {
    expect(quartersPerBar({ beats: 4, unit: 4 })).toBe(4);
    expect(quartersPerBar(THREE)).toBe(3);
    expect(quartersPerBar({ beats: 6, unit: 8 })).toBe(3);
    expect(quartersPerBar({ beats: 7, unit: 8 })).toBe(3.5);
    expect(barTicks({ beats: 4, unit: 4 })).toBe(768);
    expect(barTicks(THREE)).toBe(576);
    expect(barTicks({ beats: 7, unit: 8 })).toBe(672);
  });

  it('offers the same grids as before in 4/4, and whole steps per beat in every meter', () => {
    expect(gridsFor({ beats: 4, unit: 4 })).toEqual([8, 12, 16, 24, 32]);
    expect(gridsFor(THREE)).toEqual([6, 9, 12, 18, 24]);
    expect(gridsFor({ beats: 6, unit: 8 })).toEqual([6, 12, 18, 24]);
    for (const m of [{ beats: 5, unit: 4 }, { beats: 7, unit: 8 }, { beats: 12, unit: 8 }, { beats: 2, unit: 2 }, { beats: 3, unit: 16 }]) {
      const grids = gridsFor(m);
      expect(grids.length).toBeGreaterThan(0);
      for (const g of grids) {
        expect(g % m.beats).toBe(0);
        expect(Number.isInteger(barTicks(m) / g)).toBe(true);
      }
      expect(grids).toContain(defaultGrid(m));
    }
    expect(defaultGrid(THREE)).toBe(12);
    expect(stepsPerQuarter(THREE, 12)).toBe(4);
    expect(stepsPerQuarter(THREE, 9)).toBe(3);
  });

  it('accepts only whole beats from 1 to 15 over 2, 4, 8 or 16', () => {
    expect(validMeter(THREE)).toBe(true);
    expect(validMeter({ beats: 0, unit: 4 })).toBe(false);
    expect(validMeter({ beats: 16, unit: 4 })).toBe(false);
    expect(validMeter({ beats: 3, unit: 3 })).toBe(false);
    expect(validMeter({ beats: 2.5, unit: 4 })).toBe(false);
    expect(validMeter(null)).toBe(false);
    expect(meterLabel(THREE)).toBe('3/4');
  });

  it('stretches or cuts a progression to one chord per beat', () => {
    expect(fitProgression([0, 0, 5, 6], 3)).toEqual([0, 0, 5]);
    expect(fitProgression([0, 0, 5, 6], 6)).toEqual([0, 0, 5, 6, 0, 0]);
    expect(fitProgression([], 2)).toEqual([0, 0]);
  });
});

describe('a song in 3/4', () => {
  const song = defaultSong(THREE);

  it('starts with three chords, 12 steps a bar, and a groove that fits', () => {
    expect(song.meter).toEqual(THREE);
    expect(song.prog).toEqual([0, 0, 5]);
    expect(song.stepsPerBar).toBe(12);
    const drums = song.tracks[0]!.blocks[0]!.pattern as DrumPattern;
    // Four-floor kicks on 0, 4, 8, 12 sixteenths: the fourth is past the bar, so three kicks.
    expect(drums.kick).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
    expect(validSong(song)).toBe(true);
  });

  it('keeps a 4/4 song without a meter field, as before meters existed', () => {
    const four = defaultSong();
    expect('meter' in four).toBe(false);
    expect(meterOf(four)).toEqual({ beats: 4, unit: 4 });
    expect(four.prog).toEqual([0, 0, 5, 6]);
    expect(four.stepsPerBar).toBe(16);
  });

  it('plays one chord per beat', () => {
    const h = { key: 9, scale: 'minor' as const, prog: [0, 3, 4] };
    expect(chordForStep(0, h, 12).deg).toBe(0);
    expect(chordForStep(4, h, 12).deg).toBe(3);
    expect(chordForStep(11, h, 12).deg).toBe(4);
    expect(chordForStep(16, h, 12).deg).toBe(3); // bar 2, beat 2
    const chords = chordPattern(instrument('pad') as NoteInstrument, h, { steps: 12, stepsPerBar: 12, beats: 3 }) as NotePattern;
    const onsets = new Set<number>();
    for (const row of chords) row.forEach((v, i) => v && onsets.add(i));
    expect([...onsets].sort((a, b) => a - b)).toEqual([0, 4, 8]);
  });

  it('only accepts grids and progressions that fit three beats', () => {
    const t = song.tracks[0]!;
    const b = t.blocks[0]!;
    expect(setGrid(song, 16)).toBe(song);
    expect(setGrid(song, 18).stepsPerBar).toBe(18);
    expect(setBlockGrid(song, t.id, b.id, 8)).toBe(song);
    expect(setBlockGrid(song, t.id, b.id, 9).tracks[0]!.blocks[0]!.grid).toBe(9);
    expect(setProgression(song, [0, 1, 2, 3])).toBe(song);
    expect(setProgression(song, [0, 1, 2]).prog).toEqual([0, 1, 2]);
    expect(isGridFor(THREE, 24)).toBe(true);
  });

  it('makes ideas that stay inside the bar for every instrument', () => {
    let s: Song = song;
    for (const type of ['bass', 'pad', 'lead']) s = addTrack(s, type, seeded(3));
    s = rollBlock(s, s.tracks[0]!.id, 0, seeded(5));
    for (const t of s.tracks) {
      for (const b of t.blocks) {
        const lanes = Array.isArray(b.pattern) ? b.pattern : Object.values(b.pattern);
        for (const lane of lanes) expect(lane.length).toBe(12);
      }
    }
    const keys = s.tracks.find((t) => t.type === 'pad')!;
    const withChords = useChords(s, keys.id, keys.blocks[0]!.id);
    expect(validSong(withChords)).toBe(true);
    const h = { key: 9, scale: 'minor' as const, prog: [0, 0, 5] };
    for (let i = 0; i < 20; i++) {
      const p = genPattern(instrument('drums'), h, { rng: seeded(i), steps: 12, stepsPerBar: 12 }) as DrumPattern;
      for (const lane of Object.values(p)) expect(lane.length).toBe(12);
      const m = mutate(instrument('drums'), p, { rng: seeded(i + 99), stepsPerBar: 12, beats: 3 });
      for (const lane of Object.values(m)) expect(lane.length).toBe(12);
    }
    const groove = groovePattern(instrument('drums') as never, GROOVES['Breakbeat']!, { steps: 12, stepsPerBar: 12, beats: 3 }) as DrumPattern;
    expect(groove.snare).toEqual([0, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0]);
  });

  it('counts 12 clock steps a bar in the sequencer', () => {
    const seq = new Sequencer();
    seq.reset();
    const steps: number[] = [];
    for (let i = 0; i < 24; i++) steps.push(seq.advance(song).step);
    expect(seq.resolutionOf(song)).toBe(12);
    // A one-bar song loops: the bar line comes round every 12 steps.
    expect(steps.filter((x) => x === 0).length).toBe(2);
    expect(Math.max(...steps)).toBe(11);
  });

  it('is saved and opened again with its meter', async () => {
    const kv = memoryKV();
    await new SongSaver(kv).save(song);
    expect(withoutIds(await loadSong(kv))).toEqual(withoutIds(song));
  });
});

describe('saved songs', () => {
  it('opens a song saved before meters existed as 4/4 and leaves it untouched', () => {
    const old = defaultSong();
    expect(validSong(old)).toBe(true);
    expect(meterOf(old)).toEqual({ beats: 4, unit: 4 });
  });

  it('refuses a song whose chords or grid do not match its meter', () => {
    const s = defaultSong(THREE);
    expect(validSong({ ...s, prog: [0, 0, 5, 6] })).toBe(false);
    expect(validSong({ ...s, meter: { beats: 3, unit: 5 } })).toBe(false);
    expect(validSong({ ...s, stepsPerBar: 16 })).toBe(false);
    const { meter: _m, ...noMeter } = s;
    expect(validSong(noMeter)).toBe(false);
  });
});
