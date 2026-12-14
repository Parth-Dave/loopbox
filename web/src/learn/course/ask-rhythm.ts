/* Rhythm questions: each maker gives a fresh question of one kind at a difficulty from 1 to 5.
   Clips are small Studio songs whose notes stay hidden until the answer is shown. */
import { MAX_BPM, MIN_BPM, type Song } from '../../core/song/types';
import type { Meter } from '../../core/song/meter';
import { beat, beatWords, between, hitsOf, KIT, pick, shuffle, song, T } from './songs';
import type { Maker, Part, Question } from './types';

const DRUM: Record<string, { name: string; sound: string }> = {
  kick: { name: 'Kick', sound: 'the low, round thump' },
  snare: { name: 'Snare', sound: 'the sharp crack' },
  hat: { name: 'Hi-hat', sound: 'the short, thin tick' },
};
const DRUMS = ['kick', 'snare', 'hat'];
const OPTIONS = DRUMS.map((d) => DRUM[d]!.name);
const BPM = [90, 100, 110, 120, 132];
const at = (d: number, a: readonly number[]): number => a[Math.max(0, Math.min(a.length - 1, d - 1))]!;

export const drumGrid = (bars = 1): Part => ({ part: 'grid', track: T.drums, bars });
const lane: Part = { part: 'lane' };

/** The basic beat over `beats` beats (one step each). */
export function basic(beats = 4): Record<string, number[]> {
  const all = Array.from({ length: beats }, (_, i) => i);
  return { kick: all.filter((i) => i % 2 === 0), snare: all.filter((i) => i % 2 === 1), hat: all };
}

export function drumSong(hits: Record<string, number[]>, o: { bpm?: number; beats?: number; bars?: number; grid?: number; meter?: Meter } = {}): Song {
  const meter = o.meter ?? { beats: o.beats ?? 4, unit: 4 };
  const grid = o.grid ?? meter.beats;
  const bars = o.bars ?? 1;
  return song({ bpm: o.bpm, meter, grid, bars }, [{ id: T.drums, block: beat(grid * bars, hits) }]);
}

/** Several one-bar blocks, one per bar, for the song lane. */
export function drumBars(bars: Record<string, number[]>[], o: { bpm?: number; beats?: number } = {}): Song {
  const beats = o.beats ?? 4;
  return song({ bpm: o.bpm, meter: { beats, unit: 4 }, grid: beats }, [{ id: T.drums, bars: bars.map((h) => beat(beats, h)) }]);
}

const same = (a: number[], b: number[]): boolean => a.join() === b.join();
const steps = (n: number, rng: () => number, count: number): number[] => shuffle(rng, Array.from({ length: n }, (_, i) => i)).slice(0, count).sort((a, b) => a - b);

/* ---------- Meet the drum kit ---------- */

export const whichDrum: Maker = (d, rng) => {
  const drum = pick(rng, DRUMS);
  const usual: Record<string, number[]> = { kick: [0, 2], snare: [1, 3], hat: [0, 1, 2, 3] };
  const places = d <= 1 ? [0, 1, 2, 3] : d === 2 ? usual[drum]! : steps(4, rng, d >= 5 ? 1 : between(rng, 1, 3));
  const clip = drumSong({ [drum]: places }, { bpm: at(d, BPM) });
  const info = DRUM[drum]!;
  return {
    kind: 'Which drum?',
    prompt: 'Which drum is this?',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: OPTIONS, correct: DRUMS.indexOf(drum) },
    hint: 'Is it low and round, a sharp crack, or a short tick?',
    answer: `It was the ${info.name === 'Hi-hat' ? 'hi-hat' : info.name.toLowerCase()}.`,
    why: `The ${info.name === 'Hi-hat' ? 'hi-hat' : info.name.toLowerCase()} is ${info.sound}. Tap its row in the grid to hear it again.`,
    reveal: { song: clip, parts: [drumGrid()] },
  };
};

