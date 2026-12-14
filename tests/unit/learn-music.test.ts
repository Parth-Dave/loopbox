/* music.ts: the style studies kept for Learn part 2 (song and style customisation). */
import { expect, it } from 'vitest';
import { AVAILABLE_STYLES, arrangement, creativeAnswer, genreArrangement, STYLES } from '../../web/src/learn/music';

it('keeps kick answers on the taught beats in every original arrangement', () => {
  const signatures = new Set<string>();
  for (const style of STYLES) {
    const song = arrangement(style.id, [1, 3]);
    expect(song.bpm).toBe(style.bpm);
    expect(song.length).toBe(1);
    expect(song.tracks[0]!.blocks[0]!.pattern).toMatchObject({ kick: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0] });
    signatures.add(JSON.stringify(song.tracks.map((track) => track.blocks[0]!.pattern)));
  }
  expect(signatures.size).toBe(STYLES.length);
});

it('accepts four creative patterns and rejects both originals', () => {
  const accepted: number[] = [];
  for (let bits = 0; bits < 16; bits++) if (creativeAnswer([0, 1, 2, 3].map((i) => !!(bits & (1 << i))))) accepted.push(bits);
  expect(accepted).toEqual([3, 6, 10, 12]);
});

it('exposes two styles and assigns different actual sounds and instrument roles', () => {
  expect(AVAILABLE_STYLES.map(style => style.id)).toEqual(['neutral', 'pop', 'desi-hip-hop']);
  const pop = genreArrangement('pop'), rap = genreArrangement('desi-hip-hop');
  expect(pop.tracks[0]!.sound).not.toEqual(rap.tracks[0]!.sound);
  expect(pop.tracks.find(track => track.type === 'bass')!.sound.wave).toBe('triangle');
  expect(rap.tracks.find(track => track.type === 'bass')!.sound.wave).toBe('sine');
  expect(pop.tracks.some(track => track.type === 'pad')).toBe(true);
  expect(pop.meter).toEqual({ beats: 6, unit: 8 });
  expect(pop.stepsPerBar).toBe(12);
  expect(pop.prog).toHaveLength(6);
  expect(rap.tracks.some(track => track.type === 'pad')).toBe(false);
});

it('keeps every phase on its meter grid and gives the opening fewer audible roles', () => {
  for (const style of ['pop', 'desi-hip-hop'] as const) {
    const opening = genreArrangement(style, 'opening');
    const verse = genreArrangement(style, 'verse');
    const full = genreArrangement(style, 'full');
    expect(opening.tracks.filter(track => !track.mute).length).toBeLessThan(verse.tracks.length);
    expect(full.tracks[0]!.vol).toBeGreaterThan(verse.tracks[0]!.vol);
    for (const song of [opening, verse, full]) for (const track of song.tracks) for (const block of track.blocks) {
      const lanes = Array.isArray(block.pattern) ? block.pattern : Object.values(block.pattern);
      for (const lane of lanes) expect(lane.length).toBe(song.stepsPerBar);
    }
  }
});
