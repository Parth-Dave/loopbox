/* Shapes shared by every instrument. An instrument is data plus one build()
   function; screens and the engine read the data and never special-case an id. */

/** The Tone.js library, passed in so instrument files never import it themselves.
    That keeps the definitions loadable in unit tests, where there is no audio. */
export type ToneLib = typeof import('tone');
export type AudioNodeLike = import('tone').ToneAudioNode;

/** 'custom' is a stack of harmonics set by rule or drawn bar by bar (see harmonics.ts). */
export type WaveId = 'sine' | 'triangle' | 'square' | 'sawtooth' | 'bell' | 'custom';

/** A sound is a plain object of settings from 0 to 1, plus a wave name for synths,
    plus (for a drawn custom wave) the level of each harmonic. A missing setting means
    its default, which is the value the sound engine used before the setting existed. */
export interface SoundSettings {
  wave?: WaveId;
  /** Drawn harmonic levels, 0 to 1, harmonic 1 first. Only for wave 'custom'. */
  partials?: number[];
  [param: string]: number | WaveId | number[] | undefined;
}

export interface ParamDef {
  label: string;
  /** A shorter name used on a section page, where the section already says what it is about ("Pitch" on the Kick page). */
  short?: string;
  lo: string;
  hi: string;
  help: string;
  /** For drum settings: which drum this setting shapes. */
  voice?: string;
  /** Shown instead of the number and words, e.g. "16" harmonics or "+1 octave". */
  display?: (v: number) => string;
}

/** One stage of how a sound is made, in order. The sound editor shows one page per section. */
export interface SoundSection {
  id: string;
  label: string;
  /** One line on what this stage does, under the section's name. */
  about: string;
  /** A drum row this section is about: its pad plays that drum. */
  drum?: string;
  /** Only shown when the instrument uses one of these drum rows (the toms, the cymbals). */
  rows?: string[];
}

/** A setting of one instrument: where it is shown, and its default. */
export interface Control {
  key: string;
  section: string;
  /** main: a knob on the section page. fine: folded under "Fine settings". */
  depth: 'main' | 'fine';
  /** 0 to 1. For a setting that did not exist before, the value that gives the old fixed number. */
  default: number;
  /** When missing from a sound, take this other setting's value (the open hat follows the closed hat). */
  follows?: string;
  /** Only shown for some sounds, e.g. the Bell settings. */
  when?: (p: SoundSettings) => boolean;
}

/** The simple Punch knob: one value read from, and written to, the real settings. */
export interface Macro {
  help: string;
  get(p: SoundSettings): number;
  set(p: SoundSettings, v: number): Partial<SoundSettings>;
}

export interface DrumRow {
  id: string;
  label: string;
  help: string;
}

export interface Articulation {
  /** A written gate bypasses the sound's Note length setting. */
  exact?: boolean;
  slide?: boolean;
  tie?: boolean;
  dive?: number;
}

/** What build() returns: something that can play, change, and be thrown away. */
export interface Voice {
  /** Drums: `what` is a row id. Notes: `what` is a list of MIDI notes and `gate` is the note length.
      `velocity` is how hard (1 = as always; the Loud and Soft effects change it). */
  play(what: string | number[], time: number, gate?: string | number, velocity?: number, articulation?: Articulation): void;
  /** Attack at key-down and return the release to use at key-up. */
  hold?(what: number[], time: number): (time: number) => void;
  settle?(time: number): void;
  stopHeld?(time: number): void;
  /** Change the settings in place, so ringing notes carry on. false: it cannot, so build a new voice. */
  update?(p: SoundSettings): boolean;
  dispose(): void;
}

/** The print inks an instrument row can use. */
export type Ink = 'cobalt' | 'rose' | 'marigold' | 'sage' | 'orange' | 'violet';

interface InstrumentBase {
  id: string;
  label: string;
  ink: Ink;
  /** Which PARAMS this instrument uses, in section order. Derived from `controls`. */
  params: string[];
  /** Every setting, with its section, depth and default. */
  controls: Control[];
  sections: SoundSection[];
  /** The simple Punch knob. */
  punch: Macro;
  /** Built-in sounds. The first one is the default. */
  presets: Record<string, SoundSettings>;
  /** Optional headings for built-in style sounds. Unmarked presets appear first. */
  presetTags?: Record<string, string>;
  build(T: ToneLib, p: SoundSettings, out: AudioNodeLike): Voice;
}

export interface DrumInstrument extends InstrumentBase {
  kind: 'drum';
  /** The rows a track shows when it has no list of its own (songs made before drum rows): the classic five. */
  rows: DrumRow[];
  /** The rows a newly added instrument shows, as ids. Missing: `rows`. */
  start?: string[];
  /** Every drum it can play, top row first. A track shows `rows` until it chooses others (Track.rows).
      Missing: the kit is just `rows`. Read it with kitOf(). */
  kit?: DrumRow[];
  /** How the "Drum rows" list groups the kit, top first. Missing: one group of the whole kit. */
  groups?: { label: string; rows: string[] }[];
}

export interface NoteInstrument extends InstrumentBase {
  kind: 'notes';
  /** MIDI note of the lowest row in the key of C. */
  base: number;
  /** Note length, in Tone.js notation. */
  gate: string;
  /** Plays one note at a time. */
  mono?: boolean;
  waves: WaveId[];
  /** How "new idea" fills a block: a melody (default) or the song's chords. */
  idea?: 'melody' | 'chords';
}

export type InstrumentDef = DrumInstrument | NoteInstrument;
