/* New lessons for making beats and tracks (docs/redesign/20): rhythm, arrangement, one sound lesson
   and one bass lesson. Several open by taking a style starter apart. */
import { blockAt, clearBlock, setSound, setSwing, trackById, useChords } from '../../core/song/actions';
import { addEffect, effectsOn } from '../../core/song/effects';
import type { Song } from '../../core/song/types';
import { chordAt, GROOVE_LIBRARY } from '../../core/theory';
import { styleTrack, styleSwing } from './apart';
import { bassFollows, wrongBass } from './ask-pitch';
import { basic, copyBeatIn, copyHats, copyKick, drumSong, whichBar } from './ask-rhythm';
import { at } from './foundations';
import {
  beat, beatWords, between, blockFor, chordRows, countIn, goal, hitsOf, pick, pcsAt, rootRow, rowGoal, rowsAt, setHit, shuffle,
  song, T, tune,
} from './songs';
import { info } from './outline';
import type { Lesson, Maker, Part, Question } from './types';

const grid = (track: string, o: Partial<Extract<Part, { part: 'grid' }>> = {}): Part => ({ part: 'grid', track, ...o });
const all16 = Array.from({ length: 16 }, (_, i) => i);
const every = (n: number, from = 0): number[] => all16.filter((i) => i % n === from);
const BACK = { kick: [0, 8], snare: [4, 12] };
const d16 = (hits: Record<string, number[]>, o: { bpm?: number; bars?: number } = {}): Song => drumSong(hits, { grid: 16, ...o });
const lv = (d: number, a: readonly number[]): number => a[Math.max(0, Math.min(a.length - 1, d - 1))]!;

/** Drum rows top to bottom, as the Studio draws them. */
const ORDER = ['crash', 'ride', 'ohat', 'hat', 'shaker', 'clap', 'rim', 'snare', 'tomhi', 'tommid', 'tomlo', 'kick'];
/** A one-bar beat that shows every drum it uses (claps, open hats), in the Studio's order. */
function kitSong(hits: Record<string, number[]>, bpm = 110): Song {
  const rows = ORDER.filter((r) => hits[r]?.length);
  return song({ bpm, grid: 16 }, [{ id: T.drums, block: beat(16, hits, rows), rows }]);
}

/** Step effects (Loud, Soft, Roll) on one instrument's bar, as the Studio's FX row adds them. */
function withFx(s: Song, trackId: string, type: string, steps: number[], bar = 0): Song {
  const b = blockFor(s, trackId, bar);
  if (!b) return s;
  const base = (bar - b.start) * s.stepsPerBar;
  for (const step of steps) s = addEffect(s, { level: 'step', trackId, blockId: b.id, step: base + step }, type);
  return s;
}
/** The steps of a bar that carry an effect. */
function fxSteps(s: Song, trackId: string, type: string, bar = 0): number[] {
  const b = blockFor(s, trackId, bar);
  if (!b) return [];
  const base = (bar - b.start) * s.stepsPerBar;
  return all16.filter((i) => effectsOn(s, { level: 'step', trackId, blockId: b.id, step: base + i }).some((f) => f.type === type));
}

function choice(kind: string, prompt: string, clips: { label: string; song: Song }[], options: string[], correct: number, o: Partial<Question> & { hint: string; answer: string; why: string }): Question {
  return { kind, prompt, clips, ask: { kind: 'choice', options, correct }, ...o };
}

/* ---------- Loud and soft hits ---------- */

const HATS8 = { ...BACK, hat: every(2) };
const accented = (): Song => withFx(d16(HATS8, { bpm: 96 }), T.drums, 'loud', [0, 4, 8, 12]);

const whichAccented: Maker = (d, rng) => {
  const aLoud = rng() < 0.5;
  const hits = d <= 2 ? { hat: every(2) } : HATS8;
  const plain = d16(hits, { bpm: lv(d, [88, 92, 96, 100, 108]) });
  const loud = withFx(plain, T.drums, 'loud', d >= 4 ? [0, 8] : [0, 4, 8, 12]);
  return choice('Accents', 'Which clip has accents?', [{ label: 'A', song: aLoud ? loud : plain }, { label: 'B', song: aLoud ? plain : loud }], ['Clip A', 'Clip B'], aLoud ? 0 : 1, {
    hint: 'Listen to the hi-hats only. In one clip some ticks jump out.',
    answer: `Clip ${aLoud ? 'A' : 'B'} has louder hits on ${d >= 4 ? 'beats 1 and 3' : 'every beat'}.`,
    why: 'Same notes, same speed. Only how hard some of them are hit changes.',
    reveal: { song: loud, parts: [grid(T.drums, { fx: 'loud' })] },
  });
};

const whereAccent: Maker = (d, rng) => {
  const k = between(rng, 0, 3);
  const hats = d <= 2 ? every(4) : every(2);
  const clip = withFx(d16({ hat: hats, ...(d >= 3 ? { kick: [0, 8] } : {}) }, { bpm: 92 }), T.drums, 'loud', [k * 4]);
  return choice('Find the accent', 'Which beat is played louder?', [{ label: 'the clip', song: clip }], ['Beat 1', 'Beat 2', 'Beat 3', 'Beat 4'], k, {
    hint: 'Count 1 2 3 4 out loud with it. Which number gets the bigger tick?',
    answer: `Beat ${k + 1} is louder.`,
    why: 'A louder hit on one beat makes that beat feel like the strong one.',
    reveal: { song: clip, parts: [grid(T.drums, { fx: 'loud' })] },
  });
};

