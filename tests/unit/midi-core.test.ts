import { describe, expect, it } from 'vitest';
import {
  CONTROLLER_PAD_NOTES,
  GM_DRUM_ROWS,
  ccBytes,
  chordPads,
  drumRowForMidi,
  isPhoneMessage,
  midiNoteLabel,
  noteOffBytes,
  noteOnBytes,
  parseMidi,
  type ControllerSpec,
} from '../../web/src/core/midi';
import { SCALES, chordAt, type ScaleId } from '../../web/src/core/theory';
import { defaultSong } from '../../web/src/core/song/actions';

const KIT_ROWS = ['kick', 'snare', 'clap', 'hat', 'ohat', 'tomlo', 'tommid', 'tomhi', 'rim', 'crash', 'ride', 'shaker'];

describe('parseMidi', () => {
  it('parses note on and note off on every channel', () => {
    expect(parseMidi([0x90, 60, 100])).toEqual({ type: 'noteon', note: 60, velocity: 100 / 127, channel: 0 });
    expect(parseMidi([0x9f, 64, 127])).toEqual({ type: 'noteon', note: 64, velocity: 1, channel: 15 });
    expect(parseMidi([0x80, 60, 64])).toEqual({ type: 'noteoff', note: 60, velocity: 64 / 127, channel: 0 });
    expect(parseMidi([0x85, 42, 0])).toEqual({ type: 'noteoff', note: 42, velocity: 0, channel: 5 });
  });

  it('converts note on with velocity zero into a note off with zero velocity', () => {
    expect(parseMidi([0x90, 60, 0])).toEqual({ type: 'noteoff', note: 60, velocity: 0, channel: 0 });
    expect(parseMidi([0x93, 36, 0])).toEqual({ type: 'noteoff', note: 36, velocity: 0, channel: 3 });
  });

  it('parses control changes and sustain pedal (CC 64)', () => {
    expect(parseMidi([0xb0, 1, 127])).toEqual({ type: 'cc', cc: 1, value: 1, channel: 0 });
    expect(parseMidi([0xb2, 7, 64])).toEqual({ type: 'cc', cc: 7, value: 64 / 127, channel: 2 });
    expect(parseMidi([0xb0, 64, 127])).toEqual({ type: 'sustain', on: true, channel: 0 });
    expect(parseMidi([0xb1, 64, 64])).toEqual({ type: 'sustain', on: true, channel: 1 });
    expect(parseMidi([0xb1, 64, 63])).toEqual({ type: 'sustain', on: false, channel: 1 });
    expect(parseMidi([0xbf, 64, 0])).toEqual({ type: 'sustain', on: false, channel: 15 });
  });

  it('parses pitch bend into a signed value around 0', () => {
    expect(parseMidi([0xe0, 0, 64])).toEqual({ type: 'pitchbend', value: 0, channel: 0 });
    expect(parseMidi([0xe0, 0, 0])).toEqual({ type: 'pitchbend', value: -8192, channel: 0 });
    expect(parseMidi([0xe0, 127, 127])).toEqual({ type: 'pitchbend', value: 8191, channel: 0 });
    expect(parseMidi([0xe7, 0, 32])).toEqual({ type: 'pitchbend', value: -4096, channel: 7 });
  });

  it('ignores sysex, realtime, system, data bytes, two-byte messages and unsupported channel messages', () => {
    expect(parseMidi([0xf0, 0x7e, 0x7f, 0xf7])).toBeNull();
    expect(parseMidi([0xf8])).toBeNull();
    expect(parseMidi([0xfe])).toBeNull();
    expect(parseMidi([0xff, 0, 0])).toBeNull();
    expect(parseMidi([0x40, 0, 0])).toBeNull();
    expect(parseMidi([0x00, 0, 0])).toBeNull();
    expect(parseMidi([0xc0, 5])).toBeNull();
    expect(parseMidi([0xd0, 64])).toBeNull();
    expect(parseMidi([0xa0, 60, 40])).toBeNull();
  });

  it('returns null for short and empty input and never throws on weird values', () => {
    expect(parseMidi([])).toBeNull();
    expect(parseMidi([0x90])).toBeNull();
    expect(parseMidi([0x90, 60])).toBeNull();
    expect(parseMidi([0xb0, 64])).toBeNull();
    expect(parseMidi([0xe0, 0])).toBeNull();
    expect(parseMidi(null as unknown as ArrayLike<number>)).toBeNull();
    expect(parseMidi(undefined as unknown as ArrayLike<number>)).toBeNull();
    expect(() => parseMidi([0x90, Number.NaN, Number.POSITIVE_INFINITY])).not.toThrow();
    const weird = parseMidi([0x90, Number.NaN, Number.POSITIVE_INFINITY]);
    if (weird && 'note' in weird && 'velocity' in weird) {
      expect(Number.isFinite(weird.note)).toBe(true);
      expect(Number.isFinite(weird.velocity)).toBe(true);
    }
    expect(parseMidi([0x90, -5, 999])).toEqual({ type: 'noteon', note: 0, velocity: 1, channel: 0 });
    expect(parseMidi([0x90, 200, 50])).toEqual({ type: 'noteon', note: 127, velocity: 50 / 127, channel: 0 });
    expect(parseMidi([Number.NaN, 60, 100])).toBeNull();
  });
});

