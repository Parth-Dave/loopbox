/* Melody, harmony and sound questions. Notes are grid rows: scale degrees with 0 at the bottom,
   so a clip in C major with rows [0, 2, 4] plays C, E and G. */
import { addEffect } from '../../core/song/effects';
import type { Song } from '../../core/song/types';
import { chordAt, KEYS, mod12, type ScaleId } from '../../core/theory';
import { beat, between, chordRows, pick, rootRow, rowsAt, shuffle, song, T, tune } from './songs';
import type { Maker, Part, Rng } from './types';

const at = (d: number, a: readonly number[]): number => a[Math.max(0, Math.min(a.length - 1, d - 1))]!;
const leadGrid = (o: Partial<Extract<Part, { part: 'grid' }>> = {}): Part => ({ part: 'grid', track: T.lead, ...o });
const chordGrid: Part = { part: 'grid', track: T.chords, strip: true };

/** A lead tune: one row (or rest) per step. */
export function leadSong(rows: (number | null)[], o: { key?: number; scale?: ScaleId; grid?: number; bpm?: number; bars?: number; prog?: number[] } = {}): Song {
  const grid = o.grid ?? (rows.length > 4 ? 8 : 4);
  const bars = o.bars ?? Math.max(1, Math.ceil(rows.length / grid));
  return song({ key: o.key, scale: o.scale, grid, bpm: o.bpm ?? 100, bars, prog: o.prog }, [{ id: T.lead, block: tune(grid * bars, rows) }]);
}

/** Chords on every beat of a bar, from a progression; optionally with a bass on the roots and drums. */
export function chordSong(prog: number[], o: { key?: number; scale?: ScaleId; bpm?: number; bass?: (number | null)[]; drums?: boolean; lead?: (number | null)[]; guide?: boolean } = {}): Song {
  const key = o.key ?? 0;
  const scale = o.scale ?? 'major';
  const parts = [];
  if (o.drums) parts.push({ id: T.drums, block: beat(4, { kick: [0, 2], snare: [1, 3], hat: [0, 1, 2, 3] }) });
  if (o.bass) parts.push({ id: T.bass, block: tune(4, o.bass) });
  parts.push({ id: T.chords, block: tune(4, prog.map((dg) => chordRows('pad', key, scale, dg).slice(0, 3))) });
  if (o.lead) parts.push({ id: T.lead, block: tune(4, o.lead) });
  return song({ key, scale, prog, bpm: o.bpm ?? 80, guide: o.guide ?? true }, parts as Parameters<typeof song>[1]);
}

const NATURALS = [0, 2, 4, 5, 7, 9, 11];
const name = (pc: number): string => KEYS[mod12(pc)]!;

/* ---------- High and low ---------- */

export const higherNote: Maker = (d, rng) => {
  const gap = between(rng, at(d, [5, 3, 2, 1, 1]), at(d, [7, 4, 2, 1, 1]));
  const lo = between(rng, 0, 7 - gap);
  const firstHigh = rng() < 0.5;
  const rows = firstHigh ? [lo + gap, null, lo, null] : [lo, null, lo + gap, null];
  const clip = leadSong(rows, { key: d >= 4 ? pick(rng, NATURALS) : 0, bpm: 90 });
  return {
    kind: 'Higher or lower?',
    prompt: 'Which note is higher?',
    text: 'Two notes, one after the other.',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: ['The first', 'The second'], correct: firstHigh ? 0 : 1 },
    hint: 'Sing or hum both notes. Does your voice go up or down for the second?',
    answer: `The ${firstHigh ? 'first' : 'second'} note was higher.`,
    why: 'In the grid the higher note sits on a higher row.',
    reveal: { song: clip, parts: [leadGrid()] },
  };
};

type Shape = 'up' | 'down' | 'updown' | 'downup';
const SHAPE_WORDS: Record<Shape, string> = { up: 'Up', down: 'Down', updown: 'Up, then down', downup: 'Down, then up' };

function shapeRows(shape: Shape, n: number, rng: Rng, leaps: boolean): number[] {
  const step = (): number => (leaps ? between(rng, 1, 2) : 1);
  const out: number[] = [];
  const half = Math.ceil(n / 2);
  let r = shape === 'up' || shape === 'updown' ? 0 : 7;
  for (let i = 0; i < n; i++) {
    out.push(Math.max(0, Math.min(7, r)));
    const rising = shape === 'up' || (shape === 'updown' && i < half - 1) || (shape === 'downup' && i >= half - 1);
    r += (rising ? 1 : -1) * step();
  }
  return out;
}

