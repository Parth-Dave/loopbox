/* Opening a shared song from a link, a code or a file (docs/redesign/07, "Opening a shared song").
   The reader runs; a refusal opens one panel that says why, otherwise the song opens as a visitor. */
import { readSongFile } from '../../core/song/file';
import type { ReadResult } from '../../core/song/read';
import { panels } from '../../kit/panels.svelte';
import { cmd } from '../../state/commands';
import RefusedPanel from './RefusedPanel.svelte';

/** Reads a pasted link or code, or a file's text, and opens it. True when it opened. */
export function openSharedText(text: string, from: 'link' | 'paste' | 'file' = 'paste'): boolean {
  return openRead(readSongFile(text), from);
}

export function openRead(r: ReadResult, from: 'link' | 'paste' | 'file'): boolean {
  if (!r.ok) {
    panels.open({ id: 'refused', title: from === 'file' ? 'This file cannot open' : 'This link cannot open', component: RefusedPanel, props: { reason: r.reason, from }, size: 'panel', bare: true });
    return false;
  }
  panels.close();
  cmd.openShared(r.song, r.notices);
  return true;
}