export const whichPlaysOn: Maker = (d, rng) => {
  let hits: Record<string, number[]>;
  if (d <= 1) hits = basic();
  else {
    const kick = [0, ...steps(3, rng, between(rng, 0, 1)).map((s) => s + 1)].sort();
    const free = [0, 1, 2, 3].filter((s) => !kick.includes(s));
    const snare = steps(free.length, rng, Math.min(free.length, between(rng, 1, 2))).map((i) => free[i]!);
    const hat = d === 2 ? [0, 1, 2, 3] : d === 3 ? pick(rng, [[0, 2], [1, 3], [0, 1, 2, 3]]) : steps(4, rng, between(rng, 1, 3));
    hits = { kick, snare, hat };
  }
  const unique = DRUMS.filter((x) => hits[x]!.length && DRUMS.every((y) => y === x || !same(hits[x]!, hits[y]!)));
  const drum = d <= 1 ? 'snare' : pick(rng, unique.length ? unique : ['kick']);
  const clip = drumSong(hits, { bpm: at(d, BPM) });
  const where = beatWords(hits[drum]!);
  const one = hits[drum]!.length === 1;
  return {
    kind: 'Which drum plays here?',
    prompt: `Which drum plays only on beat${one ? '' : 's'} ${where}?`,
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: OPTIONS, correct: DRUMS.indexOf(drum) },
    hint: `Count 1 2 3 4 along with the clip and listen to what lands on ${where}.`,
    answer: `The ${DRUM[drum]!.name === 'Hi-hat' ? 'hi-hat' : DRUM[drum]!.name.toLowerCase()} plays on ${where}.`,
    why: drum === 'snare' && same(hits.snare!, [1, 3]) ? 'The snare on 2 and 4 is the backbeat, the crack that answers the kick.' : 'Each drum has its own row in the grid; this is where each one lands.',
    reveal: { song: clip, parts: [drumGrid()] },
  };
};

/* ---------- The beat and tempo ---------- */

export const fasterClip: Maker = (d, rng) => {
  const lo = between(rng, 80, 105);
  const hi = Math.min(MAX_BPM, lo + at(d, [50, 35, 25, 18, 12]));
  const aFaster = rng() < 0.5;
  const a = drumSong(basic(), { bpm: aFaster ? hi : lo });
  const b = drumSong(basic(), { bpm: aFaster ? lo : hi });
  return {
    kind: 'Faster or slower?',
    prompt: 'Which clip is faster?',
    text: 'The same beat, at two tempos.',
    clips: [{ label: 'A', song: a }, { label: 'B', song: b }],
    ask: { kind: 'choice', options: ['Clip A', 'Clip B'], correct: aFaster ? 0 : 1 },
    hint: 'Tap along with each one. The faster one makes your taps closer together.',
    answer: `Clip ${aFaster ? 'A' : 'B'} was faster: ${hi} BPM against ${lo}.`,
    why: 'A higher tempo plays the same pattern sooner, so the beats come closer together.',
  };
};

export const countBeats: Maker = (d, rng) => {
  const n = between(rng, at(d, [3, 4, 5, 6, 6]), at(d, [5, 6, 7, 8, 9]));
  const bars = Math.ceil(n / 4);
  const hat = Array.from({ length: n }, (_, i) => i);
  const clip = drumSong({ hat, kick: hat.filter((i) => i % 4 === 0) }, { bpm: at(d, BPM), bars });
  return {
    kind: 'Count the beats',
    prompt: 'How many beats did you hear?',
    text: 'It plays once.',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'count', fields: [{ label: 'Beats', correct: n, min: 1, max: 16 }] },
    hint: 'Count every tick out loud: 1, 2, 3 and on until it stops.',
    answer: `${n} beats.`,
    why: 'Each tick of the hi-hat is one beat here.',
    reveal: { song: clip, parts: [drumGrid(bars)] },
  };
};

