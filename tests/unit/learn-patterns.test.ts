import { describe, expect, it } from 'vitest';
import { ALL, lessonById } from '../../web/src/learn/course';
import { OUTLINE, routeLessons } from '../../web/src/learn/course/outline';
import { insertMiniToken, previewCycles, queryCode, trackPattern } from '../../web/src/learn/pattern-tools';
import { setBlockCode } from '../../web/src/core/song/actions';

describe('Patterns & Strudel lessons and helpers', () => {
  const newLessons = ALL.filter((l) => l.topic === 'patterns');

  it('adds 6 new lessons including one project, and a route of the 6 in order', () => {
    expect(newLessons).toHaveLength(6);
    expect(newLessons.at(-1)!.project).toBe(true);
    expect(routeLessons('patterns').map((l) => l.id)).toEqual(newLessons.map((l) => l.id));
    expect(OUTLINE.slice(0, 41).map((l) => l.id)).not.toContain('strudel-words');
    for (const id of ['strudel-words', 'strudel-euclid', 'strudel-shapes', 'strudel-chance', 'strudel-groove']) {
      expect(lessonById(id)).toBeDefined();
    }
  });

  it('every pattern block and initial code in new lessons parses cleanly in the sandbox', () => {
    for (const l of newLessons) {
      for (const page of [l.listen, l.learn, l.try]) {
        if (!page.song) continue;
        for (const track of page.song.tracks) {
          const q = queryCode(trackPattern(page.song, track.id));
          expect(q.valid, `${l.id} ${track.id} ${trackPattern(page.song, track.id)}`).toBe(true);
        }
      }
    }
  });

  it('previewCycles shows pattern differences across cycles (alternation cycles differ or include rest)', () => {
    const rows = previewCycles('s("<bd ~ sd>")', 3);
    expect(rows).toHaveLength(3);
    expect(rows[0]!.bars.length).toBe(1); // cycle 0: bd
    expect(rows[1]!.bars.length).toBe(0); // cycle 1: rest
    expect(rows[2]!.bars.length).toBe(1); // cycle 2: sd
  });

  it('insertMiniToken appends inside first quoted string without breaking code, and wraps bare tokens', () => {
    expect(insertMiniToken('s("bd ~")', 'sd')).toBe('s("bd ~ sd")');
    expect(insertMiniToken('s("")', 'bd')).toBe('s("bd")');
    expect(insertMiniToken('note("60 64")', '67')).toBe('note("60 64 67")');
    expect(queryCode(insertMiniToken('s("bd ~")', '[hh hh]')).valid).toBe(true);
  });

  it('plain-text prompts and goal lines contain no raw markdown backticks', () => {
    for (const l of newLessons) {
      for (const g of l.try.goals) expect(g.text).not.toContain('`');
      for (const m of [...l.check, ...(l.practice?.makers ?? [])]) {
        const q = m(2, () => 0.42);
        expect(q.prompt).not.toContain('`');
      }
    }
  });

  it('Track patterns written by setBlockCode survive round-trip through trackPattern', () => {
    const base = lessonById('strudel-words')!.try.song;
    const track = base.tracks[0]!;
    const block = track.blocks[0]!;
    const edited = setBlockCode(base, track.id, block.id, 's("bd(3,8)")');
    expect(trackPattern(edited, track.id)).toBe('s("bd(3,8)")');
  });
});
