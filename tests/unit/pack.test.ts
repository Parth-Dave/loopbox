import { describe, expect, it } from 'vitest';
import { n, note, Pattern, s, setStringParser } from '@strudel/core';
import { mini } from '@strudel/mini';
import { installPack } from '../../web/src/platform/strudel/pack/functions';
import { grit } from '../../web/src/platform/strudel/pack/move';
import { PACK } from '../../web/src/platform/strudel/pack/names';
import { checkCode } from '../../web/src/platform/strudel/code';

setStringParser(mini);
installPack();
installPack(); // installing twice must not double-wrap or break functions

type Note = { at: number; end: number; onset: boolean; value: Record<string, any> };
const play = (pat: Pattern, from = 0, to = 1): Note[] => pat.queryArc(from, to)
  .map((h: any) => ({ at: h.whole.begin.valueOf(), end: h.whole.end.valueOf(), onset: h.hasOnset(), value: h.value }))
  .sort((a, b) => a.at - b.at || a.value.n - b.value.n);
const starts = (pat: Pattern, from = 0, to = 1): Note[] => play(pat, from, to).filter((x) => x.onset);

describe('the Loopbox pack in Strudel', () => {
  it('registers every pack function and control on Pattern', () => {
    for (const name of PACK.functions) expect(typeof (Pattern.prototype as any)[name], name).toBe('function');
    for (const name of PACK.controls) expect(typeof (Pattern.prototype as any)[name], name).toBe('function');
  });

  it('is accepted by the Loopbox pattern reader, including tapestop', () => {
    const cases = [
      'note("0 2 4 7").swell(0, 1, 2)',
      'note("0 4").sweeplp(200, 4000, 4)',
      'note("0 4").sweephp(4000, 200, 4)',
      's("kick*4").tapestop(0.5, 0, 1, 2)',
      'note("[0,2,4] ~").wide(0.5)',
      'note("[0,2,4] ~").strum("updown", 0.6)',
      'note("[0,2,4] ~").rake(0.8)',
      's("kick*4").pump(0.6, 4)',
      'n("0 2 4").inkey("A1:minor")',
    ];
    for (const code of cases) expect(checkCode(code), code).toBeNull();
  });

  it('swell, sweeplp and sweephp attach moves over the given stretch of bars', () => {
    const swell = starts((n('0 1 2 3') as any).swell(0.2, 0.9, 2), 0, 2);
    expect(swell.length).toBe(8);
    expect(swell[0]!.value.moveswell).toMatchObject({ a: 0.2, b: 0.9 });
    expect(swell[0]!.value.moveswell.per).toBeCloseTo(0.125, 6);
    expect(swell.map((x) => x.value.moveswell.at)).toEqual([0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875]);

    const lp = starts((n('0 1') as any).sweeplp(200, 2000, 4), 0, 1)[0]!;
    expect(lp.value.movelp).toMatchObject({ a: 200, b: 2000 });
    const hp = starts((n('0 1') as any).sweephp(2000, 200, 4), 0, 1)[0]!;
    expect(hp.value.movehp).toMatchObject({ a: 2000, b: 200 });
    const wide = starts((n('0 1') as any).wide(0.7), 0, 1);
    expect(wide[1]!.value.movewide).toMatchObject({ amount: 0.7, at: 0.5 });
    const pump = starts((n('0 1 2 3') as any).pump(0.5, 2), 0, 1)[1]!;
    expect(pump.value.movepump.depth).toBe(0.5);
  });

  it('puts grit before a move so Drive and Crush shape the sound before the move acts on it', () => {
    const plain = { s: 'loopbox_lead', gain: 0.8 };
    expect(grit(plain)).toBe(plain);
    const moved = grit({ s: 'loopbox_lead', distort: 0.5, cutoff: 1200, gain: 0.5, moveswell: { a: 0, b: 1, at: 0, per: 1 } });
    expect(moved.gain).toBe(1);
    expect(moved.moveswell).toBeDefined();
    expect(moved.FX).toHaveLength(1);
    expect(moved.FX![0]).toMatchObject({ cutoff: 1200, distort: 0.5, gain: 0.5 });
    expect(moved.FX![0].moveswell).toBeUndefined();
  });

  it('strums a chord up, down and up-down identically across split query windows', () => {
    const chord = n('[0,2,4] ~') as Pattern;
    const strummed = (order: string) => chord.strum(order, 0.5) as Pattern;
    expect(play(strummed('up')).map((x) => x.value.n)).toEqual([0, 2, 4]);
    expect(play(strummed('down')).map((x) => x.value.n)).toEqual([4, 2, 0]);
    expect(play(strummed('updown')).map((x) => x.value.n)).toEqual([0, 2, 4, 2]);
    const upTimes = play(strummed('up')).map((x) => x.at);
    [0, 1 / 12, 2 / 12].forEach((want, i) => expect(upTimes[i]).toBeCloseTo(want, 6));
    for (const order of ['up', 'down', 'updown']) {
      const pat = strummed(order);
      const key = (x: { at: number; value: Record<string, any> }) => `${x.at.toFixed(6)}:${x.value.n}`;
      // Split inside the strum: haps overlapping the split must still be reported once per window with the same onset.
      const full = play(pat, 0, 0.5).map(key);
      const left = play(pat, 0, 0.1).map(key);
      const right = play(pat, 0.1, 0.5).filter((x) => x.at >= 0.1).map(key);
      expect(left.filter((k) => parseFloat(k) >= 0.1)).toEqual([]);
      expect([...left, ...right]).toEqual(full);
    }
  });

  it('rake labels chord tones in pitch order without moving their onset', () => {
    const raked = play(n('[4,0,2] ~').rake(1) as Pattern, 0, 0.5);
    expect(raked.every((x) => x.at === 0)).toBe(true);
    expect(raked.map((x) => x.value.rake[0])).toEqual([0, 0.03, 0.06]);
  });

  it('inkey scales bare n numbers and leaves drum sounds and explicit notes alone', () => {
    const scaled = play(n('0 2 4').inkey('A1:minor') as Pattern, 0, 1);
    expect(scaled.every((x) => x.value.note !== undefined)).toBe(true);
    const drums = play(s('kick snare').inkey('A1:minor') as Pattern, 0, 1);
    expect(drums.map((x) => x.value.s)).toEqual(['kick', 'snare']);
    const notes = play(note('c3 e3').inkey('A1:minor') as Pattern, 0, 1);
    expect(notes.every((x) => x.value.note !== undefined)).toBe(true);
  });

  it('tapestop spreads onsets over less time and agrees between partial and full queries', () => {
    const pat = n('0 1 2 3 4 5 6 7').tapestop(0.6, 0, 1, 2) as Pattern;
    const full = starts(pat, 0, 2);
    expect(full.length).toBeGreaterThan(0);
    const gaps = full.slice(1).map((x, i) => x.at - full[i]!.at);
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]!).toBeGreaterThanOrEqual(gaps[i - 1]! - 1e-6);
    for (const x of full) {
      expect(typeof x.value.movetape.amount).toBe('number');
      expect(x.value.movetape.run).toBeGreaterThan(0);
    }
    const windowed = starts(pat, 0.5, 1.5).map((x) => x.at);
    expect(windowed).toEqual(full.filter((x) => x.at >= 0.5 - 1e-6 && x.at < 1.5 - 1e-6).map((x) => x.at));
  });
});
