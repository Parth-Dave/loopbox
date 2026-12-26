/* Event insert effects plus per-track sends. Sends outlive the note, so a drum on
   a single step can echo or ring in the next bar without changing other drums.
   Each track's sends return through its channel gain, so its tails follow mute,
   solo and volume live. */
import { CHOP_RATES, HALL_SIZES, choiceIndex, crushLevels, echoTimeIndex, muffleHz } from '../../../core/audio/effects/sound';
import { band, expo, settingOf, SLOPES } from '../../../core/audio/instruments/params';
import type { InstrumentDef, SoundSettings } from '../../../core/audio/instruments/types';
import type { Heard } from '../../../core/song/effects';
import { clamp, number, type HapValue, type Voice } from './voices';

export type Effects = ReadonlyMap<string, Heard>;

function gain(node: AudioNode, level: number) {
  const amp = node.context.createGain();
  amp.gain.value = level;
  node.connect(amp);
  return amp;
}

function hall(ctx: BaseAudioContext, size: number) {
  const convolver = ctx.createConvolver();
  const wave = ctx.createBuffer(2, Math.round(ctx.sampleRate * HALL_SIZES[size]!.seconds), ctx.sampleRate);
  let seed = 149;
  for (let side = 0; side < 2; side++) {
    const samples = wave.getChannelData(side);
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      samples[i] = (seed / 2147483648 - 1) * (1 - i / samples.length) ** 3;
    }
  }
  convolver.buffer = wave;
  return convolver;
}

export class Sends {
  private rooms = new Map<number, ConvolverNode>();
  private delays = new Map<string, DelayNode>();
  constructor(private output: AudioNode) {}

  // Sustained notes may already be sounding when a later kick is scheduled.
  private ducked = new Map<Voice, (at: number) => void>();
  private kickTime = -Infinity;

  kick(at: number): void {
    this.kickTime = at;
    for (const [voice, duck] of this.ducked) {
      if (voice.end <= at) this.ducked.delete(voice);
      else duck(at);
    }
  }

  followKick(node: AudioNode, voice: Voice, at: number, depth: number, beat: number) {
    const level = gain(node, 1);
    const apply = (when: number) => {
      const x = Math.max(when, at);
      level.gain.setValueAtTime(1 - .85 * depth * Math.exp((when - x) / (.22 * beat)), x);
      level.gain.setTargetAtTime(1, x, beat * .22);
    };
    if (at - this.kickTime <= beat * 2) apply(this.kickTime);
    this.ducked.set(voice, apply);
    return level;
  }

  release(voice: Voice) {
    this.ducked.delete(voice);
  }

  room(node: AudioNode, wet: number, size: number) {
    let room = this.rooms.get(size);
    if (!room) {
      room = hall(node.context, size);
      room.connect(this.output);
      this.rooms.set(size, room);
    }
    gain(node, clamp(wet, 0, 2)).connect(room);
  }

  echo(node: AudioNode, wet: number, time: number, feedback: number) {
    const seconds = Math.round(clamp(time, .01, 4) * 1000) / 1000;
    const level = Math.round(clamp(feedback, 0, .9) * 100) / 100;
    const key = seconds + '/' + level;
    let delay = this.delays.get(key);
    if (!delay) {
      // Code can change delay on every hit. Bound the number of active feedback loops.
      if (this.delays.size >= 24) {
        const oldest = this.delays.entries().next().value!;
        oldest[1].disconnect();
        this.delays.delete(oldest[0]);
      }
      delay = node.context.createDelay(4);
      delay.delayTime.value = seconds;
      gain(delay, level).connect(delay);
      delay.connect(this.output);
      this.delays.set(key, delay);
    }
    gain(node, clamp(wet, 0, 2)).connect(delay);
  }

  dispose() {
    for (const node of [...this.rooms.values(), ...this.delays.values()]) node.disconnect();
    this.rooms.clear();
    this.delays.clear();
    this.ducked.clear();
    this.kickTime = -Infinity;
  }
}

