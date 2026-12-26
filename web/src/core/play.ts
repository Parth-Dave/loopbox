/* What a session needs from whatever makes the sound. The engine lives in platform/strudel and is
   passed in, so core stays free of the browser and of Strudel. */
import type { CodeMark } from './strudel/types';
import type { Song } from './song/types';

export interface Position {
  bar: number;
  step: number;
}

export interface LoopRange {
  start: number;
  bars: number;
}

export interface PlayerHost {
  getSong(): Song;
  /** In time with the sound, once per clock step. `hits`: the tracks that played a note. `res`: clock steps in a bar. */
  onStep(pos: Position, hits: string[], waiting: string[], res: number): void;
  onState(playing: boolean): void;
}

/** Plays one song. Rules (docs/redesign/02-song-model.md): time goes round from the last bar to the first; muting a
    block and jumping wait for the next bar line; note edits are heard on the next step; a range of bars can be looped. */
export interface SongPlayer {
  readonly playing: boolean;
  /** From a tap or key press. False when the browser blocked sound. `once`: stop at the end. `through`: the last bar. */
  start(fromBar?: number, once?: boolean, through?: number): Promise<boolean>;
  stop(): void;
  jump(bar: number): void;
  setLoop(loop: LoopRange | null): void;
  /** Practice tempo: 0.5 is half speed. The song is not changed. */
  setRate(rate: number): void;
  /** Bar plus fraction of the bar heard now; null when stopped. */
  position(): number | null;
  /** How loud each instrument is now, 0 to 1, by track id. */
  levels(): Record<string, number>;
  /** Blocks whose mute switch takes effect at the next bar line. */
  waiting(song: Song): string[];
  /** Turns sound on (from a tap) without playing. */
  arm(): Promise<boolean>;
  /** The song changed. */
  sync(song: Song): void;
  preview(trackId: string, what: string | number[], gate?: string): void;
  holdPreview(trackId: string, what: string | number[], gate?: string): () => void;
  /** Which parts of the song's code are heard now, for the Code view. */
  marks(): CodeMark[];
  dispose(): void;
}

export interface RenderRange {
  /** First bar, from 0. */
  from: number;
  /** Last bar, included. */
  to: number;
}

export interface RenderOptions {
  /** Bars done, bars in all. */
  onBar?(done: number, total: number): void;
}

export interface SoundEngine {
  open(host: PlayerHost): SongPlayer;
  /** Plays bars into a WAV file. The live sound must be held meanwhile (Session.holdSound). */
  render(song: Song, range: RenderRange, opts?: RenderOptions): Promise<ArrayBuffer>;
}
