import { describe, expect, it } from 'vitest';
import { ALL, GLOSSARY, glossaryEntry } from '../../web/src/learn/course';
import { blockAt, setStep } from '../../web/src/core/song/actions';
import type { Song } from '../../web/src/core/song/types';
import { checkCode, hits, readPattern } from '../../web/src/platform/strudel/code';
import { codeMatchesBlock, learnStrudelLines, STRUDEL_LEGEND } from '../../web/src/learn/strudel-code';

function onsets(code: string): number[] {
  const read = readPattern(code);
  if ('problem' in read) throw new Error(read.problem.message);
  return hits(read.pattern, 0, 1).map((h) => Number(h.begin.toFixed(5)));
}

const songs: { label: string; song: Song }[] = [];
for (const l of ALL) {
  const pages = [['listen', l.listen], ['learn', l.learn], ['try', l.try]] as const;
  for (const [name, page] of pages) {
    if (page.song) songs.push({ label: `${l.id}.${name}`, song: page.song });
    for (const [i, ex] of (page.examples ?? []).entries()) {
      songs.push({ label: `${l.id}.${name}.example${i}`, song: ex.song });
    }
  }
}

describe('Learn shows the Strudel code of lesson patterns', () => {
  it('every lesson song and example has valid, compact block code', () => {
    let lines = 0;
    for (const { label, song } of songs) {
      const got = learnStrudelLines(song);
      expect(got.length, label).toBeLessThanOrEqual(3);
      for (const line of got) {
        const where = `${label} ${line.trackId}: ${line.code}`;
        expect(line.label.length, where).toBeGreaterThan(0);
        expect(line.code.length, where).toBeGreaterThan(0);
        expect(line.code, where).not.toContain('\n');
        expect(line.code, where).not.toContain('setcpm(');
        expect(line.code, where).not.toContain('const ');
        expect(checkCode(line.code), where).toBeNull();
        lines++;
      }
    }
    expect(lines).toBeGreaterThan(50);
  });

  it('parsed code has the same onsets as every block it was written from', () => {
    let blocks = 0;
    for (const { label, song } of songs) {
      for (const track of song.tracks) {
        for (const block of track.blocks) {
          expect(codeMatchesBlock(song, track, block), `${label} ${track.id}/${block.id}`).toBe(true);
          blocks++;
        }
      }
    }
    expect(blocks).toBeGreaterThan(50);
  });

  it('Your first beat shows s(...) code and follows a step toggle', () => {
    const lesson = ALL[0]!;
    expect(lesson.title).toBe('Your first beat');
    // The empty Try/Listen start has nothing sounding, so no code is shown.
    expect(learnStrudelLines(lesson.listen.song!)).toEqual([]);

    const song = lesson.learn.song!;
    const lines = learnStrudelLines(song);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines[0]!.trackId).toBe('drums');
    expect(lines[0]!.label).toBe('Drums');
    expect(lines[0]!.code).toContain('s(');
    const before = lines[0]!.code;

    const track = song.tracks[0]!;
    const block = blockAt(track, 0)!;
    const edited = setStep(song, track.id, block.id, 'kick', 1, true);
    const afterLines = learnStrudelLines(edited);
    const after = afterLines[0]!.code;
    expect(after).not.toBe(before);
    expect(checkCode(after)).toBeNull();
    const oldHits = onsets(before);
    const newHits = onsets(after);
    expect(newHits).not.toEqual(oldHits);
    const atBeat2 = (xs: number[]): number => xs.filter((x) => x === 0.25).length;
    expect(atBeat2(newHits)).toBe(atBeat2(oldHits) + 1);
  });

  it('defines the new Strudel glossary words', () => {
    for (const term of ['strudel', 'strudel pattern', 'mini-notation', 'cycle']) {
      const entry = glossaryEntry(term);
      expect(entry, term).toBeTruthy();
      expect(GLOSSARY[term]).toBe(entry);
      expect(entry!.length).toBeGreaterThan(20);
    }
    expect(glossaryEntry('Strudel')).toContain('pattern');
    expect(STRUDEL_LEGEND).toContain('~');
    expect(STRUDEL_LEGEND).toContain('@');
  });
});
