/* The repairing reader and the small stored form (docs/redesign/07: rules R1 to
   R11, "The repairing reader", "Only what differs is written"). */
import { describe, expect, it } from 'vitest';
import { Sequencer } from '../../web/src/core/audio/sequencer';
import { addBar, addTrack, defaultSong, setBlockGrid, setBlockLength, setStep, toggleBlock } from '../../web/src/core/song/actions';
import { addEffect } from '../../web/src/core/song/effects';
import { BLOCK_KEYS, EFFECT_KEYS, SONG_FIELDS, SONG_OTHER_KEYS, TRACK_FIELDS, TRACK_OTHER_KEYS } from '../../web/src/core/song/fields';
import { memoryKV, openSaved, SongSaver } from '../../web/src/core/song/persist';
import { readSong } from '../../web/src/core/song/read';
import { packTrack } from '../../web/src/core/song/stored';
import type { Song } from '../../web/src/core/song/types';
import { seeded } from './helpers/legacy';
import { withoutIds } from './helpers/song';

type Obj = Record<string, any>;
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

function band(bars = 4): Song {
  let s = defaultSong();
  s = addTrack(s, 'bass', seeded(2));
  s = addTrack(s, 'lead', seeded(3));
  while (s.length < bars) s = addBar(s);
  return s;
}

function ok(raw: unknown): { song: Song; notices: { kind: string; what: string }[] } {
  const r = readSong(raw);
  if (!r.ok) throw new Error('refused: ' + r.reason);
  return r;
}

/** Which notes sound, bar by bar and step by step: the music, independent of ids. */
function heard(song: Song, bars = song.length): string[] {
  const seq = new Sequencer();
  const out: string[] = [];
  seq.reset(0);
  const steps = bars * 16;
  for (let i = 0; i < steps; i++) {
    const pos = seq.advance(song);
    out.push(`${pos.bar}.${pos.step}:` + seq.events(song).map((e) => `${song.tracks.findIndex((t) => t.id === e.trackId)}/${JSON.stringify(e.what)}`).join(','));
  }
  return out;
}

describe('one table describes the song', () => {
  it('covers every key a song, an instrument, a block and an effect can hold', () => {
    let s = addEffect(band(), { level: 'song' }, 'echo');
    s = addEffect(s, { level: 'songBar', bar: 1 }, 'muffle');
    s = addEffect(s, { level: 'track', trackId: s.tracks[0]!.id }, 'drive');
    const t = s.tracks[1]!;
    s = addEffect(s, { level: 'step', trackId: t.id, blockId: t.blocks[0]!.id, step: 2 }, 'roll');
    s = { ...s, title: 'Night bus', master: -3, meter: { beats: 4, unit: 4 } };
    const songKeys = new Set([...SONG_FIELDS.map((f) => f.key), ...SONG_OTHER_KEYS]);
    for (const k of Object.keys(s)) expect(songKeys.has(k), `song key ${k}`).toBe(true);
    const trackKeys = new Set([...TRACK_FIELDS.map((f) => f.key), ...TRACK_OTHER_KEYS]);
    for (const tr of s.tracks) for (const k of Object.keys(tr)) expect(trackKeys.has(k), `track key ${k}`).toBe(true);
    for (const tr of s.tracks) for (const b of tr.blocks) for (const k of Object.keys(b)) expect((BLOCK_KEYS as readonly string[]).includes(k), `block key ${k}`).toBe(true);
    const fx = [...(s.fx ?? []), ...(s.barFx ?? []), ...s.tracks.flatMap((x) => [...(x.fx ?? []), ...x.blocks.flatMap((b) => b.fx ?? [])])];
    for (const f of fx) for (const k of Object.keys(f)) expect((EFFECT_KEYS as readonly string[]).includes(k), `effect key ${k}`).toBe(true);
  });
});

