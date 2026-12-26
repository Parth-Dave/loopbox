/* Pure MIDI protocol helpers, GM drum mapping, chord pads and the phone controller wire contract.
   No browser APIs live here: raw Web MIDI bytes arrive from platform code, and phone messages arrive
   as parsed DataChannel JSON. Everything in this file is plain math, strings and type guards. */
import { chordAt, KEYS, ROWS, SCALES, keyOffset, mod12, rowNotes } from './theory';
import { HOLD, isOnset } from './notes';
import { gridOf } from './song/actions';
import { gridRows, laneOf } from './song/beside';
import type { Block, Song, Track } from './song/types';
import { writeBlock } from './strudel';

/* ---------- MIDI byte parsing ---------- */

export interface NoteOnEvent {
  type: 'noteon';
  note: number;
  velocity: number;
  channel: number;
}

export type MidiEvent =
  | NoteOnEvent
  | { type: 'noteoff'; note: number; velocity: number; channel: number }
  | { type: 'cc'; cc: number; value: number; channel: number }
  | { type: 'sustain'; on: boolean; channel: number }
  | { type: 'pitchbend'; value: number; channel: number };

function dataByte(bytes: ArrayLike<number>, index: number): number {
  const raw = bytes[index];
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(127, Math.round(raw)));
}

/** Decode one complete channel MIDI message (status byte included). Unsupported or short messages return null. */
export function parseMidi(bytes: ArrayLike<number>): MidiEvent | null {
  if (!bytes || typeof bytes.length !== 'number' || bytes.length < 1) return null;
  const status = bytes[0];
  if (typeof status !== 'number' || !Number.isFinite(status)) return null;
  const st = Math.round(status);
  // System messages (sysex, realtime, etc.) and bare data bytes are not channel messages.
  if (st < 0x80 || st >= 0xf0) return null;
  const kind = st & 0xf0;
  // Program change and channel pressure are two-byte messages we do not use.
  if (kind === 0xc0 || kind === 0xd0) return null;
  if (bytes.length < 3) return null;
  const channel = st & 0x0f;
  const d1 = dataByte(bytes, 1);
  const d2 = dataByte(bytes, 2);

  if (kind === 0x90) {
    if (d2 === 0) return { type: 'noteoff', note: d1, velocity: 0, channel };
    return { type: 'noteon', note: d1, velocity: d2 / 127, channel };
  }
  if (kind === 0x80) {
    return { type: 'noteoff', note: d1, velocity: d2 / 127, channel };
  }
  if (kind === 0xb0) {
    if (d1 === 64) return { type: 'sustain', on: d2 >= 64, channel };
    return { type: 'cc', cc: d1, value: d2 / 127, channel };
  }
  if (kind === 0xe0) {
    const raw = (d2 << 7) | d1;
    return { type: 'pitchbend', value: raw - 8192, channel };
  }
  // Polyphonic key pressure and anything else: ignored.
  return null;
}

/* ---------- Byte encoders ---------- */

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function channelBits(channel: number): number {
  return clampInt(channel, 0, 15);
}

export function noteOffBytes(note: number, channel = 0): number[] {
  return [0x80 | channelBits(channel), clampInt(note, 0, 127), 0];
}

/** Encode a note on. A velocity of zero or less becomes a proper note off. */
export function noteOnBytes(note: number, velocity01: number, channel = 0): number[] {
  const ch = channelBits(channel);
  const n = clampInt(note, 0, 127);
  const v = clamp01(velocity01);
  if (v <= 0) return [0x80 | ch, n, 0];
  const velocity = Math.max(1, Math.round(v * 127));
  return [0x90 | ch, n, velocity];
}

export function ccBytes(cc: number, value01: number, channel = 0): number[] {
  return [0xb0 | channelBits(channel), clampInt(cc, 0, 127), Math.round(clamp01(value01) * 127)];
}

/* ---------- GM drum mapping and controller pads ---------- */

