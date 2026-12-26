/* The string models behind Piano and Guitar (strings.ts), as pure signal math: every note is
   calculated here into a buffer, with no recording, fetched sample or worklet (DEC-024).
   Keeping it apart from Tone.js lets tests measure its tuning and decay. */
import { hz } from '../../theory';
import { expo, lerp, settingOf } from './params';
import { noteEnvelope, playShape, type PlayShape } from './shaping';
import type { InstrumentDef, SoundSettings } from './types';

/** Everything a string note is made from, as plain data. */
export interface StringPlan {
  /** Fade in, Fall and Ring out in seconds; Hold as a level. */
  attack: number;
  fall: number;
  hold: number;
  release: number;
  hardness: number;
  damping: number;
  pick: number;
  /** Seconds between the notes of a chord, low to high. */
  strum: number;
  /** Cents. */
  tune: number;
  play: PlayShape;
}

/** One string model: adds a note at `frequency` into `out`, before the note shape is applied. */
export type StringModel = (out: Float32Array, rate: number, frequency: number, plan: StringPlan, velocity: number) => void;

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

export function stringPlan(def: InstrumentDef, p: SoundSettings): StringPlan {
  const v = (k: string): number => settingOf(def, p, k);
  const env = noteEnvelope(def, p);
  return {
    attack: env.attack, fall: env.decay, hold: env.sustain, release: env.release,
    hardness: v('hardness'), damping: v('damping'), pick: v('pick'),
    // Only an instrument with a Strum setting spreads its chords (Guitar).
    strum: def.controls.some((c) => c.key === 'strum') ? 0.03 * v('strum') : 0,
    tune: lerp(-50, 50, v('tune')),
    play: playShape(def, p),
  };
}

/** Fundamental stays tuned while upper modes stretch very slightly. This is a
 * small modal approximation, not a full hammer/soundboard physical simulation. */
export function pianoModes(frequency: number, rate: number, hardness: number, velocity: number) {
  const stiffness = .000025 * Math.pow(frequency / 261.6256, .65);
  const modes: { frequency: number; amplitude: number; decay: number }[] = [];
  for (let n = 1; n <= 12; n++) {
    const f = frequency * n * Math.sqrt((1 + stiffness * n * n) / (1 + stiffness));
    if (f >= rate * .45) break;
    const amplitude = Math.pow(n, -(2.4 - .9 * hardness - .35 * velocity));
    modes.push({ frequency: f, amplitude, decay: 1 / (1 + .14 * Math.pow(n - 1, 1.35)) });
  }
  return modes;
}

/** Piano: up to twelve decaying string modes and a short hammer contact. */
export const pianoWave: StringModel = (out, rate, frequency, plan, velocity) => {
  const modes = pianoModes(frequency, rate, plan.hardness, velocity);
  const lifetime = expo(6, 1.2, plan.damping) * clamp(Math.sqrt(220 / frequency), .45, 2);
  for (const mode of modes) {
    // A damped second-order oscillator avoids a sine evaluation per sample.
    const decay = Math.exp(-1 / (rate * lifetime * mode.decay));
    const angle = 2 * Math.PI * mode.frequency / rate;
    const coefficient = 2 * decay * Math.cos(angle);
    const decaySquared = decay * decay;
    let before = 0, current = Math.sin(angle) * mode.amplitude;
    for (let i = 0; i < out.length; i++) {
      out[i]! += current;
      const next = coefficient * current - decaySquared * before;
      before = current; current = next;
    }
  }
  // A quiet, very short unpitched hammer contact; all excitation is generated.
  let random = 0x6d2b79f5;
  for (let i = 0; i < Math.min(out.length, rate * .014); i++) {
    random ^= random << 13; random ^= random >>> 17; random ^= random << 5;
    out[i]! += ((random >>> 0) / 0x80000000 - 1) * .09 * (.2 + plan.hardness * velocity)
      * Math.exp(-i / (rate * .0025));
  }
};

/** Guitar: a plucked string, as a fractional-delay Karplus–Strong loop. */
export const guitarWave: StringModel = (out, rate, frequency, plan, velocity) => {
  // Compensate the two-tap damping filter's phase delay instead of rounding
  // every string to an integer sample period.
  const blend = lerp(.08, .49, plan.damping);
  const delay = rate / frequency - blend;
  const size = Math.ceil(delay) + 2;
  const line = new Float64Array(size);
  const noise = new Float64Array(size);
  let random = 0x9e3779b9;
  for (let i = 0; i < size; i++) {
    random ^= random << 13; random ^= random >>> 17; random ^= random << 5;
    noise[i] = (random >>> 0) / 0x80000000 - 1;
  }
  // Moving the picking point changes which string modes are excited.
  const position = lerp(.12, .46, plan.pick);
  const pickOffset = Math.max(1, Math.round(size * position));
  const edge = .1 + .8 * plan.hardness * (.4 + .6 * velocity);
  for (let i = 0; i < size; i++) {
    const at = i / size;
    const displacement = at < position ? at / position : (1 - at) / (1 - position);
    line[i] = edge * (noise[i]! - noise[(i + pickOffset) % size]!) + (1 - edge) * (2 * displacement - 1);
  }
  const mean = line.reduce((a, b) => a + b, 0) / size;
  for (let i = 0; i < size; i++) line[i]! -= mean;
  const lifetime = expo(3.8, .6, plan.damping);
  const loss = Math.exp(-1 / (frequency * lifetime));
  let write = 0, previous = 0;
  for (let i = 0; i < out.length; i++) {
    const at = (write - delay + size) % size;
    const first = Math.floor(at), fraction = at - first;
    const delayed = line[first]! * (1 - fraction) + line[(first + 1) % size]! * fraction;
    const value = loss * ((1 - blend) * delayed + blend * previous);
    previous = delayed; line[write] = value; write = (write + 1) % size;
    out[i] = value;
  }
};

/** One note: the model's string at this pitch, with the sound's note shape. `held` is the note's
 * length in seconds, Note length already applied. Lengths are bounded for phone memory, and the
 * last 10 ms fade to silence, however long the note. */
export function stringWave(model: StringModel, plan: StringPlan, midi: number, rate: number, held: number, velocity = 1): Float32Array {
  const frequency = hz(clamp(midi + plan.play.shift, 21, 108) + plan.tune / 100);
  const length = clamp(held, .015, 16);
  const samples = Math.ceil(Math.min(20, length + plan.release + .02) * rate);
  const out = new Float32Array(samples);
  model(out, rate, frequency, plan, clamp(velocity, 0, 1));
  let peak = 0;
  for (const sample of out) peak = Math.max(peak, Math.abs(sample));
  // Equal peak headroom, keeping the model's own decay.
  const gain = .28 / Math.max(peak, 1e-6);
  const attackEnd = plan.attack, decayEnd = attackEnd + plan.fall;
  const levelAt = (at: number): number => at < attackEnd ? at / attackEnd
    : at < decayEnd ? 1 + (plan.hold - 1) * (at - attackEnd) / plan.fall : plan.hold;
  const releaseLevel = levelAt(length);
  for (let i = 0; i < samples; i++) {
    const at = i / rate;
    const envelope = at < length ? levelAt(at) : releaseLevel * Math.exp(-7 * (at - length) / plan.release);
    const endFade = Math.min(1, (samples - 1 - i) / (rate * .01));
    out[i]! *= gain * envelope * Math.max(0, endFade);
  }
  return out;
}
