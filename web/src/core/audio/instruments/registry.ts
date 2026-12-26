/* The list of instruments. Adding one is a new file that calls defineInstrument();
   pickers, the engine and idea generators find it here (DEC-003). */
import type { DrumInstrument, DrumRow, InstrumentDef, SoundSettings } from './types';

export const INSTRUMENTS: Record<string, InstrumentDef> = {};

export function defineInstrument<T extends InstrumentDef>(def: T): T {
  def.params = def.controls.map((c) => c.key);
  INSTRUMENTS[def.id] = def;
  return def;
}

export function instrument(id: string): InstrumentDef {
  const def = INSTRUMENTS[id];
  if (!def) throw new Error(`Unknown instrument: ${id}`);
  return def;
}

export function firstPresetName(def: InstrumentDef): string {
  const names = Object.keys(def.presets);
  return names.find((name) => !def.presetTags?.[name]) ?? names[0]!;
}

export function presetGroups(def: InstrumentDef): { label: string; names: string[] }[] {
  const groups = new Map<string, string[]>();
  groups.set('', []);
  for (const name of Object.keys(def.presets)) {
    const label = def.presetTags?.[name] ?? '';
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(name);
  }
  return [...groups].filter(([, names]) => names.length > 0).map(([label, names]) => ({ label, names }));
}

/** A fresh copy of a built-in sound, safe to edit. */
export function presetSound(def: InstrumentDef, name: string = firstPresetName(def)): SoundSettings {
  const p = def.presets[name];
  if (!p) throw new Error(`Unknown sound "${name}" for ${def.id}`);
  return { ...p };
}

/** Every drum a drum instrument can play, top row first. */
export function kitOf(def: DrumInstrument): DrumRow[] {
  return def.kit ?? def.rows;
}

/** Read one numeric setting from a sound. */
export function num(p: SoundSettings, key: string): number {
  const v = p[key];
  return typeof v === 'number' ? v : 0;
}
