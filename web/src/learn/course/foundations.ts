/* The first lessons: most of Start here (docs/redesign/15, 18, 20). */
import { copyBlock, setKey, setProgression, setScale, setTempo } from '../../core/song/actions';
import type { Pattern } from '../../core/patterns';
import type { Song } from '../../core/song/types';
import { chordAt } from '../../core/theory';
import {
  bassFollows, buildChord, chordSong, copyTuneOf, halfOrWhole, halfStepAbove, higherNote, leadSong, oneOrChord, sameOrOctave,
  stepBetween, stepsOrLeaps, tuneShape, whichScale, wrongBass,
} from './ask-pitch';
import {
  basic, copyBeatIn, copyKick, countBars, countBeats, countKicks, drumBars, drumSong, fasterClip, matchTempo, timesPlayed,
  whichBar, whichDrum, whichPlaysOn,
} from './ask-rhythm';
import {
  barText, beat, blockFor, chordGoal, chordRows, countIn, goal, hitsOf, pcsAt, rootRow, rowGoal, rowsAt, setHit, song, T, tune, tuneGoal,
} from './songs';
import type { PartSpec } from './songs';
import { info } from './outline';
import type { Lesson, Maker } from './types';

/** A maker held at one difficulty, for a lesson's check. */
export const at = (m: Maker, level: number): Maker => (_d, rng) => m(level, rng);

const grid = (track: string, o: object = {}) => ({ part: 'grid' as const, track, ...o });

/* ---------- Rhythm ---------- */

const drumKit: Lesson = {
  ...info('drum-kit'),
  listen: {
    title: 'Tap a square to hear each drum',
    text: ['A drum kit has lots of drums, but most beats you know are built from three.'],
    song: drumSong({}),
    parts: [grid(T.drums), { part: 'words', rows: ['kick', 'snare', 'hat'] }],
    play: 'none',
    status: 'Tap a square in the Hat, Snare and Kick rows.',
  },
  learn: {
    title: 'Each drum has a job',
    text: [
      'The **hi-hat** (Hat in the grid) ticks on every beat and keeps time.',
      'The **snare** cracks back on 2 and 4. That\'s the [[backbeat]], the part people clap along to.',
      'The **kick** is the low thump. It lands on 1 and 3, where you\'d stamp your foot.',
    ],
    song: drumSong(basic()),
    parts: [grid(T.drums), { part: 'count' }],
  },
  try: {
    title: 'Build the basic beat',
    song: drumSong({}),
    parts: [grid(T.drums)],
    goals: [
      rowGoal('Hi-hat on every beat', T.drums, 'hat', [0, 1, 2, 3]),
      rowGoal('Snare on beats 2 and 4', T.drums, 'snare', [1, 3]),
      rowGoal('Kick on beats 1 and 3', T.drums, 'kick', [0, 2]),
    ],
  },
  check: [at(whichDrum, 1), at(whichDrum, 2), at(whichPlaysOn, 1)],
  learned: ['You can build the beat under most pop songs.', 'Hi-hat on every beat, snare on 2 and 4, kick on 1 and 3.'],
  studio: 'The grid you used is the Studio\'s drum grid. In a song, press a **Drums** block and the same rows are there, with more drums under **+ Drum row**. The small squares between beats come in Faster hats, busier beats.',
  readMore: [
    'A drum kit is a set of drums and cymbals played by one person. Pop, rock, hip hop and dance music mostly rest on three of them: the kick drum (played with a foot pedal), the snare drum and the hi-hat (two small cymbals that clamp together).',
    'The kick and snare trade places: low, high, low, high. The hi-hat keeps a steady tick over the top so the gaps between them stay even. Change any one of the three and the whole feel changes.',
  ],
  practice: { label: 'Which drum?', makers: [whichDrum, whichPlaysOn] },
};

