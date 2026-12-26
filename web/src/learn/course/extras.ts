/* Extras: sound, effects and mixing. Optional, with their own progress; the main path does not
   need them (DEC-017). They use the Studio's sound knobs, effects and loudness sliders. */
import { addEffect, effectsOn, removeEffect } from '../../core/song/effects';
import { setSoundParam, setVolume } from '../../core/song/actions';
import type { Song } from '../../core/song/types';
import { brighterClip, louderPart, soundSong, whichEffect } from './ask-pitch';
import { at } from './foundations';
import { beat, goal, song, T } from './songs';
import { info } from './outline';
import type { Lesson } from './types';

const leadSound = (s: Song, key: string): number => {
  const v = s.tracks.find((t) => t.id === T.lead)?.sound[key];
  return typeof v === 'number' ? v : 0;
};
const leadFx = (s: Song): string[] => effectsOn(s, { level: 'track', trackId: T.lead }).map((f) => f.type);
const vol = (s: Song, id: string): number => s.tracks.find((t) => t.id === id)?.vol ?? 0;

function mixSong(): Song {
  const lead = soundSong().tracks[0]!.blocks[0]!.pattern;
  return song({ bpm: 100, grid: 8 }, [
    { id: T.drums, block: beat(8, { kick: [0, 4], snare: [2, 6], hat: [0, 1, 2, 3, 4, 5, 6, 7] }) },
    { id: T.lead, block: lead },
  ]);
}

const shapeSound: Lesson = {
  ...info('shape-sound'),
  listen: {
    title: 'One tune, three knobs',
    text: ['Play the tune and turn each knob while it plays.'],
    song: soundSong(),
    parts: [{ part: 'sound', track: T.lead, params: ['bright', 'attack', 'release'] }],
  },
  learn: {
    title: 'What the knobs change',
    text: [
      '**Brightness** is how sharp or soft the sound is: bright sounds buzz, dark ones are round.',
      '**Fade in** is how quickly each note reaches full volume. **Ring out** is how long it lingers after.',
      'The same tune can sound like a pluck, a bell or a soft pad.',
    ],
    song: soundSong(),
    parts: [{ part: 'sound', track: T.lead, params: ['bright', 'attack', 'release'] }],
  },
  try: {
    title: 'Make it soft and slow, then sharp and short',
    song: soundSong(),
    parts: [{ part: 'sound', track: T.lead, params: ['bright', 'attack', 'release'] }],
    goals: [
      { ...goal('Soft and slow: dark, with a slow fade in', (s) => leadSound(s, 'bright') <= 0.3 && leadSound(s, 'attack') >= 0.5, (s) => setSoundParam(setSoundParam(s, T.lead, 'bright', 0.2), T.lead, 'attack', 0.6)), sticky: true },
      { ...goal('Sharp and short: bright, no fade in, a short ring', (s) => leadSound(s, 'bright') >= 0.7 && leadSound(s, 'attack') <= 0.1 && leadSound(s, 'release') <= 0.3, (s) => setSoundParam(setSoundParam(setSoundParam(s, T.lead, 'bright', 0.85), T.lead, 'attack', 0), T.lead, 'release', 0.2)), sticky: true },
    ],
  },
  check: [at(brighterClip, 1), at(brighterClip, 3)],
  learned: ['Brightness, Fade in and Ring out shape how a note sounds.', 'The same notes can sound like a pluck, a bell or a pad.'],
  studio: 'Press an instrument\'s name in the Studio to open its sound: the same knobs are there, with more one tap away.',
  readMore: ['Synth players call Fade in "attack" and Ring out "release". Together with how long a note holds, they are the envelope: the shape of a note\'s loudness over time.'],
  practice: { label: 'Hear the sound', makers: [brighterClip] },
};

