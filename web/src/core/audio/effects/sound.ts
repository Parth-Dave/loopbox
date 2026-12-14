import type { Channel, ToneAudioNode } from 'tone';
import { expo, lerp } from '../instruments/params';
import type { ToneLib } from '../instruments/types';
import type { EffectUse } from '../../song/types';

export interface EffectClock {
  /** Quarter notes from the start of the song. */
  beat: number;
  stepBeats: number;
  secondsPerBeat: number;
  kickBeat: number | null;
}

export interface EffectPosition {
  progress: number;
  seconds: number;
}

export interface SoundEffect {
  order: number;
  perStep?: boolean;
  build(T: ToneLib, channel: Channel, output: ToneAudioNode, shared: SharedEffects): EffectNodes;
}

export interface EffectNodes {
  input?: ToneAudioNode;
  output?: ToneAudioNode;
  apply(use: EffectUse | undefined, time: number, clock: EffectClock, position?: EffectPosition): void;
  dispose(): void;
}

const GLIDE = 0.006;
const TAU = 2 * Math.PI;
const frac = (n: number): number => n - Math.floor(n);
export const choiceIndex = (v: number, count: number): number => Math.min(count - 1, Math.floor(v * count));
export const ECHO_TIMES = [
  { label: 'sixteenth', time: '16n' },
  { label: 'eighth', time: '8n' },
  { label: 'dotted eighth', time: '8n.' },
  { label: 'quarter', time: '4n' },
  { label: 'half', time: '2n' },
] as const;
export const echoTimeIndex = (v: number): number => choiceIndex(v, ECHO_TIMES.length);
export const HALL_SIZES = [{ name: 'Room', seconds: 1.4 }, { name: 'Hall', seconds: 3.2 }, { name: 'Cave', seconds: 5.4 }] as const;
export const CHOP_RATES = [{ name: 'Quarter notes', beats: 1 }, { name: 'Eighth notes', beats: 0.5 }, { name: 'Sixteenth notes', beats: 0.25 }] as const;
export const crushLevels = (amount: number): number => 2 ** Math.round(lerp(6, 2, amount));
export const muffleHz = (amount: number): number => expo(4000, 300, amount);
export const driveAmount = (amount: number): number => lerp(0.2, 0.9, amount);
export const echoSend = (amount: number): number => lerp(0.2, 0.9, amount);

export const drive: SoundEffect = {
  order: 10,
  build(T) {
    const node = new T.Distortion({ distortion: 0.55, oversample: '2x', wet: 0 });
    let last: number | undefined;
    return {
      input: node, output: node,
      apply(use, time) {
        if (last !== use?.amount) node.distortion = driveAmount(use?.amount ?? 0.5);
        last = use?.amount;
        node.wet.setTargetAtTime(use ? lerp(0.4, 1, use.amount) : 0, time, GLIDE);
      },
      dispose: () => node.dispose(),
    };
  },
};

export const crush: SoundEffect = {
  order: 20,
  build(T) {
    const input = new T.Gain(1);
    const shaper = new T.WaveShaper((x) => x, 2048);
    const cross = new T.CrossFade(0);
    input.connect(cross.a);
    input.chain(shaper, cross.b);
    let last = 0;
    return {
      input, output: cross,
      apply(use, time) {
        if (use) {
          const n = crushLevels(use.amount) / 2;
          if (n !== last) shaper.setMap((x) => Math.round(x * n) / n);
          last = n;
        }
        cross.fade.setTargetAtTime(use ? lerp(0.5, 1, use.amount) : 0, time, GLIDE);
      },
      dispose: () => { input.dispose(); shaper.dispose(); cross.dispose(); },
    };
  },
};

function filter(order: number, type: 'highpass' | 'lowpass', idle: number, target: (use: EffectUse, position?: EffectPosition) => number): SoundEffect {
  return {
    order,
    build(T) {
      const node = new T.Filter({ type, frequency: idle, Q: 0.7 });
      return {
        input: node, output: node,
        apply: (use, time, _clock, position) => { node.frequency.setTargetAtTime(use ? target(use, position) : idle, time, GLIDE * 2); },
        dispose: () => node.dispose(),
      };
    },
  };
}

export const muffle = filter(30, 'lowpass', 20000, (use) => muffleHz(use.amount));
export const thin = filter(40, 'highpass', 10, (use) => expo(35, 1100, use.amount));

export const sweep: SoundEffect = {
  order: 50,
  perStep: true,
  build(T) {
    const lo = new T.Filter({ type: 'lowpass', frequency: 20000, Q: 1 });
    const hi = new T.Filter({ type: 'highpass', frequency: 10, Q: 0.7 });
    lo.connect(hi);
    return {
      input: lo, output: hi,
      apply(use, time, _clock, position) {
        const progress = position?.progress ?? 0;
        const direction = choiceIndex(use?.extra ?? 0, 3);
        const low = use && direction < 2 ? expo(20000, 180, use.amount * (direction === 0 ? 1 - progress : progress)) : 20000;
        const high = use && direction === 2 ? expo(10, 3400, use.amount * progress) : 10;
        lo.frequency.setTargetAtTime(low, time, GLIDE * 3);
        hi.frequency.setTargetAtTime(high, time, GLIDE * 3);
      },
      dispose: () => { lo.dispose(); hi.dispose(); },
    };
  },
};

