/* Drum kit. Ported from the classic app's js/instruments.js; every number that used to be
   fixed is now a setting whose default gives that number, so the built-in kits
   are unchanged. The sound editor shows one section per drum.
   The kit has seven more drums than the classic five (docs/redesign/12, DEC-025): toms, rim,
   crash, ride and shaker. A track shows them only once it adds their rows, and their audio
   is made the first time one is played. */
import { band, bandValue, drumGain, expo, lerp, NOISES, settingOf, unexpo } from './params';
import { defineInstrument } from './registry';
import type { DrumInstrument, SoundSettings } from './types';

const env = (d: number) => ({ attack: 0.001, decay: d, sustain: 0, release: 0.02 });

/** Everything the kit is built from, as plain data. */
export function kitPlan(p: SoundSettings) {
  const v = (k: string): number => settingOf(drums, p, k);
  const punch = expo(0.5, 2, v('kickPunch'));
  const hatVol = drumGain(v('hatVol'));
  return {
    kickHz: expo(32, 65, v('kickPitch')),
    kick: {
      pitchDecay: expo(0.0125, 0.2, v('kickDrop')) / punch,
      octaves: lerp(1.5, 10.5, v('kickDepth')) * punch,
      oscillator: { type: 'sine' as const },
      envelope: { attack: 0.001, decay: expo(0.15, 0.9, v('kickLen')), sustain: 0, release: 0.05 },
      volume: drumGain(v('kickVol')),
    },
    snareFilter: expo(300, 4800, v('snareTone')),
    snare: { noise: { type: band(NOISES, v('noise')) }, envelope: env(expo(0.08, 0.4, v('snareLen'))), volume: -6 + drumGain(v('snareVol')) },
    bodyNote: 43 + Math.round(lerp(-12, 12, v('bodyPitch'))),
    body: {
      pitchDecay: 0.02, octaves: 2,
      envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.02 },
      volume: -10 + drumGain(v('bodyAmt')) + drumGain(v('snareVol')),
    },
    hatFilter: expo(3750, 15000, v('hatTone')),
    hat: { noise: { type: 'white' as const }, envelope: env(expo(0.02, 0.14, v('hatLen'))), volume: -12 + hatVol },
    ohat: { noise: { type: 'white' as const }, envelope: env(expo(0.12, 0.6, v('ohatLen'))), volume: -14 + hatVol },
    clapFilter: { frequency: expo(350, 5600, v('clapTone')), Q: expo(0.3, 4.8, v('clapSharp')) },
    clap: {
      noise: { type: 'pink' as const },
      envelope: { attack: 0.004, decay: expo(0.1, 0.35, v('clapLen')), sustain: 0, release: 0.02 },
      volume: -2 + drumGain(v('clapVol')),
    },
  };
}

/** The seven drums added after the classic five, as plain data. Kept apart from kitPlan,
    which must stay equal to the classic kit. */
export function extraPlan(p: SoundSettings) {
  const v = (k: string): number => settingOf(drums, p, k);
  const low = expo(70, 150, v('tomPitch'));
  const tomEnv = { attack: 0.001, decay: expo(0.15, 0.9, v('tomLen')), sustain: 0, release: 0.05 };
  const tomVol = -4 + drumGain(v('tomVol'));
  const tom = (at: number) => ({ hz: at, synth: { pitchDecay: 0.04, octaves: 2.5, oscillator: { type: 'sine' as const }, envelope: tomEnv, volume: tomVol } });
  const cymbalVol = drumGain(v('cymbalVol'));
  const resonance = expo(2500, 9000, v('cymbalTone'));
  return {
    tomlo: tom(low),
    tommid: tom((low * 4) / 3),
    tomhi: tom((low * 16) / 9),
    rimFilter: { frequency: expo(900, 3600, v('rimTone')), Q: 6 },
    rim: { noise: { type: 'white' as const }, envelope: { attack: 0.001, decay: 0.035, sustain: 0, release: 0.01 }, volume: 4 + drumGain(v('rimVol')) },
    crash: {
      hz: 300,
      synth: { harmonicity: 5.1, modulationIndex: 32, octaves: 1.5, resonance, envelope: { attack: 0.001, decay: expo(0.6, 3, v('crashLen')), release: 0.4 }, volume: -16 + cymbalVol },
    },
    ride: {
      hz: 420,
      synth: { harmonicity: 3.1, modulationIndex: 16, octaves: 1, resonance: resonance * 1.2, envelope: { attack: 0.001, decay: expo(0.25, 1.6, v('rideLen')), release: 0.2 }, volume: -20 + cymbalVol },
    },
    shakerFilter: 6000,
    shaker: { noise: { type: 'white' as const }, envelope: { attack: 0.012, decay: expo(0.03, 0.16, v('shakerLen')), sustain: 0, release: 0.02 }, volume: -14 + drumGain(v('shakerVol')) },
  };
}

/** drumGain(0.75) is 0 dB: each drum's usual level. */
const LOUD = 0.75;

