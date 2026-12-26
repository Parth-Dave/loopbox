// My songs, the song file, the WAV writer and inserting or duplicating a bar (docs/redesign/07, TASK-007).
import { describe, expect, it } from 'vitest';
import { barSeconds, renderBytes, renderSeconds, TAIL_SECONDS } from '../../web/src/core/audio/render';
import { encodeWav, wavBytes } from '../../web/src/core/audio/wav';
import { addBar, addTrack, defaultSong, duplicateBar, insertBar, removeBar, setBlockLength, setTitle } from '../../web/src/core/song/actions';
import { fileName, readSongFile, songFile } from '../../web/src/core/song/file';
import { cardOf, LIBRARY_KEY, mergeSounds, readLibrary, SongLibrary, songKeys, SOUNDS_KEY } from '../../web/src/core/song/library';
import { memoryKV, SINGLE_KEYS, SongSaver } from '../../web/src/core/song/persist';
import { shareLink } from '../../web/src/core/song/share';
import type { Song } from '../../web/src/core/song/types';
import { seeded } from './helpers/legacy';

/** Blocks as [start, bars] per instrument, for comparing shapes. */
const shape = (s: Song): number[][][] => s.tracks.map((t) => t.blocks.map((b) => [b.start, b.bars]));
const named = (title: string): Song => setTitle(defaultSong(), title);
/** Two instruments over three bars; the drums block runs bars 1 to 2 (from 0). */
function threeBars(): Song {
  let s = addTrack(addBar(addBar(defaultSong())), 'bass', seeded(4));
  const drums = s.tracks[0]!;
  s = setBlockLength(s, drums.id, drums.blocks[0]!.id, 2);
  return s;
}

describe('insert and duplicate a bar', () => {
  it('an empty bar moves later blocks on and grows a block that runs across', () => {
    const s = threeBars();
    const next = insertBar(s, 1);
    expect(next.length).toBe(s.length + 1);
    const drums = next.tracks[0]!.blocks[0]!;
    expect([drums.start, drums.bars]).toEqual([0, 3]);
    for (const [i, t] of s.tracks.entries()) {
      for (const b of t.blocks) {
        if (b.start >= 1) expect(next.tracks[i]!.blocks.some((n) => n.id === b.id && n.start === b.start + 1)).toBe(true);
      }
    }
  });

  it('inserting then removing the same bar gives the song back', () => {
    const s = threeBars();
    for (let at = 0; at <= s.length - 1; at++) expect(shape(removeBar(insertBar(s, at), at))).toEqual(shape(s));
  });

  it('a bar at the end, and nothing for a bar that is not there', () => {
    const s = threeBars();
    expect(insertBar(s, s.length).length).toBe(s.length + 1);
    expect(insertBar(s, -1)).toBe(s);
    expect(insertBar(s, s.length + 1)).toBe(s);
    expect(duplicateBar(s, s.length)).toBe(s);
  });

  it('duplicating a one-bar block copies it with a new id right after it', () => {
    const s = defaultSong();
    const next = duplicateBar(s, 0);
    const [a, b] = next.tracks[0]!.blocks;
    expect(next.length).toBe(2);
    expect([a!.start, b!.start]).toEqual([0, 1]);
    expect(b!.id).not.toBe(a!.id);
    expect(b!.pattern).toEqual(a!.pattern);
  });

  it('duplicating a bar inside a longer block makes the block one bar longer', () => {
    const s = threeBars();
    const next = duplicateBar(s, 0);
    expect(next.tracks[0]!.blocks[0]!.bars).toBe(3);
    expect(next.length).toBe(4);
  });
});