export const tuneShape: Maker = (d, rng) => {
  const shapes: Shape[] = d >= 4 ? ['up', 'down', 'updown', 'downup'] : ['up', 'down', 'updown'];
  const shape = pick(rng, shapes);
  const n = at(d, [4, 4, 5, 6, 6]);
  const rows = shapeRows(shape, n, rng, d >= 3);
  const clip = leadSong(rows, { bpm: 100 });
  return {
    kind: 'Up or down?',
    prompt: 'Does this tune go up, down, or both?',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: shapes.map((s) => SHAPE_WORDS[s]), correct: shapes.indexOf(shape) },
    hint: 'Follow the last note: is it higher or lower than the first? Then listen for a turn in the middle.',
    answer: `${SHAPE_WORDS[shape]}.`,
    why: 'The shape of a tune is how its notes move from row to row.',
    reveal: { song: clip, parts: [leadGrid()] },
  };
};

/* ---------- Note names and octaves ---------- */

export const sameOrOctave: Maker = (d, rng) => {
  const kind = pick(rng, ['same', 'octave', 'different'] as const);
  const other = at(d, [3, 4, 4, 6, 6]);
  const rows = kind === 'same' ? [0, null, 0, null] : kind === 'octave' ? [0, null, 7, null] : [0, null, other, null];
  if (rng() < 0.5 && kind !== 'same') rows.reverse();
  const options = ['The same note', 'An octave apart', 'Two different notes'];
  const clip = leadSong(rows, { key: pick(rng, NATURALS), bpm: 90 });
  return {
    kind: 'Same note or not?',
    prompt: 'The same note, an octave apart, or different?',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options, correct: ['same', 'octave', 'different'].indexOf(kind) },
    hint: 'An octave sounds like the same note, higher or lower. Different notes sound like two separate names.',
    answer: options[['same', 'octave', 'different'].indexOf(kind)]! + '.',
    why: kind === 'octave' ? 'Both are on the darker rows of the grid: the same name, eight rows apart.' : kind === 'same' ? 'Both are on the same row.' : 'They sit on rows with different names.',
    reveal: { song: clip, parts: [leadGrid()] },
  };
};

export const halfStepAbove: Maker = (d, rng) => {
  type Q = { from: number; by: number; words: string };
  const q: Q = (() => {
    if (d <= 1) return { from: pick(rng, [4, 11]), by: 1, words: 'a half step above' };
    if (d === 2) return { from: pick(rng, [0, 2, 5, 7, 9]), by: 2, words: 'a whole step above' };
    if (d === 3) return { from: pick(rng, [0, 2, 5, 7, 9]), by: 1, words: 'a half step above' };
    if (d === 4) return { from: pick(rng, [0, 2, 4, 5, 7, 9, 11, 3, 10]), by: -1, words: 'a half step below' };
    return { from: between(rng, 0, 11), by: -2, words: 'a whole step below' };
  })();
  const answer = mod12(q.from + q.by);
  return {
    kind: 'Name the note',
    prompt: `Which note is ${q.words} ${name(q.from)}?`,
    text: 'These are the Key chips from the Studio: all twelve notes, in order.',
    clips: [],
    ask: { kind: 'choice', options: [...KEYS], correct: answer, view: 'keys', keepCase: true },
    hint: `Find ${name(q.from)}. The next chip along is a half step; two chips along is a whole step. After B comes C again.`,
    answer: `${name(answer)} is ${q.words} ${name(q.from)}.`,
    why: q.from === 4 || q.from === 11 ? `${name(q.from)} and ${name(answer)} have no note between them, so they are a half step apart.` : 'Count chips: one chip is a half step, two chips a whole step.',
  };
};

export const halfOrWhole: Maker = (d, rng) => {
  const pairs = d <= 2 ? [[4, 5], [11, 0], [0, 2], [2, 4], [5, 7]] : [[4, 5], [11, 0], [0, 2], [1, 3], [3, 5], [6, 8], [9, 10], [10, 0]];
  const [a, b] = pick(rng, pairs) as [number, number];
  const half = mod12(b - a) === 1;
  return {
    kind: 'Half or whole step?',
    prompt: `From ${name(a)} to ${name(b)}: a half step or a whole step?`,
    clips: [],
    ask: { kind: 'choice', options: ['A half step', 'A whole step'], correct: half ? 0 : 1 },
    hint: 'Picture the twelve Key chips. Is there a chip between the two?',
    answer: `${name(a)} to ${name(b)} is a ${half ? 'half' : 'whole'} step.`,
    why: half ? 'They are next to each other on the Key chips.' : `${name(mod12(a + 1))} sits between them.`,
  };
};

/* ---------- Scales ---------- */

const RUN = [0, 1, 2, 3, 4, 5, 6, 7];

