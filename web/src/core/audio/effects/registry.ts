/* The effects a song can use. An effect is catalog data with a name, a small mark, one
   main amount and at most one extra control. The same item can be put on a step,
   a bar, a block, an instrument, a bar of the song or the whole song
   (core/song/effects.ts decides which one is heard where).

   Two kinds:
   - sound effects change the audio of the instrument while they apply
     (rendered by platform/strudel/audio/effects.ts inserts);
   - note and pattern effects change how the notes are played or arranged
     (`note` hooks shape a hit; pattern effects are applied in platform/strudel/schedule.ts). */

import type { EffectUse } from '../../song/types';
import type { StepEvent } from '../sequencer';
import { drawings, type DrawEffect } from './drawing';
import * as sound from './sound';

export type EffectKind = 'sound' | 'notes';
export const EFFECT_GROUPS = ['Tone', 'Space', 'Groove', 'Build-ups and endings', 'Notes', 'Pattern'] as const;
type Group = (typeof EFFECT_GROUPS)[number];
export type EffectScope = 'song' | 'songBar' | 'track' | 'run' | 'block' | 'bar' | 'step';

export interface EffectDef {
  id: string;
  label: string;
  /** Two or three words, shown on the chip picker (design board). */
  blurb: string;
  kind: EffectKind;
  group: Group;
  mark: string;
  solid?: boolean;
  draw?: DrawEffect;
  scopes?: readonly EffectScope[];
  /** How it is applied to a note hit. */
  note?: (use: EffectUse, event: StepEvent) => void;
  /** Longer help for "What's this?". */
  help: string;
  /** Amount for a new use, 0 to 1. */
  amount: number;
  /** What the amount does, as a knob label. */
  amountLabel: string;
  /** The one extra control, if any. */
  extra?: { label: string; help: string; default: number; words(v: number): string };
  /** The amount in plain words, as under every knob. */
  words(v: number): string;
  /** Only for instruments that play notes (not drums). */
  notesOnly?: boolean;
  /** Existing effects were already allowed on drum targets even when they did nothing there. */
  skipDrums?: boolean;
}

const EFFECTS: Record<string, EffectDef> = Object.create(null);
const ORDER: string[] = [];

export function defineEffect(def: EffectDef): EffectDef {
  if (EFFECTS[def.id]) throw new Error('effect defined twice: ' + def.id);
  EFFECTS[def.id] = def;
  ORDER.push(def.id);
  def.draw ??= (drawings as Record<string, DrawEffect>)[def.id];
  return def;
}

export function effect(id: string): EffectDef | undefined {
  return EFFECTS[id];
}

/** Every effect, in picker order. */
export function allEffects(): EffectDef[] {
  return ORDER.map((id) => EFFECTS[id]!);
}

const pick = (v: number, words: readonly string[]): string => words[sound.choiceIndex(v, words.length)]!;
const pct = (v: number): string => Math.round(v * 100) + '%';
const bars = ['bar', 'block', 'songBar', 'run'] as const;
const aboveStep = ['bar', 'block', 'songBar', 'run', 'song', 'track'] as const;
const extra = (label: string, help: string, values: readonly string[], initial = 0) =>
  ({ label, help, default: initial, words: (v: number) => pick(v, values) });

/* ---------- sound effects ---------- */

defineEffect({
  id: 'echo',
  label: 'Echo',
  blurb: 'Repeats that fade',
  kind: 'sound',
  group: 'Space',
  mark: 'M3 8h.02M5 4.5a5 5 0 0 1 0 7M8 2.5a8 8 0 0 1 0 11M11.5 1a11 11 0 0 1 0 14',
  help: 'Sends this stretch into an echo of its own, so the repeats ring on after it ends. Amount is how loud the repeats are; Time is how far apart they are.',
  amount: 0.5,
  amountLabel: 'Amount',
  extra: { label: 'Time', help: 'How far apart the repeats are: from a sixteenth to a half note.', default: 0.5, words: (v) => sound.ECHO_TIMES[sound.echoTimeIndex(v)]!.label },
  words: (v) => pick(v, ['faint', 'soft', 'clear', 'loud']),
});

defineEffect({
  id: 'crush',
  label: 'Crush',
  blurb: 'Gritty, lo-fi',
  kind: 'sound',
  group: 'Tone',
  mark: 'M1.5 13V10H5V7h3.5V4H12V1.5',
  help: 'Makes the sound coarser, like an old sampler. More amount, fewer levels and more grit.',
  amount: 0.5,
  amountLabel: 'Grit',
  words: (v) => pick(v, ['light', 'gritty', 'crunchy', 'broken']),
});

