import type { IdeaFeel } from '../patterns';
import type { ScaleId } from '../theory';

/** How full a section is. Quiet sections keep only a few drums, high ones add the lift,
    and a build rolls the snare faster bar by bar. */
export type Energy = 'low' | 'mid' | 'high' | 'build';

/** One note of a written phrase: a scale row (0 is the key's root, 7 the octave above), and its
    start and length in sixteenths counted from the first of four bars. A chords part takes only
    the time and plays the chord sounding there. A missing length uses the sound's own. */
export type PhraseNote = readonly [row: number, at: number, length?: number];

type Bar = readonly PhraseNote[];
/** Drum hits for one bar, in sixteenths, by drum row. */
export type DrumHits = Readonly<Record<string, readonly number[]>>;

export interface StylePart {
  instrument: string;
  sound: string;
  sections: readonly number[];
  volume: number;
  /** Four bars, played in the first four bars of each of its sections. */
  phrase?: readonly PhraseNote[];
  /** The next four bars of a longer section answer the phrase. */
  answer?: readonly PhraseNote[];
  /** Played instead in the loudest sections. */
  high?: readonly PhraseNote[];
}

export interface StyleDrums {
  groove: DrumHits;
  /** The rows kept in quiet sections and under a build. */
  quiet: readonly string[];
  /** Rows replaced in the loudest sections. */
  lift?: DrumHits;
  /** Rows replaced in the last bar of a section, leading into the next. */
  fill: DrumHits;
}

export interface StyleStarter {
  id: string;
  name: string;
  about: string;
  bpm: number;
  swing: number;
  key: number;
  scale: ScaleId;
  progression: readonly number[];
  sections: readonly (readonly [name: string, bars: number, energy: Energy])[];
  parts: readonly StylePart[];
  drums: StyleDrums;
  feel: IdeaFeel;
  effects: string;
  /** Section to audition, where the style's main instruments are in. */
  preview: number;
}

const part = (instrument: string, sound: string, volume: number, sections: number[], notes: Omit<StylePart, 'instrument' | 'sound' | 'volume' | 'sections'> = {}): StylePart =>
  ({ instrument, sound, volume, sections, ...notes });
/** Four bars into one phrase. */
const four = (...bars: Bar[]): PhraseNote[] => bars.flatMap((bar, i) => bar.map(([row, at, length]): PhraseNote => [row, at + 16 * i, length]));
/** A chord rhythm in one bar: start and length in sixteenths. */
const hits = (...bar: (readonly [at: number, length: number])[]): Bar => bar.map(([at, length]): PhraseNote => [0, at, length]);
const offbeats = [2, 6, 10, 14];
const eighths = [0, 2, 4, 6, 8, 10, 12, 14];
const beats = [0, 4, 8, 12];
const sustained = { at: beats, length: 4 };
const held = hits([0, 8], [8, 4], [12, 4]);

/* House, A minor over Am and Dm: offbeat bass, chord stabs, a piano for the break and drop. */
const houseBass: Bar = [[0, 2, 2], [0, 6, 2], [3, 10, 2], [3, 14, 2]];
const houseBassTurn: Bar = [[0, 2, 2], [7, 5, 1], [0, 6, 2], [3, 10, 2], [5, 13, 1], [3, 14, 2]];
const houseStab = hits([3, 2], [6, 2], [10, 2], [13, 2]);
const housePiano = hits([0, 3], [3, 3], [6, 2], [10, 3], [13, 3]);

/* Techno, A minor on one chord: a bass rolling between the kicks on the root, sliding only at a
   phrase end, and dub chord stabs. Glide joins a note only to a touching note of another pitch. */
const root = (...at: number[]): Bar => at.map((step): PhraseNote => [0, step, 1]);
const gallop = root(2, 3, 6, 7, 10, 11, 14, 15);
const rolling = root(1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15);
const stab = hits([3, 2], [10, 2]);

/* EDM, C major over Am, F and G: the build drops the kick and ends on a beat of silence; the drop
   brings a big kick, a bass between the kicks and the supersaw hook. */
