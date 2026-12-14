/* Every action the Studio offers by name (G1, G2). The command box searches this list,
   the keys sheet prints it, and the shortcuts and menus use the same keys, so a key
   shown anywhere is the key that works. Each action calls the same command as its button. */
import type { IconName } from '../kit/Icon.svelte';
import { input } from '../kit/input.svelte';
import { panels } from '../kit/panels.svelte';
import { route } from '../kit/route.svelte';
import { learnOpen } from '../platform/site';
import { instrument } from '../core/audio/instruments';
import { trackName } from '../core/song/actions';
import { meterOf } from '../core/song/meter';
import { cmd, currentSlot } from '../state/commands';
import { playback } from '../state/playback.svelte';
import { songStore } from '../state/song.svelte';
import { ui } from '../state/ui.svelte';
import { NOTE_SHORTCUTS, noteKeys } from '../state/note-keys.svelte';
import { openStylePicker } from '../workspaces/song/open-style';
import { openAddInstrument, openChords, openInstrument, openKey, openNotes, openSectionPanel, openSong, openSwing, openTempo, openTime } from '../workspaces/song/open';

export type ActionGroup = 'Play' | 'Block' | 'Notes' | 'Song' | 'Screen' | 'Help';

export interface Action {
  id: string;
  label: string;
  group: ActionGroup;
  icon?: IconName;
  /** The key, as printed: "Space", "Ctrl+K", "Shift+Space". */
  keys?: string;
  /** What it acts on, shown faintly after the name: "Bass, bar 03". */
  detail?: string;
  /** Its name in the keys sheet, when the name above depends on what is picked. */
  keyLabel?: string;
  /** Other words people might type for it. */
  words?: string;
  /** A track ink, to show the instrument's colour instead of an icon. */
  ink?: string;
  /** False when it cannot run now (no block picked, nothing to redo). */
  can?: boolean;
  run(): void;
}

export const GROUPS: ActionGroup[] = ['Play', 'Block', 'Notes', 'Song', 'Screen', 'Help'];