defineEffect({
  id: 'drive',
  label: 'Drive',
  blurb: 'Warm and loud',
  kind: 'sound',
  group: 'Tone',
  mark: 'M1 9l3-5 3 8 3-9 2.5 6 2.5-3',
  help: 'Pushes the sound until it starts to break up, which makes it warmer and louder.',
  amount: 0.5,
  amountLabel: 'Drive',
  words: (v) => pick(v, ['warm', 'hot', 'fuzzy', 'torn']),
});

defineEffect({
  id: 'muffle',
  label: 'Muffle',
  blurb: 'As if behind a wall',
  kind: 'sound',
  group: 'Tone',
  mark: 'M1 6c3 0 3 4 7 4s4-4 7-4M2 13h12',
  help: 'Takes the top off the sound, as if it were in the next room. More amount, more muffled.',
  amount: 0.5,
  amountLabel: 'Amount',
  words: (v) => pick(v, ['dull', 'muffled', 'next door', 'under water']),
});

defineEffect({
  id: 'thin', label: 'Thin', blurb: 'Less low end', kind: 'sound', group: 'Tone',
  mark: 'M1.5 13.5C5 13.5 5.5 4 9 4h5.5',
  help: 'Takes the bottom off so the kick and bass have room.', amount: 0.45, amountLabel: 'Amount', words: pct,
});
defineEffect({
  id: 'dust', label: 'Dust', blurb: 'Old record crackle', kind: 'sound', group: 'Tone',
  mark: 'M3 4h.1M9 3h.1M13 6h.1M5 9h.1M10 10h.1M3.5 13.5h.1M13 13h.1', scopes: ['song', 'songBar', 'track', 'run'],
  help: 'Adds the quiet crackle and hiss of an old record under the music.', amount: 0.32, amountLabel: 'Amount', words: pct,
});
defineEffect({
  id: 'hall', label: 'Hall', blurb: 'A big space', kind: 'sound', group: 'Space',
  mark: 'M2 14V8a6 6 0 0 1 12 0v6M5.5 14V9.5a2.5 2.5 0 0 1 5 0V14',
  help: 'Sends this stretch into a space of its own. The tails ring beyond the stretch.', amount: 0.45, amountLabel: 'Amount', words: pct,
  extra: extra('Size', 'A room dies away quickly. A cave rings the longest.', sound.HALL_SIZES.map((size) => size.name), 0.5),
});
defineEffect({
  id: 'spread', label: 'Spread', blurb: 'Wider, both sides', kind: 'sound', group: 'Space',
  mark: 'M8 3v10M1.5 8H5M11 8h3.5M3.5 6 1.5 8l2 2M12.5 6l2 2-2 2',
  help: 'Makes a wavering copy on each side for a wider stereo sound.', amount: 0.5, amountLabel: 'Width', words: pct,
});
defineEffect({
  id: 'pan', label: 'Pan', blurb: 'Left or right', kind: 'sound', group: 'Space',
  mark: 'M2 8h12M4.5 5.5 2 8l2.5 2.5M11 7v2',
  help: 'Moves the sound to one side, or sways from side to side with the beat.', amount: 0.6, amountLabel: 'Amount', words: pct,
  extra: extra('Direction', 'Which way the sound moves across the speakers.', ['Left', 'Right', 'Sway'], 0.5),
});
defineEffect({
  id: 'swirl', label: 'Swirl', blurb: 'Slow sweeping swoosh', kind: 'sound', group: 'Space',
  mark: 'M8 8.5a1.2 1.2 0 1 1 1.2-1.2 3 3 0 1 1-3-3 5.2 5.2 0 1 1-5 6', scopes: aboveStep,
  help: 'A phaser moves through the sound in time with the song.', amount: 0.55, amountLabel: 'Amount', words: pct,
});
defineEffect({
  id: 'pump', label: 'Pump', blurb: 'Ducks on the beat', kind: 'sound', group: 'Groove',
  mark: 'M1 4l3 8c1.2-5 2.8-8 4-8l3 8c1.2-5 2.8-8 4-8', scopes: aboveStep, skipDrums: true,
  help: 'Dips the sound on each beat and lets it swell back. Follow Kick to duck only when a kick actually plays.', amount: 0.6, amountLabel: 'Depth', words: pct,
  extra: extra('Follow', 'Which hits make the sound dip.', ['Beat', 'Kick']),
});
defineEffect({
  id: 'chop', label: 'Chop', blurb: 'Cut on and off', kind: 'sound', group: 'Groove',
  mark: 'M1 12V4h3.5v8H8V4h3.5v8H15',
  help: 'Cuts the sound on and off in time.', amount: 0.75, amountLabel: 'Depth', words: pct,
  extra: extra('Rate', 'How often the sound cuts in and out.', sound.CHOP_RATES.map((rate) => rate.name), 0.5),
});
defineEffect({
  id: 'sweep', label: 'Sweep', blurb: 'Opens up over time', kind: 'sound', group: 'Build-ups and endings',
  mark: 'M2 13.5 13 3M8.5 3H13v4.5', scopes: bars,
  help: 'Moves a filter over the bars it covers. Reveal the high end, close it down, or thin out the bass.', amount: 0.65, amountLabel: 'Amount', words: pct,
  extra: extra('Direction', 'How the filter moves along the stretch.', ['Open', 'Close', 'Thin']),
});
defineEffect({
  id: 'rise', label: 'Rise', blurb: 'Whoosh that builds', kind: 'sound', group: 'Build-ups and endings',
  mark: 'M2 13c5 0 8-3 11-10M3 10h1M6 7.5h1M9 5h1', scopes: bars,
  help: 'Brings up a rushing sound over the stretch, ready for a drop.', amount: 0.7, amountLabel: 'Amount', words: (v) => pick(v, ['faint', 'soft', 'big', 'huge']),
});
defineEffect({
  id: 'swell', label: 'Swell', blurb: 'Rises from silence', kind: 'sound', group: 'Build-ups and endings',
  mark: 'M2 8 14 2.5M2 8l12 5.5', scopes: bars,
  help: 'Fades a stretch in, or fades it out for an ending. Full amount starts or ends at silence.', amount: 1, amountLabel: 'Amount', words: pct,
  extra: extra('Direction', 'Which end of the stretch fades.', ['Fade in', 'Fade out']),
});
defineEffect({
  id: 'stop', label: 'Stop', blurb: 'Slows to a halt', kind: 'sound', group: 'Build-ups and endings',
  mark: 'M2 3.5c6 0 9 3 12 10M12 13.5h2.5', scopes: bars,
  help: 'Slows and lowers the audio over the stretch, like stopping a running tape.', amount: 1, amountLabel: 'Amount', words: pct,
});

