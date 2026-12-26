/* Reads one track line of a writeSong program: `arrange([bars, loop], ...).s(...).orbit(n).postgain(x)`.
   Like code.ts, Acorn only reads syntax and every call goes to a fixed Strudel method or constructor.
   A resolved loop's own block code still goes through readPattern, so the single-block sandbox stays
   as strict as it is for Block.code. Nothing in the text is ever evaluated as JavaScript. */
import { parse } from 'acorn';
import * as core from '@strudel/core';
import type { CodeProblem } from '../../core/strudel';
import { hits, readPattern } from './code';
import type { StrudelPattern, Value } from './code';

const MAX_CODE = 16384;
const MAX_NODES = 256;
const MAX_DEPTH = 32;
const MAX_BARS = 256;
const MAX_TOTAL_BARS = 1024;
const MAX_LOOP_CALLS = 64;

/** Names that must never be resolved through the loops map or accepted as identifiers. */
const FORBIDDEN = new Set([
  'window', 'fetch', 'constructor', '__proto__', 'prototype', 'eval', 'Function',
  'globalThis', 'document', 'process', 'require', 'import', 'setTimeout', 'setInterval',
  'alert', 'console', 'navigator', 'location', 'history', 'localStorage', 'sessionStorage',
  'indexedDB', 'BroadcastChannel', 'XMLHttpRequest', 'WebSocket', 'Worker',
]);

/** Plain sound/bank names only: short, no quotes, operators or punctuation. */
const SAFE_NAME = /^[A-Za-z0-9_.-]{1,64}$/;

interface Bounds {
  pattern: StrudelPattern;
}
interface Problem {
  problem: CodeProblem;
}

interface Failure extends Error {
  start?: number;
  end?: number;
}

function fail(message: string, node?: any): never {
  const err = new Error(message) as Failure;
  if (node && typeof node.start === 'number') err.start = node.start;
  if (node && typeof node.end === 'number') err.end = node.end;
  throw err;
}

/** Rejects a line before interpretation if its AST is too large or too deeply nested. */
function boundAst(ast: any): void {
  let nodes = 0;
  function walk(node: any, depth: number): void {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth);
      return;
    }
    if (typeof node.type !== 'string') return;
    if (depth > MAX_DEPTH || ++nodes > MAX_NODES) fail('Simplify this track line.', node);
    for (const key of Object.keys(node)) {
      if (key === 'type' || key === 'start' || key === 'end' || key === 'loc' || key === 'range') continue;
      walk(node[key], depth + 1);
    }
  }
  walk(ast, 0);
}

function expectArgs(args: any[], count: number, call: any, label: string): void {
  if (args.length !== count) fail('Use ' + count + ' argument' + (count === 1 ? '' : 's') + ' for ' + label + '().', call);
}

function readString(node: any, label: string): string {
  if (!node || node.type !== 'Literal' || typeof node.value !== 'string') {
    fail('Give ' + label + ' a name in quotes.', node);
  }
  const value: string = node.value;
  if (!SAFE_NAME.test(value)) fail('Use a short name of letters, numbers, _ . or - for ' + label + '().', node);
  return value;
}

function readNumber(node: any, min: number, max: number, whole: boolean, label: string): number {
  let value: number;
  if (node?.type === 'Literal' && typeof node.value === 'number') {
    value = node.value;
  } else if (
    node?.type === 'UnaryExpression' && node.operator === '-' &&
    node.argument?.type === 'Literal' && typeof node.argument.value === 'number'
  ) {
    value = -node.argument.value;
  } else {
    fail('Give ' + label + '() a number.', node);
  }
  if (!Number.isFinite(value) || value < min || value > max || (whole && !Number.isInteger(value))) {
    fail('Keep ' + label + '() between ' + min + ' and ' + max + (whole ? ', in whole numbers.' : '.'), node);
  }
  return value;
}

