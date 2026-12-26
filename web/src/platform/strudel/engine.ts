/* Studio, previews, Learn and downloads share one pattern scheduler. Only the clock
   changes for offline rendering. Live sessions share a context, each with its own bus. */
import { encodeWav } from '../../core/audio/wav';
import { barSeconds, renderSeconds, RENDER_RATE } from '../../core/audio/render';
import type { LoopRange, PlayerHost, SongPlayer, SoundEngine } from '../../core/play';
import { instrument } from '../../core/audio/instruments';
import { blockAt } from '../../core/song/actions';
import type { Song } from '../../core/song/types';
import { writeSong, type CodeMark } from '../../core/strudel';
import { StrudelAudio } from './audio';
import { Schedule, gateTime } from './schedule';
import { prepare } from './library';

let live: AudioContext | undefined;
function graph(ctx: BaseAudioContext) {
  const master = ctx.createGain();
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -2;
  limit.knee.value = 1;
  limit.ratio.value = 16;
  limit.attack.value = 0.002;
  limit.release.value = 0.12;
  master.connect(limit).connect(ctx.destination);
  const audio = new StrudelAudio(ctx, master);
  const schedule = new Schedule(audio);
  return {
    audio, schedule,
    sync(song: Song) {
      const db = song.master ?? 0;
      master.gain.value = db <= -36 ? 0 : 0.8 * 10 ** (db / 20);
      audio.sync(song);
    },
    dispose() {
      audio.dispose();
      master.disconnect();
      limit.disconnect();
    },
  };
}

type Frame = ReturnType<Schedule['step']> & { time: number };
class Live implements SongPlayer {
  playing = false;
  private ctx?: AudioContext;
  private output?: ReturnType<typeof graph>;
  private rate = 1;
  private loop: LoopRange | null = null;
  private generation = 0;
  private timer?: ReturnType<typeof setInterval>;
  private finishTimer?: ReturnType<typeof setTimeout>;
  private next = 0;
  private pending: Frame[] = [];
  private current?: Frame;
  private once = false;
  private through?: number;
  private end = Infinity;
  private disposed = false;
  private warmed?: Song;

  constructor(private host: PlayerHost) {}

  async arm(): Promise<boolean> {
    if (this.disposed) return false;
    try {
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'playback';
      if (!live || live.state === 'closed') live = new AudioContext({ latencyHint: 'interactive' });
      this.ctx = live;
      if (live.state !== 'running') await live.resume();
      if (this.disposed || live.state !== 'running') return false;
      this.output ??= graph(live);
      this.sync(this.host.getSong());
      return true;
    } catch {
      return false;
    }
  }

  async start(from = 0, once = false, through?: number): Promise<boolean> {
    this.stop();
    const run = this.generation;
    if (!(await this.arm()) || run !== this.generation) return false;
    await prepare(this.host.getSong(), this.ctx!);
    if (run !== this.generation) return false;
    this.once = once;
    this.through = through;
    this.end = Infinity;
    const clock = this.output!.schedule;
    clock.clock.setLoop(this.loop);
    clock.reset(from);
    this.next = this.ctx!.currentTime + 0.045;
    this.playing = true;
    this.host.onState(true);
    this.timer = setInterval(() => this.fill(), 15);
    this.fill();
    return true;
  }

  private fill(): void {
    if (!this.playing || !this.ctx || !this.output) return;
    const song = this.host.getSong();
    const now = this.ctx.currentTime;
    const schedule = this.output.schedule;
    // With a loop active, a once-play finishes at the end of the loop range on its first pass.
    const last = this.loop
      ? Math.min(this.loop.start + this.loop.bars - 1, this.through ?? song.length - 1)
      : Math.min(this.through ?? song.length - 1, song.length - 1);
    // Avoid replaying minutes of missed steps after a suspended tab returns.
    if (this.next < now - 0.15) this.next = now + 0.01;
    while (this.next < now + 0.075 && this.end === Infinity) {
      const startAt = this.next;
      try {
        const frame = schedule.step(song, startAt, this.rate, last);
        this.pending.push({ ...frame, time: startAt });
        this.next += frame.seconds / frame.res;
      } catch {
        // Never wedge the audio clock on one bad pattern step: advance past it.
        this.next += (barSeconds(song) / this.rate) / (schedule.clock.res || 16);
      }
      if (this.once && this.end === Infinity && this.pending.length && this.pending[this.pending.length - 1]!.pos.bar === last && this.pending[this.pending.length - 1]!.pos.step === this.pending[this.pending.length - 1]!.res - 1) {
        this.end = this.next;
      }
    }
    while (this.playing && this.pending.length && this.pending[0]!.time <= now) {
      const frame = this.current = this.pending.shift()!;
      this.host.onStep(frame.pos, frame.hits, frame.waiting, frame.res);
    }
    if (now >= this.end) this.finish();
  }