export const matchTempo: Maker = (d, rng) => {
  const target = 5 * between(rng, 16, 30);
  const away = between(rng, 25, 40) * (target > 115 ? -1 : 1);
  const start = Math.max(MIN_BPM, Math.min(MAX_BPM, target + away));
  const tol = at(d, [8, 7, 6, 5, 4]);
  const correct = drumSong(basic(), { bpm: target });
  return {
    kind: 'Match the tempo',
    prompt: 'Match this tempo',
    text: `Move the Tempo slider until your beat plays at the clip's speed (within ${tol} BPM).`,
    clips: [{ label: 'the clip', song: correct }],
    ask: { kind: 'make', start: drumSong(basic(), { bpm: start }), parts: [{ part: 'tempo' }], correct, matches: (s) => Math.abs(s.bpm - target) <= tol },
    hint: 'Play the clip, then yours. If yours sounds rushed, slow it down.',
    answer: `The clip is at ${target} BPM.`,
    why: 'Anywhere close counts: the ear hears a few BPM either way as the same speed.',
  };
};

/* ---------- Hits and rests ---------- */

export const countKicks: Maker = (d, rng) => {
  const bars = d >= 3 ? 2 : 1;
  const n = 4 * bars;
  const kick = [0, ...steps(n - 1, rng, between(rng, 1, Math.min(4, n - 2))).map((s) => s + 1)].sort((a, b) => a - b);
  const hits: Record<string, number[]> = { hat: Array.from({ length: n }, (_, i) => i), kick };
  if (d >= 4) hits.snare = Array.from({ length: n }, (_, i) => i).filter((i) => i % 2 === 1 && !kick.includes(i));
  const clip = drumSong(hits, { bpm: at(d, BPM), bars });
  return {
    kind: 'Count the kicks',
    prompt: 'Count the beats and the kick hits',
    text: 'It plays once. The hi-hat ticks on every beat.',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'count', fields: [{ label: 'Beats', correct: n, min: 1, max: 16 }, { label: 'Kick hits', correct: kick.length, min: 0, max: 16 }] },
    hint: 'Count the hi-hat ticks for the beats. Then play it again and count only the low thumps.',
    answer: `${n} beats and ${kick.length} kick hit${kick.length === 1 ? '' : 's'}.`,
    why: 'The beats keep counting through the rests, where the kick is silent.',
    reveal: { song: clip, parts: [drumGrid(bars)] },
  };
};

const KICK_POOLS: number[][][] = [
  [[0, 1, 2, 3], [0, 2], [0, 1, 2]],
  [[0, 2, 3], [0, 1, 3], [0, 2]],
  [[1, 3], [0, 2, 3], [1, 2, 3]],
  [[0, 3], [0, 1], [2, 3]],
  [[1, 2], [1], [2], [0, 3], [1, 3]],
];

export const copyKick: Maker = (d, rng) => {
  const kick = pick(rng, KICK_POOLS[Math.max(0, Math.min(4, d - 1))]!);
  const hat = [0, 1, 2, 3];
  const bpm = at(d, [90, 95, 100, 105, 110]);
  const correct = drumSong({ hat, kick }, { bpm });
  return {
    kind: 'Copy the kick',
    prompt: 'Copy the kick you hear',
    text: 'The hi-hat is already in. Put the kick where you hear it.',
    clips: [{ label: 'the clip', song: correct }],
    ask: { kind: 'make', start: drumSong({ hat }, { bpm }), parts: [drumGrid()], correct, matches: (s) => same(hitsOf(s, T.drums, 'kick'), kick) },
    hint: 'Count 1 2 3 4 with the hi-hat and say "kick" where you hear the low thump.',
    answer: `The kick plays on ${beatWords(kick)}.`,
    why: kick.includes(3) && kick.includes(0) ? 'Beat 4 comes just before the loop starts again, so the kicks on 4 and 1 sound close together.' : 'The beats without a kick are rests: the count goes on through them.',
  };
};

/* ---------- Bars and loops ---------- */

