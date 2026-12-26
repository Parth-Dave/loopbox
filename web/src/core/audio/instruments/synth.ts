/* Lead and Chords share one synth plan. Ported from the classic app's js/instruments.js;
   every number that used to be fixed is now a setting whose default gives that
   number, so the built-in sounds are unchanged (tests/unit/instruments.test.ts). */
import { expo, lerp, settingOf, unexpo } from './params';
import { defineInstrument } from './registry';
import { curveOptions, customTrim, noteEnvelope, oscillatorOptions, playShape, SYNTH_SECTIONS, type PlayShape } from './shaping';
import type { Control, InstrumentDef, NoteInstrument, SoundSettings, WaveId } from './types';

export interface SynthPlan {
  fm: boolean;
  options: Record<string, any>;
  volume: number;
  play: PlayShape;
}

/** Everything the synth is built from, as plain data. `trim` is a volume offset in dB so chords sit under the lead. */
export function synthPlan(def: InstrumentDef, p: SoundSettings, trim: number): SynthPlan {
  const v = (k: string): number => settingOf(def, p, k);
  const wave = p.wave ?? 'sawtooth';
  const shape = noteEnvelope(def, p);
  const decay = shape.decay;
  const env: Record<string, unknown> = { ...shape, ...curveOptions(v('curve')) };
  const tune = Math.round(lerp(-50, 50, v('tune')));
  if (wave === 'bell') {
    const options: Record<string, any> = {
      harmonicity: expo(3.01 / 4, 3.01 * 4, v('ratio')),
      modulationIndex: expo(2.25, 36, v('depth')),
      envelope: { ...env, decay: decay * 2.8, sustain: (env.sustain as number) * 0.5 },
      modulationEnvelope: { attack: 0.001, decay: expo(0.075, 1.2, v('metal')), sustain: 0, release: 0.3 },
    };
    if (tune) options.detune = tune;
    return { fm: true, options, volume: -12 + trim, play: playShape(def, p) };
  }
  const options: Record<string, any> = { oscillator: oscillatorOptions(def, p, wave), envelope: env };
  if (tune) options.detune = tune;
  const level = wave === 'custom' ? -11 + customTrim(p) : wave === 'sine' || wave === 'triangle' ? -11 : -16;
  return { fm: false, options, volume: level + trim, play: playShape(def, p) };
}

const SYNTH_WAVES: WaveId[] = ['sine', 'triangle', 'square', 'sawtooth', 'bell', 'custom'];
const notBell = (p: SoundSettings): boolean => p.wave !== 'bell';
const isBell = (p: SoundSettings): boolean => p.wave === 'bell';

/* The settings that existed before keep their old missing-value of 0; the new ones default to the old fixed numbers. */
function synthControls(): Control[] {
  return [
    { key: 'harmonics', section: 'wave', depth: 'main', default: 1, when: notBell },
    { key: 'falloff', section: 'wave', depth: 'main', default: 1 / 3, when: notBell },
    { key: 'even', section: 'wave', depth: 'main', default: 1, when: notBell },
    { key: 'width', section: 'wave', depth: 'main', default: 0, when: notBell },
    { key: 'octave', section: 'wave', depth: 'main', default: 0.5 },
    { key: 'ratio', section: 'wave', depth: 'main', default: 0.5, when: isBell },
    { key: 'depth', section: 'wave', depth: 'main', default: 0.5, when: isBell },
    { key: 'copies', section: 'wave', depth: 'fine', default: 0.5, when: notBell },
    { key: 'tune', section: 'wave', depth: 'fine', default: 0.5 },
    { key: 'metal', section: 'wave', depth: 'fine', default: 0.5, when: isBell },
    { key: 'attack', section: 'shape', depth: 'main', default: 0 },
    { key: 'fall', section: 'shape', depth: 'main', default: 0.5 },
    { key: 'hold', section: 'shape', depth: 'main', default: 0 },
    { key: 'release', section: 'shape', depth: 'main', default: 0 },
    { key: 'gate', section: 'shape', depth: 'fine', default: 0.5 },
    { key: 'curve', section: 'shape', depth: 'fine', default: 0.5 },
    { key: 'bright', section: 'tone', depth: 'main', default: 0 },
    { key: 'peak', section: 'tone', depth: 'main', default: unexpo(1 / 12, 12, 1) },
    { key: 'slope', section: 'tone', depth: 'fine', default: 1 / 6 },
    { key: 'wobble', section: 'motion', depth: 'main', default: 0 },
    { key: 'wobbleRate', section: 'motion', depth: 'main', default: 0.5 },
    { key: 'wobbleDelay', section: 'motion', depth: 'fine', default: 0.25 },
    { key: 'echo', section: 'space', depth: 'main', default: 0 },
  ];
}

const SYNTH_PUNCH = {
  help: 'How hard each note starts. Turning it up shortens Fade in; turning it down lets notes swell in.',
  get: (p: SoundSettings): number => 1 - (typeof p.attack === 'number' ? p.attack : 0),
  set: (_p: SoundSettings, v: number): Partial<SoundSettings> => ({ attack: Math.round((1 - v) * 1000) / 1000 }),
};

export const lead: NoteInstrument = defineInstrument<NoteInstrument>({
  id: 'lead', label: 'Lead', kind: 'notes', base: 60, gate: '8n', ink: 'marigold',
  waves: SYNTH_WAVES, controls: synthControls(), sections: SYNTH_SECTIONS, punch: SYNTH_PUNCH, params: [],
  presets: {
    'Saw': { wave: 'sawtooth', attack: 0.05, hold: 0.45, release: 0.35, width: 0.45, bright: 0.8, echo: 0.35 },
    'Square': { wave: 'square', attack: 0.03, hold: 0.35, release: 0.25, width: 0, bright: 0.75, echo: 0.3 },
    'Bell': { wave: 'bell', attack: 0, hold: 0, release: 0.55, width: 0, bright: 0.9, echo: 0.45 },
    'Glass': { wave: 'triangle', attack: 0.15, hold: 0.25, release: 0.6, width: 0.2, bright: 0.85, echo: 0.5 },
    'Supersaw': { wave: 'sawtooth', attack: 0.04, hold: 0.56, release: 0.35, width: 0.75, copies: 1, bright: 0.78, echo: 0.23 },
    'Retro': { wave: 'square', attack: 0.12, hold: 0.47, release: 0.42, width: 0.32, copies: 0.55, bright: 0.66, wobble: 0.12, echo: 0.24 },
    'Chip': { wave: 'square', attack: 0, hold: 0.86, release: 0.04, width: 0, octave: 0.75, bright: 0.78, gate: 0.37, echo: 0 },
  },
  presetTags: { Supersaw: 'EDM', Retro: 'Synthwave', Chip: '8-bit adventure' },
});

export const pad: NoteInstrument = defineInstrument<NoteInstrument>({
  id: 'pad', label: 'Chords', kind: 'notes', base: 48, gate: '4n', ink: 'sage', idea: 'chords',
  waves: SYNTH_WAVES, controls: synthControls(), sections: SYNTH_SECTIONS, punch: SYNTH_PUNCH, params: [],
  presets: {
    'Warm': { wave: 'sawtooth', attack: 0.6, hold: 0.8, release: 0.7, width: 0.6, bright: 0.55, echo: 0.4 },
    'Organ': { wave: 'sine', attack: 0.25, hold: 1, release: 0.4, width: 0.3, bright: 0.7, echo: 0.3 },
    'Stab': { wave: 'square', attack: 0, hold: 0.05, release: 0.3, width: 0.4, bright: 0.7, echo: 0.45 },
  },
});
