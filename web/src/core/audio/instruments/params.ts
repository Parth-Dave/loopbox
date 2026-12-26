/* What every sound setting means in plain words. The sound editor and its help
   text are generated from this, so nothing about a sound is hidden.
   The first twelve are ported unchanged from the classic app's js/instruments.js (a short
   name for use inside a section page is added); the rest were fixed
   numbers in the instrument files and are now settings whose defaults give those
   same numbers (see each instrument's `controls`). */
import { countOf } from './harmonics';
import type { InstrumentDef, ParamDef, SoundSettings, WaveId } from './types';

export function lerp(a: number, b: number, v: number): number {
  return a + (b - a) * v;
}
export function expo(a: number, b: number, v: number): number {
  return a * Math.pow(b / a, v);
}
/** The setting that gives `x` through lerp(a, b, v). */
export function unlerp(a: number, b: number, x: number): number {
  return (x - a) / (b - a);
}
/** The setting that gives `x` through expo(a, b, v). */
export function unexpo(a: number, b: number, x: number): number {
  return Math.log(x / a) / Math.log(b / a);
}
/** One of a few choices from a 0 to 1 setting, in equal bands. */
export function band<T>(choices: readonly T[], v: number): T {
  return choices[Math.min(choices.length - 1, Math.max(0, Math.floor(v * choices.length)))]!;
}
/** The middle of a choice's band, for defaults. */
export function bandValue(count: number, index: number): number {
  return (index + 0.5) / count;
}
/** Loudness of one drum, in dB added to its usual level. The bottom is silent. */
export function drumGain(v: number): number {
  return v <= 0.001 ? -90 : lerp(-18, 6, v);
}

/** The value of one setting in a sound: its own, the setting it follows, or the default. */
export function settingOf(def: InstrumentDef, p: SoundSettings, key: string): number {
  const v = p[key];
  if (typeof v === 'number') return v;
  const c = def.controls.find((x) => x.key === key);
  if (c?.follows) return settingOf(def, p, c.follows);
  return c?.default ?? 0;
}

const signed = (n: number, unit: string): string => (n === 0 ? `0 ${unit}` : `${n > 0 ? '+' : '−'}${Math.abs(n)} ${unit}`);
export const CURVES = ['straight', 'usual', 'bent'] as const;
export const SLOPES = [-12, -24, -48] as const;
export const NOISES = ['brown', 'pink', 'white'] as const;
const octaves = (v: number): number => Math.round(lerp(-2, 2, v));
const copies = (v: number): number => Math.round(lerp(1, 5, v));

