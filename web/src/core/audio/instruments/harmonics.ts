/* Harmonics: a note is a stack of sine waves. Harmonic 1 is the note itself,
   harmonic 2 is twice as high, and so on. A custom wave is either set by a rule
   (each higher harmonic quieter by a fall-off, with odd and even harmonics
   balanced) or drawn bar by bar. The plain waves are recipes in the same scheme,
   so the screen can draw them as bars too.

   Settings, all 0 to 1 like every other setting:
     harmonics  how many: 1 + 31 * v, so 1 to 32
     falloff    the fall-off power: 3 * v. Level of harmonic n is 1 / n^power
     even       how loud the even harmonics are next to the odd ones (0 = odd only, hollow)
   A drawn wave keeps its levels in `partials` and ignores the rule. */
import type { SoundSettings, WaveId } from './types';

export const MAX_HARMONICS = 32;
const MAX_POWER = 3;

export interface HarmonicRule {
  count: number;
  power: number;
  even: number;
}

/** The plain waves written as rules. Their real shapes have endless harmonics; 32 is close enough to draw. */
export const WAVE_RULES: Record<'sine' | 'triangle' | 'square' | 'sawtooth', HarmonicRule> = {
  sine: { count: 1, power: 1, even: 1 },
  triangle: { count: MAX_HARMONICS, power: 2, even: 0 },
  square: { count: MAX_HARMONICS, power: 1, even: 0 },
  sawtooth: { count: MAX_HARMONICS, power: 1, even: 1 },
};

export function countOf(v: number): number {
  return 1 + Math.round(Math.max(0, Math.min(1, v)) * (MAX_HARMONICS - 1));
}
export function countValue(count: number): number {
  return (Math.max(1, Math.min(MAX_HARMONICS, count)) - 1) / (MAX_HARMONICS - 1);
}
export function powerOf(v: number): number {
  return Math.max(0, Math.min(1, v)) * MAX_POWER;
}

/** Level of each harmonic for a rule, loudest at 1. */
export function ruleLevels(rule: HarmonicRule): number[] {
  const out: number[] = [];
  for (let n = 1; n <= rule.count; n++) out.push(Math.pow(n, -rule.power) * (n % 2 === 0 ? rule.even : 1));
  const top = Math.max(...out, 1e-9);
  return out.map((x) => Math.round((x / top) * 10000) / 10000);
}

/** The rule a sound's three harmonic settings describe. Missing settings start from the sawtooth recipe. */
export function ruleOf(p: SoundSettings): HarmonicRule {
  const n = (k: string, d: number): number => (typeof p[k] === 'number' ? (p[k] as number) : d);
  return { count: countOf(n('harmonics', 1)), power: powerOf(n('falloff', 1 / MAX_POWER)), even: n('even', 1) };
}

/** The settings that describe a rule, for switching a plain wave to custom. */
export function ruleSettings(rule: HarmonicRule): { harmonics: number; falloff: number; even: number } {
  return { harmonics: countValue(rule.count), falloff: rule.power / MAX_POWER, even: rule.even };
}

/** What the harmonic bars show for this sound: drawn levels, the rule, or the plain wave's recipe. Empty for Bell. */
export function levelsOf(p: SoundSettings, fallback: WaveId = 'sawtooth'): number[] {
  const wave = p.wave ?? fallback;
  if (wave === 'bell') return [];
  if (wave === 'custom') return Array.isArray(p.partials) && p.partials.length ? p.partials.slice(0, MAX_HARMONICS) : ruleLevels(ruleOf(p));
  return ruleLevels(WAVE_RULES[wave]);
}

/** The levels Tone.js plays for a custom wave, or null for a plain wave (played as Tone.js's own exact wave). */
export function partialsFor(p: SoundSettings): number[] | null {
  if (p.wave !== 'custom') return null;
  const levels = levelsOf(p);
  // A wave of silence would play nothing at all; keep the note itself.
  return levels.some((x) => x > 0) ? levels : [1];
}

/** One cycle of the wave these levels make, as `points` heights from -1 to 1. Phases are all zero, so it is a picture, not the exact sound. */
export function cycle(levels: number[], points = 64): number[] {
  const out: number[] = [];
  for (let i = 0; i < points; i++) {
    const t = (i / (points - 1)) * 2 * Math.PI;
    let y = 0;
    levels.forEach((a, k) => (y += a * Math.sin(t * (k + 1))));
    out.push(y);
  }
  const top = Math.max(...out.map(Math.abs), 1e-9);
  return out.map((y) => y / top);
}

/** The settings that turn this sound's wave into Custom with the same harmonics, so a change to one bar or rule starts from what was heard. */
export function customFrom(p: SoundSettings): Partial<SoundSettings> {
  const wave = p.wave ?? 'sawtooth';
  if (wave === 'custom' || wave === 'bell') return { wave: 'custom' };
  return { wave: 'custom', ...ruleSettings(WAVE_RULES[wave]), partials: undefined };
}
