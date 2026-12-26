/* Lessons that take each area further, mostly on Make beats and Write songs (docs/redesign/15, 20). */
import { copyBlock, setKey, setProgression, setScale, useChords } from '../../core/song/actions';
import { chordAt } from '../../core/theory';
import {
  chordChanged, chordSong, copyTuneOf, countChords, endsHome, finishedEnding, homeNoteOf, leadSong, majorMinorChord, majorOrMinor,
  noteFits, questionOrAnswer, sameTuneNewKey, tuneFits, whichRepeats,
} from './ask-pitch';
import { bottomNumber, copyBeatIn, copyHats, drumSong, hatsPerBeat, noteLength, threeOrFour } from './ask-rhythm';
import { at, emptyBars, PROJECT } from './foundations';
import { barText, beat, blockFor, countIn, goal, hitsOf, pcOfRow, pcsAt, rootRow, rowGoal, rowsAt, setHit, song, T, tune, tuneGoal } from './songs';
import { info } from './outline';
import type { Lesson } from './types';
import type { Song } from '../../core/song/types';

const grid = (track: string, o: object = {}) => ({ part: 'grid' as const, track, ...o });
const all16 = Array.from({ length: 16 }, (_, i) => i);
const every = (n: number): number[] => all16.filter((i) => i % n === 0);
const BACK = { kick: [0, 8], snare: [4, 12] };

/* ---------- Rhythm ---------- */

const splitBeat: Lesson = {
  ...info('split-beat'),
  listen: {
    title: 'One hi-hat a beat, then two, then four',
    text: ['The tempo stays the same. Switch between them while it plays.'],
    song: drumSong({ ...BACK, hat: every(4) }, { grid: 16, bpm: 90 }),
    examples: [
      { label: '1 a beat', song: drumSong({ ...BACK, hat: every(4) }, { grid: 16, bpm: 90 }) },
      { label: '2 a beat', song: drumSong({ ...BACK, hat: every(2) }, { grid: 16, bpm: 90 }) },
      { label: '4 a beat', song: drumSong({ ...BACK, hat: every(1) }, { grid: 16, bpm: 90 }) },
    ],
    parts: [grid(T.drums, { fixed: true })],
  },
  learn: {
    title: 'Splitting the beat',
    text: [
      'A [[quarter note]] lasts one beat. Two [[eighth note]]s fill a beat ("1 and 2 and"); four sixteenths fill it ("1 e and a").',
      'A [[half note]] lasts two beats, a whole note four.',
      'The grid\'s step count is how finely a bar is split: at 16 steps each beat has four, and the beat\'s own square is darker.',
    ],
    song: drumSong({ ...BACK, hat: every(2) }, { grid: 16, bpm: 90 }),
    parts: [grid(T.drums), { part: 'count' }],
  },
  try: {
    title: 'Hi-hat on every eighth note',
    text: ['Eighth notes land on each beat and on each "and" between.'],
    song: drumSong(BACK, { grid: 16, bpm: 90 }),
    parts: [grid(T.drums)],
    goals: [
      rowGoal('Hi-hat on every eighth note: eight in the bar', T.drums, 'hat', every(2)),
      goal(
        'Kick and snare as they were',
        (s) => hitsOf(s, T.drums, 'kick').join() === '0,8' && hitsOf(s, T.drums, 'snare').join() === '4,12',
        (s) => rowGoal('', T.drums, 'kick', BACK.kick).fix(rowGoal('', T.drums, 'snare', BACK.snare).fix(s)),
      ),
    ],
  },
  check: [at(hatsPerBeat, 1), at(hatsPerBeat, 2), at(copyHats, 1), at(noteLength, 2)],
  learned: ['A quarter note is one beat; two eighths or four sixteenths fill the same beat.', 'The grid\'s steps in a bar decide how finely the beat is split.'],
  studio: 'Every block in the Studio has **Steps in a bar** under its grid: 16 splits each beat in four. Counts like 12 and 24 split it in three, for a rolling feel.',
  readMore: [
    'Hi-hats on eighth notes are the sound of most rock and pop. Sixteenths give a busier, funkier feel; quarter notes sound open and slow.',
    'Swing, in the Studio\'s tempo panel, pushes every second sixteenth a little late, so straight notes start to bounce.',
  ],
  practice: { label: 'Hats per beat', makers: [hatsPerBeat, copyHats] },
};

