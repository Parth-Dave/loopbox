/* Everything a person can do to the song, as one list. The phone layout, the
   desktop layout and the keyboard shortcuts all call these, so a flow behaves
   the same wherever it starts (see the flow matrix in
   docs/redesign/04-screens-and-flows.md).

   Each song change, with its words and undo grouping, is a command in the
   engine (core/song/commands.ts). This list runs them through change() and
   adds what only Studio does: selection, coach marks, sounds on a tap. */
import { instrument } from '../core/audio/instruments';
import { blockAt, shownRows, trackById, type PatternTool } from '../core/song/actions';
import { commands, type Command } from '../core/song/commands';
import { changedSpots } from '../core/song/describe';
import { blocksIn, effectsOn, findEffect, runOf, songStretch, type FxTarget } from '../core/song/effects';
import { fxId } from '../core/song/fxlist';
import { meterOf, type Meter } from '../core/song/meter';
import type { StyleStarter } from '../core/song/style-catalog';
import { startFromStyle } from '../core/song/styles';
import { copyOffset, type ManyOp } from '../core/song/many';
import type { SoundSettings } from '../core/audio/instruments/types';
import type { Notice } from '../core/song/read';
import type { Block, Song, Track } from '../core/song/types';
import { rowNotes } from '../core/theory';
import { messages } from '../kit/messages.svelte';
import { countEvent } from '../platform/metrics';
import { playback } from './playback.svelte';
import { songStore } from './song.svelte';
import { ui } from './ui.svelte';

export interface Slot {
  track: Track;
  /** The first bar of the block, or the bar of the empty slot. */
  bar: number;
  block: Block | undefined;
}

/** The slot at this instrument and bar, if both still exist. */
export function slotAt(song: Song, trackId: string, bar: number): Slot | null {
  const track = trackById(song, trackId);
  if (!track || bar < 0 || bar >= song.length) return null;
  const block = blockAt(track, bar);
  return { track, bar: block ? block.start : bar, block };
}

/** The selected slot. Null when nothing is selected or the selection no longer exists (after an undo, say). */
export function currentSlot(): Slot | null {
  const s = ui.selected;
  return s ? slotAt(songStore.song, s.trackId, s.bar) : null;
}

/* A toast that offers Undo is only right while its change is still the latest one. */
let undoToast: { id: number; song: Song } | null = null;
songStore.onChange((song) => {
  if (undoToast && song !== undoToast.song) {
    messages.hide(undoToast.id);
    undoToast = null;
  }
});

/** A second action for the next change's message ("Move instead"), used once. */
let alsoNext: { label: string; run(): void } | undefined;

/** Say what just happened and offer to take it back. */
function done(text: string): void {
  const also = alsoNext;
  alsoNext = undefined;
  const id = messages.show(text, {
    kind: 'undo',
    also,
    action: {
      label: 'Undo',
      run: () => {
        undoToast = null;
        cmd.undo();
      },
    },
  });
  undoToast = { id, song: songStore.song };
}

/** Run one song change. When it changed the song, say what happened (with Undo). False when nothing changed. */
function change<A extends unknown[]>(c: Command<A>, ...args: A): boolean {
  const before = songStore.song;
  if (!songStore.apply((s) => c.run(s, ...args), c.merge ? { merge: c.merge(...args) } : {})) return false;
  const text = c.said?.(before, songStore.song, ...args);
  if (text) {
    songStore.nameStep(text);
    done(text);
  }
  return true;
}

/** The blocks of an instrument playing in bars `from` to `to`, to pulse. */
function runSpots(song: Song, trackId: string, from: number, to: number): { trackId: string; bar: number }[] {
  const t = trackById(song, trackId);
  return t ? blocksIn(t, from, to).map((b) => ({ trackId, bar: b.start })) : [];
}

/** After Undo or Redo: pulse what changed and say what it was. */
function showBack(before: Song, text: string, undid: boolean): void {
  ui.pulse = { n: ui.pulse.n + 1, spots: changedSpots(before, songStore.song) };
  messages.show(text, {
    kind: 'info',
    stay: 3000,
    action: undid && songStore.canRedo ? { label: 'Redo', run: () => cmd.redo() } : undefined,
  });
}

let lastAudition = 0;

