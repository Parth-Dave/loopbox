import { describe, expect, it } from 'vitest';
import { Sequencer } from '../../web/src/core/audio/sequencer';
import { HOLD, noteAt, notesOf, recordStepAt } from '../../web/src/core/notes';
import { isDrumPattern } from '../../web/src/core/patterns';
import {
  addTrack, defaultSong, duplicateBar, editBlock, remapPattern, rollBlock, setBlockLength, setSoundPatch, setStep,
} from '../../web/src/core/song/actions';
import { commands } from '../../web/src/core/song/commands';
import { addEffect, effectsAt, moveEffect } from '../../web/src/core/song/effects';
import { fitProgression, noteValue } from '../../web/src/core/song/meter';
import { readSong } from '../../web/src/core/song/read';
import { readShare, writeShare } from '../../web/src/core/song/share';
import { packMeta, packTrack } from '../../web/src/core/song/stored';
import { STYLES } from '../../web/src/core/song/style-catalog';
import { startFromStyle } from '../../web/src/core/song/styles';
import type { Song } from '../../web/src/core/song/types';
import { chordForStep, mod12, rowNotes } from '../../web/src/core/theory';
import { instrument } from '../../web/src/core/audio/instruments';
import { harmonyOf } from '../../web/src/core/song/actions';

function blank(type: string) {
  const original = addTrack(defaultSong(), type, () => 0.51);
  const { id, blocks: [{ id: block }] } = original.tracks[1]!;
  return { song: editBlock(original, id, block, 'clear'), id, block };
}

function lane(song: Song, row = 0, block = 0) {
  const pattern = song.tracks[1]!.blocks[block]!.pattern;
  if (isDrumPattern(pattern)) throw new Error('Expected a note pattern');
  return pattern[row]!;
}

describe('written gates', () => {
  it('round-trips a plain hit, a one-step gate and a long hold through the file reader and share pool', () => {
    const { song, id, block } = blank('lead');
    let edited = setStep(song, id, block, 0, 0, true, 4);
    edited = setStep(edited, id, block, 0, 4, true);
    edited = setStep(edited, id, block, 0, 7, true, 1);
    edited = duplicateBar(edited, 0);
    edited = setStep(edited, id, edited.tracks[1]!.blocks[1]!.id, 0, 0, true, 2);
    const raw = { ...packMeta(edited), tracks: edited.tracks.map(packTrack) };
    const code = writeShare(edited);
    for (const result of [readSong(raw), readSong(edited), readShare(code)]) {
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      expect(notesOf(lane(result.song))).toEqual([{ step: 0, length: 4 }, { step: 4 }, { step: 7, length: 1 }]);
      expect(noteAt(lane(result.song, 0, 1), 1)).toEqual({ step: 0, length: 2 });
      expect(writeShare(result.song)).toBe(code);
    }
  });

  it('updates and clears a whole held note, and remaps its endpoints through triplet grids', () => {
    const { song, id, block } = blank('bass');
    let edited = setBlockLength(song, id, block, 2);
    edited = setStep(edited, id, block, 0, 14, true, 6);
    expect(noteAt(lane(edited), 18)).toEqual({ step: 14, length: 6 });
    const duplicate = duplicateBar(edited, 0);
    expect(notesOf(lane(duplicate))).toEqual([{ step: 14, length: 2 }, { step: 30, length: 2 }]);
    const shorter = setBlockLength(edited, id, block, 1);
    expect(notesOf(lane(shorter))).toEqual([{ step: 14, length: 2 }]);
    const shifted = editBlock(edited, id, block, 'right');
    expect(noteAt(lane(shifted), 18)).toEqual({ step: 15, length: 6 });
    const regridded = remapPattern(edited.tracks[1]!.blocks[0]!.pattern, 16, 24);
    expect(noteAt((regridded as number[][])[0]!, 25)).toEqual({ step: 21, length: 9 });
    const cleared = commands.clearStep.run(edited, id, block, 18);
    expect(lane(cleared).some(Boolean)).toBe(false);
    expect(lane(edited)[18]).toBe(HOLD);
    expect(noteValue({ beats: 6, unit: 8 }, 12)).toBe('1/16');
    expect(noteValue({ beats: 4, unit: 4 }, 24)).toBe('1/16 trip');
  });

  it('sounds one attack per held note and ties bass to the next row when Glide is up', () => {
    const { song, id, block } = blank('bass');
    let edited = setSoundPatch(song, id, { glide: 0.6 });
    edited = setStep(edited, id, block, 0, 0, true, 6);
    edited = setStep(edited, id, block, 3, 4, true, 2);
    const seq = new Sequencer();
    const voices = [];
    for (let i = 0; i < edited.stepsPerBar; i++) {
      seq.advance(edited);
      voices.push(seq.events(edited).filter((ev) => ev.trackId === id));
    }
    expect(voices[0]).toMatchObject([{ len: 4, tie: true }]);
    expect(voices[1]).toEqual([]);
    expect(voices[4]).toMatchObject([{ len: 2, slide: true }]);
    expect(voices[5]).toEqual([]);
  });
});