const beatTempo: Lesson = {
  ...info('beat-tempo'),
  listen: {
    title: 'Count along: 1, 2, 3, 4',
    text: ['Play it and count out loud with the dots. Tap your foot if you like.'],
    song: drumSong(basic(), { bpm: 100 }),
    parts: [{ part: 'count' }, grid(T.drums)],
  },
  learn: {
    title: 'The beat, and how fast it goes',
    text: [
      'The **beat** is the steady pulse you tap your foot to.',
      '**Tempo** is how fast it goes, in beats per minute ([[BPM]]). 60 BPM is one beat a second.',
      'Same pattern, faster tempo: it feels more urgent. Slower, and it feels heavy or calm.',
    ],
    song: drumSong(basic(), { bpm: 100 }),
    parts: [{ part: 'tempo' }, grid(T.drums, { fixed: true })],
  },
  try: {
    title: 'Make the same beat calm, then ready to dance',
    text: ['The pattern stays the same. Only the speed changes.'],
    song: drumSong(basic(), { bpm: 110 }),
    parts: [{ part: 'tempo' }, grid(T.drums, { fixed: true })],
    goals: [
      { ...goal('Calm: 90 BPM or slower', (s) => s.bpm <= 90, (s) => setTempo(s, 85)), sticky: true },
      { ...goal('Ready to dance: 120 BPM or faster', (s) => s.bpm >= 120, (s) => setTempo(s, 124)), sticky: true },
    ],
  },
  check: [at(fasterClip, 1), at(countBeats, 1), at(matchTempo, 1)],
  learned: ['The beat is the pulse you tap your foot to; tempo is how fast it goes.', 'The same beat can feel calm or ready to dance just by its speed.'],
  studio: 'The same Tempo slider and presets open from the **BPM** chip at the top of the Studio. Tempo sets the speed of the whole song, every instrument at once.',
  readMore: [
    'Most songs sit between 70 and 140 BPM. Ballads are often 60 to 80, hip hop around 85 to 100, pop around 100 to 125 and dance music 120 to 130. Drum and bass doubles up to around 170.',
    'You can find the tempo of any song by tapping along for fifteen seconds and multiplying the taps by four.',
  ],
  practice: { label: 'Faster or slower?', makers: [fasterClip, countBeats] },
};

const KICK_A = { hat: [0, 1, 2, 3], kick: [0, 2] };
const KICK_B = { hat: [0, 1, 2, 3], kick: [0, 3] };

const hitsRests: Lesson = {
  ...info('hits-rests'),
  listen: {
    title: 'Turn one kick off. Does the next come sooner?',
    text: ['The kick plays on every beat. Tap the kick on beat 2 to turn it off. Does beat 3 come any sooner?'],
    song: drumSong({ hat: [0, 1, 2, 3], kick: [0, 1, 2, 3] }, { bpm: 96 }),
    parts: [grid(T.drums)],
  },
  learn: {
    title: 'Silence still takes time',
    text: [
      'It doesn\'t. A gap still takes up its beat. That gap is a [[rest]], and you keep counting through it.',
      '**Rhythm** is where the hits land and where the gaps are.',
      'A and B both have two kicks. Moving one of them changes the whole feel.',
    ],
    song: drumSong(KICK_A, { bpm: 96 }),
    examples: [
      { label: 'A', song: drumSong(KICK_A, { bpm: 96 }) },
      { label: 'B', song: drumSong(KICK_B, { bpm: 96 }) },
    ],
    parts: [grid(T.drums, { fixed: true })],
  },
  try: {
    title: 'Make a two-kick rhythm of your own',
    text: ['The hi-hat keeps the count. Use two kicks, in places A and B do not use.'],
    song: drumSong({ hat: [0, 1, 2, 3] }, { bpm: 96 }),
    parts: [grid(T.drums)],
    goals: [
      goal('Exactly two kicks', (s) => hitsOf(s, T.drums, 'kick').length === 2, (s) => rowGoal('', T.drums, 'kick', [0, 1]).fix(s)),
      goal('Not the same as A (1 and 3)', (s) => hitsOf(s, T.drums, 'kick').join() !== '0,2', (s) => rowGoal('', T.drums, 'kick', [0, 1]).fix(s)),
      goal('Not the same as B (1 and 4)', (s) => hitsOf(s, T.drums, 'kick').join() !== '0,3', (s) => rowGoal('', T.drums, 'kick', [0, 1]).fix(s)),
    ],
  },
  check: [at(countKicks, 1), at(copyKick, 3)],
  learned: ['A rest is a gap that still takes up its beat.', 'Moving one hit changes the whole rhythm.'],
  studio: 'In the Studio an empty square is a rest. The count goes on through it, so every square lines up with the beat.',
  readMore: [
    'Musicians count rests out loud or in their heads. Without the count, a gap feels shorter than it is and the next hit comes early.',
    'Moving one hit changes a rhythm completely. Kick on 1 and 3 feels steady; kick on 1 and the "and" after 2 feels like it is pushing forward. Off the beat covers that.',
  ],
  practice: { label: 'Copy the kick', makers: [copyKick, countKicks] },
};

