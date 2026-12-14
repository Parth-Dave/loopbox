/* Live playback: connects the sequencer to Tone.js. It keeps one mounted
   instrument per track in step with the song, runs the clock, and tells the
   screen where the playhead is. Tone.js is passed in, never imported. */
import type { Song } from '../song/types';
import { createGraph, mountTrack, wake, type AudioGraph, type MountedTrack } from './engine';
import { INSTRUMENTS } from './instruments/registry';
import type { SoundSettings, ToneLib } from './instruments/types';
import { gridOf } from '../song/actions';
import { typesUsed } from '../song/effects';
import { barTicks, meterOf, quartersPerBar, stepsPerQuarter, TICKS_PER_QUARTER } from '../song/meter';
import { effectPosition } from './effects/chain';
import { effect } from './effects/registry';
import { Sequencer, type LoopRange, type Position } from './sequencer';

interface Mounted {
  track: MountedTrack;
  type: string;
  sound: SoundSettings;
  vol: number;
}

export interface PlayerHost {
  getSong(): Song;
  /** Called in time with the sound, once per clock step. `hits` lists the tracks that played a note; `res` is clock steps in a bar. */
  onStep(pos: Position, hits: string[], waiting: string[], res: number): void;
  onState(playing: boolean): void;
}

export class Player {
  readonly seq = new Sequencer();
  playing = false;
  private graph: AudioGraph | null = null;
  private mounted = new Map<string, Mounted>();
  private repeatId: number | null = null;
  /** Invalidates an in-flight wake when a temporary workspace is stopped or disposed. */
  private startGeneration = 0;
  private disposed = false;
  private once = false;
  private ending = false;
  /** Rendering into a file (core/audio/render.ts): no screen updates, and the song stops after `lastBar`. */
  private offline = false;
  private lastBar: number | null = null;
  /** Clock steps in a bar, and Tone.js ticks per clock step, as scheduled now. */
  private grid = 0;
  private stepTicks = 0;
  /** Where each recent bar line falls on the transport's straight (unswung) clock, newest last. */
  private anchors: { ticks: number; bar: number; length: number; time: number }[] = [];
  /** Whether the song uses any sound effect, remembered per song. */
  private fxSong: Song | null = null;
  private hasSoundFx = false;
  /** Tracks whose sound effects have been set at least once (so a removed effect is switched off). */
  private fxTouched = new Set<string>();
  private kickBeat: number | null = null;
  private lastBeat = -1;
  private rate = 1;

  constructor(private T: ToneLib, private host: PlayerHost) {}