describe('style and effects', () => {
  it.each(STYLES)('starts and shares $name as an ordinary editable song', (style) => {
    const song = startFromStyle(style);
    const code = writeShare(song);
    const result = readShare(code);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.notices).toEqual([]);
    expect(result.song).toMatchObject({ style: style.id, bpm: style.bpm, prog: fitProgression(style.progression, 4) });
    expect(result.song.sections?.map((section) => [section.name, section.bars])).toEqual(style.sections.map(([name, bars]) => [name, bars]));
    expect(result.song.tracks.map((track) => track.soundName ?? track.from)).toEqual(style.parts.map((part) => part.sound));
    expect(writeShare(result.song)).toBe(code);
    for (const track of song.tracks) expect(track.blocks.length).toBeGreaterThan(0);
  });

  it('uses the new style for ideas without changing existing notes when style changes', () => {
    const { id, song } = blank('bass');
    const styled = commands.style.run(song, 'house');
    expect(styled.tracks).toBe(song.tracks);
    expect(notesOf(lane(rollBlock(styled, id, 0, () => 0.51))).length).toBeLessThan(4);
    const pattern = rollBlock(styled, id, 0).tracks[1]!.blocks[0]!.pattern as number[][];
    expect(pattern.flatMap(notesOf).map((n) => n.step).sort((a, b) => a - b)).toEqual([2, 6, 10, 14]);
    expect(commands.style.run(styled, undefined).style).toBeUndefined();
  });

  it('keeps build effects on runs, exposes their span, and applies Arp and Dive to note events', () => {
    const { song, id, block } = blank('pad');
    const step = { level: 'step', trackId: id, blockId: block, step: 0 } as const;
    const bar = { level: 'songBar', bar: 0 } as const;
    expect(addEffect(song, step, 'sweep')).toBe(song);
    expect(addEffect(song, { level: 'song' }, 'rise')).toBe(song);
    let edited = addEffect(song, bar, 'sweep', 'sweep');
    expect(moveEffect(edited, 'sweep', step)).toBe(edited);
    expect(effectsAt(edited, edited.tracks[1]!, 0).get('sweep')).toMatchObject({ from: 0, to: 1 });
    edited = addEffect(addEffect(edited, step, 'arp'), step, 'dive');
    edited = setStep(setStep(edited, id, block, 0, 0, true, 4), id, block, 2, 0, true, 4);
    const seq = new Sequencer();
    seq.advance(edited);
    expect(seq.events(edited).find((ev) => ev.trackId === id)).toMatchObject({ len: 4, arp: 0.7, dive: 6.24 });
  });
});

describe('style starters', () => {
  const bars = (lanes: readonly (readonly number[])[], grid: number, count: number): string[] =>
    Array.from({ length: count }, (_, bar) => JSON.stringify(lanes.map((lane) => lane.slice(bar * grid, (bar + 1) * grid))));

  it.each(STYLES)('$name holds its first chord for half a bar and writes phrases that change from bar to bar', (style) => {
    expect(style.progression[0]).toBe(style.progression[1]);
    const song = startFromStyle(style);
    const changing = song.tracks.filter((track) => track.type !== 'drums').some((track) => track.blocks.some((block) => {
      const pattern = block.pattern as number[][];
      return new Set(bars(pattern, song.stepsPerBar, block.bars)).size > 1;
    }));
    expect(changing).toBe(true);
  });

  it.each(STYLES)('$name plays only chord tones on its chords parts', (style) => {
    const song = startFromStyle(style);
    const harmony = harmonyOf(song);
    for (const track of song.tracks) {
      const def = instrument(track.type);
      if (def.kind !== 'notes' || def.idea !== 'chords') continue;
      const pitches = rowNotes(def.base, harmony.key, harmony.scale);
      for (const block of track.blocks) {
        (block.pattern as number[][]).forEach((lane, row) => {
          for (const { step } of notesOf(lane)) expect(chordForStep(step, harmony, song.stepsPerBar).pcs).toContain(mod12(pitches[row]!));
        });
      }
    }
  });

  it('quiets the intro until its fill, drops the kick under a faster snare roll, goes silent for a beat and crashes into the drop', () => {
    const song = startFromStyle(STYLES.find((style) => style.id === 'edm')!);
    const drums = song.tracks.find((track) => track.type === 'drums')!;
    const grid = song.stepsPerBar;
    const [intro, build, drop, end] = [0, 4, 8, 12].map((start) => drums.blocks.find((block) => block.start === start)!.pattern as Record<string, number[]>);
    expect((intro!.clap ?? []).slice(0, 3 * grid).some(Boolean)).toBe(false);
    expect((intro!.clap ?? []).slice(3 * grid).some(Boolean)).toBe(true);
    // The kick carries the first half of the build, then only the snare rolls, faster each bar.
    expect(build!.kick!.slice(0, 2 * grid).some(Boolean)).toBe(true);
    expect(build!.kick!.slice(2 * grid).some(Boolean)).toBe(false);
    const snares = bars([build!.snare!], grid, 4).map((bar) => (JSON.parse(bar) as number[][])[0]!.filter(Boolean).length);
    expect(snares[0]).toBeLessThan(snares[1]!);
    expect(snares[1]).toBeLessThan(snares[2]!);
    // The last beat before the drop is silent on every track.
    const silence = 4 * grid - grid / 4;
    for (const row of Object.values(build!)) expect(row.slice(silence).some(Boolean)).toBe(false);
    for (const track of song.tracks) {
      for (const block of track.blocks.filter((b) => b.start === 4 && !isDrumPattern(b.pattern))) {
        for (const lane of block.pattern as number[][]) {
          for (const { step, length } of notesOf(lane)) expect(step + (length ?? 1)).toBeLessThanOrEqual(silence);
        }
      }
    }
    expect(drop!.kick![0]).toBe(1);
    expect(drop!.crash![0]).toBe(1);
    expect(end!.crash?.some(Boolean) ?? false).toBe(false);
    const [first, , , last] = bars([end!.clap!], grid, 4);
    expect(last).not.toBe(first);
  });

  it('records a key pressed just before the downbeat on the first step of the loop', () => {
    expect(recordStepAt(2 + 4.4 / 16, 2, 16, 64)).toBe(4);
    expect(recordStepAt(2 + 63.7 / 16, 2, 16, 64)).toBe(0);
    expect(recordStepAt(1.9, 2, 16, 64)).toBe(-1);
  });
});
