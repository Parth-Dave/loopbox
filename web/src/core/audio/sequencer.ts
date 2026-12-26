/* Decides what plays on each step. No audio and no clock in here: something
   else calls advance() once per step (the live player, a test, or later the
   offline renderer for downloads), so the rules can be tested exactly.

   Rules (docs/redesign/02-song-model.md):
   - time moves step by step through the bars and wraps to bar 1 after the last
   - muting or unmuting a block takes effect at the next bar line
   - note edits are heard on the next step
   - one block can be looped; a jump waits for the next bar line */
import { blockAt, gridOf } from '../song/actions';
import { effectsAt, type Heard } from '../song/effects';
import type { Block, Song, Track } from '../song/types';
import { blockStepAt, isOnset, nextAttack, noteAt } from '../notes';
import { isDrumPattern } from '../patterns';
import { rowNotes } from '../theory';
import { allEffects, effect } from './effects/registry';
import { INSTRUMENTS, kitOf } from './instruments/registry';

export interface Position {
  bar: number;
  step: number;
}

export interface LoopRange {
  start: number;
  bars: number;
}

export interface StepEvent {
  trackId: string;
  /** A drum row id, or MIDI notes to play together. */
  what: string | number[];
  /** Note length for note instruments. */
  gate?: string;
  /** Explicit gate length in clock steps. */
  len?: number;
  slide?: boolean;
  tie?: boolean;
  arp?: number;
  dive?: number;
  /** How hard to play, 1 = as always (Loud and Soft). */
  velocity?: number;
  /** Play this many times, evenly inside the step (Roll). */
  repeats?: number;
}

/** The sound effects heard on one instrument right now, by effect id. */
export type SoundFx = Map<string, Heard>;
const NOTE_EFFECTS = allEffects().filter((def) => def.note);

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}

/** Steps in a bar that the clock must count so that every block's steps land on one: the smallest number all grids divide. */
export function resolution(song: Song): number {
  let res = 0;
  for (const t of song.tracks) {
    for (const b of t.blocks) {
      const g = gridOf(song, b);
      res = res ? (res * g) / gcd(res, g) : g;
    }
  }
  return res || song.stepsPerBar;
}

export class Sequencer {
  /** step -1 means "about to start". Steps count in `res` per bar. */
  pos: Position = { bar: 0, step: -1 };
  /** Clock steps in a bar at the last advance(). */
  res = 0;
  private resSong: Song | null = null;
  loop: LoopRange | null = null;
  private jumpTo: number | null = null;
  /** Whether each block was on at the last bar line. */
  private live = new Map<string, boolean>();
  private bass = new Map<string, { block: string; at: number; next: number; row: number }>();

  /** Go back to the start (or to `bar`), ready for the first advance(). */
  reset(bar = 0): void {
    this.pos = { bar: this.loop ? this.loop.start : bar, step: -1 };
    this.jumpTo = null;
    this.live.clear();
    this.bass.clear();
  }

  /** Ask for playback to continue from `bar` at the next bar line. */
  jump(bar: number): void {
    this.jumpTo = bar;
  }

  setLoop(loop: LoopRange | null): void {
    this.loop = loop;
  }

  /** Clock steps in a bar for this song (remembered per song, since it only changes when the song does). */
  resolutionOf(song: Song): number {
    if (song !== this.resSong) {
      const res = resolution(song);
      // The grid changed while playing: keep the same place in the bar.
      if (this.res && res !== this.res && this.pos.step >= 0) {
        this.pos = { bar: this.pos.bar, step: Math.floor((this.pos.step * res) / this.res) };
      }
      this.res = res;
      this.resSong = song;
    }
    return this.res;
  }

  /** Move one step forward and return the new position. */
  advance(song: Song): Position {
    const res = this.resolutionOf(song);
    let { bar, step } = this.pos;
    step += 1;
    if (step >= res) {
      step = 0;
      bar += 1;
    }
    // A bar that no longer exists (bars were removed while playing) counts as a bar line.
    if (step !== 0 && bar >= song.length) step = 0;
    if (step === 0) {
      if (this.jumpTo !== null) {
        bar = this.jumpTo;
        this.jumpTo = null;
      }
      const lo = this.loop ? Math.min(this.loop.start, song.length - 1) : 0;
      const hi = this.loop ? Math.min(this.loop.start + this.loop.bars, song.length) : song.length;
      if (bar >= hi || bar < lo) bar = lo;
      this.live.clear();
      for (const t of song.tracks) for (const b of t.blocks) this.live.set(b.id, b.on);
    }
    this.pos = { bar, step };
    return this.pos;
  }

