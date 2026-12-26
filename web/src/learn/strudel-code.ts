/* The Strudel code behind what a lesson page is playing.
   Each line is one block's pattern, written by core/strudel's writeBlock and squeezed onto
   one line for display, so learners can connect the grid they edit with Strudel's language.
   Layer: learn may import core and platform; core stays package-free. */
import { isOnset } from '../core/notes';
import { isDrumPattern, type Pattern } from '../core/patterns';
import { blockAt, gridOf, trackName } from '../core/song/actions';
import type { Block, Song, Track } from '../core/song/types';
import { writeBlock } from '../core/strudel';
import { hits, readPattern } from '../platform/strudel/code';

export interface StrudelCodeLine {
  trackId: string;
  label: string;
  code: string;
}

/** Tiny key for the mini-notation symbols that appear in lesson patterns. */
export const STRUDEL_LEGEND = '~ rest · * repeat · , layer · @n hold · <a b> turns per bar';

/** Squeezes writeBlock's multi-line stack(...) into one compact line that still parses. */
function compactCode(code: string): string {
  return code
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')');
}

function blockSounds(block: Block): boolean {
  if (block.code !== undefined) {
    const own = block.code.trim();
    return own.length > 0 && own !== 'silence';
  }
  const lanes: number[][] = isDrumPattern(block.pattern) ? Object.values(block.pattern) : block.pattern;
  return lanes.some((lane) => lane.some(isOnset));
}

/**
 * Up to three sounding tracks on `bar`, each with its label and its block's Strudel code.
 * Silent, muted, soloed-out or empty blocks are skipped so pages without patterns stay clean.
 */
export function learnStrudelLines(song: Song, bar = 0): StrudelCodeLine[] {
  const lines: StrudelCodeLine[] = [];
  const solo = song.tracks.some((t) => t.solo);
  for (const track of song.tracks) {
    if (lines.length >= 3) break;
    if (track.mute || (solo && !track.solo)) continue;
    const block = blockAt(track, bar) ?? track.blocks.find((b) => b.on && blockSounds(b));
    if (!block || !block.on || !blockSounds(block)) continue;
    // Use the block's own bar range so multi-bar/song blocks read from their first bar.
    const code = compactCode(writeBlock(song, track, block, 'loopbox'));
    if (!code || code === 'silence') continue;
    lines.push({ trackId: track.id, label: trackName(song, track), code });
  }
  return lines;
}

const round = (n: number): number => Number(n.toFixed(5));

/** Onset positions of a step block's lanes, expressed in Strudel cycles (one bar per cycle). */
function blockOnsets(song: Song, block: Block): number[] {
  const grid = gridOf(song, block);
  const lanes: number[][] = isDrumPattern(block.pattern) ? Object.values(block.pattern) : block.pattern;
  const out: number[] = [];
  for (const lane of lanes) {
    for (let step = 0; step < lane.length; step++) {
      if (isOnset(lane[step]!)) out.push(round(step / grid));
    }
  }
  return out.sort((a, b) => a - b);
}

/**
 * True when the displayed Strudel code, parsed back by the platform, has exactly the same
 * onsets as the block's step pattern. Code blocks are their own source (checked valid).
 */
export function codeMatchesBlock(song: Song, track: Track, block: Block): boolean {
  const code = block.code ?? compactCode(writeBlock(song, track, block, 'loopbox'));
  const read = readPattern(compactCode(code));
  if ('problem' in read) return false;
  if (block.code !== undefined) return true;
  const got = hits(read.pattern, 0, Math.max(1, block.bars))
    .map((h) => round(h.begin))
    .sort((a, b) => a - b);
  const want = blockOnsets(song, block);
  return got.length === want.length && got.every((v, i) => v === want[i]);
}
