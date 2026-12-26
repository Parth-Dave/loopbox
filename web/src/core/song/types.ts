/* The song: plain data, saved as-is. No audio objects and no screen state live here.
   See docs/redesign/02-song-model.md. */
import type { SoundSettings } from '../audio/instruments/types';
import type { Pattern } from '../patterns';
import type { ScaleId } from '../theory';
import type { Meter } from './meter';

export const SONG_VERSION = 1;
export const MIN_BPM = 70;
export const MAX_BPM = 170;
export const MAX_SWING = 0.6;
/** Loudness sliders, in dB. The bottom is silent. */
export const MIN_DB = -36;
export const MAX_DB = 6;
/** Longest song title, in characters. */
export const MAX_TITLE = 60;
/** Steps in a 4/4 bar that a block can be set to. Other meters have their own list: `gridsFor` in ./meter. */
/** Block lengths offered in the editor. The format allows any whole number of bars. */
export const BLOCK_LENGTHS = [1, 2, 4, 8] as const;

export interface SavedSound {
  name: string;
  params: SoundSettings;
}

/** One effect put somewhere in the song (see core/song/effects.ts). The same item can sit on a step, a bar, a block, an instrument, a bar of the song or the whole song. */
export interface EffectUse {
  id: string;
  /** Effect id from the registry in core/audio/effects. */
  type: string;
  /** 0 to 1. */
  amount: number;
  /** The effect's one extra control, if it has one (e.g. Echo's time), 0 to 1. */
  extra?: number;
  /** How the amount moves by itself while the song plays. Missing: it stays where it is. */
  move?: MoveId;
  /** How fast it moves, 0 (over eight bars) to 1 (several times a beat). */
  speed?: number;
}

/** A slow wave, up and down; a climb that starts over; a fall that starts over; two levels in turn; a new level each time; an aimless wander. */
export const MOVES = ['wave', 'up', 'down', 'flip', 'random', 'drift'] as const;
export type MoveId = typeof MOVES[number];

/** Steps of a block, in the block's own grid, counted from the block's start. `to` is not included. */
export interface Span {
  from: number;
  to: number;
}

/** An effect on a block. No span: the whole block. A span: one step, or one bar of the block. */
export interface BlockEffect extends EffectUse {
  span?: Span;
}

/** An effect on a run of bars of the song, for every instrument: from `bar` up to `to` (not
    included). No `to`: the one bar (docs/redesign/14). */
export interface BarEffect extends EffectUse {
  bar: number;
  to?: number;
}

/** An effect on an instrument. No `bar`: everything it plays, over the whole song as it grows.
    With `bar` and `to`: only from bar `bar` up to `to` (not included) (docs/redesign/14). */
export interface TrackEffect extends EffectUse {
  bar?: number;
  to?: number;
}

export interface Block {
  id: string;
  /** Bar the block begins on (0 is the first bar). */
  start: number;
  /** How many bars it lasts. */
  bars: number;
  /** false = muted; the notes are kept. */
  on: boolean;
  /** Steps in one bar of this block. Missing = the song's `stepsPerBar`. */
  grid?: number;
  /** bars x grid steps. */
  pattern: Pattern;
  /** The block written as Strudel code instead of steps: one pattern, one bar per cycle. `pattern` is kept, for going back to steps. */
  code?: string;
  /** Effects on the whole block or on some of its steps. */
  fx?: BlockEffect[];
}

export interface Track {
  id: string;
  /** Instrument id from the registry. */
  type: string;
  /** Name of the built-in or saved sound, or null once it has been edited. */
  soundName: string | null;
  /** The built-in or saved sound this one started from. Kept after edits, so a control can go back to it. */
  from?: string;
  sound: SoundSettings;
  /** Loudness in dB; 0 is the default. */
  vol: number;
  mute: boolean;
  solo: boolean;
  /** Ordered by start; never overlapping. */
  blocks: Block[];
  /** Effects on everything this instrument plays, or on a run of its bars. */
  fx?: TrackEffect[];
  /** Drums: the drum rows shown, in kit order. Missing = the classic five (docs/redesign/12). */
  rows?: string[];
}

export interface Song {
  /** Written for older readers only; nothing checks it (docs/redesign/07, rule R10). */
  v: typeof SONG_VERSION;
  /** The song's name. Missing or empty: shown as "Untitled song". */
  title?: string;
  /** Style used for new ideas. Missing is the usual Studio phrasing. */
  style?: string;
  bpm: number;
  swing: number;
  /** Index into KEYS. */
  key: number;
  scale: ScaleId;
  /** Time signature, chosen when the song is started. Missing = 4/4 (songs saved before meters existed). */
  meter?: Meter;
  /** One chord (scale degree 0 to 6) per beat, so as many as the meter has beats. */
  prog: number[];
  /** Show which notes fit the current chord in the editor. */
  guide: boolean;
  /** Steps in one bar for blocks that do not choose their own. One of `gridsFor(meter)`. */
  stepsPerBar: number;
  /** Loudness of the whole song in dB; missing = 0. */
  master?: number;
  /** Bars in the song. No maximum. */
  length: number;
  /** Rows, top to bottom. No maximum. */
  tracks: Track[];
  mySounds: Record<string, SavedSound[]>;
  /** Effects on the whole song. */
  fx?: EffectUse[];
  /** Effects on a run of bars of the song, every instrument. */
  barFx?: BarEffect[];
  /** Named runs of bars ("Intro", "Verse"), in order, never overlapping. Missing = none. */
  sections?: Section[];
}

/** A named run of bars (docs/redesign/10, C5). Only a name: the sound does not change. */
export interface Section {
  start: number;
  bars: number;
  name: string;
}
