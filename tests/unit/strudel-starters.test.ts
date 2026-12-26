import { describe, expect, it } from 'vitest';
import { STRUDEL_STARTERS } from '../../web/src/core/strudel/starters';
import { checkCode, hits, readPattern } from '../../web/src/platform/strudel/code';

describe('Strudel starters', () => {
  it('offers at least 14 unique starters with names, hints and both drums and notes kinds', () => {
    expect(STRUDEL_STARTERS.length).toBeGreaterThanOrEqual(14);
    const ids = STRUDEL_STARTERS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(STRUDEL_STARTERS.map((s) => s.kind))).toEqual(new Set(['drums', 'notes']));
    for (const starter of STRUDEL_STARTERS) {
      expect(starter.id, starter.id).toMatch(/^strudel-/);
      expect(starter.name.trim().length, starter.id).toBeGreaterThan(0);
      expect(starter.hint.trim().length, starter.id).toBeGreaterThan(0);
    }
  });

  it('every starter passes the code reader', () => {
    for (const starter of STRUDEL_STARTERS) {
      expect(checkCode(starter.code), `${starter.id}: ${starter.code}`).toBeNull();
    }
  });

  it('every starter plays at least one onset in its first bar', () => {
    for (const starter of STRUDEL_STARTERS) {
      const read = readPattern(starter.code);
      if ('problem' in read) throw Error(`${starter.id}: ${read.problem.message}`);
      expect(hits(read.pattern, 0, 1).length, `${starter.id}: ${starter.code}`).toBeGreaterThan(0);
    }
  });
});
