/* The Learn course: every lesson on the map of music, by area (docs/redesign/20). */
import { BEATS } from './beats';
import { BUILD } from './build';
import { EXTRAS } from './extras';
import { FOUNDATIONS } from './foundations';
import { OUTLINE } from './outline';
import { PATTERNS } from './patterns';
import { TUNES } from './tunes';
import type { Lesson, Topic, TopicId } from './types';

export const TOPICS: Topic[] = [
  { id: 'rhythm', title: 'Rhythm', ink: 'cobalt' },
  { id: 'melody', title: 'Melody', ink: 'marigold' },
  { id: 'chords', title: 'Bass & chords', ink: 'rose' },
  { id: 'arrangement', title: 'Arrangement', ink: 'violet' },
  { id: 'sound', title: 'Sound', ink: 'sage' },
  { id: 'patterns', title: 'Patterns & Strudel', ink: 'orange' },
];

const BY_ID = new Map([...FOUNDATIONS, ...BUILD, ...EXTRAS, ...BEATS, ...TUNES, ...PATTERNS].map((l) => [l.id, l]));
/** Every lesson, in the map's order. */
export const ALL: Lesson[] = OUTLINE.map((o) => {
  const l = BY_ID.get(o.id);
  if (!l) throw new Error('No lesson pages for ' + o.id);
  return l;
});

export function lessonById(id: string): Lesson | undefined {
  return BY_ID.get(id);
}

export function topicOf(id: TopicId): Topic {
  return TOPICS.find((t) => t.id === id) ?? TOPICS[0]!;
}

/** Words a lesson links to with [[term]]. */
export const GLOSSARY: Record<string, string> = {
  backbeat: 'The snare on beats 2 and 4, answering the kick.',
  bpm: 'Beats per minute: how fast the beat goes. 60 BPM is one beat a second.',
  rest: 'A silence that still takes time; the count goes on through it.',
  bar: 'A group of beats. Most music has four beats a bar.',
  loop: 'Playing back from the start after the last bar, over and over.',
  octave: 'The same note name, higher or lower: eight rows apart in the grid.',
  'half step': 'The smallest step between notes: from one Key chip to the next.',
  'whole step': 'Two half steps: two Key chips along.',
  scale: 'Seven of the twelve notes, in order, that a song uses.',
  'major scale': 'The scale that steps whole, whole, half, whole, whole, whole, half. It sounds bright.',
  'minor scale': 'The major scale with notes 3, 6 and 7 lowered. It sounds darker.',
  step: 'A move to the very next note of the scale.',
  leap: 'A move that skips one or more notes of the scale.',
  chord: 'Notes played together. The common chord stacks every other note of the scale.',
  root: 'The note a chord is built on and named after.',
  'quarter note': 'A note one beat long, in 4/4.',
  'eighth note': 'Half a beat. Two fill a beat.',
  'half note': 'Two beats long.',
  'time signature': 'Two numbers: beats in a bar on top, the note that is one beat underneath.',
  'home note': 'The note a key is named after, where the music sounds at rest.',
  phrase: 'A short musical sentence, often two or four bars.',
  progression: 'Chords in order, often numbered from the home note: I ii iii IV V vi vii°.',
  harmony: 'Notes sounding at the same time.',
  strudel: 'A language for writing music as short text patterns, and the engine Loopbox plays them with.',
  'strudel pattern': 'One line of Strudel code, such as s("kick ~ snare ~"), describing what plays in one cycle.',
  'mini-notation': 'Strudel\'s shorthand inside quotes: ~ is a rest, * repeats, <a b> alternates each bar and @n holds a sound longer.',
  cycle: 'One pass through a pattern; in Loopbox one Strudel cycle is one bar of the song.',
  subgroup: 'Square brackets [ ] group notes together so they share the time of one slot in their parent pattern.',
  'euclidean rhythm': 'Hits spread as evenly as possible over a number of steps, such as bd(3,8) for three kicks in eight steps.',
  transform: 'A function like fast(), slow(), rev() or jux() that takes a pattern and returns a changed pattern.',
  chance: 'A chance that each event plays or drops out, so a loop varies a little every time it plays.',
  alternation: '<a b> picks a on the first cycle, b on the second cycle, and keeps alternating each cycle.',
};

export function glossaryEntry(term: string): string | undefined {
  return GLOSSARY[term.toLowerCase().replace(/s$/, '')] ?? GLOSSARY[term.toLowerCase()];
}