export const whichScale: Maker = (d, rng) => {
  const key = d <= 1 ? 0 : pick(rng, NATURALS);
  const wrong: ScaleId = d <= 2 ? 'minor' : 'dorian';
  const aMajor = rng() < 0.5;
  const a = leadSong(RUN, { key, scale: aMajor ? 'major' : wrong, bpm: 110 });
  const b = leadSong(RUN, { key, scale: aMajor ? wrong : 'major', bpm: 110 });
  const find = d >= 4;
  return {
    kind: 'Which is the scale?',
    prompt: find ? `Which clip has notes outside the ${name(key)} major scale?` : `Which clip is the ${name(key)} major scale?`,
    clips: [{ label: 'A', song: a }, { label: 'B', song: b }],
    ask: { kind: 'choice', options: ['Clip A', 'Clip B'], correct: find ? (aMajor ? 1 : 0) : aMajor ? 0 : 1 },
    hint: 'The major scale sounds bright and climbs whole, whole, half: listen to the third note.',
    answer: `Clip ${aMajor ? 'A' : 'B'} is the major scale.`,
    why: wrong === 'minor' ? 'The other clip lowers notes 3, 6 and 7, which sounds darker.' : 'The other clip lowers notes 3 and 7, so two of its notes are outside the major scale.',
    reveal: { song: aMajor ? a : b, parts: [leadGrid()] },
  };
};

const MAJOR_STEPS = ['whole', 'whole', 'half', 'whole', 'whole', 'whole', 'half'];

export const stepBetween: Maker = (d, rng) => {
  const i = d <= 1 ? 2 : d === 2 ? 6 : between(rng, 0, 6);
  const half = MAJOR_STEPS[i] === 'half';
  return {
    kind: 'Steps of the scale',
    prompt: `Between notes ${i + 1} and ${i + 2} of a major scale: a half or a whole step?`,
    clips: [],
    ask: { kind: 'choice', options: ['A half step', 'A whole step'], correct: half ? 0 : 1 },
    hint: 'Say the pattern: whole, whole, half, whole, whole, whole, half.',
    answer: `A ${half ? 'half' : 'whole'} step.`,
    why: 'In C major the half steps are E to F (notes 3 and 4) and B to C (notes 7 and 8).',
  };
};

/* ---------- A short tune ---------- */

function walk(rng: Rng, n: number, leaps: boolean): number[] {
  const out = [between(rng, 1, 4)];
  for (let i = 1; i < n; i++) {
    const big = leaps && (i === 1 || rng() < 0.5);
    let next = out[i - 1]! + (rng() < 0.5 ? -1 : 1) * (big ? between(rng, 2, 3) : 1);
    if (next < 0 || next > 7) next = out[i - 1]! - (next - out[i - 1]!);
    out.push(Math.max(0, Math.min(7, next)));
  }
  return out;
}

export const stepsOrLeaps: Maker = (d, rng) => {
  const leaps = rng() < 0.5;
  const n = at(d, [4, 4, 5, 6, 6]);
  const rows = walk(rng, n, leaps);
  const clip = leadSong(rows, { bpm: 100 });
  return {
    kind: 'Steps or leaps?',
    prompt: 'Does this tune move by steps, or does it leap?',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: ['Only steps', 'Some leaps'], correct: leaps ? 1 : 0 },
    hint: 'A step goes to the very next note, like walking up stairs. A leap skips notes.',
    answer: leaps ? 'It leaps: it skips rows.' : 'Only steps: each note is next to the last.',
    why: 'In the grid, a step moves to the next row and a leap skips a row or more.',
    reveal: { song: clip, parts: [leadGrid()] },
  };
};

export function copyTuneOf(barsAt5 = 1): Maker {
  return (d, rng) => {
    let rows: (number | null)[];
    if (d <= 1) {
      const r = between(rng, 0, 4);
      rows = [r, r + 1, r + 2, null];
    }
    else if (d === 2) rows = walk(rng, 4, false);
    else if (d === 3) rows = walk(rng, 4, true);
    else if (d === 4) {
      rows = walk(rng, 4, true);
      rows[between(rng, 1, 3)] = null;
    } else {
      rows = walk(rng, 4 * Math.max(1, barsAt5), true);
      rows[between(rng, 1, rows.length - 2)] = null;
    }
    const bars = Math.ceil(rows.length / 4);
    const correct = leadSong(rows, { grid: 4, bars, bpm: 90 });
    const want = rows.map((r) => (r === null ? '' : String(r)));
    return {
      kind: bars > 1 ? 'Copy the phrase' : 'Copy the tune',
      prompt: bars > 1 ? 'Copy this phrase' : `Copy this ${rows.filter((r) => r !== null).length}-note tune`,
      text: 'One note on a beat, or a rest. Tap a square to hear its note.',
      clips: [{ label: 'the clip', song: correct }],
      ask: {
        kind: 'make',
        start: leadSong([], { grid: 4, bars, bpm: 90 }),
        parts: [leadGrid({ bars })],
        correct,
        matches: (s) => want.every((w, i) => rowsAt(s, T.lead, i % 4, Math.floor(i / 4)).join() === w),
      },
      hint: 'Find the first note by tapping rows until one matches, then follow the tune up or down from it.',
      answer: 'Here is the tune.',
      why: 'Each column is a beat; the row is the note.',
    };
  };
}