describe('My songs library', () => {
  const lib = (kv = memoryKV(), build = 5) => ({ kv, l: new SongLibrary(kv, { now: () => 1_000_000, build }) });

  it('a browser with no songs has no library', async () => {
    const { l } = lib();
    expect(await l.open()).toBeNull();
  });

  it('the single song of earlier builds becomes the first song, and its records are left alone', async () => {
    const kv = memoryKV();
    await new SongSaver(kv, { keys: SINGLE_KEYS }).save(named('Old one'));
    const before = JSON.stringify([...kv.data.entries()]);
    const { l } = lib(kv);
    const list = await l.open();
    expect(list?.order.length).toBe(1);
    expect(list?.cards[list.current]?.title).toBe('Old one');
    expect((await l.read(list!.current))?.song.title).toBe('Old one');
    const after = new Map(kv.data);
    for (const [k, v] of JSON.parse(before) as [string, unknown][]) expect(after.get(k)).toEqual(v);
    // Read once: a second open keeps the one song.
    expect((await new SongLibrary(kv).open())?.order.length).toBe(1);
  });

  it('adds put the new song first and open it; remove opens the next; the last song stays', async () => {
    const { l } = lib();
    const a = await l.add(named('A'));
    const b = await l.add(named('B'));
    expect(l.lib?.order).toEqual([b, a]);
    expect(l.lib?.current).toBe(b);
    expect(await l.remove(b)).toBe(a);
    expect(await l.read(b)).toBeNull();
    expect(await l.remove(a)).toBeNull();
    expect(l.lib?.order).toEqual([a]);
  });

  it('a song can go back where it was', async () => {
    const { l } = lib();
    await l.add(named('A'));
    await l.add(named('B'));
    await l.add(named('C'));
    await l.add(named('D'), 2);
    expect(l.lib?.order.map((id) => l.lib?.cards[id]?.title)).toEqual(['C', 'B', 'D', 'A']);
  });

  it('two tabs that add songs keep each other’s', async () => {
    const kv = memoryKV();
    const one = new SongLibrary(kv);
    const two = new SongLibrary(kv);
    await one.open();
    await two.open();
    await one.add(named('From one'));
    await two.add(named('From two'));
    const stored = readLibrary(kv.data.get(LIBRARY_KEY));
    expect(stored?.order.length).toBe(2);
  });

  it('each song saves to its own records, and its card follows', async () => {
    const { kv, l } = lib();
    const id = await l.add(named('A'));
    const saver = l.saver(id);
    const edited = addBar(named('A'));
    await saver.save(edited);
    await l.touch(id, edited);
    expect(kv.data.has(songKeys(id).meta)).toBe(true);
    expect(kv.data.has('song')).toBe(false);
    expect(l.lib?.cards[id]?.bars).toBe(2);
  });

  it('a newer app that saved here is noticed by an older one', async () => {
    const kv = memoryKV();
    await new SongLibrary(kv, { build: 9 }).add(named('A'));
    const old = new SongLibrary(kv, { build: 3 });
    await old.open();
    expect(old.newerApp).toBe(true);
    await old.add(named('B'));
    expect(readLibrary(kv.data.get(LIBRARY_KEY))?.app).toBe(9);
  });

  it('missing cards are rebuilt from the songs', async () => {
    const { kv, l } = lib();
    const id = await l.add(named('Lost card'));
    const raw = kv.data.get(LIBRARY_KEY) as { cards: Record<string, unknown> };
    delete raw.cards[id];
    const fresh = new SongLibrary(kv);
    await fresh.open();
    await fresh.repairCards();
    expect(fresh.lib?.cards[id]?.title).toBe('Lost card');
  });

  it('cards and stored libraries that make no sense are dropped', () => {
    expect(readLibrary(null)).toBeNull();
    expect(readLibrary({ order: [] })).toBeNull();
    const r = readLibrary({ current: 'gone', order: ['a', 'a', 7, 'b'], cards: { a: { title: 1 } } });
    expect(r?.order).toEqual(['a', 'b']);
    expect(r?.current).toBe('a');
    expect(r?.cards).toEqual({});
    expect(cardOf(defaultSong(), 5).rows[0]?.on).toEqual([true, false, false]);
  });

  it('saved sounds belong to the device; a song’s own are added, the device’s win on a name', async () => {
    const device = { bass: [{ name: 'Deep', params: { bright: 0.2 } }] } as never;
    const song = { bass: [{ name: 'Deep', params: { bright: 0.9 } }, { name: 'Fizz', params: {} }] } as never;
    const merged = mergeSounds(device, song) as Record<string, { name: string; params: { bright?: number } }[]>;
    expect(merged.bass!.map((s) => s.name)).toEqual(['Deep', 'Fizz']);
    expect(merged.bass![0]!.params.bright).toBe(0.2);
    const { kv, l } = lib();
    await l.setSounds(merged as never);
    expect(kv.data.has(SOUNDS_KEY)).toBe(true);
    expect(Object.keys(await l.sounds())).toEqual(['bass']);
  });
});

