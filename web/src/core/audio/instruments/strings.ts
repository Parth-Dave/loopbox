/* Piano and Guitar (DEC-024): struck and plucked strings. Each note is calculated into a buffer by
   the instrument's string model (strings-model.ts) and played through the same track filter, echo
   and effects as every instrument. Their settings are ordinary 0 to 1 settings (params.ts), so the
   sound panels, saved sounds and sharing treat them like any other instrument's. */
import { unexpo } from './params';
import { defineInstrument } from './registry';
import type { Control, NoteInstrument, SoundSection, SoundSettings } from './types';

/** Strike's usual value, shared by the setting and Punch. */
const STRIKE = 0.45;

function stringControls(guitar: boolean): Control[] {
  return [
    { key: 'hardness', section: 'shape', depth: 'main', default: STRIKE },
    { key: 'attack', section: 'shape', depth: 'main', default: 0 },
    { key: 'fall', section: 'shape', depth: 'main', default: 0.5 },
    { key: 'hold', section: 'shape', depth: 'main', default: 0.85 },
    { key: 'release', section: 'shape', depth: 'main', default: 0.3 },
    { key: 'gate', section: 'shape', depth: 'fine', default: 0.5 },
    ...(guitar ? [{ key: 'strum', section: 'shape', depth: 'main', default: 0 } as Control] : []),
    { key: 'damping', section: 'tone', depth: 'main', default: 0.35 },
    ...(guitar ? [{ key: 'pick', section: 'tone', depth: 'main', default: 0.4 } as Control] : []),
    { key: 'bright', section: 'tone', depth: 'main', default: 0.8 },
    { key: 'peak', section: 'tone', depth: 'fine', default: unexpo(1 / 12, 12, 1) },
    { key: 'slope', section: 'tone', depth: 'fine', default: 1 / 6 },
    { key: 'octave', section: 'tone', depth: 'fine', default: 0.5 },
    { key: 'tune', section: 'tone', depth: 'fine', default: 0.5 },
    { key: 'echo', section: 'space', depth: 'main', default: 0 },
  ];
}

function stringSections(name: string, shape: string, tone: string): SoundSection[] {
  return [
    { id: 'shape', label: 'Note shape', about: shape },
    { id: 'tone', label: 'Tone', about: tone },
    { id: 'space', label: 'Space', about: `How much ${name} goes to the song’s echo and room.` },
  ];
}

const STRIKE_PUNCH = {
  help: 'How hard the string is struck or plucked. More gives a brighter start.',
  get: (p: SoundSettings): number => (typeof p.hardness === 'number' ? p.hardness : STRIKE),
  set: (_p: SoundSettings, v: number): Partial<SoundSettings> => ({ hardness: v }),
};

export const piano: NoteInstrument = defineInstrument<NoteInstrument>({
  id: 'piano', label: 'Piano', kind: 'notes', base: 48, gate: '4n', ink: 'violet', idea: 'chords',
  waves: [], controls: stringControls(false), punch: STRIKE_PUNCH, params: [],
  sections: stringSections('piano', 'A hammer strikes the strings. Their overtones fade at different speeds.', 'How quickly the strings lose brightness and stop ringing.'),
  presets: {
    Natural: { hardness: 0.45, damping: 0.25, attack: 0, fall: 0.6, hold: 0.92, release: 0.45, bright: 0.85, echo: 0.08 },
    Soft: { hardness: 0.08, damping: 0.45, attack: 0.025, fall: 0.5, hold: 0.85, release: 0.38, bright: 0.72, echo: 0.1 },
    Bright: { hardness: 0.85, damping: 0.15, attack: 0, fall: 0.65, hold: 0.9, release: 0.48, bright: 0.95, echo: 0.08 },
  },
});

export const guitar: NoteInstrument = defineInstrument<NoteInstrument>({
  id: 'guitar', label: 'Guitar', kind: 'notes', base: 48, gate: '4n', ink: 'orange', idea: 'chords',
  waves: [], controls: stringControls(true), punch: STRIKE_PUNCH, params: [],
  sections: stringSections('guitar', 'Plucked strings fade naturally. Strum spreads a chord from low notes to high.', 'Damping softens the string; Pick position changes which overtones ring.'),
  presets: {
    Nylon: { hardness: 0.3, damping: 0.52, pick: 0.48, strum: 0, attack: 0, fall: 0.6, hold: 0.9, release: 0.25, bright: 0.83, echo: 0.05 },
    Steel: { hardness: 0.75, damping: 0.16, pick: 0.18, strum: 0.35, attack: 0, fall: 0.65, hold: 0.9, release: 0.38, bright: 0.95, echo: 0.08 },
    Muted: { hardness: 0.5, damping: 0.95, pick: 0.32, strum: 0.1, attack: 0, fall: 0.3, hold: 0.35, release: 0.06, bright: 0.8, echo: 0 },
  },
});
