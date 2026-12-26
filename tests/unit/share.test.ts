/* The share string (docs/redesign/07, "Share string"; DEC-019). */
import { describe, expect, it } from 'vitest';
import { Sequencer } from '../../web/src/core/audio/sequencer';
import { allEffects } from '../../web/src/core/audio/effects/registry';
import { INSTRUMENTS } from '../../web/src/core/audio/instruments/registry';
import {
  addBar, addTrack, copyBlock, defaultSong, saveMySound, setBlockGrid, setBlockLength, setKey, setMaster, setMute, setScale, setSolo,
  setDrumRow, setSoundParam, setSoundPatch, setStep, setSwing, setTempo, setVolume, toggleBlock,
} from '../../web/src/core/song/actions';
import { addEffect, setEffect } from '../../web/src/core/song/effects';
import { IDS } from '../../web/src/core/song/ids';
import { readSong } from '../../web/src/core/song/read';
import { readShare, SHARE_LIMITS, shareLink, writeShare } from '../../web/src/core/song/share';
import { SCALES } from '../../web/src/core/theory';
import type { Song } from '../../web/src/core/song/types';
import saved from './fixtures/share-ids.json';
import frozen from './fixtures/share-strings.json';
import { seeded } from './helpers/legacy';
import { withoutIds } from './helpers/song';

type Obj = Record<string, any>;

function open(text: string): Song {
  const r = readShare(text);
  if (!r.ok) throw new Error('refused: ' + r.reason);
  expect(r.notices).toEqual([]);
  return r.song;
}

/** The song as the share string carries it: no ids, no guide switch, no saved-sounds library, defaults filled. */
function asShared(song: Song): unknown {
  const r = readSong(song);
  if (!r.ok) throw new Error(r.reason);
  const s: Obj = withoutIds(r.song) as Obj;
  delete s.guide;
  delete s.mySounds;
  if (s.meter && s.meter.beats === 4 && s.meter.unit === 4) delete s.meter;
  if (!s.master) delete s.master;
  if (!s.title) delete s.title;
  for (const t of s.tracks) delete t.id;
  for (const t of s.tracks) if (t.from === undefined && t.soundName && t.soundName in INSTRUMENTS[t.type]!.presets) t.from = t.soundName;
  return s;
}

function heard(song: Song, bars = song.length): string[] {
  const seq = new Sequencer();
  const out: string[] = [];
  seq.reset(0);
  for (let i = 0; i < bars * song.stepsPerBar; i++) {
    const pos = seq.advance(song);
    out.push(`${pos.bar}.${pos.step}:` + seq.events(song).map((e) => `${song.tracks.findIndex((t) => t.id === e.trackId)}/${JSON.stringify(e.what)}/${e.gate}/${e.velocity ?? 1}`).join(','));
  }
  return out;
}

/** The starter song as it was before new Drums showed a standard kit (docs/redesign/12): the classic five,
    so no rows field and no crash. The frozen strings were written from it. */
function classicStarter(): Song {
  let s = defaultSong();
  const id = s.tracks[0]!.id;
  for (const r of s.tracks[0]!.rows ?? []) if (!['ohat', 'hat', 'clap', 'snare', 'kick'].includes(r)) s = setDrumRow(s, id, r, false);
  return s;
}

function band(start: () => Song = defaultSong): Song {
  let s = start();
  s = addTrack(s, 'bass', seeded(2));
  s = addTrack(s, 'lead', seeded(3));
  s = addTrack(s, 'pad', seeded(4));
  for (let i = 0; i < 7; i++) s = addBar(s);
  return s;
}

