/* Bass: one note at a time. Ported from the classic app's js/instruments.js; every number that
   used to be fixed is now a setting whose default gives that number. */
import { hz } from '../../theory';
import { expo, lerp, settingOf, unexpo } from './params';
import { defineInstrument } from './registry';
import { customTrim, curveOptions, gateOf, oscillatorOptions, playShape, startWobble, SYNTH_SECTIONS, wobbler, type PlayShape } from './shaping';
import type { NoteInstrument, SoundSettings } from './types';

export interface BassPlan {
  options: Record<string, any>;
  volume: number;
  play: PlayShape;
}

export function bassPlan(p: SoundSettings): BassPlan {
  const v = (k: string): number => settingOf(bass, p, k);
  const wave = p.wave ?? 'sine';
  const wah = v('wah');
  const reach = expo(0.25, 4, v('wahReach'));
  const options: Record<string, any> = {
    oscillator: oscillatorOptions(bass, p, wave === 'bell' ? 'sine' : wave),
    envelope: {
      attack: expo(0.003, 1.2, v('attack')), decay: expo(0.05, 0.8, v('fall')),
      sustain: lerp(0.05, 0.9, v('hold')), release: expo(0.04, 0.8, v('release')),
      ...curveOptions(v('curve')),
    },
    filter: { Q: lerp(0.5, 9, v('edge')), type: 'lowpass', rolloff: -24 },
    filterEnvelope: {
      attack: 0.004, decay: expo(0.04, 0.64, v('wahSpeed')), sustain: lerp(0.6, 0.1, wah), release: 0.2,
      baseFrequency: lerp(260, 80, wah), octaves: lerp(0.5, 5, wah) * reach,
    },
  };
  const glide = lerp(0, 0.3, v('glide'));
  if (glide > 0.0005) options.portamento = glide;
  const tune = Math.round(lerp(-50, 50, v('tune')));
  if (tune) options.detune = tune;
  const volume = wave === 'custom' ? -2 + customTrim(p) * 1.4 : wave === 'sine' ? -2 : wave === 'triangle' ? -4 : -9;
  return { options, volume, play: playShape(bass, p) };
}