const TWO_BARS = drumBars([basic(), { ...basic(), kick: [0, 2, 3] }], { bpm: 100 });

const barsLoops: Lesson = {
  ...info('bars-loops'),
  listen: {
    title: 'Hear the loop come round',
    text: ['Two bars play, then the loop goes back to bar 1. Watch the bar numbers light up.'],
    song: TWO_BARS,
    parts: [{ part: 'lane' }],
  },
  learn: {
    title: 'Beats come in bars',
    text: [
      'Beats come in groups of four. Count 1 2 3 4, 1 2 3 4: each group is a [[bar]].',
      'The big numbers along the top are bar numbers. A [[loop]] goes back to bar 1 after the last one.',
      'Change the last bar and the loop gets an ending, so you can hear where it starts again.',
    ],
    song: TWO_BARS,
    parts: [{ part: 'lane' }, { part: 'count' }],
  },
  try: {
    title: 'Give the loop an ending',
    text: ['Press bar 2 in the lane and change only it.'],
    song: drumBars([basic(), basic()], { bpm: 100 }),
    parts: [{ part: 'lane', pick: true }],
    goals: [
      goal('Bar 1 stays as it was', (s) => barText(s, T.drums, 0) === barText(drumBars([basic()]), T.drums, 0), (s) => rowGoal('', T.drums, 'kick', [0, 2]).fix(rowGoal('', T.drums, 'snare', [1, 3]).fix(s))),
      goal('Bar 2 is different from bar 1', (s) => barText(s, T.drums, 1) !== barText(s, T.drums, 0), (s) => setHit(s, T.drums, 'kick', 3, true, 1)),
    ],
  },
  check: [at(countBars, 1), at(whichBar, 1)],
  learned: ['A bar is a group of beats: here, four.', 'A different last bar tells the ear the loop is about to start again.'],
  studio: 'The big numbers along the top of the Studio are bar numbers. Each block in a lane covers one or more bars; press one to open its grid.',
  readMore: [
    'Most songs are built from groups of 4, 8 and 16 bars. A verse might be 8 bars, a chorus another 8.',
    'Drummers often change the last bar of a group, a "fill", so the listener hears that something new is coming.',
  ],
  practice: { label: 'Copy the beat', makers: [copyBeatIn({ beats: 4, unit: 4 }), countBars] },
};

/* ---------- Melody ---------- */

const RUN = [0, 1, 2, 3, 4, 5, 6, 7];

const highLow: Lesson = {
  ...info('high-low'),
  listen: {
    title: 'Tap a low row, then a high row',
    text: ['This is the Lead\'s notes grid. Each row is a different note. Tap one low, then one high.'],
    song: leadSong([], { grid: 4 }),
    parts: [grid(T.lead)],
    play: 'none',
  },
  learn: {
    title: 'Higher rows, higher notes',
    text: ['**Pitch** is how high or low a note sounds.', 'Higher rows play higher notes.', 'A bass sits low and holds things up. A tune usually sits higher, where it\'s easy to hear.'],
    song: leadSong(RUN, { bpm: 90 }),
    parts: [grid(T.lead)],
  },
  try: {
    title: 'Three notes up, then three down',
    song: leadSong([], { grid: 8 }),
    parts: [grid(T.lead)],
    goals: [
      goal(
        'Steps 1 to 3 climb: each note higher than the last',
        (s) => [0, 1, 2].every((i) => rowsAt(s, T.lead, i).length === 1) && rowsAt(s, T.lead, 0)[0]! < rowsAt(s, T.lead, 1)[0]! && rowsAt(s, T.lead, 1)[0]! < rowsAt(s, T.lead, 2)[0]!,
        (s) => tuneGoal('', T.lead, [2, 4, 6]).fix(s),
      ),
      goal(
        'Steps 4 to 6 come down',
        (s) => [3, 4, 5].every((i) => rowsAt(s, T.lead, i).length === 1) && rowsAt(s, T.lead, 3)[0]! > rowsAt(s, T.lead, 4)[0]! && rowsAt(s, T.lead, 4)[0]! > rowsAt(s, T.lead, 5)[0]!,
        (s) => tuneGoal('', T.lead, [rowsAt(s, T.lead, 0)[0] ?? 2, rowsAt(s, T.lead, 1)[0] ?? 4, rowsAt(s, T.lead, 2)[0] ?? 6, 5, 3, 1]).fix(s),
      ),
    ],
  },
  check: [at(higherNote, 1), at(higherNote, 2), at(tuneShape, 1)],
  learned: ['Pitch is how high or low a note sounds.', 'In the notes grid, higher rows play higher notes.'],
  studio: 'Press a Lead, Bass or Chords block in the Studio and the same notes grid opens, with the highest note on top.',
  readMore: [
    'A note\'s pitch comes from how fast the sound vibrates: faster is higher. Each step up the grid is a little faster.',
    'Basslines live low, tunes usually live in the middle, and bright sparkly parts sit high. Keeping parts in different ranges stops them getting in each other\'s way.',
  ],
  practice: { label: 'Higher or lower?', makers: [higherNote, tuneShape] },
};