const hearEffect: Lesson = {
  ...info('hear-effect'),
  listen: {
    title: 'Turn an effect on and off',
    text: ['Play the tune, then press an effect.'],
    song: addEffect(soundSong(), { level: 'track', trackId: T.lead }, 'echo'),
    parts: [{ part: 'effects', track: T.lead, types: ['echo', 'muffle', 'drive', 'crush'] }],
  },
  learn: {
    title: 'An effect changes a sound after it is made',
    text: [
      '**Echo** repeats the sound, quieter each time. **Muffle** takes the top off, as if behind a wall.',
      '**Drive** pushes it until it breaks up, warmer and louder. **Crush** makes it gritty.',
      'Amount is how much of the effect you hear.',
    ],
    song: soundSong(),
    parts: [{ part: 'effects', track: T.lead, types: ['echo', 'muffle', 'drive', 'crush'] }],
  },
  try: {
    title: 'Put Echo on, then swap it for Muffle',
    song: soundSong(),
    parts: [{ part: 'effects', track: T.lead, types: ['echo', 'muffle', 'drive', 'crush'] }],
    goals: [
      { ...goal('Echo on the lead', (s) => leadFx(s).includes('echo'), (s) => addEffect(s, { level: 'track', trackId: T.lead }, 'echo')), sticky: true },
      goal('Now only Muffle', (s) => leadFx(s).join() === 'muffle', (s) => {
        const on = effectsOn(s, { level: 'track', trackId: T.lead }).find((f) => f.type !== 'muffle');
        return on ? removeEffect(s, on.id) : addEffect(s, { level: 'track', trackId: T.lead }, 'muffle');
      }),
    ],
  },
  check: [at(whichEffect, 1), at(whichEffect, 3)],
  learned: ['An effect changes a sound after it is made.', 'Echo repeats, Muffle dulls, Drive warms and Crush adds grit.'],
  studio: 'In the Studio every block, bar and step can take an effect: look for **Effect on bar** under a block\'s grid, and the FX row for single steps.',
  readMore: ['Effects can sit on a whole instrument, one block, one bar or a single step. A little echo on the last note of a phrase is a classic trick.'],
  practice: { label: 'Which effect?', makers: [whichEffect] },
};

const balanceMix: Lesson = {
  ...info('balance-mix'),
  listen: {
    title: 'Drums and a lead, side by side',
    text: ['Play them and move each loudness slider.'],
    song: mixSong(),
    parts: [{ part: 'mix' }],
  },
  learn: {
    title: 'The mix',
    text: [
      'The **mix** is how loud each instrument is next to the others.',
      'The part that matters most, often the tune, should be easy to hear; the rest supports it.',
      'All the way left is silent; normal is the middle.',
    ],
    song: mixSong(),
    parts: [{ part: 'mix' }],
  },
  try: {
    title: 'Let the lead stand out',
    song: { ...mixSong(), tracks: mixSong().tracks.map((t) => ({ ...t, vol: t.id === T.lead ? -14 : 0 })) },
    parts: [{ part: 'mix' }],
    goals: [
      goal('The lead louder than the drums', (s) => vol(s, T.lead) > vol(s, T.drums), (s) => setVolume(s, T.lead, Math.max(vol(s, T.drums) + 3, -2))),
      goal('Neither one silent', (s) => vol(s, T.lead) > -36 && vol(s, T.drums) > -36, (s) => setVolume(s, vol(s, T.drums) <= -36 ? T.drums : T.lead, -8)),
    ],
  },
  check: [at(louderPart, 1), at(louderPart, 3)],
  learned: ['The mix is how loud each part is next to the others.', 'Make the most important part easy to hear.'],
  studio: 'The Studio\'s **Mix** opens the same loudness sliders, one per instrument, with mute and solo.',
  readMore: ['Mixing engineers often start with everything quiet, bring up the drums and bass, then fit the other parts around them.'],
  practice: { label: 'Which is louder?', makers: [louderPart] },
};

export const EXTRAS: Lesson[] = [shapeSound, hearEffect, balanceMix];
