/* The changes to a pattern that Loopbox adds to Strudel. They only move notes and write down what a
   voice must do while it plays (moves.ts does that part), so they work without sound, in tests too. */
import { Fraction, Hap, noteToMidi, Pattern, pure, register, registerControl, stack, TimeSpan } from '@strudel/core';
import '@strudel/tonal';
import { PACK } from './names';
import { grit, tapeLag, type Move } from './move';

type Value = Record<string, any>;

/** Where a note starts, and how long it is, in bars. */
interface Place {
  begin: number;
  length: number;
}

const isObject = (v: unknown): v is Value => typeof v === 'object' && v !== null;

/** Gives every note a move that its voice carries out. */
function moving(pat: Pattern, key: string, make: (at: Place) => Move): Pattern {
  return pat.withHaps((haps: Hap[]) => haps.map((hap) => {
    if (!hap.whole || !isObject(hap.value)) return hap;
    const begin = hap.whole.begin.valueOf();
    const length = hap.whole.end.valueOf() - begin;
    return hap.withValue((v: Value) => ({ ...grit(v), [key]: make({ begin, length }) }));
  }));
}

/** Position in a stretch of `bars` that starts over: 0 at its start, 1 at its end. */
const progress = (begin: number, bars: number): number => begin / bars - Math.floor(begin / bars + 1e-9);

const slide = (key: string) => (a: number, b: number, bars: number, pat: Pattern): Pattern =>
  moving(pat, key, ({ begin, length }) => ({ a, b, at: progress(begin, bars), per: length / bars }));

const round = (x: number) => Fraction(Math.round(x * 65536) / 65536);

/** The notes of `hap`'s value as a number, to put a chord in order. */
function pitch(value: unknown): number {
  const v = isObject(value) ? value.note ?? value.n : value;
  return typeof v === 'number' ? v : Number.isNaN(Number(v)) ? noteToMidi(v) : Number(v);
}

/** Handles the notes of each chord (the same start and end) together, low to high. */
function chords(pat: Pattern, change: (notes: Hap[]) => Hap[]): Pattern {
  return new Pattern((state: any) => {
    const cycle = state.span.begin.sam();
    const groups = new Map<string, Hap[]>();
    for (const hap of pat.query(state.setSpan(new TimeSpan(cycle, cycle.add(1))))) {
      const id = hap.whole ? `${hap.whole.begin.toFraction()} ${hap.whole.end.toFraction()}` : 'none';
      groups.set(id, [...(groups.get(id) ?? []), hap]);
    }
    return [...groups].flatMap(([id, notes]) => (id === 'none' || notes.length < 2 ? notes : change(notes.sort((x, y) => pitch(x.value) - pitch(y.value)))))
      .flatMap((hap) => {
        const part = (hap.whole ?? hap.part).intersection(state.span);
        return part ? [new Hap(hap.whole, part, hap.value, hap.context)] : [];
      });
  }).splitQueries();
}

function strum(order: string, amount: number, pat: Pattern): Pattern {
  return chords(pat, (low) => {
    const notes = order === 'down' ? [...low].reverse() : order === 'updown' ? [...low, ...low.slice(1, -1).reverse()] : low;
    return notes.map((hap, i) => {
      const { begin, end } = hap.whole;
      const wait = end.sub(begin).mul(round(amount)).mul(Fraction(i).div(notes.length));
      const whole = new TimeSpan(begin.add(wait), end);
      return new Hap(whole, whole, hap.value, hap.context);
    });
  });
}

function rake(amount: number, pat: Pattern): Pattern {
  return chords(pat, (low) => low.map((hap, i) => hap.withValue((v: Value) => ({ ...v, rake: [i * 0.03 * amount, i / low.length] }))));
}

function tapestop(amount: number, a: number, b: number, bars: number, pat: Pattern): Pattern {
  if (!(b > a) || !(bars > 0) || !Number.isFinite(amount) || amount < 0) return pat;
  const run = bars / (b - a);
  /** Bars of music gone by after `x` bars of this stretch. */
  const played = (x: number): number => x - run * amount * (tapeLag(a + x / run) - tapeLag(a));
  /** When, in this stretch, the music at `y` bars is heard. */
  const heard = (y: number): number => {
    let lo = 0;
    let hi = bars;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (played(mid) < y) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const last = played(bars);
  return new Pattern((state: any) => {
    const start = Math.floor(state.span.begin.valueOf() / bars + 1e-9) * bars;
    const window = new TimeSpan(round(start), round(start + last));
    return pat.query(state.setSpan(window)).flatMap((hap: Hap) => {
      if (!hap.whole) return [];
      const from = hap.whole.begin.valueOf() - start;
      const to = hap.whole.end.valueOf() - start;
      const x0 = from <= 0 ? from : heard(from);
      const x1 = to >= last ? bars : heard(to);
      const whole = new TimeSpan(round(start + x0), round(start + x1));
      const part = whole.intersection(state.span);
      if (!part || !isObject(hap.value)) return [];
      const move = { amount, a: a + Math.max(0, x0) / run, b: a + x1 / run, run: run / (x1 - x0) };
      return [new Hap(whole, part, { ...grit(hap.value), movetape: move }, hap.context)];
    });
  }).splitQueries();
}

function inkey(key: string | string[], pat: Pattern): Pattern {
  const bare = (v: unknown): boolean => !isObject(v) || (v.note === undefined && v.n !== undefined);
  return stack(pat.filterValues(bare).scale(pure(key)), pat.filterValues((v: unknown) => !bare(v)));
}

/** Adds the pack's functions and controls to every pattern. */
export function installPack(): void {
  for (const name of PACK.controls) registerControl(name);
  register('swell', slide('moveswell'));
  register('sweeplp', slide('movelp'));
  register('sweephp', slide('movehp'));
  register('tapestop', tapestop);
  register('wide', (amount: number, pat: Pattern) => moving(pat, 'movewide', ({ begin }) => ({ amount, at: begin })));
  register('pump', (depth: number, perBar: number, pat: Pattern) =>
    moving(pat, 'movepump', ({ begin, length }) => ({ depth, at: begin * perBar, per: length * perBar })));
  register('strum', strum);
  register('rake', rake);
  register('inkey', inkey);
}