describe('byte encoders', () => {
  it('encodes note on with the expected bytes and round-trips through parseMidi', () => {
    expect(noteOnBytes(60, 1)).toEqual([0x90, 60, 127]);
    expect(noteOnBytes(60, 100 / 127)).toEqual([0x90, 60, 100]);
    expect(noteOnBytes(60, 1, 2)[0]).toBe(0x92);
    expect(parseMidi(noteOnBytes(60, 100 / 127))).toEqual({ type: 'noteon', note: 60, velocity: 100 / 127, channel: 0 });
    expect(parseMidi(noteOnBytes(64, 1, 15))).toEqual({ type: 'noteon', note: 64, velocity: 1, channel: 15 });
  });

  it('clamps notes, velocities and channels', () => {
    expect(noteOnBytes(-10, 2)).toEqual([0x90, 0, 127]);
    expect(noteOnBytes(200, 0.01)).toEqual([0x90, 127, 1]);
    expect(noteOnBytes(60.4, 0.5, 30)).toEqual([0x9f, 60, 64]);
    expect(noteOnBytes(60, 0.5, -3)).toEqual([0x90, 60, 64]);
    expect(noteOffBytes(-1, 20)).toEqual([0x8f, 0, 0]);
    expect(ccBytes(200, 2, 40)).toEqual([0xbf, 127, 127]);
    expect(ccBytes(-3, -1, -1)).toEqual([0xb0, 0, 0]);
  });

  it('turns zero velocity into a proper note off', () => {
    const bytes = noteOnBytes(60, 0);
    expect(bytes).toEqual([0x80, 60, 0]);
    expect(bytes).toEqual(noteOffBytes(60));
    expect(parseMidi(bytes)).toEqual({ type: 'noteoff', note: 60, velocity: 0, channel: 0 });
    expect(parseMidi(noteOnBytes(36, -0.5, 4))).toEqual({ type: 'noteoff', note: 36, velocity: 0, channel: 4 });
  });

  it('encodes note off and control changes and round-trips through parseMidi', () => {
    expect(noteOffBytes(36)).toEqual([0x80, 36, 0]);
    expect(noteOffBytes(36, 5)).toEqual([0x85, 36, 0]);
    expect(parseMidi(noteOffBytes(36, 5))).toEqual({ type: 'noteoff', note: 36, velocity: 0, channel: 5 });
    expect(ccBytes(1, 1)).toEqual([0xb0, 1, 127]);
    expect(ccBytes(1, 0.5)).toEqual([0xb0, 1, 64]);
    expect(parseMidi(ccBytes(1, 0.5))).toEqual({ type: 'cc', cc: 1, value: 64 / 127, channel: 0 });
    expect(parseMidi(ccBytes(64, 1, 3))).toEqual({ type: 'sustain', on: true, channel: 3 });
    expect(parseMidi(ccBytes(64, 0, 3))).toEqual({ type: 'sustain', on: false, channel: 3 });
  });
});

