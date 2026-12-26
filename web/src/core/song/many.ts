/* Several blocks at once (docs/redesign/10, C6): mute, surprise, copy or clear them together, as one step. */
import { blockAt, copyBlock, editBlock, rollBlock, toggleBlock, trackById } from './actions';
import type { Rng } from '../patterns';
import type { Block, Song } from './types';

export interface Spot {
  trackId: string;
  bar: number;
}
export type ManyOp = 'mute' | 'unmute' | 'surprise' | 'copy' | 'clear';

/** The blocks at these spots, each once, in song order. Empty slots are skipped. */
export function blocksAt(song: Song, spots: readonly Spot[]): { trackId: string; block: Block }[] {
  const seen = new Set<string>();
  const out: { trackId: string; block: Block }[] = [];
  for (const s of spots) {
    const t = trackById(song, s.trackId);
    const b = t && blockAt(t, s.bar);
    if (!b || seen.has(b.id)) continue;
    seen.add(b.id);
    out.push({ trackId: s.trackId, block: b });
  }
  return out.sort((a, b) => a.block.start - b.block.start);
}

/** Where a copy of the picked blocks lands: straight after the last of them, keeping their shape. */
export function copyOffset(song: Song, spots: readonly Spot[]): number {
  const list = blocksAt(song, spots);
  if (!list.length) return 0;
  const first = Math.min(...list.map((x) => x.block.start));
  const end = Math.max(...list.map((x) => x.block.start + x.block.bars));
  return end - first;
}

export function changeMany(song: Song, spots: readonly Spot[], op: ManyOp, rng: Rng = Math.random): Song {
  const list = blocksAt(song, spots);
  if (!list.length) return song;
  let s = song;
  if (op === 'mute' || op === 'unmute') {
    const on = op === 'unmute';
    for (const { trackId, block } of list) if (block.on !== on) s = toggleBlock(s, trackId, block.start);
  } else if (op === 'surprise') {
    for (const { trackId, block } of list) s = rollBlock(s, trackId, block.start, rng);
  } else if (op === 'clear') {
    // The blocks stay, with no notes, so they can be written again.
    for (const { trackId, block } of list) s = editBlock(s, trackId, block.id, 'clear', rng);
  } else {
    // Last first, so every copy is made from the block as it was.
    const by = copyOffset(song, spots);
    for (const { trackId, block } of [...list].reverse()) s = copyBlock(s, trackId, block.start, block.start + by);
  }
  return s;
}