const noteNames: Lesson = {
  ...info('note-names'),
  listen: {
    title: 'Twelve notes, then C up to C',
    text: ['Tap the Key chips in order to hear all twelve notes. Then play C up to the next C in the grid.'],
    song: leadSong(RUN, { bpm: 100 }),
    parts: [{ part: 'key', hear: T.lead }, grid(T.lead)],
  },
  learn: {
    title: 'Notes have names',
    text: [
      'Notes are named A to G, then the names start again. Between most of them is a sharp or flat (C#, Eb): twelve notes in all, the twelve Key chips.',
      'The same name higher up is an [[octave]] above. Here the darker top and bottom rows are both C, an octave apart.',
      'From one chip to the next is a [[half step]]. Two chips along is a [[whole step]].',
    ],
    song: leadSong(RUN, { bpm: 100 }),
    parts: [{ part: 'key', hear: T.lead }, grid(T.lead)],
  },
  try: {
    title: 'Find both C rows, then both D rows',
    text: ['Put a note on each darker row. Then press the D chip and see where D is.'],
    song: leadSong([], { grid: 4 }),
    parts: [{ part: 'key', hear: T.lead }, grid(T.lead)],
    goals: [
      {
        ...goal(
          'In C: a note on both C rows',
          (s) => s.key === 0 && [0, 1, 2, 3].some((i) => rowsAt(s, T.lead, i).includes(0)) && [0, 1, 2, 3].some((i) => rowsAt(s, T.lead, i).includes(7)),
          (s) => (s.key !== 0 ? setKey(s, 0) : !rowsAt(s, T.lead, 0).includes(0) ? setHit(s, T.lead, 0, 0, true) : setHit(s, T.lead, 7, 1, true)),
        ),
        sticky: true,
      },
      goal(
        'In D: a note on both D rows',
        (s) => s.key === 2 && [0, 1, 2, 3].some((i) => rowsAt(s, T.lead, i).includes(0)) && [0, 1, 2, 3].some((i) => rowsAt(s, T.lead, i).includes(7)),
        (s) => (s.key !== 2 ? setKey(s, 2) : !rowsAt(s, T.lead, 0).includes(0) ? setHit(s, T.lead, 0, 0, true) : setHit(s, T.lead, 7, 1, true)),
      ),
    ],
  },
  check: [at(sameOrOctave, 1), at(halfStepAbove, 1), at(halfOrWhole, 1)],
  learned: ['There are twelve notes, named A to G with sharps and flats between.', 'The same name higher up is an octave; the next note along is a half step.'],
  studio: 'The Key panel (the key chip at the top of the Studio) has the same twelve chips. Each notes grid names its rows after their notes.',
  readMore: [
    'A sharp (#) is a half step above a note and a flat (b) a half step below, so C# and Db are the same note. The Studio names each one the way it is most often written.',
    'E to F and B to C have no note between them. Everywhere else, two letters are a whole step apart.',
  ],
  practice: { label: 'Name the note', makers: [halfStepAbove, halfOrWhole, sameOrOctave] },
};

