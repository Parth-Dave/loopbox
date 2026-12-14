/* Music theory: keys, scales, chords.
   Ported from the classic app's js/theory.js. The functions take the key and scale as
   arguments instead of reading a global song, so they can be tested alone. */

export const KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export type ScaleId = 'minor' | 'major' | 'penta' | 'dorian';

export const SCALES: Record<ScaleId, { label: string; steps: number[] }> = {
  minor: { label: 'Minor', steps: [0, 2, 3, 5, 7, 8, 10] },
  major: { label: 'Major', steps: [0, 2, 4, 5, 7, 9, 11] },
  penta: { label: 'Pentatonic', steps: [0, 3, 5, 7, 10] },
  dorian: { label: 'Dorian', steps: [0, 2, 3, 5, 7, 9, 10] },
};

/** Rows in a note grid: one row per scale note, low to high. */
export const ROWS = 8;
/** Steps in a bar unless the song chooses another grid. */
export const DEFAULT_STEPS_PER_BAR = 16;
/** Beats in a 4/4 bar, the default meter (see core/song/meter.ts). The song has one chord per beat. */
export const BEATS_PER_BAR = 4;

/** The parts of a song that decide which notes and chords are in tune. */
export interface Harmony {
  key: number;
  scale: ScaleId;
  /** One scale degree (0 to 6) per beat, so its length is the beats in a bar. */
  prog: number[];
}

export type ChordQuality = 'major' | 'minor' | 'dim' | 'aug';

export interface Chord {
  deg: number;
  quality: ChordQuality;
  roman: string;
  name: string;
  /** Semitones above the key for root, third, fifth. */
  semis: [number, number, number];
  third: number;
  fifth: number;
  /** Pitch classes (0 to 11) of the three chord notes. */
  pcs: [number, number, number];
}

export function mod12(m: number): number {
  return ((m % 12) + 12) % 12;
}

export function noteName(m: number): string {
  return KEYS[mod12(m)]!;
}

/** Keys above F# are placed an octave down so every key sits in a similar range. */
export function keyOffset(key: number): number {
  return key > 6 ? key - 12 : key;
}

/** MIDI notes for each row of a note grid, starting from `base`. */
export function rowNotes(base: number, key: number, scale: ScaleId, rows: number = ROWS): number[] {
  const k = keyOffset(key);
  const s = SCALES[scale].steps;
  const out: number[] = [];
  for (let i = 0; i < rows; i++) out.push(base + k + 12 * Math.floor(i / s.length) + s[i % s.length]!);
  return out;
}