export const mod = (): string => (typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+');

/** Loop the picked block, or go back to the whole song if it is already looping. */
export function loopPicked(): void {
  const slot = currentSlot();
  if (!slot?.block) return;
  const b = slot.block;
  const on = playback.loop?.start === b.start && playback.loop?.bars === b.bars;
  playback.setLoop(on ? null : { start: b.start, bars: b.bars });
}

/** Play from the picked bar, or from the start when nothing is picked. */
export function playFromPicked(): void {
  const slot = currentSlot();
  cmd.jump(slot ? slot.bar : 0);
}

/** The whole list, as it stands now. Read it fresh each time: what can run depends on the pick. */
export function actions(): Action[] {
  const song = songStore.song;
  const slot = currentSlot();
  const picked = !!slot;
  const block = slot?.block ?? null;
  const desktop = input.layout === 'desktop';
  const where = slot ? `${trackName(song, slot.track)}, bar ${String(slot.bar + 1).padStart(2, '0')}` : '';
  const list: Action[] = [
    { id: 'play', label: playback.playing ? 'Stop' : 'Play', group: 'Play', icon: playback.playing ? 'stop' : 'play', keyLabel: 'Play or stop', keys: 'Space', words: 'start stop listen', run: () => void cmd.play() },
    { id: 'play-from', label: picked ? `Play from bar ${slot!.bar + 1}` : 'Play from the start', group: 'Play', icon: 'play', keyLabel: 'Play from the picked bar', keys: 'Shift+Space', words: 'jump here', run: playFromPicked },
    { id: 'loop', label: playback.loop && block && playback.loop.start === block.start ? 'Stop looping this block' : 'Loop this block', group: 'Play', icon: 'loop', keyLabel: 'Loop the picked block', keys: 'L', words: 'repeat', can: !!block, run: loopPicked },
    { id: 'undo', label: 'Undo', group: 'Play', icon: 'undo', keys: `${mod()}Z`, words: 'back', can: songStore.canUndo, run: () => cmd.undo() },
    { id: 'redo', label: 'Redo', group: 'Play', icon: 'redo', keys: `${mod()}Shift+Z`, can: songStore.canRedo, run: () => cmd.redo() },

    { id: 'edit', label: 'Edit notes', detail: where || undefined, group: 'Block', icon: 'edit', keyLabel: 'Edit notes', keys: 'Enter', words: 'open notes steps', can: picked, run: () => slot && openNotes(slot.track.id, slot.bar) },
    { id: 'surprise', label: 'Surprise me', detail: where || undefined, group: 'Block', icon: 'idea', keys: 'R', words: 'new idea random mutate', can: picked, run: () => slot && cmd.newIdea(slot.track.id, slot.bar) },
    { id: 'mute', label: block && !block.on ? 'Unmute this block' : 'Mute this block', detail: where || undefined, group: 'Block', icon: 'quiet', keyLabel: 'Mute or unmute', keys: 'M', words: 'silence', can: !!block, run: () => slot && cmd.toggle(slot.track.id, slot.bar) },
    { id: 'copy-next', label: 'Copy to next bar', detail: where || undefined, group: 'Block', icon: 'copy', keys: 'D', words: 'duplicate repeat', can: !!block, run: () => slot && cmd.copyNext(slot.track.id, slot.bar) },
    { id: 'delete', label: 'Delete this block', detail: where || undefined, group: 'Block', icon: 'trash', keys: 'Del', words: 'remove clear', can: !!block, run: () => slot && cmd.clear(slot.track.id, slot.bar) },
    ...NOTE_SHORTCUTS.map<Action>((note) => ({
      id: 'notes-' + note.id, label: note.label, group: 'Notes', keys: note.keys,
      detail: where || undefined, can: !!block,
      run: () => {
        if (!slot) return;
        if (noteKeys.controls && !['pitch', 'drums', 'hold'].includes(note.id)) noteKeys.controls.run(note.id);
        else openNotes(slot.track.id, slot.bar);
      },
    })),

    ...(slot
      ? [
          { id: 'mute-inst', label: slot.track.mute ? 'Unmute instrument' : 'Mute instrument', detail: `${trackName(song, slot.track)}, whole song`, group: 'Block' as const, icon: 'quiet' as const, words: 'silence track row', run: () => cmd.muteTrack(slot.track.id) },
          { id: 'solo-inst', label: slot.track.solo ? 'Solo off' : 'Solo instrument', detail: trackName(song, slot.track), group: 'Block' as const, icon: 'sound' as const, words: 'only alone track row', run: () => cmd.soloTrack(slot.track.id) },
        ]
      : []),
    { id: 'song', label: 'Song: name, tempo, key, chords', group: 'Song', icon: 'song', words: 'title settings', run: () => openSong() },
    { id: 'tempo', label: `Tempo · ${song.bpm} BPM`, group: 'Song', icon: 'tempo', words: 'speed bpm fast slow', run: () => openTempo(null) },
    { id: 'key', label: 'Key', group: 'Song', icon: 'song', words: 'scale major minor', run: () => openKey(null) },
    { id: 'chords', label: 'Chords', group: 'Song', icon: 'song', words: 'harmony progression', run: () => openChords(null) },
    { id: 'time', label: 'Time signature', group: 'Song', icon: 'song', words: 'meter 3/4 4/4 beats', run: () => openTime(null) },
    { id: 'swing', label: 'Swing', group: 'Song', icon: 'tempo', words: 'shuffle groove', run: () => openSwing(null) },
    { id: 'section', label: picked ? `Name a section from bar ${slot!.bar + 1}` : 'Name a section', group: 'Song', icon: 'edit', words: 'intro verse chorus drop part', can: picked, run: () => slot && openSectionPanel(slot.bar, null) },
    { id: 'add-bar', label: 'Add a bar', group: 'Song', icon: 'plus', keys: 'B', words: 'longer', run: () => cmd.addBar() },
    { id: 'add-instrument', label: 'Add an instrument', group: 'Song', icon: 'plus', words: 'track drums bass lead', run: () => openAddInstrument(null) },
    ...song.tracks.map<Action>((t) => ({
      id: 'inst:' + t.id,
      label: `${trackName(song, t)}: sound, volume, effects`,
      group: 'Song',
      ink: instrument(t.type).ink,
      words: 'instrument sound volume effects ' + t.type,
      run: () => openInstrument(t.id),
    })),
    { id: 'new', label: 'Start a new song', group: 'Song', icon: 'plus', words: 'empty fresh style', run: () => openStylePicker({ meter: meterOf(song) }) },
    { id: 'style', label: 'Style for new ideas', group: 'Song', icon: 'idea', words: 'starter genre mutate', run: () => openStylePicker({ mode: 'change' }) },

    { id: 'view', label: ui.view === 'mix' ? 'Show the blocks' : 'Show the mix', group: 'Screen', icon: ui.view === 'mix' ? 'blocks' : 'faders', keyLabel: 'Blocks or Mix', keys: 'V', words: 'faders volume mixer blocks', run: () => (ui.view = ui.view === 'mix' ? 'blocks' : 'mix') },
    ...(desktop ? [{ id: 'mixer', label: ui.mixer ? 'Close the mixer' : 'Open the mixer', group: 'Screen' as const, icon: 'faders' as const, keyLabel: 'Mixer drawer', keys: 'X', words: 'drawer strips', run: () => (ui.mixer = !ui.mixer) }] : []),
    { id: 'zoom-in', label: 'Zoom in: wider bars', group: 'Screen', icon: 'plus', keys: '+', words: 'close bigger', can: ui.zoom !== 'close', run: () => ui.zoomBy(1) },
    { id: 'zoom-out', label: 'Zoom out: see more bars', group: 'Screen', icon: 'minus', keys: '-', words: 'far smaller overview', can: ui.zoom !== 'far', run: () => ui.zoomBy(-1) },
    { id: 'night', label: ui.night ? 'Day paper' : 'Night paper', group: 'Screen', icon: 'moon', words: 'dark light theme', run: () => ui.toggleNight() },

    { id: 'explain', label: 'What’s this? Explain the controls', group: 'Help', icon: 'help', keyLabel: 'What’s this?', keys: 'H', words: 'help explain', run: () => ui.setExplain(true) },
    { id: 'keys', label: 'All keys', group: 'Help', icon: 'keys', keys: '?', words: 'shortcuts keyboard', run: () => openKeys() },
    { id: 'hints', label: 'Show the starter hints', group: 'Help', icon: 'info', words: 'coach tips', run: () => { ui.view = 'blocks'; ui.restartCoach(); } },
    { id: 'home', label: 'Home', group: 'Help', icon: 'home', words: 'start page front', run: () => route.go('/') },
    ...(learnOpen ? [{ id: 'learn', label: 'Learn · lessons', group: 'Help', icon: 'learn', words: 'lessons course', run: () => route.go('/learn') } satisfies Action] : []),
  ];
  return list;
}

/** Find actions by what was typed: every word must appear in the name or its other words. Names that start with it come first. */
/** What the actions act on, for the command box's last line. */
export function pickedWords(): string {
  const slot = currentSlot();
  if (ui.many.length) return `${ui.many.length} blocks`;
  return slot ? `${trackName(songStore.song, slot.track)}, bar ${String(slot.bar + 1).padStart(2, '0')}` : 'the whole song';
}

export function find(list: Action[], typed: string): Action[] {
  const q = typed.trim().toLowerCase();
  if (!q) return list;
  const words = q.split(/\s+/);
  const scored: { a: Action; s: number }[] = [];
  for (const a of list) {
    const label = a.label.toLowerCase();
    const hay = `${label} ${a.words ?? ''} ${(a.detail ?? '').toLowerCase()} ${a.group.toLowerCase()}`;
    if (!words.every((w) => hay.includes(w))) continue;
    const s = (label.startsWith(q) ? 0 : label.includes(q) ? 1 : 2) + (a.can === false ? 3 : 0);
    scored.push({ a, s });
  }
  return scored.sort((x, y) => x.s - y.s).map((x) => x.a);
}

/** Lazy, so the shell's start-up does not load the panels' code. */
export function openFind(): void {
  void import('./CommandBox.svelte').then(({ default: CommandBox }) =>
    panels.open({ id: 'find', title: 'Find anything', component: CommandBox, size: 'panel', bare: true }),
  );
}
export function openKeys(): void {
  void import('./KeysSheet.svelte').then(({ default: KeysSheet }) =>
    panels.open({ id: 'keys', title: 'All keys', component: KeysSheet, size: 'tall' }),
  );
}
