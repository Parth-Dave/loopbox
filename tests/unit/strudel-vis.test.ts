import { describe, expect, it } from 'vitest';
import {
  addBar, addTrack, defaultSong, setBlockCode, setBlockLength, setMute, setSolo, toggleBlock,
} from '../../web/src/core/song/actions';
import type { Song } from '../../web/src/core/song/types';
import { patternVisTracks, visWindow, type VisTrack } from '../../web/src/workspaces/code/vis-data';
import { seeded } from './helpers/legacy';

function assertSane(tracks: VisTrack[], cycles: number): void {
  for (const tr of tracks) {
    for (const e of tr.events) {
      expect(Number.isFinite(e.begin)).toBe(true);
      expect(Number.isFinite(e.end)).toBe(true);
      expect(e.begin).toBeGreaterThanOrEqual(0);
      expect(e.end).toBeLessThanOrEqual(cycles + 1e-9);
      expect(e.end).toBeGreaterThan(e.begin);
      if (e.kind === 'note') {
        expect(typeof e.pitch).toBe('number');
        expect(Number.isFinite(e.pitch)).toBe(true);
        expect(tr.pitchMax).toBeGreaterThan(tr.pitchMin);
      } else {
        expect(e.pitch).toBeUndefined();
        expect(tr.lanes[e.lane]).toBe(e.label);
        expect(e.lane).toBeGreaterThanOrEqual(0);
        expect(e.lane).toBeLessThan(tr.lanes.length);
      }
    }
  }
}