describe('reading a song', () => {
  it('returns a valid song in memory unchanged, ids included', () => {
    let s = band(3);
    s = addEffect(s, { level: 'song' }, 'echo');
    s = setBlockGrid(s, s.tracks[2]!.id, s.tracks[2]!.blocks[1]!.id, 12);
    const r = ok(s);
    expect(r.notices).toEqual([]);
    expect(r.song).toEqual(s);
  });

  it('gives the default for every missing setting, with no notice (R1)', () => {
    const s = band();
    for (const key of ['bpm', 'swing', 'key', 'scale', 'guide', 'prog', 'stepsPerBar', 'length', 'mySounds', 'v']) {
      const raw: Obj = clone(s);
      delete raw[key];
      const r = ok(raw);
      expect(r.notices, key).toEqual([]);
      expect(heard(r.song), key).toEqual(heard(s));
    }
    const raw: Obj = clone(s);
    for (const t of raw.tracks) { delete t.vol; delete t.mute; delete t.solo; for (const b of t.blocks) { delete b.on; delete b.bars; delete b.id; } }
    const r = ok(raw);
    expect(r.notices).toEqual([]);
    expect(withoutIds(r.song)).toEqual(withoutIds(s));
  });

  it('keeps what it does not know, through reading, editing and saving (R7)', async () => {
    const raw: Obj = clone(band());
    raw.future = { a: 1 };
    raw.tracks[0].pan = 0.25;
    raw.tracks[0].blocks[0].velocity = [1, 2];
    raw.tracks[0].sound.newSetting = 0.5;
    const r = ok(raw);
    const kv = memoryKV();
    const edited = toggleBlock(r.song, r.song.tracks[1]!.id, 0);
    await new SongSaver(kv).save(edited);
    const back = (await openSaved(kv))!.song as Obj;
    expect(back.future).toEqual({ a: 1 });
    expect(back.tracks[0].pan).toBe(0.25);
    expect(back.tracks[0].blocks[0].velocity).toEqual([1, 2]);
    expect(back.tracks[0].sound.newSetting).toBe(0.5);
  });

  it('repairs instead of refusing (R6), and says what it changed', () => {
    const raw: Obj = clone(band());
    raw.bpm = 999;
    raw.scale = 'lydian-flat-13';
    raw.tracks.push({ id: 'x', type: 'theremin', sound: {}, blocks: [] });
    raw.tracks[1].blocks[0].pattern = raw.tracks[1].blocks[0].pattern.map((lane: number[]) => lane.slice(0, 10));
    raw.tracks[1].blocks.push({ ...raw.tracks[1].blocks[1], id: 'twin' });
    raw.tracks[2].fx = [{ id: 'l', type: 'laser', amount: 0.5 }, { id: 'c', type: 'crush', amount: 7 }];
    raw.tracks[2].sound.bright = 4;
    const r = ok(raw);
    expect(r.song.bpm).toBe(170);
    expect(r.song.scale).toBe('minor');
    expect(r.song.tracks.map((t) => t.type)).toEqual(['drums', 'bass', 'lead']);
    expect(r.song.tracks[1]!.blocks[0]!.pattern).toHaveLength(8);
    expect((r.song.tracks[1]!.blocks[0]!.pattern as number[][])[0]).toHaveLength(16);
    expect(r.song.tracks[1]!.blocks).toHaveLength(raw.tracks[1].blocks.length - 1);
    expect(r.song.tracks[2]!.fx!.map((f) => [f.type, f.amount])).toEqual([['crush', 1]]);
    expect(r.song.tracks[2]!.sound.bright).toBe(1);
    const said = r.notices.map((n) => n.what).join('\n');
    expect(said).toMatch(/theremin/);
    expect(said).toMatch(/laser/);
    expect(said).toMatch(/on top of another/);
    expect(r.notices.length).toBeGreaterThanOrEqual(7);
  });

  it('reads a note pattern with fewer rows as having the missing rows empty (R8)', () => {
    const raw: Obj = clone(band());
    raw.tracks[1].blocks[0].pattern = raw.tracks[1].blocks[0].pattern.slice(0, 5);
    const r = ok(raw);
    const p = r.song.tracks[1]!.blocks[0]!.pattern as number[][];
    expect(p).toHaveLength(8);
    expect(p[7]!.every((v) => v === 0)).toBe(true);
  });

  it('refuses only when nothing is left to play', () => {
    expect(readSong(undefined)).toEqual({ ok: false, reason: 'empty' });
    expect(readSong('song')).toEqual({ ok: false, reason: 'not-a-song' });
    expect(readSong({ tracks: [] })).toEqual({ ok: false, reason: 'nothing-playable' });
    expect(readSong({ tracks: [{ type: 'theremin' }] })).toEqual({ ok: false, reason: 'nothing-playable' });
    // A bare instrument is enough: everything else has a default.
    const r = ok({ tracks: [{ type: 'drums' }] });
    expect(r.song.bpm).toBe(120);
    expect(r.song.tracks[0]!.soundName).toBe('Boom');
  });

  it('never throws, whatever it is given', () => {
    const base = clone(band()) as Obj;
    const rnd = seeded(7);
    const junk = [null, 0, -1, 1e12, NaN, 'x', [], {}, [[]], { a: 1 }, true];
    const paths: (string | number)[][] = [];
    const walk = (o: unknown, path: (string | number)[]): void => {
      if (path.length > 6 || !o || typeof o !== 'object') return;
      for (const k of Object.keys(o)) { paths.push([...path, Array.isArray(o) ? Number(k) : k]); walk((o as Obj)[k], [...path, k]); }
    };
    walk(base, []);
    for (let i = 0; i < 1500; i++) {
      const raw = clone(base);
      const p = paths[Math.floor(rnd() * paths.length)]!;
      let o: Obj = raw;
      for (const k of p.slice(0, -1)) o = o[k];
      o[p[p.length - 1]!] = junk[Math.floor(rnd() * junk.length)];
      expect(() => readSong(raw)).not.toThrow();
    }
  });
});

