/* New melody and chord lessons (docs/redesign/20): five notes that never clash, short and long
   notes, hooks, copying a tune by ear, and chord rhythm. The tunes everyone knows are public domain. */
import { noteAt, toLane } from '../../core/notes';
import type { NotePattern } from '../../core/patterns';
import { copyBlock, setNoteLength } from '../../core/song/actions';
import type { Song } from '../../core/song/types';
import { ROWS } from '../../core/theory';
import { styleTrack } from './apart';
import { copyTuneOf, countChords, leadSong, tuneShape, whichRepeats } from './ask-pitch';
import { at } from './foundations';
import { barText, beat, blockFor, chordGoal, chordRows, countIn, goal, rootRow, rowsAt, song, T, tune, tuneGoal } from './songs';
import { info } from './outline';
import type { Lesson, Maker, Part } from './types';

const grid = (track: string, o: Partial<Extract<Part, { part: 'grid' }>> = {}): Part => ({ part: 'grid', track, ...o });
const lv = (d: number, a: readonly number[]): number => a[Math.max(0, Math.min(a.length - 1, d - 1))]!;

/** Notes with lengths: [row, step, length in steps]. */
function held(steps: number, notes: [number, number, number?][]): NotePattern {
  return Array.from({ length: ROWS }, (_, r) => toLane(notes.filter((n) => n[0] === r).map(([, step, length]) => ({ step, length })), steps));
}
/** How long the note starting at a step lasts, in steps (1 for a plain note), or 0 for none. */
function lengthAt(s: Song, trackId: string, step: number): number {
  const b = blockFor(s, trackId, 0);
  if (!b || !Array.isArray(b.pattern)) return 0;
  for (const lane of b.pattern) {
    const n = noteAt(lane, step);
    if (n && n.step === step) return n.length ?? 1;
  }
  return 0;
}

/* ---------- Five notes that never clash ---------- */

/** A minor pentatonic loop: drums and a held A in the bass, with the lead on top. Rows 0 and 5 are A. */
function penta(lead: (number | null)[], bpm = 92): Song {
  return song({ key: 9, scale: 'penta', grid: 8, bpm }, [
    { id: T.drums, block: beat(8, { kick: [0, 4], snare: [2, 6], hat: [0, 1, 2, 3, 4, 5, 6, 7] }) },
    { id: T.bass, block: held(8, [[0, 0, 4], [0, 4, 4]]) },
    { id: T.lead, block: tune(8, lead) },
  ]);
}

const fiveNotes: Lesson = {
  ...info('five-notes'),
  listen: {
    title: 'Tap anywhere. Nothing sounds wrong.',
    text: ['The beat and bass loop. Tap squares in the Lead grid while it plays: any row, any order.'],
    song: penta([]),
    parts: [grid(T.lead)],
  },
  learn: {
    title: 'The pentatonic scale',
    text: [
      'This grid only offers five notes. They are spread out so no two of them rub, which is why every tap sounds fine.',
      'That set is the **pentatonic** scale. Blues, rock solos, folk songs and a lot of pop tunes live on it.',
      'The bottom row is the **home note**. Ending a tune there sounds finished.',
    ],
    song: penta([0, 2, 3, 4, 3, 2, 1, 0]),
    parts: [grid(T.lead, { fixed: true })],
  },
  try: {
    title: 'Make up a tune',
    text: ['Anything you like. Play it as you go.'],
    song: penta([]),
    parts: [grid(T.lead)],
    goals: [
      goal('Five notes or more', (s) => [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => rowsAt(s, T.lead, i).length).length >= 5, (s) => tuneGoal('', T.lead, [4, null, 3, 2, 3, null, 1, 0]).fix(s)),
      goal('End on a home note (the bottom row, or the row five up)', (s) => {
        const last = [7, 6, 5, 4, 3, 2, 1, 0].find((i) => rowsAt(s, T.lead, i).length);
        return last !== undefined && rowsAt(s, T.lead, last).every((r) => r === 0 || r === 5);
      }, (s) => tuneGoal('', T.lead, [4, null, 3, 2, 3, null, 1, 0]).fix(s)),
    ],
  },
  check: [at(tuneShape, 2), at(copyTuneOf(1), 2)],
  learned: ['The pentatonic scale has five notes that never clash with each other.', 'Ending on the home note makes a tune sound finished.'],
  studio: 'In the Studio\'s Key panel, pick **Pentatonic** and every notes grid switches to these five notes. It\'s a safe place to write a first tune.',
  readMore: [
    'The black keys of a piano are a pentatonic scale. Play only black keys and it\'s hard to sound bad.',
    'Pentatonic tunes are in folk music all over the world, from Scottish songs to Chinese and West African music. Later, the full seven-note scale adds two notes that bring tension.',
  ],
  practice: { label: 'Up or down?', makers: [tuneShape] },
};

