/* Number keys on a grid: which row a digit plays and places. The Studio's notes editor and
   Learn's grids share it. Notes: 1–8, bottom row up. Drums: 1–9 and 0 over the standard kit. */
import { instrument } from './audio/instruments';
import { shownRows } from './song/actions';
import type { Track } from './song/types';

export const STANDARD_DRUMS = ['kick', 'tomlo', 'tommid', 'tomhi', 'snare', 'clap', 'hat', 'ohat', 'ride', 'crash'];

export function rowForDigit(track: Track, digit: number): string | number | undefined {
  const def = instrument(track.type);
  if (def.kind === 'notes') return digit >= 1 && digit <= 8 ? digit - 1 : undefined;
  const id = STANDARD_DRUMS[digit === 0 ? 9 : digit - 1];
  return shownRows(def, track).some((row) => row.id === id) ? id : undefined;
}

/** The digit that plays a row, as shown beside it. */
export function digitForRow(track: Track, row: string | number): string | undefined {
  const def = instrument(track.type);
  if (def.kind === 'notes') return typeof row === 'number' && row < 8 ? String(row + 1) : undefined;
  const i = STANDARD_DRUMS.indexOf(String(row));
  return i < 0 ? undefined : String((i + 1) % 10);
}
