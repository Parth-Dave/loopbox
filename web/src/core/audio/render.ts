/* Download as audio: the song is
   played into Tone.js's offline renderer with the same graph and instruments as the speakers,
   then written as a 16-bit stereo WAV (wav.ts). Echoes are left to fade out after the last bar.

   Tone.js has one current context, so the render switches to an offline one and back. The live
   sound must be held meanwhile (Session.holdSound), or its changes would land in the render. */
import { barTicks, meterOf, TICKS_PER_QUARTER } from '../song/meter';
import { typesUsed } from '../song/effects';
import { HALL_SIZES } from './effects/sound';
import type { Song } from '../song/types';
import type { ToneLib } from './instruments/types';
import { Player } from './player';
import { encodeWav, wavBytes } from './wav';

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

export interface RenderOptions {
  /** After each bar is played into the file: bars done, bars in all. */
  onBar?(done: number, total: number): void;
}

/** Plays bars `from` to `to` into a WAV file. Must not run while the live sound plays. */
export async function renderWav(T: ToneLib, song: Song, range: RenderRange, opts: RenderOptions = {}): Promise<ArrayBuffer> {
  const total = range.to - range.from + 1;
  const ctx = new T.OfflineContext(2, renderSeconds(song, range), RENDER_RATE);
  const live = T.getContext();
  T.setContext(ctx);
  let player: Player | null = null;
  try {
    let last = -1;
    player = new Player(T, {
      getSong: () => song,
      onStep: (pos) => {
        if (pos.step !== 0 || pos.bar === last) return;
        last = pos.bar;
        opts.onBar?.(Math.min(total, pos.bar - range.from), total);
      },
      onState: () => {},
    });
    await player.startOffline(range.from, range.to);
    const buffer = await ctx.render(true);
    opts.onBar?.(total, total);
    const channels = [0, 1].map((c) => buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1)));
    return encodeWav(channels, buffer.sampleRate);
  } finally {
    player?.dispose();
    T.setContext(live);
  }
}