/* ---------- Short and long notes ---------- */

const SHORT = [4, null, 2, null, 3, null, 0, null];
const shortTune = (): Song => leadSong(SHORT, { grid: 8, bpm: 92 });
const longTune = (): Song => song({ grid: 8, bpm: 92 }, [{ id: T.lead, block: held(8, [[4, 0, 2], [2, 2, 2], [3, 4, 2], [0, 6, 2]]) }]);
const shortThenLong = (): Song => song({ grid: 8, bpm: 92 }, [{ id: T.lead, block: held(8, [[4, 0], [2, 1], [3, 2], [4, 3], [0, 4, 4]]) }]);

const shortOrLong: Maker = (d, rng) => {
  const aLong = rng() < 0.5;
  const rows = [lv(d, [4, 4, 3, 2, 2]), 2, 3, 0];
  const s = leadSong([rows[0]!, null, rows[1]!, null, rows[2]!, null, rows[3]!, null], { grid: 8, bpm: 92 });
  const l = song({ grid: 8, bpm: 92 }, [{ id: T.lead, block: held(8, rows.map((r, i) => [r, i * 2, d >= 4 ? (i === 3 ? 2 : 1) : 2] as [number, number, number])) }]);
  return {
    kind: 'Short or long?',
    prompt: d >= 4 ? 'Which clip holds its last note?' : 'Which clip has the long notes?',
    clips: [{ label: 'A', song: aLong ? l : s }, { label: 'B', song: aLong ? s : l }],
    ask: { kind: 'choice', options: ['Clip A', 'Clip B'], correct: aLong ? 0 : 1 },
    hint: 'Same notes in both. Listen to the gaps: does each note stop short, or ring until the next?',
    answer: `Clip ${aLong ? 'A' : 'B'}.`,
    why: 'A held note keeps sounding across more squares. In the grid it\'s one long bar instead of a dot.',
    reveal: { song: l, parts: [grid(T.lead)] },
  };
};

