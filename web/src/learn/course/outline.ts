/* The map of every lesson (docs/redesign/20): each lesson's id, area, title and line, without its
   pages, in the order the map shows them, plus the routes through it. The Learn screen, the home
   page and the progress record read this; the lessons themselves take their names from here. */
import type { LessonInfo, Route, RouteId } from './types';

export const OUTLINE: LessonInfo[] = [
  // Rhythm
  { id: 'drum-kit', topic: 'rhythm', title: 'Your first beat', about: 'Kick, snare and hi-hat' },
  { id: 'beat-tempo', topic: 'rhythm', title: 'Feel the beat, set the speed', about: 'Slow and heavy, or fast to dance' },
  { id: 'hits-rests', topic: 'rhythm', title: 'Gaps make the groove', about: 'Where you leave silence matters' },
  { id: 'bars-loops', topic: 'rhythm', title: 'Bars and loops', about: 'Count to four, go round again' },
  { id: 'split-beat', topic: 'rhythm', title: 'Faster hats, busier beats', about: 'Eighths and sixteenths' },
  { id: 'accents', topic: 'rhythm', title: 'Loud and soft hits', about: 'Accents make a beat move' },
  { id: 'off-beat', topic: 'rhythm', title: 'Off the beat', about: 'Hits between the counts' },
  { id: 'swing', topic: 'rhythm', title: 'Swing', about: 'The lazy push in lo-fi and hip hop' },
  { id: 'fills', topic: 'rhythm', title: 'Fills and rolls', about: 'Lead into the next part' },
  { id: 'grooves', topic: 'rhythm', title: 'Grooves of a style', about: 'House, trap, lo-fi, side by side' },
  { id: 'time-signatures', topic: 'rhythm', title: 'Counting in three', about: 'Waltzes and 3/4' },
  { id: 'copy-beat', topic: 'rhythm', title: 'Copy a beat by ear', about: 'Hear it, then build it' },
  // Melody
  { id: 'high-low', topic: 'melody', title: 'High and low', about: 'Your first tune' },
  { id: 'five-notes', topic: 'melody', title: 'Five notes that never clash', about: 'A tune that can’t go wrong' },
  { id: 'short-tune', topic: 'melody', title: 'Write a tune', about: 'Steps, jumps and a breath' },
  { id: 'note-names', topic: 'melody', title: 'Note names', about: 'A to G, half and whole steps' },
  { id: 'scales', topic: 'melody', title: 'The notes that fit', about: 'Why some notes sound right' },
  { id: 'major-minor', topic: 'melody', title: 'Happy or sad', about: 'Major and minor' },
  { id: 'keys-home', topic: 'melody', title: 'Coming home', about: 'The note a tune rests on' },
  { id: 'long-notes', topic: 'melody', title: 'Short and long notes', about: 'Held notes sing' },
  { id: 'hooks', topic: 'melody', title: 'Hooks', about: 'The bit you can’t stop humming' },
  { id: 'question-answer', topic: 'melody', title: 'Question and answer', about: 'Phrases that answer back' },
  { id: 'copy-tune', topic: 'melody', title: 'Copy a tune by ear', about: 'Ode to Joy, Twinkle and more' },
  // Bass & chords
  { id: 'chords', topic: 'chords', title: 'Chords', about: 'What goes under a tune' },
  { id: 'bass-root', topic: 'chords', title: 'Add a bass', about: 'The low note that holds it' },
  { id: 'major-minor-chords', topic: 'chords', title: 'Bright and dark chords', about: 'The middle note decides' },
  { id: 'progressions', topic: 'chords', title: 'The four chords', about: 'I V vi IV, in a great many songs' },
  { id: 'melody-chords', topic: 'chords', title: 'Tunes over chords', about: 'Settled notes and tense ones' },
  { id: 'chord-rhythm', topic: 'chords', title: 'Chord rhythm', about: 'Held, stabbed, or changing' },
  { id: 'bass-lines', topic: 'chords', title: 'Bass lines that move', about: 'Octaves, passing notes, slides' },
  // Arrangement
  { id: 'repeat-change', topic: 'arrangement', title: 'Repeat, then change', about: 'Why songs repeat themselves' },
  { id: 'first-song', topic: 'arrangement', title: 'Finish your song', about: 'Project · four bars, all yours', project: true },
  { id: 'intro-outro', topic: 'arrangement', title: 'Intro and outro', about: 'How a song starts and ends' },
  { id: 'build-drop', topic: 'arrangement', title: 'Build-ups and drops', about: 'Risers, a beat of silence, the drop' },
  { id: 'parts-in-out', topic: 'arrangement', title: 'Parts in and out', about: 'Energy by adding and taking away' },
  { id: 'first-track', topic: 'arrangement', title: 'Your first track', about: 'Project · a track in a style', project: true },
  { id: 'verse-chorus', topic: 'arrangement', title: 'Verse and chorus', about: 'Project · a song in two sections', project: true },
  // Sound
  { id: 'shape-sound', topic: 'sound', title: 'Shape a sound', about: 'Bright, soft, short or long' },
  { id: 'hear-effect', topic: 'sound', title: 'Hear an effect', about: 'Echo, muffle, drive and crush' },
  { id: 'balance-mix', topic: 'sound', title: 'Balance the mix', about: 'So every part is heard' },
  { id: 'style-sounds', topic: 'sound', title: 'Sounds for a style', about: 'Swap sounds, change the style' },
  // Patterns & Strudel (added in TASK-022; new IDs only, existing IDs untouched)
  { id: 'strudel-words', topic: 'patterns', title: 'Rhythm in words', about: 'Mini-notation: hits, rests and repeats' },
  { id: 'strudel-groups', topic: 'patterns', title: 'Brackets and holds', about: 'Busy hats and held notes inside a beat' },
  { id: 'strudel-euclid', topic: 'patterns', title: 'Evenly spread', about: 'Euclidean rhythms and struct shapes' },
  { id: 'strudel-shapes', topic: 'patterns', title: 'Fast, reverse, stereo', about: 'Transform a pattern with fast, rev and jux' },
  { id: 'strudel-chance', topic: 'patterns', title: 'Chance and change', about: 'Patterns that change from bar to bar' },
  { id: 'strudel-groove', topic: 'patterns', title: 'Your pattern loop', about: 'Project · a two-bar loop in Strudel', project: true },
];