describe('GM drum mapping and labels', () => {
  it('maps every GM entry to a real Loopbox kit row id', () => {
    for (const [note, row] of Object.entries(GM_DRUM_ROWS)) {
      expect(KIT_ROWS, `note ${note}`).toContain(row);
    }
  });

  it('maps standard GM drum notes as expected', () => {
    expect(GM_DRUM_ROWS[35]).toBe('kick');
    expect(GM_DRUM_ROWS[36]).toBe('kick');
    expect(GM_DRUM_ROWS[37]).toBe('rim');
    expect(GM_DRUM_ROWS[38]).toBe('snare');
    expect(GM_DRUM_ROWS[40]).toBe('snare');
    expect(GM_DRUM_ROWS[39]).toBe('clap');
    expect(GM_DRUM_ROWS[42]).toBe('hat');
    expect(GM_DRUM_ROWS[44]).toBe('hat');
    expect(GM_DRUM_ROWS[46]).toBe('ohat');
    expect(GM_DRUM_ROWS[41]).toBe('tomlo');
    expect(GM_DRUM_ROWS[43]).toBe('tomlo');
    expect(GM_DRUM_ROWS[45]).toBe('tommid');
    expect(GM_DRUM_ROWS[47]).toBe('tommid');
    expect(GM_DRUM_ROWS[48]).toBe('tomhi');
    expect(GM_DRUM_ROWS[50]).toBe('tomhi');
    expect(GM_DRUM_ROWS[49]).toBe('crash');
    expect(GM_DRUM_ROWS[57]).toBe('crash');
    expect(GM_DRUM_ROWS[51]).toBe('ride');
    expect(GM_DRUM_ROWS[53]).toBe('ride');
    expect(GM_DRUM_ROWS[70]).toBe('shaker');
    expect(GM_DRUM_ROWS[76]).toBe('shaker');
    expect(drumRowForMidi(36)).toBe('kick');
    expect(drumRowForMidi(76)).toBe('shaker');
    expect(drumRowForMidi(1)).toBe('kick');
    expect(drumRowForMidi(120)).toBe('kick');
  });

  it('offers twelve controller pads covering twelve distinct kit rows', () => {
    expect(CONTROLLER_PAD_NOTES).toHaveLength(12);
    expect(CONTROLLER_PAD_NOTES.map((p) => p.note)).toEqual([49, 51, 39, 46, 48, 45, 41, 37, 42, 38, 36, 76]);
    expect(CONTROLLER_PAD_NOTES.map((p) => p.label)).toEqual([
      'Crash', 'Ride', 'Clap', 'Open hat', 'Hi tom', 'Mid tom',
      'Low tom', 'Rim', 'Closed hat', 'Snare', 'Kick', 'Shaker',
    ]);
    const rows = CONTROLLER_PAD_NOTES.map((p) => drumRowForMidi(p.note));
    for (const p of CONTROLLER_PAD_NOTES) expect(GM_DRUM_ROWS[p.note]).toBeDefined();
    expect(new Set(rows).size).toBe(12);
  });

  it('labels MIDI notes with scientific pitch names', () => {
    expect(midiNoteLabel(60)).toBe('C4');
    expect(midiNoteLabel(61)).toBe('C#4');
    expect(midiNoteLabel(69)).toBe('A4');
    expect(midiNoteLabel(58)).toBe('Bb3');
    expect(midiNoteLabel(0)).toBe('C-1');
    expect(midiNoteLabel(127)).toBe('G9');
  });
});

