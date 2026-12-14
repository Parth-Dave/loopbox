import { addTrack, defaultSong } from '../core/song/actions';
import type { Song } from '../core/song/types';
import { instrument, presetSound } from '../core/audio/instruments';

/** Original, small arrangements. Descriptions name the particular sketch. */
export const STYLES = [
  { id: 'neutral', name: 'Just drums', bpm: 90, bass: [], hook: [], snare: [], description: 'A quiet pulse and a low kick, with space to count.' },
  { id: 'pop', name: 'Pop', bpm: 79, bass: [0, 8], hook: [2, 6, 12], snare: [4, 12], description: 'A gentle 6/8 keyboard study: six small counts grouped into two, with warm chords.' },
  { id: 'rock', name: 'Rock', bpm: 108, bass: [0, 4, 8, 12], hook: [0, 8, 14], snare: [4, 12], description: 'A repeated low figure and a firm snare answer.' },
  { id: 'metal', name: 'Metal', bpm: 136, bass: [0, 2, 4, 8, 10], hook: [0, 4, 8], snare: [4, 12], description: 'A low repeating synth riff with a stop near the end.' },
  { id: 'hip-hop', name: 'Hip hop', bpm: 84, bass: [0, 7, 10], hook: [3, 11], snare: [4, 12], description: 'A sparse bass line leaves room around the snare.' },
  { id: 'bollywood', name: 'Bollywood', bpm: 104, bass: [0, 8], hook: [0, 3, 6, 10, 14], snare: [4, 12], description: 'An original film-pop phrase with a high answering note.' },
  { id: 'punjabi-hip-hop', name: 'Punjabi hip hop', bpm: 96, bass: [0, 6, 12], hook: [2, 7, 14], snare: [4, 12], description: 'A plucked synth answer over a low, spacious rap backing.' },
  { id: 'desi-hip-hop', name: 'Desi hip hop', bpm: 140, bass: [0, 7, 10], hook: [3, 6, 14], snare: [8, 15], description: 'Sub-bass, a short bell-like hook and a half-time snare.' },
  { id: 'jazz', name: 'Jazz', bpm: 116, bass: [0, 4, 8, 12], hook: [3, 9, 14], snare: [6, 14], description: 'A walking synth bass under light chord answers.' },
  { id: 'bossa-nova', name: 'Bossa nova', bpm: 124, bass: [0, 6, 8, 14], hook: [0, 6, 10, 14], snare: [4, 10], description: 'A soft syncopated chord sketch over a steady bass pattern.' },
] as const;
export type StyleId = typeof STYLES[number]['id'];
/** The first two styles being refined. The wider catalog stays available for authoring. */
export const AVAILABLE_STYLES = STYLES.filter((style) => ['neutral', 'pop', 'desi-hip-hop'].includes(style.id));
export function styleById(id: unknown) {
  return STYLES.find((style) => style.id === id) ?? STYLES[0];
}
export const PRACTICE_TARGETS = [[0, 1, 2, 3], [0, 2, 3], [1, 3], [0, 3], [1, 2]];
export function countTarget(styleId: StyleId): number[] {
  return styleId === 'punjabi-hip-hop' || styleId === 'desi-hip-hop' ? [0, 1, 3] : [1, 3];
}
export function creativeAnswer(pattern: boolean[]): boolean {
  return pattern.length === 4 && pattern.filter(Boolean).length === 2 &&
    !(pattern[0] && (pattern[2] || pattern[3]));
}