const accents: Lesson = {
  ...info('accents'),
  listen: {
    title: 'Same hi-hats, played two ways',
    text: ['Switch between A and B while it plays. The notes are the same. Listen to how B moves.'],
    song: d16(HATS8, { bpm: 96 }),
    examples: [
      { label: 'A', song: d16(HATS8, { bpm: 96 }) },
      { label: 'B', song: accented() },
    ],
    parts: [grid(T.drums, { fixed: true, fx: 'loud' })],
  },
  learn: {
    title: 'Some hits harder than others',
    text: [
      'A drummer never hits every note the same. A harder hit is an **accent**.',
      'Accents on the beat make the count easy to feel. Soft hits between them, called ghost notes, fill the gaps without getting in the way.',
      'The row under the grid sets each step: louder, softer, or normal.',
    ],
    song: withFx(accented(), T.drums, 'soft', [2, 6, 10, 14]),
    parts: [grid(T.drums, { fixed: true, fx: 'loud' }), { part: 'count' }],
  },
  try: {
    title: 'Make the hi-hats breathe',
    text: ['Press the row under the grid: once for louder, twice for softer.'],
    song: d16(HATS8, { bpm: 96 }),
    parts: [grid(T.drums, { fx: 'loud' })],
    goals: [
      goal('Louder on the beat: steps 1, 5, 9 and 13', (s) => [0, 4, 8, 12].every((i) => fxSteps(s, T.drums, 'loud').includes(i)), (s) => {
        const miss = [0, 4, 8, 12].find((i) => !fxSteps(s, T.drums, 'loud').includes(i));
        return miss === undefined ? s : withFx(s, T.drums, 'loud', [miss]);
      }),
      goal('Softer on at least two hats between the beats', (s) => fxSteps(s, T.drums, 'soft').filter((i) => i % 4 !== 0).length >= 2, (s) => {
        const miss = [2, 6, 10, 14].find((i) => !fxSteps(s, T.drums, 'soft').includes(i));
        return miss === undefined ? s : withFx(s, T.drums, 'soft', [miss]);
      }),
    ],
  },
  check: [at(whichAccented, 1), at(whereAccent, 2), at(whichAccented, 4)],
  learned: ['An accent is a harder hit; it makes that beat stand out.', 'Soft hits between the beats fill the gaps without crowding them.'],
  studio: 'Open any block in the Studio and the same **loud** row sits under its grid. Press a step for louder, again for softer, again for normal.',
  readMore: [
    'Play the same pattern with no accents and it sounds like a machine. Most real drummers lean on beats 2 and 4 with the snare and on 1 with the kick, and play the hats lighter in between.',
    'Ghost notes are very quiet snare hits between the main ones. You feel them more than hear them, and they are a big part of funk and hip hop.',
  ],
  practice: { label: 'Hear the accent', makers: [whichAccented, whereAccent] },
};

/* ---------- Off the beat ---------- */

const ON_BEAT = { kick: every(4), hat: every(4) };
const OFF_BEAT = { kick: every(4), hat: every(4, 2) };

const onOrOff: Maker = (d, rng) => {
  const off = rng() < 0.5;
  const kick = d >= 3 ? [0, 8] : every(4);
  const hat = off ? every(4, 2) : every(4);
  const clip = d16({ kick, hat, ...(d >= 4 ? { snare: [4, 12] } : {}) }, { bpm: lv(d, [100, 110, 118, 122, 126]) });
  return choice('On or off?', 'Is the hi-hat on the beat or between the beats?', [{ label: 'the clip', song: clip }], ['On the beat', 'Off the beat'], off ? 1 : 0, {
    hint: 'Tap your foot on each kick. Does the tick land with your foot, or while it is in the air?',
    answer: off ? 'Off the beat: on every "and".' : 'On the beat, with the kick.',
    why: off ? 'Between the counts is the "and". A hat there pulls the beat forward.' : 'On the count the hat and kick land together, which sounds steady.',
    reveal: { song: clip, parts: [grid(T.drums)] },
  });
};

const offBeat: Lesson = {
  ...info('off-beat'),
  listen: {
    title: 'Move the hi-hat off the beat',
    text: ['A kick on every beat. In A the hat lands with it; in B it lands between. Which one makes you move?'],
    song: d16(ON_BEAT, { bpm: 122 }),
    examples: [
      { label: 'A', song: d16(ON_BEAT, { bpm: 122 }) },
      { label: 'B', song: d16(OFF_BEAT, { bpm: 122 }) },
    ],
    parts: [grid(T.drums, { fixed: true }), { part: 'count' }],
  },
  learn: {
    title: 'The "and" between the counts',
    text: [
      'Count "1 and 2 and 3 and 4 and". The numbers are the beats; the "and"s are **off-beats**.',
      'A hit on the off-beat pulls against the steady count. That push is what makes house hats, reggae guitar and ska stabs feel bouncy.',
      'In a 16-step bar the "and" is the third square of each beat.',
    ],
    song: d16(OFF_BEAT, { bpm: 122 }),
    parts: [grid(T.drums, { fixed: true }), { part: 'count' }],
  },
  try: {
    title: 'The house hi-hat',
    text: ['The kick is in. Put a hi-hat on every "and", and none on the beat.'],
    song: d16({ kick: every(4) }, { bpm: 122 }),
    parts: [grid(T.drums)],
    goals: [rowGoal('Hi-hat on all four "and"s: steps 3, 7, 11 and 15', T.drums, 'hat', every(4, 2))],
  },
  check: [at(onOrOff, 1), at(onOrOff, 3), at(copyHats, 3)],
  learned: ['Off-beats are the "and"s between the counts.', 'A hit off the beat pushes against the count and makes it bounce.'],
  studio: 'Every 16-step grid in the Studio draws the beat\'s own square darker. The "and" is the third square after it. The **Four-floor** groove puts its hats there.',
  readMore: [
    'Moving notes off the beat is called syncopation. It is everywhere: the "and" kick in hip hop, the off-beat guitar chop in reggae, the open hat in house.',
    'Too much off the beat and the count gets lost. Most grooves keep the kick on the beat so the off-beats have something to push against.',
  ],
  practice: { label: 'On or off the beat?', makers: [onOrOff, copyHats] },
};

/* ---------- Swing ---------- */

const SW_HITS = { kick: [0, 7, 10], snare: [4, 12], hat: all16.filter((i) => i % 2 === 0 || i % 4 === 3) };
const swung = (amount: number, bpm = 84): Song => setSwing(d16(SW_HITS, { bpm }), amount);

const swungOrStraight: Maker = (d, rng) => {
  const sw = rng() < 0.5;
  const clip = swung(sw ? lv(d, [0.45, 0.4, 0.32, 0.26, 0.2]) : 0, lv(d, [80, 84, 88, 92, 96]));
  return choice('Swung or straight?', 'Is this beat swung or straight?', [{ label: 'the clip', song: clip }], ['Straight', 'Swung'], sw ? 1 : 0, {
    hint: 'Listen to the quick hats between the beats. Are they evenly spaced, or does every other one lean late?',
    answer: sw ? 'Swung: every other quick hat comes a little late.' : 'Straight: every hat is evenly spaced.',
    why: 'Swing delays every second sixteenth. The notes are the same; only their timing leans.',
    reveal: { song: clip, parts: [grid(T.drums), { part: 'swing' }] },
  });
};

const LOFI = (): Song => styleTrack('lo-fi', [1], { bars: 4 });

