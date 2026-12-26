/* Opens the effect panels. Inside an open panel (the phone's notes sheet) they go one
   level deeper, with Back. On desktop, from the notes in the side panel, they take the
   notes' place there, with "Back to the notes", so the song stays in view (docs/redesign/13,
   rule 7). Anywhere else they open on their own, from the control pressed. */
import { effect } from '../../core/audio/effects/registry';
import { findEffect, type FxTarget } from '../../core/song/effects';
import { input } from '../../kit/input.svelte';
import { panels } from '../../kit/panels.svelte';
import { songStore } from '../../state/song.svelte';
import { ui } from '../../state/ui.svelte';
import EffectPanel from './EffectPanel.svelte';
import EffectPicker from './EffectPicker.svelte';
import SongEffectsPanel from './SongEffectsPanel.svelte';

type Anchor = HTMLElement | null | undefined;
interface Where {
  /** The step in view, so "Step" can be offered. */
  step?: number;
  /** The bar of the block in view, for "Bar 12" when no step is. */
  bar?: number;
  anchor?: Anchor;
}

/** Desktop: every effect picked on the song (its tab, a rail mark, a bar's menu) or in the side
    panel opens in the side panel, so its mark stays in view while it is dragged (docs/redesign/14, E6). */
function inSide(anchor: Anchor): boolean {
  if (input.layout === 'phone' || !anchor) return false;
  if (anchor.closest('[data-panel="bar-menu"]')) {
    panels.close();
    return true;
  }
  return !!anchor.closest('[data-inspector], [data-timeline]');
}

/** Inside a panel, go deeper; outside, open from the anchor. */
function show(spec: Parameters<typeof panels.open>[0], replace = false): void {
  if (replace) panels.replace(spec);
  else if (panels.depth && !spec.anchor?.closest('[data-inspector]')) panels.push(spec);
  else panels.open(spec);
}

export function openEffectPicker(target: FxTarget, opts: Where = {}): void {
  const step = opts.step ?? -1;
  const bar = opts.bar ?? -1;
  if (inSide(opts.anchor)) {
    ui.sideFx = { kind: 'pick', target, step, bar };
    return;
  }
  show({ id: 'effect-picker', title: 'Add an effect', component: EffectPicker, props: { target, step, bar }, anchor: opts.anchor, size: 'panel' });
}

export function openEffect(id: string, opts: Where & { replace?: boolean } = {}): void {
  const step = opts.step ?? -1;
  const bar = opts.bar ?? -1;
  if ((opts.replace && ui.sideFx) || inSide(opts.anchor)) {
    ui.sideFx = { kind: 'effect', id, step, bar };
    return;
  }
  const at = findEffect(songStore.song, id);
  const title = (at && effect(at.use.type)?.label) || 'Effect';
  // Phone, from its mark on the song or the row under it: half height, so the mark stays in view to drag (14).
  const half = !!opts.anchor?.closest('[data-timeline], [data-block-actions]');
  show({ id: 'effect:' + id, title, component: EffectPanel, props: { id, step, bar }, anchor: opts.anchor, size: 'panel', half, low: half }, opts.replace);
}

/** Leaves the effect: back to the notes in the side panel, or one level back in a panel. */
export function leaveEffect(): void {
  if (ui.sideFx) ui.sideFx = null;
  else panels.back();
}

/** "Song effects" from the song pill in the grid's corner: the same list as in Mix. */
export function openSongEffects(anchor: Anchor): void {
  panels.open({ id: 'song-effects', title: 'Song effects', component: SongEffectsPanel, anchor, size: 'panel' });
}