/** A song that uses every part of the format. */
function everything(start: () => Song = defaultSong): Song {
  let s = band(start);
  const [drums, bass, lead, pad] = s.tracks.map((t) => t.id) as [string, string, string, string];
  s = { ...s, title: 'Night bus · ナイト 🚌' };
  s = setTempo(setSwing(setKey(setScale(s, 'dorian'), 2), 0.237), 96);
  s = setMaster(setVolume(setVolume(s, bass, -4.3), lead, 2.5), -1.5);
  s = setSolo(setMute(s, pad, true), lead, true);
  s = setSoundParam(s, bass, 'wah', 0.123);
  s = setSoundParam(s, lead, 'wave', 'custom');
  s = setSoundPatch(s, lead, { partials: [1, 0.5, 0, 0.25, 0.125], release: undefined });
  s = saveMySound(s, drums, 'My kit');
  s = setBlockLength(s, bass, s.tracks[1]!.blocks[2]!.id, 2);
  s = setBlockGrid(s, drums, s.tracks[0]!.blocks[5]!.id, 12);
  s = toggleBlock(s, pad, 1);
  s = toggleBlock(s, lead, 6);
  s = copyBlock(s, lead, 0, 7);
  const leadT = s.tracks[2]!;
  s = setStep(s, lead, leadT.blocks[3]!.id, 7, 15, true);
  s = addEffect(s, { level: 'song' }, 'echo');
  s = addEffect(s, { level: 'songBar', bar: 3 }, 'muffle');
  s = addEffect(s, { level: 'track', trackId: bass }, 'drive');
  s = addEffect(s, { level: 'block', trackId: drums, blockId: s.tracks[0]!.blocks[1]!.id }, 'crush');
  s = addEffect(s, { level: 'step', trackId: lead, blockId: s.tracks[2]!.blocks[0]!.id, step: 5 }, 'roll');
  s = addEffect(s, { level: 'bar', trackId: bass, blockId: s.tracks[1]!.blocks[2]!.id, barInBlock: 1 }, 'octave');
  const echo = s.fx![0]!;
  s = setEffect(s, echo.id, { amount: 0.777, extra: 0 });
  return { ...s, length: s.length + 2 };
}

describe('numbers for ids', () => {
  it('has a number for every registered id, and no number twice', () => {
    for (const [table, list] of Object.entries(IDS)) {
      const nums = Object.values(list as Record<string, number>);
      expect(new Set(nums).size, table).toBe(nums.length);
      expect(Math.min(...nums), table).toBe(1);
    }
    const has = (t: keyof typeof IDS, id: string): boolean => id in IDS[t];
    for (const d of Object.values(INSTRUMENTS)) {
      expect(has('instrument', d.id), d.id).toBe(true);
      for (const name of Object.keys(d.presets)) expect(has('sound', `${d.id}/${name}`), `${d.id}/${name}`).toBe(true);
      for (const k of d.params) expect(has('setting', k), k).toBe(true);
      for (const p of Object.values(d.presets)) for (const k of Object.keys(p)) if (k !== 'wave') expect(has('setting', k), k).toBe(true);
      if (d.kind === 'drum') for (const r of d.rows) expect(has('drumRow', r.id), r.id).toBe(true);
      else for (const w of d.waves) expect(has('wave', w), w).toBe(true);
    }
    for (const e of allEffects()) expect(has('effect', e.id), e.id).toBe(true);
    for (const sc of Object.keys(SCALES)) expect(has('scale', sc), sc).toBe(true);
  });

  it('only ever adds numbers: every saved number is unchanged (R3, R4)', () => {
    for (const [table, list] of Object.entries(saved as Record<string, Record<string, number>>)) {
      for (const [id, no] of Object.entries(list)) expect((IDS as Obj)[table][id], `${table} ${id}`).toBe(no);
    }
  });
});

describe('the share string', () => {
  it('rebuilds the song as it sounds', () => {
    for (const s of [defaultSong(), band(), everything(), defaultSong({ beats: 3, unit: 4 }), defaultSong({ beats: 7, unit: 8 })]) {
      const code = writeShare(s);
      const back = open(code);
      expect(asShared(back)).toEqual(asShared(s));
      expect(heard(back)).toEqual(heard(s));
    }
  });

  it('is the same string for the same song, and unchanged when read and written again', () => {
    const s = everything();
    const code = writeShare(s);
    expect(writeShare(everything())).toBe(code);
    expect(writeShare(open(code))).toBe(code);
    expect(writeShare(JSON.parse(JSON.stringify(s)))).toBe(code);
  });

  it('carries the title, every setting and every kind of effect', () => {
    const back = open(writeShare(everything()));
    expect(back.title).toBe('Night bus · ナイト 🚌');
    expect([back.bpm, back.swing, back.key, back.scale, back.master]).toEqual([96, 0.237, 2, 'dorian', -1.5]);
    expect(back.tracks.map((t) => [t.vol, t.mute, t.solo])).toEqual([[0, false, false], [-4.3, false, false], [2.5, false, true], [0, true, false]]);
    expect(back.tracks[0]!.soundName).toBe('My kit');
    expect(back.tracks[0]!.from).toBe('My kit');
    expect(back.tracks[2]!.soundName).toBeNull();
    expect(back.tracks[2]!.sound.partials).toEqual([1, 0.5, 0, 0.25, 0.125]);
    expect(back.tracks[2]!.sound).not.toHaveProperty('release');
    expect(back.fx![0]).toMatchObject({ type: 'echo', amount: 0.777, extra: 0 });
    expect(back.barFx![0]).toMatchObject({ type: 'muffle', bar: 3 });
    expect(back.length).toBe(10);
  });

  it('leaves the ids, the guide switch and the saved-sounds library out', () => {
    const s = everything();
    const back = open(writeShare(s));
    const ids = (x: Song): string[] => x.tracks.flatMap((t) => t.blocks.map((b) => b.id));
    expect(ids(back).some((id) => ids(s).includes(id))).toBe(false);
    expect(back.guide).toBe(true);
    expect(back.mySounds).toEqual({});
  });

  it('is short: an untouched starter song is a few dozen characters', () => {
    const code = writeShare(defaultSong());
    // Under 40 with the classic five; the standard kit's rows list and crash add about 15.
    expect(writeShare(classicStarter()).length).toBeLessThan(40);
    expect(code.length).toBeLessThan(60);
    const sizes = [band(), everything()].map((s) => writeShare(s).length);
    console.log(`share string: starter ${code.length}, 4 instruments x 8 bars ${sizes[0]}, everything ${sizes[1]} characters`);
  });

  it('opens from a whole link, a "#s=" part, or the code alone', () => {
    const s = band();
    const code = writeShare(s);
    const link = shareLink(s, 'https://loopbox.party/');
    expect(link).toBe('https://loopbox.party/#s=' + code);
    for (const text of [link, '#s=' + code, code, `  ${code.slice(0, 10)}\n${code.slice(10)} `]) expect(heard(open(text))).toEqual(heard(s));
  });
});

