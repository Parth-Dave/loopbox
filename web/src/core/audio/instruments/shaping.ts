/* Pieces shared by the note instruments (Lead, Chords, Bass, Piano, Guitar): the sound
   editor's sections, the note shape, the parts of a sound applied while playing (note
   length, octave, wobble), the oscillator with its harmonics and stacked copies, and
   envelope curves. */
import { levelsOf, partialsFor } from './harmonics';
import { band, CURVES, expo, lerp, settingOf } from './params';
import type { AudioNodeLike, InstrumentDef, SoundSection, SoundSettings, ToneLib, WaveId } from './types';

/** Envelope curves for the Curve setting. "usual" leaves Tone.js's own curves alone. */
export function curveOptions(v: number): Record<string, string> {
  const c = band(CURVES, v);
  if (c === 'straight') return { attackCurve: 'linear', decayCurve: 'linear', releaseCurve: 'linear' };
  if (c === 'bent') return { attackCurve: 'exponential', decayCurve: 'exponential', releaseCurve: 'exponential' };
  return {};
}

/** Fade in, Fall, Hold and Ring out, in seconds and level: the note shape of Lead, Chords, Piano and Guitar. */
export interface NoteEnvelope {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}

export function noteEnvelope(def: InstrumentDef, p: SoundSettings): NoteEnvelope {
  const v = (k: string): number => settingOf(def, p, k);
  return {
    attack: expo(0.003, 1.2, v('attack')),
    decay: expo(0.0625, 1, v('fall')),
    sustain: lerp(0, 0.9, v('hold')),
    release: expo(0.05, 2.5, v('release')),
  };
}

/** Note length, octave and wobble: the parts of a sound applied while playing, shared with Bass. */
export interface PlayShape {
  /** Multiplies the instrument's usual note length. Exactly 1 by default. */
  gate: number;
  /** Semitones added to every note. */
  shift: number;
  wobble: { depth: number; rate: number; delay: number } | null;
}

export function playShape(def: InstrumentDef, p: SoundSettings): PlayShape {
  const v = (k: string): number => settingOf(def, p, k);
  const w = v('wobble');
  return {
    gate: expo(0.25, 4, v('gate')),
    shift: 12 * Math.round(lerp(-2, 2, v('octave'))),
    wobble: w > 0.001 ? { depth: w * 0.5, rate: expo(1.25, 20, v('wobbleRate')), delay: lerp(0, 0.8, v('wobbleDelay')) } : null,
  };
}

/** Tone.js oscillator options for a wave, with Width's stacked copies. Shared with Bass. */
export function oscillatorOptions(def: InstrumentDef, p: SoundSettings, wave: WaveId): Record<string, unknown> {
  const v = (k: string): number => settingOf(def, p, k);
  const width = v('width');
  const fat = width > 0.05;
  const partials = partialsFor(p);
  const base = partials ? 'custom' : wave;
  const o: Record<string, unknown> = fat ? { type: 'fat' + base, count: Math.round(lerp(1, 5, v('copies'))), spread: width * 50 } : { type: base };
  if (partials) o.partials = partials;
  return o;
}

/** Loudness of a custom wave: the more energy in its harmonics, the quieter, so waves sit at a similar level. */
export function customTrim(p: SoundSettings): number {
  const energy = levelsOf(p).reduce((s, a) => s + a * a, 0);
  return -Math.min(5, 10 * Math.log10(Math.max(1, energy)));
}

/** Wraps a synth's output in a vibrato for Wobble. Built only when Wobble is up, so a still sound has nothing extra. */
export function wobbler(T: ToneLib, shape: PlayShape, out: AudioNodeLike): { input: AudioNodeLike; vib: import('tone').Vibrato | null } {
  if (!shape.wobble) return { input: out, vib: null };
  const vib = new T.Vibrato({ frequency: shape.wobble.rate, depth: shape.wobble.depth }).connect(out);
  return { input: vib, vib };
}

/** Wobble delay: each note starts straight and the wobble fades in. */
export function startWobble(vib: import('tone').Vibrato | null, shape: PlayShape, t: number): void {
  if (!vib || !shape.wobble) return;
  vib.depth.cancelScheduledValues(t);
  vib.depth.setValueAtTime(0, t);
  vib.depth.linearRampToValueAtTime(shape.wobble.depth, t + Math.max(0.005, shape.wobble.delay));
}

export function gateOf(T: ToneLib, gate: string | number, shape: PlayShape, exact = false): string | number {
  return exact || Math.abs(shape.gate - 1) < 1e-6 ? gate : T.Time(gate).toSeconds() * shape.gate;
}

export const SYNTH_SECTIONS: SoundSection[] = [
  { id: 'wave', label: 'Wave', about: 'What makes the sound: a stack of harmonics' },
  { id: 'shape', label: 'Note shape', about: 'How each note starts, falls, holds and rings out' },
  { id: 'tone', label: 'Tone', about: 'Which part of the sound gets through the filter' },
  { id: 'motion', label: 'Motion', about: 'Movement in the pitch while a note plays' },
  { id: 'space', label: 'Space', about: 'How much of the sound goes to the song’s echo and room' },
];
