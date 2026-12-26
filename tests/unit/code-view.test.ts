import { describe, expect, it } from 'vitest';
import { defaultSong, setBlockCode } from '../../web/src/core/song/actions';
import type { Song } from '../../web/src/core/song/types';
import { writeSong } from '../../web/src/core/strudel';
import {
  applyLoopCode,
  lineLabel,
  loopRows,
  rowDraftLines,
  strudelUrl,
} from '../../web/src/workspaces/code/code-model';

function twoTrackSong(): Song {
  const song = defaultSong();
  const first = song.tracks[0]!;
  const second = {
    ...first,
    id: 'track-2',
    blocks: first.blocks.map((b) => ({ ...b, id: 'block-2' })),
  };
  song.tracks.push(second);
  return setBlockCode(song, second.id, 'block-2', 's("bd bd sd")');
}

function decodeStrudelUrl(url: string): string {
  const fragment = url.slice(url.indexOf('#') + 1);
  const binary = atob(decodeURIComponent(fragment));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

describe('Code view model', () => {
  it('builds one loop row per block, with exact program slices and own flags', () => {
    const song = twoTrackSong();
    const program = writeSong(song);
    const rows = loopRows(program);

    expect(rows).toHaveLength(program.loops.length);
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((r) => r.name)).size).toBe(rows.length);
    for (const [i, loop] of program.loops.entries()) {
      const row = rows[i]!;
      expect(row.name).toBe(loop.name);
      expect(row.trackId).toBe(loop.trackId);
      expect(row.blockIds).toEqual(loop.blockIds);
      expect(row.own).toBe(loop.own);
      expect(row.code).toBe(loop.code);
      expect(row.code).toBe(program.text.slice(loop.at, loop.at + loop.code.length));
    }
    expect(rows[0]!.own).toBe(false);
    expect(rows[1]!.own).toBe(true);
    expect(rows[1]!.code).toBe('s("bd bd sd")');
  });

  it('applies edited loop code to every block in a loop', () => {
    const calls: [string, string, string][] = [];
    applyLoopCode({ trackId: 't1', blockIds: ['a', 'b'] }, 's("hh")', (trackId, blockId, code) => {
      calls.push([trackId, blockId, code]);
    });
    expect(calls).toEqual([
      ['t1', 'a', 's("hh")'],
      ['t1', 'b', 's("hh")'],
    ]);

    const none: [string, string, string][] = [];
    applyLoopCode({ trackId: 't1', blockIds: [] }, 's("hh")', (...args) => none.push(args));
    expect(none).toEqual([]);
  });

  it('labels arrangement lines and sizes loop textareas', () => {
    expect(lineLabel({ muted: false })).toBe('$:');
    expect(lineLabel({ muted: true })).toBe('_$:');
    expect(rowDraftLines('s("bd")')).toBe(1);
    expect(rowDraftLines('a\nb\nc')).toBe(3);
    expect(rowDraftLines(Array(10).fill('x').join('\n'))).toBe(6);
  });

  it('encodes strudel.cc links as encodeURIComponent(base64(utf8))', () => {
    const source = 'setcpm(120)\n$x: s("bd/2").room(0.5) // + comment';
    const url = strudelUrl(source);
    expect(url.startsWith('https://strudel.cc/#')).toBe(true);
    expect(decodeURIComponent(url.slice(url.indexOf('#') + 1))).toBe(btoa(source));
    expect(decodeStrudelUrl(url)).toBe(source);

    const unicode = '~ π note("é")';
    expect(decodeStrudelUrl(strudelUrl(unicode))).toBe(unicode);

    // UTF-8 bytes E0 BF BF encode to base64 "4L+/"; the fragment URI-encodes + and /.
    const plusSlash = '\u0fff';
    expect(strudelUrl(plusSlash)).toBe('https://strudel.cc/#4L%2B%2F');
    expect(decodeStrudelUrl(strudelUrl(plusSlash))).toBe(plusSlash);

    // Known short ASCII example, same format as the official Strudel docs link.
    expect(strudelUrl('setcps(1)')).toBe('https://strudel.cc/#c2V0Y3BzKDEp');
  });

  it('round-trips the default song strudel.cc program through the link', () => {
    const song = defaultSong();
    const text = writeSong(song, { target: 'strudel' }).text;
    const url = strudelUrl(text);
    expect(url.startsWith('https://strudel.cc/#')).toBe(true);
    expect(decodeStrudelUrl(url)).toBe(text);
  });

  it('writes plain Strudel program text without Loopbox-only sound names', () => {
    const song = defaultSong();
    const plain = writeSong(song, { target: 'strudel' });
    const loopbox = writeSong(song, { target: 'loopbox' });

    expect(loopbox.text).toContain('loopbox');
    expect(plain.text).not.toContain('loopbox');
    for (const loop of plain.loops) {
      expect(loop.code).not.toContain('loopbox_');
      expect(loop.code).not.toContain('.bank("loopbox")');
    }
    for (const line of plain.lines) {
      expect(line.code).not.toContain('.bank("loopbox")');
      expect(line.code).not.toContain('loopbox_');
    }
    // Drums are written with native Strudel names (kick -> bd).
    expect(plain.loops[0]!.code).toMatch(/^s\("[^"]*\bbd\b[^"]*"\)$/);
    expect(plain.loops[0]!.code).not.toContain('kick');
  });
});