  /** Natural end of a `once` run: stop scheduling new notes at the bar line but let note releases,
      echo and room tails ring out before silencing voices (a manual stop() still cuts at once). */
  private finish(): void {
    if (!this.playing) return;
    this.generation++;
    clearInterval(this.timer);
    this.pending = [];
    this.playing = false;
    this.output?.schedule.reset(0);
    this.host.onState(false);
    const run = this.generation;
    this.finishTimer = setTimeout(() => {
      if (run === this.generation && !this.playing) this.output?.audio.stop();
    }, 3000);
  }

  stop(): void {
    this.generation++;
    clearInterval(this.timer);
    clearTimeout(this.finishTimer);
    this.finishTimer = undefined;
    this.pending = [];
    this.current = undefined;
    if (!this.playing) return;
    this.playing = false;
    this.output?.audio.stop();
    this.output?.schedule.reset(0);
    this.host.onState(false);
  }

  position(): number | null {
    if (!this.current || !this.ctx) return null;
    const { pos, time, seconds, res } = this.current;
    return pos.bar + Math.min(0.99999, pos.step / res + (this.ctx.currentTime - time) / seconds);
  }

  jump(bar: number): void { this.output?.schedule.clock.jump(bar); }
  setLoop(loop: LoopRange | null): void {
    this.loop = loop;
    this.output?.schedule.clock.setLoop(loop);
    if (loop && this.playing) this.jump(loop.start);
  }
  setRate(rate: number): void { this.rate = rate; }
  waiting(song: Song): string[] { return this.output?.schedule.clock.waiting(song) ?? []; }
  levels(): Record<string, number> { return this.output?.audio.levels() ?? {}; }
  sync(song: Song): void {
    this.output?.sync(song);
    if (this.ctx && this.warmed !== song) {
      this.warmed = song;
      void prepare(song, this.ctx);
    }
  }
  private audition(id: string, what: string | number[], gate?: string, held = false) {
    const song = this.host.getSong();
    const t = song.tracks.find((t) => t.id === id);
    if (!t || !this.output) return () => {};
    const def = instrument(t.type);
    return this.output.audio.preview(t, what, gateTime(gate ?? (def.kind === 'notes' ? def.gate : '8n'), song.bpm), held);
  }
  preview(id: string, what: string | number[], gate?: string): void { this.audition(id, what, gate); }
  holdPreview(id: string, what: string | number[], gate?: string) { return this.audition(id, what, gate, true); }

  marks(): CodeMark[] {
    const bar = this.position();
    if (bar === null) return [];
    const song = this.host.getSong();
    const program = writeSong(song);
    const marks: CodeMark[] = [];
    for (const [i, line] of program.lines.entries()) {
      const t = song.tracks[i]!;
      const block = blockAt(t, Math.floor(bar));
      if (!block || !this.output?.schedule.clock.isLive(block) || line.muted) continue;
      const loop = program.loops.find((l) => l.blockIds.includes(block.id));
      if (loop) marks.push({ piece: loop.name, from: 0, to: loop.code.length });
    }
    return marks;
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
    clearTimeout(this.finishTimer);
    this.output?.dispose();
    this.output = undefined;
  }
}

export const engine: SoundEngine = {
  open: (host) => new Live(host),
  async render(song, range, opts = {}) {
    const ctx = new OfflineAudioContext(2, Math.ceil(renderSeconds(song, range) * RENDER_RATE), RENDER_RATE);
    const bus = graph(ctx);
    try {
      await prepare(song, ctx);
      bus.sync(song);
      const schedule = bus.schedule;
      schedule.reset(range.from);
      const total = range.to - range.from + 1;
      const seconds = barSeconds(song);
      for (let bar = 0; bar < total; bar++) {
        const resolution = schedule.clock.resolutionOf(song);
        for (let i = 0; i < resolution; i++) {
          schedule.step(song, (bar + i / resolution) * seconds, 1, range.to);
        }
        opts.onBar?.(bar + 1, total);
        if (bar % 4 === 3) await new Promise((r) => setTimeout(r, 0));
      }
      const buffer = await ctx.startRendering();
      return encodeWav([buffer.getChannelData(0), buffer.getChannelData(1)], buffer.sampleRate);
    } finally {
      bus.dispose();
    }
  },
};
