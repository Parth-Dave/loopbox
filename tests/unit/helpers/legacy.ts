/* Loads four scripts from the classic app (kept in tests/unit/fixtures/classic-js; the app itself
   was removed in DEC-023) into a sandbox so tests can compare the ported TypeScript against the
   original, result for result.
   Nothing here touches audio: the scripts only define data and functions. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';

export interface Legacy {
  ctx: Record<string, any>;
  /** Replaces the sandbox's Math.random. */
  setRandom(rng: () => number): void;
  /** Sets the global song the old functions read. */
  setSong(song: { key: number; scale: string; prog: number[] }): void;
}

export function loadLegacy(): Legacy {
  const ctx = vm.createContext({}) as Record<string, any>;
  for (const file of ['theory.js', 'instruments.js', 'state.js', 'patterns.js']) {
    const code = readFileSync(resolve(process.cwd(), 'tests/unit/fixtures/classic-js', file), 'utf8');
    vm.runInContext(code, ctx, { filename: file });
  }
  return {
    ctx,
    setRandom(rng) {
      ctx.__rng = rng;
      vm.runInContext('Math.random = __rng;', ctx);
    },
    setSong(song) {
      ctx.state = { ...song, tracks: [], mySounds: {}, more: {} };
    },
  };
}

/** Small repeatable random source. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sandbox objects have a different Object prototype; this makes them comparable. */
export function plain<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
