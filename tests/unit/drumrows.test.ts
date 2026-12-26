/* Drum rows and starting an instrument on a sound (docs/redesign/12, DEC-025). */
import { describe, expect, it } from 'vitest';
import { Sequencer } from '../../web/src/core/audio/sequencer';
import { extraPlan } from '../../web/src/core/audio/instruments/drums';
import { INSTRUMENTS, kitOf } from '../../web/src/core/audio/instruments/registry';
import { PARAMS } from '../../web/src/core/audio/instruments/params';
import type { DrumInstrument } from '../../web/src/core/audio/instruments/types';
import {
  addBar, addTrack, defaultSong, editBlock, rollBlock, saveMySound, setDrumRow, setGroove, setSoundParam, setStep, shownRows, shownSections,
} from '../../web/src/core/song/actions';
import { commands } from '../../web/src/core/song/commands';
import { IDS } from '../../web/src/core/song/ids';
import { readSong } from '../../web/src/core/song/read';
import { readShare, writeShare } from '../../web/src/core/song/share';
import { packTrack } from '../../web/src/core/song/stored';
import type { Song } from '../../web/src/core/song/types';
import saved from './fixtures/share-ids.json';
import { seeded } from './helpers/legacy';

const kit = INSTRUMENTS.drums as DrumInstrument;
const CLASSIC = ['ohat', 'hat', 'clap', 'snare', 'kick'];
const NEW_ROWS = ['tomlo', 'tommid', 'tomhi', 'rim', 'crash', 'ride', 'shaker'];

const STANDARD = ['crash', 'ride', 'ohat', 'hat', 'clap', 'snare', 'tomhi', 'tommid', 'tomlo', 'kick'];

function drumsOf(song: Song) {
  return song.tracks.find((t) => t.type === 'drums')!;
}

/** A song whose drums show the classic five, as songs made before drum rows do (no rows field). */
function classic(): Song {
  let song = defaultSong();
  const t = drumsOf(song);
  for (const r of t.rows ?? []) if (!CLASSIC.includes(r)) song = setDrumRow(song, t.id, r, false);
  return song;
}

function open(text: string): Song {
  const r = readShare(text);
  if (!r.ok) throw new Error('refused: ' + r.reason);
  expect(r.notices).toEqual([]);
  return r.song;
}

function heardRows(song: Song): string[] {
  const seq = new Sequencer();
  seq.reset(0);
  const out: string[] = [];
  for (let i = 0; i < song.stepsPerBar; i++) {
    seq.advance(song);
    for (const e of seq.events(song)) if (typeof e.what === 'string') out.push(`${i}:${e.what}`);
  }
  return out;
}

