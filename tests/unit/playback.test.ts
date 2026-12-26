import { describe, expect, it } from 'vitest';
import { Sequencer } from '../../web/src/core/audio/sequencer';
import {
  addBar, addTrack, defaultSong, removeBar, setBlockLength, setGrid, setMute, setSolo, setStep, toggleBlock,
} from '../../web/src/core/song/actions';
import { loadSong, memoryKV, SongSaver, validSong } from '../../web/src/core/song/persist';
import type { Song } from '../../web/src/core/song/types';
import { seeded } from './helpers/legacy';
import { withoutIds } from './helpers/song';

/** Plays `steps` steps and returns the bar visited on each. */
function bars(seq: Sequencer, song: Song, steps: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < steps; i++) out.push(seq.advance(song).bar);
  return out;
}
const barLine = (list: number[], grid = 16): number[] => list.filter((_, i) => i % grid === 0);

describe('playback over bars', () => {
  it('plays through the bars and wraps to the first', () => {
    const song = addBar(addBar(defaultSong()));
    const seq = new Sequencer();
    seq.reset();
    expect(barLine(bars(seq, song, 16 * 4))).toEqual([0, 1, 2, 0]);
  });

  it('plays the drums that are written', () => {
    const song = defaultSong();
    const seq = new Sequencer();
    seq.reset();
    const kicks: number[] = [];
    for (let i = 0; i < 16; i++) {
      seq.advance(song);
      if (seq.events(song).some((e) => e.what === 'kick')) kicks.push(i);
    }
    expect(kicks).toEqual([0, 4, 8, 12]);
  });

  it('plays a two-bar block straight through, once per pass', () => {
    let song = defaultSong();
    const t = song.tracks[0]!;
    song = setBlockLength(song, t.id, t.blocks[0]!.id, 2);
    song = setStep(song, t.id, t.blocks[0]!.id, 'ohat', 16 + 5, true);
    const seq = new Sequencer();
    seq.reset();
    const hits: number[] = [];
    for (let i = 0; i < 64; i++) {
      seq.advance(song);
      if (seq.events(song).some((e) => e.what === 'ohat')) hits.push(i);
    }
    expect(hits).toEqual([21, 53]);
  });

  it('plays note instruments in the song key', () => {
    const song = addTrack(defaultSong(), 'bass', seeded(2));
    const seq = new Sequencer();
    seq.reset();
    seq.advance(song);
    const ev = seq.events(song).find((e) => e.trackId === song.tracks[1]!.id);
    expect(ev).toBeDefined();
    expect(ev!.gate).toBe('16n');
    expect((ev!.what as number[])[0]).toBe(33); // A1: the root of A minor on the bass row
  });

  it('waits for the bar line before a mute takes effect', () => {
    let song = defaultSong();
    const id = song.tracks[0]!.id;
    const blockId = song.tracks[0]!.blocks[0]!.id;
    const seq = new Sequencer();
    seq.reset();
    for (let i = 0; i < 3; i++) seq.advance(song);
    song = toggleBlock(song, id, 0);
    expect(seq.waiting(song)).toEqual([blockId]);
    seq.advance(song); // step 3
    seq.advance(song); // step 4: still sounding
    expect(seq.events(song).some((e) => e.what === 'kick')).toBe(true);
    for (let i = 5; i < 16; i++) seq.advance(song);
    seq.advance(song); // bar line
    expect(seq.events(song)).toEqual([]);
    expect(seq.waiting(song)).toEqual([]);
  });

  it('hears a note edit on the next step', () => {
    let song = defaultSong();
    const t = song.tracks[0]!;
    const seq = new Sequencer();
    seq.reset();
    seq.advance(song);
    song = setStep(song, t.id, t.blocks[0]!.id, 'snare', 1, true);
    seq.advance(song);
    expect(seq.events(song).some((e) => e.what === 'snare')).toBe(true);
  });

  it('loops one block and leaves the loop cleanly', () => {
    const song = addBar(addBar(addBar(defaultSong())));
    const seq = new Sequencer();
    seq.setLoop({ start: 2, bars: 1 });
    seq.reset();
    expect(barLine(bars(seq, song, 16 * 3))).toEqual([2, 2, 2]);
    seq.setLoop(null);
    expect(barLine(bars(seq, song, 16 * 3))).toEqual([3, 0, 1]);
  });

  it('jumps at the next bar line, not in the middle of a bar', () => {
    const song = addBar(addBar(addBar(defaultSong())));
    const seq = new Sequencer();
    seq.reset();
    bars(seq, song, 5);
    seq.jump(3);
    expect(barLine([0, 0, 0, 0, 0, ...bars(seq, song, 16 * 2 + 11)])).toEqual([0, 3, 0]);
  });

  it('carries on when the bar being played is removed', () => {
    let song = addBar(addBar(defaultSong()));
    const seq = new Sequencer();
    seq.reset();
    bars(seq, song, 16 * 2 + 4); // inside bar 3
    song = removeBar(removeBar(song, 2), 1);
    const pos = seq.advance(song);
    expect(pos).toEqual({ bar: 0, step: 0 });
  });

  it('follows mute and solo straight away, with solo winning', () => {
    let song = addTrack(defaultSong(), 'bass', seeded(2));
    const [drums, bass] = song.tracks.map((t) => t.id) as [string, string];
    const seq = new Sequencer();
    seq.reset();
    seq.advance(song);
    song = setMute(song, drums, true);
    expect(seq.events(song).every((e) => e.trackId === bass)).toBe(true);
    song = setSolo(setMute(song, drums, false), drums, true);
    expect(seq.events(song).every((e) => e.trackId === drums)).toBe(true);
    song = setSolo(setMute(song, drums, true), drums, true);
    expect(seq.events(song).some((e) => e.trackId === drums)).toBe(true);
  });

  it('keeps time on every grid', () => {
    for (const grid of [8, 12, 24, 32]) {
      const song = setGrid(addBar(defaultSong()), grid);
      const seq = new Sequencer();
      seq.reset();
      expect(barLine(bars(seq, song, grid * 3), grid)).toEqual([0, 1, 0]);
    }
  });
});