/** The lesson's drum song in another time signature: one step per beat, no hits yet. */
export function inMeter(s: Song, beats: number, unit: number): Song {
  return drumSong({}, { bpm: s.bpm, meter: { beats, unit } });
}

const timeSignatures: Lesson = {
  ...info('time-signatures'),
  listen: {
    title: 'Four beats a bar, then three',
    text: ['The same tempo; count along with the dots.'],
    song: drumSong({ kick: [0], snare: [2], hat: [0, 1, 2, 3] }, { bpm: 110, bars: 2 }),
    examples: [
      { label: '4/4', song: drumSong({ kick: [0, 4], snare: [2, 6], hat: [0, 1, 2, 3, 4, 5, 6, 7] }, { bpm: 110, bars: 2 }) },
      { label: '3/4', song: drumSong({ kick: [0, 3], snare: [1, 2, 4, 5], hat: [0, 1, 2, 3, 4, 5] }, { bpm: 110, bars: 2, meter: { beats: 3, unit: 4 } }) },
    ],
    parts: [{ part: 'count' }, grid(T.drums, { bars: 2, fixed: true })],
  },
  learn: {
    title: 'Two numbers',
    text: [
      'A [[time signature]] has two numbers. The top one is the beats in each bar.',
      'The bottom one says which note gets one beat: 4 means the quarter note from the last lesson.',
      '4/4 has four quarter-note beats a bar; 3/4 has three, like a waltz.',
    ],
    song: drumSong({ kick: [0, 3], snare: [1, 2, 4, 5], hat: [0, 1, 2, 3, 4, 5] }, { bpm: 110, bars: 2, meter: { beats: 3, unit: 4 } }),
    parts: [{ part: 'count' }, grid(T.drums, { bars: 2, fixed: true })],
  },
  try: {
    title: 'Make a beat in three',
    text: ['Choose 3/4 first. Here it changes the lesson\'s beat at once; in the Studio it starts a new song.'],
    song: drumSong({}, { bpm: 110 }),
    parts: [{ part: 'meter' }, grid(T.drums)],
    goals: [
      goal('Time signature: 3/4', (s) => (s.meter?.beats ?? 4) === 3 && (s.meter?.unit ?? 4) === 4, (s) => inMeter(s, 3, 4)),
      goal('Kick on beat 1', (s) => (s.meter?.beats ?? 4) === 3 && hitsOf(s, T.drums, 'kick').join() === '0', (s) => ((s.meter?.beats ?? 4) === 3 ? rowGoal('', T.drums, 'kick', [0]).fix(s) : inMeter(s, 3, 4))),
      goal('Snare on beats 2 and 3', (s) => (s.meter?.beats ?? 4) === 3 && hitsOf(s, T.drums, 'snare').join() === '1,2', (s) => ((s.meter?.beats ?? 4) === 3 ? rowGoal('', T.drums, 'snare', [1, 2]).fix(s) : inMeter(s, 3, 4))),
    ],
  },
  check: [at(threeOrFour, 1), at(threeOrFour, 2), at(bottomNumber, 1)],
  learned: ['The top number is the beats in each bar; the bottom one names the note that is one beat.', '4/4 has four quarter-note beats a bar; 3/4 has three.'],
  studio: 'In the Studio, press the song\'s name, then **Time signature**, for the same choices. A song keeps its time signature, so choosing another starts a new song in it.',
  readMore: [
    '6/8 has six eighth-note beats a bar, usually felt as two groups of three: ONE two three FOUR five six. It sounds rolling, like a jig or a slow soul ballad.',
    'Odd time signatures such as 5/4 and 7/8 have a limp that some music uses on purpose. Count them in small groups: 3 + 2, or 2 + 2 + 3.',
  ],
  practice: { label: '3 or 4 beats?', makers: [threeOrFour, copyBeatIn({ beats: 3, unit: 4 })] },
};