/** Kicks are whole-beat answer notes. All backing notes remain authored grid steps. */
export function arrangement(styleId: StyleId, kicks: readonly number[], backing = true): Song {
  const style = styleById(styleId);
  let song = defaultSong();
  song.bpm = style.bpm;
  // Keep the counted pulse even in this foundation exercise.
  song.swing = 0;
  song.key = 0;
  song.scale = styleId === 'jazz' || styleId === 'bossa-nova' ? 'major' : 'minor';
  song.prog = [0, 0, 0, 0];
  song.tracks[0]!.id = 'learn-drums';
  song.tracks[0]!.blocks[0]!.id = 'learn-drums-block';
  const lane = (steps: readonly number[]) => Array.from({ length: 16 }, (_, i) => steps.includes(i) ? 1 : 0);
  song.tracks[0]!.blocks[0]!.pattern = {
    kick: lane(kicks.map((beat) => beat * 4)),
    hat: lane([0, 4, 8, 12]),
    snare: lane(backing ? style.snare : []),
  };
  song.tracks[0]!.vol = -7;
  if (styleId === 'pop') {
    song.scale = 'major';
    song.tracks[0]!.sound = { ...presetSound(instrument('drums'), 'Tight'), kickLen: .15, snareLen: .2, hatLen: .12, echo: 0 };
  } else if (styleId === 'desi-hip-hop') {
    song.tracks[0]!.sound = { ...presetSound(instrument('drums'), 'Boom'), kickPitch: .15, kickLen: .52, snareLen: .13, hatLen: .08, bright: .78, echo: 0 };
  }
  if (!backing || styleId === 'neutral') return song;
  for (const [type, positions] of [['bass', style.bass], [styleId === 'jazz' || styleId === 'bossa-nova' ? 'pad' : 'lead', style.hook]] as const) {
    song = addTrack(song, type, () => .5);
    const track = song.tracks.at(-1)!;
    track.id = 'learn-' + type;
    track.blocks[0]!.id = 'learn-' + type + '-block';
    track.vol = type === 'bass' ? -18 : -20;
    const pattern = Array.from({ length: 8 }, () => Array<number>(16).fill(0));
    positions.forEach((at, i) => {
      pattern[type === 'bass' ? i % 2 : [0, 2, 4, 2, 6][i % 5]!]![at] = 1;
      if (type === 'pad') pattern[4]![at] = 1;
    });
    track.blocks[0]!.pattern = pattern;
    if (styleId === 'pop') {
      track.sound = type === 'bass'
        ? { ...presetSound(instrument('bass'), 'Rubber'), wave: 'triangle', bright: .4, wah: .08, hold: .4, echo: 0 }
        : { ...presetSound(instrument('lead'), 'Glass'), wave: 'triangle', attack: .12, hold: .25, release: .4, echo: .08 };
    } else if (styleId === 'desi-hip-hop') {
      track.sound = type === 'bass'
        ? { ...presetSound(instrument('bass'), 'Sub'), wave: 'sine', attack: 0, hold: .85, release: .36, glide: .15, gate: .8, echo: 0 }
        : { ...presetSound(instrument('lead'), 'Bell'), attack: 0, hold: 0, release: .2, bright: .65, echo: .15 };
      if (type === 'bass') track.vol = -15;
    }
  }
  return song;
}