/* ---------- Chords ---------- */

export const oneOrChord: Maker = (d, rng) => {
  const chord = rng() < 0.5;
  const deg = pick(rng, [0, 3, 4, 5]);
  const rows = chordRows('pad', 0, 'major', deg).slice(0, 3);
  const at4 = d >= 4 ? [true, false, false, false] : [true, true, true, true];
  const p = at4.map((on) => (on ? (chord ? rows : [rows[0]!]) : null));
  const clip = song({ prog: [deg, deg, deg, deg], bpm: 80, guide: false }, [{ id: T.chords, block: tune(4, p) }]);
  return {
    kind: 'One note or a chord?',
    prompt: 'One note, or a chord?',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: ['One note', 'A chord'], correct: chord ? 1 : 0 },
    hint: 'A chord sounds full, several notes at once. One note sounds thin.',
    answer: chord ? 'A chord: three notes at once.' : 'One note.',
    why: 'In the grid a chord is several squares in the same column.',
    reveal: { song: clip, parts: [chordGrid] },
  };
};

export const buildChord: Maker = (d) => {
  const deg = [0, 3, 4, 5, 1][Math.max(0, Math.min(4, d - 1))]!;
  const c = chordAt(deg, 0, 'major');
  const prog = [deg, deg, deg, deg];
  const rows = chordRows('pad', 0, 'major', deg).slice(0, 3);
  const correct = song({ prog, guide: false, bpm: 80 }, [{ id: T.chords, block: tune(4, [rows, null, null, null]) }]);
  return {
    kind: 'Build the chord',
    prompt: `Which rows make ${/^[AEF]/.test(c.name) ? 'an' : 'a'} ${c.name} chord?`,
    text: 'Put its three notes in the first column.',
    clips: [{ label: 'the chord', song: correct }],
    ask: {
      kind: 'make',
      start: song({ prog, guide: false, bpm: 80 }, [{ id: T.chords, block: tune(4, []) }]),
      parts: [chordGrid],
      correct,
      matches: (s) => {
        const have = rowsAt(s, T.chords, 0).map((r) => r % 7);
        return have.length === 3 && rows.every((r) => have.includes(r % 7));
      },
    },
    hint: `Start on ${c.name.replace('m', '')}, the root. Skip a row, take one, skip a row, take one.`,
    answer: `${c.name}: ${c.pcs.map(name).join(', ')}.`,
    why: 'A chord stacks every other row: the root, the third and the fifth.',
  };
};

/** Four different chords starting on I, one per beat. */
function progOf(rng: Rng): number[] {
  return [0, ...shuffle(rng, [3, 4, 5])];
}

export const bassFollows: Maker = (d, rng) => {
  const prog = progOf(rng);
  const follows = rng() < 0.5;
  const wrong = new Set(shuffle(rng, [1, 2, 3]).slice(0, at(d, [3, 3, 2, 1, 1])));
  // Not following: the bass stays on the first chord's root on some beats.
  const bass = prog.map((dg, i) => (follows || !wrong.has(i) ? rootRow(dg) : rootRow(prog[0]!)));
  const clip = chordSong(prog, { bass, drums: d >= 3 });
  return {
    kind: 'Does the bass follow?',
    prompt: 'Does the bass follow the chords?',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: ['Yes, on every chord', 'No'], correct: follows ? 0 : 1 },
    hint: 'Listen to the lowest notes. Do they move each time the chord changes?',
    answer: follows ? 'Yes: the bass plays the root of every chord.' : 'No: on some beats the bass is not on the root.',
    why: 'Following the chords means the bass note changes with each chord, to its root.',
    reveal: { song: clip, parts: [{ part: 'grid', track: T.bass, strip: true, faint: true }] },
  };
};