const edmHook: Bar = [[7, 0, 3], [5, 3, 3], [2, 6, 2], [3, 8, 2], [5, 10, 2], [6, 12, 2], [4, 14, 2]];
const edmPulse: Bar = [[5, 0, 1], [5, 2, 1], [5, 4, 1], [7, 6, 1], [5, 8, 1], [5, 10, 1], [4, 12, 1], [4, 14, 1]];
const edmRoots: Bar = [[5, 0, 2], [5, 4, 2], [3, 8, 2], [4, 12, 2]];
const edmOffbeat: Bar = [[5, 2, 2], [5, 6, 2], [3, 10, 2], [4, 14, 2]];

/* Synthwave, A minor over Am, F and C. */
const pulse: Bar = [[0, 0, 1], [0, 2, 1], [0, 4, 1], [7, 6, 1], [5, 8, 1], [5, 10, 1], [2, 12, 1], [2, 14, 1]];
const retroA: Bar = [[4, 0, 6], [2, 6, 2], [5, 8, 4], [4, 12, 4]];
const retroB: Bar = [[7, 0, 6], [6, 6, 2], [5, 8, 4], [4, 12, 2], [2, 14, 2]];

/* 8-bit adventure, C major over C, F and G: the bass walks in the town and hops in the field. */
const walk: Bar = [[0, 0, 3], [4, 4, 3], [3, 8, 3], [4, 12, 2], [1, 14, 2]];
const hop: Bar = [[0, 0, 1], [4, 2, 1], [7, 4, 1], [4, 6, 1], [3, 8, 1], [0, 10, 1], [4, 12, 1], [1, 14, 1]];
const townA: Bar = [[4, 0, 2], [7, 2, 2], [6, 4, 1], [7, 5, 1], [4, 6, 2], [5, 8, 2], [3, 10, 2], [6, 12, 2], [4, 14, 2]];
const townB: Bar = [[2, 0, 2], [4, 2, 2], [7, 4, 4], [5, 8, 4], [4, 12, 4]];
const field: Bar = [[0, 0, 2], [2, 2, 2], [4, 4, 4], [5, 8, 2], [7, 10, 2], [6, 12, 4]];

/* Lo-fi, D dorian over Dm and G. */
const loBass: Bar = [[0, 0, 6], [4, 6, 2], [3, 8, 5], [5, 13, 3]];
const loPiano = hits([0, 6], [6, 2], [8, 6], [14, 2]);
const loTune: Bar = [[4, 2, 2], [7, 4, 4], [5, 10, 2], [3, 12, 4]];

/* Trap, A minor over Am and F: 808s that slide, a bell melody. */
const eight: Bar = [[0, 0, 6], [0, 6, 4], [5, 10, 6]];
const bell: Bar = [[7, 0, 2], [4, 3, 2], [2, 6, 2], [5, 8, 2], [4, 11, 2], [2, 14, 2]];

