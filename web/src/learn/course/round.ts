/* Today's round (docs/redesign/20, section 6): one copy-by-ear question a day, from a lesson the
   learner has finished. No streak, no count: missing a day changes nothing. */
import { copyTuneOf } from './ask-pitch';
import { copyBeatIn, copyHats, copyKick } from './ask-rhythm';
import { at } from './foundations';
import { seeded } from './songs';
import type { Maker, Question } from './types';

const BEAT = copyBeatIn({ beats: 4, unit: 4 });

/** The copy question each lesson brings back, at the level the lesson ended on. */
export const ROUND: Record<string, Maker> = {
  'drum-kit': at(BEAT, 1),
  'hits-rests': at(copyKick, 3),
  'bars-loops': at(BEAT, 3),
  'split-beat': at(copyHats, 2),
  'off-beat': at(copyHats, 3),
  grooves: at(BEAT, 3),
  'copy-beat': at(BEAT, 4),
  'high-low': at(copyTuneOf(1), 1),
  'five-notes': at(copyTuneOf(1), 2),
  'short-tune': at(copyTuneOf(1), 2),
  hooks: at(copyTuneOf(1), 3),
  'copy-tune': at(copyTuneOf(1), 4),
  'question-answer': at(copyTuneOf(2), 5),
};

/** A number from a day, so the same day gives the same question. */
function dayNumber(day: string): number {
  let h = 7;
  for (const c of day) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

/** Today's question, from the finished lessons that have one; null before any is finished. */
export function roundFor(finished: string[], day: string): { lesson: string; question: Question } | null {
  const ids = finished.filter((id) => ROUND[id]);
  if (!ids.length) return null;
  const rng = seeded(dayNumber(day));
  const lesson = ids[Math.floor(rng() * ids.length) % ids.length]!;
  return { lesson, question: ROUND[lesson]!(1, rng) };
}
