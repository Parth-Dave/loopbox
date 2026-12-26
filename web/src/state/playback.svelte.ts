/* What is playing right now, for the screen: the playhead, which blocks just
   sounded, which are waiting for the bar line. Mirrors the sound side of the
   Studio's session (core/session.ts) into Svelte state. */
import type { LoopRange } from '../core/play';
import { beatsOf, blockAt } from '../core/song/actions';
import { messages } from '../kit/messages.svelte';
import { countEvent } from '../platform/metrics';
import { songStore } from './song.svelte';

function same(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

class Playback {
  playing = $state(false);
  /** Bar and step being played. step is -1 when stopped. Steps count `res` to a bar. */
  bar = $state(0);
  step = $state(-1);
  /** Clock steps in a bar: the finest step count any block uses. */
  res = $state(16);
  /** The block being repeated, if any. */
  loop = $state.raw<LoopRange | null>(null);
  /** A bar asked for with jump(), until the bar line where it happens. */
  next = $state<number | null>(null);
  /** Ids of blocks whose mute switch takes effect at the next bar line. */
  waiting = $state.raw<string[]>([]);
  /** Block id to a counter that goes up each time the block plays a note. */
  kicks = $state.raw<Record<string, number>>({});
  /** True when the browser refused to start sound. */
  blocked = $state(false);
  /** True while Play waits for the browser to start sound. */
  starting = $state(false);
  /** The beat of the bar being heard, from 0; -1 when stopped (C4). */
  get beat(): number {
    if (!this.playing || this.step < 0) return -1;
    const beats = beatsOf(songStore.song);
    return Math.min(beats - 1, Math.floor((this.step * beats) / Math.max(1, this.res)));
  }
  /** How loud each instrument is right now, 0 to 1, by track id; read only while playing (level meters). */
  levels = $state.raw<Record<string, number>>({});
  private meterFrame = 0;

  private session = songStore.session;
  private manualLoop: LoopRange | null = null;
  private practiceLoop: LoopRange | null = null;

  constructor() {
    this.session.onStep((pos, hits, waiting, res) => {
      this.bar = pos.bar;
      this.step = pos.step;
      this.res = res;
      if (pos.step === 0) this.next = null;
      if (!same(waiting, this.waiting)) this.waiting = waiting;
      if (!hits.length) return;
      const song = this.session.song;
      const kicks = { ...this.kicks };
      for (const id of hits) {
        const track = song.tracks.find((t) => t.id === id);
        const block = track && blockAt(track, pos.bar);
        if (block) kicks[block.id] = (kicks[block.id] ?? 0) + 1;
      }
      this.kicks = kicks;
    });
    this.session.onState((playing) => {
      this.playing = playing;
      this.watchLevels(playing);
      if (!playing) {
        this.bar = 0;
        this.step = -1;
        this.next = null;
        this.waiting = [];
      }
    });
    this.session.onChange(() => {
      if (!this.session.playing) return;
      const waiting = this.session.waiting();
      if (!same(waiting, this.waiting)) this.waiting = waiting;
    });
  }

  private interruptPreview?: () => void;

  /** A temporary audition and Studio playback share one transport. */
  takePreview(stop: () => void): () => void {
    this.interruptPreview?.();
    this.interruptPreview = stop;
    return () => { if (this.interruptPreview === stop) this.interruptPreview = undefined; };
  }

  /** Must be called from a tap or key press. Returns false if the browser blocked sound. */
  async start(fromBar = 0): Promise<boolean> {
    if (this.session.soundHeld) {
      messages.show('Play is back when the download is done.', { kind: 'info' });
      return false;
    }
    this.interruptPreview?.();
    this.starting = true;
    const ok = await this.session.play(fromBar).finally(() => (this.starting = false));
    this.blocked = !ok;
    if (ok) {
      this.bar = this.loop ? this.loop.start : fromBar;
      countEvent('play', { p: 'studio' });
    }
    return ok;
  }

  stop(): void {
    this.session.stop();
  }

  /** Meters move only while music plays; stopped, they rest at zero. */
  private watchLevels(on: boolean): void {
    if (typeof requestAnimationFrame !== 'function') return;
    cancelAnimationFrame(this.meterFrame);
    if (!on) {
      this.levels = {};
      return;
    }
    let odd = false;
    const tick = (): void => {
      odd = !odd;
      // Every other frame is plenty for a meter.
      if (odd) this.levels = this.session.levels();
      this.meterFrame = requestAnimationFrame(tick);
    };
    this.meterFrame = requestAnimationFrame(tick);
  }

  /** Must be called from a tap: ask the browser for sound again after it refused. */
  async unlock(): Promise<boolean> {
    const ok = await this.session.unlock();
    this.blocked = !ok;
    return ok;
  }

  /** Bar + fraction of the bar being heard now, from the audio clock; null when stopped. Not reactive: read it each frame. */
  position(): number | null {
    return this.session.position();
  }

  async toggle(): Promise<boolean> {
    if (this.playing) {
      this.stop();
      return true;
    }
    return this.start();
  }

  /** While playing: continue from `bar` at the next bar line. While stopped: start there. */
  jump(bar: number): void {
    if (!this.playing) {
      void this.start(bar);
      return;
    }
    this.session.jump(bar);
    this.next = bar;
  }

  setLoop(loop: LoopRange | null): void {
    this.manualLoop = loop;
    this.applyLoop();
  }

  /** Notes temporarily supplies its own loop and speed while Record is armed. */
  setPractice(loop: LoopRange | null, rate = 1): void {
    this.practiceLoop = loop;
    this.session.setRate(rate);
    this.applyLoop();
  }

  private applyLoop(): void {
    const loop = this.practiceLoop ?? this.manualLoop;
    const cur = this.loop;
    if (cur === loop || (cur && loop && cur.start === loop.start && cur.bars === loop.bars)) return;
    this.loop = loop;
    this.session.setLoop(loop);
  }

  /** Play one drum hit or note now, so an edit is heard even when the song is stopped. */
  preview(trackId: string, what: string | number[], gate?: string): void {
    void this.session.preview(trackId, what, gate).then((ok) => {
      if (ok !== !this.blocked) this.blocked = !ok;
    });
  }

  holdPreview(trackId: string, what: string | number[], gate?: string): () => void {
    return this.session.holdPreview(trackId, what, gate);
  }
}

export const playback = new Playback();