const longNotes: Lesson = {
  ...info('long-notes'),
  listen: {
    title: 'The same four notes, short and long',
    text: ['Switch while it plays. Which one sounds more like singing?'],
    song: shortTune(),
    examples: [
      { label: 'Short', song: shortTune() },
      { label: 'Long', song: longTune() },
      { label: 'Short, then long', song: shortThenLong() },
    ],
    parts: [grid(T.lead, { fixed: true })],
  },
  learn: {
    title: 'How long a note lasts',
    text: [
      'A note has a start and a length. Short notes bounce; long notes sing and give the tune somewhere to rest.',
      'Quick notes followed by one long one is the most common shape in a tune: run, then land.',
      'In the grid, drag the right edge of a note to make it longer.',
    ],
    song: shortThenLong(),
    parts: [grid(T.lead, { fixed: true })],
  },
  try: {
    title: 'Let the tune land',
    text: ['Drag the right edge of a note to hold it. On a phone, press and hold the note, then drag.'],
    song: shortTune(),
    parts: [grid(T.lead)],
    goals: [
      goal('Hold the last note for two squares or more', (s) => lengthAt(s, T.lead, 6) >= 2, (s) => {
        const b = blockFor(s, T.lead, 0);
        return b ? setNoteLength(s, T.lead, b.id, rowsAt(s, T.lead, 6)[0] ?? 0, 6, 2) : s;
      }),
      goal('Hold one other note for two squares or more', (s) => [0, 2, 4].some((i) => lengthAt(s, T.lead, i) >= 2), (s) => {
        const b = blockFor(s, T.lead, 0);
        return b ? setNoteLength(s, T.lead, b.id, rowsAt(s, T.lead, 0)[0] ?? 4, 0, 2) : s;
      }),
    ],
  },
  check: [at(shortOrLong, 1), at(shortOrLong, 4)],
  learned: ['Short notes bounce; long notes sing.', 'Quick notes that land on a long one is the commonest shape a tune has.'],
  studio: 'In the Studio\'s notes grid, drag a note\'s right edge to make it longer. A held note is drawn as one long bar.',
  readMore: [
    'Singers need to breathe, so sung tunes are full of long notes at the ends of lines. Instrumental tunes can be busier.',
    'Each sound also has its own length. A piano note fades by itself; a pad holds until the note ends. Try the same tune on both.',
  ],
  practice: { label: 'Short or long?', makers: [shortOrLong] },
};

/* ---------- Hooks ---------- */

const HOOK = [4, 4, 5, 4, 2, null, 2, null];
const hookSong = (): Song => song({ grid: 8, bpm: 104, prog: [0, 0, 5, 5] }, [
  { id: T.drums, bars: [0, 1, 2, 3].map(() => beat(8, { kick: [0, 4], snare: [2, 6], hat: [0, 2, 4, 6] })) },
  { id: T.lead, bars: [tune(8, HOOK), tune(8, HOOK), tune(8, [5, 5, 6, 5, 4, null, 3, null]), tune(8, [4, 4, 5, 4, 2, 1, 0, null])] },
]);

const hooks: Lesson = {
  ...info('hooks'),
  listen: {
    title: 'An 8-bit tune: solo the lead',
    text: ['Solo the lead and play it twice. By the second time you can probably hum it. That\'s a hook.'],
    song: styleTrack('8-bit-adventure', [0], { bars: 4 }),
    parts: [{ part: 'apart' }],
  },
  learn: {
    title: 'Short, repeated, easy to hum',
    text: [
      'A **hook** is the bit you can\'t get out of your head. It\'s short, it repeats, and its rhythm is easy to clap.',
      'Here bar 1 is the hook. Bar 2 says it again, bar 3 lifts it higher, bar 4 brings it home.',
      'Saying it twice before changing it is what makes it stick.',
    ],
    song: hookSong(),
    parts: [{ part: 'lane' }],
  },
  try: {
    title: 'Write a hook and say it twice',
    text: ['Write a short idea in bar 1. Then press bar 1 and **Copy to next bar**.'],
    song: song({ grid: 8, bpm: 104, bars: 2 }, [
      { id: T.drums, bars: [0, 1].map(() => beat(8, { kick: [0, 4], snare: [2, 6], hat: [0, 2, 4, 6] })) },
      { id: T.lead, bars: [tune(8, []), null] },
    ]),
    parts: [{ part: 'lane', pick: true }, { part: 'tools', track: T.lead, tools: ['copy', 'mutate'] }],
    goals: [
      goal('Bar 1: an idea of three to six notes', (s) => { const n = countIn(s, T.lead, 0); return n >= 3 && n <= 6; }, (s) => tuneGoal('', T.lead, HOOK.slice(0, 5).concat([null, null, null])).fix(s)),
      goal('Bar 2 says it again', (s) => countIn(s, T.lead, 0) >= 3 && barText(s, T.lead, 1) === barText(s, T.lead, 0), (s) => copyBlock(s, T.lead, 0, 1)),
    ],
  },
  check: [at(whichRepeats, 1), at(copyTuneOf(1), 3)],
  learned: ['A hook is short, repeats, and has a rhythm you could clap.', 'Say it twice before changing it.'],
  studio: 'In the Studio, write a bar in a Lead block, then **Copy to next bar**. **Mutate** on the copy makes a near-repeat that keeps the hook but changes a note or two.',
  readMore: [
    'Songwriters say a hook should work when hummed with no words and no chords. If you can whistle it, it\'s a hook.',
    'Hooks are often made of very few notes. The rhythm and the repeat do most of the work.',
  ],
  practice: { label: 'Which repeats?', makers: [whichRepeats] },
};

