/* Reading and writing one instrument's sound for the sound editor. Screens stay
   generated from the instrument's data (sections, controls, Punch), so a new
   instrument gets the whole editor with no screen code of its own. */
import { customFrom, countOf, levelsOf } from '../../core/audio/instruments/harmonics';
import { PARAMS, WAVES, settingOf } from '../../core/audio/instruments/params';
import type { Control, InstrumentDef, SoundSection, SoundSettings } from '../../core/audio/instruments/types';

/** The three settings that describe the harmonic rule. Turning one makes the wave Custom and drops a drawing. */
export const RULE_KEYS = ['harmonics', 'falloff', 'even'];

export function words(key: string, v: number): string {
  const p = PARAMS[key];
  if (!p) return '';
  if (p.display) return p.display(v);
  return v < 0.34 ? p.lo : v > 0.66 ? p.hi : 'medium';
}

/** The knob label inside a section page. */
export function shortLabel(key: string): string {
  return PARAMS[key]?.short ?? PARAMS[key]?.label ?? key;
}

export function controlsOf(def: InstrumentDef, sound: SoundSettings, section: string, depth: Control['depth']): Control[] {
  return def.controls.filter((c) => c.section === section && c.depth === depth && (!c.when || c.when(sound)));
}

/** The settings to write when `key` is set to `v`. */
export function patchFor(sound: SoundSettings, key: string, v: number): Partial<SoundSettings> {
  if (RULE_KEYS.includes(key)) return { ...customFrom(sound), partials: undefined, [key]: v };
  return { [key]: v };
}

/** The harmonic levels after one bar is set, starting from what is heard now. */
export function patchForBar(sound: SoundSettings, index: number, level: number): Partial<SoundSettings> {
  const levels = levelsOf(sound);
  const next = levels.length ? levels.slice() : [1];
  while (next.length <= index) next.push(0);
  next[index] = Math.round(Math.max(0, Math.min(1, level)) * 1000) / 1000;
  return { ...customFrom(sound), partials: next };
}

/** One line under a section's name in the list, in plain words. */
export function summary(def: InstrumentDef, sound: SoundSettings, section: SoundSection): string {
  const v = (k: string): number => settingOf(def, sound, k);
  if (section.id === 'wave') {
    const wave = sound.wave ?? (def.kind === 'notes' ? def.waves[0]! : 'sine');
    const parts = [WAVES[wave].label];
    if (wave === 'custom') {
      const n = Array.isArray(sound.partials) && sound.partials.length ? sound.partials.length : countOf(v('harmonics'));
      parts.push(`${n} harmonic${n === 1 ? '' : 's'}`);
    }
    if (wave !== 'bell') {
      const w = v('width');
      parts.push(w <= 0.05 ? 'one voice' : w < 0.34 ? 'a little wide' : w > 0.66 ? 'very wide' : 'wide');
    }
    return parts.join(' · ');
  }
  if (section.id === 'motion') {
    const parts = [v('wobble') <= 0.001 ? 'Still' : `Wobble ${words('wobble', v('wobble'))}`];
    if (def.controls.some((c) => c.key === 'glide')) parts.push(v('glide') <= 0.001 ? 'glide off' : `glide ${words('glide', v('glide'))}`);
    return parts.join(' · ');
  }
  const main = controlsOf(def, sound, section.id, 'main').slice(0, section.id === 'space' ? 1 : 2);
  return main.map((c) => `${shortLabel(c.key)} ${words(c.key, v(c.key))}`).join(' · ');
}
