/* A block's code comes from a user's song or a link that can hold patterns from a stranger.
   Acorn only reads syntax. Each call below goes to a fixed Strudel constructor or transformation,
   never to JavaScript in the text. checkCode validates ONE block pattern (the contents of a
   Block.code), not a multi-statement writeSong program with setcpm/const/$: declarations. */
import { parse } from 'acorn';
import * as core from '@strudel/core';
import { mini } from '@strudel/mini';
import '@strudel/tonal';
import type { CodeProblem } from '../../core/strudel';
import { installPack } from './pack/functions';
import { PACK } from './pack/names';

core.setStringParser(mini);
installPack();

export type Value = Record<string, any>;
export interface Hit {
  begin: number;
  end: number;
  value: Value;
}
interface EventHap {
  hasOnset(): boolean;
  whole: { begin: number; end: number };
  value: Value;
}
export interface StrudelPattern {
  queryArc(from: number, to: number): EventHap[];
  [key: string]: any;
}

const REV = Symbol('rev');
export const SCALE_KEY = /^[a-gA-G][#b]?[0-8]?:[a-z]+$/;

const starts = new Set(['s', 'sound', 'note', 'n', 'stack', 'cat', 'slowcat', 'fastcat', 'seq']);
const controls = new Set([
  's', 'sound', 'note', 'n', 'gain', 'velocity', 'pan', 'clip', 'legato', 'attack', 'release',
  'decay', 'sustain', 'lpf', 'hpf', 'cutoff', 'delay', 'room', 'scale', 'bank',
  // Extra Strudel sound controls that Loopbox's StrudelAudio/inserts actually render:
  'tremolo', 'tremolodepth', 'phaserrate', 'phaserdepth', 'delaytime', 'delayfeedback', 'roomsize', 'speed',
  ...PACK.controls
]);
/** Bounds for numeric sound controls beyond a plain number: [min, max, integer]. */
const CONTROL_BOUNDS: Record<string, [number, number, boolean]> = {
  tremolo: [0.1, 32, false],
  tremolodepth: [0, 1, false],
  phaserrate: [0.01, 32, false],
  phaserdepth: [0, 1, false],
  delaytime: [0.01, 4, false],
  delayfeedback: [0, 0.9, false],
  roomsize: [0, 1, false],
  speed: [0.125, 8, false],
  gain: [0, 8, false],
  pan: [0, 1, false],
  velocity: [0, 4, false],
  clip: [0, 8, false],
};
const transforms = new Set(['fast', 'slow', 'ply', 'late', 'early', 'degradeBy', 'swingBy', 'euclid', 'iter', 'add', 'sub']);
const simple = new Set(['rev', 'palindrome']);
const transformsByCycle = new Set(['every', 'lastOf', 'firstOf']);

function boundedMini(value: string): string {
  // Mini-notation expands a hit multiplier before queryArc returns. Bound that work
  // before parsing. Ranges, arbitrary tempo expressions and nested repeats stay out.
  if (value.length > 4096 || !/^[\w\s#.,:<>~*@[\]()?!/|{}-]+$/.test(value) || value.includes('..')) {
    throw Error('Use a short mini-notation pattern, with ~ for a rest.');
  }
  let depth = 0;
  let cost = 0;
  for (const token of value.match(/[*@!][\d.]*|\/\d+|[\[<(\]>)\w.-]+|[^\s]/g) ?? []) {
    if (token.startsWith('*') || token.startsWith('@') || token.startsWith('!')) {
      const n = Number(token.slice(1));
      if (!(Number.isInteger(n) && n >= 1 && n <= 128)) throw Error('Use a whole repeat or weight from 1 to 128.');
    }
    if (token.startsWith('/')) {
      const n = Number(token.slice(1));
      if (!(Number.isInteger(n) && n >= 1 && n <= 64)) throw Error('Use a whole divisor from 1 to 64.');
    }
    for (const c of token) {
      if ('[{<('.includes(c)) depth++;
      if (']}>)'.includes(c)) depth--;
      if (depth < 0 || depth > 8) throw Error('Check the brackets or simplify this group.');
    }
    cost++;
  }
  if (depth || cost > 1024 || /\d{5}|[\w.]+\([^)]{12,}\)|\(\d{3}|[>\])\d]\s*[*@]\d+\s*[*@]|[>\])]\s*\*/.test(value)) {
    throw Error('Check brackets and repeats. Split large patterns into smaller loops.');
  }
  return value;
}