export const wrongBass: Maker = (d, rng) => {
  const prog = progOf(rng);
  const wrong = between(rng, 0, 3);
  const off = at(d, [3, 3, 1, 1, 4]);
  const bass = prog.map((dg, i) => (i === wrong ? (rootRow(dg) + off) % 7 : rootRow(dg)));
  const clip = chordSong(prog, { bass, drums: d >= 2 });
  const c = chordAt(prog[wrong]!, 0, 'major');
  return {
    kind: 'Which bass note is wrong?',
    prompt: 'Which beat has the wrong bass note?',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: ['Beat 1', 'Beat 2', 'Beat 3', 'Beat 4'], correct: wrong },
    hint: 'Hum the lowest note on each beat. Which one does not sound like the bottom of its chord?',
    answer: `Beat ${wrong + 1}: the chord is ${c.name}, so the bass should play ${name(c.pcs[0])}.`,
    why: 'The simplest bass plays each chord\'s root: the note the chord is named after.',
    reveal: { song: clip, parts: [{ part: 'grid', track: T.bass, strip: true, faint: true }] },
  };
};

/* ---------- Major and minor ---------- */

export const majorOrMinor: Maker = (d, rng) => {
  const scale: ScaleId = rng() < 0.5 ? 'major' : 'minor';
  const key = d >= 5 ? pick(rng, NATURALS) : 0;
  const material = [RUN, [0, 2, 4, 7, 4, 2, 0, null], [0, 1, 2, 4, 2, 1, 0, null], [2, 1, 0, 2, 4, 2, 0, null], [4, 2, 0, 1, 2, 1, 0, null]][Math.max(0, Math.min(4, d - 1))]!;
  const clip = leadSong(material, { key, scale, bpm: 100 });
  return {
    kind: 'Major or minor?',
    prompt: 'Major or minor?',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: ['Major', 'Minor'], correct: scale === 'major' ? 0 : 1 },
    hint: 'Major often sounds bright and open; minor sounds darker or sadder. Listen to the third note of the scale.',
    answer: `${scale === 'major' ? 'Major' : 'Minor'}.`,
    why: scale === 'minor' ? 'Minor lowers notes 3, 6 and 7 of the major scale.' : 'Major keeps notes 3, 6 and 7 high, which sounds brighter.',
    reveal: { song: clip, parts: [{ part: 'key', scale: true }, leadGrid()] },
  };
};

export const majorMinorChord: Maker = (d, rng) => {
  const deg = pick(rng, [0, 3, 4, 1, 2, 5]);
  const key = d >= 4 ? pick(rng, NATURALS) : 0;
  const c = chordAt(deg, key, 'major');
  const hits = d >= 5 ? [true, false, false, false] : [true, true, true, true];
  const rows = chordRows('pad', key, 'major', deg).slice(0, 3);
  const clip = song({ key, prog: [deg, deg, deg, deg], bpm: 80, guide: false }, [{ id: T.chords, block: tune(4, hits.map((h) => (h ? rows : null))) }]);
  const major = c.quality === 'major';
  return {
    kind: 'Major or minor chord?',
    prompt: 'A major chord or a minor chord?',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: ['Major', 'Minor'], correct: major ? 0 : 1 },
    hint: 'Major chords sound bright and settled; minor chords sound darker.',
    answer: `${c.name}: ${major ? 'major' : 'minor'}.`,
    why: major ? 'A major chord has a wide gap at the bottom (four half steps) and a smaller one on top.' : 'A minor chord has the smaller gap at the bottom, which darkens it. The picker writes it with a small m.',
    reveal: { song: clip, parts: [chordGrid] },
  };
};

/* ---------- Keys and the home note ---------- */

export const finishedEnding: Maker = (d, rng) => {
  const body = [4, 3, 2, 1];
  const away = at(d, [4, 4, 1, 1, 6]);
  const aHome = rng() < 0.5;
  const a = leadSong([...body, aHome ? 0 : away, null, null, null], { bpm: 100 });
  const b = leadSong([...body, aHome ? away : 0, null, null, null], { bpm: 100 });
  return {
    kind: 'Finished or not?',
    prompt: 'Which ending sounds finished?',
    clips: [{ label: 'A', song: a }, { label: 'B', song: b }],
    ask: { kind: 'choice', options: ['Clip A', 'Clip B'], correct: aHome ? 0 : 1 },
    hint: 'Which one could be the last note of a song?',
    answer: `Clip ${aHome ? 'A' : 'B'} ends on the home note.`,
    why: 'The home note is where the music sounds at rest. The other ending leaves it hanging.',
    reveal: { song: aHome ? a : b, parts: [leadGrid()] },
  };
};