/** Contextual listening uses an authored groove, with its own sound palette. */
export type StudyPhase = 'opening' | 'verse' | 'full';
export function genreArrangement(style: StyleId, phase: StudyPhase = 'verse'): Song {
  let song = arrangement(style, style === 'pop' ? [0, 1, 2, 3] : [0, 2]);
  if (style === 'desi-hip-hop') {
    const drum = song.tracks[0]!.blocks[0]!.pattern as Record<string, number[]>;
    drum.kick = Array.from({ length: 16 }, (_, i) => [0, 7, 10].includes(i) ? 1 : 0);
    drum.hat = Array.from({ length: 16 }, (_, i) => [0, 2, 4, 6, 8, 10, 12, 14, 15].includes(i) ? 1 : 0);
  } else if (style === 'pop') {
    song = addTrack(song, 'pad', () => .5);
    const chords = song.tracks.at(-1)!;
    chords.id = 'learn-pop-chords';
    chords.vol = -25;
    chords.sound = { ...presetSound(instrument('pad'), 'Warm'), wave: 'triangle', attack: .25, release: .4, bright: .45, echo: 0 };
    chords.blocks[0]!.id = 'learn-pop-chords-block';
    chords.blocks[0]!.pattern = Array.from({ length: 8 }, (_, row) => Array.from({ length: 16 }, (_, i) => [0, 2, 4].includes(row) && [0, 8].includes(i) ? 1 : 0));
  }
  if (phase === 'opening') {
    for (const track of song.tracks) {
      track.mute = style === 'pop' ? track.type === 'drums' || track.type === 'bass' : track.type === 'bass';
      if (style === 'desi-hip-hop' && track.type === 'drums') {
        track.blocks[0]!.pattern = { hat: Array.from({ length: 16 }, (_, i) => i % 4 === 0 ? 1 : 0) };
        track.vol = -16;
      }
    }
  } else if (phase === 'full') {
    for (const track of song.tracks) track.vol += track.type === 'drums' ? 1 : 2;
    const drum = song.tracks[0]!.blocks[0]!.pattern as Record<string, number[]>;
    drum.ohat = Array.from({ length: 16 }, (_, i) => (style === 'pop' ? [6, 14] : [14]).includes(i) ? 1 : 0);
    if (style === 'desi-hip-hop') drum.hat = Array.from({ length: 16 }, (_, i) => i % 2 === 0 || i >= 12 ? 1 : 0);
  }
  if (style === 'pop') {
    song.key = 9;
    song.meter = { beats: 6, unit: 8 };
    song.stepsPerBar = 12;
    song.prog = Array<number>(6).fill(0);
    for (const track of song.tracks) {
      const block = track.blocks[0]!;
      block.grid = 12;
      if (Array.isArray(block.pattern)) {
        block.pattern = block.pattern.map((lane) => Array.from({ length: 12 }, (_, i) => lane[Math.floor(i * 16 / 12)] ?? 0));
      } else {
        block.pattern = {
          kick: Array.from({ length: 12 }, (_, i) => [0, 6].includes(i) ? 1 : 0),
          snare: Array.from({ length: 12 }, (_, i) => i === 6 ? 1 : 0),
          hat: Array.from({ length: 12 }, (_, i) => i % 2 === 0 ? 1 : 0),
          ohat: Array.from({ length: 12 }, (_, i) => phase === 'full' && i === 10 ? 1 : 0),
        };
      }
    }
  }
  return song;
}

/** Add the selected original backing to another meter-aware lesson song. */
export function withStyle(song: Song, style: StyleId): Song {
  if (style === 'neutral') return song;
  const backing = arrangement(style, []);
  const grid = song.stepsPerBar;
  const tracks = backing.tracks.slice(1).map((track) => ({
    ...track,
    blocks: track.blocks.map((block) => ({
      ...block, grid, bars: song.length,
      pattern: (block.pattern as number[][]).map((lane) => Array.from({ length: grid * song.length }, (_, i) => lane[Math.floor((i % grid) * 16 / grid)] ?? 0)),
    })),
  }));
  return { ...song, bpm: backing.bpm, tracks: [...song.tracks, ...tracks] };
}

