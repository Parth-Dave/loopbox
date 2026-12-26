/* The small picture of a block's notes lives in core; blocks written as Strudel code draw the
   onsets of their code (parsed via platform/strudel) and fall back to steps when unreadable. */
import { blockPicture as stepPicture } from '../../core/song/picture';
import type { Block, Track } from '../../core/song/types';
import { codeBlockPicture } from '../../platform/strudel/picture';

export function blockPicture(block: Block, track: Track): ReturnType<typeof stepPicture> {
  if (block.code !== undefined) {
    try {
      return codeBlockPicture(block.code, track, block);
    } catch {
      // Fall through to saved step grid on invalid or unreadable code.
    }
  }
  return stepPicture(block, track);
}