describe('the small stored form', () => {
  it('reads back to the same music, and a record in the old full form reads the same', async () => {
    let s = band(6);
    s = setBlockLength(s, s.tracks[1]!.id, s.tracks[1]!.blocks[2]!.id, 2);
    s = toggleBlock(s, s.tracks[2]!.id, 1);
    s = setBlockGrid(s, s.tracks[0]!.id, s.tracks[0]!.blocks[3]!.id, 12);
    s = addEffect(s, { level: 'block', trackId: s.tracks[0]!.id, blockId: s.tracks[0]!.blocks[0]!.id }, 'crush');
    const small = ok({ ...s, tracks: s.tracks.map(packTrack) }).song;
    const full = ok(clone(s)).song;
    expect(withoutIds(small)).toEqual(withoutIds(s));
    expect(withoutIds(full)).toEqual(withoutIds(s));
    expect(heard(small)).toEqual(heard(s));
  });

  it('writes each different pattern once and leaves defaults out', () => {
    const s = band(8);
    const rec = packTrack(s.tracks[0]!) as Obj;
    expect(rec.pats).toHaveLength(1);
    expect(rec.blocks).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(rec).not.toHaveProperty('vol');
    expect(rec).not.toHaveProperty('mute');
    expect(JSON.stringify(rec)).not.toMatch(/"id":"b/);
  });

  it('keeps a 500-bar instrument record under 10 KB, and one save of it fast', async () => {
    let s = defaultSong();
    for (let i = 0; i < 499; i++) s = addBar(s);
    s = addTrack(s, 'lead', seeded(4));
    // A fill in the last bar of every phrase: a small change, so many different patterns.
    const lead = s.tracks[1]!;
    for (let b = 3; b < 500; b += 4) s = setStep(s, lead.id, lead.blocks[b]!.id, Math.floor(b / 4) % 8, b % 16, true);
    const sizes = s.tracks.map((t) => JSON.stringify(packTrack(t)).length);
    const old = s.tracks.map((t) => JSON.stringify(t).length);
    for (const n of sizes) expect(n).toBeLessThan(10 * 1024);
    const kv = memoryKV();
    const saver = new SongSaver(kv);
    await saver.save(s);
    const t0 = performance.now();
    await saver.save(toggleBlock(s, lead.id, 77));
    const ms = performance.now() - t0;
    expect(ms).toBeLessThan(50);
    console.log(`500 bars: drums ${old[0]} -> ${sizes[0]} bytes, lead ${old[1]} -> ${sizes[1]} bytes, one save ${ms.toFixed(2)} ms`);
  });
});

describe('saving', () => {
  it('reports a failed write instead of hiding it, and a later write that works', async () => {
    const kv = memoryKV();
    let fail = true;
    const results: (string | null)[] = [];
    const flaky = { ...kv, set: async (k: string, v: unknown) => { if (fail) throw new Error('QuotaExceededError'); return kv.set(k, v); } };
    const saver = new SongSaver(flaky, { onResult: (e) => results.push(e ? String(e) : null) });
    const s = band();
    await saver.save(s);
    fail = false;
    await saver.save(toggleBlock(s, s.tracks[1]!.id, 0));
    expect(results).toEqual(['Error: QuotaExceededError', null]);
    expect((await openSaved(kv))!.song.tracks).toHaveLength(3);
  });

  it('keeps a copy of a song that needed repair, so nothing is lost', async () => {
    const kv = memoryKV();
    const s = band();
    await new SongSaver(kv).save(s);
    const meta = kv.data.get('song') as Obj;
    kv.data.set('song', { ...meta, bpm: 5000 });
    const opened = (await openSaved(kv))!;
    expect(opened.song.bpm).toBe(170);
    expect(opened.notices).toHaveLength(1);
    expect([...kv.data.keys()].some((k) => k.startsWith('unreadable:'))).toBe(true);
  });
});
