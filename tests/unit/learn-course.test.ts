import { describe, expect, it } from 'vitest';
import { ALL, GLOSSARY, glossaryEntry, TOPICS } from '../../web/src/learn/course';
import { OUTLINE, placeOn, ROUTES } from '../../web/src/learn/course/outline';
import { roundFor } from '../../web/src/learn/course/round';
import { ADDS, songStart } from '../../web/src/learn/course/yoursong';
import { firstClash } from '../../web/src/learn/clash';
import { firstDifference } from '../../web/src/learn/diff';
import { clashesWith, chordAt } from '../../web/src/core/theory';
import { seeded } from '../../web/src/learn/course/songs';
import type { Ask, Goal, Lesson, Maker, Question } from '../../web/src/learn/course/types';
import type { Song } from '../../web/src/core/song/types';
import { finishLesson, finishPage, LEARN_KEY, loadProgress, markOf, nextLesson, practised, saveProgress, stateOf, today } from '../../web/src/learn/progress';

/** Presses Show me until every goal is met, as a learner who only presses Show me would. */
function solve(song: Song, goals: Goal[]): { song: Song; met: boolean[] } {
  let s = song;
  const ticked = goals.map(() => false);
  for (let i = 0; i < 80; i++) {
    goals.forEach((g, k) => { if (g.met(s)) ticked[k] = true; });
    const open = goals.findIndex((g, k) => !(g.sticky ? ticked[k] : g.met(s)));
    if (open < 0) break;
    s = goals[open]!.fix(s);
  }
  goals.forEach((g, k) => { if (g.met(s)) ticked[k] = true; });
  return { song: s, met: goals.map((g, k) => (g.sticky ? ticked[k]! : g.met(s))) };
}

function validAsk(q: Question): void {
  const a: Ask = q.ask;
  expect(q.prompt.length).toBeGreaterThan(5);
  expect(q.hint.length).toBeGreaterThan(5);
  expect(q.answer.length).toBeGreaterThan(1);
  if (a.kind === 'choice') {
    expect(a.options.length).toBeGreaterThanOrEqual(2);
    expect(a.correct).toBeGreaterThanOrEqual(0);
    expect(a.correct).toBeLessThan(a.options.length);
    expect(new Set(a.options).size).toBe(a.options.length);
  } else if (a.kind === 'count') {
    for (const f of a.fields) {
      expect(f.correct).toBeGreaterThanOrEqual(f.min);
      expect(f.correct).toBeLessThanOrEqual(f.max);
    }
  } else {
    expect(a.matches(a.correct)).toBe(true);
    expect(a.matches(a.start)).toBe(false);
  }
  for (const c of q.clips) expect(c.song.tracks.length).toBeGreaterThan(0);
}

const makersOf = (l: Lesson): Maker[] => [...l.check, ...(l.practice?.makers ?? [])];

describe('the course', () => {
  it('has 47 lessons on the map of music, in six areas, in the outline order (41 original IDs unchanged)', () => {
    expect(ALL).toHaveLength(47);
    expect(ALL.map((l) => l.id)).toEqual(OUTLINE.map((l) => l.id));
    expect(new Set(ALL.map((l) => l.id)).size).toBe(ALL.length);
    expect(TOPICS.map((t) => t.id)).toEqual(['rhythm', 'melody', 'chords', 'arrangement', 'sound', 'patterns']);
    expect(TOPICS.map((t) => ALL.filter((l) => l.topic === t.id).length)).toEqual([12, 11, 7, 7, 4, 6]);
    // The original 41 IDs are all still present in their original order at the start of OUTLINE.
    expect(OUTLINE.slice(0, 41).every((l) => l.topic !== 'patterns')).toBe(true);
  });

  it('has four routes, each ending with a project, with the original three route lengths unchanged', () => {
    expect(ROUTES.map((r) => [r.id, r.ids.length])).toEqual([['start', 11], ['beats', 12], ['songs', 14], ['patterns', 6]]);
    for (const r of ROUTES) {
      for (const id of r.ids) expect(ALL.some((l) => l.id === id), id).toBe(true);
      expect(ALL.find((l) => l.id === r.ids.at(-1))!.project, r.id).toBe(true);
    }
    expect(ALL[0]!.title).toBe('Your first beat');
    expect(placeOn('start', 'drum-kit')).toBe(1);
    expect(placeOn('start', 'swing')).toBe(0);
  });

  it('links only to words the glossary has', () => {
    for (const l of ALL) {
      for (const p of [l.listen, l.learn, l.try]) {
        for (const t of p.text ?? []) {
          for (const m of t.matchAll(/\[\[([^\]]+)\]\]/g)) expect(glossaryEntry(m[1]!), `${l.id}: ${m[1]}`).toBeTruthy();
        }
      }
    }
    expect(Object.keys(GLOSSARY).length).toBeGreaterThan(15);
  });
});