  /** How loud each instrument is right now, 0 to 1, by track id. Empty before sound has started. */
  levels(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [id, m] of this.mounted) out[id] = m.track.level();
    return out;
  }

  /** Bring the audio in line with the song: instruments, sounds, loudness, tempo, swing, grid. */
  sync(song: Song): void {
    const T = this.T;
    const transport = T.getTransport();
    const tempo = song.bpm * this.rate;
    if (transport.bpm.value !== tempo) transport.bpm.value = tempo;
    // Swing pushes every second 16th (or 8th) late. Triplet grids already roll, so they are left straight.
    // Tempo and swing count quarter notes, whatever the meter, so the test is steps per quarter note.
    const meter = meterOf(song);
    // A bar of, say, 7/8 starts every other bar on an off-beat eighth, which eighth swing would push late.
    const wholeQuarters = barTicks(meter) % TICKS_PER_QUARTER === 0;
    let sixteenths = false;
    let eighths = false;
    for (const t of song.tracks) {
      for (const b of t.blocks) {
        const q = stepsPerQuarter(meter, gridOf(song, b));
        if (q === 4 || q === 8) sixteenths = true;
        else if (q === 2 && wholeQuarters) eighths = true;
      }
    }
    transport.swingSubdivision = sixteenths || !eighths ? '16n' : '8n';
    transport.swing = sixteenths || eighths ? song.swing : 0;
    if (!this.graph) return;
    const master = song.master ?? 0;
    this.graph.master.gain.rampTo(master <= -36 ? 0 : 0.8 * Math.pow(10, master / 20), 0.05);

    const seen = new Set<string>();
    for (const t of song.tracks) {
      const def = INSTRUMENTS[t.type];
      if (!def) continue;
      seen.add(t.id);
      const m = this.mounted.get(t.id);
      if (!m || m.type !== t.type) {
        m?.track.dispose();
        this.mounted.set(t.id, { track: mountTrack(this.graph, def, t.sound, t.vol), type: t.type, sound: t.sound, vol: t.vol });
        continue;
      }
      if (m.sound !== t.sound) {
        m.track.setSound(t.sound);
        m.sound = t.sound;
      }
      if (m.vol !== t.vol) {
        m.track.setVolume(t.vol);
        m.vol = t.vol;
      }
    }
    for (const [id, m] of this.mounted) {
      if (!seen.has(id)) {
        m.track.dispose();
        this.mounted.delete(id);
      }
    }
    const res = this.seq.resolutionOf(song);
    const stepTicks = Math.max(1, Math.round(barTicks(meter) / res));
    if (res !== this.grid || stepTicks !== this.stepTicks) this.schedule(res, stepTicks);
  }

  private schedule(grid: number, stepTicks: number): void {
    const transport = this.T.getTransport();
    if (this.repeatId !== null) transport.clear(this.repeatId);
    this.grid = grid;
    this.stepTicks = stepTicks;
    this.repeatId = transport.scheduleRepeat((time) => this.tick(time), `${stepTicks}i`);
  }

  private tick(time: number): void {
    if (!this.playing || this.ending) return;
    const song = this.host.getSong();
    // End before scheduling the first note of a second pass. Draw uses the same
    // audio timestamp, so the last beat finishes and no extra downbeat is heard.
    if (this.once && this.seq.pos.bar === (this.lastBar ?? song.length - 1) && this.seq.pos.step === this.seq.resolutionOf(song) - 1) {
      this.ending = true;
      this.endSound(time);
      if (this.offline) return;
      const generation = this.startGeneration;
      this.T.getDraw().schedule(() => { if (generation === this.startGeneration) this.stop(); }, time);
      return;
    }
    const pos = this.seq.advance(song);
    const events = this.seq.events(song);
    if (pos.step === 0) {
      // Bar lines are on the beat, so swing never moves them.
      // `length` is this bar's length in ticks, from the song's meter.
      this.anchors.push({ ticks: this.T.getTransport().getTicksAtTime(time), bar: pos.bar, length: this.grid * this.stepTicks, time });
      if (this.anchors.length > 6) this.anchors.shift();
    }
    if (song !== this.fxSong) {
      this.fxSong = song;
      this.hasSoundFx = [...typesUsed(song)].some((id) => effect(id)?.kind === 'sound');
    }
    const stepSec = this.stepSeconds();
    if (this.hasSoundFx || this.fxTouched.size) {
      const quarters = quartersPerBar(meterOf(song));
      const bar = pos.bar + pos.step / this.seq.res;
      const beat = bar * quarters;
      const secondsPerBeat = 60 / (song.bpm * this.rate);
      const secondsPerBar = quarters * secondsPerBeat;
      if (beat < this.lastBeat) this.kickBeat = null;
      this.lastBeat = beat;
      if (events.some((ev) => ev.what === 'kick')) this.kickBeat = beat;
      const clock = { beat, secondsPerBeat, kickBeat: this.kickBeat, stepBeats: quarters / this.seq.res };
      let rise = 0;
      let dust = 0;
      for (const [id, fx] of this.seq.soundFx(song)) {
        const m = this.mounted.get(id);
        if (!m || (!fx.size && !this.fxTouched.has(id))) continue;
        m.track.setEffects?.(fx, time, clock, bar, this.seq.res, secondsPerBar);
        if (fx.size) this.fxTouched.add(id);
        else this.fxTouched.delete(id);
        for (const [type, heard] of fx) {
          const noise = effect(type)?.noise?.(heard.use, effectPosition(heard.from, heard.to, bar, this.seq.res, secondsPerBar));
          rise = Math.max(rise, noise?.rise ?? 0);
          dust = Math.max(dust, noise?.dust ?? 0);
        }
      }
      this.graph?.effects.update({ rise, dust }, time);
    }
    const hits: string[] = [];
    const endBar = Math.min(this.seq.loop ? this.seq.loop.start + this.seq.loop.bars : song.length, (this.lastBar ?? song.length - 1) + 1);
    const left = (endBar - pos.bar) * this.seq.res - pos.step;
    for (const ev of events) {
      const m = this.mounted.get(ev.trackId);
      if (!m) continue;
      const n = ev.repeats ?? 1;
      const straight = this.anchors.at(-1)!.time + pos.step * stepSec;
      const explicit = ev.len === undefined ? undefined : Math.max(0.001, straight + Math.min(ev.len, left) * stepSec - time);
      const interval = (explicit ?? stepSec) / n;
      const gate = n > 1 && interval > 0 ? interval * 0.9 : explicit ?? ev.gate;
      const articulation = {
        exact: explicit !== undefined, slide: n === 1 && ev.slide,
        tie: n === 1 && ev.tie && ev.len! < left, dive: ev.dive,
      };
      for (let k = 0; k < n; k++) {
        const at = time + k * interval;
        if (ev.arp && Array.isArray(ev.what)) {
          const span = Math.min(stepSec, interval) * ev.arp;
          ev.what.forEach((pitch, i, notes) => {
            const delay = i * span / notes.length;
            const arpeggioGate = typeof gate === 'number' ? Math.max(0.005, gate - delay) : gate;
            m.track.voice.play([pitch], at + delay, arpeggioGate, ev.velocity, articulation);
          });
        } else m.track.voice.play(ev.what, at, gate, ev.velocity, articulation);
      }
      if (hits[hits.length - 1] !== ev.trackId) hits.push(ev.trackId);
    }
    for (const { track } of this.mounted.values()) track.voice.settle?.(time);
    const waiting = this.seq.waiting(song);
    const res = this.seq.res;
    if (this.offline) {
      this.host.onStep(pos, hits, waiting, res);
      return;
    }
    this.T.getDraw().schedule(() => {
      if (this.playing) this.host.onStep(pos, hits, waiting, res);
    }, time);
  }

  /** Length of one clock step in seconds, straight (Roll spreads its repeats over it). */
  private stepSeconds(): number {
    try {
      return this.T.Time(`${this.stepTicks}i`).toSeconds();
    } catch {
      return 0;
    }
  }

  /** Must be called from a tap or key press: browsers only allow sound after one. Returns false if sound is blocked. */
  async start(fromBar = 0, once = false, through?: number): Promise<boolean> {
    if (this.playing || this.disposed) return this.playing;
    const generation = ++this.startGeneration;
    if (!(await wake(this.T))) return false;
    if (this.disposed || generation !== this.startGeneration) return false;
    if (this.playing) return true;
    if (!this.build()) return false;
    this.once = once;
    this.lastBar = through ?? null;
    this.ending = false;
    this.sync(this.host.getSong());
    this.seq.reset(fromBar);
    this.anchors = [];
    this.kickBeat = null;
    this.lastBeat = -1;
    this.playing = true;
    this.T.getTransport().start('+0.05');
    this.host.onState(true);
    return true;
  }

  /** Starts a render into a file. The context must be an offline one (core/audio/render.ts): there is no
      tap to wait for, nothing is drawn, and the song stops after `lastBar` instead of going round.
      Resolves once the instruments are ready. */
  async startOffline(fromBar: number, lastBar: number): Promise<void> {
    this.offline = true;
    this.once = true;
    this.lastBar = lastBar;
    this.ending = false;
    this.graph ??= createGraph(this.T);
    this.sync(this.host.getSong());
    await this.graph.ready;
    this.seq.reset(fromBar);
    this.anchors = [];
    this.playing = true;
    this.T.getTransport().start(0);
  }

  stop(): void {
    this.startGeneration += 1;
    this.ending = false;
    if (!this.playing) return;
    this.T.getTransport().stop();
    this.endSound(this.T.now());
    this.playing = false;
    this.seq.reset();
    this.anchors = [];
    this.host.onState(false);
  }

  private endSound(time: number): void {
    this.graph?.effects.update({ rise: 0, dust: 0 }, time);
    for (const { track } of this.mounted.values()) track.voice.stopHeld?.(time);
    if (!this.fxTouched.size) return;
    const clock = { beat: 0, stepBeats: 0.25, secondsPerBeat: 60 / (this.host.getSong().bpm * this.rate), kickBeat: null };
    for (const id of this.fxTouched) this.mounted.get(id)?.track.setEffects(new Map(), time, clock, 0, 1, 1);
    this.fxTouched.clear();
  }

  /** Release a player that belongs to a temporary workspace, such as Learn. */
  dispose(): void {
    this.stop();
    this.disposed = true;
    if (this.repeatId !== null) {
      this.T.getTransport().clear(this.repeatId);
      this.repeatId = null;
    }
    for (const m of this.mounted.values()) m.track.dispose();
    this.mounted.clear();
    this.graph?.dispose();
    this.graph = null;
  }

  /** Where the music is being heard right now, as bar + fraction of the bar, read from the
      audio clock. It moves at an even speed (swing only moves notes) and is null before the
      first bar line sounds. Meant to be read once per screen frame. */
  position(): number | null {
    if (!this.playing || !this.anchors.length) return null;
    const ticks = this.T.getTransport().getTicksAtTime(this.T.immediate());
    let at: { ticks: number; bar: number; length: number } | null = null;
    for (const a of this.anchors) if (a.ticks <= ticks + 0.5) at = a;
    if (!at) return null;
    return at.bar + Math.min(0.9999, Math.max(0, (ticks - at.ticks) / at.length));
  }

  setLoop(loop: LoopRange | null): void {
    this.seq.setLoop(loop);
    // When looping starts while playing, move there at the next bar line.
    if (loop && this.playing) this.seq.jump(loop.start);
  }

  /** Change the playback tempo for practice without editing the song. */
  setRate(rate: number): void {
    if (rate === this.rate) return;
    this.rate = rate;
    if (this.playing) this.T.getTransport().bpm.value = this.host.getSong().bpm * rate;
  }

  jump(bar: number): void {
    this.seq.jump(bar);
  }

  /** Play one drum hit or note right now, so a tap in the editor is heard. Silent until sound has been unlocked. */
  preview(trackId: string, what: string | number[], gate?: string): void {
    if (!this.graph || this.T.getContext().state !== 'running') return;
    if (!this.mounted.has(trackId)) this.sync(this.host.getSong());
    const m = this.mounted.get(trackId);
    try {
      m?.track.voice.play(what, this.T.now(), gate);
    } catch {
      /* a preview is never worth an error */
    }
  }

  holdPreview(trackId: string, what: string | number[], gate?: string): () => void {
    const voice = this.mounted.get(trackId)?.track.voice;
    if (Array.isArray(what) && voice?.hold && this.graph && this.T.getContext().state === 'running') {
      const release = voice.hold(what, this.T.now());
      return () => {
        if (this.mounted.get(trackId)?.track.voice === voice) release(this.T.now());
      };
    }
    this.preview(trackId, what, gate);
    return () => {};
  }

  /** Unlock sound and build the graph without starting playback (used for previews before the first Play). */
  async arm(): Promise<boolean> {
    if (!(await wake(this.T)) || !this.build()) return false;
    this.sync(this.host.getSong());
    return true;
  }

  /** Builds the sound graph once. False in a browser without Web Audio: sound stays off and the app says so. */
  private build(): boolean {
    try {
      this.graph ??= createGraph(this.T);
      return true;
    } catch {
      return false;
    }
  }
}
