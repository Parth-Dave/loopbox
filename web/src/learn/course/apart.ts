/* Finished tracks to take apart (docs/redesign/20, "Take a track apart"): the Studio's own style
   starters, cut to the sections a lesson plays. */
import { STYLES } from '../../core/song/style-catalog';
import { removeBar, setSwing } from '../../core/song/actions';
import { startFromStyle } from '../../core/song/styles';
import type { Song } from '../../core/song/types';

/** A style starter's song, keeping only the named sections (by their order in the style). */
export function styleTrack(id: string, keep: number[], o: { swing?: number; bars?: number } = {}): Song {
  const style = STYLES.find((s) => s.id === id);
  if (!style) throw new Error('No style ' + id);
  let s = startFromStyle(style);
  const sections = s.sections ?? [];
  for (let i = sections.length - 1; i >= 0; i--) {
    if (keep.includes(i)) continue;
    const sec = sections[i]!;
    for (let b = sec.start + sec.bars - 1; b >= sec.start; b--) s = removeBar(s, b);
  }
  if (o.bars !== undefined) while (s.length > o.bars) s = removeBar(s, s.length - 1);
  if (o.swing !== undefined) s = setSwing(s, o.swing);
  return s;
}

/** A style's swing amount, for the swing switch. */
export function styleSwing(id: string): number {
  return STYLES.find((s) => s.id === id)?.swing ?? 0;
}