export interface BeatState {
  page: number;
  example: boolean[];
  comparisons: boolean[][];
  selected: number;
  answers: string[];
  counted: boolean;
  creation: boolean[];
  created: boolean;
  level: number;
  unlocked: number;
  completed: number[];
  drafts: boolean[][];
}
export function freshBeatState(): BeatState {
  return { page: 0, example: [true, true, true, true], comparisons: [[true, false, true, false], [true, false, false, true]], selected: 0, answers: ['', ''], counted: false, creation: [false, false, false, false], created: false, level: 1, unlocked: 1, completed: [], drafts: PRACTICE_TARGETS.map(() => [false, false, false, false]) };
}
export interface LearningState {
  optional: { topic: string; amount: number; answer: string; round: number; completed: string[] };
  style: StyleId;
  preferences: StyleId[];
  beats: Partial<Record<StyleId, BeatState>>;
  ear: { tool: string; notes: boolean[]; round: number; answer: string; checked: boolean; show: boolean; attempts: number };
}
export function freshLearning(): LearningState {
  return { optional: { topic: 'sound', amount: .2, answer: '', round: 0, completed: [] }, style: 'neutral', preferences: [], beats: {}, ear: { tool: 'change', notes: [false, false, false, false], round: 0, answer: '', checked: false, show: false, attempts: 0 } };
}
export function restoreLearning(value: unknown): LearningState {
  const seed = freshLearning();
  if (!value || typeof value !== 'object') return seed;
  const raw = value as Partial<LearningState>;
  seed.style = AVAILABLE_STYLES.some((style) => style.id === raw.style) ? styleById(raw.style).id : 'neutral';
  seed.preferences = Array.isArray(raw.preferences) ? [...new Set(raw.preferences.filter((id) => AVAILABLE_STYLES.some((style) => style.id === id)))] : [];
  const bools = (v: unknown): v is boolean[] => Array.isArray(v) && v.length === 4 && v.every((x) => typeof x === 'boolean');
  for (const style of STYLES) {
    const saved = raw.beats?.[style.id];
    if (!saved || typeof saved !== 'object') continue;
    const state = freshBeatState();
    state.page = Number.isInteger(saved.page) ? Math.max(0, Math.min(3, saved.page)) : 0;
    state.selected = saved.selected === 1 ? 1 : 0;
    state.level = Number.isInteger(saved.level) ? Math.max(1, Math.min(5, saved.level)) : 1;
    state.unlocked = Number.isInteger(saved.unlocked) ? Math.max(1, Math.min(5, saved.unlocked)) : 1;
    state.completed = [1, 2, 3, 4, 5].filter((level) => saved.completed?.includes(level));
    for (const key of ['example', 'creation'] as const) if (bools(saved[key])) state[key] = saved[key].slice();
    for (const key of ['comparisons', 'drafts'] as const) state[key] = state[key].map((defaultRow, i) => bools(saved[key]?.[i]) ? saved[key][i]!.slice() : defaultRow);
    state.answers = [0, 1].map((i) => typeof saved.answers?.[i] === 'string' ? saved.answers[i]!.slice(0, 3) : '');
    state.counted = saved.counted === true;
    state.created = saved.created === true && creativeAnswer(state.creation);
    seed.beats[style.id] = state;
  }
  const optional = raw.optional;
  if (optional && typeof optional === 'object') seed.optional = {
    topic: ['sound', 'echo', 'mix'].includes(optional.topic) ? optional.topic : 'sound',
    amount: typeof optional.amount === 'number' && Number.isFinite(optional.amount) ? Math.max(0, Math.min(1, optional.amount)) : .2,
    answer: typeof optional.answer === 'string' ? optional.answer.slice(0, 1) : '',
    round: Number.isInteger(optional.round) ? Math.max(0, optional.round) : 0,
    completed: ['sound', 'echo', 'mix'].filter((topic) => optional.completed?.includes(topic)),
  };
  const ear = raw.ear;
  if (ear && typeof ear === 'object') seed.ear = {
    tool: ['change', 'echo', 'part', 'section', 'pulse'].includes(ear.tool) ? ear.tool : 'change',
    notes: bools(ear.notes) ? ear.notes.slice() : [false, false, false, false],
    round: Number.isInteger(ear.round) ? Math.max(0, Math.min(3, ear.round)) : 0,
    answer: typeof ear.answer === 'string' ? ear.answer.slice(0, 2) : '',
    checked: ear.checked === true, show: ear.show === true,
    attempts: Number.isInteger(ear.attempts) ? Math.max(0, ear.attempts) : 0,
  };
  return seed;
}