/* ---------- Melody ---------- */

const TUNE = [0, 2, 4, 2, 1, 2, 0, null];

const majorMinor: Lesson = {
  ...info('major-minor'),
  listen: {
    title: 'The same tune, major then minor',
    text: ['Only the scale changes.'],
    song: leadSong(TUNE, { scale: 'major' }),
    examples: [
      { label: 'C major', song: leadSong(TUNE, { scale: 'major' }) },
      { label: 'C minor', song: leadSong(TUNE, { scale: 'minor' }) },
    ],
    parts: [grid(T.lead, { fixed: true })],
  },
  learn: {
    title: 'Brighter and darker',
    text: ['The [[minor scale]] lowers notes 3, 6 and 7 of the major scale.', 'Minor often sounds darker, major brighter.', 'Both keep the same home note.'],
    song: leadSong(TUNE, { scale: 'major' }),
    parts: [{ part: 'key', scale: true }, grid(T.lead)],
  },
  try: {
    title: 'Which suits a sad song?',
    text: ['Switch the scale under the tune and listen to both. There is no wrong answer: keep the one that sounds sad to you.'],
    song: leadSong(TUNE, { scale: 'major' }),
    parts: [{ part: 'key', scale: true }, grid(T.lead)],
    goals: [
      { ...goal('Hear it in Major', (s) => s.scale === 'major', (s) => setScale(s, 'major')), sticky: true },
      { ...goal('Hear it in Minor', (s) => s.scale === 'minor', (s) => setScale(s, 'minor')), sticky: true },
    ],
  },
  check: [at(majorOrMinor, 1), at(majorOrMinor, 2), at(majorOrMinor, 3)],
  learned: ['The minor scale lowers notes 3, 6 and 7 of the major scale.', 'Minor often sounds darker, major brighter; both share the home note.'],
  studio: 'The **Scale** switch in the Studio\'s Key panel changes every instrument at once. A new song starts in A minor.',
  readMore: [
    '"Sad" and "happy" are rough guides. Plenty of dance music is in minor keys and sounds anything but sad; minor can sound serious, tense or cool.',
    'The Key panel also has Pentatonic (five notes, hard to play a wrong one) and Dorian (minor with a brighter sixth).',
  ],
  practice: { label: 'Major or minor?', makers: [majorOrMinor] },
};

const ENDS_AWAY = [0, 2, 4, 5, 4, 2, 1, null];

const keysHome: Lesson = {
  ...info('keys-home'),
  listen: {
    title: 'Ending at home, and stopping one note early',
    text: ['Which one sounds finished?'],
    song: leadSong([0, 2, 4, 5, 4, 2, 1, 0]),
    examples: [
      { label: 'Ends at home', song: leadSong([0, 2, 4, 5, 4, 2, 1, 0]) },
      { label: 'Stops early', song: leadSong(ENDS_AWAY) },
    ],
    parts: [grid(T.lead, { fixed: true })],
  },
  learn: {
    title: 'A key is a home note and a scale',
    text: [
      'A **key** is a home note plus a scale: C major, A minor.',
      'The [[home note]] is where the music sounds at rest. It is the darker row of the grid.',
      'Changing the key moves every note up or down by the same amount; the tune keeps its shape.',
    ],
    song: leadSong([0, 2, 4, 5, 4, 2, 1, 0]),
    parts: [{ part: 'key' }, grid(T.lead)],
  },
  try: {
    title: 'Move the tune to G, then end it at home',
    song: leadSong(ENDS_AWAY),
    parts: [{ part: 'key' }, grid(T.lead)],
    goals: [
      goal('Key: G', (s) => s.key === 7, (s) => setKey(s, 7)),
      goal('The last note is on a home row', (s) => lastRow(s) === 0 || lastRow(s) === 7, (s) => setHit(s, T.lead, 0, 7, true)),
    ],
  },
  check: [at(finishedEnding, 1), at(sameTuneNewKey, 1), at(homeNoteOf, 1)],
  learned: ['A key is a home note plus a scale; the music sounds at rest on the home note.', 'Changing the key moves every note by the same amount.'],
  studio: 'The Key chips in the Studio move the whole song to a new key at once, and every grid\'s darker rows follow the home note.',
  readMore: [
    'Singers often move a song to a new key so it sits well in their voice. The tune stays the same; it is just higher or lower.',
    'Endings that stop just short of home, on the note above or below, are a way to keep the listener waiting.',
  ],
  practice: { label: 'Finished or not?', makers: [finishedEnding, homeNoteOf, sameTuneNewKey] },
};