/* ---------- note effects ---------- */

defineEffect({
  id: 'loud',
  label: 'Loud',
  blurb: 'Harder hits',
  kind: 'notes',
  group: 'Notes',
  mark: 'M8 2l6 11H2z',
  solid: true,
  note: (use, event) => { event.velocity = (event.velocity ?? 1) * velocityOf(use.amount, 0); },
  help: 'Plays these notes harder. An accent: use it on a step or a bar.',
  amount: 0.5,
  amountLabel: 'How much',
  words: (v) => '+' + pct(v),
});

defineEffect({
  id: 'soft',
  label: 'Soft',
  blurb: 'Gentler hits',
  kind: 'notes',
  group: 'Notes',
  mark: 'M8 5.8a3.2 3.2 0 1 0 0 6.4a3.2 3.2 0 1 0 0-6.4',
  solid: true,
  note: (use, event) => { event.velocity = (event.velocity ?? 1) * velocityOf(0, use.amount); },
  help: 'Plays these notes more gently, for ghost notes and quiet passages.',
  amount: 0.5,
  amountLabel: 'How much',
  words: (v) => '−' + pct(v * 0.8),
});

defineEffect({
  id: 'roll',
  label: 'Roll',
  blurb: 'Fast repeats',
  kind: 'notes',
  group: 'Notes',
  mark: 'M3 3v10M8 3v10M13 3v10',
  note: (use, event) => { event.repeats = rollRepeats(use.amount); },
  help: 'Plays each note two, three or four times inside its step, like a drum roll or a stutter.',
  amount: 0.5,
  amountLabel: 'Repeats',
  words: (v) => rollRepeats(v) + ' times',
});