const scales: Lesson = {
  ...info('scales'),
  listen: {
    title: 'C major, row by row',
    text: ['Each row of the grid is a note of the C major scale. Hear it climb.'],
    song: leadSong(RUN, { bpm: 110 }),
    parts: [grid(T.lead)],
  },
  learn: {
    title: 'Seven of the twelve',
    text: [
      'Out of twelve notes, most songs pick seven and stick to them. That set is a [[scale]].',
      'Number them 1 to 7 from the home note and sing up: do, re, mi. That\'s the [[major scale]].',
      'The grid only shows the scale\'s notes, which is why every row sounds in tune.',
    ],
    song: leadSong(RUN, { bpm: 110 }),
    parts: [{ part: 'key', scale: true }, grid(T.lead)],
  },
  try: {
    title: 'Set D major, then climb its scale',
    text: ['Watch the row names: D major gains F# and C#.'],
    song: leadSong([], { grid: 8, key: 9, scale: 'minor' }),
    parts: [{ part: 'key', scale: true }, grid(T.lead)],
    goals: [
      goal('Key: D', (s) => s.key === 2, (s) => setKey(s, 2)),
      goal('Scale: Major', (s) => s.scale === 'major', (s) => setScale(s, 'major')),
      tuneGoal('Climb it: one note a step, bottom row to top', T.lead, RUN),
    ],
  },
  check: [at(whichScale, 1), at(stepBetween, 1)],
  learned: ['A scale is the seven notes a song sticks to.', 'The grid only shows the song\'s scale, so every row fits.'],
  studio: 'The Key panel sets the key and the scale for the whole song. Every notes grid follows it at once.',
  readMore: [
    'The major scale steps whole, whole, half, whole, whole, whole, half. Start that pattern on any of the twelve notes and you get that note\'s major scale. C major is the one with no sharps or flats.',
    'Because the Studio\'s grid only offers the scale\'s notes, you cannot play a wrong note by accident. Later you can pick other scales, such as minor, in the same Key panel.',
  ],
  practice: { label: 'Which is the scale?', makers: [whichScale, stepBetween] },
};

const shortTune: Lesson = {
  ...info('short-tune'),
  listen: {
    title: 'A four-beat tune',
    text: ['Rows are scale notes; one square per beat.'],
    song: leadSong([2, 3, 4, 2], { grid: 4, bpm: 96 }),
    parts: [grid(T.lead)],
  },
  learn: {
    title: 'Steps and leaps',
    text: [
      'A tune is notes one after another, each with a pitch and a place in time.',
      'Moving to the next row is a [[step]]. Skipping rows is a [[leap]]. Steps are easy to sing; a leap makes people sit up.',
      'A rest in a tune is a breath.',
    ],
    song: leadSong([0, 1, 2, 3], { grid: 4, bpm: 96 }),
    examples: [
      { label: 'Steps', song: leadSong([0, 1, 2, 3], { grid: 4, bpm: 96 }) },
      { label: 'Leaps', song: leadSong([0, 4, 2, 7], { grid: 4, bpm: 96 }) },
      { label: 'With a rest', song: leadSong([2, null, 3, 4], { grid: 4, bpm: 96 }) },
    ],
    parts: [grid(T.lead)],
  },
  try: {
    title: 'A tune that climbs by steps',
    text: ['Then change it any way you like and listen.'],
    song: leadSong([], { grid: 4, bpm: 96 }),
    parts: [grid(T.lead)],
    goals: [
      { ...goal('A note on every beat', (s) => [0, 1, 2, 3].every((i) => rowsAt(s, T.lead, i).length === 1), (s) => tuneGoal('', T.lead, [1, 2, 3, 4]).fix(s)), sticky: true },
      {
        ...goal(
          'Each note one row above the one before',
          (s) => [1, 2, 3].every((i) => rowsAt(s, T.lead, i)[0] !== undefined && rowsAt(s, T.lead, i)[0] === (rowsAt(s, T.lead, i - 1)[0] ?? -9) + 1),
          (s) => {
            const r = Math.min(rowsAt(s, T.lead, 0)[0] ?? 1, 4);
            return tuneGoal('', T.lead, [r, r + 1, r + 2, r + 3]).fix(s);
          },
        ),
        sticky: true,
      },
    ],
  },
  check: [at(tuneShape, 2), at(stepsOrLeaps, 1), at(copyTuneOf(1), 2)],
  learned: ['A tune is notes in order, each with a pitch and a place in time.', 'Steps are easy to sing; leaps add surprise.'],
  studio: 'This is the Lead\'s notes grid. In a song, a Lead block opens it; **Up** and **Down** under More tools move every note by a step.',
  readMore: [
    'Many well-known tunes move mostly by step, with the odd leap for drama. The leap often comes early, and the tune then steps back down.',
    'A rest in a tune is a breath. Without rests, a tune can sound like it never lets go.',
  ],
  practice: { label: 'Copy the tune', makers: [copyTuneOf(2), stepsOrLeaps] },
};

/* ---------- Bass & chords ---------- */

const C_CHORD = [0, 2, 4];