export const cmd = {
  setCode(track: string, block: string, code: string, gesture: string): void {
    change(commands.setCode, track, block, code, gesture);
  },
  toSteps(track: string, block: string): void {
    change(commands.toSteps, track, block);
  },
  step(track: string, block: string, row: string | number, step: number, on: boolean, length: number | undefined, gesture: string): boolean {
    const edited = change(commands.step, track, block, row, step, on, length, gesture);
    if (edited) songStore.nameStep(on ? 'Place notes' : 'Remove notes');
    return edited;
  },
  clearStep(track: string, block: string, step: number): void {
    if (change(commands.clearStep, track, block, step)) songStore.nameStep('Clear step');
  },
  noteLength(track: string, block: string, row: number, step: number, length: number | undefined, slideTo?: { row: number; step: number }): void {
    if (change(commands.noteLength, track, block, row, step, length, slideTo)) songStore.nameStep(slideTo ? 'Slide a note' : 'Set note length');
  },
  style(id?: string): void {
    if (change(commands.style, id)) songStore.nameStep('Change style');
  },
  /** FLOW-01 */
  async play(): Promise<void> {
    // A refusal shows as a problem in the message bar (state/problems.svelte.ts).
    if (await playback.toggle()) ui.coachDid(0);
  },

  /** FLOW-10 */
  jump(bar: number): void {
    playback.jump(bar);
    ui.coachDid(0);
  },

  /** FLOW-02: mute or unmute. An empty slot is filled instead. */
  toggle(trackId: string, bar: number): void {
    const slot = slotAt(songStore.song, trackId, bar);
    if (!slot) return;
    if (!slot.block) {
      cmd.fill(trackId, bar);
      return;
    }
    change(commands.toggle, trackId, bar);
    ui.coachDid(1);
  },

  /** FLOW-06: an empty slot gets what the instrument was last playing, or a new idea. */
  fill(trackId: string, bar: number): void {
    if (change(commands.fill, trackId, bar)) ui.coachDid(1);
    ui.select(trackId, bar);
  },

  /** FLOW-05 */
  newIdea(trackId: string, bar: number): void {
    if (!change(commands.newIdea, trackId, bar)) return;
    ui.select(trackId, bar);
    ui.coachDid(1);
  },

  /** FLOW-07 */
  copyTo(trackId: string, fromBar: number, toBar: number): void {
    if (change(commands.copyTo, trackId, fromBar, toBar)) ui.select(trackId, toBar);
  },

  copyNext(trackId: string, bar: number): void {
    const slot = slotAt(songStore.song, trackId, bar);
    if (slot?.block) cmd.copyTo(trackId, slot.bar, slot.block.start + slot.block.bars);
  },

  clear(trackId: string, bar: number): void {
    change(commands.clear, trackId, bar);
  },

  /** FLOW-06: an empty slot gets a block with no notes, to write from scratch. */
  startEmpty(trackId: string, bar: number): void {
    if (change(commands.startEmpty, trackId, bar)) ui.coachDid(1);
    ui.select(trackId, bar);
  },

  /** The notes editor's tools. */
  tool(trackId: string, blockId: string, tool: PatternTool): void {
    change(commands.tool, trackId, blockId, tool);
    ui.coachDid(1);
  },

  /** A ready-made drum groove. */
  groove(trackId: string, blockId: string, name: string): void {
    change(commands.groove, trackId, blockId, name);
  },

  /** Fill a note block with the song's chords. */
  useChords(trackId: string, blockId: string): void {
    change(commands.useChords, trackId, blockId);
  },

  /** FLOW-17: how many steps one bar of this block has. */
  setBlockGrid(trackId: string, blockId: string, grid: number): void {
    change(commands.setBlockGrid, trackId, blockId, grid);
  },

  /** FLOW-16 */
  setLength(trackId: string, blockId: string, bars: number): void {
    change(commands.setLength, trackId, blockId, bars);
  },

  /** FLOW-08 */
  addBar(): void {
    change(commands.addBar);
    ui.coachDid(2);
  },

  /** Bar menu: an empty bar before this one. */
  insertBar(bar: number): void {
    change(commands.insertBar, bar);
  },
  /** Bar menu: a copy of this bar straight after it. */
  duplicateBar(bar: number): void {
    change(commands.duplicateBar, bar);
  },

  /** FLOW-09 */
  removeBar(bar: number): void {
    if (songStore.song.length <= 1) {
      messages.show('A song needs at least one bar.', { kind: 'warn' });
      return;
    }
    if (!change(commands.removeBar, bar)) return;
    const sel = ui.selected;
    if (sel && sel.bar >= songStore.song.length) ui.select(sel.trackId, songStore.song.length - 1);
  },

  /** FLOW-11. `sound`: start on this built-in or saved sound (a chip in Add an instrument). */
  addInstrument(type: string, sound?: string): void {
    if (!change(commands.addInstrument, type, sound)) return;
    const song = songStore.song;
    const track = song.tracks[song.tracks.length - 1]!;
    const bar = playback.playing ? playback.bar : (ui.selected?.bar ?? 0);
    ui.select(track.id, Math.min(bar, song.length - 1));
    ui.coachDid(2);
  },

  removeInstrument(trackId: string): void {
    if (songStore.song.tracks.length <= 1) {
      messages.show('A song needs at least one instrument.', { kind: 'warn' });
      return;
    }
    change(commands.removeInstrument, trackId);
  },

  /** Shows or takes away a drum row (docs/redesign/12). An added drum plays once, so it is heard. */
  setDrumRow(trackId: string, rowId: string, on: boolean): void {
    if (!change(commands.setDrumRow, trackId, rowId, on)) return;
    if (on && !playback.playing) playback.preview(trackId, rowId);
  },

  /** FLOW-18. Plays a note so the choice is heard. */
  pickSound(trackId: string, soundName: string): void {
    if (!change(commands.pickSound, trackId, soundName)) return;
    cmd.audition(trackId);
  },

  /** Play one note of an instrument, so a change can be heard without pressing Play. */
  audition(trackId: string): void {
    const song = songStore.song;
    const t = trackById(song, trackId);
    if (!t || playback.playing) return;
    const def = instrument(t.type);
    if (def.kind === 'drum') playback.preview(trackId, shownRows(def, t)[0]!.id);
    else playback.preview(trackId, [rowNotes(def.base, song.key, song.scale)[0]!], def.gate);
  },

  /** One setting of an instrument's sound. One drag of a control is one undo step; a note plays so the change is heard. */
  setParam(trackId: string, key: string, value: number | string, gesture = ''): void {
    if (!change(commands.setParam, trackId, key, value, gesture)) return;
    const now = performance.now();
    if (now - lastAudition > 180) {
      lastAudition = now;
      cmd.audition(trackId);
    }
  },

  /** Several settings at once (Punch, a wave and its harmonics, a dragged picture). One drag is one undo step. */
  setSoundPatch(trackId: string, patch: Partial<SoundSettings>, gesture = ''): void {
    change(commands.setSoundPatch, trackId, patch, gesture);
  },

  saveSound(trackId: string, soundName: string): void {
    if (!change(commands.saveSound, trackId, soundName)) messages.show('Pick a name that is not already a built-in sound.', { kind: 'warn' });
  },

  deleteSound(type: string, soundName: string): void {
    change(commands.deleteSound, type, soundName);
  },

  /** Mix: loudness in dB. */
  setVolume(trackId: string, db: number, gesture = ''): void {
    change(commands.setVolume, trackId, db, gesture);
  },
  setTitle(title: string): void {
    change(commands.setTitle, title);
  },
  setMaster(db: number, gesture = ''): void {
    change(commands.setMaster, db, gesture);
  },
  muteTrack(trackId: string): void {
    change(commands.muteTrack, trackId);
  },
  soloTrack(trackId: string): void {
    change(commands.soloTrack, trackId);
  },

  /** The song's chords: one per beat. */
  setChord(beat: number, degree: number): void {
    change(commands.setChord, beat, degree);
  },
  setChords(prog: number[]): void {
    change(commands.setChords, prog);
  },

  /** FLOW-26: puts an effect somewhere. Returns its id (the one already there, if that effect was there already). */
  addEffect(target: FxTarget, type: string): string | null {
    const there = effectsOn(songStore.song, target).find((f) => f.type === type);
    if (there) return there.id;
    const id = fxId();
    return change(commands.addEffect, target, type, id) ? id : null;
  },
  /** An effect's amount or extra control. One knob turn is one undo step. */
  setEffect(id: string, amounts: { amount?: number; extra?: number; move?: import('../core/song/types').MoveId | null; speed?: number }, gesture = ''): void {
    change(commands.setEffect, id, amounts, gesture);
  },
  /** "Plays on": the same effect, somewhere else. */
  moveEffect(id: string, target: FxTarget): void {
    change(commands.moveEffect, id, target);
  },
  /** "Copy to": an effect on a block or an instrument, at the same place on other instruments.
      The blocks that got it pulse. Returns the instruments that got it. */
  copyEffectToTracks(id: string, trackIds: readonly string[]): string[] {
    const song = songStore.song;
    const at = findEffect(song, id);
    const stretch = songStretch(song, id);
    if (!at || !stretch) return [];
    // An instrument's own effect needs no block to land on (docs/redesign/14).
    const own = at.target.level === 'track';
    const got = trackIds.filter((t) => {
      const track = trackById(song, t);
      return t !== stretch.trackId && !!track && (own || blocksIn(track, stretch.from, stretch.to).length > 0);
    });
    if (!got.length || !change(commands.copyEffectToTracks, id, got)) return [];
    ui.pulse = { n: ui.pulse.n + 1, spots: own ? got.flatMap((t) => runSpots(songStore.song, t, stretch.from, stretch.to)) : changedSpots(song, songStore.song) };
    return got;
  },
  /** The Bars row and an effect's ends: the bars an effect on the song's bars covers (`all`: all of them). */
  setEffectRun(id: string, from: number, to: number, all = false): void {
    change(commands.setEffectRun, id, from, to, all);
  },
  /** "Take off some bars…": a gap, the effect staying on both sides. */
  takeOffBars(id: string, from: number, to: number): void {
    change(commands.takeOffBars, id, from, to);
  },
  /** Dragging an effect, "Other bars…", D: a copy somewhere else. Its message offers Move instead,
      which takes the copy back and moves this one there. The blocks it reached pulse. */
  copyEffectTo(id: string, target: FxTarget): string | null {
    const before = songStore.song;
    const newId = fxId();
    alsoNext = { label: 'Move instead', run: () => {
      undoToast = null;
      songStore.undo();
      change(commands.moveEffect, id, target);
    } };
    const ok = change(commands.copyEffectTo, id, target, newId);
    alsoNext = undefined;
    if (!ok) return null;
    const run = runOf(songStore.song, target);
    ui.pulse = { n: ui.pulse.n + 1, spots: run ? (run.scope ? runSpots(songStore.song, run.scope, run.from, run.to) : songStore.song.tracks.flatMap((t) => runSpots(songStore.song, t.id, run.from, run.to))) : changedSpots(before, songStore.song) };
    return newId;
  },
  /** "Use this one": takes off the same effect at the smaller places that were heard instead of this one. */
  useEffectThere(id: string, ids: readonly string[]): void {
    if (ids.length) change(commands.useEffectThere, id, ids);
  },
  removeEffect(id: string): void {
    change(commands.removeEffect, id);
  },
  /** B5: a step of a block plays normally, louder, or softer. Each press moves one along. */
  accent(trackId: string, blockId: string, step: number): void {
    const target: FxTarget = { level: 'step', trackId, blockId, step };
    const here = effectsOn(songStore.song, target);
    const loud = here.find((f) => f.type === 'loud');
    const soft = here.find((f) => f.type === 'soft');
    if (loud) change(commands.retypeEffect, loud.id, 'soft');
    else if (soft) change(commands.removeEffect, soft.id);
    else change(commands.addEffect, target, 'loud', fxId());
  },

  /** C5: name a run of bars, or rename it. */
  setSection(start: number, bars: number, name: string): void {
    change(commands.setSection, start, bars, name);
  },
  removeSection(bar: number): void {
    change(commands.removeSection, bar);
  },

  /** C6: mute, surprise, copy or clear the picked blocks together, as one undo step. */
  many(op: ManyOp): void {
    const spots = ui.many.length ? ui.many : ui.selected ? [ui.selected] : [];
    if (!spots.length) return;
    const offset = op === 'copy' ? copyOffset(songStore.song, spots) : 0;
    if (!change(commands.many, [...spots], op)) return;
    if (op === 'copy') {
      // The copies are picked now, ready to be copied again.
      ui.many = spots.map((s) => ({ trackId: s.trackId, bar: s.bar + offset }));
    }
  },

  /** FLOW-13. What was undone pulses once and is named in a message, with Redo (D2). */
  undo(steps = 1): void {
    const before = songStore.song;
    const words = songStore.undoNames.slice(0, steps).filter(Boolean);
    let done = 0;
    while (done < steps && songStore.undo()) done++;
    if (!done) return;
    showBack(before, done > 1 ? `Undid ${done} steps` : words[0] ? `Undone: ${words[0]}` : 'Undone', true);
  },
  redo(): void {
    const before = songStore.song;
    const words = songStore.redoName();
    if (!songStore.redo()) return;
    showBack(before, words ? `Redone: ${words}` : 'Redone', false);
  },

  /** A new song in My songs, in this time signature (the current song's if none is given). The song that was open stays in My songs. */
  newSong(meter?: Meter, style?: StyleStarter): void {
    leaveSong();
    const m = meter ?? meterOf(songStore.song);
    const had = songStore.songs.length > 0;
    const before = songStore.song;
    const song = style ? startFromStyle(style) : commands.newSong.run(before, m);
    const said = style ? 'Started ' + style.name : commands.newSong.said?.(before, song, m) ?? 'Started a new song';
    void songStore.newSong(song).then(() => {
      messages.show(had ? `${said}. The last one is in My songs.` : said, { kind: 'info' });
    });
    countEvent('song', { p: 'studio' });
  },

  /* ---------- My songs (docs/redesign/07) ---------- */

  /** Opens a song from My songs. */
  openSong(id: string): void {
    if (id === songStore.currentId && !songStore.visiting) return;
    leaveSong();
    void songStore.openSong(id).then((ok) => {
      if (!ok) messages.show('That song could not be opened.', { kind: 'warn' });
    });
  },

  duplicateSong(id: string): void {
    leaveSong();
    void songStore.duplicate(id).then((title) => {
      if (title) messages.show(`Copied as “${title}”`, { kind: 'info' });
    });
  },

  /** Renames a song. The open one is renamed through its title, so Undo covers it. */
  renameSong(id: string, title: string): void {
    if (id === songStore.currentId && !songStore.visiting) change(commands.setTitle, title);
    else void songStore.rename(id, title);
  },

  /** Deletes a song, with Undo. The last song cannot be deleted. */
  deleteSong(id: string): void {
    const title = songStore.songs.find((r) => r.id === id)?.card?.title || 'Untitled song';
    if (id === songStore.currentId) leaveSong();
    void songStore.remove(id).then((gone) => {
      if (!gone) return;
      messages.show(`Deleted “${title}”`, {
        kind: 'undo',
        action: { label: 'Undo', run: () => void songStore.restore(gone) },
      });
    });
  },

  /** Opens a shared song (from a link, a code or a song file) as a visitor song. */
  openShared(song: Song, notices: Notice[] = []): void {
    leaveSong();
    void songStore.visit(song, notices);
    countEvent('song', { p: 'studio' });
  },

  /** Keeps the visitor song in My songs. */
  keepShared(): void {
    songStore.keep();
    clearShareHash();
    messages.show('Kept in My songs', { kind: 'info' });
  },

  /** Closes the visitor song; the song open before comes back. */
  closeShared(): void {
    leaveSong();
    clearShareHash();
    void songStore.close();
  },
};

/** Before another song opens: stop the sound and forget the selection and loop. */
function leaveSong(): void {
  playback.stop();
  playback.setLoop(null);
  ui.clearSelection();
}

/** The shared song's address goes, so a reload does not open it again. */
function clearShareHash(): void {
  if (typeof location !== 'undefined' && location.hash.startsWith('#s=')) history.replaceState(history.state, '', location.pathname + location.search);
}

// The first edit of a visitor song keeps it (docs/redesign/07, "Opening a shared song", step 6).
songStore.onKept = () => {
  clearShareHash();
  messages.show('Kept in My songs', { kind: 'info' });
};
