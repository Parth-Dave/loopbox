import { describe, expect, it } from 'vitest';
import { patternSteps, type DrumPattern, type NotePattern } from '../../web/src/core/patterns';
import {
  addBar, addTrack, blockAt, blocksInWay, clearBlock, copyBlock, defaultSong, editBlock, fillSlot, notesLostByGrid,
  remapPattern, removeBar, removeTrack, resizePattern, rollBlock, saveMySound, setBlockGrid, setBlockLength, setGrid,
  setGroove, setKey, setMaster, setMute, setProgression, setSolo, setSound, setSoundParam, setStep, setSwing,
  setTempo, setVolume, toggleBlock, trackName, useChords,
} from '../../web/src/core/song/actions';
import { createHistory } from '../../web/src/core/song/history';
import type { Song } from '../../web/src/core/song/types';
import { seeded } from './helpers/legacy';

const drumsOf = (s: Song) => s.tracks[0]!;
const withBass = (s: Song = defaultSong()): Song => addTrack(s, 'bass', seeded(2));

describe('default song', () => {
  it('is one bar of drums on a 16-step grid', () => {
    const s = defaultSong();
    expect(s.length).toBe(1);
    expect(s.stepsPerBar).toBe(16);
    expect(s.tracks).toHaveLength(1);
    const p = drumsOf(s).blocks[0]!.pattern as DrumPattern;
    expect(p.kick).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
  });
});