/** Applies one whitelisted method call with bounded arguments. */
function applyMethod(pattern: any, call: any, name: string, args: any[]): any {
  switch (name) {
    case 's':
      expectArgs(args, 1, call, 's');
      return pattern.s(readString(args[0], 's'));
    case 'bank':
      expectArgs(args, 1, call, 'bank');
      return pattern.bank(readString(args[0], 'bank'));
    case 'orbit':
      expectArgs(args, 1, call, 'orbit');
      return pattern.orbit(readNumber(args[0], 0, 64, true, 'orbit'));
    case 'postgain':
      expectArgs(args, 1, call, 'postgain');
      return pattern.postgain(readNumber(args[0], 0, 8, false, 'postgain'));
    case 'slow':
      expectArgs(args, 1, call, 'slow');
      return pattern.slow(readNumber(args[0], 1, 64, true, 'slow'));
    case 'fast':
      expectArgs(args, 1, call, 'fast');
      return pattern.fast(readNumber(args[0], 1, 64, true, 'fast'));
    case 'rev':
      expectArgs(args, 0, call, 'rev');
      return pattern.rev();
    case 'lpf':
      expectArgs(args, 1, call, 'lpf');
      return pattern.lpf(readNumber(args[0], 0, 20000, false, 'lpf'));
    case 'hpf':
      expectArgs(args, 1, call, 'hpf');
      return pattern.hpf(readNumber(args[0], 0, 20000, false, 'hpf'));
    case 'delay':
      expectArgs(args, 1, call, 'delay');
      return pattern.delay(readNumber(args[0], 0, 1, false, 'delay'));
    case 'room':
      expectArgs(args, 1, call, 'room');
      return pattern.room(readNumber(args[0], 0, 1, false, 'room'));
    case 'swingBy':
      expectArgs(args, 2, call, 'swingBy');
      return pattern.swingBy(readNumber(args[0], -1, 1, false, 'swingBy'), readNumber(args[1], 1, 64, true, 'swingBy'));
    case 'crush':
      expectArgs(args, 1, call, 'crush');
      return pattern.crush(readNumber(args[0], 0, 16, false, 'crush'));
    case 'distort':
      expectArgs(args, 1, call, 'distort');
      return pattern.distort(readNumber(args[0], 0, 10, false, 'distort'));
    case 'clip':
      expectArgs(args, 1, call, 'clip');
      return pattern.clip(readNumber(args[0], 0, 8, false, 'clip'));
    case 'gain':
      expectArgs(args, 1, call, 'gain');
      return pattern.gain(readNumber(args[0], 0, 8, false, 'gain'));
    case 'pan':
      expectArgs(args, 1, call, 'pan');
      return pattern.pan(readNumber(args[0], -1, 1, false, 'pan'));
    default:
      fail('Unsupported call: ' + (name || '?') + '().', call.callee?.property ?? call);
  }
}

/** Reads the second half of one `[bars, pattern]` pair: `silence` or a loop name from the map. */
function readLoopRef(node: any, loops: Record<string, string>): any {
  if (!node || node.type !== 'Identifier') fail('Put a loop name or silence after the bar count.', node);
  const name: string = node.name;
  if (name === 'silence') return core.silence;
  if (FORBIDDEN.has(name) || name === 'arrange' || name === 'rev') {
    fail('Use a loop name or silence, not ' + name + '.', node);
  }
  if (!Object.prototype.hasOwnProperty.call(loops, name) || typeof loops[name] !== 'string') {
    fail('Unknown loop "' + name + '".', node);
  }
  const read = readPattern(loops[name] as string);
  if ('problem' in read) fail('Loop "' + name + '": ' + read.problem.message, node);
  return read.pattern;
}

/** Reads `arrange([bars, loop], ...)` arguments and builds the Strudel arrangement. */
function readArrange(call: any, loops: Record<string, string>): any {
  if (!call.arguments.length) fail('arrange() needs at least one [bars, loop] pair.', call);
  const pairs: [number, any][] = [];
  let total = 0;
  for (const arg of call.arguments) {
    if (!arg || arg.type !== 'ArrayExpression') fail('Put each section of arrange() in [bars, loop] brackets.', arg);
    if (arg.elements.length !== 2 || arg.elements.some((e: any) => !e || e.type === 'SpreadElement')) {
      fail('Each arrange() section needs exactly a bar count and a loop.', arg);
    }
    const [barsNode, loopNode] = arg.elements;
    if (
      !barsNode || barsNode.type !== 'Literal' || typeof barsNode.value !== 'number' ||
      !Number.isInteger(barsNode.value) || barsNode.value < 1 || barsNode.value > MAX_BARS
    ) {
      fail('Use a whole bar count from 1 to ' + MAX_BARS + '.', barsNode ?? arg);
    }
    const bars: number = barsNode.value;
    total += bars;
    if (total > MAX_TOTAL_BARS) fail('An arrangement can hold at most 1,024 bars.', barsNode);
    pairs.push([bars, readLoopRef(loopNode, loops)]);
  }
  return (core as Value).arrange(...pairs);
}

