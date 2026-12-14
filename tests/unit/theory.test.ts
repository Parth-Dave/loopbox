import { describe, expect, it } from 'vitest';
import {
  GROOVES, KEYS, PROG_IDEAS, SCALES, chordAt, chordForStep, hz, noteName, rowNotes, type ScaleId,
} from '../../web/src/core/theory';
import { loadLegacy, plain } from './helpers/legacy';

const legacy = loadLegacy();
const scales = Object.keys(SCALES) as ScaleId[];

describe('theory matches the live app', () => {
  it('has the same keys, scales, chord ideas and grooves', () => {
    expect([...KEYS]).toEqual(plain(legacy.ctx.KEYS));
    expect(SCALES).toEqual(plain(legacy.ctx.SCALES));
    expect(PROG_IDEAS).toEqual(plain(legacy.ctx.PROG_IDEAS));
    expect(GROOVES).toMatchObject(plain(legacy.ctx.GROOVES));
  });

  it('gives the same row notes for every key, scale and register', () => {
    for (let key = 0; key < 12; key++) {
      for (const scale of scales) {
        legacy.setSong({ key, scale, prog: [0, 0, 5, 6] });
        for (const base of [36, 48, 60]) {
          expect(rowNotes(base, key, scale)).toEqual(plain(legacy.ctx.rowNotes(base)));
        }
      }
    }
  });

  it('builds the same chord on every degree', () => {
    for (let key = 0; key < 12; key++) {
      for (const scale of scales) {
        legacy.setSong({ key, scale, prog: [0, 0, 5, 6] });
        for (let deg = 0; deg < 7; deg++) {
          expect(chordAt(deg, key, scale)).toEqual(plain(legacy.ctx.chordAt(deg)));
        }
      }
    }
  });

  it('finds the same chord for each step of a bar', () => {
    const song = { key: 9, scale: 'minor' as ScaleId, prog: [0, 5, 2, 6] };
    legacy.setSong(song);
    for (let s = 0; s < 16; s++) {
      expect(chordForStep(s, song)).toEqual(plain(legacy.ctx.chordForStep(s)));
    }
  });

  it('converts notes to the same pitch', () => {
    for (const m of [24, 36, 57, 69, 84]) expect(hz(m)).toBe(legacy.ctx.hz(m));
    expect(hz(69)).toBe(440);
    expect(noteName(61)).toBe('C#');
  });
});

describe('theory on other grids', () => {
  const song = { key: 0, scale: 'major' as ScaleId, prog: [0, 3, 4, 3] };

  it('repeats the chords every bar', () => {
    expect(chordForStep(16 + 5, song).deg).toBe(chordForStep(5, song).deg);
  });

  it('keeps one chord per beat on 8, 12, 24 and 32 step grids', () => {
    for (const grid of [8, 12, 24, 32]) {
      const perBeat = grid / 4;
      for (let beat = 0; beat < 4; beat++) {
        for (let i = 0; i < perBeat; i++) {
          expect(chordForStep(beat * perBeat + i, song, grid).deg).toBe(song.prog[beat]);
        }
      }
    }
  });
});