describe('Strudel pattern visualisation view-model', () => {
  it('draws off-grid triplet Strudel onsets at their true positions, not the step grid', () => {
    const base = defaultSong();
    const track = base.tracks[0]!;
    const block = track.blocks[0]!;
    const song = setBlockCode(base, track.id, block.id, 's("kick*3")');

    const tracks = patternVisTracks(song, 0, 1);
    expect(tracks).toHaveLength(1);
    const tr = tracks[0]!;
    expect(tr.trackId).toBe(track.id);
    expect(tr.events).toHaveLength(3);
    tr.events.forEach((e, i) => {
      expect(e.begin).toBeCloseTo(i / 3, 4);
      expect(['drum', 'note']).toContain(e.kind);
      expect(e.kind).toBe('drum');
      expect(e.label).toBe('kick');
      expect(e.lane).toBe(0);
    });
    expect(tr.lanes).toEqual(['kick']);
    assertSane(tracks, 1);
  });

  it('expands note pitches and keeps drum lanes consistent across a window', () => {
    let song = addTrack(defaultSong(), 'lead', seeded(3));
    const lead = song.tracks.find((t) => t.type === 'lead')!;
    song = setBlockCode(song, lead.id, lead.blocks[0]!.id, 'note("C4 [E4,G4]")');

    const tracks = patternVisTracks(song, 0, 1);
    expect(tracks).toHaveLength(2);

    const notes = tracks.find((t) => t.trackId === lead.id)!;
    expect(notes.events.map((e) => e.kind)).toEqual(['note', 'note', 'note']);
    expect(notes.events.map((e) => e.label)).toEqual(['C4', 'E4', 'G4']);
    expect(notes.events.map((e) => e.pitch)).toEqual([60, 64, 67]);
    expect(notes.events[0]!.begin).toBeCloseTo(0, 5);
    expect(notes.events[1]!.begin).toBeCloseTo(0.5, 5);
    expect(notes.events[2]!.begin).toBeCloseTo(0.5, 5);
    expect(notes.events.every((e) => e.lane === 0)).toBe(true);
    expect(notes.lanes).toEqual([]);
    expect(notes.pitchMin).toBe(59);
    expect(notes.pitchMax).toBe(68);
    expect(notes.ink).toBeTruthy();

    const drums = tracks.find((t) => t.trackId === song.tracks[0]!.id)!;
    expect(drums.events.length).toBeGreaterThan(0);
    expect(drums.events.every((e) => e.kind === 'drum')).toBe(true);
    expect(new Set(drums.lanes).size).toBe(drums.lanes.length);
    for (const e of drums.events) {
      expect(drums.lanes[e.lane]).toBe(e.label);
      expect(e.label.startsWith('loopbox_')).toBe(false);
    }
    assertSane(tracks, 1);
  });

  it('positions events relative to the window start (from = 1 shifts positions by 1)', () => {
    let song = defaultSong();
    const track = song.tracks[0]!;
    const block = track.blocks[0]!;
    song = setBlockCode(song, track.id, block.id, 's("kick*3")');
    song = addBar(song);

    const wide = patternVisTracks(song, 0, 2);
    expect(wide).toHaveLength(1);
    expect(wide[0]!.events).toHaveLength(6);
    const second = patternVisTracks(song, 1, 1);
    expect(second).toHaveLength(1);
    expect(second[0]!.events).toHaveLength(3);
    second[0]!.events.forEach((e, i) => {
      expect(e.begin).toBeCloseTo(wide[0]!.events[i + 3]!.begin - 1, 5);
      expect(e.end).toBeCloseTo(wide[0]!.events[i + 3]!.end - 1, 5);
      expect(e.begin).toBeCloseTo(i / 3, 4);
    });
    assertSane(wide, 2);
    assertSane(second, 1);
  });

  it('omits muted tracks, muted blocks and non-solo tracks while another is soloed', () => {
    const base = defaultSong();
    const drums = base.tracks[0]!;
    expect(patternVisTracks(setMute(base, drums.id, true), 0, 1)).toEqual([]);
    expect(patternVisTracks(toggleBlock(base, drums.id, 0), 0, 1)).toEqual([]);

    let duo = addTrack(base, 'lead', seeded(3));
    const lead = duo.tracks.find((t) => t.type === 'lead')!;
    duo = setBlockCode(duo, lead.id, lead.blocks[0]!.id, 'note("C4")');
    const soloed = patternVisTracks(setSolo(duo, lead.id, true), 0, 1);
    expect(soloed.map((t) => t.trackId)).toEqual([lead.id]);
    expect(soloed[0]!.events.length).toBeGreaterThan(0);
  });

  it('plays a multi-bar code block by its own local cycle for each song bar', () => {
    let song = defaultSong();
    const track = song.tracks[0]!;
    const first = track.blocks[0]!;
    song = addBar(song);
    song = setBlockLength(song, track.id, first.id, 2);
    song = setBlockCode(song, track.id, first.id, 's("<kick snare>")');
    expect(song.length).toBeGreaterThanOrEqual(2);

    const tracks = patternVisTracks(song, 0, 2);
    expect(tracks).toHaveLength(1);
    const evs = tracks[0]!.events;
    expect(evs.map((e) => e.label)).toEqual(['kick', 'snare']);
    expect(evs[0]!.begin).toBeCloseTo(0, 5);
    expect(evs[1]!.begin).toBeCloseTo(1, 5);
    expect(evs[1]!.begin).toBeGreaterThanOrEqual(1);
    expect(evs[1]!.begin).toBeLessThan(2);
    assertSane(tracks, 2);
  });

  it('plays a multi-bar step block with .slow(bars) so bar 2 matches bar 1 shifted one bar', () => {
    let song: Song = defaultSong();
    const track = song.tracks[0]!;
    const first = track.blocks[0]!;
    song = setBlockLength(song, track.id, first.id, 2);
    expect(song.length).toBeGreaterThanOrEqual(2);

    const tracks = patternVisTracks(song, 0, 2);
    expect(tracks).toHaveLength(1);
    const evs = tracks[0]!.events;
    const bar1 = evs.filter((e) => e.begin < 1);
    const bar2 = evs.filter((e) => e.begin >= 1);
    expect(bar1.length).toBeGreaterThan(0);
    expect(bar2.length).toBe(bar1.length);
    const b1 = bar1.map((e) => e.begin).sort((a, b) => a - b);
    const b2 = bar2.map((e) => e.begin - 1).sort((a, b) => a - b);
    b2.forEach((x, i) => expect(x).toBeCloseTo(b1[i]!, 4));
    expect(bar2.map((e) => e.label).sort()).toEqual(bar1.map((e) => e.label).sort());
    assertSane(tracks, 2);
  });

  it('maps the playhead into 0..1 inside the window and null outside or when stopped', () => {
    expect(visWindow(0, 4, 0)).toBe(0);
    expect(visWindow(0, 4, 2)).toBe(0.5);
    expect(visWindow(0, 4, 4)).toBe(1);
    expect(visWindow(1, 2, 2)).toBe(0.5);
    expect(visWindow(0, 4, -0.1)).toBeNull();
    expect(visWindow(0, 4, 4.1)).toBeNull();
    expect(visWindow(0, 4, null)).toBeNull();
    expect(visWindow(0, 4, Number.NaN)).toBeNull();
    expect(visWindow(0, 0, 0)).toBeNull();
  });

  it('keeps every event finite and clipped within the requested window', () => {
    const base = defaultSong();
    const track = base.tracks[0]!;
    const song = setBlockCode(base, track.id, track.blocks[0]!.id, 's("kick*3 snare ~")');
    for (const [from, cycles] of [[0, 1], [0.5, 1], [0.25, 1.5], [0, 4]] as const) {
      assertSane(patternVisTracks(song, from, cycles), cycles);
    }
    // Out-of-range requests clamp safely rather than throwing.
    expect(() => patternVisTracks(song, -3, 99)).not.toThrow();
    expect(patternVisTracks(song, 5, 1)).toEqual([]);
  });
});
