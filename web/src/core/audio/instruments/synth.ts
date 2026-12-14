/* Lead and Chords share one synth builder. Ported from the classic app's js/instruments.js;
   every number that used to be fixed is now a setting whose default gives that
   number, so the built-in sounds are unchanged (tests/unit/instruments.test.ts). */
import { hz } from '../../theory';
import { expo, lerp, settingOf, unexpo } from './params';
import { defineInstrument } from './registry';
import { curveOptions, customTrim, gateOf, noteEnvelope, oscillatorOptions, playShape, startWobble, SYNTH_SECTIONS, wobbler, type PlayShape } from './shaping';
import type { AudioNodeLike, Control, InstrumentDef, NoteInstrument, SoundSettings, ToneLib, Voice, WaveId } from './types';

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

export function synthBuilder(def: InstrumentDef, T: ToneLib, p: SoundSettings, out: AudioNodeLike, trim: number): Voice {
  let plan = synthPlan(def, p, trim);
  const { input, vib } = wobbler(T, plan.play, out);
  const s: import('tone').PolySynth<any> = plan.fm ? new T.PolySynth(T.FMSynth, plan.options) : new T.PolySynth(T.Synth, plan.options as any);
  s.volume.value = plan.volume;
  s.connect(input);
  const bends: { voice: import('tone').Synth | import('tone').FMSynth; freeAt: number }[] = [];
  return {
    play(what, t, gate, velocity, articulation) {
      if (typeof what === 'string' || !what.length) return;
      startWobble(vib, plan.play, t);
      const pitches = what.map((n) => hz(n + plan.play.shift));
      const duration = gateOf(T, gate ?? '8n', plan.play, articulation?.exact);
      if (!articulation?.dive) {
        s.triggerAttackRelease(pitches, duration, t, velocity);
        return;
      }
      const held = T.Time(duration).toSeconds();
      for (const pitch of pitches) {
        let slot = bends.find((b) => b.freeAt <= t);
        if (!slot && bends.length < 12) {
          const voice = plan.fm ? new T.FMSynth(plan.options) : new T.Synth(plan.options);
          voice.volume.value = plan.volume;
          voice.connect(input);
          slot = { voice, freeAt: 0 };
          bends.push(slot);
        }
        slot ??= bends.reduce((first, item) => item.freeAt < first.freeAt ? item : first);
        const { voice } = slot;
        if (slot.freeAt > t) voice.frequency.cancelScheduledValues(t);
        voice.triggerAttackRelease(pitch, held, t, velocity);
        voice.frequency.exponentialRampToValueAtTime(pitch * 2 ** (-articulation.dive / 12), t + Math.max(0.01, held * 0.9));
        slot.freeAt = t + held + T.Time(voice.envelope.release).toSeconds();
      }
    },
    hold(what, time) {
      const pitches = what.map((n) => hz(n + plan.play.shift));
      startWobble(vib, plan.play, time);
      s.triggerAttack(pitches, time);
      return (up) => s.triggerRelease(pitches, up);
    },
    update(next) {
      const nextPlan = synthPlan(def, next, trim);
      // Bell is a different kind of synth, and Wobble adds a node: those need a new voice.
      if (nextPlan.fm !== plan.fm || !nextPlan.play.wobble !== !plan.play.wobble) return false;
      s.set(nextPlan.options);
      s.volume.rampTo(nextPlan.volume, 0.05);
      for (const { voice } of bends) {
        voice.set(nextPlan.options);
        voice.volume.rampTo(nextPlan.volume, 0.05);
      }
      if (vib && nextPlan.play.wobble) {
        vib.frequency.rampTo(nextPlan.play.wobble.rate, 0.05);
        vib.depth.rampTo(nextPlan.play.wobble.depth, 0.05);
      }
      plan = nextPlan;
      return true;
    },
    dispose() {
      s.releaseAll();
      s.dispose();
      for (const { voice } of bends) voice.dispose();
      vib?.dispose();
    },
  };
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
  build: (T, p, out): Voice => synthBuilder(lead, T, p, out, 0),
});

export const pad: NoteInstrument = defineInstrument<NoteInstrument>({
  id: 'pad', label: 'Chords', kind: 'notes', base: 48, gate: '4n', ink: 'sage', idea: 'chords',
  waves: SYNTH_WAVES, controls: synthControls(), sections: SYNTH_SECTIONS, punch: SYNTH_PUNCH, params: [],
  presets: {
    'Warm': { wave: 'sawtooth', attack: 0.6, hold: 0.8, release: 0.7, width: 0.6, bright: 0.55, echo: 0.4 },
    'Organ': { wave: 'sine', attack: 0.25, hold: 1, release: 0.4, width: 0.3, bright: 0.7, echo: 0.3 },
    'Stab': { wave: 'square', attack: 0, hold: 0.05, release: 0.3, width: 0.4, bright: 0.7, echo: 0.45 },
  },
  build: (T, p, out): Voice => synthBuilder(pad, T, p, out, -3),
});