describe('chordPads', () => {
  it('returns seven ascending triads for the default song matching chordAt', () => {
    const song = defaultSong();
    const pads = chordPads(song);
    expect(pads).toHaveLength(7);
    expect(pads[0]).toEqual({ label: 'Am', notes: [57, 60, 64] });
    for (let deg = 0; deg < 7; deg++) {
      const chord = chordAt(deg, song.key, song.scale);
      const pad = pads[deg]!;
      expect(pad.label).toBe(chord.name);
      expect(pad.notes).toHaveLength(3);
      for (const n of pad.notes) {
        expect(Number.isInteger(n)).toBe(true);
        expect(n).toBeGreaterThanOrEqual(48);
        expect(n).toBeLessThanOrEqual(76);
      }
      expect(pad.notes[0]!).toBeLessThan(pad.notes[1]!);
      expect(pad.notes[1]!).toBeLessThan(pad.notes[2]!);
      expect(pad.notes.map((n) => ((n % 12) + 12) % 12)).toEqual(chord.pcs);
    }
  });

  it('stays ascending and in register for every key and scale', () => {
    const base = defaultSong();
    const scales = Object.keys(SCALES) as ScaleId[];
    for (let key = 0; key < 12; key++) {
      for (const scale of scales) {
        const pads = chordPads({ ...base, key, scale });
        expect(pads).toHaveLength(7);
        for (let deg = 0; deg < 7; deg++) {
          const chord = chordAt(deg, key, scale);
          const pad = pads[deg]!;
          expect(pad.label).toBe(chord.name);
          expect(pad.notes).toHaveLength(3);
          expect(pad.notes[0]!).toBeLessThan(pad.notes[1]!);
          expect(pad.notes[1]!).toBeLessThan(pad.notes[2]!);
          expect(pad.notes[0]!).toBeGreaterThanOrEqual(48);
          expect(pad.notes[2]!).toBeLessThanOrEqual(76);
          expect(pad.notes.map((n) => ((n % 12) + 12) % 12)).toEqual(chord.pcs);
        }
      }
    }
  });
});