/** General MIDI percussion note to Loopbox kit row id (see core/audio/instruments/drums.ts). */
export const GM_DRUM_ROWS: Record<number, string> = {
  35: 'kick',
  36: 'kick',
  37: 'rim',
  38: 'snare',
  39: 'clap',
  40: 'snare',
  41: 'tomlo',
  42: 'hat',
  43: 'tomlo',
  44: 'hat',
  45: 'tommid',
  46: 'ohat',
  47: 'tommid',
  48: 'tomhi',
  49: 'crash',
  50: 'tomhi',
  51: 'ride',
  53: 'ride',
  57: 'crash',
  70: 'shaker',
  76: 'shaker',
};

export function drumRowForMidi(note: number): string {
  return GM_DRUM_ROWS[note] ?? 'kick';
}

/** Canonical GM note for each Loopbox drum row id (one-to-one, for phone pads built from visible rows). */
export const CANONICAL_DRUM_NOTE: Record<string, number> = {
  kick: 36,
  rim: 37,
  snare: 38,
  clap: 39,
  tomlo: 41,
  hat: 42,
  tommid: 45,
  ohat: 46,
  tomhi: 48,
  crash: 49,
  ride: 51,
  shaker: 70,
};

/** Scale-key layout shared by phone keys and desktop's input monitor (top row first, same order). */
export function scaleKeyItems(base: number, key: number, scale: Parameters<typeof rowNotes>[2]): { pitch: number; row: number; label: string; sub: string }[] {
  return rowNotes(base, key, scale, ROWS)
    .map((pitch, row) => ({ pitch, row, label: KEYS[mod12(pitch)]!, sub: `${KEYS[mod12(pitch)]!}${Math.floor(pitch / 12) - 1}` }))
    .reverse();
}

/** Phone drum pads matching the exact visible rows of the desktop's drum track (never hidden rows). */
export function controllerDrumPads(rows: readonly { id: string; label: string }[]): { row: string; label: string; note: number }[] {
  return rows.slice(0, 24).map((r) => ({ row: r.id, label: r.label || r.id, note: CANONICAL_DRUM_NOTE[r.id] ?? 36 }));
}

/** The twelve pads shown on the phone controller, in a 4x3 grid (top row first). */
export const CONTROLLER_PAD_NOTES: { note: number; label: string }[] = [
  { note: 49, label: 'Crash' },
  { note: 51, label: 'Ride' },
  { note: 39, label: 'Clap' },
  { note: 46, label: 'Open hat' },
  { note: 48, label: 'Hi tom' },
  { note: 45, label: 'Mid tom' },
  { note: 41, label: 'Low tom' },
  { note: 37, label: 'Rim' },
  { note: 42, label: 'Closed hat' },
  { note: 38, label: 'Snare' },
  { note: 36, label: 'Kick' },
  { note: 76, label: 'Shaker' },
];

/** Scientific pitch label for a MIDI note: 60 -> C4, 61 -> C#4. */
export function midiNoteLabel(note: number): string {
  const n = clampInt(note, 0, 127);
  return KEYS[mod12(n)]! + (Math.floor(n / 12) - 1);
}

/* ---------- Chord pads ---------- */

/** Seven diatonic triads for the song's key and scale, voiced in a comfortable octave-4 register. */
export function chordPads(song: Song): { label: string; notes: number[] }[] {
  const pads: { label: string; notes: number[] }[] = [];
  for (let deg = 0; deg < 7; deg++) {
    const chord = chordAt(deg, song.key, song.scale);
    const [r, t, f] = chord.semis;
    let root = 60 + keyOffset(song.key) + r;
    while (root > 71) root -= 12;
    const offsets = [0, t - r, f - r];
    while (root + offsets[2]! > 76) root -= 12;
    pads.push({ label: chord.name, notes: offsets.map((o) => root + o) });
  }
  return pads;
}

/* ---------- Phone controller wire contract ---------- */