const swing: Lesson = {
  ...info('swing'),
  listen: {
    title: 'A lo-fi track: turn swing off, then on',
    text: [
      'Play it, then slide **Swing** all the way left. The beat goes stiff.',
      'Slide it back. That lazy push on every other hi-hat is swing.',
    ],
    song: LOFI(),
    parts: [{ part: 'apart', swing: true }],
  },
  learn: {
    title: 'Every other note, a little late',
    text: [
      'Straight notes are evenly spaced. **Swing** holds back every second quick note, so the beat limps in a relaxed way.',
      'Lo-fi, hip hop, jazz and shuffle blues all swing. Most dance music stays straight.',
      'The notes in the grid don\'t move. Swing changes when they are played.',
    ],
    song: swung(0.3),
    examples: [
      { label: 'Straight', song: swung(0) },
      { label: 'Swung', song: swung(0.3) },
    ],
    parts: [grid(T.drums, { fixed: true })],
  },
  try: {
    title: 'Swing a beat of your own',
    text: ['Add quick hats between the beats, then bring up the swing.'],
    song: d16({ kick: [0, 7, 10], snare: [4, 12], hat: every(2) }, { bpm: 84 }),
    parts: [grid(T.drums), { part: 'swing' }],
    goals: [
      goal('Four or more hats on the in-between squares (2nd or 4th of a beat)', (s) => hitsOf(s, T.drums, 'hat').filter((i) => i % 2 === 1).length >= 4, (s) => {
        const miss = [3, 7, 11, 15].find((i) => !hitsOf(s, T.drums, 'hat').includes(i));
        return miss === undefined ? s : setHit(s, T.drums, 'hat', miss, true);
      }),
      { ...goal('Swing at 25% or more', (s) => s.swing >= 0.25, (s) => setSwing(s, 0.3)), sticky: true },
    ],
  },
  check: [at(swungOrStraight, 1), at(swungOrStraight, 3), at(swungOrStraight, 5)],
  learned: ['Swing plays every second quick note a little late.', 'The notes stay where they are; only their timing leans.'],
  studio: 'In the Studio, **Swing** is in the song\'s settings (press the song\'s name, or **More** on a phone) and works on the whole song. The **Lo-fi** style starts at 30%.',
  readMore: [
    'In jazz, swing pushes the second eighth note late. In hip hop and lo-fi it is usually the second sixteenth, which is what the Studio\'s Swing does.',
    `A little goes a long way. Between 15% and 35% sounds relaxed; past 50% it starts to sound like a shuffle. The Lo-fi starter uses ${Math.round(styleSwing('lo-fi') * 100)}%.`,
  ],
  practice: { label: 'Swung or straight?', makers: [swungOrStraight] },
};

/* ---------- Fills and rolls ---------- */

const FILL16 = { kick: [0, 8], snare: [4, 12, 13, 14, 15], hat: every(2).filter((i) => i < 12) };

const hearRoll: Maker = (d, rng) => {
  const aRoll = rng() < 0.5;
  const plain = d16({ ...BACK, hat: every(2), snare: d >= 3 ? [4, 12, 14] : [4, 12] }, { bpm: lv(d, [90, 96, 100, 106, 112]) });
  const rolled = withFx(plain, T.drums, 'roll', d >= 3 ? [14] : [12]);
  return choice('Roll or not?', 'Which clip ends with a roll?', [{ label: 'A', song: aRoll ? rolled : plain }, { label: 'B', song: aRoll ? plain : rolled }], ['Clip A', 'Clip B'], aRoll ? 0 : 1, {
    hint: 'Listen to the very end of each bar. Does one snare buzz instead of hitting once?',
    answer: `Clip ${aRoll ? 'A' : 'B'} rolls its last snare.`,
    why: 'A roll plays one hit several times inside its step, so it buzzes.',
    reveal: { song: rolled, parts: [grid(T.drums, { fx: 'roll' })] },
  });
};

const fills: Lesson = {
  ...info('fills'),
  listen: {
    title: 'An EDM build: the snare speeds up',
    text: ['Solo the drums and listen to bars 5 to 8. The snare plays faster and faster, then stops for the drop.'],
    song: styleTrack('edm', [0, 1]),
    parts: [{ part: 'apart' }],
  },
  learn: {
    title: 'A fill says "something new is coming"',
    text: [
      'A **fill** breaks the pattern for a beat or two at the end of a section. It tells the listener a change is on its way.',
      'The simplest fill: stop the hi-hat and play the snare on every square of beat 4.',
      'A **roll** plays one hit two, three or four times inside its step. Rolls make a fill buzz.',
    ],
    song: d16(FILL16, { bpm: 100 }),
    examples: [
      { label: 'Fill', song: d16(FILL16, { bpm: 100 }) },
      { label: 'Fill with a roll', song: withFx(d16(FILL16, { bpm: 100 }), T.drums, 'roll', [14, 15]) },
    ],
    parts: [grid(T.drums, { fixed: true, fx: 'roll' })],
  },
  try: {
    title: 'End the bar with a fill',
    text: ['Beat 4 is the last four squares. Make the snare fill them, then roll the last one.'],
    song: d16({ ...BACK, hat: every(2) }, { bpm: 100 }),
    parts: [grid(T.drums, { fx: 'roll' })],
    goals: [
      goal('Snare on all four squares of beat 4', (s) => [12, 13, 14, 15].every((i) => hitsOf(s, T.drums, 'snare').includes(i)), (s) => {
        const miss = [12, 13, 14, 15].find((i) => !hitsOf(s, T.drums, 'snare').includes(i));
        return miss === undefined ? s : setHit(s, T.drums, 'snare', miss, true);
      }),
      goal('No hi-hat during the fill', (s) => hitsOf(s, T.drums, 'hat').every((i) => i < 12), (s) => {
        const extra = hitsOf(s, T.drums, 'hat').find((i) => i >= 12);
        return extra === undefined ? s : setHit(s, T.drums, 'hat', extra, false);
      }),
      goal('A roll on the last square', (s) => fxSteps(s, T.drums, 'roll').includes(15), (s) => withFx(s, T.drums, 'roll', [15])),
    ],
  },
  check: [at(whichBar, 2), at(hearRoll, 1), at(hearRoll, 3)],
  learned: ['A fill breaks the pattern at the end of a section to say a change is coming.', 'A roll repeats one hit inside its step, so it buzzes.'],
  studio: 'In the Studio the **Roll** effect is in the FX row under any grid, and **Mutate** can make a quick variation of a bar for a fill. The EDM starter\'s Build section rolls its snare.',
  readMore: [
    'Drummers often play a small fill every four bars and a bigger one every eight. The bigger the change coming, the bigger the fill.',
    'Toms are the classic fill drums: high, middle, low, then a crash on the next beat 1. Add them under **+ Drum row** in the Studio.',
  ],
  practice: { label: 'Hear the roll', makers: [hearRoll, whichBar] },
};

/* ---------- Grooves of a style ---------- */