describe('isPhoneMessage', () => {
  const validSpec: ControllerSpec = {
    targetTrackId: 'track-1',
    tracks: [
      { id: 'track-1', label: 'Drums', kind: 'drum', ink: 'cobalt' },
      { id: 'track-2', label: 'Bass', kind: 'notes', ink: 'amber' },
    ],
    chords: [{ label: 'Am', notes: [57, 60, 64] }],
  };

  it('accepts every valid message variant', () => {
    expect(isPhoneMessage({ t: 'noteon', m: 60, v: 100 })).toBe(true);
    expect(isPhoneMessage({ t: 'noteon', m: 0, v: 1 })).toBe(true);
    expect(isPhoneMessage({ t: 'noteon', m: 127, v: 127 })).toBe(true);
    expect(isPhoneMessage({ t: 'noteoff', m: 60 })).toBe(true);
    expect(isPhoneMessage({ t: 'noteoff', m: 0 })).toBe(true);
    expect(isPhoneMessage({ t: 'noteoff', m: 127 })).toBe(true);
    expect(isPhoneMessage({ t: 'cc', k: 1, v: 0.5 })).toBe(true);
    expect(isPhoneMessage({ t: 'cc', k: 64, v: 0 })).toBe(true);
    expect(isPhoneMessage({ t: 'cc', k: 127, v: 1 })).toBe(true);
    expect(isPhoneMessage({ t: 'track', id: 'track-2' })).toBe(true);
    expect(isPhoneMessage({ t: 'hello' })).toBe(true);
    expect(isPhoneMessage({ t: 'spec', spec: validSpec })).toBe(true);
    expect(isPhoneMessage({
      t: 'spec',
      spec: { targetTrackId: null, tracks: [], chords: [] },
    })).toBe(true);
    expect(isPhoneMessage({ t: 'active', notes: [60, 64, 67] })).toBe(true);
    expect(isPhoneMessage({ t: 'active', notes: [] })).toBe(true);
  });

  it('ignores harmless extra fields on valid messages', () => {
    expect(isPhoneMessage({ t: 'noteon', m: 60, v: 100, extra: 'ignored', nested: { bad: true } })).toBe(true);
    expect(isPhoneMessage({ t: 'noteoff', m: 60, v: 'ignored' })).toBe(true);
    expect(isPhoneMessage({ t: 'hello', junk: 123 })).toBe(true);
    expect(isPhoneMessage({ t: 'spec', spec: { ...validSpec, future: 'ok' } })).toBe(true);
  });

  it('rejects non-objects, unknown types and missing discriminants', () => {
    for (const bad of [null, undefined, 0, 42, '', 'hello', true, [], ['noteon'], {}, { t: 1 }, { t: 'bogus' }, { t: 'NOTEON' }]) {
      expect(isPhoneMessage(bad), JSON.stringify(bad)).toBe(false);
    }
  });

  it('rejects malformed note messages', () => {
    const bad: unknown[] = [
      { t: 'noteon' },
      { t: 'noteon', m: 60 },
      { t: 'noteon', v: 100 },
      { t: 'noteon', m: '60', v: 100 },
      { t: 'noteon', m: 60, v: '100' },
      { t: 'noteon', m: 60, v: 0 },
      { t: 'noteon', m: 60, v: -1 },
      { t: 'noteon', m: 60, v: 128 },
      { t: 'noteon', m: 60, v: 0.5 },
      { t: 'noteon', m: 60, v: Number.NaN },
      { t: 'noteon', m: 60, v: Number.POSITIVE_INFINITY },
      { t: 'noteon', m: -1, v: 100 },
      { t: 'noteon', m: 128, v: 100 },
      { t: 'noteon', m: 999, v: 100 },
      { t: 'noteon', m: 60.5, v: 100 },
      { t: 'noteon', m: Number.NaN, v: 100 },
      { t: 'noteoff' },
      { t: 'noteoff', m: '60' },
      { t: 'noteoff', m: -1 },
      { t: 'noteoff', m: 128 },
      { t: 'noteoff', m: 60.5 },
      { t: 'noteoff', m: Number.NaN },
    ];
    for (const msg of bad) expect(isPhoneMessage(msg), JSON.stringify(msg)).toBe(false);
  });

  it('rejects malformed control change messages', () => {
    const bad: unknown[] = [
      { t: 'cc' },
      { t: 'cc', k: 1 },
      { t: 'cc', v: 0.5 },
      { t: 'cc', k: '1', v: 0.5 },
      { t: 'cc', k: 1, v: '0.5' },
      { t: 'cc', k: 1, v: -0.01 },
      { t: 'cc', k: 1, v: 1.01 },
      { t: 'cc', k: 1, v: Number.NaN },
      { t: 'cc', k: 1, v: Number.POSITIVE_INFINITY },
      { t: 'cc', k: -1, v: 0.5 },
      { t: 'cc', k: 128, v: 0.5 },
      { t: 'cc', k: 1.5, v: 0.5 },
    ];
    for (const msg of bad) expect(isPhoneMessage(msg), JSON.stringify(msg)).toBe(false);
  });

  it('rejects malformed track, spec and active messages', () => {
    const bad: unknown[] = [
      { t: 'track' },
      { t: 'track', id: 12 },
      { t: 'track', id: null },
      { t: 'spec' },
      { t: 'spec', spec: null },
      { t: 'spec', spec: [] },
      { t: 'spec', spec: 'x' },
      { t: 'spec', spec: { ...validSpec, targetTrackId: 5 } },
      { t: 'spec', spec: { ...validSpec, targetTrackId: undefined } },
      { t: 'spec', spec: { targetTrackId: null, tracks: {}, chords: [] } },
      { t: 'spec', spec: { targetTrackId: null, tracks: null, chords: [] } },
      { t: 'spec', spec: { targetTrackId: null, tracks: [{ id: 'a', label: 'A', kind: 'synth', ink: 'x' }], chords: [] } },
      { t: 'spec', spec: { targetTrackId: null, tracks: [{ id: 'a', label: 'A', kind: 'drum' }], chords: [] } },
      { t: 'spec', spec: { targetTrackId: null, tracks: [{ id: 1, label: 'A', kind: 'drum', ink: 'x' }], chords: [] } },
      { t: 'spec', spec: { targetTrackId: null, tracks: [], chords: 'none' } },
      { t: 'spec', spec: { targetTrackId: null, tracks: [], chords: [{ label: 'Am', notes: 'x' }] } },
      { t: 'spec', spec: { targetTrackId: null, tracks: [], chords: [{ label: 'Am', notes: [60, '64'] }] } },
      { t: 'spec', spec: { targetTrackId: null, tracks: [], chords: [{ notes: [60] }] } },
      { t: 'spec', spec: { targetTrackId: null, tracks: [], chords: [{ label: 7, notes: [60] }] } },
      { t: 'active' },
      { t: 'active', notes: '60,64' },
      { t: 'active', notes: {} },
      { t: 'active', notes: [60, '64'] },
      { t: 'active', notes: [60, Number.NaN] },
      { t: 'active', notes: [Number.POSITIVE_INFINITY] },
    ];
    for (const msg of bad) expect(isPhoneMessage(msg), JSON.stringify(msg)).toBe(false);
  });
});
