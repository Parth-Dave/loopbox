/* The shape of the Learn course (docs/redesign/15, 20): areas of music → lessons → pages, with
   routes through them.
   Lessons are data. Every interactive part they show is a Studio part (`Part`), on the lesson's own
   small song, changed with the same core song functions the Studio's commands call. */
import type { Song } from '../../core/song/types';

export type Rng = () => number;

/** The part of music a lesson is about: one area of the map. */
export type TopicId = 'rhythm' | 'melody' | 'chords' | 'arrangement' | 'sound' | 'patterns';
export type RouteId = 'start' | 'beats' | 'songs' | 'patterns';

/** Interactive Strudel pattern editor on a real Block.code in the lesson's song. */
export interface StrudelPartSpec {
  part: 'strudel';
  track: string;
  label?: string;
  tokens?: string[];
  moves?: string[];
}

export type Tool = 'copy' | 'mutate' | 'clear' | 'useChords' | 'up' | 'down' | 'earlier' | 'later';

/** A Studio part shown on a page, working on the page's song. */
export type Part =
  | StrudelPartSpec
  /** The notes editor's step grid for one instrument. `bar` and `bars` pick the steps on screen;
      `strip` adds the chord strip and `faint` the other instruments, as the Studio draws them. */
  | { part: 'grid'; track: string; bar?: number; bars?: number; strip?: boolean; faint?: boolean; fixed?: boolean; fx?: 'loud' | 'roll' }
  /** The song's lanes and blocks. With `pick`, pressing a block shows its grid under the lane. */
  | { part: 'lane'; pick?: boolean }
  /** The Key chips (and the scale switch with `scale`). With `hear`, a chip also plays its note on that instrument. */
  | { part: 'key'; scale?: boolean; hear?: string }
  /** The chord picker. With `fill`, that instrument plays the chords after each change (the Studio's Use my chords). */
  | { part: 'chords'; ideas?: boolean; fill?: string }
  | { part: 'tempo' }
  | { part: 'meter' }
  | { part: 'tools'; track: string; tools: Tool[] }
  /** The Studio's help words for some drums. */
  | { part: 'words'; rows: string[] }
  /** The beat dots, lit while the page's song plays. */
  | { part: 'count' }
  /** A sound control from the Studio's sound editor. */
  | { part: 'sound'; track: string; params: string[] }
  /** Loudness sliders, one per instrument, as the Studio's mixer has them. */
  | { part: 'mix' }
  /** Effect chips for one instrument, on or off, with the amount of the one that is on. */
  | { part: 'effects'; track: string; types: string[] }
  /** A finished track to take apart: the song lane with the Studio's Mute and Solo beside each
      instrument, and (with `swing`) the Studio's Swing slider. */
  | { part: 'apart'; swing?: boolean }
  /** The Studio's Swing slider (More → Swing). */
  | { part: 'swing' }
  /** The sound chips for one instrument, as the Studio's sound picker lists them. */
  | { part: 'sounds'; track: string };

export interface Page {
  title: string;
  /** Short paragraphs. `**word**` is bold; `[[term]]` links to the glossary. */
  text?: string[];
  song?: Song;
  /** Songs to compare, switched with the kit's Segmented ("A", "B"). The first is `song`. */
  examples?: { label: string; song: Song }[];
  parts?: Part[];
  /** The Play button: the song loops (default) or plays once. */
  play?: 'loop' | 'once' | 'none';
  /** A line under the parts, from the page's song (what was just tapped, where the beat is). */
  status?: string;
  /** Marks notes that rub against their chord in this instrument's grid, with "Why does this sound off?". */
  clash?: string;
  /** A clip to copy by ear: its own Play button, while the parts hold the learner's copy. */
  target?: Song;
}

export interface Goal {
  text: string;
  met(song: Song): boolean;
  /** One step toward the goal, for Show me. */
  fix(song: Song): Song;
  /** Stays ticked once met: for goals done one after another ("calm, then ready to dance"). */
  sticky?: boolean;
}

export interface TryPage extends Page {
  song: Song;
  goals: Goal[];
}

export type Ask =
  | { kind: 'choice'; options: string[]; correct: number; view?: 'chips' | 'keys' | 'lane'; keepCase?: boolean }
  | { kind: 'count'; fields: { label: string; correct: number; min: number; max: number }[] }
  | { kind: 'make'; start: Song; parts: Part[]; correct: Song; matches(song: Song): boolean };

export interface Question {
  /** The kind of question, for the practice line ("Which drum?"). */
  kind: string;
  prompt: string;
  text?: string;
  /** What is played. One clip has "Play the clip"; two have a button each (A and B). */
  clips: { label: string; song: Song }[];
  ask: Ask;
  hint: string;
  /** Shown with the answer: one bold line, then one line of why. */
  answer: string;
  why: string;
  /** The hidden clip, drawn in a Studio part when the answer is shown. */
  reveal?: { song: Song; parts: Part[] };
}

/** A question of one kind at a difficulty from 1 to 5. */
export type Maker = (difficulty: number, rng: Rng) => Question;

/** Where a lesson sits on the map, and its name. */
export interface LessonInfo {
  /** Stable: progress is stored under it. */
  id: string;
  /** Its area of the map. */
  topic: TopicId;
  title: string;
  /** A few words under the title on the Learn screen. */
  about: string;
  project?: boolean;
}

export interface Lesson extends LessonInfo {
  listen: Page;
  learn: Page;
  try: TryPage;
  /** Two or three questions on new clips. A project has none: its fourth page is Save. */
  check: Maker[];
  learned: [string, string];
  /** Where the same part is in the Studio. */
  studio: string;
  readMore: string[];
  practice?: { label: string; makers: Maker[] };
}

export interface Topic {
  id: TopicId;
  title: string;
  ink: string;
}

export interface Route {
  id: RouteId;
  title: string;
  about: string;
  /** Its lessons, in order. The last is its project. */
  ids: string[];
}