const chords: Lesson = {
  ...info('chords'),
  listen: {
    title: 'C, E and G, then together',
    text: ['One at a time, then all three in one column.'],
    song: song({ bpm: 80, prog: [0, 0, 0, 0] }, [{ id: T.chords, block: tune(4, [0, 2, 4, C_CHORD]) }]),
    parts: [grid(T.chords)],
  },
  learn: {
    title: 'Every other row',
    text: [
      'Play two or three notes at once and you get a [[chord]]. Chords sit under a tune and set its mood.',
      'The usual chord stacks every other row: take one, skip one, take one, skip one, take one. Its bottom note, the [[root]], names it: C E G is a C chord.',
      'The strip above the grid names the chord on each beat.',
    ],
    song: chordSong([0, 3, 4, 0]),
    parts: [grid(T.chords, { strip: true })],
  },
  try: {
    title: 'Build three chords',
    text: ['Stack every other row: start on the root, skip a row, take one, skip a row, take one. The strip names the chord each column should be.'],
    song: song({ bpm: 80, prog: [0, 3, 4, 0], guide: true }, [{ id: T.chords, block: tune(4, []) }]),
    parts: [grid(T.chords, { strip: true })],
    goals: [chordGoal('C chord: C E G', T.chords, 0, 0), chordGoal('F chord: F A C', T.chords, 1, 3), chordGoal('G chord: G B D', T.chords, 2, 4)],
  },
  check: [at(oneOrChord, 1), at(oneOrChord, 3), at(buildChord, 3)],
  learned: ['A chord is two or three notes at once; it sets the mood under a tune.', 'The bottom note, the root, gives the chord its name.'],
  studio: 'A Chords block in the Studio opens this grid with the chord strip on top. **Show notes that fit the chords**, in the Key panel, puts the dots on.',
  readMore: [
    'Three-note chords built this way are called triads. The middle note decides whether the chord sounds bright or dark; that comes in Bright and dark chords.',
    'The dots in the grid mark the notes of the chord on that beat. Any of them can go above or below, and the chord keeps its name.',
  ],
  practice: { label: 'One note or a chord?', makers: [oneOrChord, buildChord] },
};

const ROOTS_PROG = [0, 4, 5, 3];

const bassRoot: Lesson = {
  ...info('bass-root'),
  listen: {
    title: 'Drums and chords, then the bass joins',
    text: ['Bar 1 has drums and chords. In bar 2 the bass comes in on the roots.'],
    song: song({ bpm: 92, prog: [0, 0, 3, 3], guide: true }, [
      { id: T.drums, bars: [beat(4, basic()), beat(4, basic())] },
      { id: T.bass, bars: [null, tune(4, [0, 0, 3, 3])] },
      { id: T.chords, bars: [tune(4, [C_CHORD, C_CHORD, [3, 5, 7], [3, 5, 7]]), tune(4, [C_CHORD, C_CHORD, [3, 5, 7], [3, 5, 7]])] },
    ]),
    parts: [{ part: 'lane' }],
  },
  learn: {
    title: 'The bass plays the root',
    text: [
      'The bass plays low notes under the chords. You feel it as much as hear it.',
      'The simplest bass line plays each chord\'s root. It ties the drums to the chords.',
      'The Bass grid has the same chord strip on top, so the roots are easy to find.',
    ],
    song: chordSong(ROOTS_PROG, { bass: ROOTS_PROG.map(rootRow), drums: true, bpm: 92 }),
    parts: [grid(T.bass, { strip: true, faint: true })],
  },
  try: {
    title: 'A bass note on each root',
    text: ['The chord strip names each beat\'s chord. Put the bass on the row with that name.'],
    song: chordSong(ROOTS_PROG, { bass: [], drums: true, bpm: 92 }),
    parts: [grid(T.bass, { strip: true, faint: true })],
    goals: ROOTS_PROG.map((dg, i) => {
      const name = chordAt(dg, 0, 'major').name;
      return goal(`Beat ${i + 1}: ${name}`, (s) => pcsAt(s, T.bass, i).join() === String(chordAt(dg, s.key, s.scale).pcs[0]), (s) => setHit(s, T.bass, rootRow(dg), i, true));
    }),
  },
  check: [at(bassFollows, 1), at(wrongBass, 1)],
  learned: ['The bass plays low notes under the chords.', 'The simplest bass line plays the root of each chord.'],
  studio: 'Add a Bass in the Studio and press its block: the same grid opens, with the chord strip on top and the drums drawn faintly.',
  readMore: [
    'Once the roots work, bass players add movement: the root then the fifth, or a walk up to the next chord. Even then, the root usually comes on beat 1 of each chord.',
    'The bass and the kick drum often play together. When they line up, the beat feels solid.',
  ],
  practice: { label: 'Which bass note is wrong?', makers: [wrongBass, bassFollows] },
};

