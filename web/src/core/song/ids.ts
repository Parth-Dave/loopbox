/* The number each id is written as in a share string (docs/redesign/07,
   "Numbers for ids"). Numbers start at 1, are only ever added, and are never
   reused or changed (rules R3 and R4): a string written today must open the
   same song in every later version. tests/unit/share.test.ts fails when a
   registered id has no number here, when two ids share one, or when an entry
   of the saved copy in tests/unit/fixtures/share-ids.json changed. */

export const IDS = {
  instrument: { drums: 1, bass: 2, lead: 3, pad: 4, piano: 5, guitar: 6 },
  /** Built-in sounds, as "instrument/Name". */
  sound: {
    'drums/Boom': 1, 'drums/Tight': 2, 'drums/Dusty': 3,
    'bass/Sub': 4, 'bass/Acid': 5, 'bass/Rubber': 6,
    'lead/Saw': 7, 'lead/Square': 8, 'lead/Bell': 9, 'lead/Glass': 10,
    'pad/Warm': 11, 'pad/Organ': 12, 'pad/Stab': 13,
    'piano/Natural': 14, 'piano/Soft': 15, 'piano/Bright': 16,
    'guitar/Nylon': 17, 'guitar/Steel': 18, 'guitar/Muted': 19,
    'drums/House': 20, 'drums/Warehouse': 21, 'drums/Gated': 22, 'drums/Chip': 23, 'drums/Trap': 24,
    'bass/Deep': 25, 'bass/Chip': 26, 'bass/808': 27, 'lead/Supersaw': 28, 'lead/Retro': 29, 'lead/Chip': 30,
    'bass/Pulse': 31, 'bass/Squelch': 32, 'drums/Festival': 33,
  },
  /** Sound settings, shared by every instrument that has them. */
  setting: {
    bright: 1, echo: 2, attack: 3, hold: 4, release: 5, width: 6, wah: 7, edge: 8,
    kickPitch: 9, kickLen: 10, snareLen: 11, hatLen: 12,
    kickPunch: 13, kickVol: 14, kickDrop: 15, kickDepth: 16,
    snareTone: 17, snareVol: 18, bodyPitch: 19, bodyAmt: 20, noise: 21,
    clapLen: 22, clapTone: 23, clapVol: 24, clapSharp: 25,
    ohatLen: 26, hatTone: 27, hatVol: 28, peak: 29, slope: 30,
    harmonics: 31, falloff: 32, even: 33, octave: 34, copies: 35, tune: 36,
    fall: 37, gate: 38, curve: 39, wahReach: 40, wahSpeed: 41,
    wobble: 42, wobbleRate: 43, glide: 44, wobbleDelay: 45,
    ratio: 46, depth: 47, metal: 48,
    hardness: 49, damping: 50, pick: 51, strum: 52,
    tomPitch: 53, tomLen: 54, tomVol: 55, rimTone: 56, rimVol: 57, shakerLen: 58, shakerVol: 59,
    crashLen: 60, rideLen: 61, cymbalTone: 62, cymbalVol: 63,
  },
  effect: {
    echo: 1, crush: 2, drive: 3, muffle: 4, loud: 5, soft: 6, roll: 7, octave: 8,
    thin: 9, dust: 10, hall: 11, spread: 12, pan: 13, swirl: 14, pump: 15, chop: 16,
    sweep: 17, rise: 18, swell: 19, stop: 20, arp: 21, dive: 22,
    backwards: 23, chance: 24, every: 25,
  },
  wave: { sine: 1, triangle: 2, square: 3, sawtooth: 4, bell: 5, custom: 6 },
  scale: { minor: 1, major: 2, penta: 3, dorian: 4 },
  /** Drum rows. The busiest rows have the lowest numbers, so a picture of a drum pattern ends early. */
  drumRow: { kick: 1, snare: 2, clap: 3, hat: 4, ohat: 5, tomlo: 6, tommid: 7, tomhi: 8, rim: 9, crash: 10, ride: 11, shaker: 12 },
} as const satisfies Record<string, Record<string, number>>;

export type IdTable = keyof typeof IDS;

const backward = new Map<IdTable, Map<number, string>>();

/** The number of an id, or undefined when it has none (it is then left out of the string). */
export function numberOf(table: IdTable, id: string): number | undefined {
  return (IDS[table] as Record<string, number>)[id];
}

/** The id a number stands for, or undefined when this version does not know it. */
export function idOf(table: IdTable, no: number): string | undefined {
  let m = backward.get(table);
  if (!m) {
    m = new Map(Object.entries(IDS[table]).map(([id, n]) => [n as number, id]));
    backward.set(table, m);
  }
  return m.get(no);
}