/** Chords are built by stacking every other note of the scale. Pentatonic borrows the full minor scale. */
export function chordScale(scale: ScaleId): number[] {
  return scale === 'penta' ? SCALES.minor.steps : SCALES[scale].steps;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

export function chordAt(deg: number, key: number, scale: ScaleId): Chord {
  const s = chordScale(scale);
  const n = s.length;
  const get = (i: number): number => s[i % n]! + 12 * Math.floor(i / n);
  const r = get(deg);
  const t = get(deg + 2);
  const f = get(deg + 4);
  const a = t - r;
  const b = f - t;
  const quality: ChordQuality =
    a === 4 && b === 3 ? 'major' : a === 3 && b === 4 ? 'minor' : a === 3 && b === 3 ? 'dim' : 'aug';
  let roman = ROMAN[deg]!;
  if (quality === 'minor' || quality === 'dim') roman = roman.toLowerCase();
  if (quality === 'dim') roman += '°';
  const root = mod12(key + r);
  const suffix = quality === 'minor' ? 'm' : quality === 'dim' ? 'dim' : quality === 'aug' ? 'aug' : '';
  return {
    deg,
    quality,
    roman,
    name: KEYS[root]! + suffix,
    semis: [r, t, f],
    third: a,
    fifth: f - r,
    pcs: [root, mod12(key + t), mod12(key + f)],
  };
}

/** The chord sounding at a step. `step` may run past one bar; the chords repeat every bar. */
export function chordForStep(step: number, h: Harmony, stepsPerBar: number = DEFAULT_STEPS_PER_BAR): Chord {
  const beats = h.prog.length || BEATS_PER_BAR;
  const stepsPerBeat = stepsPerBar / beats;
  const beat = Math.min(beats - 1, Math.floor((step % stepsPerBar) / stepsPerBeat));
  return chordAt(h.prog[beat] ?? 0, h.key, h.scale);
}

export const PROG_IDEAS: Record<'minor' | 'major', number[][]> = {
  minor: [[0, 0, 5, 6], [0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6], [0, 2, 3, 5]],
  major: [[0, 4, 5, 3], [0, 3, 4, 3], [5, 3, 0, 4], [0, 5, 3, 4], [0, 0, 3, 4]],
};

/** Grooves are written in sixteenths. Positions beyond a shorter bar are left out. */
export const GROOVE_LIBRARY: Record<string, { help: string; hits: Record<string, number[]>; extras?: Record<string, number[]> }> = {
  'Four-floor': { help: 'A kick on every beat. The steady pulse of house and disco.',
    hits: { kick: [0, 4, 8, 12], clap: [4, 12], hat: [2, 6, 10, 14] }, extras: { crash: [0], shaker: [1, 3, 5, 7, 9, 11, 13, 15] } },
  'Boom bap': { help: 'A laid-back kick and a hard snare on beats 2 and 4.',
    hits: { kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] }, extras: { crash: [0], rim: [15] } },
  'Breakbeat': { help: 'A busy, syncopated beat with extra snares.',
    hits: { kick: [0, 2, 10, 11], snare: [4, 7, 9, 12, 15], hat: [0, 2, 4, 6, 8, 10, 12, 14] }, extras: { crash: [0], tommid: [13], tomlo: [14] } },
  'Half time': { help: 'A single backbeat makes the beat feel half as fast.',
    hits: { kick: [0, 3, 10], snare: [8], hat: [0, 2, 4, 6, 8, 10, 12], ohat: [14] }, extras: { crash: [0], ride: [0, 4, 8, 12] } },
  'Two-step': { help: 'The kick skips a beat, which gives a light, skipping feel.',
    hits: { kick: [0, 10], snare: [4, 12], hat: [2, 6, 8, 14], ohat: [11] }, extras: { crash: [0], rim: [7, 15], shaker: [1, 5, 9, 13] } },
  'House': { help: 'A kick on all four beats with open hats between them.',
    hits: { kick: [0, 4, 8, 12], clap: [4, 12], hat: [0, 4, 8, 12], ohat: [2, 6, 10, 14] } },
  'Warehouse': { help: 'A steady four-floor kick with a ride on the offbeats.',
    hits: { kick: [0, 4, 8, 12], clap: [4, 12], hat: [2, 6, 10, 14] }, extras: { ride: [2, 6, 10, 14] } },
  'Chip': { help: 'A brisk kick and short noise hits for a game-music groove.',
    hits: { kick: [0, 6, 8, 14], snare: [4, 12], hat: [2, 6, 10, 14] } },
  'Trap': { help: 'A half-time snare, syncopated kicks and quick hats.',
    hits: { kick: [0, 3, 10, 15], snare: [8], hat: [0, 2, 4, 6, 8, 10, 12, 13, 14], ohat: [6] } },
};

export const GROOVES = Object.fromEntries(Object.entries(GROOVE_LIBRARY).map(([name, { hits }]) => [name, hits]));

/** A groove with its extras, by name. */
export function grooveByName(name: string): Record<string, number[]> | undefined {
  const groove = GROOVE_LIBRARY[name];
  return groove && { ...groove.hits, ...groove.extras };
}

/** MIDI note number to frequency. */
export function hz(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

/** A note that rubs against the chord under it: on a beat, and not one of the chord's notes.
    Learn marks these ("Why does this sound off?"). */
export function clashesWith(pitch: number, chord: Chord): boolean {
  return !chord.pcs.includes(mod12(pitch));
}

/** The chord note a clashing note rubs against: the nearest one. */
export function rubsAgainst(pitch: number, chord: Chord): number | undefined {
  const pc = mod12(pitch);
  const gap = (c: number): number => Math.min(mod12(pc - c), mod12(c - pc));
  return [...chord.pcs].sort((a, b) => gap(a) - gap(b))[0];
}