export const sameTuneNewKey: Maker = (d, rng) => {
  const rows = [0, 2, 4, 2, 1, 2, 0, null];
  const same = rng() < 0.5;
  const k1 = 0;
  const k2 = pick(rng, d <= 2 ? [7, 5] : [2, 9, 4]);
  const a = leadSong(rows, { key: k1 });
  const b = leadSong(same ? rows : [0, 1, 0, 4, 3, 1, 0, null], { key: k2 });
  return {
    kind: 'Same tune?',
    prompt: 'The same tune in a new key, or a different tune?',
    clips: [{ label: 'A', song: a }, { label: 'B', song: b }],
    ask: { kind: 'choice', options: ['The same tune, in a new key', 'A different tune'], correct: same ? 0 : 1 },
    hint: 'Ignore how high it starts. Does it move up and down in the same way?',
    answer: same ? `The same tune, moved from ${name(k1)} to ${name(k2)}.` : 'A different tune.',
    why: 'Changing the key moves every note by the same amount, so the tune keeps its shape.',
    reveal: { song: b, parts: [leadGrid()] },
  };
};

export const homeNoteOf: Maker = (d, rng) => {
  const minor = d === 3 || d === 5;
  const pool = d <= 1 ? [0, 7, 2, 9, 5] : d === 4 ? [1, 3, 6, 8, 10] : d === 3 ? [9, 2, 4, 7] : d === 5 ? [1, 3, 6, 8, 10, 0] : [...Array(12).keys()];
  const key = pick(rng, pool);
  return {
    kind: 'Find the home note',
    prompt: `Which note is home in ${name(key)} ${minor ? 'minor' : 'major'}?`,
    text: 'Use the Key chips.',
    clips: [],
    ask: { kind: 'choice', options: [...KEYS], correct: key, view: 'keys', keepCase: true },
    hint: 'A key is named after its home note.',
    answer: `${name(key)}.`,
    why: `${name(key)} ${minor ? 'minor' : 'major'} has ${name(key)} as its home note: the darker row of the grid.`,
  };
};

/* ---------- Question and answer ---------- */

export const questionOrAnswer: Maker = (d, rng) => {
  const home = rng() < 0.5;
  const ends = home ? pick(rng, [0, 7]) : pick(rng, at(d, [4, 4, 1, 1, 6]) === 4 ? [4, 3] : [1, 6]);
  const rows: number[] = d >= 4 ? [2, 4, 5, 4, 3, 2, ends < 4 ? 1 : 5, ends] : [4, 2, 3, ends];
  const clip = leadSong(rows, { grid: d >= 4 ? 8 : 4, bpm: 96 });
  return {
    kind: 'Question or answer?',
    prompt: 'Does this phrase sound like a question or an answer?',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: ['A question', 'An answer'], correct: home ? 1 : 0 },
    hint: 'Does the last note sound at rest, or does it want something to come after?',
    answer: home ? 'An answer: it ends on the home note.' : 'A question: it ends away from home.',
    why: 'Ending away from home sounds like a question; ending on the home note sounds like an answer.',
    reveal: { song: clip, parts: [leadGrid()] },
  };
};

export const whichRepeats: Maker = (_d, rng) => {
  const first = [2, 3, 4, 1];
  const repeat = [...first.slice(0, 3), 0];
  const other = [5, 4, 2, 0];
  const aRepeats = rng() < 0.5;
  const a = leadSong([...first, ...(aRepeats ? repeat : other)], { grid: 4, bars: 2 });
  const b = leadSong([...first, ...(aRepeats ? other : repeat)], { grid: 4, bars: 2 });
  return {
    kind: 'Which repeats?',
    prompt: 'Which tune repeats its first idea?',
    clips: [{ label: 'A', song: a }, { label: 'B', song: b }],
    ask: { kind: 'choice', options: ['Tune A', 'Tune B'], correct: aRepeats ? 0 : 1 },
    hint: 'Listen to how bar 2 starts. Does it sound like bar 1 again?',
    answer: `Tune ${aRepeats ? 'A' : 'B'} repeats bar 1, then ends at home.`,
    why: 'Repeating an idea makes a tune easy to remember; changing its end turns the question into an answer.',
    reveal: { song: aRepeats ? a : b, parts: [{ part: 'grid', track: T.lead, bars: 2 }] },
  };
};

/* ---------- Progressions ---------- */

function progWith(rng: Rng, distinct: number): number[] {
  const chords = shuffle(rng, [0, 3, 4, 5, 1]).slice(0, distinct);
  const out = chords.slice();
  while (out.length < 4) out.push(pick(rng, chords));
  return out;
}

export const countChords: Maker = (d, rng) => {
  const k = between(rng, d <= 2 ? 1 : 2, d <= 1 ? 3 : 4);
  const prog = progWith(rng, k);
  const clip = chordSong(prog, { bpm: at(d, [70, 76, 82, 90, 100]), bass: d >= 3 ? prog.map(rootRow) : undefined });
  return {
    kind: 'Count the chords',
    prompt: 'How many different chords?',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'count', fields: [{ label: 'Different chords', correct: new Set(prog).size, min: 1, max: 4 }] },
    hint: 'One chord on each beat. Listen for when it changes, and for chords that come back.',
    answer: `${new Set(prog).size} different chord${new Set(prog).size === 1 ? '' : 's'}: ${prog.map((g) => chordAt(g, 0, 'major').name).join(', ')}.`,
    why: 'The chord strip names the chord on every beat.',
    reveal: { song: clip, parts: [chordGrid] },
  };
};

