/* The small picture of a block's notes (time left to right, high notes on top), worked
   out once per pattern. Used by the song's blocks, the block card, the editor's header and Learn's song lane. */
import { instrument, kitOf } from '../audio/instruments';
import { notesOf } from '../notes';
import { isDrumPattern, patternSteps, type Pattern } from '../patterns';
import type { Block, Track } from './types';

/** The same shape as the kit's `Marks`: a grid of `cols` by `rows`, and the cells that are on. */
export interface Picture {
  cols: number;
  rows: number;
  at: [x: number, y: number, length?: number][];
}

const pictures = new WeakMap<Pattern, Picture>();

export function blockPicture(block: Block, track: Track): Picture {
  const p = block.pattern;
  const known = pictures.get(p);
  if (known) return known;
  const def = instrument(track.type);
  const at: Picture['at'] = [];
  let rows = 1;
  if (isDrumPattern(p)) {
    // The classic five, plus any other drum of the kit this pattern plays, in kit order.
    const order =
      def.kind === 'drum'
        ? kitOf(def).filter((r) => def.rows.includes(r) || p[r.id]?.some(Boolean)).map((r) => r.id)
        : Object.keys(p);
    rows = order.length;
    order.forEach((id, y) => p[id]?.forEach((v, x) => v && at.push([x, y])));
  } else {
    rows = p.length;
    p.forEach((lane, d) => {
      for (const { step, length } of notesOf(lane)) {
        if (length && length > 1) at.push([step, rows - 1 - d, length]);
        else at.push([step, rows - 1 - d]);
      }
    });
  }
  const made = { cols: Math.max(1, patternSteps(p)), rows, at };
  pictures.set(p, made);
  return made;
}
