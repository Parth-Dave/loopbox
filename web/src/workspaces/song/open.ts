/* Opens the Song screen's floating panels. Each one is only its content plus
   a call to the kit's panel manager; the manager supplies all the behaviour. */
import { tick } from 'svelte';
import { trackName } from '../../core/song/actions';
import { sectionAt } from '../../core/song/sections';
import { input } from '../../kit/input.svelte';
import { panels } from '../../kit/panels.svelte';
import { cmd, slotAt } from '../../state/commands';
import { playback } from '../../state/playback.svelte';
import { songStore } from '../../state/song.svelte';
import { ui, type Part } from '../../state/ui.svelte';
import InstrumentPanel from '../instrument/InstrumentPanel.svelte';
import AddInstrument from './AddInstrument.svelte';
import BarMenu from './BarMenu.svelte';
import BlockMenu from './BlockMenu.svelte';
import DrumRows from './DrumRows.svelte';
import ChordsPanel from './ChordsPanel.svelte';
import KeyPanel from './KeyPanel.svelte';
import NotesEditor from './NotesEditor.svelte';
import SectionPanel from './SectionPanel.svelte';
import SongPanel from './SongPanel.svelte';
import SwingPanel from './SwingPanel.svelte';
import TempoPanel from './TempoPanel.svelte';
import TimePanel from './TimePanel.svelte';

type Anchor = HTMLElement | null | undefined;

/** FLOW-04. Phone: a sheet that loops the block. Desktop: the notes are already docked, so move the keyboard there. */
export function openNotes(trackId: string, bar: number, anchor?: Anchor): void {
  if (!slotAt(songStore.song, trackId, bar)?.block) cmd.fill(trackId, bar);
  const slot = slotAt(songStore.song, trackId, bar);
  if (!slot?.block) return;
  ui.select(trackId, slot.bar);
  ui.notesMode = 'steps';
  // In the Code view the notes open over the code; a trail leads back to it.
  ui.overCode = true;
  if (input.layout === 'desktop') {
    void tick().then(() => document.querySelector<HTMLElement>('[data-inspector] [data-step-grid], [data-inspector] [data-code-text]')?.focus());
    return;
  }
  // H5: a tablet shows the notes docked under the song, already open for the picked block.
  if (input.tablet && !ui.code) {
    void tick().then(() => document.querySelector<HTMLElement>('[data-docked-editor] [data-step-grid], [data-docked-editor] [data-code-text]')?.focus());
    return;
  }
  playback.setLoop({ start: slot.block.start, bars: slot.block.bars });
  panels.open({
    id: 'notes',
    title: `${trackName(songStore.song, slot.track)} notes`,
    component: NotesEditor,
    props: { sheet: true },
    anchor,
    size: 'tall',
    // The editor draws its own heading and Done button, as on the design board.
    bare: true,
    half: true,
    onClose: () => playback.setLoop(null),
  });
}

/** A3: the song's panel. Phone: a sheet. Desktop: the side panel shows the song. */
export function openSong(): void {
  if (input.layout === 'desktop') {
    ui.showSong();
    ui.overCode = true;
    return;
  }
  panels.open({ id: 'song', title: 'Song', component: SongPanel, props: { sheet: true }, size: 'tall', bare: true });
}

/** A1: an instrument's panel at one of its parts. Phone: a sheet. Desktop: the side panel. */
export function openInstrument(trackId: string, part: Part = 'sound'): void {
  const slot = slotAt(songStore.song, trackId, 0);
  if (!slot) return;
  if (input.layout === 'desktop') {
    panels.close();
    ui.showTrack(trackId, part);
    return;
  }
  panels.open({
    id: 'instrument:' + trackId,
    title: trackName(songStore.song, slot.track),
    component: InstrumentPanel,
    props: { trackId, part, sheet: true },
    size: 'tall',
    bare: true,
  });
}

export function openTempo(anchor: Anchor): void {
  panels.toggle({ id: 'tempo', title: 'Tempo', component: TempoPanel, anchor });
}

export function openKey(anchor: Anchor): void {
  panels.toggle({ id: 'key', title: 'Key', component: KeyPanel, anchor });
}

export function openTime(anchor: Anchor): void {
  panels.toggle({ id: 'time', title: 'Time signature', component: TimePanel, anchor });
}

export function openSwing(anchor: Anchor): void {
  panels.toggle({ id: 'swing', title: 'Swing', component: SwingPanel, anchor });
}

export function openChords(anchor: Anchor): void {
  panels.toggle({ id: 'chords', title: 'Chords', component: ChordsPanel, anchor, size: 'panel' });
}

/** Drum rows (docs/redesign/12): one level deeper in the phone's notes sheet; a floating panel on desktop. */
export function openDrumRows(trackId: string, anchor: Anchor): void {
  const spec = { id: 'drum-rows', title: 'Drum rows', component: DrumRows, props: { trackId }, anchor, size: 'panel' as const };
  if (panels.isOpen('notes')) panels.push(spec);
  else panels.toggle(spec);
}

export function openAddInstrument(anchor: Anchor): void {
  panels.toggle({ id: 'add-instrument', title: 'Add an instrument', component: AddInstrument, anchor, size: 'wide' });
}

export function openBlockMenu(trackId: string, bar: number, anchor: Anchor): void {
  const slot = slotAt(songStore.song, trackId, bar);
  if (!slot) return;
  ui.select(trackId, slot.bar);
  panels.open({
    id: 'block-menu',
    title: `${trackName(songStore.song, slot.track)}, bar ${slot.bar + 1}`,
    component: BlockMenu,
    props: { trackId, bar: slot.bar },
    anchor,
    size: 'menu',
  });
}

/** Write the selected block as Strudel code, or pick a starter pattern. */
export function openBlockCode(trackId: string, blockId: string): void {
  const t = songStore.song.tracks.find((x) => x.id === trackId);
  const b = t?.blocks.find((x) => x.id === blockId);
  if (!t || !b) return;
  if (panels.current?.id === 'block-menu') panels.close();
  // One block editor home: the notes inspector (or notes sheet on a phone), switched to its Code view.
  openNotes(trackId, b.start);
  ui.notesMode = 'code';
}

/** C5: name the bars from here, or rename the section this bar is in. */
export function openSectionPanel(bar: number, anchor: Anchor): void {
  const s = sectionAt(songStore.song, bar);
  panels.open({ id: 'section', title: s ? `Section: ${s.name}` : 'Name a section', component: SectionPanel, props: { bar }, anchor });
}

export function openBarMenu(bar: number, anchor: Anchor): void {
  panels.open({ id: 'bar-menu', title: `Bar ${bar + 1}`, component: BarMenu, props: { bar }, anchor, size: 'menu' });
}

/* Second level of the Song panel on a phone: these swap in and show a back arrow. */
export function pushTempo(): void {
  panels.push({ id: 'tempo', title: 'Tempo', component: TempoPanel });
}
export function pushKey(): void {
  panels.push({ id: 'key', title: 'Key', component: KeyPanel });
}
export function pushChords(): void {
  panels.push({ id: 'chords', title: 'Chords', component: ChordsPanel });
}
export function pushTime(): void {
  panels.push({ id: 'time', title: 'Time signature', component: TimePanel });
}
export function pushSwing(): void {
  panels.push({ id: 'swing', title: 'Swing', component: SwingPanel });
}