export const endsHome: Maker = (d, rng) => {
  const home = rng() < 0.5;
  const last = home ? 0 : pick(rng, d <= 2 ? [4] : [4, 3, 5]);
  const prog = [pick(rng, [0, 5]), pick(rng, [3, 1]), 4, last];
  const clip = chordSong(prog, { bpm: 76, bass: prog.map(rootRow) });
  return {
    kind: 'Ends at home?',
    prompt: 'Does it end on home (I)?',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: ['Yes, on I', 'No'], correct: home ? 0 : 1 },
    hint: 'Does the last chord sound like a full stop, or like it wants to go on?',
    answer: home ? 'Yes: it ends on I, the home chord.' : `No: it ends on ${chordAt(last, 0, 'major').roman}.`,
    why: 'I is home. After V the music pulls back towards it.',
    reveal: { song: clip, parts: [chordGrid] },
  };
};

export const chordChanged: Maker = (d, rng) => {
  const a = progWith(rng, 4);
  const beatAt = between(rng, d <= 1 ? 1 : 0, 3);
  const b = a.slice();
  b[beatAt] = pick(rng, [0, 1, 2, 3, 4, 5].filter((x) => x !== a[beatAt]));
  const sa = chordSong(a, { bpm: 76 });
  const sb = chordSong(b, { bpm: 76 });
  return {
    kind: 'Which chord changed?',
    prompt: 'Which beat\'s chord changed from A to B?',
    clips: [{ label: 'A', song: sa }, { label: 'B', song: sb }],
    ask: { kind: 'choice', options: ['Beat 1', 'Beat 2', 'Beat 3', 'Beat 4'], correct: beatAt },
    hint: 'Count 1 2 3 4 through both clips and listen for the beat that sounds different.',
    answer: `Beat ${beatAt + 1}: ${chordAt(a[beatAt]!, 0, 'major').name} became ${chordAt(b[beatAt]!, 0, 'major').name}.`,
    why: 'Each beat box of the chord picker holds one chord.',
    reveal: { song: sb, parts: [{ part: 'chords' }] },
  };
};

/* ---------- Melody over chords ---------- */

/** A tune on chord notes (or with `clashes` beats off them) over a progression. */
export function fittedTune(prog: number[], rng: Rng, clashes: number): number[] {
  const wrong = new Set(shuffle(rng, [0, 1, 2, 3]).slice(0, clashes));
  return prog.map((dg, i) => {
    const tones = [0, 2, 4].map((o) => (rootRow(dg) + o) % 7);
    const off = [1, 3, 5, 6].map((o) => (rootRow(dg) + o) % 7);
    return wrong.has(i) ? pick(rng, off) : pick(rng, tones);
  });
}

export const tuneFits: Maker = (d, rng) => {
  const prog = [0, 4, 5, 3];
  const clashes = at(d, [3, 3, 2, 2, 1]);
  const aFits = rng() < 0.5;
  const good = fittedTune(prog, rng, 0);
  const bad = fittedTune(prog, rng, clashes);
  const a = chordSong(prog, { lead: aFits ? good : bad, bass: prog.map(rootRow) });
  const b = chordSong(prog, { lead: aFits ? bad : good, bass: prog.map(rootRow) });
  return {
    kind: 'Fits or clashes?',
    prompt: 'Which tune fits the chords?',
    clips: [{ label: 'A', song: a }, { label: 'B', song: b }],
    ask: { kind: 'choice', options: ['Tune A', 'Tune B'], correct: aFits ? 0 : 1 },
    hint: 'Listen for notes that rub against the chord and want to move.',
    answer: `Tune ${aFits ? 'A' : 'B'}: every note is in the chord under it.`,
    why: 'In the other tune some notes are off the dots, so they clash with their chord.',
    reveal: { song: aFits ? b : a, parts: [{ part: 'grid', track: T.lead, strip: true, faint: true }] },
  };
};

