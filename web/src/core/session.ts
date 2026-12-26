/* A session: one open song that can be changed, undone and played
   (docs/redesign/08, "Session"; DEC-020). Studio, Learn and later a game round
   each open one. Plain TypeScript: Svelte wrappers mirror it into screen state
   (state/song.svelte.ts, state/playback.svelte.ts), and Learn uses it directly.

   Strudel is passed in, never imported, so the engine stays free of the
   browser. A session without `engine` has no sound; a session without `save`
   writes nothing (a lesson, a game round, a song someone shared). */
import type { SoundEngine, SongPlayer, LoopRange, Position } from './play';
import { createHistory, type History } from './song/history';
import type { Song } from './song/types';

export interface SessionOptions {
  song: Song;
  /** The audio library. Missing: no sound. */
  engine?: SoundEngine;
  /** Writes the song. Missing: nothing is saved. Called after `saveDelayMs` without a change, so a drag is one write,
      and at least every five `saveDelayMs` while changes keep coming. */
  save?: (song: Song) => unknown;
  saveDelayMs?: number;
  undoSteps?: number;
}

export type StepListener = (pos: Position, hits: string[], waiting: string[], res: number) => void;

export class Session {
  private current: Song;
  private undoList: History<Song>;
  private player: SongPlayer | null;
  private save?: (song: Song) => unknown;
  private saveDelay: number;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** When a save waiting for a pause is written anyway. */
  private due = 0;
  /** Sound has been unlocked by a tap, so the audio follows every song change. */
  private armed = false;
  private loop: LoopRange | null = null;
  private rate = 1;
  /** While a song is rendered into a file, the live sound waits (Strudel has one current context). */
  private held = false;
  private changeFns = new Set<(song: Song) => void>();
  private stepFns = new Set<StepListener>();
  private stateFns = new Set<(playing: boolean) => void>();

  constructor(opts: SessionOptions) {
    this.current = opts.song;
    this.undoList = createHistory<Song>(opts.undoSteps ?? 100);
    this.save = opts.save;
    this.saveDelay = opts.saveDelayMs ?? 400;
    this.player = null;
    if (opts.engine) this.useSound(opts.engine);
  }

  /** Gives a session made without sound its audio library, once it is loaded (the Studio loads Strudel after the home page). */
  useSound(engine: SoundEngine): void {
    if (this.player) return;
    this.player = engine.open({
      getSong: () => this.current,
      onStep: (pos, hits, waiting, res) => { for (const fn of this.stepFns) fn(pos, hits, waiting, res); },
      onState: (playing) => { for (const fn of this.stateFns) fn(playing); },
    });
    this.player.setLoop(this.loop);
    this.player.setRate(this.rate);
  }

  get song(): Song {
    return this.current;
  }

  marks() {
    return this.player?.marks() ?? [];
  }

  get playing(): boolean {
    return this.player?.playing ?? false;
  }

  canUndo(): boolean {
    return this.undoList.canUndo();
  }

  canRedo(): boolean {
    return this.undoList.canRedo();
  }

  /** Words for the newest undo step. */
  nameStep(words: string): void {
    this.undoList.name(words);
  }

  /** Words for the steps undo would take back, newest first ("" for a step with none). */
  undoNames(): string[] {
    return this.undoList.names();
  }

  /** Words for the step redo would bring back, or "". */
  redoName(): string {
    return this.undoList.redoName();
  }

  /** After every change, including undo, redo and replace. Returns a function that stops listening. */
  onChange(fn: (song: Song) => void): () => void {
    this.changeFns.add(fn);
    return () => this.changeFns.delete(fn);
  }

  /** In time with the sound, once per clock step. */
  onStep(fn: StepListener): () => void {
    this.stepFns.add(fn);
    return () => this.stepFns.delete(fn);
  }

  onState(fn: (playing: boolean) => void): () => void {
    this.stateFns.add(fn);
    return () => this.stateFns.delete(fn);
  }

  /** Change the song. `merge` groups a run of small changes (one drag, one slider move) into one undo step. */
  apply(fn: (song: Song) => Song, opts: { merge?: string } = {}): boolean {
    const before = this.current;
    const next = fn(before);
    if (next === before) return false;
    this.undoList.push(before, opts.merge);
    this.set(next, true);
    return true;
  }

  undo(): boolean {
    const prev = this.undoList.undo(this.current);
    if (!prev) return false;
    this.set(prev, true);
    return true;
  }