const GROOVES = ['Four-floor', 'Boom bap', 'Trap', 'Half time'];
const STYLE_OF: Record<string, string> = { 'Four-floor': 'house and disco', 'Boom bap': 'nineties hip hop', Trap: 'trap', 'Half time': 'half-time drum and bass and dubstep' };
const grooveSong = (name: string, bpm?: number): Song => kitSong(GROOVE_LIBRARY[name]!.hits, bpm ?? (name === 'Four-floor' ? 124 : name === 'Boom bap' ? 90 : name === 'Trap' ? 140 : 85));

const whichGroove: Maker = (d, rng) => {
  const names = d <= 2 ? GROOVES.slice(0, 3) : GROOVES;
  const name = pick(rng, names);
  const clip = grooveSong(name);
  return choice('Which groove?', 'Which groove is this?', [{ label: 'the clip', song: clip }], names, names.indexOf(name), {
    hint: 'Where is the kick: on every beat, or bouncing around? Is the snare on 2 and 4, or only on 3?',
    answer: `${name}: the beat of ${STYLE_OF[name]}.`,
    why: GROOVE_LIBRARY[name]!.help,
    reveal: { song: clip, parts: [grid(T.drums)] },
  });
};

const grooves: Lesson = {
  ...info('grooves'),
  listen: {
    title: 'House, trap and lo-fi, side by side',
    text: ['Switch styles while it plays. Then solo the drums in each: the groove is most of what tells them apart.'],
    song: styleTrack('house', [1], { bars: 4 }),
    examples: [
      { label: 'House', song: styleTrack('house', [1], { bars: 4 }) },
      { label: 'Trap', song: styleTrack('trap', [1], { bars: 4 }) },
      { label: 'Lo-fi', song: LOFI() },
    ],
    parts: [{ part: 'apart' }],
  },
  learn: {
    title: 'Where the kick and snare sit',
    text: [
      '**Four-floor**: a kick on every beat. House, disco and most dance music.',
      '**Boom bap**: a lazy kick, a hard snare on 2 and 4. Nineties hip hop.',
      '**Trap** and **Half time**: one snare on beat 3, so the beat feels half as fast even at a high tempo.',
    ],
    song: grooveSong('Four-floor'),
    examples: GROOVES.map((g) => ({ label: g, song: grooveSong(g) })),
    parts: [grid(T.drums, { fixed: true })],
  },
  try: {
    title: 'Build a four-floor house beat',
    song: kitSong({ kick: [], clap: [], hat: [] }, 124),
    parts: [grid(T.drums)],
    goals: [
      rowGoal('Kick on every beat', T.drums, 'kick', every(4)),
      rowGoal('Clap on beats 2 and 4', T.drums, 'clap', [4, 12]),
      rowGoal('Hi-hat on every "and"', T.drums, 'hat', every(4, 2)),
    ],
  },
  check: [at(whichGroove, 1), at(whichGroove, 3), at(copyBeatIn({ beats: 4, unit: 4 }), 3)],
  learned: ['A style\'s groove is mostly where its kick and snare sit.', 'Four-floor is a kick on every beat; half time puts one snare on beat 3.'],
  studio: 'In the Studio, a drum block\'s **More tools → Grooves** puts any of these in at once, and each style in **New song** starts on its own groove.',
  readMore: [
    'Tempo and groove go together. Four-floor lives around 120 to 128 BPM, boom bap around 85 to 95, trap at 130 to 150 with a half-time feel that sounds like 65 to 75.',
    'Once the kick and snare are set, the hats decide the mood: straight eighths are calm, rolling sixteenths are restless.',
  ],
  practice: { label: 'Which groove?', makers: [whichGroove] },
};

/* ---------- Copy a beat by ear ---------- */

const COPY_TARGET = d16({ kick: [0, 6, 8], snare: [4, 12], hat: every(2) }, { bpm: 92 });

const copyBeat: Lesson = {
  ...info('copy-beat'),
  listen: {
    title: 'Hear a beat, then find it',
    text: ['Play it and tap along on your knee: low hits with one hand, high ones with the other.'],
    song: COPY_TARGET,
    parts: [{ part: 'count' }],
  },
  learn: {
    title: 'One drum at a time',
    text: [
      'Nobody copies a whole beat in one go. Start with the **kick**: count 1 2 3 4 and say where each thump lands.',
      'Then the **snare**: it is almost always on 2 and 4. Then the **hi-hat**: count how many ticks fit in one beat.',
      'Play yours against the clip and fix one thing at a time.',
    ],
    song: COPY_TARGET,
    parts: [grid(T.drums, { fixed: true })],
  },
  try: {
    title: 'Copy this beat',
    text: ['Play the beat as often as you like, then build it in the grid.'],
    song: d16({}, { bpm: 92 }),
    target: COPY_TARGET,
    parts: [grid(T.drums)],
    goals: [
      rowGoal('Kick: three hits', T.drums, 'kick', [0, 6, 8]),
      rowGoal('Snare: two hits', T.drums, 'snare', [4, 12]),
      rowGoal('Hi-hat: eight ticks', T.drums, 'hat', every(2)),
    ],
  },
  check: [at(copyBeatIn({ beats: 4, unit: 4 }), 3), at(copyKick, 4), at(copyBeatIn({ beats: 4, unit: 4 }), 4)],
  learned: ['Copy one drum at a time: kick, then snare, then hats.', 'Play yours against the clip and fix one difference at a time.'],
  studio: 'Copying by ear is how most producers learn: play a song you like, loop a bar, and rebuild its drums in a block. In the Studio, **Copy to next bar** saves rebuilding the bars that repeat.',
  readMore: [
    'Copying is the oldest way of learning music. Jazz players copy solos note for note; producers rebuild beats they love to see how they work.',
    'If a hit is hard to place, slow the tempo down. The pattern stays the same, and the gaps get wider.',
  ],
  practice: { label: 'Copy the beat', makers: [copyBeatIn({ beats: 4, unit: 4 }), copyKick] },
};

/* ---------- Bass lines that move ---------- */

const PROG4 = [0, 5, 3, 4];
const C8 = (dg: number): number[] => chordRows('pad', 0, 'major', dg).slice(0, 3);
/** Drums, chords held for a beat, and a bass of 8 steps (two a beat). */
function bassSong(bass: (number | null)[], bpm = 92): Song {
  return song({ bpm, grid: 8, prog: PROG4, guide: true }, [
    { id: T.drums, block: beat(8, { kick: [0, 4], snare: [2, 6], hat: [0, 1, 2, 3, 4, 5, 6, 7] }) },
    { id: T.bass, block: tune(8, bass) },
    { id: T.chords, block: tune(8, PROG4.flatMap((dg) => [C8(dg), null])) },
  ]);
}
const ROOTS8 = PROG4.flatMap((dg) => [rootRow(dg), null]);
const OCT8 = PROG4.flatMap((dg) => [rootRow(dg), rootRow(dg) + 7 > 7 ? rootRow(dg) : rootRow(dg) + 7]);
const WALK8 = PROG4.flatMap((dg, i) => [rootRow(dg), rootRow(PROG4[(i + 1) % 4]!) + (rootRow(PROG4[(i + 1) % 4]!) > rootRow(dg) ? -1 : 1)]);

