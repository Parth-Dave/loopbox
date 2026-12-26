import { describe, expect, it } from 'vitest';
import { defaultSong } from '../../web/src/core/song/actions';
import { addEffect, setEffect } from '../../web/src/core/song/effects';
import { barSeconds } from '../../web/src/core/audio/render';
import { Schedule } from '../../web/src/platform/strudel/schedule';
import { tapeCents } from '../../web/src/platform/strudel/audio/voices';
import type { StrudelAudio } from '../../web/src/platform/strudel/audio';
import type { Song, Track } from '../../web/src/core/song/types';

interface Hit { value: Record<string, any>; time: number; gate: number; track: Track }

function capture(song: Song, bars = song.length): Hit[] {
  const hits: Hit[] = [];
  const fake = {
    trigger: (value: Record<string, any>, track: Track, time: number, gate: number) => {
      hits.push({ value, time, gate, track });
    },
    noise: () => ({ stop() {} }),
  } as unknown as StrudelAudio;
  const schedule = new Schedule(fake);
  schedule.reset(0);
  const grid = song.stepsPerBar;
  const barSec = barSeconds(song);
  for (let i = 0; i < bars * grid; i++) schedule.step(song, (i / grid) * barSec, 1, song.length - 1);
  return hits;
}

function hitSong(): Song {
  const base = defaultSong();
  const track = base.tracks.find((t) => t.type === 'drums')!;
  const bars = 4;
  const grid = 16;
  const lane = Array(bars * grid).fill(0);
  for (let i = 0; i < lane.length; i += 2) lane[i] = 1;
  return {
    ...base,
    length: bars,
    tracks: [{ ...track, blocks: [{ id: 'hits', start: 0, bars, on: true, grid, pattern: { kick: lane } }] }],
  };
}

function withStop(song: Song, amount = 1, bar = 0, to = 2): Song {
  const placed = addEffect(song, { level: 'songBar', bar, to }, 'stop', `stop-${bar}-${to}`);
  return setEffect(placed, `stop-${bar}-${to}`, { amount });
}

const gap = (hits: Hit[]): number => (hits.at(-1)!.time - hits[0]!.time) / Math.max(1, hits.length - 1);