export function hits(pattern: StrudelPattern, from: number, to: number): Hit[] {
  const events = pattern.queryArc(from, to);
  if (events.length > 1024) throw Error('Too many events in one bar.');
  return events.filter((h) => h.hasOnset() && h.whole).map((h) => ({
    begin: +h.whole.begin, end: +h.whole.end, value: h.value,
  })).sort((a, b) => a.begin - b.begin);
}

function checkPackArgs(name: string, args: unknown[]): void {
  const fail = (): never => { throw Error('Check the arguments for ' + name + '().'); };
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  const unit = (v: unknown): v is number => num(v) && v >= 0 && v <= 1;
  if (name === 'strum') {
    if (args.length !== 2 || typeof args[0] !== 'string' || !['up', 'down', 'updown'].includes(args[0]) || !unit(args[1])) fail();
    return;
  }
  if (name === 'inkey') {
    if (args.length !== 1 || typeof args[0] !== 'string' || !SCALE_KEY.test(args[0])) fail();
    return;
  }
  const count = name === 'tapestop' ? 4 : name === 'pump' ? 2 : ['wide', 'rake'].includes(name) ? 1 : 3;
  if (args.length !== count || !args.every(num)) fail();
  if (name === 'tapestop') {
    const [amount, from, to, bars] = args as number[];
    if (!unit(amount) || from! < 0 || to! > 1 || !(to > from!) || bars! < 1) fail();
  } else if (name === 'pump') {
    const [depth, perBar] = args as number[];
    if (!unit(depth) || perBar! <= 0 || perBar! > 64) fail();
  } else if (name === 'wide' || name === 'rake') {
    if (!unit(args[0])) fail();
  } else if ((args[2] as number) < 1) fail(); // swell, sweeplp, sweephp: stretch in bars
}