export const countBars: Maker = (d, rng) => {
  const n = between(rng, at(d, [2, 3, 3, 3, 4]), at(d, [3, 4, 4, 5, 6]));
  const bars = Array.from({ length: n }, (_, i) => (i === 0 ? { ...basic(), kick: [0, 2] } : basic()));
  const clip = drumBars(bars, { bpm: at(d, BPM) });
  return {
    kind: 'Count the bars',
    prompt: 'Count the bars, then all the beats',
    text: 'It plays once. Each bar has four beats.',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'count', fields: [{ label: 'Bars', correct: n, min: 1, max: 8 }, { label: 'Beats altogether', correct: 4 * n, min: 1, max: 32 }] },
    hint: 'Count 1 2 3 4, then start again at 1: each 1 is a new bar.',
    answer: `${n} bars of 4 beats: ${4 * n} beats.`,
    why: 'Count 1 2 3 4 in each bar and keep going through the gaps in the kick. Here is the clip in the song lane.',
    reveal: { song: clip, parts: [lane] },
  };
};

const CHANGES: ((h: Record<string, number[]>) => { hits: Record<string, number[]>; words: string })[] = [
  (h) => ({ hits: { hat: h.hat! }, words: 'only the hi-hat played in it' }),
  () => ({ hits: { hat: [0, 1, 2, 3], kick: [0, 1, 2, 3] }, words: 'the kick played on every beat' }),
  (h) => ({ hits: { ...h, snare: [3] }, words: 'the snare played only on beat 4' }),
  (h) => ({ hits: { ...h, kick: [0, 2, 3] }, words: 'it had an extra kick on beat 4' }),
  (h) => ({ hits: { ...h, kick: [0, 3] }, words: 'its second kick moved from beat 3 to beat 4' }),
];

export const whichBar: Maker = (d, rng) => {
  const n = at(d, [2, 3, 4, 4, 4]);
  const changed = between(rng, 1, n - 1);
  const change = CHANGES[Math.max(0, Math.min(4, d - 1))]!(basic());
  const bars = Array.from({ length: n }, (_, i) => (i === changed ? change.hits : basic()));
  const clip = drumBars(bars, { bpm: at(d, BPM) });
  return {
    kind: 'Which bar changed?',
    prompt: 'Which bar is different?',
    text: 'Tap it in the song lane.',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: Array.from({ length: n }, (_, i) => `Bar ${i + 1}`), correct: changed, view: 'lane' },
    hint: 'Watch the bar numbers light up as it plays, and listen for the bar that breaks the pattern.',
    answer: `Bar ${changed + 1} was different.`,
    why: `In bar ${changed + 1} ${change.words}.`,
    reveal: { song: clip, parts: [lane] },
  };
};

/** Copy a whole beat: kick, then kick and snare, then all three; one bar, then two. */
export function copyBeatIn(meter: Meter): Maker {
  return (d, rng) => {
    const beats = meter.beats;
    const bars = d >= 4 ? 2 : 1;
    const n = beats * bars;
    const all = Array.from({ length: n }, (_, i) => i);
    const kick = all.filter((i) => i % beats === 0 || (rng() < 0.3 && i % beats !== 1));
    const parts = d <= 1 ? ['kick'] : d === 2 || d === 4 ? ['kick', 'snare'] : ['kick', 'snare', 'hat'];
    const hits: Record<string, number[]> = { kick };
    if (parts.includes('snare')) hits.snare = all.filter((i) => !kick.includes(i) && (beats === 3 ? i % beats !== 0 : i % 2 === 1));
    if (parts.includes('hat')) hits.hat = rng() < 0.5 ? all : all.filter((i) => i % 2 === 0);
    const bpm = at(d, [90, 95, 100, 105, 110]);
    const correct = drumSong(hits, { bpm, meter, bars });
    const words = parts.map((p) => DRUM[p]!.name.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1');
    return {
      kind: 'Copy the beat',
      prompt: 'Copy the beat you hear',
      text: `${bars === 2 ? 'Two bars' : 'One bar'} of ${meter.beats}/${meter.unit}: the ${words}.`,
      clips: [{ label: 'the clip', song: correct }],
      ask: {
        kind: 'make',
        start: drumSong({}, { bpm, meter, bars }),
        parts: [drumGrid(bars)],
        correct,
        matches: (s) => KIT.every((r) => same(hitsOf(s, T.drums, r, 0).concat(bars === 2 ? hitsOf(s, T.drums, r, 1).map((x) => x + beats) : []), hits[r] ?? [])),
      },
      hint: 'Copy one drum at a time: the kick first, then the snare, then the hi-hat.',
      answer: `${parts.map((p) => `${DRUM[p]!.name} on ${beatWords(hits[p]!)}`).join('; ')}.`,
      why: `Count ${Array.from({ length: beats }, (_, i) => i + 1).join(' ')} along with it and place each drum on its count.`,
    };
  };
}

export const timesPlayed: Maker = (d, rng) => {
  const n = at(d, [4, 4, 4, 5, 6]);
  const k = between(rng, 2, n - 1);
  const first: Record<string, number[]> = { ...basic(), kick: [0, 2] };
  const other: Record<string, number[]> = d <= 2 ? { hat: [0, 1, 2, 3], snare: [0, 1, 2, 3] } : { ...basic(), kick: [0, 1, 2] };
  const bars: Record<string, number[]>[] = Array.from({ length: n }, (_, i) => (i < k ? first : i === n - 1 ? { ...other, snare: [3] } : other));
  const clip = drumBars(bars, { bpm: at(d, BPM) });
  return {
    kind: 'Count the repeats',
    prompt: 'How many times did the first bar play before it changed?',
    text: 'It plays once.',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'count', fields: [{ label: 'Times', correct: k, min: 1, max: 8 }] },
    hint: 'Count the bars: 1 2 3 4 is one bar. Stop counting when the beat changes.',
    answer: `${k} times.`,
    why: `Bars 1 to ${k} are the same block, copied; bar ${k + 1} is where it changes.`,
    reveal: { song: clip, parts: [lane] },
  };
};