/** The row of the last note in bar 1 of the lead. */
function lastRow(s: Song, bar = 0): number | undefined {
  const b = blockFor(s, T.lead, bar);
  if (!b) return undefined;
  for (let i = s.stepsPerBar - 1; i >= 0; i--) {
    const r = rowsAt(s, T.lead, i, bar);
    if (r.length) return r[0];
  }
  return undefined;
}

const QUESTION = [2, 3, 4, 4];
const qaSong = (second: (number | null)[]): Song => song({ bpm: 96, bars: 2 }, [{ id: T.lead, bars: [tune(4, QUESTION), tune(4, second)] }]);

const questionAnswer: Lesson = {
  ...info('question-answer'),
  listen: {
    title: 'A question, then an answer',
    text: ['Bar 1 ends away from home. Bar 2 starts the same way and ends at home.'],
    song: qaSong([2, 3, 1, 0]),
    parts: [{ part: 'lane', pick: true }],
  },
  learn: {
    title: 'Phrases',
    text: [
      'Tunes come in [[phrase]]s, like sentences.',
      'Ending away from home sounds like a question; ending on the home note sounds like an answer.',
      'Repeating an idea makes a tune easy to remember.',
    ],
    song: qaSong([2, 3, 1, 0]),
    parts: [{ part: 'lane', pick: true }],
  },
  try: {
    title: 'Make bar 2 an answer',
    text: ['Press bar 2 and change its last note so it lands on a home row. There are several right answers.'],
    song: qaSong([2, 3, 4, 1]),
    parts: [{ part: 'lane', pick: true }],
    goals: [
      goal('Bar 2 ends on a home row', (s) => lastRow(s, 1) === 0 || lastRow(s, 1) === 7, (s) => setHit(s, T.lead, 0, 3, true, 1)),
      goal('Bar 1 still asks: it ends away from home', (s) => lastRow(s, 0) !== undefined && lastRow(s, 0) !== 0 && lastRow(s, 0) !== 7, (s) => setHit(s, T.lead, 4, 3, true, 0)),
    ],
  },
  check: [at(questionOrAnswer, 1), at(questionOrAnswer, 2), at(whichRepeats, 1)],
  learned: ['Tunes come in phrases; ending away from home asks, ending at home answers.', 'Repeating an idea makes a tune easy to remember.'],
  studio: 'In the Studio, put a tune in a Lead block, copy it to the next bar, then change the end of the copy: a question and its answer.',
  readMore: [
    'Many songs are built from pairs of phrases: a question, then an answer that repeats its start. Count the bars of a chorus you like and listen for it.',
    'The answer does not have to land on the very home note. Ending on another note of the home chord also sounds settled, just less final.',
  ],
  practice: { label: 'Question or answer?', makers: [questionOrAnswer, copyTuneOf(2)] },
};

/* ---------- Bass & chords ---------- */

