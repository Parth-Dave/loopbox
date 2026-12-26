/* Song changes as commands (docs/redesign/08, "Commands"; DEC-020). Each one
   states its parts: the change itself, the words that say what happened, and
   how a run of small changes groups into one undo step. Studio's command list
   (state/commands.ts) runs them and adds its own follow-ups (selection, coach
   marks); another app can run the same change without those.

   `said` gets the song before and after, so the words can count what changed
   ("It replaced 2 blocks after it"). Missing or null: nothing is said. */
import { effect } from '../audio/effects/registry';
import { instrument, kitOf } from '../audio/instruments/registry';
import {
  addBar, addEmptyBlock, addTrack, blockAt, blockById, blocksInWay, clearBlock, copyBlock, defaultSong, deleteMySound, editBlock, fillSlot,
  notesLostByBlockGrid, insertBar, duplicateBar, removeBar, removeTrack, rollBlock, saveMySound, setBlockGrid, setBlockLength, setGroove, setMaster, setTitle, setMute,
  clearStep, evenHits, setBlockCode, setBlockSteps, setDrumRow, setNoteLength, setProgression, setSolo, setSound, setSoundParam, setSoundPatch, setStep, setVolume, toggleBlock, trackById, trackName, useChords, type PatternTool,
} from './actions';
import type { SoundSettings } from '../audio/instruments/types';
import { addEffect, barsWords, copyEffectTo, copyToTracks, findEffect, fxNews, joinedBars, moveEffect, placeWords, removeEffect, removeEffects, retypeEffect, runOf, setEffect, setRun, stretchWords, takeOffBars, type FxTarget } from './effects';
import { meterLabel, type Meter } from './meter';
import { styleOf } from './style-catalog';
import { removeSection, setSection } from './sections';
import { blocksAt, changeMany, copyOffset, type ManyOp, type Spot } from './many';
import type { Song } from './types';

export interface Command<A extends unknown[]> {
  run(song: Song, ...args: A): Song;
  /** Words for "what just happened", e.g. "Muffle copied to Drums and Lead". */
  said?(before: Song, after: Song, ...args: A): string | null;
  /** Changes with the same key, one after another, are one undo step (one drag, one knob turn). */
  merge?(...args: A): string;
}

/** A command from its change; its arguments are the change's. */
function command<A extends unknown[]>(run: (song: Song, ...args: A) => Song, parts: Omit<Command<NoInfer<A>>, 'run'> = {}): Command<A> {
  return { run, ...parts };
}

/** An instrument's name as the song shows it. */
export function nameIn(song: Song, trackId: string): string {
  const t = trackById(song, trackId);
  return t ? trackName(song, t) : 'Instrument';
}

const fxLabel = (song: Song, id: string): string => effect(findEffect(song, id)?.use.type ?? '')?.label ?? 'Effect';
const barsLong = (bars: number): string => (bars === 1 ? '1 bar long' : `${bars} bars long`);
type Amounts = { amount?: number; extra?: number; move?: import('./types').MoveId | null; speed?: number };

/** ". It replaced the Muffle that was there", ". It joined with the Muffle on bars 5–6", or nothing. */
function newsWords(label: string, news: 'joined' | 'replaced' | null, bars = ''): string {
  if (news === 'replaced') return `. It replaced the ${label} that was there`;
  if (news === 'joined') return `. It joined with the ${label}${bars ? ` on ${bars}` : ' next to it'}`;
  return '';
}

/** "Muffle now on Bass, bars 3–8", and what it did to the same kind there. */
function movedSaid(before: Song, after: Song, id: string): string {
  const label = fxLabel(before, id);
  const was = findEffect(before, id);
  const now = findEffect(after, id);
  if (!was || !now) return '';
  const news = fxNews(before, after, was.use.type, id, was.use);
  return `${label} now on ${placeWords(after, now.target)}${newsWords(label, runOf(after, now.target) ? news : news && 'replaced', joinedBars(before, after, id))}`;
}

