import { describe, expect, it } from 'vitest';
import { defaultSong, setStep } from '../../web/src/core/song/actions';
import { notesOf } from '../../web/src/core/notes';
import { rowNotes } from '../../web/src/core/theory';
import { writeBlock } from '../../web/src/core/strudel/write';
import { checkCode, hits, readPattern } from '../../web/src/platform/strudel/code';

function shape(code: string, cycles = 1): string[] {
  const r = readPattern(code);
  if ('problem' in r) throw new Error('rejected: ' + r.problem.message);
  return hits(r.pattern, 0, cycles).map((h) => `${h.begin.toFixed(6)}-${h.end.toFixed(6)}|s=${h.value.s ?? ''}|n=${h.value.note ?? ''}`).sort();
}

describe('compact idiomatic writeBlock', () => {
  it('writes a typical drum block as one s("a, b, ...") comma-lane string without stack()', () => {
    const song = defaultSong();
    const track = song.tracks[0]!;
    const block = track.blocks[0]!;
    const code = writeBlock(song, track, block);
    expect(checkCode(code)).toBeNull();
    expect(code.startsWith('s("')).toBe(true);
    expect(code).not.toContain('stack(');
    expect(code).not.toContain('\n');
    expect(code.slice(3, code.lastIndexOf('")')).split(',').length).toBeGreaterThanOrEqual(3);
  });

  it('comma lanes in s(...) produce identical events to stacking separate s() per lane', () => {
    let song = defaultSong();
    const drumTrack = song.tracks[0]!;
    drumTrack.blocks = drumTrack.blocks.map((b) => ({ ...b }));
    song = { ...song, tracks: [drumTrack] };
    song = setStep(song, drumTrack.id, song.tracks[0]!.blocks[0]!.id, 'kick', 3, true);
    const track = song.tracks[0]!;
    const block = track.blocks[0]!;
    const merged = writeBlock(song, track, block);
    const calls: string[] = [];
    for (const [id, lane] of Object.entries(block.pattern as Record<string, number[]>)) {
      if (!lane.some(Boolean)) continue;
      calls.push(`s("${lane.map((v) => (v === 1 || v === 3 ? id : '~')).join(' ')}")`);
    }
    expect(shape(merged)).toEqual(shape(calls.length === 1 ? calls[0]! : `stack(${calls.join(', ')})`));
  });

  it('note() comma lanes with held @n notes and default gates keep identical pitches and spans', () => {
    const base = defaultSong().tracks[0]!;
    const pattern = Array.from({ length: 8 }, (_, r) => {
      const lane = new Array<number>(16).fill(0);
      if (r === 0) { lane[0] = 3; lane[1] = 2; lane[2] = 2; } // HELD_ONSET + 2 HOLD -> length 3
      if (r === 2) { lane[4] = 1; lane[10] = 1; }
      if (r === 4) { lane[6] = 1; }
      return lane;
    });
    const noteTrack = {
      ...base,
      id: 'test-lead',
      type: 'lead',
      blocks: [{ ...base.blocks[0]!, id: 'b-note', start: 0, bars: 1, pattern }],
    };
    const song = { ...defaultSong(), tracks: [noteTrack] };
    const code = writeBlock(song, noteTrack, noteTrack.blocks[0]!);
    expect(checkCode(code)).toBeNull();

    const notes = rowNotes(60, song.key, song.scale, pattern.length);
    const calls: string[] = [];
    for (let r = 0; r < pattern.length; r++) {
      for (const n of notesOf(pattern[r]!)) {
        const arr = new Array<string>(16).fill('~');
        arr[n.step] = n.length && n.length > 1 ? `${notes[r]}@${n.length}` : String(notes[r]);
        if (n.length) arr.fill('', n.step + 1, n.step + n.length);
        calls.push(`note("${arr.filter(Boolean).join(' ')}")`);
      }
    }
    expect(shape(code)).toEqual(shape(calls.length === 1 ? calls[0]! : `stack(${calls.join(', ')})`));
  });
});