const ROW = {
  crash: { id: 'crash', label: 'Crash', help: 'Crash: a long, bright splash that marks the start of a new part.' },
  ride: { id: 'ride', label: 'Ride', help: 'Ride: a ringing ping that keeps time, like a looser hi-hat.' },
  ohat: { id: 'ohat', label: 'Open', help: 'Open hi-hat: a longer, washier hat. It works well just before a main beat.' },
  hat: { id: 'hat', label: 'Hat', help: 'Hi-hat: a short tick that keeps time between the main beats.' },
  shaker: { id: 'shaker', label: 'Shaker', help: 'Shaker: a soft rattle that fills the gaps between the hats.' },
  clap: { id: 'clap', label: 'Clap', help: 'Clap: does the same job as a snare, with a looser sound.' },
  rim: { id: 'rim', label: 'Rim', help: 'Rim: a dry click on the edge of the snare, for quiet parts.' },
  snare: { id: 'snare', label: 'Snare', help: 'Snare: the sharp crack. It usually lands on beats 2 and 4.' },
  tomhi: { id: 'tomhi', label: 'High tom', help: 'High tom: the highest drum of a fill.' },
  tommid: { id: 'tommid', label: 'Mid tom', help: 'Mid tom: the middle drum of a fill.' },
  tomlo: { id: 'tomlo', label: 'Low tom', help: 'Low tom: a deep drum, often the last hit of a fill.' },
  kick: { id: 'kick', label: 'Kick', help: 'Kick: the low thump. It usually marks the main beats.' },
};