  /** Is this block sounding right now? A block made since the bar line follows its own switch. */
  isLive(block: Block): boolean {
    const v = this.live.get(block.id);
    return v === undefined ? block.on : v;
  }

  /** Blocks whose switch was flipped and are waiting for the next bar line. */
  waiting(song: Song): string[] {
    const out: string[] = [];
    for (const t of song.tracks) {
      for (const b of t.blocks) {
        const v = this.live.get(b.id);
        if (v !== undefined && v !== b.on) out.push(b.id);
      }
    }
    return out;
  }

  /** Where the current clock step falls in a block: its step in the block's grid, or -1 when the block has no step here. */
  private stepIn(song: Song, block: Block, bar: number, step: number): { at: number; onGrid: boolean } {
    const grid = gridOf(song, block);
    const res = this.res || grid;
    return { at: blockStepAt((bar - block.start) + step / res, 0, grid, block.bars * grid, (n) => Math.floor(n + 1e-8)), onGrid: (step * grid) % res === 0 };
  }

  /** The sound effects (Echo, Crush, Drive, Muffle) heard on each instrument at the current position. */
  soundFx(song: Song): Map<string, SoundFx> {
    const out = new Map<string, SoundFx>();
    const { bar, step } = this.pos;
    const solo = song.tracks.some((track) => track.solo);
    for (const t of song.tracks) {
      const fx: SoundFx = new Map();
      const block = blockAt(t, bar);
      const at = block ? this.stepIn(song, block, bar, Math.max(0, step)).at : -1;
      if (!(solo ? !t.solo : t.mute)) {
        for (const [type, h] of effectsAt(song, t, bar, at)) if (effect(type)?.kind === 'sound') fx.set(type, h);
      }
      out.set(t.id, fx);
    }
    return out;
  }

  /** Note effects turn into how an event is played. */
  private shape(song: Song, t: Track, bar: number, at: number, ev: StepEvent): StepEvent {
    const fx = effectsAt(song, t, bar, at);
    if (!fx.size) return ev;
    for (const def of NOTE_EFFECTS) {
      const heard = fx.get(def.id);
      if (heard) def.note!(heard.use, ev);
    }
    if (ev.velocity === 1) delete ev.velocity;
    return ev;
  }

  /** Everything that should sound at the current position. */
  events(song: Song): StepEvent[] {
    const { bar, step } = this.pos;
    if (step < 0) return [];
    const out: StepEvent[] = [];
    const anySolo = song.tracks.some((t) => t.solo);
    for (const t of song.tracks) {
      if (anySolo ? !t.solo : t.mute) continue;
      const def = INSTRUMENTS[t.type];
      const block = blockAt(t, bar);
      if (!def || !block || !this.isLive(block)) continue;
      // A coarser block only has a step on some of the clock's steps.
      const grid = gridOf(song, block);
      const { at, onGrid } = this.stepIn(song, block, bar, step);
      if (!onGrid) continue;
      const p = block.pattern;
      if (def.kind === 'drum') {
        if (!isDrumPattern(p)) continue;
        for (const row of kitOf(def)) if (isOnset(p[row.id]?.[at])) out.push(this.shape(song, t, bar, at, { trackId: t.id, what: row.id }));
      } else {
        if (isDrumPattern(p)) continue;
        const notes = rowNotes(def.base, song.key, song.scale, p.length);
        const groups = new Map<number | undefined, number[]>();
        for (let row = 0; row < p.length; row++) {
          const lane = p[row]!;
          if (!isOnset(lane[at])) continue;
          let length = noteAt(lane, at)?.length;
          if (def.mono) {
            const next = length === undefined ? undefined : nextAttack(p, at, at + length);
            if (next) length = next.step - at;
            const prev = this.bass.get(t.id);
            const glide = typeof t.sound.glide === 'number' && t.sound.glide > 0.0017;
            const tie = glide && !!next && next.row !== row;
            const slide = glide && prev?.block === block.id && prev.at < at && prev.next === at && prev.row !== row;
            if (tie) this.bass.set(t.id, { block: block.id, at, next: next.step, row });
            else this.bass.delete(t.id);
            out.push(this.shape(song, t, bar, at, {
              trackId: t.id, what: [notes[row]!], gate: def.gate,
              ...(length === undefined ? {} : { len: length * this.res / grid }),
              ...(slide ? { slide } : {}), ...(tie ? { tie } : {}),
            }));
            break;
          }
          const list = groups.get(length) ?? [];
          list.push(notes[row]!);
          groups.set(length, list);
        }
        for (const [len, what] of groups) {
          out.push(this.shape(song, t, bar, at, {
            trackId: t.id, what, gate: def.gate, ...(len === undefined ? {} : { len: len * this.res / grid }),
          }));
        }
      }
    }
    return out;
  }
}