/* ---------- Copy a tune by ear ---------- */

const ODE = [2, 2, 3, 4, 4, 3, 2, 1];
const TWINKLE = [0, 0, 4, 4, 5, 5, 4, null];
const MARY = [2, 1, 0, 1, 2, 2, 2, null];
const tuneOf = (rows: (number | null)[]): Song => leadSong(rows, { grid: 8, bpm: 100 });

const copyTune: Lesson = {
  ...info('copy-tune'),
  listen: {
    title: 'Ode to Joy, note by note',
    text: ['Play it and follow it in the grid. Then sing it back.'],
    song: tuneOf(ODE),
    parts: [grid(T.lead, { fixed: true })],
  },
  learn: {
    title: 'Find the first note, then follow',
    text: [
      'Find the first note by tapping rows until one matches what you hear.',
      'Then for each next note ask one thing: **same, up or down?** Then: a step, or a jump?',
      'Twinkle Twinkle starts with a jump. Ode to Joy hardly jumps at all.',
    ],
    song: tuneOf(TWINKLE),
    examples: [
      { label: 'Twinkle', song: tuneOf(TWINKLE) },
      { label: 'Ode to Joy', song: tuneOf(ODE) },
    ],
    parts: [grid(T.lead, { fixed: true })],
  },
  try: {
    title: 'Copy Mary Had a Little Lamb',
    text: ['Play the tune as often as you like. It starts on the third row.'],
    song: tuneOf([]),
    target: tuneOf(MARY),
    parts: [grid(T.lead)],
    goals: [
      tuneGoal('All seven notes, then a rest', T.lead, MARY),
    ],
  },
  check: [at(copyTuneOf(1), 3), at(copyTuneOf(1), 4)],
  learned: ['Find the first note, then ask: same, up or down?', 'Most tunes move by steps; a jump is easy to spot.'],
  studio: 'Copying tunes is how most people learn to write them. In the Studio, try a tune you know in a Lead block: the same three questions work.',
  readMore: [
    'Musicians call this "playing by ear". Lots of great players learned this way long before they read music.',
    'If a note is hard to find, sing it, then sing the notes in the grid until one matches. Your voice is a good tuner.',
  ],
  practice: { label: 'Copy the tune', makers: [copyTuneOf(1), copyTuneOf(2)] },
};

/* ---------- Chord rhythm ---------- */

const CPROG = [0, 0, 5, 5];
const CR = (dg: number): number[] => chordRows('pad', 0, 'major', dg).slice(0, 3);
function chordRhythm(kind: 'held' | 'stabs' | 'beats' | 'none', bpm = 120): Song {
  const notes: [number, number, number?][] = [];
  if (kind === 'held') for (const b of [0, 2]) for (const r of CR(CPROG[b]!)) notes.push([r, b * 4, 8]);
  if (kind === 'stabs') for (const b of [0, 1, 2, 3]) for (const r of CR(CPROG[b]!)) notes.push([r, b * 4 + 2, 1]);
  if (kind === 'beats') for (const b of [0, 1, 2, 3]) for (const r of CR(CPROG[b]!)) notes.push([r, b * 4, 2]);
  return song({ bpm, grid: 16, prog: CPROG, guide: true }, [
    { id: T.drums, block: beat(16, { kick: [0, 4, 8, 12], hat: [2, 6, 10, 14] }) },
    { id: T.bass, block: tune(16, [0, null, null, null, null, null, null, null, 5, null, null, null, null, null, null, null].map((r) => (r === null ? null : rootRow(r)))) },
    { id: T.chords, block: held(16, notes) },
  ]);
}