/* ---------- Arrangement ---------- */

const FILL = { hat: [0, 1, 2, 3], snare: [1, 2, 3], kick: [0] };

const repeatChange: Lesson = {
  ...info('repeat-change'),
  listen: {
    title: 'Three bars the same, then a change',
    text: ['Listen for bar 4.'],
    song: drumBars([basic(), basic(), basic(), FILL], { bpm: 100 }),
    parts: [{ part: 'lane' }],
  },
  learn: {
    title: 'Repeat, then change',
    text: [
      'Songs repeat so you can follow them, and change so you keep listening.',
      'Play a bar three times, then change something in the fourth. The change says "here\'s the end of this bit".',
      'In the Studio you copy a block, then change the copy.',
    ],
    song: drumBars([basic(), basic(), basic(), FILL], { bpm: 100 }),
    parts: [{ part: 'lane' }, { part: 'count' }],
  },
  try: {
    title: 'Repeat bar 1, then give bar 4 an ending',
    text: ['Press bar 1, then Copy to next bar. Press the new bar and copy again. On bar 4, change a few hits or press Mutate.'],
    song: song({ bpm: 100, bars: 4 }, [{ id: T.drums, bars: [beat(4, basic())] }]),
    parts: [{ part: 'lane', pick: true }, { part: 'tools', track: T.drums, tools: ['copy', 'mutate'] }],
    goals: [
      goal('Bars 2 and 3 copy bar 1', (s) => [1, 2].every((b) => !!blockFor(s, T.drums, b) && barText(s, T.drums, b) === barText(s, T.drums, 0)), (s) => copyFirstInto(s, [1, 2])),
      goal('Bar 4 has a block that is different from bar 1', (s) => !!blockFor(s, T.drums, 3) && countIn(s, T.drums, 3) > 0 && barText(s, T.drums, 3) !== barText(s, T.drums, 0), (s) => (blockFor(s, T.drums, 3) ? setHit(s, T.drums, 'snare', 2, !hitsOf(s, T.drums, 'snare', 3).includes(2), 3) : copyFirstInto(s, [3]))),
    ],
  },
  check: [at(whichBar, 3), at(timesPlayed, 1)],
  learned: ['Repeating a bar lets the listener follow; changing one marks a moment.', 'Copy to next bar repeats a block; Mutate changes a few of its notes.'],
  studio: 'Press a block in the Studio and you find **Copy to next bar** under its grid and **Mutate** under More tools. Bar menus can duplicate a whole bar.',
  readMore: [
    'Listen to almost any song and you will hear groups of four bars where the fourth is a little different: a drum fill, a held note, a pause.',
    'Repetition is not lazy. A listener needs to hear an idea a few times before the change can surprise them.',
  ],
  practice: { label: 'Which bar changed?', makers: [whichBar, timesPlayed] },
};

/** Copies bar 1 of the drums into the given bars, for Show me. */
function copyFirstInto(s: Song, bars: number[]): Song {
  const b = bars.find((x) => !blockFor(s, T.drums, x) || barText(s, T.drums, x) !== barText(s, T.drums, 0));
  if (b === undefined) return s;
  return copyBlock(s, T.drums, 0, b);
}

/* ---------- Project: your first song ---------- */

const SONG1_PROG = [0, 0, 5, 5];

export function firstSongExample(): Song {
  const drums = beat(4, basic());
  const bass = tune(4, [0, 0, 5, 5]);
  const am = chordRows('pad', 0, 'major', 5);
  const pad = tune(4, [C_CHORD, C_CHORD, am, am]);
  const lead = (rows: (number | null)[]) => tune(4, rows);
  return song({ bpm: 100, prog: SONG1_PROG, guide: true, bars: 4, title: 'My first song' }, [
    { id: T.drums, bars: [drums, drums, drums, beat(4, FILL)] },
    { id: T.bass, bars: [bass, bass, bass, bass] },
    { id: T.chords, bars: [pad, pad, pad, pad] },
    { id: T.lead, bars: [lead([4, 2, 5, 4]), lead([4, 2, 3, 2]), lead([4, 2, 5, 4]), lead([2, 1, 0, null])] },
  ]);
}