const adjacent = (p: number[], a: number, b: number): boolean => p.some((x, i) => i > 0 && ((p[i - 1] === a && x === b) || (p[i - 1] === b && x === a)));

const majorMinorChords: Lesson = {
  ...info('major-minor-chords'),
  listen: {
    title: 'C, then Am, then F, then Dm',
    text: ['Bright, dark, bright, dark.'],
    song: chordSong([0, 5, 3, 1], { bpm: 70 }),
    parts: [grid(T.chords, { strip: true, fixed: true })],
  },
  learn: {
    title: 'Bright and dark chords',
    text: [
      'A major chord sounds bright, a minor chord darker; the chord picker writes minor with a small m.',
      'In a major key, chords on notes 1, 4 and 5 are major; on 2, 3 and 6 they are minor.',
    ],
    song: chordSong([0, 5, 3, 1], { bpm: 70 }),
    parts: [{ part: 'chords', fill: T.chords }, grid(T.chords, { strip: true, fixed: true })],
  },
  try: {
    title: 'Put a major and a minor chord side by side',
    text: ['Pick a beat, then a chord. The Chords instrument plays what you pick.'],
    song: chordSong([0, 0, 0, 0], { bpm: 70 }),
    parts: [{ part: 'chords', fill: T.chords }, grid(T.chords, { strip: true, fixed: true })],
    goals: [
      goal('C and Am next to each other', (s) => adjacent(s.prog, 0, 5), (s) => setProgression(s, [0, 5, s.prog[2]!, s.prog[3]!])),
      goal('F and Dm next to each other', (s) => adjacent(s.prog, 3, 1), (s) => setProgression(s, [s.prog[0]!, s.prog[1]!, 3, 1])),
    ],
  },
  check: [at(majorMinorChord, 1), at(majorMinorChord, 2), at(majorMinorChord, 3)],
  learned: ['A major chord sounds bright; a minor chord, written with a small m, sounds darker.', 'In a major key, chords 1, 4 and 5 are major and 2, 3 and 6 are minor.'],
  studio: 'The Studio\'s Chords panel shows the seven chords of your key with their numbers. Minor ones have a small m.',
  readMore: [
    'The difference is the middle note. Lower it by a half step and C major (C E G) becomes C minor (C Eb G).',
    'Chord 7 in a major key is diminished (vii°): two small gaps stacked, tense and unstable. It is used mostly on the way to I.',
  ],
  practice: { label: 'Major or minor chord?', makers: [majorMinorChord] },
};

const I_V_VI_IV = [0, 4, 5, 3];

const progressions: Lesson = {
  ...info('progressions'),
  listen: {
    title: 'C, G, Am, F',
    text: ['Four chords, one on each beat, under the Studio\'s chord strip.'],
    song: chordSong(I_V_VI_IV, { bass: I_V_VI_IV.map(rootRow), drums: true, bpm: 84 }),
    parts: [grid(T.chords, { strip: true, faint: true, fixed: true })],
  },
  learn: {
    title: 'Chords in order',
    text: [
      'A [[progression]] is chords in order. In a key the chords are numbered from the home note: I ii iii IV V vi vii°.',
      'Capitals are major, small letters minor. I is home and V pulls back to it.',
      'I V vi IV is in a great many songs.',
    ],
    song: chordSong(I_V_VI_IV, { bass: I_V_VI_IV.map(rootRow), bpm: 84 }),
    parts: [{ part: 'chords', ideas: true, fill: T.chords }, grid(T.chords, { strip: true, fixed: true })],
  },
  try: {
    title: 'Make I V vi IV',
    text: ['Pick a beat, then a chord, or find it among the progression ideas.'],
    song: chordSong([0, 0, 0, 0], { bpm: 84 }),
    parts: [{ part: 'chords', ideas: true, fill: T.chords }, grid(T.chords, { strip: true, fixed: true })],
    goals: I_V_VI_IV.map((dg, i) => {
      const c = chordAt(dg, 0, 'major');
      return goal(`Beat ${i + 1}: ${c.roman} (${c.name})`, (s) => s.prog[i] === dg, (s) => setProgression(s, s.prog.map((x, j) => (j === i ? dg : x))));
    }),
  },
  check: [at(countChords, 1), at(endsHome, 1), at(chordChanged, 1)],
  learned: ['A progression is chords in order, numbered from the home note: I ii iii IV V vi vii°.', 'I is home and V pulls back to it; I V vi IV is in a great many songs.'],
  studio: 'The Studio\'s Chords panel has the same beat boxes and **Try a progression** ideas. Every instrument that plays chords follows them.',
  readMore: [
    'Because the numbers count from the home note, I V vi IV works in any key: in G major it is G, D, Em, C.',
    'Other progressions to try: vi IV I V (the same four chords, starting sad), I IV V IV (rock and roll), and ii V I (jazz).',
  ],
  practice: { label: 'Count the chords', makers: [countChords, chordChanged, endsHome] },
};