describe('blocks', () => {
  it('mutes and unmutes without losing notes', () => {
    const s = defaultSong();
    const id = drumsOf(s).id;
    const muted = toggleBlock(s, id, 0);
    expect(drumsOf(muted).blocks[0]!.on).toBe(false);
    expect(drumsOf(muted).blocks[0]!.pattern).toBe(drumsOf(s).blocks[0]!.pattern);
    expect(drumsOf(toggleBlock(muted, id, 0)).blocks[0]!.on).toBe(true);
    expect(drumsOf(s).blocks[0]!.on).toBe(true); // the original song is untouched
  });

  it('turns single steps on and off', () => {
    const s = defaultSong();
    const t = drumsOf(s);
    const next = setStep(s, t.id, t.blocks[0]!.id, 'snare', 3, true);
    expect((drumsOf(next).blocks[0]!.pattern as DrumPattern).snare![3]).toBe(1);
    expect(setStep(next, t.id, t.blocks[0]!.id, 'snare', 3, true)).toBe(next);
  });

  it('keeps one note per step on a one-note instrument', () => {
    const s = withBass();
    const bass = s.tracks[1]!;
    const b = bass.blocks[0]!;
    let next = setStep(s, bass.id, b.id, 2, 5, true);
    next = setStep(next, bass.id, b.id, 6, 5, true);
    const p = next.tracks[1]!.blocks[0]!.pattern as NotePattern;
    expect(p.map((lane) => lane[5])).toEqual([0, 0, 0, 0, 0, 0, 1, 0]);
  });

  it('gives a block a new idea of the same length, switched on', () => {
    let s = defaultSong();
    const id = drumsOf(s).id;
    s = setBlockLength(s, id, drumsOf(s).blocks[0]!.id, 2);
    s = toggleBlock(s, id, 0);
    const rolled = rollBlock(s, id, 1, seeded(9));
    const b = drumsOf(rolled).blocks[0]!;
    expect(b.on).toBe(true);
    expect(patternSteps(b.pattern)).toBe(32);
    expect(b.pattern).not.toEqual(drumsOf(s).blocks[0]!.pattern);
  });

  it('fills an empty slot with what the instrument was last playing', () => {
    let s = addBar(addBar(defaultSong()));
    const id = drumsOf(s).id;
    s = clearBlock(s, id, 1);
    expect(blockAt(drumsOf(s), 1)).toBeUndefined();
    const filled = fillSlot(s, id, 1, seeded(1));
    expect(blockAt(drumsOf(filled), 1)!.pattern).toEqual(blockAt(drumsOf(s), 0)!.pattern);
    // Equal notes share one pattern object (docs/redesign/08, P3); an edit copies it first.
    expect(blockAt(drumsOf(filled), 1)!.pattern).toBe(blockAt(drumsOf(s), 0)!.pattern);
  });

  it('shares equal patterns, and an edit to one block leaves the others as they were (P3)', () => {
    let s = addBar(addBar(defaultSong()));
    const t = drumsOf(s);
    expect(t.blocks[1]!.pattern).toBe(t.blocks[0]!.pattern);
    s = setStep(s, t.id, t.blocks[1]!.id, 'snare', 3, true);
    const u = drumsOf(s);
    expect(u.blocks[0]!.pattern).not.toBe(u.blocks[1]!.pattern);
    expect((u.blocks[0]!.pattern as Record<string, number[]>).snare![3]).toBe(0);
    expect((u.blocks[1]!.pattern as Record<string, number[]>).snare![3]).toBe(1);
    expect(u.blocks[2]!.pattern).toBe(u.blocks[0]!.pattern);
    s = copyBlock(s, t.id, 1, 2);
    expect(drumsOf(s).blocks[2]!.pattern).toBe(drumsOf(s).blocks[1]!.pattern);
  });

  it('copies a block to another bar and grows the song when needed', () => {
    const s = defaultSong();
    const id = drumsOf(s).id;
    const copied = copyBlock(s, id, 0, 3);
    expect(copied.length).toBe(4);
    expect(blockAt(drumsOf(copied), 3)!.pattern).toEqual(blockAt(drumsOf(s), 0)!.pattern);
    expect(blockAt(drumsOf(copied), 1)).toBeUndefined();
    expect(copyBlock(s, id, 0, 0)).toBe(s);
  });

  it('makes a block longer by repeating its notes, and shorter by keeping the start', () => {
    let s = defaultSong();
    const t = drumsOf(s);
    const one = t.blocks[0]!.pattern as DrumPattern;
    s = setBlockLength(s, t.id, t.blocks[0]!.id, 4);
    const four = drumsOf(s).blocks[0]!.pattern as DrumPattern;
    expect(s.length).toBe(4);
    expect(four.kick).toEqual([...one.kick!, ...one.kick!, ...one.kick!, ...one.kick!]);
    s = setBlockLength(s, t.id, t.blocks[0]!.id, 1);
    expect((drumsOf(s).blocks[0]!.pattern as DrumPattern).kick).toEqual(one.kick);
    expect(s.length).toBe(4); // shortening a block does not shorten the song
  });

  it('reports and replaces the blocks a longer block would cover', () => {
    let s = addBar(addBar(defaultSong()));
    const t = drumsOf(s);
    expect(blocksInWay(t, t.blocks[0]!.id, 2).map((b) => b.start)).toEqual([1]);
    s = setBlockLength(s, t.id, t.blocks[0]!.id, 2);
    expect(drumsOf(s).blocks.map((b) => [b.start, b.bars])).toEqual([[0, 2], [2, 1]]);
  });

  it('applies the editor tools without changing the pattern size', () => {
    const s = withBass();
    const bass = s.tracks[1]!;
    const b = bass.blocks[0]!;
    for (const tool of ['mutate', 'left', 'right', 'up', 'down', 'clear'] as const) {
      const next = editBlock(s, bass.id, b.id, tool, seeded(4));
      expect(patternSteps(next.tracks[1]!.blocks[0]!.pattern), tool).toBe(16);
    }
    const cleared = editBlock(s, bass.id, b.id, 'clear');
    expect((cleared.tracks[1]!.blocks[0]!.pattern as NotePattern).flat().some(Boolean)).toBe(false);
  });
});

describe('bars', () => {
  it('adds a bar that repeats the bar before', () => {
    const s = addBar(withBass());
    expect(s.length).toBe(2);
    for (const t of s.tracks) {
      expect(blockAt(t, 1)!.pattern).toEqual(blockAt(t, 0)!.pattern);
      expect(blockAt(t, 1)!.id).not.toBe(blockAt(t, 0)!.id);
    }
  });

  it('leaves the new slot empty after a longer block', () => {
    let s = defaultSong();
    const t = drumsOf(s);
    s = addBar(setBlockLength(s, t.id, t.blocks[0]!.id, 2));
    expect(s.length).toBe(3);
    expect(blockAt(drumsOf(s), 2)).toBeUndefined();
  });

  it('removes a bar and closes the gap', () => {
    let s = addBar(addBar(defaultSong()));
    const id = drumsOf(s).id;
    s = toggleBlock(s, id, 2);
    const removed = removeBar(s, 1);
    expect(removed.length).toBe(2);
    expect(drumsOf(removed).blocks.map((b) => [b.start, b.on])).toEqual([[0, true], [1, false]]);
  });

  it('shortens a longer block when a bar inside it is removed', () => {
    let s = defaultSong();
    const t = drumsOf(s);
    s = setBlockLength(s, t.id, t.blocks[0]!.id, 4);
    const marked = setStep(s, t.id, t.blocks[0]!.id, 'snare', 16 + 3, true);
    const removed = removeBar(marked, 1);
    const b = drumsOf(removed).blocks[0]!;
    expect(b.bars).toBe(3);
    expect(patternSteps(b.pattern)).toBe(48);
    expect((b.pattern as DrumPattern).snare!.includes(1)).toBe(false);
  });

  it('never removes the last bar', () => {
    const s = defaultSong();
    expect(removeBar(s, 0)).toBe(s);
  });
});

