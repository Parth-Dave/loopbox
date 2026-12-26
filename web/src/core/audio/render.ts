/* Size and duration of the shared Strudel rendering path. */
import { barTicks, meterOf, TICKS_PER_QUARTER } from '../song/meter';
import { typesUsed } from '../song/effects';
import { HALL_SIZES } from './effects/sound';
import type { Song } from '../song/types';
import { wavBytes } from './wav';

export const RENDER_RATE = 44_100;
/** Seconds left after the last bar for the echo and reverb to fade. */
export const TAIL_SECONDS = 3;

export interface RenderRange {
  /** First bar, from 0. */
  from: number;
  /** Last bar, included. */
  to: number;
}

/** Seconds one bar takes. Tempo counts quarter notes. */
export function barSeconds(song: Song): number {
  return (barTicks(meterOf(song)) / TICKS_PER_QUARTER) * (60 / song.bpm);
}

/** How long the file plays, in seconds, echoes included. */
export function renderSeconds(song: Song, range: RenderRange): number {
  const tail = typesUsed(song).has('hall') ? HALL_SIZES[HALL_SIZES.length - 1]!.seconds + 0.2 : TAIL_SECONDS;
  return (range.to - range.from + 1) * barSeconds(song) + tail;
}

/** How big the WAV will be, in bytes. */
export function renderBytes(song: Song, range: RenderRange): number {
  return wavBytes(Math.ceil(renderSeconds(song, range) * RENDER_RATE), 2);
}