export const drums = defineInstrument<DrumInstrument>({
  id: 'drums', label: 'Drums', kind: 'drum', ink: 'cobalt',
  rows: [ROW.ohat, ROW.hat, ROW.clap, ROW.snare, ROW.kick],
  // A standard kit: kick, snare, closed and open hat, three toms, crash and ride, plus the clap the
  // ready-made grooves and new ideas use for the backbeat. Shaker and rim are extras, one "+ Drum row" away.
  start: ['crash', 'ride', 'ohat', 'hat', 'clap', 'snare', 'tomhi', 'tommid', 'tomlo', 'kick'],
  kit: [ROW.crash, ROW.ride, ROW.ohat, ROW.hat, ROW.shaker, ROW.clap, ROW.rim, ROW.snare, ROW.tomhi, ROW.tommid, ROW.tomlo, ROW.kick],
  groups: [
    { label: 'Cymbals and hats', rows: ['crash', 'ride', 'ohat', 'hat', 'shaker'] },
    { label: 'Snare and clap', rows: ['clap', 'rim', 'snare'] },
    { label: 'Toms and kick', rows: ['tomhi', 'tommid', 'tomlo', 'kick'] },
  ],
  sections: [
    { id: 'kick', label: 'Kick', about: 'The low thump: a tone that drops in pitch as it fades', drum: 'kick' },
    { id: 'toms', label: 'Toms', about: 'Three tuned drums for fills, high to low', drum: 'tommid', rows: ['tomhi', 'tommid', 'tomlo'] },
    { id: 'snare', label: 'Snare', about: 'The crack: a burst of noise over a short thump', drum: 'snare' },
    { id: 'rim', label: 'Rim', about: 'A dry click on the edge of the snare', drum: 'rim', rows: ['rim'] },
    { id: 'clap', label: 'Clap', about: 'A slice of noise that does the snare’s job, looser', drum: 'clap' },
    { id: 'hats', label: 'Hats', about: 'Short ticks of airy noise, closed and open', drum: 'hat' },
    { id: 'shaker', label: 'Shaker', about: 'A soft rattle of high noise', drum: 'shaker', rows: ['shaker'] },
    { id: 'cymbals', label: 'Cymbals', about: 'Long metallic rings: the crash and the ride', drum: 'crash', rows: ['crash', 'ride'] },
    { id: 'kit', label: 'Whole kit', about: 'Settings for every drum at once' },
  ],
  params: [],
  /* The settings that existed before keep their old missing-value of 0; the new ones default to the old fixed numbers. */
  controls: [
    { key: 'kickPitch', section: 'kick', depth: 'main', default: 0 },
    { key: 'kickLen', section: 'kick', depth: 'main', default: 0 },
    { key: 'kickPunch', section: 'kick', depth: 'main', default: 0.5 },
    { key: 'kickVol', section: 'kick', depth: 'main', default: LOUD },
    { key: 'kickDrop', section: 'kick', depth: 'fine', default: 0.5 },
    { key: 'kickDepth', section: 'kick', depth: 'fine', default: 0.5 },
    { key: 'snareLen', section: 'snare', depth: 'main', default: 0 },
    { key: 'snareTone', section: 'snare', depth: 'main', default: 0.5 },
    { key: 'snareVol', section: 'snare', depth: 'main', default: LOUD },
    { key: 'bodyPitch', section: 'snare', depth: 'fine', default: 0.5 },
    { key: 'bodyAmt', section: 'snare', depth: 'fine', default: LOUD },
    { key: 'noise', section: 'snare', depth: 'fine', default: bandValue(3, 2) },
    { key: 'clapLen', section: 'clap', depth: 'main', default: 0, follows: 'snareLen' },
    { key: 'clapTone', section: 'clap', depth: 'main', default: 0.5 },
    { key: 'clapVol', section: 'clap', depth: 'main', default: LOUD },
    { key: 'clapSharp', section: 'clap', depth: 'fine', default: 0.5 },
    { key: 'hatLen', section: 'hats', depth: 'main', default: 0 },
    { key: 'ohatLen', section: 'hats', depth: 'main', default: 0, follows: 'hatLen' },
    { key: 'hatTone', section: 'hats', depth: 'main', default: 0.5 },
    { key: 'hatVol', section: 'hats', depth: 'main', default: LOUD },
    { key: 'tomPitch', section: 'toms', depth: 'main', default: 0.5 },
    { key: 'tomLen', section: 'toms', depth: 'main', default: 0.4 },
    { key: 'tomVol', section: 'toms', depth: 'main', default: LOUD },
    { key: 'rimTone', section: 'rim', depth: 'main', default: 0.5 },
    { key: 'rimVol', section: 'rim', depth: 'main', default: LOUD },
    { key: 'shakerLen', section: 'shaker', depth: 'main', default: 0.4 },
    { key: 'shakerVol', section: 'shaker', depth: 'main', default: LOUD },
    { key: 'crashLen', section: 'cymbals', depth: 'main', default: 0.5 },
    { key: 'rideLen', section: 'cymbals', depth: 'main', default: 0.4 },
    { key: 'cymbalTone', section: 'cymbals', depth: 'main', default: 0.5 },
    { key: 'cymbalVol', section: 'cymbals', depth: 'main', default: LOUD },
    { key: 'bright', section: 'kit', depth: 'main', default: 0 },
    { key: 'echo', section: 'kit', depth: 'main', default: 0 },
    { key: 'peak', section: 'kit', depth: 'fine', default: unexpo(1 / 12, 12, 1) },
    { key: 'slope', section: 'kit', depth: 'fine', default: 1 / 6 },
  ],
  punch: {
    help: 'How tight the kit hits: turning it up shortens the kick and the snare together; turning it down lets them ring.',
    get: (p) => 1 - ((typeof p.kickLen === 'number' ? p.kickLen : 0) + (typeof p.snareLen === 'number' ? p.snareLen : 0)) / 2,
    set: (p, v) => {
      const k = typeof p.kickLen === 'number' ? p.kickLen : 0;
      const s = typeof p.snareLen === 'number' ? p.snareLen : 0;
      const delta = v - (1 - (k + s) / 2);
      const clamp = (x: number): number => Math.round(Math.max(0, Math.min(1, x)) * 1000) / 1000;
      return { kickLen: clamp(k - delta), snareLen: clamp(s - delta) };
    },
  },
  presets: {
    'Boom': { kickPitch: 0.1, kickLen: 0.7, snareLen: 0.5, hatLen: 0.4, bright: 1, echo: 0.1 },
    'Tight': { kickPitch: 0.5, kickLen: 0.2, snareLen: 0.2, hatLen: 0.2, bright: 1, echo: 0.05 },
    'Dusty': { kickPitch: 0.3, kickLen: 0.45, snareLen: 0.75, hatLen: 0.6, bright: 0.7, echo: 0.2 },
    'House': { kickPitch: 0.26, kickLen: 0.32, kickPunch: 0.72, clapLen: 0.33, clapTone: 0.56, hatLen: 0.22, ohatLen: 0.52, bright: 0.95, echo: 0.07 },
    'Warehouse': { kickPitch: 0.21, kickLen: 0.49, kickPunch: 0.85, hatLen: 0.24, rideLen: 0.43, cymbalTone: 0.55, bright: 0.92, echo: 0.03 },
    'Gated': { kickPitch: 0.37, kickLen: 0.36, snareLen: 0.53, noise: 0.7, snareTone: 0.52, bodyAmt: 0.43, clapLen: 0.5, bright: 0.85, echo: 0.12 },
    'Chip': { kickPitch: 0.63, kickLen: 0.12, kickPunch: 0.48, snareLen: 0.14, hatLen: 0.04, hatTone: 0.73, ohatLen: 0.15, bright: 0.78, echo: 0 },
    'Trap': { kickPitch: 0.15, kickLen: 0.3, kickPunch: 0.8, snareLen: 0.19, snareTone: 0.66, hatLen: 0.14, hatTone: 0.78, hatVol: 0.37, bright: 0.89, echo: 0.05 },
    'Festival': { kickPitch: 0.42, kickLen: 0.52, kickPunch: 0.92, kickDepth: 0.62, kickDrop: 0.42, snareLen: 0.26, snareTone: 0.62, clapLen: 0.42, clapTone: 0.6, hatLen: 0.15, ohatLen: 0.4, bright: 1, echo: 0.04 },
  },
  presetTags: { House: 'House', Warehouse: 'Techno', Gated: 'Synthwave', Chip: '8-bit adventure', Trap: 'Trap', Festival: 'EDM' },
});