/**
 * Reads and validates ONE track line from a writeSong program.
 * `loops` maps each loop name to its block pattern code (ProgramLoop.name -> ProgramLoop.code);
 * every resolved loop is parsed through readPattern, never evaluated.
 * Accepted form: `arrange([bars, loopOrSilence], ...)` followed only by whitelisted method calls:
 * `.s(name) .bank(name) .orbit(0..64) .postgain(0..8) .slow(1..64) .fast(1..64) .rev()`
 * `.lpf(0..20000) .hpf(0..20000) .delay(0..1) .room(0..1) .clip(0..8) .gain(0..8) .pan(-1..1)`
 * `.swingBy(-1..1, 1..64) .crush(0..16) .distort(0..10)`.
 */
export function readTrackLine(
  code: string,
  loops: Record<string, string> = {},
): { pattern: StrudelPattern } | { problem: CodeProblem } {
  let current: any = null;
  let length = 0;
  try {
    if (typeof code !== 'string') fail('Expected track line code.');
    length = code.length;
    if (length > MAX_CODE) fail('A track line can hold 16,384 characters.');
    if (!loops || typeof loops !== 'object' || Array.isArray(loops)) fail('Pass a map of loop names to code.');
    const ast = parse(code, { ecmaVersion: 2022 });
    boundAst(ast);
    if (ast.body.length !== 1 || ast.body[0]?.type !== 'ExpressionStatement') {
      fail('Write one arrange(...) track line.');
    }
    const expression: any = ast.body[0].expression;
    const chain: any[] = [];
    let node: any = expression;
    while (node && node.type === 'CallExpression' && !node.optional) {
      current = node;
      const callee = node.callee;
      if (callee?.type === 'MemberExpression') {
        if (
          callee.computed || callee.optional || callee.property?.type !== 'Identifier' ||
          callee.object?.type === 'Super'
        ) {
          fail('Use direct calls like .orbit(1); computed or optional members are not allowed.', callee);
        }
        chain.push(node);
        node = callee.object;
        continue;
      }
      if (callee?.type === 'Identifier') {
        if (callee.name !== 'arrange') fail('Track lines must start with arrange(...).', callee);
        if (chain.length > MAX_LOOP_CALLS) fail('Simplify this track line.', expression);
        break;
      }
      // A call whose callee is another call result, e.g. `.constructor("x")()`.
      fail('Only arrange(...) with method calls is allowed.', node);
    }
    if (!node || node.type !== 'CallExpression' || node.optional) {
      fail('Track lines must start with arrange(...).', expression);
    }
    if (node.callee?.type !== 'Identifier' || node.callee.name !== 'arrange') {
      fail('Track lines must start with arrange(...).', node.callee ?? node);
    }
    current = node.callee;
    let pattern: any = readArrange(node, loops);
    for (let i = chain.length - 1; i >= 0; i--) {
      const call = chain[i];
      current = call.callee.property;
      pattern = applyMethod(pattern, call, call.callee.property.name, call.arguments);
    }
    if (!(pattern instanceof core.Pattern)) fail('Expected a Strudel pattern.');
    hits(pattern, 0, 1);
    return { pattern };
  } catch (err) {
    const e = err as Failure & { pos?: number };
    const fallbackTo = length;
    const from = e.start ?? e.pos ?? current?.start ?? 0;
    const to = e.end ?? (e.pos !== undefined ? e.pos + 1 : current?.end ?? fallbackTo);
    return {
      problem: {
        message: err instanceof Error ? err.message : 'Check this track line.',
        from,
        to,
      },
    };
  }
}

export function checkTrackLine(code: string, loops: Record<string, string> = {}): CodeProblem | null {
  const read: Bounds | Problem = readTrackLine(code, loops);
  return 'problem' in read ? read.problem : null;
}