export const echo: SoundEffect = {
  order: 110,
  build(T, channel, output) {
    const send = new T.Gain(0);
    const delay = new T.FeedbackDelay({ delayTime: '8n.', feedback: 0.42, maxDelay: 2, wet: 1 });
    channel.chain(send, delay, output);
    let lastDelay = 0;
    return {
      apply(use, time, clock) {
        send.gain.setTargetAtTime(use ? echoSend(use.amount) : 0, time, GLIDE);
        if (use) {
          const seconds = [0.25, 0.5, 0.75, 1, 2][echoTimeIndex(use.extra ?? 0.5)]! * clock.secondsPerBeat;
          if (seconds !== lastDelay) delay.delayTime.setValueAtTime(seconds, time);
          lastDelay = seconds;
        }
      },
      dispose: () => { send.dispose(); delay.dispose(); },
    };
  },
};

export const hall: SoundEffect = {
  order: 120,
  build(T, channel, _output, shared) {
    const sends = new Map<number, InstanceType<typeof T.Gain>>();
    return {
      apply(use, time) {
        const size = use ? choiceIndex(use.extra ?? 0.5, HALL_SIZES.length) : -1;
        if (size >= 0 && !sends.has(size)) {
          const send = new T.Gain(0);
          channel.chain(send, shared.hall(size));
          sends.set(size, send);
        }
        for (const [index, send] of sends) send.gain.setTargetAtTime(index === size ? use!.amount * 0.8 : 0, time, GLIDE);
      },
      dispose: () => { for (const send of sends.values()) send.dispose(); },
    };
  },
};

export const pan: SoundEffect = {
  order: 100,
  perStep: true,
  build(_T, channel) {
    // This is also the channel's pan control. Reset it when the effect leaves the channel.
    return {
      apply(use, time, clock) {
        const amount = use?.amount ?? 0;
        const mode = choiceIndex(use?.extra ?? 0.5, 3);
        const to = amount * (mode === 0 ? -1 : mode === 1 ? 1 : Math.sin((clock.beat * TAU) / 4));
        channel.pan.setTargetAtTime(to, time, GLIDE);
      },
      dispose: () => {},
    };
  },
};

export const spread: SoundEffect = {
  order: 60,
  build(T) {
    const chorus = new T.Chorus({ frequency: 0.73, delayTime: 3.8, depth: 0.6, spread: 180, wet: 0 }).start();
    return {
      input: chorus, output: chorus,
      apply: (use, time) => { chorus.wet.setTargetAtTime((use?.amount ?? 0) * 0.7, time, GLIDE); },
      dispose: () => chorus.dispose(),
    };
  },
};

export const swirl: SoundEffect = {
  order: 65,
  build(T) {
    const node = new T.Phaser({ frequency: 0.5, octaves: 3, baseFrequency: 250, stages: 4, wet: 0 });
    return {
      input: node, output: node,
      apply(use, time, clock) {
        node.frequency.setValueAtTime(1 / (clock.secondsPerBeat * 8), time);
        node.wet.setTargetAtTime((use?.amount ?? 0) * 0.8, time, GLIDE);
      },
      dispose: () => node.dispose(),
    };
  },
};

function gainEffect(order: number, apply: (gain: import('tone').Gain['gain'], use: EffectUse | undefined, time: number, clock: EffectClock, position?: EffectPosition) => void): SoundEffect {
  return {
    order,
    perStep: true,
    build(T) {
      const node = new T.Gain(1);
      return {
        input: node, output: node,
        apply: (use, time, clock, position) => apply(node.gain, use, time, clock, position),
        dispose: () => node.dispose(),
      };
    },
  };
}

export const pump = gainEffect(70, (gain, use, time, clock) => {
  const followsKick = (use?.extra ?? 0) >= 0.5;
  const since = followsKick ? clock.kickBeat === null ? Infinity : clock.beat - clock.kickBeat : frac(clock.beat);
  const depth = (use?.amount ?? 0) * 0.85;
  gain.setTargetAtTime(1 - depth * Math.exp(-since / 0.22), time, GLIDE);
  if (use) gain.setTargetAtTime(1, time + GLIDE, clock.secondsPerBeat * 0.22);
});