/* ---------- Splitting the beat ---------- */

const HAT_EVERY: Record<number, number> = { 1: 4, 2: 2, 4: 1 };

export const hatsPerBeat: Maker = (d, rng) => {
  const per = pick(rng, [1, 2, 4]);
  const all = Array.from({ length: 16 }, (_, i) => i);
  const hits: Record<string, number[]> = { hat: all.filter((i) => i % HAT_EVERY[per]! === 0) };
  if (d >= 2) hits.kick = [0, 8];
  if (d >= 3) hits.snare = [4, 12];
  if (d >= 5) hits.kick = [0, 6, 8];
  const clip = drumSong(hits, { bpm: at(d, [80, 88, 96, 104, 112]), grid: 16 });
  return {
    kind: 'Hats per beat',
    prompt: 'How many hi-hats on each beat?',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: ['One', 'Two', 'Four'], correct: [1, 2, 4].indexOf(per) },
    hint: 'Count "1 2 3 4" slowly. Is there a tick only on each number, one between, or three between?',
    answer: per === 1 ? 'One a beat: quarter notes.' : per === 2 ? 'Two a beat: eighth notes, "1 and 2 and".' : 'Four a beat: sixteenth notes, "1 e and a".',
    why: 'At 16 steps a bar, each beat has four squares; the beat\'s own square is the darker one.',
    reveal: { song: clip, parts: [drumGrid()] },
  };
};

export const copyHats: Maker = (d, rng) => {
  const all = Array.from({ length: 16 }, (_, i) => i);
  const eighths = all.filter((i) => i % 2 === 0);
  const pools: number[][] = [
    eighths,
    [0, 1, 2, 3, ...eighths.filter((i) => i >= 4)],
    all.filter((i) => i % 4 === 2),
    [...eighths, 13, 15].sort((a, b) => a - b),
    all.filter((i) => i % 2 === 0 || (i % 4 === 3 && rng() < 0.6)),
  ];
  const hat = pools[Math.max(0, Math.min(4, d - 1))]!;
  const base = { kick: [0, 8], snare: [4, 12] };
  const bpm = at(d, [80, 85, 90, 95, 100]);
  const correct = drumSong({ ...base, hat }, { bpm, grid: 16 });
  return {
    kind: 'Copy the hats',
    prompt: 'Copy this hi-hat pattern',
    text: 'The kick and snare are in. Put the hi-hat where you hear it.',
    clips: [{ label: 'the clip', song: correct }],
    ask: { kind: 'make', start: drumSong(base, { bpm, grid: 16 }), parts: [drumGrid()], correct, matches: (s) => same(hitsOf(s, T.drums, 'hat'), hat) },
    hint: 'Count "1 e and a 2 e and a" and say where each tick lands.',
    answer: d === 3 ? 'The hi-hat plays on every "and", between the beats.' : `The hi-hat plays ${hat.length} times in the bar.`,
    why: 'Each beat has four squares: the beat, "e", "and", "a". Eighth notes use the beat and the "and".',
  };
};

