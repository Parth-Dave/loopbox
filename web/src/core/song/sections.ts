/* Named sections (C5): "Intro", "Verse", "Drop" over a run of bars. They are only names:
   nothing about the sound changes. A song with none has no `sections` field. */
import type { Section, Song } from './types';

export const MAX_SECTION_NAME = 24;
/** Names offered first; any other name can be typed. */
export const SECTION_NAMES = ['Intro', 'Verse', 'Chorus', 'Drop', 'Bridge', 'Outro'] as const;

const tidy = (name: string): string => name.replace(/\s+/g, ' ').trim().slice(0, MAX_SECTION_NAME);

function withSections(song: Song, list: Section[]): Song {
  const next = { ...song };
  if (list.length) next.sections = list.sort((a, b) => a.start - b.start);
  else delete next.sections;
  return next;
}

/** The section a bar is in, if any. */
export function sectionAt(song: Song, bar: number): Section | undefined {
  return song.sections?.find((s) => bar >= s.start && bar < s.start + s.bars);
}

/** Names the bars from `start` for `bars` bars. Sections it overlaps are cut back or removed. An empty name removes the section there. */
export function setSection(song: Song, start: number, bars: number, name: string): Song {
  const n = tidy(name);
  if (!n) return removeSection(song, start);
  if (!Number.isInteger(start) || start < 0 || start >= song.length) return song;
  const len = Math.max(1, Math.min(Math.round(bars), song.length - start));
  const end = start + len;
  const kept: Section[] = [];
  for (const s of song.sections ?? []) {
    const sEnd = s.start + s.bars;
    if (sEnd <= start || s.start >= end) kept.push(s);
    else {
      // Keep the part before the new section, and the part after it.
      if (s.start < start) kept.push({ ...s, bars: start - s.start });
      if (sEnd > end) kept.push({ ...s, start: end, bars: sEnd - end });
    }
  }
  return withSections(song, [...kept, { start, bars: len, name: n }]);
}

/** Removes the section that holds this bar. */
export function removeSection(song: Song, bar: number): Song {
  const s = sectionAt(song, bar);
  if (!s) return song;
  return withSections(song, (song.sections ?? []).filter((x) => x !== s));
}

/** Sections after a bar is removed: those after it move back, the one holding it gets a bar shorter. */
/** A new bar at `at`: later sections move one bar later; a section the bar lands inside grows by one. */
export function sectionsWithBar(sections: readonly Section[] | undefined, at: number): Section[] | undefined {
  if (!sections?.length) return undefined;
  return sections.map((s) => (at <= s.start ? { ...s, start: s.start + 1 } : at < s.start + s.bars ? { ...s, bars: s.bars + 1 } : s));
}

export function sectionsWithoutBar(sections: readonly Section[] | undefined, bar: number): Section[] | undefined {
  if (!sections?.length) return undefined;
  const out: Section[] = [];
  for (const s of sections) {
    if (bar >= s.start + s.bars) out.push(s);
    else if (bar < s.start) out.push({ ...s, start: s.start - 1 });
    else if (s.bars > 1) out.push({ ...s, bars: s.bars - 1 });
  }
  return out.length ? out : undefined;
}

/** Reads sections from any source: whole bars inside the song, no overlaps, short names. Returns what was kept and whether anything was changed. */
export function readSections(raw: unknown, length: number): { list: Section[]; changed: boolean } {
  if (!Array.isArray(raw)) return { list: [], changed: raw !== undefined };
  let song = { length, sections: undefined } as unknown as Song;
  let changed = false;
  for (const x of raw) {
    const o = x as { start?: unknown; bars?: unknown; name?: unknown };
    const ok = !!o && typeof o === 'object' && Number.isInteger(o.start) && Number.isInteger(o.bars) && typeof o.name === 'string';
    if (!ok || (o.start as number) < 0 || (o.start as number) >= length || (o.bars as number) < 1 || !tidy(o.name as string)) {
      changed = true;
      continue;
    }
    const before = song.sections?.length ?? 0;
    song = setSection(song, o.start as number, o.bars as number, o.name as string);
    const s = sectionAt(song, o.start as number)!;
    if (s.bars !== o.bars || s.name !== o.name || (song.sections?.length ?? 0) !== before + 1) changed = true;
  }
  return { list: song.sections ?? [], changed };
}