const bassLines: Lesson = {
  ...info('bass-lines'),
  listen: {
    title: 'A trap hook: solo the 808',
    text: ['The 808 is the deep bass. Solo it and listen to how it slides from one note to the next.'],
    song: styleTrack('trap', [1], { bars: 4 }),
    parts: [{ part: 'apart' }],
  },
  learn: {
    title: 'Roots first, then movement',
    text: [
      'A bass on the **roots** holds the chords up. It\'s solid, and a bit plain.',
      'Jump to the same note an **octave** up and it bounces. Step toward the next chord\'s root and it **walks**.',
      'The root still lands on beat 1 of each chord. The notes between are where a bass line gets its character.',
    ],
    song: bassSong(ROOTS8),
    examples: [
      { label: 'Roots', song: bassSong(ROOTS8) },
      { label: 'Octaves', song: bassSong(OCT8) },
      { label: 'Walking', song: bassSong(WALK8) },
    ],
    parts: [grid(T.bass, { strip: true, faint: true, fixed: true })],
  },
  try: {
    title: 'Make the bass walk',
    text: ['The roots are in. Fill the gaps between them with notes that lead to the next chord.'],
    song: bassSong(ROOTS8),
    parts: [grid(T.bass, { strip: true, faint: true })],
    goals: [
      goal('Each chord still starts on its root', (s) => PROG4.every((dg, i) => pcsAt(s, T.bass, i * 2).join() === String(chordAt(dg, s.key, s.scale).pcs[0])), (s) => {
        const i = PROG4.findIndex((dg, j) => pcsAt(s, T.bass, j * 2).join() !== String(chordAt(dg, s.key, s.scale).pcs[0]));
        if (i < 0) return s;
        let next = s;
        for (const r of rowsAt(s, T.bass, i * 2)) next = setHit(next, T.bass, r, i * 2, false);
        return setHit(next, T.bass, rootRow(PROG4[i]!), i * 2, true);
      }),
      goal('A note between the roots, three times or more', (s) => [1, 3, 5, 7].filter((i) => rowsAt(s, T.bass, i).length > 0).length >= 3, (s) => {
        const i = [1, 3, 5, 7].find((x) => rowsAt(s, T.bass, x).length === 0);
        return i === undefined ? s : setHit(s, T.bass, WALK8[i] as number, i, true);
      }),
    ],
  },
  check: [at(bassFollows, 3), at(wrongBass, 3)],
  learned: ['A bass line puts the root on each chord\'s first beat.', 'Octave jumps make it bounce; steps toward the next root make it walk.'],
  studio: 'Press a Bass block in the Studio: the chord strip is above its grid, so the roots are easy to find. The **808** sound with **Glide** turned up slides between notes like the trap starter.',
  readMore: [
    'Walking bass comes from jazz: one note a beat, stepping up or down toward the next chord. Disco bass jumps octaves. Trap 808s hold long notes and slide.',
    'The bass and the kick should agree. When the bass moves, try keeping the kick on the same steps as its notes.',
  ],
  practice: { label: 'Bass and chords', makers: [bassFollows, wrongBass] },
};

/* ---------- Arrangement: intro, build-ups, parts in and out ---------- */

/** A small four-instrument song over bars; each part says which bars it plays in. */
function bandSong(o: { bars: number; drums?: number[]; bass?: number[]; chords?: number[]; lead?: number[]; bpm?: number; grid?: number; drumBar?: (bar: number) => Partial<Record<string, number[]>> }): Song {
  const g = o.grid ?? 8;
  const prog = [0, 0, 5, 5];
  const pad = tune(g, prog.flatMap((dg) => [C8(dg), ...Array(g / 4 - 1).fill(null)]));
  const bass = tune(g, prog.flatMap((dg) => [rootRow(dg), ...Array(g / 4 - 1).fill(null)]));
  const lead = tune(g, g === 8 ? [4, null, 2, 4, 5, 4, 2, null] : [4, 2, 5, 4]);
  const drums = (b: number) => beat(g, o.drumBar?.(b) ?? (g === 8 ? { kick: [0, 4], snare: [2, 6], hat: [0, 1, 2, 3, 4, 5, 6, 7] } : basic()));
  const bars = (which: number[] | undefined, p: (b: number) => ReturnType<typeof beat> | ReturnType<typeof tune>) =>
    Array.from({ length: o.bars }, (_, b) => (which?.includes(b) ? p(b) : null));
  return song({ bpm: o.bpm ?? 100, grid: g, prog, guide: true, bars: o.bars }, [
    { id: T.drums, bars: bars(o.drums, drums) },
    { id: T.bass, bars: bars(o.bass, () => bass) },
    { id: T.chords, bars: bars(o.chords, () => pad) },
    { id: T.lead, bars: bars(o.lead, () => lead) },
  ]);
}
const NAMES: Record<string, string> = { drums: 'Drums', bass: 'Bass', chords: 'Chords', lead: 'Lead' };
const playingIn = (s: Song, bar: number): string[] => s.tracks.filter((t) => countIn(s, t.id, bar) > 0).map((t) => t.id);

const drumsComeIn: Maker = (d, rng) => {
  const k = between(rng, 1, 3);
  const later = [0, 1, 2, 3].filter((b) => b >= k);
  const clip = bandSong({ bars: 4, chords: [0, 1, 2, 3], drums: later, bass: d >= 3 ? later : undefined, lead: d >= 4 ? [0, 1, 2, 3] : undefined, bpm: lv(d, [90, 96, 100, 104, 110]) });
  return choice('When do the drums come in?', 'In which bar do the drums come in?', [{ label: 'the clip', song: clip }], ['Bar 2', 'Bar 3', 'Bar 4'], k - 1, {
    text: 'It plays once.',
    hint: 'Count the bars: 1 2 3 4 is one bar. Say the bar number when the beat starts.',
    answer: `Bar ${k + 1}.`,
    why: `The first ${k === 1 ? 'bar is' : `${k} bars are`} the intro: chords only. Holding the drums back makes them hit harder when they arrive.`,
    reveal: { song: clip, parts: [{ part: 'lane' }] },
  });
};