const SETTLED = [4, 6, 5, 3];
const CLASHING = [4, 3, 5, 6];

const melodyChords: Lesson = {
  ...info('melody-chords'),
  listen: {
    title: 'Two tunes over the same chords',
    text: ['One settles on every beat. The other has notes that clash.'],
    song: chordSong(I_V_VI_IV, { lead: SETTLED, bass: I_V_VI_IV.map(rootRow) }),
    examples: [
      { label: 'Settled', song: chordSong(I_V_VI_IV, { lead: SETTLED, bass: I_V_VI_IV.map(rootRow) }) },
      { label: 'Clashing', song: chordSong(I_V_VI_IV, { lead: CLASHING, bass: I_V_VI_IV.map(rootRow) }) },
    ],
    parts: [grid(T.lead, { strip: true, faint: true, fixed: true })],
  },
  learn: {
    title: 'Harmony',
    text: [
      '[[Harmony]] is notes sounding at the same time.',
      'A tune note that belongs to the chord under it sounds settled; another note adds tension that wants to move on.',
      'The Studio marks the chord\'s notes with a dot on each beat.',
    ],
    song: chordSong(I_V_VI_IV, { lead: SETTLED, bass: I_V_VI_IV.map(rootRow) }),
    parts: [grid(T.lead, { strip: true, faint: true })],
  },
  try: {
    title: 'Move two notes onto the chord',
    text: ['The striped notes rub against the chord under them. Press **Why does this sound off?**, then move each onto a dot.'],
    song: chordSong(I_V_VI_IV, { lead: CLASHING, bass: I_V_VI_IV.map(rootRow) }),
    clash: T.lead,
    parts: [grid(T.lead, { strip: true, faint: true })],
    goals: [
      fitsGoal('Beat 2 fits its chord (G)', 1, 4),
      fitsGoal('Beat 4 fits its chord (F)', 3, 3),
      goal('Every beat still has a note', (s) => [0, 1, 2, 3].every((i) => rowsAt(s, T.lead, i).length > 0), (s) => setHit(s, T.lead, 4, [0, 1, 2, 3].find((i) => !rowsAt(s, T.lead, i).length) ?? 0, true)),
    ],
  },
  check: [at(tuneFits, 1), at(noteFits, 1)],
  learned: ['Harmony is notes sounding together.', 'A tune note in the chord under it sounds settled; others add tension. The dots show which fit.'],
  studio: 'Turn on **Show notes that fit the chords** in the Studio\'s Key panel and every notes grid shows these dots.',
  readMore: [
    'Tension is not a mistake. A note off the chord that moves onto a chord note on the next beat sounds like a sigh resolving, and many good tunes do it on purpose.',
    'The most settled notes are the chord\'s root and fifth; the third is settled but colourful.',
  ],
  practice: { label: 'Fits or clashes?', makers: [tuneFits, noteFits] },
};