export const STYLES: readonly StyleStarter[] = [
  {
    id: 'house', name: 'House', about: 'Warm and steady, made for dancing. A kick on every beat, bass in the gaps and chord stabs that duck under the kick.',
    bpm: 124, swing: 0.12, key: 9, scale: 'minor', progression: [0, 0, 3, 3],
    sections: [['Intro', 4, 'low'], ['Groove', 8, 'mid'], ['Break', 4, 'low'], ['Drop', 8, 'high']], preview: 3,
    parts: [
      part('drums', 'House', -3, [0, 1, 3]),
      part('bass', 'Deep', -4, [1, 3], {
        phrase: four(houseBass, houseBassTurn, houseBass, [[0, 2, 2], [0, 6, 2], [3, 10, 2], [4, 13, 1], [6, 14, 2]]),
        answer: four(houseBass, houseBassTurn, houseBass, [[0, 2, 2], [2, 5, 1], [0, 6, 2], [3, 10, 2], [3, 12, 1], [5, 14, 2]]),
      }),
      part('pad', 'Stab', -8, [0, 1, 3], { phrase: four(houseStab, houseStab, houseStab, hits([3, 2], [6, 2], [10, 1], [12, 1], [14, 2])) }),
      part('piano', 'Bright', -10, [2, 3], { phrase: four(housePiano, housePiano, housePiano, hits([0, 3], [3, 3], [6, 2], [8, 2], [10, 2], [12, 4])) }),
    ],
    drums: {
      groove: { kick: beats, clap: [4, 12], ohat: offbeats }, quiet: ['kick', 'ohat'],
      lift: { hat: [1, 3, 5, 7, 9, 11, 13, 15] }, fill: { clap: [4, 12, 14, 15] },
    },
    feel: { groove: 'House', bass: { at: offbeats, length: 2 }, lead: { at: [2, 8, 11, 14], movement: 0.8 },
      chords: { at: [3, 6, 10, 13], length: 2 }, reach: 1 },
    effects: 'Echo and Pump on the chord stabs',
  },
  {
    id: 'techno', name: 'Techno', about: 'A driving kick on every beat, a bass rolling between the kicks and dub chord stabs that echo into the distance.',
    bpm: 130, swing: 0, key: 9, scale: 'minor', progression: [0, 0, 0, 0],
    sections: [['Intro', 4, 'low'], ['Groove', 8, 'mid'], ['Peak', 8, 'high']], preview: 2,
    parts: [
      part('drums', 'Warehouse', -4, [0, 1, 2]),
      part('bass', 'Squelch', -8, [1, 2], {
        phrase: four(gallop, gallop, gallop, [...root(2, 3, 6, 7, 10, 11, 14), [7, 15, 1]]),
        answer: four(gallop, gallop, gallop, [...root(2, 3, 6, 7), [3, 10, 1], [3, 11, 1], [4, 14, 1], [4, 15, 1]]),
        high: four(rolling, rolling, rolling, [...root(1, 2, 3, 5, 6, 7, 9, 10, 11, 13), [7, 14, 1], [0, 15, 1]]),
      }),
      part('pad', 'Stab', -10, [1, 2], { phrase: four(stab, hits([6, 2]), stab, hits([6, 2], [13, 2])) }),
    ],
    drums: {
      groove: { kick: beats, clap: [4, 12], ohat: offbeats }, quiet: ['kick', 'ohat'],
      lift: { hat: [1, 3, 5, 7, 9, 11, 13, 15], ride: beats }, fill: { kick: [0, 4, 8], clap: [4, 12, 13, 14, 15] },
    },
    feel: { groove: 'Warehouse', bass: { at: [2, 3, 6, 7, 10, 11, 14, 15], length: 1 },
      lead: { at: [3, 10, 14], movement: 0.8 }, chords: { at: [3, 10], length: 2 }, reach: 1 },
    effects: 'Drive on the bass, a dub Echo on the stabs, a Sweep and Rise into the peak',
  },
  {
    id: 'edm', name: 'EDM', about: 'A snare roll and a riser build to a beat of silence, then a big kick, a bass between the kicks and a supersaw hook drop in.',
    bpm: 128, swing: 0, key: 0, scale: 'major', progression: [5, 5, 3, 4],
    sections: [['Intro', 4, 'low'], ['Build', 4, 'build'], ['Drop', 8, 'high']], preview: 2,
    parts: [
      part('drums', 'Festival', -2, [0, 1, 2]),
      part('bass', 'Pulse', -6, [1, 2], {
        phrase: four(edmRoots, edmRoots, edmRoots, edmRoots),
        high: four(edmOffbeat, edmOffbeat, edmOffbeat, [[5, 2, 2], [5, 6, 2], [3, 10, 2], [6, 14, 2]]),
      }),
      part('lead', 'Supersaw', -6, [1, 2], {
        phrase: four(edmPulse, edmPulse, edmPulse, [[5, 0, 1], [5, 2, 1], [5, 4, 1], [7, 6, 1], [3, 8, 1], [4, 10, 1], [5, 12, 1], [6, 13, 1], [7, 14, 2]]),
        high: four(edmHook, [[7, 0, 3], [5, 3, 3], [2, 6, 2], [3, 8, 2], [5, 10, 2], [4, 12, 4]], edmHook,
          [[7, 0, 2], [7, 2, 1], [6, 3, 3], [5, 6, 2], [3, 8, 4], [4, 12, 4]]),
      }),
      part('pad', 'Warm', -9, [0, 1, 2], { phrase: four(held, held, held, held) }),
    ],
    drums: {
      groove: { kick: beats, clap: [4, 12], hat: offbeats }, quiet: ['kick', 'hat'],
      lift: { ohat: offbeats, hat: [] }, fill: { clap: [4, 12, 14, 15] },
    },
    feel: { groove: 'Four-floor', bass: { at: offbeats, length: 2 }, lead: { at: [0, 3, 6, 8, 11, 14], length: 2, movement: 0.9 },
      chords: sustained, reach: 2 },
    effects: 'A snare roll, Sweep and Rise in the build, a beat of silence, then Pump on the chords and lead in the drop',
  },
  {
    id: 'synthwave', name: 'Synthwave', about: 'A steady backbeat with big drums, a bass pulsing in eighths and a retro lead over wide chords.',
    bpm: 100, swing: 0, key: 9, scale: 'minor', progression: [0, 0, 5, 2],
    sections: [['Intro', 4, 'low'], ['Verse', 8, 'mid'], ['Chorus', 8, 'high']], preview: 2,
    parts: [
      part('drums', 'Gated', -6, [1, 2]),
      part('bass', 'Pulse', -6, [1, 2], { phrase: four(pulse, pulse, pulse, [[0, 0, 1], [0, 2, 1], [0, 4, 1], [7, 6, 1], [5, 8, 1], [5, 10, 1], [2, 12, 1], [4, 14, 1]]) }),
      part('lead', 'Retro', -7, [2], {
        phrase: four(retroA, retroB, [[4, 0, 6], [2, 6, 2], [5, 8, 4], [6, 12, 4]], [[7, 0, 4], [6, 4, 2], [4, 6, 2], [5, 8, 4], [4, 12, 4]]),
        answer: four(retroA, retroB, [[4, 0, 6], [2, 6, 2], [5, 8, 4], [6, 12, 4]], [[4, 0, 4], [2, 4, 2], [1, 6, 2], [0, 8, 8]]),
      }),
      part('pad', 'Warm', -9, [0, 1, 2], { phrase: four(held, held, held, held) }),
    ],
    drums: {
      groove: { kick: [0, 8], snare: [4, 12], hat: eighths }, quiet: ['kick', 'hat'],
      lift: { kick: [0, 8, 10], hat: [0, 2, 4, 6, 8, 10, 12], ohat: [14] },
      fill: { snare: [4], hat: [0, 2, 4, 6], tomhi: [8, 9], tommid: [10, 11], tomlo: [12, 14] },
    },
    feel: { groove: 'Boom bap', bass: { at: eighths, length: 2 }, lead: { at: [0, 3, 6, 10, 12, 15], length: 3, movement: 0.8 },
      chords: sustained, reach: 2 },
    effects: 'Echo on lead, Hall on drums, Spread on chords',
  },
  {
    id: '8-bit-adventure', name: '8-bit adventure', about: 'A bouncy square-wave tune, a triangle bass that walks through the town and hops across the field, and short noise drums.',
    bpm: 120, swing: 0, key: 0, scale: 'major', progression: [0, 0, 3, 4],
    sections: [['Town', 8, 'mid'], ['Field', 8, 'high']], preview: 0,
    parts: [
      part('drums', 'Chip', -9, [0, 1]),
      part('bass', 'Chip', -7, [0, 1], {
        phrase: four(walk, walk, walk, [[0, 0, 3], [4, 4, 3], [3, 8, 2], [5, 10, 2], [4, 12, 4]]),
        high: four(hop, hop, hop, [[0, 0, 1], [4, 2, 1], [7, 4, 1], [4, 6, 1], [3, 8, 1], [5, 10, 1], [4, 12, 1], [6, 14, 1]]),
      }),
      part('lead', 'Chip', -9, [0, 1], {
        phrase: four(townA, townB, townA, [[2, 0, 2], [4, 2, 2], [7, 4, 4], [5, 8, 2], [3, 10, 2], [1, 12, 2], [6, 14, 2]]),
        answer: four(townA, townB, townA, [[7, 0, 6], [4, 6, 2], [5, 8, 4], [6, 12, 2], [7, 14, 2]]),
        high: four(field, [[7, 0, 6], [4, 6, 2], [5, 8, 4], [4, 12, 2], [3, 14, 2]], [[2, 0, 2], [4, 2, 2], [7, 4, 4], [5, 8, 2], [5, 10, 2], [6, 12, 2], [4, 14, 2]],
          [[2, 0, 4], [0, 4, 4], [3, 8, 4], [6, 12, 2], [4, 14, 2]]),
      }),
    ],
    drums: {
      groove: { kick: [0, 8], snare: [4, 12], hat: eighths }, quiet: ['kick', 'hat'],
      lift: { kick: [0, 6, 8, 14] }, fill: { snare: [4, 10, 12, 13, 14, 15], hat: [0, 2, 4, 6, 8] },
    },
    feel: { groove: 'Chip', bass: { at: [0, 3, 4, 7, 8, 11, 12, 15], length: 2 },
      lead: { at: [0, 2, 3, 4, 6, 8, 10, 12, 14], length: 1, movement: 0.92 }, chords: { at: beats, length: 2 }, reach: 2 },
    effects: 'Crush on the song, a quick Roll at the end of each lead phrase',
  },
  {
    id: 'lo-fi', name: 'Lo-fi', about: 'Soft piano, a lazy swung backbeat, a round bass and a gentle melody under old-record crackle.',
    bpm: 80, swing: 0.3, key: 2, scale: 'dorian', progression: [0, 0, 3, 3],
    sections: [['Intro', 4, 'low'], ['Verse', 8, 'mid'], ['Hook', 8, 'high']], preview: 2,
    parts: [
      part('drums', 'Dusty', -9, [1, 2]),
      part('bass', 'Sub', -10, [1, 2], {
        phrase: four(loBass, [[0, 0, 7], [2, 7, 1], [3, 8, 6], [7, 14, 2]], loBass, [[0, 0, 6], [1, 6, 2], [3, 8, 4], [2, 12, 2], [1, 14, 2]]),
      }),
      part('piano', 'Soft', -10, [0, 1, 2], { phrase: four(loPiano, loPiano, loPiano, hits([0, 4], [4, 4], [8, 3], [11, 5])) }),
      part('lead', 'Glass', -12, [2], {
        phrase: four(loTune, [[2, 2, 2], [4, 4, 4], [2, 8, 1], [1, 10, 2], [0, 12, 4]], loTune, [[4, 2, 2], [7, 4, 2], [6, 6, 2], [5, 8, 4], [3, 12, 4]]),
      }),
    ],
    drums: {
      groove: { kick: [0, 7, 10], snare: [4, 12], hat: eighths }, quiet: ['kick', 'hat'],
      lift: { hat: [0, 2, 4, 6, 8, 10, 12], ohat: [14] }, fill: { kick: [0, 3, 10], snare: [4, 12, 15] },
    },
    feel: { groove: 'Boom bap', bass: { at: [0, 6, 8, 13], length: 5 },
      lead: { at: [2, 4, 10, 12], length: 3, movement: 0.85 }, chords: { at: [0, 6, 8, 14], length: 4 }, reach: 1 },
    effects: 'Muffle and Dust on the song, Echo on the melody',
  },
  {
    id: 'trap', name: 'Trap', about: 'A half-time backbeat, rolling hats, held 808s that slide between notes and a dark bell melody.',
    bpm: 140, swing: 0, key: 9, scale: 'minor', progression: [0, 0, 5, 5],
    sections: [['Intro', 4, 'low'], ['Hook', 8, 'high'], ['Verse', 8, 'mid']], preview: 1,
    parts: [
      part('drums', 'Trap', -4, [1, 2]),
      part('bass', '808', -7, [1, 2], {
        phrase: four(eight, [[0, 0, 6], [7, 6, 2], [5, 10, 4], [4, 14, 2]], eight, [[0, 0, 3], [2, 3, 3], [0, 6, 4], [5, 10, 3], [6, 13, 3]]),
      }),
      part('lead', 'Bell', -5, [0, 1, 2], {
        phrase: four(bell, [[7, 0, 2], [4, 3, 2], [2, 6, 2], [0, 8, 6]], bell, [[7, 0, 2], [6, 3, 2], [4, 6, 2], [5, 8, 4], [4, 12, 4]]),
      }),
    ],
    drums: {
      groove: { kick: [0, 6, 10], snare: [8], hat: eighths }, quiet: ['hat'],
      lift: { hat: [0, 2, 4, 6, 7, 8, 10, 12, 13, 14, 15], ohat: [11] }, fill: { kick: [0, 6], snare: [8, 14, 15] },
    },
    feel: { groove: 'Trap', bass: { at: [0, 6, 10], length: 6, movement: 0.55 },
      lead: { at: [0, 3, 6, 8, 11, 14], movement: 0.8 }, chords: { at: [0, 8], length: 6 }, reach: 1 },
    effects: 'Echo on the bell, hat Rolls',
  },
];

export function styleOf(id: string | undefined): StyleStarter | undefined {
  return STYLES.find((style) => style.id === id);
}