export const noteFits: Maker = (d, rng) => {
  const deg = d <= 1 ? 0 : pick(rng, [0, 3, 4, 5, 1]);
  const c = chordAt(deg, 0, 'major');
  const fit = pick(rng, c.pcs.slice(1));
  const others = shuffle(rng, NATURALS.filter((p) => !c.pcs.includes(p))).slice(0, 2);
  const options = shuffle(rng, [fit, ...others]);
  return {
    kind: 'Which note fits?',
    prompt: d <= 2 ? `The chord is ${c.name} (${c.pcs.map(name).join(' ')}). Which note fits?` : `The chord is ${c.name}. Which note fits?`,
    clips: [],
    ask: { kind: 'choice', options: options.map(name), correct: options.indexOf(fit), keepCase: true },
    hint: `Build ${c.name}: start on ${name(c.pcs[0])}, skip a note, take one, skip a note, take one.`,
    answer: `${name(fit)} is in ${c.name}.`,
    why: `${c.name} is ${c.pcs.map(name).join(', ')}. The others are not in it, so they would clash.`,
  };
};

/* ---------- Extras: sound, effects and mix ---------- */

export function soundSong(sound: Record<string, number> = {}, rows: (number | null)[] = [0, 2, 4, 7, 4, 2, 0, null]): Song {
  const s = leadSong(rows, { bpm: 100 });
  return { ...s, tracks: s.tracks.map((t) => ({ ...t, sound: { ...t.sound, ...sound } })) };
}

export const brighterClip: Maker = (d, rng) => {
  const param = d <= 2 ? 'bright' : pick(rng, ['bright', 'release']);
  const gap = at(d, [0.7, 0.55, 0.45, 0.35, 0.25]);
  const lo = 0.15 + rng() * (0.8 - gap);
  const aMore = rng() < 0.5;
  const words = param === 'bright' ? { q: 'Which clip is brighter?', more: 'brighter', p: 'Brightness' } : { q: 'Which clip rings out longer?', more: 'longer', p: 'Ring out' };
  const a = soundSong({ [param]: aMore ? lo + gap : lo });
  const b = soundSong({ [param]: aMore ? lo : lo + gap });
  return {
    kind: 'Hear the sound',
    prompt: words.q,
    clips: [{ label: 'A', song: a }, { label: 'B', song: b }],
    ask: { kind: 'choice', options: ['Clip A', 'Clip B'], correct: aMore ? 0 : 1 },
    hint: param === 'bright' ? 'Brighter sounds sharper and buzzier; darker sounds round and soft.' : 'Listen to the very end of each note.',
    answer: `Clip ${aMore ? 'A' : 'B'} is ${words.more}.`,
    why: `Its ${words.p} control is turned further up.`,
  };
};

export const whichEffect: Maker = (d, rng) => {
  const types = d <= 2 ? ['echo', 'muffle'] : ['echo', 'muffle', 'drive', 'crush'];
  const type = pick(rng, types);
  const s = soundSong();
  const clip = addEffect(s, { level: 'track', trackId: T.lead }, type);
  const labels: Record<string, string> = { echo: 'Echo', muffle: 'Muffle', drive: 'Drive', crush: 'Crush' };
  const sounds: Record<string, string> = { echo: 'repeats that fade', muffle: 'as if behind a wall', drive: 'warm and loud, starting to break up', crush: 'gritty, like an old sampler' };
  return {
    kind: 'Which effect?',
    prompt: 'Which effect is on the lead?',
    clips: [{ label: 'the clip', song: clip }, { label: 'without it', song: s }],
    ask: { kind: 'choice', options: types.map((t) => labels[t]!), correct: types.indexOf(type) },
    hint: 'Play it with the effect and without, and listen for what changed.',
    answer: `${labels[type]}: ${sounds[type]}.`,
    why: 'Each effect changes the sound in its own way; the Studio describes each one under its name.',
  };
};

export const louderPart: Maker = (d, rng) => {
  const loud = pick(rng, [T.drums, T.lead]);
  const gap = at(d, [14, 10, 8, 6, 4]);
  const base = soundSong();
  const s = song({ bpm: 100, grid: 8 }, [
    { id: T.drums, block: beat(8, { kick: [0, 4], snare: [2, 6], hat: [0, 1, 2, 3, 4, 5, 6, 7] }) },
    { id: T.lead, block: base.tracks[0]!.blocks[0]!.pattern },
  ]);
  const clip = { ...s, tracks: s.tracks.map((t) => ({ ...t, vol: t.id === loud ? 0 : -gap })) };
  return {
    kind: 'Which is louder?',
    prompt: 'Which instrument is louder?',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: ['The drums', 'The lead'], correct: loud === T.drums ? 0 : 1 },
    hint: 'Which one would you still hear if you turned the volume right down?',
    answer: `The ${loud === T.drums ? 'drums are' : 'lead is'} louder, by ${gap} dB.`,
    why: 'Each instrument has its own loudness slider in the mix.',
    reveal: { song: clip, parts: [{ part: 'mix' }] },
  };
};

