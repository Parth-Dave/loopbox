/* Superdough sound sources for Loopbox. The instrument plans also drive the sound
   editor. A triggered voice uses the context of its event, including in a WAV. */
import { bassPlan } from '../../../core/audio/instruments/bass';
import { extraPlan, kitPlan } from '../../../core/audio/instruments/drums';
import { INSTRUMENTS } from '../../../core/audio/instruments';
import { stringPlan, pianoWave, guitarWave, stringWave } from '../../../core/audio/instruments/strings-model';
import { synthPlan } from '../../../core/audio/instruments/synth';
import type { PlayShape } from '../../../core/audio/instruments/shaping';
import type { SoundSettings } from '../../../core/audio/instruments/types';
import { hz } from '../../../core/theory';
import { PACK_DRUMS } from '../pack/names';
import { sampleVoice } from '../library';

export type HapValue = Record<string, any>;
export const db = (level: number) => 10 ** (level / 20);
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const number = (x: unknown, fallback = 0): number => Number.isFinite(Number(x)) ? Number(x) : fallback;

export interface Voice {
  node: GainNode;
  end: number;
  stop(at: number): void;
}

export interface Trigger {
  ctx: BaseAudioContext;
  type: string;
  sound: SoundSettings;
  value: HapValue;
  duration: number;
  midi: number;
  previous?: number;
  sample?: string;
  velocity: number;
}

/** Detune in cents of a stopping tape at progress `p` (0 to 1): the same factor as its playback speed. */
export function tapeCents(amount: number, p: number): number {
  return 1200 * Math.log2(Math.max(.002, 1 - amount * 1.08 * p * p * Math.exp(-.4 * p ** 3)));
}

const stringBuffers = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();
const noises = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();

/** A repeatable source for the kit and the two noise effects. */
function noise(ctx: BaseAudioContext, color: string): AudioBuffer {
  let pool = noises.get(ctx);
  if (!pool) noises.set(ctx, pool = new Map());
  let buffer = pool.get(color);
  if (buffer) return buffer;
  buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 391, low = 0, mid = 0;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    low = .98 * low + .02 * white;
    mid = .82 * mid + .18 * white;
    data[i] = color === 'white' ? white : color === 'brown' ? 8 * low : 3 * low + mid + .25 * white;
  }
  pool.set(color, buffer);
  return buffer;
}

function drumSettings(row: string, settings: SoundSettings, v: HapValue): SoundSettings {
  const prefix = row.startsWith('tom') ? 'tom' : row === 'ride' || row === 'crash' ? 'cymbal' : row === 'ohat' ? 'hat' : row;
  const controls: Record<string, string> = {
    tune: prefix + 'Pitch', tail: (row === 'ohat' || prefix === 'cymbal' ? row : prefix) + 'Len',
    tone: prefix + 'Tone', punch: 'kickPunch', zap: 'kickDrop', thump: 'kickDepth',
    body: 'bodyAmt', bodytune: 'bodyPitch', sharp: 'clapSharp',
  };
  const p = { ...settings };
  for (const [name, key] of Object.entries(controls)) if (name in v) p[key] = clamp(number(v[name]));
  if (v.hiss != null) p.noise = v.hiss === 'brown' ? .1 : v.hiss === 'pink' ? .5 : .9;
  return p;
}

/** Notes that end during the attack or fall release from the level actually reached. */
function envelope(p: AudioParam, start: number, held: number, env: HapValue, gain: number): number {
  const attack = Math.max(.001, env.attack);
  const decay = Math.max(.001, env.decay);
  const release = Math.max(.008, env.release);
  const sustain = gain * (env.sustain ?? 0);
  const end = start + held;
  const peak = gain * Math.min(1, held / attack);
  p.setValueAtTime(0, start);
  if (env.attackCurve === 'exponential') p.setTargetAtTime(peak, start, attack / 4);
  else p.linearRampToValueAtTime(peak, start + Math.min(attack, held));
  if (held > attack) {
    p.setValueAtTime(peak, start + attack);
    if (env.decayCurve === 'linear') {
      const reached = peak + (sustain - peak) * Math.min(1, (held - attack) / decay);
      p.linearRampToValueAtTime(reached, Math.min(end, start + attack + decay));
    } else p.setTargetAtTime(sustain, start + attack, decay / 5);
  }
  if (env.releaseCurve === 'linear') {
    const elapsed = Math.max(0, held - attack);
    const fraction = env.decayCurve === 'linear' ? clamp(elapsed / decay) : 1 - Math.exp(-5 * elapsed / decay);
    p.setValueAtTime(peak + (sustain - peak) * fraction, end);
    p.linearRampToValueAtTime(0, end + release);
  } else p.setTargetAtTime(0, end, release / 6);
  p.setValueAtTime(0, end + release);
  return end + release;
}