/** The lead note on beat `i` is one of that beat's chord notes. Show me moves it to the root. */
function fitsGoal(text: string, i: number, degree: number) {
  return goal(
    text,
    (s) => {
      const have = pcsAt(s, T.lead, i);
      return have.length > 0 && have.every((p) => chordAt(s.prog[i]!, s.key, s.scale).pcs.includes(p));
    },
    (s) => {
      const fits = chordAt(s.prog[i]!, s.key, s.scale).pcs;
      const wrong = rowsAt(s, T.lead, i).find((r) => !fits.includes(pcOfRow(s, T.lead, r)));
      return wrong !== undefined ? setHit(s, T.lead, wrong, i, false) : setHit(s, T.lead, rootRow(degree), i, true);
    },
  );
}

/* ---------- Project: verse and chorus ---------- */

function verseChorusStart(): Song {
  const drums = beat(4, { kick: [0, 2], snare: [1, 3], hat: [0, 1, 2, 3] });
  const s = song({ bpm: 104, prog: [0, 0, 5, 5], guide: true, bars: 8, title: 'Verse and chorus' }, emptyBars(8, { drums: [drums, drums, drums, drums] }));
  return { ...s, sections: [{ start: 0, bars: 4, name: 'Verse' }, { start: 4, bars: 4, name: 'Chorus' }] };
}

/** How many instruments play in bars `from` to `to` (not counting empty blocks). */
function partsIn(s: Song, from: number, to: number): number {
  return s.tracks.filter((t) => Array.from({ length: to - from }, (_, i) => from + i).some((b) => countIn(s, t.id, b) > 0)).length;
}

function highest(s: Song, from: number, to: number): number {
  let top = -1;
  for (let b = from; b < to; b++) for (let i = 0; i < s.stepsPerBar; i++) for (const r of rowsAt(s, T.lead, i, b)) top = Math.max(top, r);
  return top;
}

const leadNotes = (s: Song, from: number, to: number): number => Array.from({ length: to - from }, (_, i) => countIn(s, T.lead, from + i)).reduce((a, b) => a + b, 0);

const verseChorus: Lesson = {
  ...info('verse-chorus'),
  listen: {
    title: 'A verse, then a fuller chorus',
    text: ['Bars 1 to 4 are the verse, bars 5 to 8 the chorus. The chorus adds parts and its tune climbs higher.'],
    song: verseChorusExample(),
    parts: [{ part: 'lane', pick: true }],
  },
  learn: {
    title: 'Two sections, one song',
    text: [
      'A **verse** tells the story; the **chorus** is the part everyone remembers, so it is fuller and often higher.',
      'A drum fill in the last bar of the verse tells the listener the chorus is coming.',
      'The verse and the chorus share the song\'s chords, so they belong together.',
    ],
    song: verseChorusExample(),
    parts: [{ part: 'lane' }],
  },
  try: {
    title: 'Make a verse and a chorus',
    text: ['Bars 1 to 4 are the verse and 5 to 8 the chorus. Press a block to open its grid, and Copy to next bar to repeat it.'],
    song: verseChorusStart(),
    parts: [{ part: 'lane', pick: true }, { part: 'tools', track: T.drums, tools: ['copy', 'clear'] }, { part: 'chords', ideas: true }],
    goals: [
      PROJECT.twoChords,
      goal('Verse: a fill in its last bar (bar 4)', (s) => !!blockFor(s, T.drums, 3) && countIn(s, T.drums, 3) > 0 && barText(s, T.drums, 3) !== barText(s, T.drums, 0), (s) => setHit(s, T.drums, 'snare', 2, !hitsOf(s, T.drums, 'snare', 3).includes(2), 3)),
      goal('Chorus: more instruments than the verse', (s) => partsIn(s, 4, 8) > partsIn(s, 0, 4), (s) => fillChorus(s)),
      goal('A tune in the verse and in the chorus', (s) => leadNotes(s, 0, 4) >= 3 && leadNotes(s, 4, 8) >= 3, (s) => (leadNotes(s, 0, 4) < 3 ? tuneGoal('', T.lead, [2, 1, 0]).fix(s) : copyBlock(s, T.lead, 0, 4))),
      goal('The chorus tune goes higher than the verse', (s) => highest(s, 4, 8) > highest(s, 0, 4) && highest(s, 0, 4) >= 0, (s) => setHit(s, T.lead, Math.min(7, Math.max(0, highest(s, 0, 4)) + 2), 0, true, 4)),
    ],
  },
  check: [],
  learned: ['A verse and a chorus are two sections of one song; the chorus is fuller and often higher.', 'A fill at the end of the verse tells the listener the chorus is coming.'],
  studio: 'In the Studio, press a bar number and **Name a section from here** to name a run of bars, like Verse and Chorus. Your saved copy is in **My songs** with its sections.',
  readMore: [
    'A common shape is verse, chorus, verse, chorus, a bridge (something new), then the chorus twice. You now have the two parts most songs are made of.',
    'Another way to lift a chorus is to change the chords. In the Studio the chords belong to the whole song, so here the chorus grows with more instruments and a higher tune.',
  ],
};