export const noteLength: Maker = (d) => {
  const items = [
    { note: 'quarter note', beats: '1 beat' },
    { note: 'half note', beats: '2 beats' },
    { note: 'whole note', beats: '4 beats' },
    { note: 'eighth note', beats: 'Half a beat' },
    { note: 'sixteenth note', beats: 'A quarter of a beat' },
  ];
  const it = items[Math.max(0, Math.min(4, d === 1 ? 1 : d - 1))]!;
  const options = ['A quarter of a beat', 'Half a beat', '1 beat', '2 beats', '4 beats'];
  return {
    kind: 'Note lengths',
    prompt: `How long does a ${it.note} last?`,
    clips: [],
    ask: { kind: 'choice', options, correct: options.indexOf(it.beats) },
    hint: 'A quarter note is one beat. Halve it or double it from there.',
    answer: `A ${it.note} lasts ${it.beats.toLowerCase()}.`,
    why: 'Two eighths fill a beat, four sixteenths fill a beat, a half note is two beats and a whole note four.',
  };
};

/* ---------- Time signatures ---------- */

export const threeOrFour: Maker = (d, rng) => {
  const beats = rng() < 0.5 ? 3 : 4;
  const all = Array.from({ length: beats * 2 }, (_, i) => i);
  const hits: Record<string, number[]> = { kick: all.filter((i) => i % beats === 0), hat: all };
  if (d <= 3) hits.snare = all.filter((i) => i % beats !== 0);
  else if (d === 4) hits.snare = all.filter((i) => i % beats === beats - 1);
  const clip = drumSong(hits, { bpm: at(d, [90, 100, 110, 120, 132]), meter: { beats, unit: 4 }, bars: 2 });
  return {
    kind: '3 or 4 beats?',
    prompt: 'How many beats are in each bar?',
    text: 'The kick marks beat 1 of every bar.',
    clips: [{ label: 'the clip', song: clip }],
    ask: { kind: 'choice', options: ['3 beats', '4 beats'], correct: beats === 3 ? 0 : 1 },
    hint: 'Count from one kick to the next: 1 2 3, or 1 2 3 4?',
    answer: beats === 3 ? 'Three beats a bar: 3/4.' : 'Four beats a bar: 4/4.',
    why: beats === 3 ? 'Three beats a bar is the waltz feel: ONE two three.' : 'Four beats a bar is the most common time signature.',
    reveal: { song: clip, parts: [drumGrid(2)] },
  };
};

export const bottomNumber: Maker = (d) => {
  const options = ['Three beats in each bar', 'Each beat is a quarter note', 'There are four bars', 'Each beat is an eighth note'];
  const qs = [
    { q: 'In 3/4, what does the 4 mean?', a: 1 },
    { q: 'In 3/4, what does the 3 mean?', a: 0 },
    { q: 'In 4/4, what does the bottom 4 mean?', a: 1 },
    { q: 'In 6/8, what does the 8 mean?', a: 3 },
    { q: 'In 3/8, what does the 3 mean?', a: 0 },
  ];
  const it = qs[Math.max(0, Math.min(4, d - 1))]!;
  return {
    kind: 'The two numbers',
    prompt: it.q,
    clips: [],
    ask: { kind: 'choice', options, correct: it.a },
    hint: 'The top number counts beats in a bar. The bottom one names the note that is one beat.',
    answer: options[it.a]!,
    why: 'Top: how many beats in each bar. Bottom: which note gets one beat, 4 for a quarter note and 8 for an eighth.',
  };
};
