import { describe, expect, it } from 'vitest';
import { INSTRUMENTS, instrument } from '../../web/src/core/audio/instruments';
import type { DrumInstrument, NoteInstrument } from '../../web/src/core/audio/instruments';
import {
  chordPattern, clonePattern, emptyPattern, genPattern, groovePattern, mutate, patternSteps, shiftRows, shiftSteps,
  type DrumPattern, type NotePattern,
} from '../../web/src/core/patterns';
import { GROOVES, type ScaleId } from '../../web/src/core/theory';
import { loadLegacy, plain, seeded } from './helpers/legacy';

const legacy = loadLegacy();
const SONGS: { key: number; scale: ScaleId; prog: number[] }[] = [
  { key: 9, scale: 'minor', prog: [0, 0, 5, 6] },
  { key: 0, scale: 'major', prog: [0, 4, 5, 3] },
  { key: 4, scale: 'penta', prog: [0, 3, 5, 4] },
  { key: 10, scale: 'dorian', prog: [0, 2, 3, 5] },
];
const TYPES = ['drums', 'bass', 'lead', 'pad'];

describe('patterns match the live app (one 16-step bar, same random numbers)', () => {
  it('starts every instrument with the same empty pattern', () => {
    for (const type of TYPES) {
      expect(emptyPattern(instrument(type))).toEqual(plain(legacy.ctx.emptyPattern(type)));
    }
  });

  it('generates the same ideas', () => {
    for (const song of SONGS) {
      legacy.setSong(song);
      for (const type of TYPES) {
        for (let seed = 1; seed <= 40; seed++) {
          legacy.setRandom(seeded(seed));
          const want = plain(legacy.ctx.genPattern(type));
          const got = genPattern(instrument(type), song, { rng: seeded(seed) });
          expect(got, `${type} seed ${seed} in ${song.scale}`).toEqual(want);
        }
      }
    }
  });

  it('lays out the same chords', () => {
    for (const song of SONGS) {
      legacy.setSong(song);
      expect(chordPattern(instrument('pad') as NoteInstrument, song)).toEqual(plain(legacy.ctx.chordPattern('pad')));
    }
  });

  it('shifts and varies patterns the same way', () => {
    const song = SONGS[0]!;
    legacy.setSong(song);
    for (const type of TYPES) {
      for (let seed = 1; seed <= 20; seed++) {
        const start = genPattern(instrument(type), song, { rng: seeded(seed) });
        for (const dir of [-1, 1]) {
          expect(shiftSteps(start, dir)).toEqual(plain(legacy.ctx.shiftSteps(plain(start), dir)));
          if (type !== 'drums') {
            expect(shiftRows(start as NotePattern, dir)).toEqual(plain(legacy.ctx.shiftRows(type, plain(start), dir)));
          }
        }
        // The original changes its input in place; the port returns a new pattern.
        legacy.ctx.__p = plain(start);
        legacy.setRandom(seeded(seed + 1000));
        legacy.ctx.mutate(type, legacy.ctx.__p);
        const before = clonePattern(start);
        const varied = mutate(instrument(type), start, { rng: seeded(seed + 1000) });
        expect(varied).toEqual(plain(legacy.ctx.__p));
        expect(start).toEqual(before);
      }
    }
  });
});

describe('patterns of other sizes', () => {
  const song = SONGS[0]!;
  const drums = instrument('drums') as DrumInstrument;
  const bass = instrument('bass') as NoteInstrument;
  const pad = instrument('pad') as NoteInstrument;

  it('makes a pattern as long as it is asked to', () => {
    for (const def of Object.values(INSTRUMENTS)) {
      for (const [steps, stepsPerBar] of [[32, 16], [64, 16], [12, 12], [24, 12], [8, 8], [32, 32], [48, 24]] as const) {
        const p = genPattern(def, song, { rng: seeded(7), steps, stepsPerBar });
        expect(patternSteps(p), `${def.id} ${steps}/${stepsPerBar}`).toBe(steps);
        const lanes = Array.isArray(p) ? p : Object.values(p);
        for (const lane of lanes) {
          expect(lane.length).toBe(steps);
          expect(lane.every((v) => v === 0 || v === 1)).toBe(true);
        }
      }
    }
  });

  it('repeats the same result for the same random numbers', () => {
    const a = genPattern(bass, song, { rng: seeded(3), steps: 32 });
    const b = genPattern(bass, song, { rng: seeded(3), steps: 32 });
    expect(a).toEqual(b);
  });

  it('puts the backbeat on beats 2 and 4 of every bar', () => {
    const p = genPattern(drums, song, { rng: seeded(11), steps: 32 }) as DrumPattern;
    const back = p.snare![4] ? 'snare' : 'clap';
    for (const at of [4, 12, 20, 28]) expect(p[back]![at]).toBe(1);
  });

  it('puts a chord on every beat of every bar', () => {
    const p = chordPattern(pad, song, { steps: 24, stepsPerBar: 12 });
    for (const at of [0, 3, 6, 9, 12, 15, 18, 21]) {
      expect(p.some((lane) => lane[at] === 1), `beat at step ${at}`).toBe(true);
    }
    // Nothing lands between beats.
    for (const lane of p) lane.forEach((v, s) => { if (s % 3 !== 0) expect(v).toBe(0); });
  });

  it('fits a 16-step groove onto another grid', () => {
    const p = groovePattern(drums, GROOVES['Four-floor']!, { steps: 16, stepsPerBar: 8 });
    expect(p.kick).toEqual([1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0]);
    const same = groovePattern(drums, GROOVES['Boom bap']!);
    expect(same.kick!.flatMap((v, i) => (v ? [i] : []))).toEqual(GROOVES['Boom bap']!.kick);
  });

  it('wraps notes around when shifting a long pattern', () => {
    const p = emptyPattern(bass, 32);
    p[0]![31] = 1;
    expect(shiftSteps(p, 1)[0]![0]).toBe(1);
    expect(shiftSteps(p, -1)[0]![30]).toBe(1);
  });

  it('keeps a varied pattern the same size', () => {
    const start = genPattern(drums, song, { rng: seeded(5), steps: 64 });
    const varied = mutate(drums, start, { rng: seeded(6) });
    expect(patternSteps(varied)).toBe(64);
  });
});