  redo(): boolean {
    const next = this.undoList.redo(this.current);
    if (!next) return false;
    this.set(next, true);
    return true;
  }

  /** Put another song in place with no undo step and no save: the saved song once it is read, or a lesson's next attempt. */
  replace(song: Song, opts: { clearHistory?: boolean } = {}): void {
    if (opts.clearHistory) this.undoList.clear();
    // A save still waiting would write the new song as if it had been edited.
    clearTimeout(this.timer);
    this.timer = undefined;
    this.set(song, false);
  }

  /** Write a waiting change now (the page is being closed or hidden). */
  flush(): void {
    if (this.timer === undefined) return;
    clearTimeout(this.timer);
    this.timer = undefined;
    void this.save?.(this.current);
  }

  /* ---------- sound ---------- */

  /** Must be called from a tap or key press. False when the browser blocked sound. `once`: stop at the end instead of going round. */
  async play(fromBar = 0, opts: { once?: boolean; through?: number } = {}): Promise<boolean> {
    if (!this.player || this.held) return false;
    const ok = await this.player.start(fromBar, opts.once ?? opts.through !== undefined, opts.through);
    if (ok) this.armed = true;
    return ok;
  }

  stop(): void {
    this.player?.stop();
  }

  /** While playing: continue from `bar` at the next bar line. */
  jump(bar: number): void {
    this.player?.jump(bar);
  }

  setLoop(loop: LoopRange | null): void {
    this.loop = loop;
    this.player?.setLoop(loop);
  }

  setRate(rate: number): void {
    this.rate = rate;
    this.player?.setRate(rate);
  }

  /** Bar plus fraction of the bar being heard now, from the audio clock; null when stopped. */
  position(): number | null {
    return this.player?.position() ?? null;
  }

  /** How loud each instrument is right now, 0 to 1, by track id (for level meters). */
  levels(): Record<string, number> {
    return this.player?.levels() ?? {};
  }

  /** Blocks whose mute switch takes effect at the next bar line. */
  waiting(): string[] {
    return this.player ? this.player.waiting(this.current) : [];
  }

  /** Play one drum hit or note now, so an edit is heard when the song is stopped. The edit is a tap, so it may unlock sound. Resolves false when the browser blocked sound. */
  async preview(trackId: string, what: string | number[], gate?: string): Promise<boolean> {
    if (!(await this.unlock())) return false;
    if (!this.held) this.player?.preview(trackId, what, gate);
    return true;
  }

  /** The key can be released before the browser finishes unlocking audio. */
  holdPreview(trackId: string, what: string | number[], gate?: string): () => void {
    let down = true;
    let release: (() => void) | undefined;
    void this.unlock().then((ok) => {
      if (!ok || this.held) return;
      if (down) release = this.player?.holdPreview(trackId, what, gate);
      else this.player?.preview(trackId, what, gate);
    });
    return () => { down = false; release?.(); };
  }

  /** Must be called from a tap or key press: asks the browser for sound without playing anything. False when it refused. */
  async unlock(): Promise<boolean> {
    const player = this.player;
    if (!player) return false;
    if (this.armed) return true;
    if (this.held) return true;
    if (!(await player.arm())) return false;
    this.armed = true;
    return true;
  }

  /** True while the live sound waits for a render into a file. */
  get soundHeld(): boolean {
    return this.held;
  }

  /** Stops the sound and keeps it quiet (`true`) while a song is rendered into a file; `false` brings it back. */
  holdSound(on: boolean): void {
    if (on === this.held) return;
    if (on) this.player?.stop();
    this.held = on;
    if (!on && this.armed) this.player?.sync(this.current);
  }

  /** Write anything waiting, stop the sound and free the audio. */
  close(): void {
    this.flush();
    this.player?.dispose();
    this.changeFns.clear();
    this.stepFns.clear();
    this.stateFns.clear();
  }

  private set(next: Song, save: boolean): void {
    this.current = next;
    if (this.armed && !this.held) this.player?.sync(next);
    for (const fn of this.changeFns) fn(next);
    if (!save || !this.save) return;
    // Waits for a pause, but no longer than five pauses: steady editing is still saved every couple of
    // seconds, so closing the page straight after a burst of work loses little.
    const now = Date.now();
    if (this.timer === undefined) this.due = now + this.saveDelay * 5;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.save?.(this.current);
    }, Math.max(0, Math.min(this.saveDelay, this.due - now)));
  }
}

export function createSession(opts: SessionOptions): Session {
  return new Session(opts);
}