export const commands = {
  step: command(
    (s, track: string, block: string, row: string | number, step: number, on: boolean, length: number | undefined, _gesture: string) =>
      setStep(s, track, block, row, step, on, length),
    { merge: (_t, _b, _r, _s, _on, _l, gesture) => gesture },
  ),
  clearStep: command(clearStep),
  noteLength: command(
    (s, track: string, block: string, row: number, step: number, length: number | undefined, slideTo?: { row: number; step: number }) => {
      const next = setNoteLength(s, track, block, row, step, length);
      return slideTo ? setStep(next, track, block, slideTo.row, slideTo.step, true) : next;
    },
  ),
  style: command((s, id?: string) => {
    if (s.style === id || (id && !styleOf(id))) return s;
    if (id) return { ...s, style: id };
    const { style: _style, ...song } = s;
    return song;
  }),
  toggle: command((s, trackId: string, bar: number) => toggleBlock(s, trackId, bar)),
  fill: command((s, trackId: string, bar: number) => fillSlot(s, trackId, bar)),
  startEmpty: command((s, trackId: string, bar: number) => addEmptyBlock(s, trackId, bar)),
  newIdea: command((s, trackId: string, bar: number) => rollBlock(s, trackId, bar), {
    said: (before, after, trackId, bar) => {
      const track = trackById(before, trackId);
      const code = track && blockAt(track, bar)?.code !== undefined;
      return `Surprise me for ${nameIn(after, trackId)}${code ? ', in steps in place of its code' : ''}`;
    },
  }),
  copyTo: command((s, trackId: string, fromBar: number, toBar: number) => copyBlock(s, trackId, fromBar, toBar), {
    said: (_b, _a, _t, _f, toBar) => `Copied to bar ${toBar + 1}`,
  }),
  clear: command((s, trackId: string, bar: number) => clearBlock(s, trackId, bar), { said: () => 'Block removed' }),
  tool: command((s, trackId: string, blockId: string, tool: PatternTool) => editBlock(s, trackId, blockId, tool)),
  groove: command((s, trackId: string, blockId: string, name: string) => setGroove(s, trackId, blockId, name), {
    said: (_b, _a, _t, _id, name) => `${name} groove`,
  }),
  /** Even hits on one drum row. Trying other numbers, one after another, is one undo step. */
  evenHits: command((s, trackId: string, blockId: string, row: string, hits: number) => evenHits(s, trackId, blockId, row, hits), {
    merge: (_t, blockId, row, _h) => `even:${blockId}:${row}`,
  }),
  /** A block written as Strudel code. Typing is one undo step, by its gesture. */
  setCode: command((s, trackId: string, blockId: string, code: string, _gesture: string) => setBlockCode(s, trackId, blockId, code), {
    merge: (_t, blockId, _c, gesture) => `code:${blockId}:${gesture}`,
  }),
  toSteps: command((s, trackId: string, blockId: string) => setBlockSteps(s, trackId, blockId), { said: () => 'Back to steps' }),
  useChords: command((s, trackId: string, blockId: string) => useChords(s, trackId, blockId), { said: () => 'Using the song’s chords' }),
  setBlockGrid: command((s, trackId: string, blockId: string, grid: number) => setBlockGrid(s, trackId, blockId, grid), {
    said: (before, _a, trackId, blockId, grid) => {
      const track = trackById(before, trackId);
      const block = track && blockById(track, blockId);
      const lost = block ? notesLostByBlockGrid(before, block, grid) : 0;
      return lost > 0 ? `${grid} steps a bar. ${lost} ${lost === 1 ? 'note was' : 'notes were'} merged.` : `${grid} steps a bar`;
    },
  }),
  setLength: command((s, trackId: string, blockId: string, bars: number) => setBlockLength(s, trackId, blockId, bars), {
    said: (before, _a, trackId, blockId, bars) => {
      const track = trackById(before, trackId);
      const replaced = track ? blocksInWay(track, blockId, bars).length : 0;
      return replaced
        ? `Now ${barsLong(bars)}. It replaced ${replaced === 1 ? 'the block' : `${replaced} blocks`} after it.`
        : `Now ${barsLong(bars)}`;
    },
  }),
  addBar: command((s) => addBar(s)),
  removeBar: command((s, bar: number) => removeBar(s, bar), { said: (_b, _a, bar) => `Bar ${bar + 1} removed` }),
  insertBar: command((s, at: number) => insertBar(s, at), { said: (_b, _a, at) => `Bar ${at + 1} added` }),
  duplicateBar: command((s, bar: number) => duplicateBar(s, bar), { said: (_b, _a, bar) => `Bar ${bar + 1} duplicated` }),
  addInstrument: command((s, type: string, sound?: string) => addTrack(s, type, Math.random, sound), {
    said: (_b, after, _type, sound) => `${trackName(after, after.tracks[after.tracks.length - 1]!)} added${sound ? `, as ${sound}` : ''}`,
  }),
  setDrumRow: command((s, trackId: string, rowId: string, on: boolean) => setDrumRow(s, trackId, rowId, on), {
    said: (before, _a, trackId, rowId, on) => {
      const t = trackById(before, trackId);
      const def = t && instrument(t.type);
      const label = (def?.kind === 'drum' && kitOf(def).find((r) => r.id === rowId)?.label) || rowId;
      return on ? `${label} row added` : `${label} row taken away`;
    },
  }),
  removeInstrument: command((s, trackId: string) => removeTrack(s, trackId), { said: (before, _a, trackId) => `${nameIn(before, trackId)} removed` }),
  pickSound: command((s, trackId: string, name: string) => setSound(s, trackId, name), { merge: (trackId, _name) => 'sound:' + trackId }),
  setParam: command((s, trackId: string, key: string, value: number | string, _gesture: string) => setSoundParam(s, trackId, key, value), {
    merge: (trackId, key, _v, gesture) => `param:${trackId}:${key}:${gesture}`,
  }),
  setSoundPatch: command((s, trackId: string, patch: Partial<SoundSettings>, _gesture: string) => setSoundPatch(s, trackId, patch), {
    merge: (trackId, _p, gesture) => `sound:${trackId}:${gesture}`,
  }),
  saveSound: command((s, trackId: string, name: string) => saveMySound(s, trackId, name), { said: (_b, _a, _t, name) => `Saved as ${name.trim()}` }),
  deleteSound: command((s, type: string, name: string) => deleteMySound(s, type, name), { said: (_b, _a, _t, name) => `${name} deleted` }),
  setVolume: command((s, trackId: string, db: number, _gesture: string) => setVolume(s, trackId, db), {
    merge: (trackId, _d, gesture) => `vol:${trackId}:${gesture}`,
  }),
  setMaster: command((s, db: number, _gesture: string) => setMaster(s, db), { merge: (_d, gesture) => `master:${gesture}` }),
  setTitle: command((s, title: string) => setTitle(s, title), { merge: () => 'title' }),
  // A whole instrument going quiet may be off screen (under a sheet, say), so it is said.
  muteTrack: command((s, trackId: string) => setMute(s, trackId, !trackById(s, trackId)?.mute), {
    said: (_b, after, trackId) => `${nameIn(after, trackId)} ${trackById(after, trackId)?.mute ? 'muted' : 'unmuted'}`,
  }),
  soloTrack: command((s, trackId: string) => setSolo(s, trackId, !trackById(s, trackId)?.solo), {
    said: (_b, after, trackId) => (trackById(after, trackId)?.solo ? `Only ${nameIn(after, trackId)} and other solos play` : `${nameIn(after, trackId)} solo off`),
  }),
  setChord: command((s, beat: number, degree: number) => setProgression(s, s.prog.map((d, i) => (i === beat ? degree : d)))),
  setChords: command((s, prog: number[]) => setProgression(s, prog)),
  addEffect: command((s, target: FxTarget, type: string, id: string) => addEffect(s, target, type, id)),
  setEffect: command((s, id: string, amounts: Amounts, _gesture: string) => setEffect(s, id, amounts), {
    merge: (id, _c, gesture) => `fx:${id}:${gesture}`,
  }),
  /** "Plays on": the same effect, somewhere else. One of the same kind already there is replaced
      (or, on the song's bars, joined or trimmed), and that is said. */
  moveEffect: command((s, id: string, target: FxTarget) => moveEffect(s, id, target), { said: (before, after, id, _target) => movedSaid(before, after, id) }),
  /** The Bars row and the ends of an effect's mark: the bars it covers (docs/redesign/14). */
  setEffectRun: command((s, id: string, from: number, to: number, all: boolean) => setRun(s, id, from, to, all), {
    said: (before, after, id, _from, _to, _all) => movedSaid(before, after, id),
  }),
  /** "Take off some bars…": a gap, with the effect staying on both sides. */
  takeOffBars: command((s, id: string, from: number, to: number) => takeOffBars(s, id, from, to), {
    said: (before, _after, id, from, to) => {
      const at = findEffect(before, id);
      const run = at && runOf(before, at.target);
      if (!at || !run) return '';
      const where = run.scope ? ` of ${nameIn(before, run.scope)}` : ', every instrument';
      const stays = [
        { from: run.from, to: Math.min(run.to, from) },
        { from: Math.max(run.from, to), to: run.to },
      ].filter((x) => x.to > x.from).map((x) => barsWords(x.from, x.to));
      if (stays.length === 2 && stays[0]!.startsWith('bars ') && stays[1]!.startsWith('bars ')) stays[1] = stays[1]!.slice(5);
      const label = fxLabel(before, id);
      return `${label} taken off ${barsWords(Math.max(run.from, from), Math.min(run.to, to))}${where}${stays.length ? `; it stays on ${stays.join(' and ')}` : ''}`;
    },
  }),
  /** Dragging an effect's mark, "Other bars…", D: a copy somewhere else, with the same settings. */
  copyEffectTo: command((s, id: string, target: FxTarget, newId: string) => copyEffectTo(s, id, target, newId), {
    said: (before, after, id, target, newId) => {
      const label = fxLabel(before, id);
      const use = findEffect(before, id)?.use;
      const onBlock = 'blockId' in target;
      const where = onBlock ? `${stretchWords(before, target)} of ${nameIn(before, target.trackId)}` : placeWords(after, target);
      const news = use ? fxNews(before, after, use.type, newId, use) : null;
      return `${label} copied to ${where}${newsWords(label, onBlock && news ? 'replaced' : news, joinedBars(before, after, newId))}`;
    },
  }),
  copyEffectToTracks: command((s, id: string, trackIds: readonly string[]) => copyToTracks(s, id, trackIds), {
    said: (before, after, id, trackIds) => {
      const names = trackIds.map((t) => nameIn(after, t));
      const list = names.length < 3 ? names.join(' and ') : `${names.length} instruments`;
      const at = findEffect(before, id);
      return `${fxLabel(before, id)} copied to ${at ? stretchWords(before, at.target) : 'the same place'} of ${list}`;
    },
  }),
  /** "Use this one": the same effect at smaller places inside this one's reach is taken off, so this one is heard there. */
  useEffectThere: command((s, _id: string, ids: readonly string[]) => removeEffects(s, ids), {
    said: (before, _a, id, ids) => {
      const label = fxLabel(before, id);
      const one = ids.length === 1 ? findEffect(before, ids[0]!) : null;
      const gone = one ? `The ${label} on ${placeWords(before, one.target)}` : `${ids.length} other ${label} effects`;
      return `${gone} taken off; this one is heard there now`;
    },
  }),
  retypeEffect: command((s, id: string, type: string) => retypeEffect(s, id, type)),
  setSection: command((s, start: number, bars: number, name: string) => setSection(s, start, bars, name), {
    said: (_b, _a, start, bars, name) => `${name.trim()}: bars ${start + 1}–${start + bars}`,
  }),
  removeSection: command((s, bar: number) => removeSection(s, bar), { said: () => 'Section name removed' }),
  many: command((s, spots: Spot[], op: ManyOp) => changeMany(s, spots, op), {
    said: (before, _a, spots, op) => {
      const list = blocksAt(before, spots);
      const n = list.length === 1 ? '1 block' : `${list.length} blocks`;
      if (op === 'copy') return `${n} copied to bar ${Math.min(...list.map((x) => x.block.start)) + copyOffset(before, spots) + 1}`;
      return op === 'surprise' ? `Surprise me for ${n}` : `${n} ${op === 'mute' ? 'muted' : op === 'unmute' ? 'unmuted' : 'cleared'}`;
    },
  }),
  removeEffect: command((s, id: string) => removeEffect(s, id), { said: (before, _a, id) => `${fxLabel(before, id)} removed` }),
  newSong: command((_s, meter: Meter) => defaultSong(meter), { said: (_b, _a, meter) => `Started a new song in ${meterLabel(meter)}` }),
};