export const bass = defineInstrument<NoteInstrument>({
  id: 'bass', label: 'Bass', kind: 'notes', mono: true, base: 36, gate: '16n', ink: 'rose',
  waves: ['sine', 'triangle', 'square', 'sawtooth', 'custom'],
  sections: SYNTH_SECTIONS,
  params: [],
  controls: [
    { key: 'harmonics', section: 'wave', depth: 'main', default: 1 },
    { key: 'falloff', section: 'wave', depth: 'main', default: 1 / 3 },
    { key: 'even', section: 'wave', depth: 'main', default: 1 },
    { key: 'width', section: 'wave', depth: 'main', default: 0 },
    { key: 'octave', section: 'wave', depth: 'main', default: 0.5 },
    { key: 'copies', section: 'wave', depth: 'fine', default: 0.5 },
    { key: 'tune', section: 'wave', depth: 'fine', default: 0.5 },
    { key: 'attack', section: 'shape', depth: 'main', default: unexpo(0.003, 1.2, 0.004) },
    { key: 'fall', section: 'shape', depth: 'main', default: 0.5 },
    { key: 'hold', section: 'shape', depth: 'main', default: 0 },
    { key: 'release', section: 'shape', depth: 'main', default: 0 },
    { key: 'gate', section: 'shape', depth: 'fine', default: 0.5 },
    { key: 'curve', section: 'shape', depth: 'fine', default: 0.5 },
    { key: 'bright', section: 'tone', depth: 'main', default: 0 },
    { key: 'edge', section: 'tone', depth: 'main', default: 0 },
    { key: 'wah', section: 'tone', depth: 'main', default: 0 },
    { key: 'slope', section: 'tone', depth: 'fine', default: 1 / 6 },
    { key: 'wahReach', section: 'tone', depth: 'fine', default: 0.5 },
    { key: 'wahSpeed', section: 'tone', depth: 'fine', default: 0.5 },
    { key: 'wobble', section: 'motion', depth: 'main', default: 0 },
    { key: 'wobbleRate', section: 'motion', depth: 'main', default: 0.5 },
    { key: 'glide', section: 'motion', depth: 'main', default: 0 },
    { key: 'wobbleDelay', section: 'motion', depth: 'fine', default: 0.25 },
    { key: 'echo', section: 'space', depth: 'main', default: 0 },
  ],
  punch: {
    help: 'How much each note squelches: the Wah sweep at the start of every note.',
    get: (p) => (typeof p.wah === 'number' ? p.wah : 0),
    set: (_p, v) => ({ wah: v }),
  },
  presets: {
    'Sub': { wave: 'sine', wah: 0.2, edge: 0.1, hold: 0.85, release: 0.3, bright: 0.6, echo: 0 },
    'Acid': { wave: 'sawtooth', wah: 0.85, edge: 0.8, hold: 0.5, release: 0.2, bright: 0.8, echo: 0.1 },
    'Rubber': { wave: 'square', wah: 0.55, edge: 0.25, hold: 0.1, release: 0.15, bright: 0.7, echo: 0 },
    'Deep': { wave: 'triangle', wah: 0.28, edge: 0.15, hold: 0.73, release: 0.19, bright: 0.55, gate: 0.56, echo: 0.04 },
    'Chip': { wave: 'triangle', wah: 0.05, edge: 0.06, hold: 0.7, release: 0.04, bright: 0.82, echo: 0 },
    '808': { wave: 'sine', attack: 0.09, fall: 0.48, hold: 0.93, release: 0.32, bright: 0.57, glide: 0.66, wah: 0.05, echo: 0 },
    'Pulse': { wave: 'sawtooth', wah: 0.35, edge: 0.25, fall: 0.35, hold: 0.45, release: 0.1, bright: 0.62, gate: 0.45, echo: 0 },
    'Squelch': { wave: 'sawtooth', wah: 0.85, edge: 0.86, hold: 0.45, release: 0.18, bright: 0.78, glide: 0.64, echo: 0.08 },
  },
  presetTags: { Deep: 'House', Chip: '8-bit adventure', '808': 'Trap', Pulse: 'Synthwave', Squelch: 'Techno' },
  build(T, p, out) {
    let plan = bassPlan(p);
    const { input, vib } = wobbler(T, plan.play, out);
    const s = new T.MonoSynth(plan.options).connect(input);
    s.volume.value = plan.volume;
    let pending: number | null = null;
    let preview = 0;
    return {
      play(what, t, gate, velocity, articulation) {
        if (typeof what === 'string' || !what.length) return;
        preview++;
        const pitch = hz(what[0]! + plan.play.shift);
        const held = T.Time(gateOf(T, gate ?? '16n', plan.play, articulation?.exact)).toSeconds();
        const slide = articulation?.slide && pending !== null;
        if (!slide) {
          startWobble(vib, plan.play, t);
          s.triggerAttack(pitch, t, velocity);
        } else s.setNote(pitch, t);
        if (articulation?.dive) s.frequency.exponentialRampToValueAtTime(pitch * 2 ** (-articulation.dive / 12), t + Math.max(0.01, held * 0.9));
        if (articulation?.tie) pending = t + held + Math.min(0.13, 60 / T.getTransport().bpm.value / 4);
        else {
          pending = null;
          s.triggerRelease(t + held);
        }
      },
      hold(what, time) {
        const key = ++preview;
        pending = null;
        startWobble(vib, plan.play, time);
        s.triggerAttack(hz(what[0]! + plan.play.shift), time);
        return (up) => { if (key === preview) s.triggerRelease(up); };
      },
      settle(time) {
        if (pending === null || time < pending) return;
        s.triggerRelease(time);
        pending = null;
      },
      stopHeld(time) {
        if (pending !== null) s.triggerRelease(time);
        pending = null;
      },
      update(next) {
        const nextPlan = bassPlan(next);
        if (!nextPlan.play.wobble !== !plan.play.wobble) return false;
        // Glide cannot be switched off with set(); give it a value of 0 instead.
        s.set({ portamento: 0, ...nextPlan.options });
        s.volume.rampTo(nextPlan.volume, 0.05);
        if (vib && nextPlan.play.wobble) {
          vib.frequency.rampTo(nextPlan.play.wobble.rate, 0.05);
          vib.depth.rampTo(nextPlan.play.wobble.depth, 0.05);
        }
        plan = nextPlan;
        return true;
      },
      dispose() {
        s.dispose();
        vib?.dispose();
      },
    };
  },
});
