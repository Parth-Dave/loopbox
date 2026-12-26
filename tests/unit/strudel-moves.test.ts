import { describe, expect, it } from 'vitest';
import { STRUDEL_MOVES, applyPatternMove, getStrudelMove } from '../../web/src/core/strudel/moves';
import { hits, readPattern } from '../../web/src/platform/strudel/code';

function query(code: string, from = 0, to = 1) {
  const read = readPattern(code);
  if ('problem' in read) throw new Error('code rejected: ' + read.problem.message + '\n' + code);
  return hits(read.pattern, from, to);
}

describe('Strudel pattern moves', () => {
  const bases = [
    's("bd ~ sd ~, hh hh hh hh")',
    'note("60 ~ 64 67")',
    'stack(s("bd ~ ~ ~"), note("60 @2 ~ ~"))',
  ];

  it('every move produces sandbox-accepted Strudel code on drums, notes and stacked bases', () => {
    for (const move of STRUDEL_MOVES) {
      for (const base of bases) {
        const out = applyPatternMove(base, move.id);
        const r = query(out, 0, move.id === 'slow2' || move.id === 'every4rev' || move.id === 'first4rev' ? 2 : 1);
        expect(Array.isArray(r)).toBe(true);
      }
    }
  });

  it('fast(2) doubles event count inside one cycle without shifting pitch', () => {
    const base = query('note("60 ~ 64 ~")', 0, 1);
    const fast = query(applyPatternMove('note("60 ~ 64 ~")', 'fast2'), 0, 1);
    expect(base).toHaveLength(2);
    expect(fast).toHaveLength(4);
    expect(fast.map((h) => h.value.note).filter((n) => n !== undefined)).toEqual([60, 64, 60, 64]);
  });

  it('slow(2) spreads events over two cycles', () => {
    const slow = query(applyPatternMove('s("bd sd")', 'slow2'), 0, 2);
    expect(slow.length).toBe(2);
    expect(slow[0]!.begin).toBeCloseTo(0, 5);
    expect(slow[1]!.begin).toBeCloseTo(1, 5);
  });

  it('ply(2) doubles one hit into two inside its slot', () => {
    const r = query(applyPatternMove('s("bd ~ ~ ~")', 'ply2'), 0, 1);
    expect(r.length).toBe(2);
  });

  it('rev moves an early onset toward the end of the cycle', () => {
    const base = query('s("bd ~ ~ ~")', 0, 1);
    const rev = query(applyPatternMove('s("bd ~ ~ ~")', 'rev'), 0, 1);
    expect(base[0]!.begin).toBeCloseTo(0, 5);
    expect(rev[0]!.begin).toBeGreaterThan(0.7);
    expect(rev[0]!.begin).toBeLessThan(0.8);
  });

  it('jux(rev) pans copies to opposite stereo sides', () => {
    const r = query(applyPatternMove('s("bd sd")', 'jux'), 0, 1);
    const pans = r.map((h) => h.value.pan).filter((p) => typeof p === 'number');
    expect(Math.min(...pans)).toBeCloseTo(0, 5);
    expect(Math.max(...pans)).toBeCloseTo(1, 5);
  });

  it('euclid(3, 8) produces 3 evenly spread onsets per cycle', () => {
    const r = query(applyPatternMove('s("bd")', 'euclid38'), 0, 1);
    expect(r.length).toBe(3);
    expect(r[0]!.begin).toBeCloseTo(0, 5);
    expect(r[1]!.begin - r[0]!.begin).toBeCloseTo(r[2]!.begin - r[1]!.begin, 5);
  });

  it('degradeBy(0.25) and struct/mask run deterministically through queryArc', () => {
    const d = query(applyPatternMove('s("bd*8")', 'degrade'), 0, 1);
    expect(d.length).toBeGreaterThan(0);
    expect(d.length).toBeLessThan(8);
    const s = query(applyPatternMove('s("bd")', 'struct'), 0, 1);
    expect(s.length).toBeGreaterThan(0);
    expect(getStrudelMove('rev')?.strudel).toBe('rev');
    expect(applyPatternMove('s("bd")', 'unknown-id')).toBe('s("bd")');
  });
});