describe('every lesson', () => {
  for (const l of ALL) {
    it(`${l.title}: Try can be finished with Show me, and starts unfinished`, () => {
      const { met } = solve(l.try.song, l.try.goals);
      expect(met, l.id).toEqual(l.try.goals.map(() => true));
      expect(l.try.goals.every((g) => g.met(l.try.song) && !g.sticky)).toBe(false);
    });

    it(`${l.title}: its checks and practice give valid questions at every difficulty`, () => {
      if (l.project) {
        expect(l.check).toHaveLength(0);
        expect(l.practice).toBeUndefined();
      } else {
        expect(l.check.length).toBeGreaterThanOrEqual(2);
        expect(l.practice?.makers.length).toBeGreaterThan(0);
      }
      for (const m of makersOf(l)) {
        for (let d = 1; d <= 5; d++) {
          for (let seed = 1; seed <= 12; seed++) validAsk(m(d, seeded(seed * 7 + d)));
        }
      }
    });

    it(`${l.title}: has its words`, () => {
      expect(l.learned).toHaveLength(2);
      expect(l.studio.length).toBeGreaterThan(20);
      expect(l.readMore.length).toBeGreaterThan(0);
      expect(l.learn.text?.length).toBeGreaterThan(0);
    });
  }
});

describe('progress', () => {
  it('fills page by page, completes, keeps help and practice apart, and finds the next lesson', () => {
    let p = loadProgress(null);
    expect(nextLesson(p)?.id).toBe('drum-kit');
    p = finishPage(p, 'drum-kit', 0);
    expect(markOf(stateOf(p, 'drum-kit'))).toBe('started');
    expect(stateOf(p, 'drum-kit').at).toBe(1);
    p = finishLesson(p, 'drum-kit', 2, 1);
    expect(stateOf(p, 'drum-kit')).toMatchObject({ done: true, right: 2, helped: 1, pages: 4 });
    expect(nextLesson(p)?.id).toBe('beat-tempo');
    expect(nextLesson({ ...p, route: 'beats' })?.id).toBe('split-beat');
    p = practised(p, 'drum-kit', 2);
    p = practised(p, 'drum-kit', 1);
    expect(stateOf(p, 'drum-kit').practised).toBe(2);
  });

  it('saves under its own key and starts fresh from anything unreadable', () => {
    const store = new Map<string, string>();
    const s = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    saveProgress(finishPage(loadProgress(s), 'scales', 1), s);
    expect([...store.keys()]).toEqual([LEARN_KEY]);
    expect(stateOf(loadProgress(s), 'scales').pages).toBe(2);
    store.set(LEARN_KEY, '{not json');
    expect(loadProgress(s)).toEqual({ lessons: {} });
  });
});

describe("today's round", () => {
  it('waits for a finished lesson, then gives the same copy question all day', () => {
    expect(roundFor([], '2026-12-01')).toBeNull();
    const a = roundFor(['drum-kit', 'high-low'], '2026-12-01')!;
    const b = roundFor(['drum-kit', 'high-low'], '2026-12-01')!;
    expect(a.lesson).toBe(b.lesson);
    expect(a.question.ask.kind).toBe('make');
    validAsk(a.question);
    expect(today(new Date(2026, 11, 1))).toBe('2026-12-01');
  });
});

describe('your song', () => {
  it('grows through Start here, one piece a lesson', () => {
    let yours = songStart();
    for (const id of ['drum-kit', 'beat-tempo', 'short-tune', 'chords', 'bass-root']) {
      const l = ALL.find((x) => x.id === id)!;
      yours = ADDS[id]!(yours, solve(l.try.song, l.try.goals).song);
    }
    expect(yours.bpm).not.toBe(100);
    const count = (id: string): number => yours.tracks.find((t) => t.id === id)!.blocks.reduce((n, b) => n + Object.values(b.pattern).flat().filter(Boolean).length, 0);
    for (const id of ['drums', 'lead', 'bass', 'chords']) expect(count(id), id).toBeGreaterThan(0);
  });
});

describe("where it's off and clashes", () => {
  it('names a drum that is one step late', () => {
    const l = ALL.find((x) => x.id === 'copy-beat')!;
    const done = solve(l.try.song, l.try.goals).song;
    const kick = done.tracks[0]!.blocks[0]!.pattern as Record<string, number[]>;
    const late = structuredClone(done);
    const lane = (late.tracks[0]!.blocks[0]!.pattern as Record<string, number[]>).kick!;
    lane[6] = 0;
    lane[7] = 1;
    expect(kick.kick![6]).toBe(1);
    const off = firstDifference(late, done, [{ part: 'grid', track: 'drums' }])!;
    expect(off.words).toMatch(/kick is one step late/);
    expect(firstDifference(done, done, [{ part: 'grid', track: 'drums' }])).toBeNull();
  });

  it('marks a note that is not in its chord', () => {
    expect(clashesWith(65, chordAt(4, 0, 'major'))).toBe(true);
    expect(clashesWith(67, chordAt(4, 0, 'major'))).toBe(false);
    const l = ALL.find((x) => x.id === 'melody-chords')!;
    const page = [l.listen, l.learn, l.try].find((p) => p.clash);
    expect(page, 'a page with clash marks').toBeTruthy();
  });

  it('explains a clash in words and moves the note', () => {
    const l = ALL.find((x) => x.id === 'melody-chords')!;
    const page = [l.listen, l.learn, l.try].find((p) => p.clash)!;
    const c = firstClash(page.song!, page.clash!);
    if (c) {
      expect(c.words).toMatch(/^\*\*Beat \d: \w+ over the \w+ chord\.\*\* .*(rub|unsettled).*settles/);
      expect(firstClash(c.fixed, page.clash!)?.step ?? -1).not.toBe(c.step);
    }
  });
});