describe('song file', () => {
  it('a song file opens as the same song', () => {
    const s = setTitle(threeBars(), 'Night bus');
    const r = readSongFile(songFile(s));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.song.title).toBe('Night bus');
    expect(shape(r.song)).toEqual(shape(s));
    expect(r.song.tracks.map((t) => t.type)).toEqual(s.tracks.map((t) => t.type));
  });

  it('leaves out the device’s saved sounds', () => {
    const s = { ...defaultSong(), mySounds: { drums: [{ name: 'Mine', params: {} }] } } as Song;
    expect(songFile(s)).not.toContain('Mine');
  });

  it('a text file holding a link or a code opens too', () => {
    const s = named('Linked');
    const r = readSongFile('  ' + shareLink(s, 'https://loopbox.party/studio') + '\n');
    expect(r.ok && r.song.title).toBe('Linked');
  });

  it('says why a file cannot open', () => {
    const text = songFile(named('X'));
    expect(readSongFile('')).toEqual({ ok: false, reason: 'empty' });
    expect(readSongFile(text.slice(0, 30))).toEqual({ ok: false, reason: 'cut-off' });
    expect(readSongFile('{"hello":1}')).toEqual({ ok: false, reason: 'not-a-song' });
    expect(readSongFile(text.replace('"loopbox":1', '"loopbox":2'))).toEqual({ ok: false, reason: 'newer' });
  });

  it('names the file after the song, safely', () => {
    expect(fileName(named('Night bus'), '.loopbox')).toBe('Night bus.loopbox');
    expect(fileName(named('a/b:c*?'), '.wav')).toBe('a b c.wav');
    expect(fileName(defaultSong(), '.wav')).toBe('loopbox-song.wav');
    expect(fileName(named('...hidden'), '.wav')).toBe('hidden.wav');
  });
});

describe('WAV', () => {
  it('writes a 16-bit stereo header and clamps samples', () => {
    const left = new Float32Array([0, 1, -1, 2]);
    const right = new Float32Array([0.5, -0.5, 0, -2]);
    const buf = encodeWav([left, right], 44_100);
    const v = new DataView(buf);
    const text = (at: number, n: number) => String.fromCharCode(...new Uint8Array(buf, at, n));
    expect(buf.byteLength).toBe(wavBytes(4, 2));
    expect([text(0, 4), text(8, 4), text(12, 4), text(36, 4)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect([v.getUint16(20, true), v.getUint16(22, true), v.getUint32(24, true), v.getUint16(34, true)]).toEqual([1, 2, 44_100, 16]);
    expect(v.getUint32(40, true)).toBe(16);
    const samples = Array.from({ length: 8 }, (_, i) => v.getInt16(44 + i * 2, true));
    expect(samples).toEqual([0, 16384, 32767, -16384, -32768, 0, 32767, -32768]);
  });

  it('knows how long and how big a download is before it is made', () => {
    const s = { ...defaultSong(), bpm: 120 };
    expect(barSeconds(s)).toBeCloseTo(2);
    expect(renderSeconds(s, { from: 0, to: 2 })).toBeCloseTo(6 + TAIL_SECONDS);
    expect(renderBytes(s, { from: 0, to: 0 })).toBe(wavBytes(Math.ceil((2 + TAIL_SECONDS) * 44_100)));
  });
});