export const PARAMS: Record<string, ParamDef> = {
  attack: { label: 'Fade in', lo: 'instant', hi: 'slow swell',
    help: 'How quickly each note reaches full volume. Low gives a sharp hit, high makes it swell in. Synth players call this attack.' },
  hold: { label: 'Hold', lo: 'pluck', hi: 'held',
    help: 'How loud the note stays while it is held. Low gives a pluck that dies away, high keeps it going. Called sustain.' },
  release: { label: 'Ring out', lo: 'short', hi: 'long tail',
    help: 'How long the sound lingers after the note ends. Called release.' },
  width: { label: 'Width', lo: 'thin', hi: 'wide',
    help: 'Layers slightly out-of-tune copies of the wave. More spread sounds thicker and wider. Called unison or detune.' },
  wah: { label: 'Wah', lo: 'flat', hi: 'squelchy',
    help: 'How far the filter sweeps open at the start of each note. High gives the squelchy acid bass sound. Called filter envelope.' },
  edge: { label: 'Edge', lo: 'round', hi: 'sharp',
    help: 'Boosts the frequencies right where the filter cuts off, which sounds nasal and whistly. Called resonance.' },
  kickPitch: { label: 'Kick pitch', short: 'Pitch', lo: 'deep', hi: 'high', voice: 'kick',
    help: 'How low the kick drum is tuned. Deep kicks suit slow, heavy music; higher kicks cut through fast music.' },
  kickLen: { label: 'Kick length', short: 'Length', lo: 'tight', hi: 'boomy', voice: 'kick',
    help: 'How long the kick rings. Tight kicks leave room for a bassline; boomy kicks can be the bassline.' },
  snareLen: { label: 'Snare length', short: 'Length', lo: 'snappy', hi: 'long', voice: 'snare',
    help: 'How long the snare and clap noise lasts.' },
  hatLen: { label: 'Hat length', short: 'Closed length', lo: 'tick', hi: 'sizzle', voice: 'hat',
    help: 'How long the hi-hats last. Short ticks sound tight and fast; longer hats sound loose and washy.' },
  bright: { label: 'Brightness', lo: 'dark', hi: 'bright',
    help: 'A filter that removes the high, sharp part of the sound. Turn it down for a darker, muffled tone. Called a low-pass filter.' },
  echo: { label: 'Echo', short: 'Space', lo: 'dry', hi: 'spacious',
    help: 'Sends the sound into a delay and a reverb, as if it were played in a big room.' },

  /* ---- new: these were fixed numbers before ---- */

  /* ---- wave ---- */
  harmonics: { label: 'How many', lo: 'few', hi: 'many',
    help: 'How many harmonics are stacked. One is a pure tone; more add brightness and buzz. Turning it makes the wave Custom.',
    display: (v) => `${countOf(v)} harmonic${countOf(v) === 1 ? '' : 's'}` },
  falloff: { label: 'Fall-off', lo: 'buzzy', hi: 'mellow',
    help: 'How much quieter each higher harmonic is. Low keeps the high ones loud (buzzy); high lets them fade fast (mellow). The level of harmonic n is 1 ÷ n to this power.',
    display: (v) => `power ${(v * 3).toFixed(1)}` },
  even: { label: 'Odd ↔ even', lo: 'hollow', hi: 'full',
    help: 'How loud the even harmonics (2, 4, 6 and so on) are next to the odd ones. Odd harmonics alone sound hollow, like a clarinet or a square wave.' },
  octave: { label: 'Octave', lo: 'lower', hi: 'higher',
    help: 'Plays every note one or two octaves lower or higher than written.',
    display: (v) => (octaves(v) === 0 ? '0 · as written' : signed(octaves(v), Math.abs(octaves(v)) > 1 ? 'octaves' : 'octave')) },
  copies: { label: 'Copies', lo: 'one', hi: 'five',
    help: 'How many out-of-tune copies Width stacks. Only heard when Width is up.',
    display: (v) => `${copies(v)} ${copies(v) === 1 ? 'copy' : 'copies'}` },
  tune: { label: 'Fine tune', lo: 'flat', hi: 'sharp',
    help: 'Nudges the pitch up or down by up to half a semitone, for a slightly detuned, vintage sound.',
    display: (v) => signed(Math.round(lerp(-50, 50, v)), 'cents') },
  ratio: { label: 'Ratio', lo: 'low', hi: 'high',
    help: 'Bell: how much faster the shaking wave is than the note. Whole numbers sound like bells and keys; in between sounds clangy. Called harmonicity.',
    display: (v) => `× ${expo(3.01 / 4, 3.01 * 4, v).toFixed(2)}` },
  depth: { label: 'Depth', lo: 'gentle', hi: 'metallic',
    help: 'Bell: how hard one wave shakes the other. More is brighter and more metallic. Called modulation index.' },
  metal: { label: 'Metal fade', lo: 'quick', hi: 'slow',
    help: 'Bell: how fast the metallic part dies away, leaving the soft tone underneath.' },

  /* ---- note shape ---- */
  fall: { label: 'Fall', lo: 'quick', hi: 'slow',
    help: 'How quickly the note drops from its peak down to the Hold level. Called decay.' },
  gate: { label: 'Note length', lo: 'short', hi: 'long',
    help: 'How long each note is held before it starts to ring out, compared with the usual length for this instrument.',
    display: (v) => `× ${expo(0.25, 4, v).toFixed(2)}` },
  curve: { label: 'Curve', lo: 'straight', hi: 'bent',
    help: 'The shape of the fades: straight lines, the usual curves, or deeper curves that fall away quickly.',
    display: (v) => band(CURVES, v) },

  /* ---- tone ---- */
  peak: { label: 'Edge', lo: 'round', hi: 'sharp',
    help: 'Boosts the frequencies right where the Brightness filter cuts off, which sounds nasal and whistly. Called resonance.' },
  slope: { label: 'Filter slope', lo: 'gentle', hi: 'steep',
    help: 'How sharply the Brightness filter cuts. Steep cuts sound more obviously filtered.',
    display: (v) => `${-band(SLOPES, v)} dB` },
  wahReach: { label: 'Wah reach', lo: 'short', hi: 'far',
    help: 'How far the Wah sweep travels, on top of the Wah knob.' },
  wahSpeed: { label: 'Wah speed', lo: 'fast', hi: 'slow',
    help: 'How quickly the Wah sweep closes again after each note starts.' },

  /* ---- motion ---- */
  wobble: { label: 'Wobble', lo: 'still', hi: 'wobbly',
    help: 'Makes the pitch rise and fall a little, like a singer’s vibrato.' },
  wobbleRate: { label: 'Wobble speed', lo: 'slow', hi: 'fast',
    help: 'How many times a second the pitch wobbles.',
    display: (v) => `${expo(1.25, 20, v).toFixed(1)} a second` },
  wobbleDelay: { label: 'Wobble delay', lo: 'at once', hi: 'late',
    help: 'How long a note plays straight before the wobble comes in.' },
  glide: { label: 'Glide', lo: 'off', hi: 'slow',
    help: 'Slides from one note to the next instead of jumping. Called portamento.' },

  /* ---- drums ---- */
  kickPunch: { label: 'Punch', lo: 'soft', hi: 'hard', voice: 'kick',
    help: 'How hard the start of the kick hits: a deeper, faster drop in pitch.' },
  kickDrop: { label: 'Drop speed', lo: 'fast', hi: 'slow', voice: 'kick',
    help: 'How quickly the kick’s pitch falls at the start. Slow drops sound like a laser zap.' },
  kickDepth: { label: 'Drop depth', lo: 'small', hi: 'big', voice: 'kick',
    help: 'How far the kick’s pitch falls at the start.' },
  kickVol: { label: 'Loudness', lo: 'quiet', hi: 'loud', voice: 'kick', help: 'How loud the kick is next to the other drums.' },
  snareTone: { label: 'Tone', lo: 'thick', hi: 'thin', voice: 'snare',
    help: 'Which part of the snare noise is kept: low and thick, or high and thin.' },
  snareVol: { label: 'Loudness', lo: 'quiet', hi: 'loud', voice: 'snare', help: 'How loud the snare is next to the other drums.' },
  bodyPitch: { label: 'Body pitch', lo: 'low', hi: 'high', voice: 'snare',
    help: 'The pitch of the short thump under the snare noise.',
    display: (v) => signed(Math.round(lerp(-12, 12, v)), 'semitones') },
  bodyAmt: { label: 'Body amount', lo: 'none', hi: 'lots', voice: 'snare', help: 'How loud the thump under the snare noise is.' },
  noise: { label: 'Noise colour', lo: 'brown', hi: 'white', voice: 'snare',
    help: 'The colour of the snare noise: white is hissy, pink is softer, brown is a dull rumble.',
    display: (v) => band(NOISES, v) },
  clapLen: { label: 'Length', lo: 'snappy', hi: 'long', voice: 'clap', help: 'How long the clap lasts. Until you set it, it follows the snare’s length.' },
  clapTone: { label: 'Tone', lo: 'low', hi: 'high', voice: 'clap', help: 'Which part of the clap noise is kept.' },
  clapSharp: { label: 'Sharpness', lo: 'wide', hi: 'narrow', voice: 'clap',
    help: 'How narrow a slice of the noise is kept. Narrow sounds more like a pitched, ringing clap.' },
  clapVol: { label: 'Loudness', lo: 'quiet', hi: 'loud', voice: 'clap', help: 'How loud the clap is next to the other drums.' },
  ohatLen: { label: 'Open length', lo: 'short', hi: 'long', voice: 'ohat', help: 'How long the open hi-hat lasts. Until you set it, it follows the closed length.' },
  hatTone: { label: 'Tone', lo: 'dark', hi: 'airy', voice: 'hat', help: 'Which part of the hat noise is kept: lower and darker, or only the airy top.' },
  hatVol: { label: 'Loudness', lo: 'quiet', hi: 'loud', voice: 'hat', help: 'How loud both hi-hats are next to the other drums.' },

  /* ---- Piano and Guitar's strings (strings.ts, DEC-024) ---- */
  hardness: { label: 'Strike', lo: 'soft', hi: 'hard',
    help: 'How hard the piano hammer or guitar pick excites the string. A harder strike has a brighter start.' },
  damping: { label: 'Damping', lo: 'ringing', hi: 'muted',
    help: 'How quickly the string loses energy and its high overtones fade. More damping makes a softer, shorter note.' },
  pick: { label: 'Pick position', lo: 'near bridge', hi: 'near middle',
    help: 'Where the guitar string is plucked. Moving toward its middle changes which overtones are heard.' },
  strum: { label: 'Strum', lo: 'together', hi: 'spread',
    help: 'Spreads the notes of a guitar chord from low to high, up to 30 milliseconds between strings. Single notes stay on the beat.' },

  /* ---- the drums added to the kit after the classic five (docs/redesign/12) ---- */
  tomPitch: { label: 'Tom pitch', short: 'Pitch', lo: 'low', hi: 'high', voice: 'tommid',
    help: 'How the three toms are tuned. They move together, a few notes apart, low tom lowest.' },
  tomLen: { label: 'Tom length', short: 'Length', lo: 'tight', hi: 'boomy', voice: 'tommid', help: 'How long the toms ring.' },
  tomVol: { label: 'Loudness', lo: 'quiet', hi: 'loud', voice: 'tommid', help: 'How loud the toms are next to the other drums.' },
  rimTone: { label: 'Tone', lo: 'woody', hi: 'clicky', voice: 'rim', help: 'Which part of the rim click is kept: lower and woody, or high and clicky.' },
  rimVol: { label: 'Loudness', lo: 'quiet', hi: 'loud', voice: 'rim', help: 'How loud the rim is next to the other drums.' },
  shakerLen: { label: 'Length', lo: 'tick', hi: 'swish', voice: 'shaker', help: 'How long each shake lasts.' },
  shakerVol: { label: 'Loudness', lo: 'quiet', hi: 'loud', voice: 'shaker', help: 'How loud the shaker is next to the other drums.' },
  crashLen: { label: 'Crash length', short: 'Crash length', lo: 'short', hi: 'long', voice: 'crash', help: 'How long the crash rings after it is hit.' },
  rideLen: { label: 'Ride length', short: 'Ride length', lo: 'short', hi: 'long', voice: 'ride', help: 'How long each ride ping rings.' },
  cymbalTone: { label: 'Tone', lo: 'dark', hi: 'bright', voice: 'crash', help: 'How bright and sizzly both cymbals are.' },
  cymbalVol: { label: 'Loudness', lo: 'quiet', hi: 'loud', voice: 'crash', help: 'How loud both cymbals are next to the other drums.' },
};

export const WAVES: Record<WaveId, { label: string; help: string }> = {
  sine: { label: 'Smooth', help: 'Sine wave: a pure tone with no edge, like a flute or a deep sub bass.' },
  triangle: { label: 'Soft', help: 'Triangle wave: gentle, with a little more colour than a sine.' },
  square: { label: 'Hollow', help: 'Square wave: woody and hollow, like old video game music.' },
  sawtooth: { label: 'Buzzy', help: 'Sawtooth wave: bright and buzzy, the classic synth sound.' },
  bell: { label: 'Bell', help: 'FM synthesis: one wave shakes another very fast, which makes metallic, bell-like tones.' },
  custom: { label: 'Custom', help: 'Your own stack of harmonics, set by rule or drawn bar by bar.' },
};