describe('instruments', () => {
  it('adds an instrument that plays in every bar', () => {
    const s = addTrack(addBar(addBar(defaultSong())), 'lead', seeded(5));
    const lead = s.tracks[1]!;
    expect(lead.blocks.map((b) => b.start)).toEqual([0, 1, 2]);
    expect(lead.soundName).toBe('Saw');
    expect(trackName(s, lead)).toBe('Lead');
    const two = addTrack(s, 'lead', seeded(6));
    expect(trackName(two, two.tracks[2]!)).toBe('Lead 2');
  });

  it('has no fixed limit on instruments or bars', () => {
    let s = defaultSong();
    for (let i = 0; i < 30; i++) s = addTrack(s, i % 2 ? 'bass' : 'lead', seeded(i));
    for (let i = 0; i < 200; i++) s = addBar(s);
    expect(s.tracks).toHaveLength(31);
    expect(s.length).toBe(201);
    expect(s.tracks.every((t) => t.blocks.length === 201)).toBe(true);
  });

  it('removes an instrument but never the last one', () => {
    const s = withBass();
    const one = removeTrack(s, s.tracks[1]!.id);
    expect(one.tracks).toHaveLength(1);
    expect(removeTrack(one, one.tracks[0]!.id)).toBe(one);
  });

  it('switches sounds and marks an edited sound as no longer the preset', () => {
    const s = withBass();
    const id = s.tracks[1]!.id;
    const acid = setSound(s, id, 'Acid');
    expect(acid.tracks[1]!.soundName).toBe('Acid');
    expect(acid.tracks[1]!.sound.wave).toBe('sawtooth');
    const edited = setSoundParam(acid, id, 'bright', 0.2);
    expect(edited.tracks[1]!.soundName).toBeNull();
    expect(edited.tracks[1]!.sound.bright).toBe(0.2);
    expect(setSound(s, id, 'No such sound')).toBe(s);
  });

  it('saves an edited sound and exposes it for later reuse', () => {
    const s = withBass();
    const id = s.tracks[1]!.id;
    const edited = setSoundParam(s, id, 'bright', 0.2);
    const saved = saveMySound(edited, id, 'My bass');
    expect(saved.mySounds.bass?.map((sound) => sound.name)).toContain('My bass');
    expect(saved.tracks[1]!.soundName).toBe('My bass');
    expect(saved.mySounds.bass?.[0]?.params.bright).toBe(0.2);
  });

  it('applies mix controls without changing note content', () => {
    const s = withBass();
    const id = s.tracks[1]!.id;
    const pattern = s.tracks[1]!.blocks[0]!.pattern;
    const mixed = setSolo(setMute(setVolume(setMaster(s, -3), id, -6), id, true), id, true);
    expect(mixed.master).toBe(-3);
    expect(mixed.tracks[1]!.vol).toBe(-6);
    expect(mixed.tracks[1]!.mute).toBe(true);
    expect(mixed.tracks[1]!.solo).toBe(true);
    expect(mixed.tracks[1]!.blocks[0]!.pattern).toEqual(pattern);
  });

  it('applies a drum groove and chord progression to their matching tracks', () => {
    const s = withBass();
    const drums = s.tracks[0]!;
    const bass = s.tracks[1]!;
    const groove = setGroove(s, drums.id, drums.blocks[0]!.id, 'Breakbeat');
    expect(patternSteps(groove.tracks[0]!.blocks[0]!.pattern)).toBe(16);
    expect(groove.tracks[0]!.blocks[0]!.pattern).not.toEqual(drums.blocks[0]!.pattern);
    const chords = useChords(groove, bass.id, bass.blocks[0]!.id);
    const notes = chords.tracks[1]!.blocks[0]!.pattern as NotePattern;
    expect(notes.some((lane) => lane.some(Boolean))).toBe(true);
  });
});