describe('Stop effect on the Strudel schedule', () => {
  it('without Stop keeps onsets and gates unchanged (and no movetape)', () => {
    const song = hitSong();
    const hits = capture(song);
    expect(hits).toHaveLength(32);
    expect(hits.every((h) => h.value.movetape === undefined)).toBe(true);
    const step = barSeconds(song) / 8;
    for (let i = 1; i < hits.length; i++) {
      expect(hits[i]!.time - hits[i - 1]!.time).toBeCloseTo(step, 9);
    }
    for (const h of hits) expect(h.gate).toBeCloseTo(barSeconds(song) / 16, 9);
  });

  it('slows onsets, stretches gates and bends pitch downward inside the Stop stretch', () => {
    const plainSong = hitSong();
    const plain = capture(plainSong);
    const stopped = capture(withStop(plainSong, 1));
    const inside = stopped.filter((h) => h.value.movetape && h.value.bar < 2);
    expect(inside.length).toBeGreaterThan(4);
    // Like .tapestop(), late music past the consumed tape is not replayed.
    expect(inside.length).toBeLessThan(plain.filter((h) => h.value.bar < 2).length);

    for (const hit of inside) {
      const move = hit.value.movetape;
      expect(move.amount).toBe(1);
      expect(move.a).toBeGreaterThanOrEqual(0);
      expect(move.b).toBeLessThanOrEqual(1 + 1e-9);
      expect(move.b).toBeGreaterThan(move.a);
      expect(move.run).toBeGreaterThan(0);
      expect(Number.isFinite(move.run)).toBe(true);
      // The same detune curve used by voices.ts bends down from a to b.
      expect(tapeCents(move.amount, move.b)).toBeLessThan(tapeCents(move.amount, move.a));
      expect(tapeCents(move.amount, move.b)).toBeLessThan(0);
    }

    const sorted = [...inside].sort((a, b) => a.time - b.time);
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i]!.value.movetape.a).toBeGreaterThanOrEqual(sorted[i - 1]!.value.movetape.a - 1e-9);
    }
    expect(sorted.at(-1)!.value.movetape.b).toBeGreaterThan(sorted[0]!.value.movetape.b + 0.2);

    // Spacing grows through the stretch (later bar's hits are further apart).
    const early = sorted.filter((h) => h.value.bar < 1);
    const late = sorted.filter((h) => h.value.bar >= 1);
    expect(early.length).toBeGreaterThan(2);
    expect(late.length).toBeGreaterThan(2);
    expect(gap(late)).toBeGreaterThan(gap(early) * 1.15);

    // A hit in bar 1 is heard later than in the plain schedule.
    const plainBar1 = plain.find((h) => h.value.bar >= 1)!;
    const stopBar1 = stopped.find((h) => h.value.bar >= 1 && h.value.movetape)!;
    expect(stopBar1.time).toBeGreaterThan(plainBar1.time + 0.001);

    // Gates inside the stretch are stretched and still positive/finite.
    const plainByBar = new Map(plain.map((h) => [h.value.bar, h]));
    let stretched = 0;
    for (const hit of inside) {
      expect(Number.isFinite(hit.time)).toBe(true);
      expect(Number.isFinite(hit.gate)).toBe(true);
      expect(hit.gate).toBeGreaterThanOrEqual(0.005);
      const original = plainByBar.get(hit.value.bar);
      if (original && hit.value.bar > 0.5) {
        expect(hit.gate).toBeGreaterThan(original.gate);
        stretched++;
      }
    }
    expect(stretched).toBeGreaterThan(0);
  });

  it('leaves hits outside the Stop stretch untouched', () => {
    const song = hitSong();
    const plain = capture(song);
    const stopped = capture(withStop(song, 1));
    const outsidePlain = plain.filter((h) => h.value.bar >= 2);
    const outsideStop = stopped.filter((h) => h.value.bar >= 2);
    expect(outsideStop).toHaveLength(outsidePlain.length);
    expect(outsideStop.length).toBeGreaterThan(0);
    for (let i = 0; i < outsidePlain.length; i++) {
      expect(outsideStop[i]!.time).toBeCloseTo(outsidePlain[i]!.time, 9);
      expect(outsideStop[i]!.gate).toBeCloseTo(outsidePlain[i]!.gate, 9);
      expect(outsideStop[i]!.value.movetape).toBeUndefined();
    }
  });

  it('does nothing when amount is 0 or the track is muted', () => {
    const song = hitSong();
    const plain = capture(song);
    const zero = capture(withStop(song, 0));
    expect(zero).toHaveLength(plain.length);
    for (let i = 0; i < plain.length; i++) {
      expect(zero[i]!.time).toBeCloseTo(plain[i]!.time, 9);
      expect(zero[i]!.gate).toBeCloseTo(plain[i]!.gate, 9);
      expect(zero[i]!.value.movetape).toBeUndefined();
    }
    const muted = { ...song, tracks: song.tracks.map((t) => ({ ...t, mute: true })) };
    expect(capture(withStop(muted, 1))).toEqual([]);
  });

  it('does not accumulate across separate stretches and never yields NaN/zero durations', () => {
    const song = hitSong();
    let two = withStop(song, 0.6, 0, 1);
    two = withStop(two, 0.6, 2, 4);
    const hits = capture(two);
    for (const hit of hits) {
      expect(Number.isFinite(hit.time)).toBe(true);
      expect(Number.isFinite(hit.gate)).toBe(true);
      expect(hit.gate).toBeGreaterThanOrEqual(0.005);
      expect(hit.time).toBeGreaterThanOrEqual(0);
      if (hit.value.movetape) {
        const move = hit.value.movetape;
        expect(Number.isFinite(move.a)).toBe(true);
        expect(Number.isFinite(move.b)).toBe(true);
        expect(Number.isFinite(move.run)).toBe(true);
        expect(move.a).toBeGreaterThanOrEqual(0);
        expect(move.b).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
    // The second stretch starts near the start of its own curve, not where the first ended.
    const second = hits.filter((h) => h.value.movetape && h.value.bar >= 2 && h.value.bar < 4);
    expect(second.length).toBeGreaterThan(0);
    expect(second[0]!.value.movetape.a).toBeLessThan(0.1);
    // Trigger order stays non-decreasing in wall time.
    for (let i = 1; i < hits.length; i++) {
      expect(hits[i]!.time).toBeGreaterThanOrEqual(hits[i - 1]!.time - 1e-9);
    }
    // Even a tiny amount stays gentle, finite, and strictly positive in gate/time.
    const mild = capture(withStop(song, 0.01, 0, 2));
    for (const hit of mild) {
      expect(Number.isFinite(hit.time)).toBe(true);
      expect(Number.isFinite(hit.gate)).toBe(true);
      expect(hit.gate).toBeGreaterThanOrEqual(0.005);
    }
  });
});