describe('saving', () => {
  const big = (): Song => {
    let s = defaultSong();
    for (let i = 0; i < 23; i++) s = addTrack(s, ['bass', 'lead', 'pad', 'drums'][i % 4]!, seeded(i + 1));
    for (let i = 0; i < 499; i++) s = addBar(s);
    return s;
  };

  it('saves and reloads an identical song, on every grid', async () => {
    for (const grid of [8, 12, 16, 24, 32]) {
      const kv = memoryKV();
      const song = setGrid(addTrack(addBar(defaultSong()), 'pad', seeded(3)), grid);
      await new SongSaver(kv).save(song);
      expect(withoutIds(await loadSong(kv))).toEqual(withoutIds(song));
    }
  });

  it('rewrites only the instrument that changed', async () => {
    const kv = memoryKV();
    const saver = new SongSaver(kv);
    const song = addTrack(addTrack(defaultSong(), 'bass', seeded(1)), 'lead', seeded(2));
    await saver.save(song);
    kv.writes.length = 0;
    const next = toggleBlock(song, song.tracks[1]!.id, 0);
    await saver.save(next);
    expect(kv.writes).toEqual(['track:' + song.tracks[1]!.id]);
    expect(withoutIds(await loadSong(kv))).toEqual(withoutIds(next));
  });

  it('drops the record of a removed instrument', async () => {
    const kv = memoryKV();
    const saver = new SongSaver(kv);
    const song = addTrack(defaultSong(), 'bass', seeded(1));
    await saver.save(song);
    const next = { ...song, tracks: [song.tracks[0]!] };
    await saver.save(next);
    expect(kv.data.has('track:' + song.tracks[1]!.id)).toBe(false);
    expect(withoutIds(await loadSong(kv))).toEqual(withoutIds(next));
  });

  it('handles a 500-bar, 24-instrument song', async () => {
    const song = big();
    expect(song.length).toBe(500);
    expect(song.tracks).toHaveLength(24);
    expect(validSong(song)).toBe(true);
    const kv = memoryKV();
    const saver = new SongSaver(kv);
    await saver.save(song);
    kv.writes.length = 0;
    const edited = toggleBlock(song, song.tracks[7]!.id, 321);
    const t0 = performance.now();
    await saver.save(edited);
    expect(kv.writes).toEqual(['track:' + song.tracks[7]!.id]);
    expect(performance.now() - t0).toBeLessThan(500);
    const back = await loadSong(kv);
    expect(withoutIds(back)).toEqual(withoutIds(edited));
    // playback reaches the last bar and wraps
    const seq = new Sequencer();
    seq.reset(499);
    for (let i = 0; i < 16; i++) seq.advance(edited);
    expect(seq.advance(edited)).toEqual({ bar: 0, step: 0 });
  });

  it('returns nothing for an empty store and for data it cannot open', async () => {
    expect(await loadSong(memoryKV())).toBeNull();
    const kv = memoryKV();
    await kv.set('song', { v: 99, trackIds: ['x'] });
    expect(await loadSong(kv)).toBeNull();
    expect([...kv.data.keys()].some((k) => k.startsWith('unreadable:'))).toBe(true);
    expect(kv.data.get('song')).toEqual({ v: 99, trackIds: ['x'] }); // left in place
  });

  it('does not open as saved a song whose patterns do not fit its grid, and ignores the version number (DEC-018, R10)', () => {
    const song = defaultSong();
    expect(validSong({ ...song, stepsPerBar: 8 })).toBe(false);
    expect(validSong({ ...song, v: 2 })).toBe(true);
  });
});