describe('song settings', () => {
  it('keeps tempo, swing, key and chords in range', () => {
    const s = defaultSong();
    expect(setTempo(s, 300).bpm).toBe(170);
    expect(setTempo(s, 10).bpm).toBe(70);
    expect(setSwing(s, 2).swing).toBe(0.6);
    expect(setKey(s, 14).key).toBe(2);
    expect(setProgression(s, [0, 9, 1, 2])).toBe(s);
    expect(setProgression(s, [0, 3, 4, 3]).prog).toEqual([0, 3, 4, 3]);
  });
});

describe('grid', () => {
  it('moves notes to the nearest step of the new grid', () => {
    const lane = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
    expect((remapPattern({ kick: lane }, 16, 8) as DrumPattern).kick).toEqual([1, 0, 1, 0, 1, 0, 1, 0]);
    expect((remapPattern({ kick: lane }, 16, 32) as DrumPattern).kick!.filter(Boolean)).toHaveLength(4);
    expect((remapPattern({ kick: lane }, 16, 12) as DrumPattern).kick).toEqual([1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0]);
  });

  it('keeps a block-local grid independent from the song default', () => {
    const s = defaultSong();
    const t = drumsOf(s);
    const local = setBlockGrid(s, t.id, t.blocks[0]!.id, 8);
    expect(local.stepsPerBar).toBe(16);
    expect(local.tracks[0]!.blocks[0]!.grid).toBe(8);
    expect(patternSteps(local.tracks[0]!.blocks[0]!.pattern)).toBe(8);
  });

  it('resizes every block and keeps the song playable', () => {
    let s = withBass(addBar(defaultSong()));
    const t = drumsOf(s);
    s = setBlockLength(s, t.id, t.blocks[0]!.id, 2);
    for (const grid of [8, 12, 24, 32]) {
      const g = setGrid(s, grid);
      expect(g.stepsPerBar).toBe(grid);
      for (const tr of g.tracks) for (const b of tr.blocks) expect(patternSteps(b.pattern)).toBe(b.bars * grid);
    }
    expect(setGrid(s, 10)).toBe(s);
  });

  it('counts the notes a coarser grid would merge', () => {
    let s = defaultSong();
    const t = drumsOf(s);
    s = setStep(s, t.id, t.blocks[0]!.id, 'hat', 1, true); // hats now on 1 and 2, which share a step on a grid of 8
    expect(notesLostByGrid(s, 8)).toBeGreaterThan(0);
    expect(notesLostByGrid(s, 32)).toBe(0);
  });

  it('repeats a pattern when it grows', () => {
    expect((resizePattern({ kick: [1, 0] }, 5) as DrumPattern).kick).toEqual([1, 0, 1, 0, 1]);
  });
});

describe('undo', () => {
  it('walks back and forward through changes', () => {
    const h = createHistory<number>();
    h.push(1); // now 2
    h.push(2); // now 3
    expect(h.undo(3)).toBe(2);
    expect(h.undo(2)).toBe(1);
    expect(h.undo(1)).toBeNull();
    expect(h.redo(1)).toBe(2);
    expect(h.canRedo()).toBe(true);
    h.push(2); // a new change forgets the redo list
    expect(h.canRedo()).toBe(false);
  });

  it('counts one drag as one step', () => {
    const h = createHistory<number>();
    h.push(1, 'drag-a');
    h.push(2, 'drag-a');
    h.push(3, 'drag-a');
    expect(h.undo(4)).toBe(1);
    expect(h.canUndo()).toBe(false);
  });

  it('keeps only the newest steps', () => {
    const h = createHistory<number>(3);
    for (let i = 0; i < 10; i++) h.push(i);
    let n = 0;
    let cur = 10;
    for (;;) {
      const prev = h.undo(cur);
      if (prev === null) break;
      cur = prev;
      n++;
    }
    expect(n).toBe(3);
  });

  it('shares unchanged instruments between versions of a song', () => {
    const s = withBass();
    const next = toggleBlock(s, s.tracks[0]!.id, 0);
    expect(next.tracks[1]).toBe(s.tracks[1]);
    expect(next.tracks[0]).not.toBe(s.tracks[0]);
  });
});

describe('undo words and changed spots (docs/redesign/10, D2)', () => {
  it('names each step and keeps the words through undo and redo', () => {
    const h = createHistory<number>();
    h.push(1);
    h.name('first');
    h.push(2);
    h.name('second');
    expect(h.names()).toEqual(['second', 'first']);
    expect(h.undo(3)).toBe(2);
    expect(h.names()).toEqual(['first']);
    expect(h.redoName()).toBe('second');
    expect(h.redo(2)).toBe(3);
    expect(h.names()).toEqual(['second', 'first']);
  });
});