describe('a string from someone else', () => {
  it('refuses a string that was cut short or mistyped, instead of opening half a song', () => {
    const code = writeShare(everything());
    for (let cut = 1; cut < code.length; cut += 7) {
      const r = readShare(code.slice(0, cut));
      expect(r.ok, `cut at ${cut}`).toBe(false);
    }
    const swap = (i: number): string => code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1);
    for (let i = 1; i < code.length; i += 5) expect(readShare(swap(i)).ok).toBe(false);
    expect(readShare(code.slice(0, -3))).toEqual({ ok: false, reason: 'cut-off' });
  });

  it('says why it cannot open one', () => {
    expect(readShare('')).toEqual({ ok: false, reason: 'empty' });
    expect(readShare('hello there')).toEqual({ ok: false, reason: 'not-a-song' });
    expect(readShare('B' + writeShare(band()).slice(1))).toEqual({ ok: false, reason: 'newer' });
    expect(readShare('A' + 'x'.repeat(SHARE_LIMITS.chars))).toEqual({ ok: false, reason: 'too-big' });
  });

  it('never throws on random bytes, and a passing check still never throws', () => {
    const rnd = seeded(11);
    const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    for (let i = 0; i < 3000; i++) {
      let s = 'A';
      const n = 1 + Math.floor(rnd() * 80);
      for (let k = 0; k < n; k++) s += B[Math.floor(rnd() * 64)];
      expect(() => readShare(s)).not.toThrow();
    }
    // Change one byte and fix the check, so the reader sees damaged bytes that pass.
    const code = writeShare(everything());
    for (let i = 0; i < 400; i++) {
      const bytes = [...Buffer.from(code.slice(1), 'base64url')];
      const body = bytes.slice(0, -2);
      body[Math.floor(rnd() * body.length)] = Math.floor(rnd() * 256);
      let h = 0x811c9dc5;
      for (const x of body) h = Math.imul(h ^ x, 0x01000193) >>> 0;
      const c = h & 0xffff;
      const s = 'A' + Buffer.from([...body, c >> 8, c & 255]).toString('base64url');
      expect(() => readShare(s)).not.toThrow();
    }
  });

  it('keeps to the safety limits', () => {
    let s = defaultSong();
    for (let i = 0; i < SHARE_LIMITS.tracks; i++) s = addTrack(s, 'drums', seeded(i));
    expect(readShare(writeShare(s))).toEqual({ ok: false, reason: 'too-big' });
    const long = { ...defaultSong(), length: SHARE_LIMITS.bars + 1 };
    expect(readShare(writeShare(long))).toEqual({ ok: false, reason: 'too-big' });
  });
});

describe('strings written today', () => {
  it('open the same song in every later version (R9)', () => {
    const songs: Record<string, () => Song> = { starter: classicStarter, band: () => band(classicStarter), everything: () => everything(classicStarter) };
    for (const [name, make] of Object.entries(songs)) {
      const code = (frozen as Record<string, string>)[name]!;
      expect(writeShare(make()), name).toBe(code);
      expect(heard(open(code)), name).toEqual(heard(make()));
    }
  });
});