const whichCameIn: Maker = (d, rng) => {
  const added = pick(rng, ['bass', 'chords', 'lead']);
  const clip = bandSong({ bars: 2, drums: [0, 1], [added]: [1], bpm: lv(d, [90, 96, 100, 104, 110]) });
  const options = ['Bass', 'Chords', 'Lead'];
  return choice('What came in?', 'Something joins the drums in bar 2. What is it?', [{ label: 'the clip', song: clip }], options, options.indexOf(NAMES[added]!), {
    hint: 'Is the new part low and round (bass), a held block of notes (chords), or a tune on top (lead)?',
    answer: `The ${NAMES[added]!.toLowerCase()}.`,
    why: 'Bringing in one part at a time is the easiest way to build energy.',
    reveal: { song: clip, parts: [{ part: 'lane' }] },
  });
};

const countParts: Maker = (d, rng) => {
  const n = between(rng, d <= 2 ? 1 : 2, 4);
  const ids = shuffle(rng, ['bass', 'chords', 'lead']).slice(0, n - 1);
  const o: Record<string, number[]> = { drums: [0] };
  for (const id of ids) o[id] = [0];
  const clip = bandSong({ bars: 1, ...o, bpm: 96 });
  return {
    kind: 'How many parts?',
    prompt: 'How many instruments are playing?',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'count', fields: [{ label: 'Instruments', correct: n, min: 1, max: 4 }] },
    hint: 'Listen low (drums, bass), middle (chords) and high (a tune).',
    answer: `${n} instrument${n === 1 ? '' : 's'}.`,
    why: 'Each instrument is a lane in the song.',
    reveal: { song: clip, parts: [{ part: 'lane' }] },
  };
};

const whereDrop: Maker = (d, rng) => {
  const k = between(rng, 1, 3);
  const bars = 4;
  const clip = bandSong({
    bars, grid: 16, bpm: lv(d, [110, 118, 124, 126, 128]),
    drums: [0, 1, 2, 3], bass: [k, ...[0, 1, 2, 3].filter((b) => b > k)], lead: d >= 3 ? [0, 1, 2, 3] : undefined,
    drumBar: (b) => (b < k - 1 ? { kick: every(4), hat: every(4, 2) } : b === k - 1 ? { snare: all16.filter((i) => i < 12) } : { kick: every(4), clap: [4, 12], hat: every(4, 2) }),
  });
  return choice('Where is the drop?', 'In which bar does the drop land?', [{ label: 'the clip', song: clip }], ['Bar 2', 'Bar 3', 'Bar 4'], k - 1, {
    text: 'It plays once.',
    hint: 'Listen for the snare speeding up, a gap, then the bar where everything comes back at once.',
    answer: `Bar ${k + 1}.`,
    why: `Bar ${k} builds with a fast snare and ends in a beat of silence; bar ${k + 1} brings the kick and bass back together.`,
    reveal: { song: clip, parts: [{ part: 'lane' }] },
  });
};

const introOutro: Lesson = {
  ...info('intro-outro'),
  listen: {
    title: 'A synthwave intro: who comes in, and when',
    text: ['Bars 1 to 4 are the intro. Listen for what joins at bar 5.'],
    song: styleTrack('synthwave', [0, 1], { bars: 8 }),
    parts: [{ part: 'apart' }],
  },
  learn: {
    title: 'Start small, end small',
    text: [
      'An **intro** sets the mood before the beat arrives: often the chords alone, or the drums alone.',
      'An **outro** does the reverse. Parts drop out one by one, or everything stops on one last chord.',
      'Here the chords play alone for a bar, the band plays two, then the drums drop out for the last.',
    ],
    song: bandSong({ bars: 4, chords: [0, 1, 2, 3], drums: [1, 2], bass: [1, 2, 3], lead: [1, 2] }),
    parts: [{ part: 'lane' }],
  },
  try: {
    title: 'Give this loop an intro and an outro',
    text: ['Press a block, then **Clear** to empty it.'],
    song: bandSong({ bars: 4, chords: [0, 1, 2, 3], drums: [0, 1, 2, 3], bass: [0, 1, 2, 3], lead: [1, 2] }),
    parts: [{ part: 'lane', pick: true }, { part: 'tools', track: T.drums, tools: ['clear', 'copy'] }],
    goals: [
      goal('Intro, bar 1: chords, but no drums', (s) => countIn(s, T.drums, 0) === 0 && countIn(s, T.chords, 0) > 0, (s) => clearBlock(s, T.drums, 0)),
      goal('Bars 2 and 3: the drums are in', (s) => countIn(s, T.drums, 1) > 0 && countIn(s, T.drums, 2) > 0, (s) => rowGoal('', T.drums, 'kick', [0, 4], countIn(s, T.drums, 1) ? 2 : 1).fix(s)),
      goal('Outro, bar 4: the drums drop out, the chords stay', (s) => countIn(s, T.drums, 3) === 0 && countIn(s, T.chords, 3) > 0, (s) => clearBlock(s, T.drums, 3)),
    ],
  },
  check: [at(drumsComeIn, 1), at(drumsComeIn, 3), at(countParts, 2)],
  learned: ['An intro holds parts back so the beat lands when it arrives.', 'An outro takes parts away, or stops on one last chord.'],
  studio: 'In the Studio, press a bar number and **Name a section from here** to mark the intro and outro. Clearing or muting a block on its bar takes one part out for just those bars.',
  readMore: [
    'DJs like intros and outros with only drums, so two songs can be mixed together. Radio edits often cut the intro to a few seconds.',
    'A "cold" ending stops dead on a hit. A fade-out gets quieter until it\'s gone. The Studio\'s **Stop** effect slows the end of a song to a halt.',
  ],
  practice: { label: 'When does it come in?', makers: [drumsComeIn, countParts] },
};

/** A four-bar build and drop: hats, a snare speeding up, a gap, then everything. */
function buildDrop(): Song {
  return bandSong({
    bars: 4, grid: 16, bpm: 126, drums: [0, 1, 2, 3], bass: [3], chords: [0, 1, 2, 3], lead: [3],
    drumBar: (b) => (b === 0 ? { kick: every(4), snare: every(4).filter((i) => i % 8 === 4) } : b === 1 ? { kick: every(4), snare: every(2) } : b === 2 ? { snare: all16.filter((i) => i < 12) } : { kick: every(4), clap: [4, 12], hat: every(4, 2) }),
  });
}