export function readPattern(code: string): { pattern: StrudelPattern } | { problem: CodeProblem } {
  let at = 0;
  let end = code.length;
  try {
    if (code.length > 16384) throw Error('A pattern can hold 16,384 characters.');
    const ast = parse(code, { ecmaVersion: 2022 });
    if (ast.body.length !== 1 || ast.body[0]?.type !== 'ExpressionStatement') throw Error('Write one pattern, starting with s(), note() or stack().');
    let nodes = 0;
    let density = 0;
    function read(node: any, depth = 0): any {
      at = node.start;
      end = node.end;
      if (depth > 24 || ++nodes > 300) throw Error('Simplify this pattern.');
      if (node.type === 'Literal' && typeof node.value === 'string') {
        const str = boundedMini(node.value);
        density += str.split(/[\s,]+/).length + [...str.matchAll(/\*(\d+)/g)].reduce((n, m) => n + Number(m[1]), 0);
        return str;
      }
      if (node.type === 'Literal' && typeof node.value === 'number' && Math.abs(node.value) <= 20000) return node.value;
      if (node.type === 'UnaryExpression' && node.operator === '-' && node.argument.type === 'Literal' && typeof node.argument.value === 'number' && node.argument.value <= 20000) return -node.argument.value;
      if (node.type === 'Identifier' && node.name === 'silence') return core.silence;
      if (node.type === 'Identifier' && node.name === 'rev') return REV;
      if (node.type !== 'CallExpression' || node.optional) throw Error('Only Strudel pattern calls, numbers and mini-notation are allowed.');
      const fn = node.callee;
      const method = fn.type === 'MemberExpression' && !fn.computed && !fn.optional && fn.property.type === 'Identifier';
      const name = method ? fn.property.name : fn.type === 'Identifier' ? fn.name : '';
      const pattern = method ? read(fn.object, depth + 1) : null;
      const args = node.arguments.map((arg: any) => read(arg, depth + 1));
      at = fn.start;
      end = fn.end;
      const [a, b] = args;
      if (!method && starts.has(name)) {
        if (['s','note','n','sound'].includes(name)) {
          if (args.length !== 1 || !['number','string'].includes(typeof a)) throw Error('Give ' + name + ' one pattern in quotes.');
        } else if (!args.length || !args.every((p: unknown) => p instanceof core.Pattern)) throw Error('Combine two or more patterns.');
        return (core as Value)[name](...args);
      }
      if (!(pattern instanceof core.Pattern)) throw Error('Start with s(), note(), n() or stack().');
      if (simple.has(name) && !args.length) return pattern[name]();
      if (transformsByCycle.has(name) && args.length === 2 && Number.isInteger(a) && a >= 1 && a <= 64 && b === REV) return pattern[name](a, core.rev);
      if (name === 'jux' && args.length === 1 && a === REV) return pattern.jux((p: StrudelPattern) => p.rev());
      if ((name === 'struct' || name === 'mask') && args.length === 1 && typeof a === 'string') {
        // `a` already passed boundedMini above, so its length, nesting and repeats are bounded.
        return pattern[name](mini(a));
      }
      if (controls.has(name) && args.length === 1 && ['number','string'].includes(typeof a)) {
        const bounds = CONTROL_BOUNDS[name];
        if (bounds && (typeof a !== 'number' || a < bounds[0] || a > bounds[1] || (bounds[2] && !Number.isInteger(a)))) {
          throw Error('Use a number from ' + bounds[0] + ' to ' + bounds[1] + ' for ' + name + '().');
        }
        if (name === 'scale' && (typeof a !== 'string' || !SCALE_KEY.test(a))) throw Error('Use a key like C:minor or C3:minor.');
        if (['s','sound','bank'].includes(name) && typeof a !== 'string') throw Error('Use a sound name in quotes.');
        return pattern[name](a);
      }
      if (transforms.has(name) && args.length === (['swingBy','euclid'].includes(name) ? 2 : 1) && args.every((x: unknown) => typeof x === 'number' && Number.isFinite(x))) {
        if (['ply','fast','slow','iter','euclid'].includes(name) && !(Number.isInteger(a) && a >= 1 && a <= 64)) throw Error('Use a whole number from 1 to 64.');
        if (['swingBy','euclid'].includes(name) && !(Number.isInteger(b) && b >= 1 && b <= 64)) throw Error('Use 1 to 64 divisions.');
        if (name === 'euclid' && a > b) throw Error('Use fewer hits than steps.');
        if (['late', 'early', 'degradeBy', 'swingBy'].includes(name) && !(a >= 0 && a <= 1)) throw Error(`Use a fraction from 0 to 1 for ${name}().`);
        if (['fast','ply','euclid'].includes(name)) density *= name === 'euclid' ? b : a;
        if (density > 1024) throw Error('Too many events in one bar.');
        return pattern[name](...args);
      }
      if (PACK.functions.includes(name)) {
        checkPackArgs(name, args);
        return pattern[name](...args);
      }
      throw Error('Unsupported call or arguments: ' + name + '().');
    }
    const pattern = read(ast.body[0].expression);
    if (!(pattern instanceof core.Pattern)) throw Error('Expected a Strudel pattern.');
    hits(pattern, 0, 1);
    return { pattern };
  } catch (err) {
    const pos = (err as { pos?: number }).pos;
    return { problem: { message: err instanceof Error ? err.message : 'Check this pattern.', from: pos ?? at, to: pos === undefined ? end : pos + 1 } };
  }
}

export function checkCode(code: string): CodeProblem | null {
  const read = readPattern(code);
  return 'problem' in read ? read.problem : null;
}

/** MIDI number for a note value, or NaN when the name is not a note (callers skip non-finite notes). */
export function midi(note: unknown): number {
  try {
    if (typeof note === 'number') return Number.isFinite(note) ? note : NaN;
    return core.noteToMidi(String(note));
  } catch {
    return NaN;
  }
}