export function voiceAt(start: number, hit: Trigger, ended: () => void): Voice {
  const { ctx, type, sound, value: v, midi, duration, velocity } = hit;
  const row = type.replace(/^loopbox_/, '');
  const speed = clamp(Math.abs(number(v.speed, 1)), .05, 16);
  const output = ctx.createGain();
  const sources: AudioScheduledSourceNode[] = [];
  let end = start + .005;
  const schedule = (source: AudioScheduledSourceNode, to: number) => {
    sources.push(source);
    source.start(start);
    source.stop(to);
    end = Math.max(end, to);
  };
  function bend(param: AudioParam) {
    const dive = clamp(number(v.dive), -48, 48);
    const stop = v.movetape;
    if (stop) {
      const cents = (x: number) => tapeCents(number(stop.amount), number(x));
      param.setValueAtTime(cents(stop.a), start);
      param.linearRampToValueAtTime(cents(stop.b) - 100 * dive, start + duration);
    } else if (dive) {
      param.setValueAtTime(0, start);
      param.linearRampToValueAtTime(-100 * dive, start + .9 * duration);
    }
  }
  const filter = (mode: BiquadFilterType, frequency: number, q = .7) => {
    const f = ctx.createBiquadFilter();
    f.type = mode;
    f.frequency.value = clamp(frequency, 10, ctx.sampleRate / 2);
    f.Q.value = q;
    f.connect(output);
    return f;
  };
  function noiseHit(color: string, target: AudioNode, held: number, plan: HapValue) {
    const source = ctx.createBufferSource();
    source.buffer = noise(ctx, color);
    source.loop = true;
    source.playbackRate.value = speed;
    bend(source.detune);
    const amp = ctx.createGain();
    source.connect(amp).connect(target);
    schedule(source, envelope(amp.gain, start, held, plan.envelope, db(plan.volume)));
  }
  function drum() {
    const settings = drumSettings(row, sound, v);
    const kit = kitPlan(settings);
    const extra = extraPlan(settings);
    const beat = clamp(number(v.secondsPerBeat, .5), .05, 4);
    function membrane(freq: number, plan: HapValue, held: number) {
      const osc = ctx.createOscillator();
      const target = freq * speed;
      osc.frequency.setValueAtTime(Math.min(16000, target * (1 + plan.octaves)), start);
      osc.frequency.exponentialRampToValueAtTime(target, start + plan.pitchDecay);
      bend(osc.detune);
      const amp = ctx.createGain();
      osc.connect(amp).connect(output);
      schedule(osc, envelope(amp.gain, start, held, plan.envelope, db(plan.volume)));
    }
    switch (row) {
      case 'kick': membrane(kit.kickHz, kit.kick, beat / 2); break;
      case 'snare':
        membrane(hz(kit.bodyNote), kit.body, beat / 4);
        noiseHit(kit.snare.noise.type, filter('highpass', kit.snareFilter), beat / 4, kit.snare);
        break;
      case 'clap': noiseHit('pink', filter('bandpass', kit.clapFilter.frequency, kit.clapFilter.Q), beat / 4, { ...kit.clap, volume: kit.clap.volume - 7 }); break;
      case 'hat': case 'ohat':
        noiseHit('white', filter('highpass', kit.hatFilter), row === 'hat' ? beat / 8 : beat / 2, kit[row]);
        break;
      case 'rim': noiseHit('white', filter('bandpass', extra.rimFilter.frequency, extra.rimFilter.Q), beat / 8, { ...extra.rim, volume: extra.rim.volume + 1.5 }); break;
      case 'tomlo': case 'tommid': case 'tomhi': membrane(extra[row].hz, extra[row].synth, beat / 2); break;
      case 'shaker': noiseHit('white', filter('highpass', extra.shakerFilter), beat / 4, extra.shaker); break;
      case 'ride': case 'crash': {
        const { synth, hz: base } = extra[row];
        const high = filter('highpass', synth.resonance);
        // Inharmonic FM pairs, so Ride and Crash ring instead of sounding like filtered hats.
        for (const ratio of [1, 1.483, 2.117, 3.27]) {
          const carrier = ctx.createOscillator();
          const mod = ctx.createOscillator();
          carrier.type = mod.type = 'square';
          const pitch = base * ratio * speed;
          carrier.frequency.value = pitch;
          mod.frequency.value = pitch * synth.harmonicity;
          const depth = ctx.createGain();
          depth.gain.value = pitch * synth.modulationIndex;
          mod.connect(depth).connect(carrier.frequency);
          const amp = ctx.createGain();
          carrier.connect(amp).connect(high);
          const until = envelope(amp.gain, start, beat * (row === 'ride' ? .5 : 2), synth.envelope, db(synth.volume + (row === 'ride' ? 4.5 : 3)) / 2);
          schedule(carrier, until);
          schedule(mod, until);
        }
        break;
      }
    }
  }

  function gate(shape: PlayShape) {
    return clamp(duration * (v.exact ? 1 : shape.gate * number(v.clip, 1)), .005, 32);
  }

  function strings() {
    const plan = stringPlan(INSTRUMENTS[row]!, sound);
    if (v.attack != null) plan.attack = clamp(number(v.attack), .001, 8);
    if (v.release != null) plan.release = clamp(number(v.release), .005, 4);
    if (v.decay != null) plan.fall = clamp(number(v.decay), .001, 8);
    if (v.sustain != null) plan.hold = clamp(number(v.sustain));
    if (v.strike != null) plan.hardness = clamp(number(v.strike));
    if (v.damp != null) plan.damping = clamp(number(v.damp));
    if (v.pluck != null) plan.pick = clamp(number(v.pluck));
    const held = gate(plan.play);
    const timbre = Math.round(Math.min(1, velocity) * 16) / 16;
    const key = JSON.stringify([row, plan, midi, Math.round(held * 100000), timbre]);
    let pool = stringBuffers.get(ctx);
    if (!pool) stringBuffers.set(ctx, pool = new Map());
    let buffer = pool.get(key);
    if (!buffer) {
      const wave = stringWave(row === 'piano' ? pianoWave : guitarWave, plan, midi, ctx.sampleRate, held, timbre);
      buffer = ctx.createBuffer(1, wave.length, ctx.sampleRate);
      buffer.getChannelData(0).set(wave);
      pool.set(key, buffer);
      let samples = 0;
      for (const [k, data] of Array.from(pool).reverse()) {
        samples += data.length;
        if (samples > 2 * 1024 * 1024) pool.delete(k);
      }
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = speed;
    bend(source.detune);
    source.connect(output);
    schedule(source, start + buffer.duration / speed + .01);
  }

  function synth() {
    const instrument = INSTRUMENTS[row];
    const plan = row === 'bass' ? bassPlan(sound) : synthPlan(instrument ?? INSTRUMENTS.lead!, sound, row === 'pad' ? -3 : 0);
    const o = plan.options;
    const held = gate(plan.play);
    const frequency = clamp(number(v.freq, hz(midi + plan.play.shift)) * speed, 8, 20000);
    const amp = ctx.createGain();
    const cfg = { ...o.envelope };
    if (v.slide) cfg.attack = .003;
    if (v.tie) cfg.release = .012;
    for (const key of ['attack', 'decay', 'sustain', 'release']) if (v[key] != null) cfg[key] = clamp(number(v[key]), 0, key === 'sustain' ? 1 : 8);
    // Preserve the mix across presets. The old stacked oscillators were
    // quieter when detuned. A bell also lost level in its FM carrier.
    const copies = o.oscillator?.count ?? 1;
    const trim = o.modulationEnvelope ? -11 : copies > 1 ? (row === 'pad' && cfg.attack > .1 ? -3 : -6) : 0;
    const until = envelope(amp.gain, start, held, cfg, db(plan.volume + trim));
    if (o.filterEnvelope) {
      const f = filter('lowpass', o.filterEnvelope.baseFrequency, o.filter.Q);
      const shape = o.filterEnvelope;
      const cutoff = shape.baseFrequency * 2 ** shape.octaves;
      f.frequency.setValueAtTime(shape.baseFrequency, start);
      f.frequency.exponentialRampToValueAtTime(Math.min(ctx.sampleRate / 2, cutoff), start + Math.min(shape.attack, held));
      f.frequency.setTargetAtTime(shape.baseFrequency * 2 ** (shape.octaves * shape.sustain), start + Math.min(shape.attack, held), shape.decay / 4);
      f.frequency.setTargetAtTime(shape.baseFrequency, start + held, shape.release / 4);
      amp.connect(f);
    } else amp.connect(output);
    const wobble = plan.play.wobble;
    const rate = number(v.vib, wobble?.rate);
    let lfo: GainNode | undefined;
    if (rate > 0) {
      const osc = ctx.createOscillator();
      osc.frequency.value = clamp(rate, .01, 100);
      lfo = ctx.createGain();
      lfo.gain.setValueAtTime(0, start);
      lfo.gain.linearRampToValueAtTime(100 * number(v.vibmod, wobble?.depth ?? .1), start + (wobble?.delay ?? 0));
      osc.connect(lfo);
      schedule(osc, until);
    }
    const options = o.oscillator;

    const wave = options?.type.replace(/^fat/, '') ?? 'sine';
    for (let i = 0; i < copies; i++) {
      const osc = ctx.createOscillator();
      if (wave === 'custom') {
        const sines = Float32Array.from([0, ...options.partials]);
        osc.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(sines.length), sines));
      } else osc.type = wave;
      if (hit.previous != null && v.slide) {
        osc.frequency.setValueAtTime(hz(hit.previous + plan.play.shift), start);
        osc.frequency.exponentialRampToValueAtTime(frequency, start + Math.min(held, o.portamento || .04));
      } else osc.frequency.value = frequency;
      const tuning = (o.detune ?? 0) + (copies > 1 ? (i / (copies - 1) - .5) * options.spread : 0);
      const tune = ctx.createGain();
      tune.gain.value = 1 / Math.sqrt(copies);
      osc.connect(tune).connect(amp);
      lfo?.connect(osc.detune);
      bend(osc.detune);
      osc.detune.value += tuning;
      if (o.modulationEnvelope || v.fmi) {
        const mod = ctx.createOscillator();
        mod.frequency.value = frequency * number(v.fmh, o.harmonicity ?? 1);
        const index = ctx.createGain();
        mod.connect(index).connect(osc.frequency);
        envelope(index.gain, start, held, o.modulationEnvelope ?? cfg, frequency * number(v.fmi, o.modulationIndex ?? 1));
        schedule(mod, until);
      }
      schedule(osc, until);
    }
  }

  const sample = hit.sample ? sampleVoice(ctx, hit.sample, midi, start, duration, output) : null;
  if (sample) {
    // A sample handle may contain several sources. Use an audio-clock marker
    // to free the event after its tail in both live and offline contexts.
    const marker = ctx.createConstantSource();
    schedule(marker, start + duration + 2);
  } else if (PACK_DRUMS.includes(row)) drum();
  else if (row === 'piano' || row === 'guitar') strings();
  else if (['white', 'brown', 'pink', 'dust', 'rise'].includes(row)) {
    const rising = row === 'rise';
    const high = filter('bandpass', rising ? 250 : 1650);
    if (rising) {
      high.frequency.setValueAtTime(250 * (7600 / 250) ** clamp(number(v.begin)), start);
      high.frequency.exponentialRampToValueAtTime(250 * (7600 / 250) ** clamp(number(v.end, 1)), start + duration);
    }
    noiseHit(row === 'brown' || row === 'pink' ? row : 'white', high, duration,
      { envelope: { attack: rising ? duration : .005, decay: .01, sustain: 1, release: .025 }, volume: rising ? -13 : -30 });
  } else synth();

  const gain = ctx.createGain();
  gain.gain.value = velocity;
  output.connect(gain);
  // End once every source has ended, so short modulators never cut off a tail.
  let remaining = sources.length;
  for (const source of sources) source.onended = () => { if (!--remaining) ended(); };
  return {
    node: gain,
    end,
    stop(at) {
      const t = Math.max(ctx.currentTime, number(at, ctx.currentTime));
      gain.gain.setTargetAtTime(0, t, .004);
      sample?.stop(t + .025);
      for (const source of sources) source.stop(Math.min(end, t + .025));
    },
  };
}