export const ROUTES: Route[] = [
  {
    id: 'start',
    title: 'Start here',
    about: 'Make a short song from scratch',
    ids: ['drum-kit', 'beat-tempo', 'hits-rests', 'bars-loops', 'high-low', 'five-notes', 'short-tune', 'chords', 'bass-root', 'repeat-change', 'first-song'],
  },
  {
    id: 'beats',
    title: 'Make beats',
    about: 'Grooves, swing, drops: a track in a style',
    ids: ['split-beat', 'accents', 'off-beat', 'swing', 'fills', 'grooves', 'copy-beat', 'style-sounds', 'bass-lines', 'parts-in-out', 'build-drop', 'first-track'],
  },
  {
    id: 'songs',
    title: 'Write songs',
    about: 'Tunes, chords, and a verse and chorus',
    ids: ['note-names', 'scales', 'major-minor', 'keys-home', 'long-notes', 'hooks', 'question-answer', 'copy-tune', 'major-minor-chords', 'progressions', 'melody-chords', 'chord-rhythm', 'intro-outro', 'verse-chorus'],
  },
  {
    id: 'patterns',
    title: 'Patterns & code',
    about: 'Write and shape loops in Strudel notation',
    ids: ['strudel-words', 'strudel-groups', 'strudel-euclid', 'strudel-shapes', 'strudel-chance', 'strudel-groove'],
  },
];

export function info(id: string): LessonInfo {
  const l = OUTLINE.find((x) => x.id === id);
  if (!l) throw new Error('No lesson ' + id);
  return l;
}

export function routeOf(id: RouteId): Route {
  return ROUTES.find((r) => r.id === id) ?? ROUTES[0]!;
}

/** The lessons of a route, in its order. */
export function routeLessons(id: RouteId): LessonInfo[] {
  return routeOf(id).ids.map(info);
}

/** A lesson's place on a route, from 1, or 0 when it is not on it. */
export function placeOn(route: RouteId, id: string): number {
  return routeOf(route).ids.indexOf(id) + 1;
}
