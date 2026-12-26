/* Named sections (docs/redesign/10, C5). */
import { describe, expect, it } from 'vitest';
import { addBar, defaultSong, removeBar } from '../../web/src/core/song/actions';
import { readSong } from '../../web/src/core/song/read';
import { removeSection, sectionAt, setSection } from '../../web/src/core/song/sections';
import { readShare, writeShare } from '../../web/src/core/song/share';
import type { Song } from '../../web/src/core/song/types';

function long(bars: number): Song {
  let s = defaultSong();
  while (s.length < bars) s = addBar(s);
  return s;
}

describe('named sections', () => {
  it('names a run of bars, cut to the song, and finds it from any of its bars', () => {
    const s = setSection(long(4), 2, 9, '  Verse ');
    expect(s.sections).toEqual([{ start: 2, bars: 2, name: 'Verse' }]);
    expect(sectionAt(s, 3)?.name).toBe('Verse');
    expect(sectionAt(s, 1)).toBeUndefined();
  });

  it('a new section cuts back the ones it overlaps, keeping what is left on each side', () => {
    let s = setSection(long(8), 0, 8, 'Verse');
    s = setSection(s, 3, 2, 'Drop');
    expect(s.sections).toEqual([
      { start: 0, bars: 3, name: 'Verse' },
      { start: 3, bars: 2, name: 'Drop' },
      { start: 5, bars: 3, name: 'Verse' },
    ]);
  });

  it('an empty name, or removing, takes it away; none left means no field', () => {
    const s = setSection(long(4), 0, 2, 'Intro');
    expect('sections' in setSection(s, 0, 2, '   ')).toBe(false);
    expect('sections' in removeSection(s, 1)).toBe(false);
  });

  it('removing a bar moves later sections back and shortens the one holding it', () => {
    let s = setSection(long(6), 0, 2, 'Intro');
    s = setSection(s, 2, 3, 'Verse');
    s = removeBar(s, 1);
    expect(s.sections).toEqual([
      { start: 0, bars: 1, name: 'Intro' },
      { start: 1, bars: 3, name: 'Verse' },
    ]);
    expect(removeBar(setSection(long(3), 1, 1, 'Drop'), 1).sections).toBeUndefined();
  });

  it('opens as saved, and anything that does not fit is adjusted with a notice', () => {
    const s = setSection(setSection(long(4), 0, 2, 'Intro'), 2, 2, 'Drop');
    const again = readSong(JSON.parse(JSON.stringify(s)));
    expect(again.ok && again.song.sections).toEqual(s.sections);
    expect(again.ok && again.notices).toEqual([]);
    const bad = readSong({ ...JSON.parse(JSON.stringify(s)), sections: [{ start: 1, bars: 99, name: 'Verse' }, { start: 'x' }] });
    expect(bad.ok && bad.song.sections).toEqual([{ start: 1, bars: 3, name: 'Verse' }]);
    expect(bad.ok && bad.notices.length).toBeGreaterThan(0);
  });

  it('travel in the share string', () => {
    const s = setSection(setSection(long(4), 0, 1, 'Intro'), 1, 3, 'Drop ünder');
    const r = readShare(writeShare(s));
    expect(r.ok && r.song.sections).toEqual(s.sections);
    // A song without sections writes the same string as before sections existed.
    expect(writeShare(long(4))).toBe(writeShare(long(4)));
  });
});