defineEffect({
  id: 'octave',
  label: 'Octave up',
  blurb: 'An octave higher',
  kind: 'notes',
  group: 'Notes',
  mark: 'M8 14V3M3.5 7.5 8 3l4.5 4.5',
  note: (use, event) => {
    if (Array.isArray(event.what)) event.what = event.what.map((n) => n + octaveShift(use.amount));
  },
  help: 'Plays these notes one octave higher; past halfway, two octaves. Drums are not changed.',
  amount: 0.25,
  amountLabel: 'Octaves',
  words: (v) => (octaveShift(v) === 24 ? 'two octaves' : 'one octave'),
  notesOnly: true,
});

defineEffect({
  id: 'arp', label: 'Arp', blurb: 'Chord notes in turn', kind: 'notes', group: 'Notes',
  mark: 'M2 13.5h3v-3.5h3V6.5h3V3h3', notesOnly: true, skipDrums: true,
  help: 'Plays the notes of a chord in turn. Amount spreads them farther apart inside the step.', amount: 0.7, amountLabel: 'Amount', words: pct,
  extra: extra('Order', 'Which way the notes travel.', ['Up', 'Down', 'Up and down']),
  note: (use, event) => {
    if (!Array.isArray(event.what) || event.what.length < 2) return;
    const order = sound.choiceIndex(use.extra ?? 0, 3);
    const ascending = [...event.what].sort((a, b) => a - b);
    event.what = order === 1 ? ascending.reverse() : order === 2 ? ascending.concat(ascending.slice(1, -1).reverse()) : ascending;
    event.arp = use.amount;
  },
});
defineEffect({
  id: 'dive', label: 'Dive', blurb: 'Notes fall in pitch', kind: 'notes', group: 'Notes',
  mark: 'M2 3c6 0 8 3 10 9.5M8.5 12.5H12.5V8.5', notesOnly: true, skipDrums: true, scopes: ['step', 'bar', 'block', 'track', 'run'],
  help: 'Bends the pitch down as each note plays. Turn it up for a bigger fall.', amount: 0.52, amountLabel: 'Depth', words: pct,
  note: (use, event) => { if (Array.isArray(event.what)) event.dive = 12 * use.amount; },
});

/* Strudel transformations act on whole phrases before the note and voice controls. */
export const everyBars = (amount: number) => 2 + Math.round(6 * amount);
for (const [id, label, blurb, help] of [
  ['backwards', 'Backwards', 'Reverse the rhythm', 'Reflect the hits across each bar. The amount turns the reversal on.'],
  ['chance', 'Chance', 'Leave notes out', 'The chance that a hit is left out on this pass.'],
  ['every', 'Every few', 'A periodic fill', 'Double the speed on the last bar of each group.'],
] as const) {
  defineEffect({
    id, label, blurb, help, group: 'Pattern', kind: 'notes', scopes: ['song', 'songBar', 'track', 'run', 'block', 'bar'],
    mark: 'M2 3h12L9 8M14 13H2l5-5', amountLabel: id === 'every' ? 'Interval' : id === 'chance' ? 'Chance' : 'Reverse',
    amount: id === 'chance' ? 0.25 : id === 'every' ? 0.333 : 1,
    // Every other effect treats amount 0 as off (effectsAt drops amount <= 0); keep that rule here too.
    words: (v) => id === 'every' ? (v > 0 ? 'Every ' + everyBars(v) + ' bars' : 'Off') : id === 'chance' ? pct(v) : v ? 'On' : 'Off',
    draw: (amount) => ({ bars: Array.from({ length: 8 }, (_, i) => ({
      x: i / 8 + 0.02, h: id === 'backwards' ? (8 - i) / 8 : id === 'every' ? ((i + 1) % everyBars(amount) ? 0.3 : 1) : 1,
      faint: id === 'chance' && (i * 3) % 8 < amount * 8,
    })) }),
  });
}

/* ---------- numbers shared by the sequencer and the engine ---------- */

/** Loud and Soft as a velocity factor. Loud: up to twice as hard (+6 dB). Soft: down to a fifth. */
export function velocityOf(loud: number, soft: number): number {
  return (1 + loud) * (1 - 0.8 * soft);
}

/** How many times Roll plays each note in its step. */
export function rollRepeats(v: number): number {
  return v < 1 / 3 ? 2 : v < 2 / 3 ? 3 : 4;
}

/** Octave up, in semitones. */
export function octaveShift(v: number): number {
  return v > 0.5 ? 24 : 12;
}

export { ECHO_TIMES, echoTimeIndex } from './sound';