function verseChorusExample(): Song {
  const drums = beat(4, { kick: [0, 2], snare: [1, 3], hat: [0, 1, 2, 3] });
  const fill = beat(4, { kick: [0], snare: [1, 2, 3], hat: [0, 1, 2, 3] });
  const pad = tune(4, [[0, 2, 4], [0, 2, 4], [0, 2, 5], [0, 2, 5]]);
  const bass = tune(4, [0, 0, 5, 5]);
  const verse = [tune(4, [2, 1, 0, null]), tune(4, [2, 1, 2, null]), tune(4, [2, 1, 0, null]), tune(4, [1, 0, null, null])];
  const chorus = [tune(4, [4, 5, 4, 2]), tune(4, [4, 5, 7, null]), tune(4, [4, 5, 4, 2]), tune(4, [2, 1, 0, null])];
  const s = song({ bpm: 104, prog: [0, 0, 5, 5], guide: true, bars: 8, title: 'Verse and chorus' }, [
    { id: T.drums, bars: [drums, drums, drums, fill, drums, drums, drums, drums] },
    { id: T.bass, bars: [null, null, null, null, bass, bass, bass, bass] },
    { id: T.chords, bars: [pad, pad, pad, pad, pad, pad, pad, pad] },
    { id: T.lead, bars: [...verse, ...chorus] },
  ]);
  return { ...s, sections: [{ start: 0, bars: 4, name: 'Verse' }, { start: 4, bars: 4, name: 'Chorus' }] };
}

const playsIn = (s: Song, id: string, from: number, to: number): boolean => Array.from({ length: to - from }, (_, i) => from + i).some((b) => countIn(s, id, b) > 0);

/** Show me for "more instruments in the chorus": bring in what the verse has, then a bass on the
    roots, then the chords. */
function fillChorus(s: Song): Song {
  for (const id of [T.drums, T.lead]) {
    if (playsIn(s, id, 0, 4) && !playsIn(s, id, 4, 8)) return copyBlock(s, id, [0, 1, 2, 3].find((b) => countIn(s, id, b) > 0)!, 4);
  }
  if (!playsIn(s, T.bass, 4, 8)) return [0, 1, 2, 3].reduce((x, i) => setHit(x, T.bass, rootRow(x.prog[i]!), i, true, 4), s);
  const pad = blockFor(s, T.chords, 4);
  return pad && !playsIn(s, T.chords, 4, 8) ? useChords(s, T.chords, pad.id) : s;
}

export const BUILD: Lesson[] = [splitBeat, timeSignatures, majorMinor, keysHome, questionAnswer, majorMinorChords, progressions, melodyChords, verseChorus];
