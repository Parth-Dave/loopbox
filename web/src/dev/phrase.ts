/* A short fixed phrase for each instrument, used by the sound check page and by
   the script that compares the new audio code with the live app. It is fixed
   (no random notes) so two runs can be compared. */
import type { InstrumentDef } from '../core/audio/instruments';
import { chordPattern, emptyPattern, groovePattern, type Pattern } from '../core/patterns';
import { rowNotes, type Harmony } from '../core/theory';

export const CHECK_HARMONY: Harmony = { key: 9, scale: 'minor', prog: [0, 0, 5, 6] };
/** One sixteenth note at 120 BPM. */
export const STEP_SECONDS = 0.125;
export const PHRASE_STEPS = 16;
export const PHRASE_SECONDS = STEP_SECONDS * PHRASE_STEPS;

export interface PhraseEvent {
  /** Seconds from the start of the phrase. */
  at: number;
  /** A drum row id, or the MIDI notes to play together. */
  what: string | number[];
}

/** Every drum voice gets at least one hit. */
const CHECK_GROOVE = { kick: [0, 7, 10], snare: [4], clap: [12], hat: [0, 2, 4, 6, 8, 10, 12], ohat: [14] };
/** Row to play on each step (-1 is a rest). */
const BASS_LINE = [0, -1, 0, -1, 2, -1, 4, -1, 0, -1, 0, 2, 4, -1, 2, -1];
const LEAD_LINE = [4, -1, 2, -1, 0, -1, 2, -1, 4, -1, 7, -1, 4, -1, 2, -1];

export function checkPattern(def: InstrumentDef): Pattern {
  if (def.kind === 'drum') return groovePattern(def, CHECK_GROOVE);
  if (def.idea === 'chords') return chordPattern(def, CHECK_HARMONY);
  const p = emptyPattern(def);
  const line = def.mono ? BASS_LINE : LEAD_LINE;
  line.forEach((row, s) => {
    if (row >= 0) p[row]![s] = 1;
  });
  return p;
}

/** Turns a pattern into timed notes. The real scheduler (phase 2) does this live, bar after bar. */
export function patternEvents(def: InstrumentDef, p: Pattern, h: Harmony, stepSeconds = STEP_SECONDS): PhraseEvent[] {
  const out: PhraseEvent[] = [];
  if (def.kind === 'drum') {
    const drum = p as Record<string, number[]>;
    for (let s = 0; s < PHRASE_STEPS; s++) {
      for (const row of def.rows) if (drum[row.id]?.[s]) out.push({ at: s * stepSeconds, what: row.id });
    }
    return out;
  }
  const grid = p as number[][];
  const notes = rowNotes(def.base, h.key, h.scale);
  for (let s = 0; s < PHRASE_STEPS; s++) {
    const on: number[] = [];
    for (let d = 0; d < grid.length; d++) if (grid[d]![s]) on.push(notes[d]!);
    if (on.length) out.push({ at: s * stepSeconds, what: on });
  }
  return out;
}

export function phraseFor(def: InstrumentDef): PhraseEvent[] {
  return patternEvents(def, checkPattern(def), CHECK_HARMONY);
}