export interface ControllerSpec {
  targetTrackId: string | null;
  tracks: { id: string; label: string; kind: 'drum' | 'notes'; ink: string }[];
  chords: { label: string; notes: number[] }[];
  /** Bar index (0-based) of the block currently targeted on desktop. */
  targetBar?: number;
  /** Human label of the target block on desktop, e.g. "Lead · bars 1–2". */
  blockLabel?: string;
  /** The exact scale-row pitches (low to high) of the target note block on desktop. */
  scaleNotes?: number[];
  /** The visible drum rows of the target drum track; phone pads are drawn from these. */
  drums?: { row: string; label: string; note: number }[];
  /** Song tempo (BPM). */
  bpm?: number;
  /** Desktop transport playing right now. */
  playing?: boolean;
  /** Key and scale label, e.g. "A minor". */
  keyLabel?: string;
  /** Desktop Record loop speed (0.5 or 1). */
  recordRate?: number;
  /** Target block length in bars. */
  blockBars?: number;
  /** Whether the target block is muted. */
  blockMuted?: boolean;
  /** Compact one-line Strudel code of the target block (same writer as Code view). */
  blockMini?: string;
  /** Compact pattern mirror of the target block, top-to-bottom like desktop's notes grid. */
  mirror?: {
    stepsPerBar: number;
    bars: number;
    rows: { label: string; cells: string }[];
  };
  /** All blocks on the target track so phone can switch blocks on desktop directly. */
  trackBlocks?: { bar: number; bars: number }[];
}

export type PhoneMessage =
  | { t: 'noteon'; m: number; v: number; r?: string | number }
  | { t: 'noteoff'; m: number; r?: string | number }
  | { t: 'cc'; k: number; v: number }
  | { t: 'track'; id: string }
  | { t: 'block'; trackId: string; bar: number }
  | { t: 'transport'; on: boolean }
  | { t: 'rate'; value: number }
  | { t: 'move'; id: string }
  | { t: 'rec'; on: boolean }
  | { t: 'recState'; on: boolean; label?: string }
  | { t: 'tick'; bar: number; playing: boolean }
  | { t: 'hello' }
  | { t: 'spec'; spec: ControllerSpec }
  | { t: 'active'; notes: number[] };

/** Pure compact block snapshot for the phone's live mini-grid (top row = highest note, like NotesEditor). */
export function blockMirrorFor(song: Song, track: Track, block: Block): NonNullable<ControllerSpec['mirror']> {
  const stepsPerBar = gridOf(song, block);
  const total = stepsPerBar * block.bars;
  const rows = gridRows(song, track).map((r) => {
    const lane = laneOf(block.pattern, r.key) ?? [];
    let cells = '';
    for (let i = 0; i < total; i++) {
      const v = lane[i] ?? 0;
      cells += isOnset(v) ? 'x' : v === HOLD ? '-' : '.';
    }
    return { label: r.label, cells };
  });
  return { stepsPerBar, bars: block.bars, rows };
}

