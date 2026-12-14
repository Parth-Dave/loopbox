/* Audio graph. Ported from initEngine() and mountTrack() in the classic app's js/engine.js
   with the same values:

     instrument -> lowpass filter -> channel -> master -> limiter -> speakers
                                     channel -> send -> delay -> reverb -> master

   The engine receives Tone.js from the caller so playback and offline WAV rendering
   can share the same audio graph. */
import type { Channel, Filter, Gain } from 'tone';
import { fxChain } from './effects/chain';
import { SharedEffects, type EffectClock } from './effects/sound';
import { band, expo, SLOPES, settingOf } from './instruments/params';
import type { SoundFx } from './sequencer';
import type { InstrumentDef, SoundSettings, ToneLib, Voice } from './instruments/types';

/** Brightness (0 to 1) to filter cutoff in Hz. */
export function cutoff(x: number): number {
  return 150 * Math.pow(20000 / 150, x);
}

/** Edge and Filter slope of the track's brightness filter. An instrument without those settings keeps Tone.js's defaults (Q 1, 12 dB). */
export function filterShape(def: InstrumentDef, sound: SoundSettings): { Q: number; rolloff: -12 | -24 | -48 } {
  const has = (k: string): boolean => def.controls.some((c) => c.key === k);
  return {
    Q: has('peak') ? expo(1 / 12, 12, settingOf(def, sound, 'peak')) : 1,
    rolloff: has('slope') ? band(SLOPES, settingOf(def, sound, 'slope')) : -12,
  };
}

/** Echo (0 to 1) to how much of the sound is sent to the shared delay and reverb. */
export function sendAmt(y: number): number {
  return y * y * 0.9;
}

export interface AudioGraph {
  T: ToneLib;
  master: Gain;
  fxIn: Gain;
  effects: SharedEffects;
  /** Resolves when the reverb is ready to be heard (it builds its echo in the background). An offline render waits for it. */
  ready: Promise<void>;
  dispose(): void;
}

export function createGraph(T: ToneLib): AudioGraph {
  const master = new T.Gain(0.8);
  const limiter = new T.Limiter(-2).toDestination();
  master.connect(limiter);
  const fxIn = new T.Gain(1);
  const delay = new T.FeedbackDelay({ delayTime: '8n.', feedback: 0.3, wet: 0.45 });
  const reverb = new T.Reverb({ decay: 2.6, preDelay: 0.01, wet: 1 });
  fxIn.connect(delay);
  delay.connect(reverb);
  reverb.connect(master);
  const effects = new SharedEffects(T, master);
  return {
    T,
    master,
    fxIn,
    effects,
    ready: reverb.ready,
    dispose() {
      effects.dispose();
      [master, limiter, fxIn, delay, reverb].forEach((n) => n.dispose());
    },
  };
}

export interface MountedTrack {
  filter: Filter;
  chan: Channel;
  send: Gain;
  voice: Voice;
  /** Changes the voice in place where it can (ringing notes carry on), otherwise builds a new one; the filter and echo glide. */
  setSound(sound: SoundSettings): void;
  setVolume(db: number): void;
  /** How loud it is right now, 0 to 1, for a level meter. */
  level(): number;
  /** The sound effects heard from `time` on (Echo, Crush, Drive, Muffle). Their nodes are built on first use. */
  setEffects(fx: SoundFx, time: number, clock: EffectClock, bar: number, grid: number, secondsPerBar: number): void;
  dispose(): void;
}

/** Wires one instrument into the graph and returns handles to play and change it. */
export function mountTrack(graph: AudioGraph, def: InstrumentDef, sound: SoundSettings, volDb = 0): MountedTrack {
  const { T } = graph;
  const shape = filterShape(def, sound);
  const filter = new T.Filter({ frequency: cutoff(settingOf(def, sound, 'bright')), type: 'lowpass', ...shape });
  /** The bottom of the loudness slider means silent, not just quiet. */
  // Tone's mono panner attenuated both center channels by 1/sqrt(2).
  // Retain that level while allowing stereo effects to reach the master intact.
  const center = 20 * Math.log10(Math.SQRT1_2);
  const level = (db: number): number => db <= -36 ? -90 : db + center;
  const chan = new T.Channel({ volume: level(volDb), pan: 0, channelCount: 2 });
  const send = new T.Gain(sendAmt(settingOf(def, sound, 'echo')));
  filter.connect(chan);
  chan.connect(graph.master);
  // The meter listens after the volume, so it shows what is heard.
  const meter = new T.Meter({ normalRange: true, smoothing: 0.75 });
  chan.connect(meter);
  chan.connect(send);
  send.connect(graph.fxIn);
  const chain = fxChain(T, filter, chan, graph.master, graph.effects);
  const track: MountedTrack = {
    filter,
    chan,
    send,
    voice: def.build(T, sound, filter),
    setSound(next) {
      if (!track.voice.update?.(next)) {
        track.voice.dispose();
        track.voice = def.build(T, next, filter);
      }
      const s = filterShape(def, next);
      filter.frequency.rampTo(cutoff(settingOf(def, next, 'bright')), 0.05);
      filter.Q.rampTo(s.Q, 0.05);
      if (filter.rolloff !== s.rolloff) filter.rolloff = s.rolloff;
      send.gain.rampTo(sendAmt(settingOf(def, next, 'echo')), 0.05);
    },
    setVolume(db) {
      chan.volume.rampTo(level(db), 0.05);
    },
    level() {
      const v = meter.getValue();
      return Math.min(1, typeof v === 'number' ? v : Math.max(...v));
    },
    setEffects(fx, time, clock, bar, grid, secondsPerBar) {
      chain.apply(fx, time, clock, bar, grid, secondsPerBar);
    },
    dispose() {
      chain.dispose();
      track.voice.dispose();
      filter.dispose();
      meter.dispose();
      chan.dispose();
      send.dispose();
    },
  };
  return track;
}

/** Browsers only allow sound after a tap or key press; call this from one. */
export async function wake(T: ToneLib): Promise<boolean> {
  try {
    if (T.getContext().state !== 'running') await T.start();
    return true;
  } catch {
    return false;
  }
}