const buildDropLesson: Lesson = {
  ...info('build-drop'),
  listen: {
    title: 'An EDM build and drop',
    text: ['The snare speeds up for four bars, the music stops for one beat, then the drop hits. Mute the drums in the build: the tension goes.'],
    song: styleTrack('edm', [1, 2], { bars: 8 }),
    parts: [{ part: 'apart' }],
  },
  learn: {
    title: 'Tension, a gap, then release',
    text: [
      'A **build-up** adds tension: the snare gets faster, parts drop away, a riser sweeps up.',
      'Right before the **drop**, everything stops for a beat. That gap makes the drop land.',
      'The drop brings the kick and bass back together on beat 1.',
    ],
    song: buildDrop(),
    parts: [{ part: 'lane' }, { part: 'count' }],
  },
  try: {
    title: 'Make the build stop, then drop',
    text: ['Bar 3 is the end of the build. Press it to open its grid, then bar 4.'],
    song: bandSong({
      bars: 4, grid: 16, bpm: 126, drums: [0, 1, 2, 3], bass: [3], chords: [0, 1, 2, 3], lead: [3],
      drumBar: (b) => (b === 0 ? { kick: every(4), snare: [4, 12] } : b === 1 ? { kick: every(4), snare: every(2) } : b === 2 ? { snare: all16 } : { clap: [4, 12], hat: every(4, 2) }),
    }),
    parts: [{ part: 'lane', pick: true }],
    goals: [
      goal('Bar 3: silence on beat 4 (no drums on its last four squares)', (s) => [12, 13, 14, 15].every((i) => !['snare', 'kick', 'hat'].some((r) => hitsOf(s, T.drums, r, 2).includes(i))), (s) => {
        for (const r of ['snare', 'kick', 'hat']) {
          const i = hitsOf(s, T.drums, r, 2).find((x) => x >= 12);
          if (i !== undefined) return setHit(s, T.drums, r, i, false, 2);
        }
        return s;
      }),
      rowGoal('Bar 4, the drop: kick on every beat', T.drums, 'kick', every(4), 3),
    ],
  },
  check: [at(whereDrop, 1), at(whereDrop, 3), at(whichBar, 3)],
  learned: ['A build adds tension: faster hits, fewer parts.', 'A beat of silence before the drop makes it land.'],
  studio: 'In the Studio the **Rise**, **Sweep** and **Swell** effects build tension over a run of bars, and **Roll** speeds up a snare. The EDM starter has a Build section to take apart.',
  readMore: [
    'Builds work on the ear\'s expectations. Once the snare starts doubling, you know something is coming; the longer it waits, the bigger the release.',
    'Taking the bass out during the build makes the drop feel heavier when it comes back. Many producers also cut the low end of the chords for the build.',
  ],
  practice: { label: 'Where is the drop?', makers: [whereDrop] },
};

const partsInOut: Lesson = {
  ...info('parts-in-out'),
  listen: {
    title: 'A techno groove: take parts away',
    text: ['Mute the bass, then the stabs. The groove empties. Bring them back one at a time and hear the energy climb.'],
    song: styleTrack('techno', [1], { bars: 4 }),
    parts: [{ part: 'apart' }],
  },
  learn: {
    title: 'Energy is what\'s playing',
    text: [
      'The quickest way to change a song\'s energy is to add or take away a part.',
      'Here one instrument joins each bar: drums, then bass, then chords, then the lead.',
      'Long dance tracks change very little else. They keep the loop and move parts in and out.',
    ],
    song: bandSong({ bars: 4, drums: [0, 1, 2, 3], bass: [1, 2, 3], chords: [2, 3], lead: [3] }),
    parts: [{ part: 'lane' }],
  },
  try: {
    title: 'Bring the parts in one at a time',
    text: ['Every part plays in every bar. Press a block and **Clear** it to take that part out of that bar.'],
    song: bandSong({ bars: 4, drums: [0, 1, 2, 3], bass: [0, 1, 2, 3], chords: [0, 1, 2, 3], lead: [0, 1, 2, 3] }),
    parts: [{ part: 'lane', pick: true }, { part: 'tools', track: T.drums, tools: ['clear'] }],
    goals: [1, 2, 3].map((n, b) =>
      goal(`Bar ${b + 1}: ${n === 1 ? 'one instrument' : `${n} instruments`}`, (s) => playingIn(s, b).length === n, (s) => {
        const extra = playingIn(s, b).filter((id) => id !== T.drums).at(-1);
        return extra ? clearBlock(s, extra, b) : s;
      }),
    ).concat([goal('Bar 4: all four', (s) => playingIn(s, 3).length === 4, (s) => s)]),
  },
  check: [at(whichCameIn, 1), at(countParts, 2), at(countParts, 4)],
  learned: ['Adding a part lifts the energy; taking one away lets it breathe.', 'Many tracks keep one loop and move parts in and out.'],
  studio: 'In the Studio, **M** and **S** in the mixer mute or solo an instrument for the whole song; tapping a block mutes just that block, so a part can drop out for a few bars.',
  readMore: [
    'Listen to a club track with a timer: something changes every 8 or 16 bars, almost always a part coming in or going out.',
    'A breakdown takes away the drums and bass and leaves the chords or a pad. When the beat comes back, it feels new even though it\'s the same loop.',
  ],
  practice: { label: 'What came in?', makers: [whichCameIn, countParts] },
};

/* ---------- Sounds for a style ---------- */

const SWAP: Record<string, string> = { drums: 'Chip', bass: 'Chip', lead: 'Chip' };
function swapped(s: Song): Song {
  let out = s;
  for (const t of s.tracks) if (SWAP[t.type]) out = setSound(out, t.id, SWAP[t.type]!);
  return out;
}
const SYNTH = (): Song => styleTrack('synthwave', [2], { bars: 4 });

const whichStyle: Maker = (d, rng) => {
  const names = d <= 2 ? ['house', 'trap', 'lo-fi'] : ['house', 'trap', 'lo-fi', 'synthwave'];
  const label: Record<string, string> = { house: 'House', trap: 'Trap', 'lo-fi': 'Lo-fi', synthwave: 'Synthwave' };
  const id = pick(rng, names);
  const clip = styleTrack(id, [id === 'trap' ? 1 : id === 'synthwave' ? 2 : id === 'house' ? 1 : 1], { bars: 2 });
  return choice('Which style?', 'Which style is this?', [{ label: 'the clip', song: clip }], names.map((n) => label[n]!), names.indexOf(id), {
    hint: 'Listen to the drums first, then the sounds: dusty and soft, deep and booming, bright and retro, or warm and steady?',
    answer: `${label[id]}.`,
    why: 'A style is a groove, a tempo and a set of sounds that go together.',
    reveal: { song: clip, parts: [{ part: 'apart' }] },
  });
};