const heldOrStabbed: Maker = (d, rng) => {
  const kinds: ('held' | 'stabs' | 'beats')[] = d <= 2 ? ['held', 'stabs'] : ['held', 'stabs', 'beats'];
  const k = kinds[Math.floor(rng() * kinds.length)]!;
  const clip = chordRhythm(k, lv(d, [110, 116, 120, 124, 126]));
  const words = { held: 'Held', stabs: 'Short stabs off the beat', beats: 'One on each beat' };
  return {
    kind: 'Chord rhythm',
    prompt: 'How are the chords played?',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: kinds.map((x) => words[x]), correct: kinds.indexOf(k) },
    hint: 'Listen past the drums to the chords. Do they ring on, or chop?',
    answer: `${words[k]}.`,
    why: k === 'held' ? 'Held chords ring under everything, like a pad.' : k === 'stabs' ? 'Short chords on the "and"s bounce against the kick.' : 'A chord on each beat marches with the kick.',
    reveal: { song: clip, parts: [grid(T.chords, { strip: true })] },
  };
};

const chordRhythmLesson: Lesson = {
  ...info('chord-rhythm'),
  listen: {
    title: 'A house groove: solo the stabs',
    text: ['Solo the chords. They don\'t ring on: they jab, between the kicks.'],
    song: styleTrack('house', [1], { bars: 4 }),
    parts: [{ part: 'apart' }],
  },
  learn: {
    title: 'The same chords, three rhythms',
    text: [
      'Chords don\'t have to be held. **When** you play them is a rhythm of its own.',
      'Held chords make a calm bed. One on each beat marches. Short **stabs** on the "and"s bounce against the kick.',
      'The chords themselves don\'t change. Only the rhythm does.',
    ],
    song: chordRhythm('held'),
    examples: [
      { label: 'Held', song: chordRhythm('held') },
      { label: 'On the beat', song: chordRhythm('beats') },
      { label: 'Stabs', song: chordRhythm('stabs') },
    ],
    parts: [grid(T.chords, { strip: true, fixed: true })],
  },
  try: {
    title: 'Stab the chords off the beat',
    text: ['Put a whole chord on each "and": the third square of every beat. The dots show which notes belong.'],
    song: chordRhythm('none'),
    parts: [grid(T.chords, { strip: true })],
    goals: [2, 6, 10, 14].map((step, i) => chordGoal(`Beat ${i + 1}, on the "and"`, T.chords, step, CPROG[i]!)),
  },
  check: [at(heldOrStabbed, 1), at(heldOrStabbed, 3), at(countChords, 2)],
  learned: ['When you play the chords is a rhythm of its own.', 'Held chords are calm; stabs on the "and"s bounce.'],
  studio: 'In the Studio, a Chords block\'s **Use my chords** puts one chord on each beat. Move them with **Later** to land them on the "and"s, or pick the **Stab** sound for short chords.',
  readMore: [
    'Piano players in pop often "comp": short chords in a rhythm that answers the drums. House stabs, reggae skanks and funk guitar chops are all the same idea.',
    'Changing chords more often adds energy. Holding one chord for two bars lets the tune do the talking.',
  ],
  practice: { label: 'Chord rhythm', makers: [heldOrStabbed, countChords] },
};

export const TUNES: Lesson[] = [fiveNotes, longNotes, hooks, copyTune, chordRhythmLesson];