export const chop = gainEffect(75, (gain, use, time, clock) => {
  gain.cancelScheduledValues(time);
  if (!use) { gain.setTargetAtTime(1, time, GLIDE); return; }
  const period = CHOP_RATES[choiceIndex(use.extra ?? 0.5, CHOP_RATES.length)]!.beats / 2;
  const first = Math.floor((clock.beat + 1e-7) / period);
  const end = clock.beat + clock.stepBeats;
  const target = (half: number): number => half % 2 ? 1 - use.amount : 1;
  gain.setTargetAtTime(target(first), time, GLIDE);
  for (let half = first + 1; half * period < end - 1e-7; half++) {
    gain.setTargetAtTime(target(half), time + (half * period - clock.beat) * clock.secondsPerBeat, GLIDE);
  }
});

export const swell = gainEffect(80, (gain, use, time, _clock, position) => {
  const p = position?.progress ?? 0;
  const fade = (use?.extra ?? 0) < 0.5 ? p : 1 - p;
  gain.setTargetAtTime(use ? lerp(1, fade, use.amount) : 1, time, GLIDE * 3);
});

export const tapeStop: SoundEffect = {
  order: 90,
  perStep: true,
  build(T) {
    const input = new T.Gain(1);
    const delay = new T.Delay({ delayTime: 0, maxDelay: 2 });
    const wet = new T.Gain(0);
    const cross = new T.CrossFade(0);
    input.connect(cross.a);
    input.chain(delay, wet, cross.b);
    return {
      input, output: cross,
      apply(use, time, clock, position) {
        cross.fade.setTargetAtTime(use ? use.amount : 0, time, GLIDE);
        if (!use || !position) { delay.delayTime.setValueAtTime(0, time); return; }
        const p = position.progress;
        const next = Math.min(1, p + clock.stepBeats * clock.secondsPerBeat / position.seconds);
        // The read head increasingly lags the input, lowering pitch and dragging the timing.
        const lag = (at: number): number => 1.8 * (1 - Math.exp(-position.seconds * at ** 3 / 5));
        delay.delayTime.setValueAtTime(lag(p), time);
        delay.delayTime.linearRampToValueAtTime(lag(next), time + clock.stepBeats * clock.secondsPerBeat);
        wet.gain.setTargetAtTime(1 - p ** 4, time, GLIDE);
      },
      dispose: () => { input.dispose(); delay.dispose(); wet.dispose(); cross.dispose(); },
    };
  },
};

export interface SharedNoise {
  rise: number;
  dust: number;
}

/** The same deterministic impulse response on the speakers and in a download. */
function impulse(T: ToneLib, seconds: number): [Float32Array, Float32Array] {
  const rate = T.getContext().sampleRate;
  let seed = 149;
  const channel = (): Float32Array => {
    const frames = new Float32Array(Math.round(seconds * rate));
    for (let i = 0; i < frames.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      frames[i] = (seed / 2147483648 - 1) * (1 - i / frames.length) ** 3;
    }
    return frames;
  };
  return [channel(), channel()];
}

export class SharedEffects {
  private halls = new Map<number, import('tone').Convolver>();
  private rise: { noise: import('tone').Noise; filter: import('tone').Filter; gain: import('tone').Gain } | undefined;
  private dust: { noise: import('tone').Noise; filter: import('tone').Filter; gain: import('tone').Gain } | undefined;

  constructor(private T: ToneLib, private output: ToneAudioNode) {}

  hall(size: number): ToneAudioNode {
    let node = this.halls.get(size);
    if (!node) {
      const buffer = this.T.ToneAudioBuffer.fromArray(impulse(this.T, HALL_SIZES[size]!.seconds));
      node = new this.T.Convolver(buffer).connect(this.output);
      buffer.dispose();
      this.halls.set(size, node);
    }
    return node;
  }

  update({ rise, dust }: SharedNoise, time: number): void {
    const { T } = this;
    const build = (type: 'white' | 'pink', frequency: number): NonNullable<SharedEffects['rise']> => {
      const noise = new T.Noise(type);
      const filter = new T.Filter({ type: 'bandpass', frequency, Q: 0.8 });
      const gain = new T.Gain(0);
      noise.chain(filter, gain, this.output);
      noise.start(time);
      return { noise, filter, gain };
    };
    if (rise > 0) this.rise ??= build('white', 250);
    if (dust > 0) this.dust ??= build('pink', 1650);
    if (this.rise) {
      this.rise.filter.frequency.setTargetAtTime(expo(250, 7600, rise), time, GLIDE * 4);
      this.rise.gain.gain.setTargetAtTime(rise ** 1.6 * 0.22, time, GLIDE * 3);
    }
    if (this.dust) {
      // A bed of hiss with irregular little bursts, independent of the transport tempo.
      const crackle = Math.max(0, Math.sin(time * 68.33) * Math.sin(time * 21.91)) ** 8;
      this.dust.gain.gain.setTargetAtTime(dust * (0.035 + crackle * 0.14), time, GLIDE);
    }
  }

  dispose(): void {
    for (const hall of this.halls.values()) hall.dispose();
    for (const source of [this.rise, this.dust]) {
      source?.noise.dispose();
      source?.filter.dispose();
      source?.gain.dispose();
    }
  }
}