const styleSounds: Lesson = {
  ...info('style-sounds'),
  listen: {
    title: 'Synthwave, then the same notes on chip sounds',
    text: ['Switch while it plays. Every note is the same; only the sounds changed.'],
    song: SYNTH(),
    examples: [
      { label: 'Synthwave sounds', song: SYNTH() },
      { label: 'Chip sounds', song: swapped(SYNTH()) },
    ],
    parts: [{ part: 'apart' }],
  },
  learn: {
    title: 'A style is partly its sounds',
    text: [
      'Each style has sounds it leans on: a booming **808** in trap, a **Supersaw** lead in EDM, dusty drums in lo-fi.',
      'Swap the sounds and the same notes move to another style.',
      'Pick the drums first. The kit sets the mood more than anything else.',
    ],
    song: SYNTH(),
    parts: [{ part: 'sounds', track: T.drums }],
  },
  try: {
    title: 'Turn this beat into trap',
    text: ['Same notes. Change the drum kit and the bass.'],
    song: song({ bpm: 140, grid: 16, prog: [0, 0, 5, 5] }, [
      { id: T.drums, block: beat(16, GROOVE_LIBRARY.Trap!.hits, ['ohat', 'hat', 'snare', 'kick']), rows: ['ohat', 'hat', 'snare', 'kick'] },
      { id: T.bass, block: tune(16, [0, null, null, 0, null, null, null, null, 5, null, null, null, null, null, 4, null]) },
    ]),
    parts: [{ part: 'sounds', track: T.drums }, { part: 'sounds', track: T.bass }],
    goals: [
      goal('Drums: the Trap kit', (s) => trackById(s, T.drums)?.soundName === 'Trap', (s) => setSound(s, T.drums, 'Trap')),
      goal('Bass: the 808', (s) => trackById(s, T.bass)?.soundName === '808', (s) => setSound(s, T.bass, '808')),
    ],
  },
  check: [at(whichStyle, 1), at(whichStyle, 3)],
  learned: ['Each style leans on its own sounds.', 'Swapping the sounds moves the same notes to another style.'],
  studio: 'In the Studio, press an instrument\'s name to open its sounds. Each style in **New song** starts on sounds picked for it.',
  readMore: [
    'Producers keep "sound packs" for each style for this reason. The Studio\'s sounds are grouped the same way: some are made for a style.',
    'Tempo and groove matter too. An 808 at 124 BPM with a four-floor kick sounds more like house than trap.',
  ],
  practice: { label: 'Which style?', makers: [whichStyle] },
};

/* ---------- Project: your first track ---------- */

function trackStart(): Song {
  const parts = (['drums', 'bass', 'chords', 'lead'] as const).map((id) => ({
    id,
    bars: Array.from({ length: 4 }, () => (id === 'drums' ? beat(16, {}) : tune(16, []))),
  }));
  return song({ bpm: 124, grid: 16, prog: [0, 0, 5, 5], guide: true, bars: 4, title: 'My first track' }, parts);
}

const drumsAt = (s: Song, bar: number, from: number, to: number): number =>
  ['kick', 'snare', 'hat', 'clap'].reduce((n, r) => n + hitsOf(s, T.drums, r, bar).filter((i) => i >= from && i < to).length, 0);

const firstTrack: Lesson = {
  ...info('first-track'),
  listen: {
    title: 'A finished EDM track',
    text: ['An intro, a build and a drop. Mute and solo the parts to see what each section uses.'],
    song: styleTrack('edm', [0, 1, 2], { bars: 12 }),
    parts: [{ part: 'apart' }],
  },
  learn: {
    title: 'Your track, section by section',
    text: [
      '**Intro**, bar 1: chords or a tune, no kick yet.',
      '**Groove**, bar 2: the beat comes in. **Build**, bar 3: the snare speeds up, then stops for its last beat.',
      '**Drop**, bar 4: kick and bass together on beat 1.',
    ],
    song: buildDrop(),
    parts: [{ part: 'lane' }],
  },
  try: {
    title: 'Make your first track',
    text: ['Press a block to open its grid. There is no single right answer: each line ticks when it is true.'],
    song: trackStart(),
    parts: [{ part: 'lane', pick: true }, { part: 'tools', track: T.drums, tools: ['copy', 'clear', 'useChords'] }, { part: 'tempo' }, { part: 'chords', ideas: true }],
    goals: [
      goal('Intro, bar 1: something plays, but no kick', (s) => (countIn(s, T.chords, 0) + countIn(s, T.lead, 0) + countIn(s, T.bass, 0)) > 0 && hitsOf(s, T.drums, 'kick', 0).length === 0, (s) => {
        const k = hitsOf(s, T.drums, 'kick', 0)[0];
        if (k !== undefined) return setHit(s, T.drums, 'kick', k, false, 0);
        const b = blockAt(trackById(s, T.chords)!, 0);
        return b ? useChords(s, T.chords, b.id) : s;
      }),
      goal('Groove, bar 2: a beat of three hits or more', (s) => countIn(s, T.drums, 1) >= 3, (s) => rowGoal('', T.drums, 'kick', every(4), 1).fix(s)),
      goal('Build, bar 3: four snares or more in its first three beats', (s) => hitsOf(s, T.drums, 'snare', 2).filter((i) => i < 12).length >= 4, (s) => {
        const i = every(2).find((x) => x < 12 && !hitsOf(s, T.drums, 'snare', 2).includes(x));
        return i === undefined ? s : setHit(s, T.drums, 'snare', i, true, 2);
      }),
      goal('Then silence: no drums on bar 3\'s last beat', (s) => drumsAt(s, 2, 12, 16) === 0, (s) => {
        for (const r of ['kick', 'snare', 'hat', 'clap']) {
          const i = hitsOf(s, T.drums, r, 2).find((x) => x >= 12);
          if (i !== undefined) return setHit(s, T.drums, r, i, false, 2);
        }
        return s;
      }),
      goal('Drop, bar 4: kick and bass together on beat 1', (s) => hitsOf(s, T.drums, 'kick', 3).includes(0) && rowsAt(s, T.bass, 0, 3).length > 0, (s) =>
        hitsOf(s, T.drums, 'kick', 3).includes(0) ? setHit(s, T.bass, 0, 0, true, 3) : setHit(s, T.drums, 'kick', 0, true, 3)),
    ],
  },
  check: [],
  learned: ['A track moves through sections: intro, groove, build, drop.', 'Holding parts back and bringing them in together is what makes a drop land.'],
  studio: 'Everything you used is in the Studio. **New song** offers every style with its sections already laid out, and **Name a section from here** on a bar number labels your own.',
  readMore: [
    'Most dance tracks are longer versions of this: an 8- or 16-bar intro, a groove, a breakdown, a build and a drop, then the same again.',
    'When you start from a style in the Studio, its sections are named on the bar numbers. Take one apart the way the lessons did and you\'ll see how it\'s built.',
  ],
};

export const BEATS: Lesson[] = [accents, offBeat, swing, fills, grooves, copyBeat, bassLines, introOutro, buildDropLesson, partsInOut, styleSounds, firstTrack];

