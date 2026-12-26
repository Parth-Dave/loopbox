/* Keyboard shortcuts. They call the same commands as the buttons, so a key is
   never the only way to do something. */
import { tick } from 'svelte';
import { input } from '../kit/input.svelte';
import { panels } from '../kit/panels.svelte';
import { cmd, currentSlot, slotAt } from '../state/commands';
import { songStore } from '../state/song.svelte';
import { ui } from '../state/ui.svelte';
import { openNotes } from '../workspaces/song/open';
import { loopPicked, openFind, openKeys, playFromPicked } from './actions';
import { blocksAt } from '../core/song/many';
import { instrument } from '../core/audio/instruments';
import { rowNotes } from '../core/theory';
import { keyDigit, rowForDigit } from '../state/note-keys.svelte';
import { playback } from '../state/playback.svelte';

const playingKeys = new Map<string, () => void>();

/** Every picked block is muted already, so M unmutes them. */
const manyMuted = (): boolean => blocksAt(songStore.song, ui.many).every((x) => !x.block.on);

/** Move the selection one slot and put the keyboard on it. */
function move(dx: number, dy: number): void {
  const song = songStore.song;
  const slot = currentSlot();
  let row = slot ? song.tracks.indexOf(slot.track) : 0;
  let bar = slot ? slot.bar : 0;
  if (slot) {
    if (dx > 0) bar = slot.block ? slot.block.start + slot.block.bars : bar + 1;
    else if (dx < 0) bar -= 1;
    row += dy;
  }
  row = Math.max(0, Math.min(song.tracks.length - 1, row));
  bar = Math.max(0, Math.min(song.length - 1, bar));
  const track = song.tracks[row]!;
  const next = slotAt(song, track.id, bar);
  if (!next) return;
  ui.select(track.id, next.bar);
  // Give the timeline a moment to scroll the slot into view and draw it.
  void tick().then(() =>
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-cell="${track.id}:${next.bar}"]`)?.focus({ preventScroll: true }),
    ),
  );
}

function onKey(e: KeyboardEvent): void {
  if (e.defaultPrevented || e.altKey) return;
  const target = e.target as HTMLElement | null;
  const tag = target?.tagName ?? '';
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!target?.isContentEditable;
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

  // Undo and redo work everywhere except while typing.
  if (mod && !typing && key === 'z') {
    e.preventDefault();
    if (e.shiftKey) cmd.redo();
    else cmd.undo();
    return;
  }
  if (mod && !typing && key === 'y') {
    e.preventDefault();
    cmd.redo();
    return;
  }
  // Ctrl+K finds anything, from anywhere, and closes the box again (G1).
  if (mod && key === 'k') {
    e.preventDefault();
    if (panels.isOpen('find')) panels.close('done');
    else openFind();
    return;
  }
  if (mod || typing || panels.root) return;

  // The rest belong to the song. Space, Enter and the arrows already mean something on a
  // button or a slider, so there they are left alone; on the page or on a block they are ours.
  const onCell = !!target?.closest('[data-cell]');
  const onControl = !onCell && !!target?.closest('button, a, [role="radio"], [tabindex]');

  if (key === ' ') {
    if (onControl) return;
    e.preventDefault();
    if (e.shiftKey) playFromPicked();
    else void cmd.play();
    return;
  }

  if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
    if (onControl) return;
    e.preventDefault();
    const from = currentSlot();
    move(key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0, key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0);
    // C6: Shift and an arrow grows the pick to the next block.
    const to = currentSlot();
    if (e.shiftKey && from?.block && to?.block) {
      if (!ui.many.length) ui.addPick(from.track.id, from.bar);
      ui.addPick(to.track.id, to.bar);
    }
    return;
  }
  // Desktop: an effect in the side panel goes back to the block's notes (docs/redesign/13, rule 7).
  if (key === 'Escape' && ui.sideFx) {
    e.preventDefault();
    ui.sideFx = null;
    return;
  }
  if (key === 'Escape' && ui.many.length) {
    e.preventDefault();
    ui.clearPicks();
    return;
  }
  // C2: minus and plus zoom out and in.
  if (key === '-' || key === '_') {
    e.preventDefault();
    ui.zoomBy(-1);
    return;
  }
  if (key === '=' || key === '+') {
    e.preventDefault();
    ui.zoomBy(1);
    return;
  }
  // C6: with several picked, M, R, D and Delete act on all of them.
  if (ui.many.length) {
    const op = key === 'm' ? 'mute' : key === 'r' ? 'surprise' : key === 'd' ? 'copy' : key === 'Delete' || key === 'Backspace' ? 'clear' : null;
    if (op) {
      e.preventDefault();
      if (op === 'mute') cmd.many(manyMuted() ? 'unmute' : 'mute');
      else cmd.many(op);
      return;
    }
  }

  // Song-wide keys that need no picked block.
  if (key === 'v') {
    e.preventDefault();
    ui.view = ui.view === 'mix' ? 'blocks' : 'mix';
    return;
  }
  if (key === 'x' && input.layout === 'desktop') {
    e.preventDefault();
    ui.mixer = !ui.mixer;
    return;
  }
  if (key === '?') {
    e.preventDefault();
    openKeys();
    return;
  }
  if (key === 'b') {
    e.preventDefault();
    cmd.addBar();
    return;
  }
  if (key === 'h') {
    e.preventDefault();
    ui.setExplain(!ui.explain);
    return;
  }

  const slot = currentSlot();
  if (!slot) return;
  const id = slot.track.id;
  const bar = slot.bar;
  const digit = keyDigit(e.code);
  if (digit !== undefined && (onCell || !onControl || target?.closest('[data-timeline]'))) {
    e.preventDefault();
    if (e.repeat || playingKeys.has(e.code)) return;
    const row = rowForDigit(slot.track, digit);
    if (row === undefined) return;
    const def = instrument(slot.track.type);
    const song = songStore.song;
    const what = def.kind === 'drum' ? String(row) : [rowNotes(def.base, song.key, song.scale)[Number(row)]!];
    const gate = def.kind === 'notes' ? def.gate : undefined;
    if (playback.playing) playback.preview(id, what, gate);
    else playingKeys.set(e.code, playback.holdPreview(id, what, gate));
    return;
  }
  if (key === 'r') cmd.newIdea(id, bar);
  else if (key === 'm') cmd.toggle(id, bar);
  else if (key === 'd') cmd.copyNext(id, bar);
  else if (key === 'l') loopPicked();
  else if (key === 'Enter' && !onControl) openNotes(id, bar, onCell ? (target?.closest('[data-cell]') as HTMLElement) : null);
  else if (key === 'Delete' || key === 'Backspace') cmd.clear(id, bar);
  else return;
  e.preventDefault();
}

/** Start listening. Returns a function that stops. */
export function shortcuts(): () => void {
  const up = (e: KeyboardEvent): void => {
    playingKeys.get(e.code)?.();
    playingKeys.delete(e.code);
  };
  const release = (): void => {
    for (const end of playingKeys.values()) end();
    playingKeys.clear();
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', release);
  return () => {
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', release);
    release();
  };
}