/** Automate within the note, including holds that span more than one beat. */
function move(param: AudioParam, t: number, length: number, fn: (elapsed: number) => number) {
  const ticks = Math.min(512, Math.ceil(length * 60));
  param.setValueAtTime(fn(0), t);
  for (let i = 1; i <= ticks; i++) {
    const x = length * i / ticks;
    param.linearRampToValueAtTime(fn(x), t + x);
  }
}

export function inserts(voice: Voice, t: number, duration: number, def: InstrumentDef, sound: SoundSettings,
  value: HapValue, effects: Effects, sends: Sends): AudioNode {
  let node: AudioNode = voice.node;
  const ctx = node.context;
  const beat = number(value.beat);
  const spb = clamp(number(value.secondsPerBeat, .5), .05, 4);
  const quarters = number(value.quarters, number(value.secondsPerBar, spb * 4) / spb);
  const amount = (name: string) => effects.get(name)?.use.amount ?? 0;
  const extra = (name: string, fallback = .5) => effects.get(name)?.use.extra ?? fallback;
  const setting = (key: string) => settingOf(def, sound, key);
  function progress(name: string, elapsed: number) {
    const span = effects.get(name)!;
    return clamp(((beat + elapsed / spb) / quarters - span.from) / Math.max(.001, span.to - span.from));
  }
  function filter(type: BiquadFilterType, hz: number, q = .7) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = clamp(hz, 10, ctx.sampleRate / 2);
    f.Q.value = 20 * Math.log10(clamp(q, .01, 30));
    if (type === 'bandpass') f.Q.value = q;
    node = node.connect(f);
    return f;
  }
  const bright = expo(150, 20000, setting('bright'));
  const stages = -band(SLOPES, setting('slope')) / 12;
  for (let i = 0; i < stages; i++) filter('lowpass', bright, expo(1 / 12, 12, setting('peak')));

  function stage(fx: HapValue) {
    if (fx.cutoff != null) filter('lowpass', number(fx.cutoff), number(fx.resonance, .7));
    if (fx.hcutoff != null) filter('highpass', number(fx.hcutoff), number(fx.hresonance, .7));
    if (fx.bandf != null) filter('bandpass', number(fx.bandf), number(fx.bandq, 1));
    const gainAmount = number(fx.gain, 1) * number(fx.postgain, 1);
    if (gainAmount !== 1) node = gain(node, clamp(gainAmount, 0, 5));
    const drive = Math.max(number(fx.distort), number(fx.shape), number(fx.drive));
    const bits = number(fx.crush, 16);
    if (drive || bits < 16) {
      const shaper = ctx.createWaveShaper();
      const scale = 2 ** clamp(bits - 1, 0, 15);
      const curve = new Float32Array(2049);
      for (let i = 0; i < curve.length; i++) {
        const x = i / 1024 - 1;
        const y = drive ? Math.tanh(x * (1 + 12 * clamp(drive, 0, 4))) : x;
        curve[i] = Math.round(y * scale) / scale;
      }
      shaper.curve = curve;
      node = node.connect(shaper);
    }
  }
  if (Array.isArray(value.FX)) for (const fx of value.FX) stage(fx);
  stage(value);
  if (amount('drive')) stage({ drive: amount('drive') });
  if (amount('crush')) stage({ crush: Math.log2(crushLevels(amount('crush'))) });
  if (amount('muffle')) filter('lowpass', muffleHz(amount('muffle')));
  if (amount('thin')) filter('highpass', expo(35, 1100, amount('thin')));
  if (amount('sweep')) {
    const direction = choiceIndex(extra('sweep', 0), 3);
    const f = filter(direction === 2 ? 'highpass' : 'lowpass', 300);
    move(f.frequency, t, duration, (sec) => {
      const p = progress('sweep', sec);
      return direction === 2 ? expo(10, 3400, amount('sweep') * p) : expo(20000, 180, amount('sweep') * (direction ? p : 1 - p));
    });
  }
  for (const [key, mode] of [['movelp', 'lowpass'], ['movehp', 'highpass']] as const) {
    const sweep = value[key];
    if (!sweep) continue;
    const from = clamp(number(sweep.a), 10, 20000);
    const to = clamp(number(sweep.b), 10, 20000);
    const f = filter(mode, from);
    move(f.frequency, t, duration, (sec) => clamp(expo(from, to, clamp(sweep.at + sweep.per * sec / duration)), 10, ctx.sampleRate / 2));
  }
  const width = clamp(number(value.movewide?.amount, amount('spread')));
  if (width > 0) {
    const dry = node;
    const mix = gain(dry, 1 - width * .3);
    for (const side of [-1, 1]) {
      const delay = ctx.createDelay(.03);
      move(delay.delayTime, t, voice.end - t, (sec) => .007 + side * .003 * Math.sin((t + sec) * 4.6));
      const panner = ctx.createStereoPanner();
      panner.pan.value = side;
      gain(dry, width * .45).connect(delay).connect(panner).connect(mix);
    }
    node = mix;
  }
  const rate = number(value.phaserrate, amount('swirl') ? 1 / (spb * 8) : 0);
  if (rate > 0) {
    const mix = gain(node, .75);
    let sweep: AudioNode = gain(node, number(value.phaserdepth, amount('swirl') || .5) * .75);
    for (let i = 0; i < 4; i++) {
      const f = ctx.createBiquadFilter();
      f.type = 'allpass';
      move(f.frequency, t, voice.end - t, (sec) => (200 + i * 70) * 2 ** (1.5 + 1.5 * Math.sin((sec + t) * rate * 2 * Math.PI)));
      sweep = sweep.connect(f);
    }
    sweep.connect(mix);
    node = mix;
  }
  const follow = amount('pump') && extra('pump', 0) >= .5;
  if (follow) node = sends.followKick(node, voice, t, amount('pump'), spb);
  if (amount('swell') || (!follow && amount('pump')) || amount('chop') || value.moveswell || value.movepump || value.tremolo) {
    const volume = gain(node, 1);
    move(volume.gain, t, voice.end - t, (x) => {
      let level = 1;
      const at = beat + x / spb;
      if (amount('swell')) {
        const p = progress('swell', x);
        level *= 1 - amount('swell') * (extra('swell', 0) < .5 ? 1 - p : p);
      }
      if (amount('pump') && !follow) {
        const elapsed = at % 1;
        level *= 1 - .85 * amount('pump') * Math.exp(-Math.max(0, elapsed) / .22);
      }
      if (amount('chop') && (at / CHOP_RATES[choiceIndex(extra('chop'), 3)]!.beats) % 1 >= .5) level *= 1 - amount('chop');
      if (value.tremolo) level *= 1 - clamp(number(value.tremolodepth, 1)) * (.5 + .5 * Math.cos(t * value.tremolo * Math.PI * 2 + x * value.tremolo * Math.PI * 2));
      const fade = value.moveswell;
      if (fade) level *= fade.a + (fade.b - fade.a) * clamp(fade.at + fade.per * x / duration);
      const pump = value.movepump;
      if (pump) level *= 1 - pump.depth * Math.exp(-((pump.at + pump.per * x / duration) % 1) / .22);
      return clamp(level, 0, 4);
    });
    node = volume;
  }
  if (amount('pan') || value.pan != null) {
    const pan = ctx.createStereoPanner();
    const mode = choiceIndex(extra('pan'), 3);
    if (value.pan != null) pan.pan.value = clamp(number(value.pan, .5) * 2 - 1, -1, 1);
    else if (mode === 2) move(pan.pan, t, voice.end - t, (x) => amount('pan') * Math.sin((beat + x / spb) * Math.PI / 2));
    else pan.pan.value = amount('pan') * (mode ? 1 : -1);
    node = node.connect(pan);
  }
  const send = setting('echo') ** 2;
  // Sends return into the channel gain, which already applies track volume and mute/solo.
  const echo = value.delay ?? (amount('echo') ? .2 + amount('echo') * .7 : send * .4);
  if (echo > 0) {
    const delay = [.25, .5, .75, 1, 2][echoTimeIndex(extra('echo'))]! * spb;
    sends.echo(node, echo, number(value.delaytime, delay), number(value.delayfeedback, amount('echo') ? .42 : .3));
  }
  const room = value.room ?? (amount('hall') ? .8 * amount('hall') : send * .4);
  if (room > 0) sends.room(node, room, choiceIndex(clamp(number(value.roomsize, extra('hall'))), 3));
  return node;
}
