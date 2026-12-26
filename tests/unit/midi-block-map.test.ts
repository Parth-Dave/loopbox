import { describe, expect, it } from 'vitest';
import { CANONICAL_DRUM_NOTE, controllerDrumPads, isPhoneMessage } from '../../web/src/core/midi';

describe('phone controller row-accurate mapping', () => {
  it('builds drum pads from the visible desktop rows only, with canonical GM notes', () => {
    const classic = [
      { id: 'kick', label: 'Kick' },
      { id: 'snare', label: 'Snare' },
      { id: 'hat', label: 'Closed hat' },
      { id: 'ohat', label: 'Open hat' },
      { id: 'crash', label: 'Crash' },
    ];
    const pads = controllerDrumPads(classic);
    expect(pads.map((p) => p.row)).toEqual(['kick', 'snare', 'hat', 'ohat', 'crash']);
    expect(pads.map((p) => p.note)).toEqual([36, 38, 42, 46, 49]);
    // Hidden kit rows (rim, shaker, toms) never appear unless desktop shows them.
    expect(pads.some((p) => p.row === 'rim' || p.row === 'shaker')).toBe(false);
    expect(CANONICAL_DRUM_NOTE.snare).toBe(38);
  });

  it('accepts optional exact row hints on noteon/noteoff and rejects invalid ones', () => {
    expect(isPhoneMessage({ t: 'noteon', m: 60, v: 100, r: 3 })).toBe(true);
    expect(isPhoneMessage({ t: 'noteon', m: 36, v: 100, r: 'kick' })).toBe(true);
    expect(isPhoneMessage({ t: 'noteoff', m: 60, r: 7 })).toBe(true);
    expect(isPhoneMessage({ t: 'noteoff', m: 60 })).toBe(true);
    expect(isPhoneMessage({ t: 'noteon', m: 60, v: 100, r: -1 })).toBe(false);
    expect(isPhoneMessage({ t: 'noteon', m: 60, v: 100, r: 99 })).toBe(false);
    expect(isPhoneMessage({ t: 'noteon', m: 60, v: 100, r: {} })).toBe(false);
  });

  it('validates extended ControllerSpec block/scale/pad fields', () => {
    const base = {
      targetTrackId: 't1',
      tracks: [{ id: 't1', label: 'Lead', kind: 'notes', ink: 'marigold' }],
      chords: [{ label: 'Am', notes: [57, 60, 64] }],
      targetBar: 4,
      blockLabel: 'Lead · bar 5',
      scaleNotes: [57, 59, 60, 62, 64, 65, 67, 69],
      drums: [],
    };
    expect(isPhoneMessage({ t: 'spec', spec: base })).toBe(true);
    expect(isPhoneMessage({ t: 'spec', spec: { ...base, targetBar: -1 } })).toBe(false);
    expect(isPhoneMessage({ t: 'spec', spec: { ...base, scaleNotes: [200] } })).toBe(false);
    expect(isPhoneMessage({ t: 'spec', spec: { ...base, blockLabel: 'x'.repeat(200) } })).toBe(false);
  });
});