/** One-line Strudel code for the phone's pattern strip (uses the canonical block writer). */
export function blockMiniLine(song: Song, track: Track, block: Block): string {
  const text = (block.code ?? writeBlock(song, track, block)).replace(/\s+/g, ' ').trim();
  return text.length > 1800 ? text.slice(0, 1800) : text;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isIntIn(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
}

function isUnit(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isFiniteNumberArray(v: unknown): v is number[] {
  return Array.isArray(v) && v.every(isFiniteNumber);
}

function isTrackSpec(v: unknown): boolean {
  return isRecord(v)
    && typeof v.id === 'string'
    && typeof v.label === 'string'
    && (v.kind === 'drum' || v.kind === 'notes')
    && typeof v.ink === 'string';
}

function isChordSpec(v: unknown): boolean {
  return isRecord(v) && typeof v.label === 'string' && isFiniteNumberArray(v.notes);
}

function isRowHint(v: unknown): boolean {
  if (v === undefined) return true;
  return isIntIn(v, 0, 63) || (typeof v === 'string' && v.length >= 1 && v.length <= 32);
}

function isDrumPadSpec(v: unknown): boolean {
  return isRecord(v)
    && typeof v.row === 'string' && v.row.length >= 1 && v.row.length <= 32
    && typeof v.label === 'string' && v.label.length <= 60
    && isIntIn(v.note, 0, 127);
}

function isMirrorRow(v: unknown): boolean {
  return isRecord(v)
    && typeof v.label === 'string' && v.label.length <= 40
    && typeof v.cells === 'string' && v.cells.length <= 512 && /^[x\-.]*$/.test(v.cells);
}

function isMirrorSpec(v: unknown): boolean {
  return isRecord(v)
    && isIntIn(v.stepsPerBar, 1, 64)
    && isIntIn(v.bars, 1, 16)
    && Array.isArray(v.rows) && v.rows.length <= 32 && v.rows.every(isMirrorRow);
}

function isBlockChipSpec(v: unknown): boolean {
  return isRecord(v) && isIntIn(v.bar, 0, 999) && isIntIn(v.bars, 1, 32);
}

function isControllerSpec(v: unknown): v is ControllerSpec {
  if (!isRecord(v)) return false;
  if (!(v.targetTrackId === null || typeof v.targetTrackId === 'string')) return false;
  if (v.targetBar !== undefined && !isIntIn(v.targetBar, 0, 999)) return false;
  if (v.blockLabel !== undefined && (typeof v.blockLabel !== 'string' || v.blockLabel.length > 120)) return false;
  if (v.scaleNotes !== undefined && !(Array.isArray(v.scaleNotes) && v.scaleNotes.length <= 32 && v.scaleNotes.every((n) => isIntIn(n, 0, 127)))) return false;
  if (v.drums !== undefined && !(Array.isArray(v.drums) && v.drums.length <= 24 && v.drums.every(isDrumPadSpec))) return false;
  if (v.bpm !== undefined && !(typeof v.bpm === 'number' && Number.isFinite(v.bpm) && v.bpm >= 30 && v.bpm <= 300)) return false;
  if (v.playing !== undefined && typeof v.playing !== 'boolean') return false;
  if (v.keyLabel !== undefined && (typeof v.keyLabel !== 'string' || v.keyLabel.length > 40)) return false;
  if (v.recordRate !== undefined && !(typeof v.recordRate === 'number' && v.recordRate >= 0.25 && v.recordRate <= 2)) return false;
  if (v.blockBars !== undefined && !isIntIn(v.blockBars, 1, 16)) return false;
  if (v.blockMuted !== undefined && typeof v.blockMuted !== 'boolean') return false;
  if (v.blockMini !== undefined && (typeof v.blockMini !== 'string' || v.blockMini.length > 2000)) return false;
  if (v.mirror !== undefined && !isMirrorSpec(v.mirror)) return false;
  if (v.trackBlocks !== undefined && !(Array.isArray(v.trackBlocks) && v.trackBlocks.length <= 64 && v.trackBlocks.every(isBlockChipSpec))) return false;
  return Array.isArray(v.tracks)
    && v.tracks.every(isTrackSpec)
    && Array.isArray(v.chords)
    && v.chords.every(isChordSpec);
}

/** Strict runtime guard for phone-to-desktop DataChannel messages; malformed payloads never reach audio. */
export function isPhoneMessage(v: unknown): v is PhoneMessage {
  if (!isRecord(v)) return false;
  switch (v.t) {
    case 'noteon':
      return isIntIn(v.m, 0, 127) && isIntIn(v.v, 1, 127) && isRowHint(v.r);
    case 'noteoff':
      return isIntIn(v.m, 0, 127) && isRowHint(v.r);
    case 'cc':
      return isIntIn(v.k, 0, 127) && isUnit(v.v);
    case 'track':
      return typeof v.id === 'string' && v.id.length <= 64;
    case 'block':
      return typeof v.trackId === 'string' && v.trackId.length >= 1 && v.trackId.length <= 64 && isIntIn(v.bar, 0, 999);
    case 'transport':
      return typeof v.on === 'boolean';
    case 'rate':
      return v.value === 0.5 || v.value === 1;
    case 'move':
      return typeof v.id === 'string' && v.id.length >= 1 && v.id.length <= 32;
    case 'tick':
      return isFiniteNumber(v.bar) && v.bar >= 0 && v.bar <= 100000 && typeof v.playing === 'boolean';
    case 'rec':
      return typeof v.on === 'boolean';
    case 'recState':
      return typeof v.on === 'boolean' && (v.label === undefined || (typeof v.label === 'string' && v.label.length <= 120));
    case 'hello':
      return true;
    case 'spec':
      return isControllerSpec(v.spec);
    case 'active':
      return isFiniteNumberArray(v.notes);
    default:
      return false;
  }
}