describe('the kit', () => {
  it('has twelve drums in kit order, with the classic five as the default rows', () => {
    expect(kitOf(kit).map((r) => r.id)).toEqual(['crash', 'ride', 'ohat', 'hat', 'shaker', 'clap', 'rim', 'snare', 'tomhi', 'tommid', 'tomlo', 'kick']);
    expect(kit.rows.map((r) => r.id)).toEqual(CLASSIC);
    expect(kit.groups!.flatMap((g) => g.rows)).toEqual(kitOf(kit).map((r) => r.id));
  });

  it('gives every drum and every new setting a share number, and keeps the saved numbers', () => {
    for (const r of kitOf(kit)) expect((IDS.drumRow as Record<string, number>)[r.id], r.id).toBeDefined();
    for (const c of kit.controls) expect((IDS.setting as Record<string, number>)[c.key], c.key).toBeDefined();
    for (const [table, list] of Object.entries(saved)) {
      for (const [id, n] of Object.entries(list as Record<string, number>)) expect((IDS as Record<string, Record<string, number>>)[table]![id], `${table}/${id}`).toBe(n);
    }
    const numbers = Object.values(IDS.drumRow);
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it('describes every new setting in plain words', () => {
    for (const key of ['tomPitch', 'tomLen', 'tomVol', 'rimTone', 'rimVol', 'shakerLen', 'shakerVol', 'crashLen', 'rideLen', 'cymbalTone', 'cymbalVol']) {
      expect(PARAMS[key]?.help, key).toBeTruthy();
    }
  });

  it('keeps the ready-made kits as they were (no new setting in them)', () => {
    for (const p of Object.values(kit.presets)) for (const key of Object.keys(p)) expect(['tomPitch', 'crashLen', 'shakerLen'].includes(key)).toBe(false);
  });

  it('plans the new drums from their settings: toms tuned low to high, finite numbers', () => {
    const plan = extraPlan({});
    expect(plan.tomlo.hz).toBeLessThan(plan.tommid.hz);
    expect(plan.tommid.hz).toBeLessThan(plan.tomhi.hz);
    expect(extraPlan({ tomPitch: 1 }).tomlo.hz).toBeGreaterThan(plan.tomlo.hz);
    expect(extraPlan({ crashLen: 1 }).crash.synth.envelope.decay).toBeGreaterThan(plan.crash.synth.envelope.decay);
    expect(extraPlan({ cymbalVol: 0 }).crash.synth.volume).toBeLessThan(-90);
    expect(JSON.stringify(plan)).not.toMatch(/null|NaN/);
  });
});

describe('drum rows on a track', () => {
  it('shows a standard kit on a new Drums instrument, with shaker and rim one press away', () => {
    const t = drumsOf(defaultSong());
    expect(t.rows).toEqual(STANDARD);
    expect(shownRows(kit, t).map((r) => r.id)).toEqual(STANDARD);
    expect(addTrack(defaultSong(), 'drums', () => 0.5).tracks[1]!.rows).toEqual(STANDARD);
    expect(shownSections(kit, t).map((s) => s.id)).toEqual(['kick', 'toms', 'snare', 'clap', 'hats', 'cymbals', 'kit']);
  });

  it('starts the starter song on a crash, with the classic four-on-the-floor under it', () => {
    const p = drumsOf(defaultSong()).blocks[0]!.pattern as Record<string, number[]>;
    expect(p.crash).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(p.kick).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
    expect(Object.keys(p).sort()).toEqual(['clap', 'crash', 'hat', 'kick', 'ohat', 'snare']);
  });

  it('shows the classic five when the track has no rows field', () => {
    const t = drumsOf(classic());
    expect(t.rows).toBeUndefined();
    expect(shownRows(kit, t).map((r) => r.id)).toEqual(CLASSIC);
    expect(shownSections(kit, t).map((s) => s.id)).toEqual(['kick', 'snare', 'clap', 'hats', 'kit']);
  });

  it('adds rows in kit order, shows their sections, and leaves the field out back at the five', () => {
    let song = classic();
    const id = drumsOf(song).id;
    song = setDrumRow(song, id, 'tomlo', true);
    song = setDrumRow(song, id, 'crash', true);
    expect(drumsOf(song).rows).toEqual(['crash', 'ohat', 'hat', 'clap', 'snare', 'tomlo', 'kick']);
    expect(shownSections(kit, drumsOf(song)).map((s) => s.id)).toEqual(['kick', 'toms', 'snare', 'clap', 'hats', 'cymbals', 'kit']);
    expect(setDrumRow(song, id, 'tomlo', true)).toBe(song);
    song = setDrumRow(setDrumRow(song, id, 'tomlo', false), id, 'crash', false);
    expect('rows' in drumsOf(song)).toBe(false);
  });

  it('takes a row’s hits away with it, and Undo’s copy of the song still has them', () => {
    let song = defaultSong();
    const t = drumsOf(song);
    song = setDrumRow(song, t.id, 'tomlo', true);
    song = setStep(song, t.id, drumsOf(song).blocks[0]!.id, 'tomlo', 15, true);
    const before = song;
    expect(heardRows(song)).toContain('15:tomlo');
    song = setDrumRow(song, t.id, 'tomlo', false);
    expect(drumsOf(song).blocks[0]!.pattern).not.toHaveProperty('tomlo');
    expect(heardRows(song)).not.toContain('15:tomlo');
    expect(drumsOf(before).blocks[0]!.pattern).toHaveProperty('tomlo');
  });

  it('keeps at least one row, and ignores drums the kit does not have', () => {
    let song = defaultSong();
    const id = drumsOf(song).id;
    for (const r of STANDARD.slice(0, -1)) song = setDrumRow(song, id, r, false);
    expect(drumsOf(song).rows).toEqual(['kick']);
    expect(setDrumRow(song, id, 'kick', false)).toBe(song);
    expect(setDrumRow(song, id, 'cowbell', true)).toBe(song);
  });

  it('writes a step on a row the pattern had no lane for', () => {
    let song = defaultSong();
    const t = drumsOf(song);
    expect(t.blocks[0]!.pattern).not.toHaveProperty('ride');
    song = setStep(song, t.id, t.blocks[0]!.id, 'ride', 2, true);
    expect(heardRows(song)).toContain('2:ride');
  });

  it('says what happened', () => {
    const song = defaultSong();
    const id = drumsOf(song).id;
    const after = commands.setDrumRow.run(song, id, 'tommid', true);
    expect(commands.setDrumRow.said!(song, after, id, 'tommid', true)).toBe('Mid tom row added');
  });
});

describe('saving and sharing drum rows', () => {
  function withToms(): Song {
    let song = defaultSong();
    const id = drumsOf(song).id;
    for (const r of ['crash', 'tomhi', 'tomlo']) song = setDrumRow(song, id, r, true);
    const block = drumsOf(song).blocks[0]!.id;
    song = setStep(song, id, block, 'tomhi', 12, true);
    song = setStep(song, id, block, 'tomlo', 14, true);
    song = setStep(song, id, block, 'crash', 0, true);
    return setSoundParam(song, id, 'tomPitch', 0.8);
  }

  it('round-trips the rows, their hits and their settings through a share string', () => {
    const song = withToms();
    const back = open(writeShare(song));
    expect(drumsOf(back).rows).toEqual(drumsOf(song).rows);
    expect(drumsOf(back).sound.tomPitch).toBe(0.8);
    expect(heardRows(back)).toEqual(heardRows(song));
    expect(writeShare(back)).toBe(writeShare(song));
  });

  it('round-trips through the stored form', () => {
    const song = withToms();
    const r = readSong({ ...song, tracks: song.tracks.map(packTrack) });
    if (!r.ok) throw new Error(r.reason);
    expect(r.notices).toEqual([]);
    expect(drumsOf(r.song).rows).toEqual(drumsOf(song).rows);
    expect(heardRows(r.song)).toEqual(heardRows(song));
  });

  it('writes nothing new for a kit on the classic five', () => {
    const song = classic();
    const t = setDrumRow(setDrumRow(song, drumsOf(song).id, 'rim', true), drumsOf(song).id, 'rim', false);
    expect(writeShare(t)).toBe(writeShare(song));
  });

  it('tidies a rows list it cannot use', () => {
    const song = classic();
    const raw = { ...song, tracks: [{ ...drumsOf(song), rows: ['kick', 'kick', 7, 'tomlo'] }] };
    const r = readSong(raw);
    if (!r.ok) throw new Error(r.reason);
    expect(drumsOf(r.song).rows).toEqual(['kick', 'tomlo']);
    expect(r.notices.length).toBe(1);
  });
});

describe('adding an instrument on a sound', () => {
  it('starts on a ready-made sound', () => {
    const song = addTrack(defaultSong(), 'pad', () => 0.5, 'Organ');
    const t = song.tracks.at(-1)!;
    expect(t.soundName).toBe('Organ');
    expect(t.from).toBe('Organ');
    expect(t.sound).toEqual(INSTRUMENTS.pad!.presets.Organ);
  });

  it('starts on a saved sound', () => {
    let song = addTrack(defaultSong(), 'bass', () => 0.5);
    const bass = song.tracks.at(-1)!;
    song = setSoundParam(song, bass.id, 'glide', 0.7);
    song = saveMySound(song, bass.id, 'My 808');
    song = addTrack(song, 'bass', () => 0.5, 'My 808');
    const t = song.tracks.at(-1)!;
    expect(t.soundName).toBe('My 808');
    expect(t.sound.glide).toBe(0.7);
  });

  it('says which sound it started on', () => {
    const song = defaultSong();
    const after = commands.addInstrument.run(song, 'guitar', 'Muted');
    expect(commands.addInstrument.said!(song, after, 'guitar', 'Muted')).toBe('Guitar added, as Muted');
  });
});

it('lists every new drum as a row the share string can name', () => {
  for (const id of NEW_ROWS) expect(kitOf(kit).some((r) => r.id === id), id).toBe(true);
});

describe('pattern helpers use every shown drum row', () => {
  function fullKit(): { song: Song; id: string; block: string } {
    let song = classic();
    const id = drumsOf(song).id;
    for (const r of NEW_ROWS) song = setDrumRow(song, id, r, true);
    return { song, id, block: drumsOf(song).blocks[0]!.id };
  }
  const lanesWithHits = (song: Song): Set<string> => {
    const out = new Set<string>();
    for (const b of drumsOf(song).blocks) for (const [k, v] of Object.entries(b.pattern as Record<string, number[]>)) if (v.some(Boolean)) out.add(k);
    return out;
  };

  it('Surprise me reaches every shown row over a few tries', () => {
    const { song, id } = fullKit();
    const used = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) for (const k of lanesWithHits(rollBlock(song, id, 0, seeded(seed)))) used.add(k);
    for (const r of [...CLASSIC, ...NEW_ROWS]) expect(used.has(r), r).toBe(true);
  });

  const used = (p: Record<string, number[]>): string[] => Object.keys(p).filter((k) => p[k]!.some(Boolean)).sort();

  it('puts the new rows in their usual places: crash on the first step, toms on the last beat', () => {
    const kitSong = fullKit();
    const song = addBar(addBar(kitSong.song));
    for (let seed = 1; seed <= 60; seed++) {
      const p = drumsOf(rollBlock(song, kitSong.id, 0, seeded(seed))).blocks.find((b) => b.start === 0)!.pattern as Record<string, number[]>;
      const n = p.kick!.length;
      if (p.crash) expect(p.crash.flatMap((v, i) => (v ? [i] : [])), `seed ${seed}`).toEqual([0]);
      for (const t of ['tomhi', 'tommid', 'tomlo']) for (const [i, v] of (p[t] ?? []).entries()) if (v) expect(i, `${t} seed ${seed}`).toBeGreaterThanOrEqual(n - 4);
    }
  });

  it('leaves hidden rows empty, and gives a hidden part to the row that stands in for it', () => {
    let song = defaultSong();
    const id = drumsOf(song).id;
    for (const r of ['hat', 'ohat', 'snare', 'crash', 'tomhi', 'tommid', 'tomlo']) song = setDrumRow(song, id, r, false);
    const shown = new Set(drumsOf(song).rows);
    for (let seed = 1; seed <= 30; seed++) {
      const p = drumsOf(rollBlock(song, id, 0, seeded(seed))).blocks[0]!.pattern as Record<string, number[]>;
      for (const k of used(p)) expect(shown.has(k), `${k} seed ${seed}`).toBe(true);
      expect(p.ride!.some(Boolean), `ride keeps time, seed ${seed}`).toBe(true);
      expect(p.clap![4], `clap backbeat, seed ${seed}`).toBe(1);
    }
  });

  it('grooves use the shown rows past the five, and Vary can reach them', () => {
    let song = defaultSong();
    const id = drumsOf(song).id;
    const block = drumsOf(song).blocks[0]!.id;
    const groove = (s: Song, name: string): string[] => used(drumsOf(setGroove(s, id, block, name)).blocks[0]!.pattern as Record<string, number[]>);
    expect(groove(song, 'Breakbeat')).toEqual(['crash', 'hat', 'kick', 'snare', 'tomlo', 'tommid']);
    expect(groove(song, 'Half time')).toContain('ride');
    expect(groove(song, 'Two-step')).not.toContain('rim');
    song = setDrumRow(song, id, 'rim', true);
    expect(groove(song, 'Two-step')).toContain('rim');
    const reached = new Set<string>();
    const before = drumsOf(song).blocks[0]!.pattern as Record<string, number[]>;
    for (let seed = 1; seed <= 80; seed++) {
      const after = drumsOf(editBlock(song, id, block, 'mutate', seeded(seed))).blocks[0]!.pattern as Record<string, number[]>;
      for (const k of new Set([...Object.keys(after), ...Object.keys(before)])) if (JSON.stringify(after[k] ?? []) !== JSON.stringify(before[k] ?? [])) reached.add(k);
    }
    for (const r of ['crash', 'ride', 'rim', 'tomhi', 'tommid', 'tomlo']) expect(reached.has(r), r).toBe(true);
    expect(reached.has('shaker')).toBe(false);
  });

  it('keeps to the classic five on a classic kit', () => {
    const song = classic();
    const id = drumsOf(song).id;
    for (let seed = 1; seed <= 20; seed++) {
      const p = drumsOf(rollBlock(song, id, 0, seeded(seed))).blocks[0]!.pattern as Record<string, number[]>;
      expect(Object.keys(p).sort()).toEqual([...CLASSIC].sort());
    }
  });
});