/** Every instrument with an empty block in every bar, so any bar can be pressed and filled. */
export function emptyBars(n: number, filled: Partial<Record<keyof typeof T, Pattern[]>> = {}): PartSpec[] {
  return (['drums', 'bass', 'chords', 'lead'] as const).map((id) => ({
    id,
    bars: Array.from({ length: n }, (_, i) => filled[id]?.[i] ?? (id === 'drums' ? beat(4, {}) : tune(4, []))),
  }));
}

function songStart(): Song {
  return song({ bpm: 100, prog: [0, 0, 0, 0], guide: true, bars: 4, title: 'My first song' }, emptyBars(4));
}

/** Project checklist lines, shared by both projects. */
export const PROJECT = {
  beat: goal('Rhythm: a beat in the drums (three hits or more in bar 1)', (s) => countIn(s, T.drums, 0) >= 3, (s) => rowGoal('', T.drums, 'kick', [0, 2]).fix(rowGoal('', T.drums, 'snare', [1, 3]).fix(s))),
  twoChords: goal('Chords: at least two different chords', (s) => new Set(s.prog).size >= 2, (s) => setProgression(s, [0, 0, 5, 5])),
  bass: goal(
    'Bass: notes on the roots of the chords in bar 1',
    (s) => {
      const on = [0, 1, 2, 3].filter((i) => rowsAt(s, T.bass, i).length);
      return on.length >= 2 && on.every((i) => pcsAt(s, T.bass, i).join() === String(chordAt(s.prog[i]!, s.key, s.scale).pcs[0]));
    },
    (s) => {
      const i = [0, 1, 2, 3].find((x) => pcsAt(s, T.bass, x).join() !== String(chordAt(s.prog[x]!, s.key, s.scale).pcs[0]));
      return i === undefined ? s : setHit(s, T.bass, rootRow(s.prog[i]!), i, true);
    },
  ),
  tune: goal('Melody: a tune of three notes or more in the lead', (s) => [0, 1, 2, 3].reduce((n, b) => n + countIn(s, T.lead, b), 0) >= 3, (s) => tuneGoal('', T.lead, [4, 2, 5, 4]).fix(s)),
};

const firstSong: Lesson = {
  ...info('first-song'),
  listen: {
    title: 'A finished four-bar song',
    text: ['Drums, bass, chords and a tune, with a different last bar. Press a block to see its notes.'],
    song: firstSongExample(),
    parts: [{ part: 'lane', pick: true }],
  },
  learn: {
    title: 'Your song, one line per topic',
    text: [
      '**Rhythm:** a beat in the drums.',
      '**Bass & chords:** two chords, and a bass on their roots.',
      '**Melody:** a tune that uses the scale.',
      '**Arrangement:** a different last bar.',
    ],
    song: firstSongExample(),
    parts: [{ part: 'lane' }],
  },
  try: {
    title: 'Make your first song',
    text: ['Press a block to open its grid. Copy to next bar repeats it. There is no single right song: each line ticks when it is true.'],
    song: songStart(),
    parts: [{ part: 'lane', pick: true }, { part: 'tools', track: T.drums, tools: ['copy', 'clear'] }, { part: 'key', scale: true }, { part: 'chords', ideas: true, fill: T.chords }],
    goals: [
      PROJECT.beat,
      PROJECT.twoChords,
      PROJECT.bass,
      PROJECT.tune,
      goal(
        'Arrangement: a different last bar',
        (s) => s.tracks.some((t) => countIn(s, t.id, 3) > 0 && barText(s, t.id, 3) !== barText(s, t.id, 0)),
        (s) => (countIn(s, T.drums, 3) === 0 && countIn(s, T.drums, 0) > 0 ? copyBlock(s, T.drums, 0, 3) : setHit(s, T.drums, 'snare', 2, !hitsOf(s, T.drums, 'snare', 3).includes(2), 3)),
      ),
    ],
  },
  check: [],
  learned: ['A song is a beat, chords, a bass and a tune, each in its own lane.', 'Repeating bars and changing the last one gives it a shape.'],
  studio: 'Everything you used is in the Studio: the lanes and blocks, each block\'s grid, and the Key and Chords controls at the top. Your saved copy is in **My songs**.',
  readMore: [
    'Producers often start with the drums and bass, add chords, and write the tune last, singing over the loop until something sticks.',
    'Four bars is a complete idea. Repeat it, change the last bar, and you have the first section of a song.',
  ],
};

export const FOUNDATIONS: Lesson[] = [drumKit, beatTempo, hitsRests, barsLoops, highLow, noteNames, scales, shortTune, chords, bassRoot, repeatChange, firstSong];

