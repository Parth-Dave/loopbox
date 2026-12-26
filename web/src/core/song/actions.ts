/* Every way a song can change. Each function takes a song and returns a new one;
   nothing is edited in place, so undo is just keeping the old song, and parts
   that did not change are shared between versions.
   Blocks with equal notes share one pattern object (a copied block, a new bar,
   a pooled pattern read from storage): every edit copies a pattern before it
   writes, so sharing is safe and keeps memory and saving small
   (docs/redesign/08, P3).
   Phone and desktop screens call the same functions. */
import { firstPresetName, instrument, kitOf, presetSound } from '../audio/instruments/registry';
import '../audio/instruments';
import type { DrumInstrument, DrumRow, InstrumentDef, SoundSettings } from '../audio/instruments/types';
import { isOnset, noteAt, notesOf, toLane } from '../notes';
import {
  chordPattern, clonePattern, emptyPattern, genPattern, groovePattern, isDrumPattern, mutate, patternSteps, shiftRows, shiftSteps,
  type NotePattern, type Pattern, type Rng,
} from '../patterns';
import { grooveByName, type Harmony, type ScaleId } from '../theory';
import { copyFx, insertBarFx, insertSongBarFx, insertTrackBarFx, remapFx, removeBarFx, removeSongBarFx, removeTrackBarFx, resizeFx, shiftFx } from './fxlist';
import { DEFAULT_METER, defaultGrid, fitProgression, isGridFor, meterOf, validMeter, type Meter } from './meter';
import { sectionsWithBar, sectionsWithoutBar } from './sections';
import { milli, tenth } from './fields';
import { styleOf } from './style-catalog';
import { MAX_BPM, MAX_DB, MAX_SWING, MAX_TITLE, MIN_BPM, MIN_DB, SONG_VERSION, type Block, type BlockEffect, type Song, type Track } from './types';

let counter = 0;
export function uid(prefix: string): string {
  counter = (counter + 1) % 46656;
  return prefix + Math.random().toString(36).slice(2, 8) + counter.toString(36);
}

/* ---------- reading ---------- */

export function harmonyOf(song: Song): Harmony {
  return { key: song.key, scale: song.scale, prog: song.prog };
}

export function trackById(song: Song, trackId: string): Track | undefined {
  return song.tracks.find((t) => t.id === trackId);
}

/** Beats in one bar of this song. */
export function beatsOf(song: Song): number {
  return meterOf(song).beats;
}

/** Steps in one bar of this block: its own choice, or the song's. */
export function gridOf(song: Song, block: Block): number {
  return block.grid ?? song.stepsPerBar;
}

/** The block that covers `bar` on this track, if any. */
export function blockAt(track: Track, bar: number): Block | undefined {
  return track.blocks.find((b) => bar >= b.start && bar < b.start + b.bars);
}

export function blockById(track: Track, blockId: string): Block | undefined {
  return track.blocks.find((b) => b.id === blockId);
}

/** "Drums", "Bass", "Bass 2": the instrument name, numbered when there is more than one. */
export function trackName(song: Song, track: Track): string {
  const same = song.tracks.filter((t) => t.type === track.type);
  const n = same.indexOf(track) + 1;
  return instrument(track.type).label + (n > 1 ? ' ' + n : '');
}

/** Blocks that a block would replace if it grew to `bars` bars. */
export function blocksInWay(track: Track, blockId: string, bars: number): Block[] {
  const b = blockById(track, blockId);
  if (!b) return [];
  const end = b.start + bars;
  return track.blocks.filter((o) => o.id !== b.id && o.start < end && o.start + o.bars > b.start);
}

/* ---------- pattern sizes ---------- */

function mapLanes(p: Pattern, f: (lane: number[]) => number[]): Pattern {
  if (isDrumPattern(p)) {
    const out: Record<string, number[]> = {};
    for (const k of Object.keys(p)) out[k] = f(p[k]!);
    return out;
  }
  return p.map(f);
}

/** Longer: the notes repeat to fill the new length. Shorter: the first part is kept. */
export function resizePattern(p: Pattern, steps: number): Pattern {
  return mapLanes(p, (lane) => {
    const out: number[] = [];
    for (let i = 0; i < steps; i++) out.push(lane.length ? lane[i % lane.length]! : 0);
    return out;
  });
}

/** Moves every note to the nearest step of another grid. Going coarser can merge notes. */
export function remapPattern(p: Pattern, fromGrid: number, toGrid: number): Pattern {
  return mapLanes(p, (lane) => {
    const toStep = (step: number): number => Math.round((step * toGrid) / fromGrid);
    const steps = toStep(lane.length);
    return toLane(notesOf(lane).map(({ step, length }) => ({
      step: Math.min(steps - 1, toStep(step)),
      length: length === undefined ? undefined : Math.max(1, toStep(step + length) - toStep(step)),
    })), steps);
  });
}

function countNotes(p: Pattern): number {
  const lanes = isDrumPattern(p) ? Object.values(p) : p;
  let n = 0;
  for (const lane of lanes) for (const v of lane) if (isOnset(v)) n++;
  return n;
}

/** How many notes would be lost (merged into a neighbour) by switching the song's grid. Blocks with their own grid
    keep it, and code has no steps to merge. */
export function notesLostByGrid(song: Song, toGrid: number): number {
  let lost = 0;
  for (const t of song.tracks) {
    for (const b of t.blocks) {
      if (b.grid === undefined && b.code === undefined) lost += countNotes(b.pattern) - countNotes(remapPattern(b.pattern, song.stepsPerBar, toGrid));
    }
  }
  return lost;
}

/** How many notes one block would lose by switching to this many steps in a bar. */
export function notesLostByBlockGrid(song: Song, block: Block, toGrid: number): number {
  if (block.code !== undefined) return 0;
  return countNotes(block.pattern) - countNotes(remapPattern(block.pattern, gridOf(song, block), toGrid));
}

function removeBarFromPattern(p: Pattern, barInBlock: number, grid: number): Pattern {
  const from = barInBlock * grid;
  const to = from + grid;
  return mapLanes(p, (lane) => toLane(notesOf(lane).flatMap((note) => {
    if (note.step >= to) return [{ ...note, step: note.step - grid }];
    if (note.step >= from) return [];
    if (note.length === undefined) return [note];
    const end = note.step + note.length;
    return [{ ...note, length: note.length - Math.max(0, Math.min(to, end) - from) }];
  }), lane.length - grid));
}

/** A new bar at `at` inside the pattern: empty, or a copy of bar `copyFrom`. */
function insertBarIntoPattern(p: Pattern, barInBlock: number, grid: number, copyFrom?: number): Pattern {
  const at = barInBlock * grid;
  return mapLanes(p, (lane) => {
    const notes = notesOf(lane);
    const copyAt = copyFrom === undefined ? -grid : copyFrom * grid;
    const fresh = notes.filter((n) => n.step >= copyAt && n.step < copyAt + grid).map(({ step, length }) => ({
      step: at + step - copyAt, length: length === undefined ? undefined : Math.min(length, copyAt + grid - step),
    }));
    const moved = notes.map((note) => note.step >= at ? { ...note, step: note.step + grid } : {
      ...note, length: note.length === undefined ? undefined : Math.min(note.length, at - note.step),
    });
    return toLane([...moved, ...fresh], lane.length + grid);
  });
}

/* ---------- building blocks ---------- */

function withTrack(song: Song, trackId: string, f: (t: Track) => Track): Song {
  let changed = false;
  const tracks = song.tracks.map((t) => {
    if (t.id !== trackId) return t;
    const next = f(t);
    if (next !== t) changed = true;
    return next;
  });
  return changed ? { ...song, tracks } : song;
}

function withBlock(song: Song, trackId: string, blockId: string, f: (b: Block) => Block): Song {
  return withTrack(song, trackId, (t) => {
    let changed = false;
    const blocks = t.blocks.map((b) => {
      if (b.id !== blockId) return b;
      const next = f(b);
      if (next !== b) changed = true;
      return next;
    });
    return changed ? { ...t, blocks } : t;
  });
}

function sortBlocks(blocks: Block[]): Block[] {
  return blocks.slice().sort((a, b) => a.start - b.start);
}

/** Puts a block on a track, removing anything it overlaps. */
function placeBlock(t: Track, block: Block): Track {
  const end = block.start + block.bars;
  const kept = t.blocks.filter((o) => o.id === block.id || o.start >= end || o.start + o.bars <= block.start);
  const without = kept.filter((o) => o.id !== block.id);
  return { ...t, blocks: sortBlocks([...without, block]) };
}

/** An instrument with its own effects changed; none left: no list. */
function withTrackFx(t: Track, fx: Track['fx']): Track {
  if (fx === t.fx) return t;
  const next = { ...t };
  if (fx?.length) next.fx = fx;
  else delete next.fx;
  return next;
}

function grow(song: Song): Song {
  let end = song.length;
  for (const t of song.tracks) for (const b of t.blocks) end = Math.max(end, b.start + b.bars);
  return end === song.length ? song : { ...song, length: end };
}

function newBlock(start: number, pattern: Pattern, bars = 1, grid?: number): Block {
  const b: Block = { id: uid('b'), start, bars, on: true, pattern };
  if (grid !== undefined) b.grid = grid;
  return b;
}

/** The block with this list of effects (none: the field goes, as in songs saved before effects). */
function withFx(b: Block, fx: BlockEffect[] | undefined): Block {
  if (fx === b.fx) return b;
  const next: Block = { ...b };
  if (fx?.length) next.fx = fx;
  else delete next.fx;
  return next;
}

/** The same block somewhere else: its notes or code, its effects, its steps a bar and its switch. */
function copyAt(b: Block, start: number): Block {
  return withFx({ ...b, id: uid('b'), start }, copyFx(b.fx));
}

/** The block in steps again: the code goes, and the steps kept under it are there as they were. */
function inSteps(b: Block): Block {
  if (b.code === undefined) return b;
  const { code: _gone, ...steps } = b;
  return steps;
}

function newTrack(def: InstrumentDef): Track {
  const name = firstPresetName(def);
  const track: Track = { id: uid('t'), type: def.id, soundName: name, from: name, sound: presetSound(def, name), vol: 0, mute: false, solo: false, blocks: [] };
  // A new Drums instrument shows a standard kit (DEC-025); a track without the field keeps the classic five.
  if (def.kind === 'drum' && def.start) {
    const start = new Set(def.start);
    const ids = kitOf(def).filter((r) => start.has(r.id)).map((r) => r.id);
    if (ids.join() !== def.rows.map((r) => r.id).join()) track.rows = ids;
  }
  return track;
}

/** The drum rows a track shows, for the pattern helpers; nothing for a note instrument. */
function rowsFor(def: InstrumentDef, t: Pick<Track, 'rows'>): string[] | undefined {
  return def.kind === 'drum' ? shownRows(def, t).map((r) => r.id) : undefined;
}

/** A new player starts with one drum bar and nothing else, so Play works straight away.
    The meter is chosen here and only here: an existing song is never retimed. */
export function defaultSong(meter: Meter = DEFAULT_METER): Song {
  const m = validMeter(meter) ? meter : DEFAULT_METER;
  const def = instrument('drums') as DrumInstrument;
  const track = newTrack(def);
  const grid = defaultGrid(m);
  track.blocks = [newBlock(0, groovePattern(def, grooveByName('Four-floor')!, { steps: grid, stepsPerBar: grid, beats: m.beats, rows: rowsFor(def, track) }))];
  const song: Song = {
    v: SONG_VERSION, bpm: 120, swing: 0, key: 9, scale: 'minor', prog: fitProgression([0, 0, 5, 6], m.beats), guide: true,
    stepsPerBar: grid, length: 1, tracks: [track], mySounds: {},
  };
  // 4/4 songs are saved without the field, as before meters existed.
  if (m.beats !== 4 || m.unit !== 4) song.meter = { beats: m.beats, unit: m.unit };
  return song;
}

/* ---------- blocks ---------- */

/** Mutes or unmutes the block covering this bar. */
export function toggleBlock(song: Song, trackId: string, bar: number): Song {
  const t = trackById(song, trackId);
  const b = t && blockAt(t, bar);
  if (!b) return song;
  return withBlock(song, trackId, b.id, (x) => ({ ...x, on: !x.on }));
}

export function setBlockPattern(song: Song, trackId: string, blockId: string, pattern: Pattern): Song {
  return withBlock(song, trackId, blockId, (b) => ({ ...b, pattern }));
}

/** Turns one step on or off. Instruments that play one note at a time keep only the newest note in a step. */
export function setStep(song: Song, trackId: string, blockId: string, row: string | number, step: number, on: boolean, length?: number): Song {
  const t = trackById(song, trackId);
  const b = t && blockById(t, blockId);
  if (!t || !b) return song;
  const def = instrument(t.type);
  const p = clonePattern(b.pattern);
  if (isDrumPattern(p)) {
    // A drum the kit has but this pattern has no lane for yet (a row added later) gets an empty lane.
    if (!p[String(row)] && def.kind === 'drum' && kitOf(def).some((r) => r.id === String(row))) p[String(row)] = new Array<number>(patternSteps(p)).fill(0);
    const lane = p[String(row)];
    if (!lane || step < 0 || step >= lane.length || !!lane[step] === on) return song;
    lane[step] = on ? 1 : 0;
  } else {
    const lane = p[Number(row)];
    if (!lane || step < 0 || step >= lane.length || !Number.isInteger(step)) return song;
    const old = noteAt(lane, step);
    if (on ? old?.step === step && old.length === length : !old) return song;
    if (on && def.kind === 'notes' && def.mono) {
      for (let i = 0; i < p.length; i++) {
        if (i !== Number(row) && isOnset(p[i]![step])) p[i] = toLane(notesOf(p[i]!).filter((n) => n.step !== step), lane.length);
      }
    }
    const notes = notesOf(lane).filter((n) => n.step !== (on ? step : old?.step));
    if (on) notes.push({ step, length });
    p[Number(row)] = toLane(notes, lane.length);
  }
  return setBlockPattern(song, trackId, blockId, p);
}

export function setNoteLength(song: Song, trackId: string, blockId: string, row: number, step: number, length?: number): Song {
  const track = trackById(song, trackId);
  const block = track && blockById(track, blockId);
  if (!block || isDrumPattern(block.pattern) || !isOnset(block.pattern[row]?.[step])) return song;
  return setStep(song, trackId, blockId, row, step, true, length);
}

/** Clear attacks and holds under a cursor, without removing the block itself. */
export function clearStep(song: Song, trackId: string, blockId: string, step: number): Song {
  const track = trackById(song, trackId);
  const block = track && blockById(track, blockId);
  if (!block) return song;
  const rows = isDrumPattern(block.pattern) ? Object.keys(block.pattern) : block.pattern.map((_, i) => i);
  return rows.reduce((next, row) => setStep(next, trackId, blockId, row, step, false), song);
}

/** Writes a block as Strudel code. Its steps are kept, for going back to them. */
export function setBlockCode(song: Song, trackId: string, blockId: string, code: string): Song {
  return withBlock(song, trackId, blockId, (b) => (b.code === code ? b : { ...b, code }));
}

/** Back to steps: the ones the block had before it was written as code. */
export function setBlockSteps(song: Song, trackId: string, blockId: string): Song {
  return withBlock(song, trackId, blockId, inSteps);
}

/** A new idea for the block covering this bar, in steps. An empty slot gets a new one-bar block. */
export function rollBlock(song: Song, trackId: string, bar: number, rng: Rng = Math.random): Song {
  const t = trackById(song, trackId);
  if (!t) return song;
  const def = instrument(t.type);
  const h = harmonyOf(song);
  const feel = styleOf(song.style)?.feel;
  const b = blockAt(t, bar);
  if (b) {
    const grid = gridOf(song, b);
    const pattern = genPattern(def, h, { rng, feel, steps: b.bars * grid, stepsPerBar: grid, beats: beatsOf(song), rows: rowsFor(def, t) });
    return withBlock(song, trackId, b.id, (x) => ({ ...inSteps(x), on: true, pattern }));
  }
  const pattern = genPattern(def, h, { rng, feel, steps: song.stepsPerBar, stepsPerBar: song.stepsPerBar, beats: beatsOf(song), rows: rowsFor(def, t) });
  return withTrack(song, trackId, (x) => placeBlock(x, newBlock(bar, pattern)));
}

/** Fills an empty slot with what this instrument was last playing, or a new idea if it has played nothing yet. */
export function fillSlot(song: Song, trackId: string, bar: number, rng: Rng = Math.random): Song {
  const t = trackById(song, trackId);
  if (!t || blockAt(t, bar)) return song;
  const oneBar = t.blocks.filter((b) => b.bars === 1);
  const before = oneBar.filter((b) => b.start < bar).pop();
  const source = before ?? oneBar.find((b) => b.start > bar);
  if (!source) return rollBlock(song, trackId, bar, rng);
  return withTrack(song, trackId, (x) => placeBlock(x, { ...copyAt(source, bar), on: true }));
}

/** Puts a block with no notes in an empty slot, for writing from scratch. */
export function addEmptyBlock(song: Song, trackId: string, bar: number): Song {
  const t = trackById(song, trackId);
  if (!t || blockAt(t, bar) || bar < 0) return song;
  return grow(withTrack(song, trackId, (x) => placeBlock(x, newBlock(bar, emptyPattern(instrument(t.type), song.stepsPerBar)))));
}

/** Copies the block covering `fromBar` so that it starts at `toBar`. Replaces what was there. */
export function copyBlock(song: Song, trackId: string, fromBar: number, toBar: number): Song {
  const t = trackById(song, trackId);
  const src = t && blockAt(t, fromBar);
  if (!t || !src || toBar < 0) return song;
  // A copy may not land on top of its own source.
  if (toBar < src.start + src.bars && toBar + src.bars > src.start) return song;
  return grow(withTrack(song, trackId, (x) => placeBlock(x, copyAt(src, toBar))));
}

export function clearBlock(song: Song, trackId: string, bar: number): Song {
  const t = trackById(song, trackId);
  const b = t && blockAt(t, bar);
  if (!b) return song;
  return withTrack(song, trackId, (x) => ({ ...x, blocks: x.blocks.filter((o) => o.id !== b.id) }));
}

/** Changes how many bars a block lasts. It takes over the slots after it and the song grows if needed. */
export function setBlockLength(song: Song, trackId: string, blockId: string, bars: number): Song {
  const t = trackById(song, trackId);
  const b = t && blockById(t, blockId);
  if (!t || !b || bars < 1 || bars === b.bars || bars !== Math.floor(bars)) return song;
  const grid = gridOf(song, b);
  const next: Block = withFx({ ...b, bars, pattern: resizePattern(b.pattern, bars * grid) }, resizeFx(b.fx, b.bars * grid, bars * grid));
  return grow(withTrack(song, trackId, (x) => placeBlock(x, next)));
}

/** Changes how many steps one bar of this block has. Every note moves to the nearest new step. */
export function setBlockGrid(song: Song, trackId: string, blockId: string, grid: number): Song {
  const t = trackById(song, trackId);
  const b = t && blockById(t, blockId);
  if (!t || !b || !isGridFor(meterOf(song), grid) || grid === gridOf(song, b)) return song;
  return withBlock(song, trackId, blockId, (x) => withFx({ ...x, grid, pattern: remapPattern(x.pattern, gridOf(song, x), grid) }, remapFx(x.fx, gridOf(song, x), grid)));
}

/** Replaces a drum block's notes with a ready-made groove. */
export function setGroove(song: Song, trackId: string, blockId: string, name: string): Song {
  const t = trackById(song, trackId);
  const b = t && blockById(t, blockId);
  const groove = grooveByName(name);
  if (!t || !b || !groove) return song;
  const def = instrument(t.type);
  if (def.kind !== 'drum') return song;
  const grid = gridOf(song, b);
  return setBlockPattern(song, trackId, blockId, groovePattern(def, groove, { steps: b.bars * grid, stepsPerBar: grid, beats: beatsOf(song), rows: rowsFor(def, t) }));
}

/** Even hits: this many hits of one drum, spread as evenly as they go over every bar of the block (Strudel's euclid). */
export function evenHits(song: Song, trackId: string, blockId: string, row: string, hits: number): Song {
  const t = trackById(song, trackId);
  const b = t && blockById(t, blockId);
  if (!b || !isDrumPattern(b.pattern)) return song;
  const grid = gridOf(song, b);
  const lane = Array.from({ length: b.bars * grid }, (_, i) => (((i % grid) * hits) % grid < hits ? 1 : 0));
  return setBlockPattern(song, trackId, blockId, { ...b.pattern, [row]: lane });
}

/** Replaces a note block's notes with the song's chords, one per beat. */
export function useChords(song: Song, trackId: string, blockId: string): Song {
  const t = trackById(song, trackId);
  const b = t && blockById(t, blockId);
  if (!t || !b) return song;
  const def = instrument(t.type);
  if (def.kind !== 'notes') return song;
  const grid = gridOf(song, b);
  return setBlockPattern(song, trackId, blockId, chordPattern(def, harmonyOf(song), { steps: b.bars * grid, stepsPerBar: grid, beats: beatsOf(song) }));
}

export type PatternTool = 'mutate' | 'left' | 'right' | 'up' | 'down' | 'clear';

/** The editor's tools: a small change (mutate), slide in time, move up or down, or wipe. They work on steps, so a
    block written as code is left alone, except by Clear, which leaves an empty block in steps. */
export function editBlock(song: Song, trackId: string, blockId: string, tool: PatternTool, rng: Rng = Math.random): Song {
  const t = trackById(song, trackId);
  const b = t && blockById(t, blockId);
  if (!t || !b || (b.code !== undefined && tool !== 'clear')) return song;
  const def = instrument(t.type);
  let p: Pattern = b.pattern;
  if (tool === 'mutate') p = mutate(def, p, { rng, feel: styleOf(song.style)?.feel, stepsPerBar: gridOf(song, b), beats: beatsOf(song), rows: rowsFor(def, t) });
  else if (tool === 'left' || tool === 'right') {
    // Effects on steps slide with their notes; effects on a whole bar stay.
    const dir = tool === 'left' ? -1 : 1;
    p = shiftSteps(p, dir);
    const fx = shiftFx(b.fx, dir, patternSteps(p), gridOf(song, b));
    return withBlock(song, trackId, blockId, (x) => withFx({ ...x, pattern: p }, fx));
  } else if (tool === 'clear') {
    p = emptyPattern(def, patternSteps(p));
    return withBlock(song, trackId, blockId, (x) => ({ ...inSteps(x), pattern: p }));
  } else if (!isDrumPattern(p)) p = shiftRows(p as NotePattern, tool === 'up' ? 1 : -1);
  return p === b.pattern ? song : setBlockPattern(song, trackId, blockId, p);
}

/* ---------- bars ---------- */

/** Adds a bar at the end. Each instrument repeats its one-bar block from the bar before. */
export function addBar(song: Song): Song {
  const last = song.length - 1;
  const tracks = song.tracks.map((t) => {
    const prev = blockAt(t, last);
    if (!prev || prev.bars !== 1) return t;
    return { ...t, blocks: [...t.blocks, copyAt(prev, song.length)] };
  });
  return { ...song, length: song.length + 1, tracks };
}

/** Puts a new bar in the song at `at`, and moves everything from there one bar later. `copyOf`
    (duplicate) fills it with that bar: one-bar blocks are copied, a longer block repeats the bar's
    notes and step effects, and the song's effects on that bar are copied. Without it the bar is
    empty, and a longer block passing through gets one empty bar. */
function withNewBar(song: Song, at: number, copyOf?: number): Song {
  const tracks = song.tracks.map((t) => {
    const blocks: Block[] = [];
    for (const b of t.blocks) {
      const end = b.start + b.bars;
      if (at <= b.start) blocks.push({ ...b, start: b.start + 1 });
      else if (at < end) {
        const grid = gridOf(song, b);
        const copyIn = copyOf === undefined ? undefined : copyOf - b.start;
        blocks.push(withFx({ ...b, bars: b.bars + 1, pattern: insertBarIntoPattern(b.pattern, at - b.start, grid, copyIn) }, insertBarFx(b.fx, at - b.start, grid, copyIn)));
      } else {
        blocks.push(b);
        if (copyOf !== undefined && b.bars === 1 && b.start === copyOf) blocks.push(copyAt(b, at));
      }
    }
    return withTrackFx({ ...t, blocks }, insertTrackBarFx(t.fx, at, copyOf));
  });
  const next: Song = { ...song, length: song.length + 1, tracks };
  const barFx = insertSongBarFx(song.barFx, at, copyOf);
  if (barFx) next.barFx = barFx;
  const sections = sectionsWithBar(song.sections, at);
  if (sections) next.sections = sections;
  return next;
}

/** An empty bar before bar `at`. */
export function insertBar(song: Song, at: number): Song {
  if (at < 0 || at > song.length) return song;
  return withNewBar(song, at);
}

/** A copy of bar `bar` straight after it. */
export function duplicateBar(song: Song, bar: number): Song {
  if (bar < 0 || bar >= song.length) return song;
  return withNewBar(song, bar + 1, bar);
}

/** Removes a bar. Blocks that start there go; a longer block passing through gets one bar shorter. */
export function removeBar(song: Song, bar: number): Song {
  if (song.length <= 1 || bar < 0 || bar >= song.length) return song;
  const tracks = song.tracks.map((t) => {
    const blocks: Block[] = [];
    for (const b of t.blocks) {
      const end = b.start + b.bars;
      if (bar >= end) blocks.push(b);
      else if (bar < b.start) blocks.push({ ...b, start: b.start - 1 });
      else if (b.bars > 1) {
        const grid = gridOf(song, b);
        blocks.push(withFx({ ...b, bars: b.bars - 1, pattern: removeBarFromPattern(b.pattern, bar - b.start, grid) }, removeBarFx(b.fx, bar - b.start, grid)));
      }
    }
    return withTrackFx({ ...t, blocks }, removeTrackBarFx(t.fx, bar));
  });
  const next: Song = { ...song, length: song.length - 1, tracks };
  const barFx = removeSongBarFx(song.barFx, bar);
  if (barFx) next.barFx = barFx;
  else delete next.barFx;
  const sections = sectionsWithoutBar(song.sections, bar);
  if (sections) next.sections = sections;
  else delete next.sections;
  return next;
}

/* ---------- instruments ---------- */

/** Adds an instrument with one idea, repeated in every bar so it is heard wherever the song is playing.
    `sound` starts it on a built-in or saved sound instead of its first one (Add an instrument, docs/redesign/12). */
export function addTrack(song: Song, type: string, rng: Rng = Math.random, sound?: string): Song {
  const def = instrument(type);
  const track = newTrack(def);
  const pattern = genPattern(def, harmonyOf(song), { rng, feel: styleOf(song.style)?.feel, steps: song.stepsPerBar, stepsPerBar: song.stepsPerBar, beats: beatsOf(song), rows: rowsFor(def, track) });
  for (let bar = 0; bar < song.length; bar++) track.blocks.push(newBlock(bar, pattern));
  const added = { ...song, tracks: [...song.tracks, track] };
  return sound ? setSound(added, track.id, sound) : added;
}

/* ---------- drum rows (docs/redesign/12, DEC-025) ---------- */

/** The drum rows a track shows, top first: its own choice, or the classic five when it has none. */
export function shownRows(def: DrumInstrument, track: Pick<Track, 'rows'>): DrumRow[] {
  if (!track.rows) return def.rows;
  const chosen = new Set(track.rows);
  return kitOf(def).filter((r) => chosen.has(r.id));
}

/** The sound editor's sections for this track: a drum's section only while its row is shown. */
export function shownSections(def: InstrumentDef, track: Pick<Track, 'rows'>): InstrumentDef['sections'] {
  if (def.kind !== 'drum') return def.sections;
  const shown = new Set(shownRows(def, track).map((r) => r.id));
  return def.sections.filter((s) => !s.rows || s.rows.some((id) => shown.has(id)));
}

/** Shows or takes away one drum row on a drum instrument. Taking a row away also takes its hits
    in every block; the last row cannot be taken away. Back at the classic five, the field is left out. */
export function setDrumRow(song: Song, trackId: string, rowId: string, on: boolean): Song {
  const t = trackById(song, trackId);
  if (!t) return song;
  const def = instrument(t.type);
  if (def.kind !== 'drum' || !kitOf(def).some((r) => r.id === rowId)) return song;
  const now = shownRows(def, t).map((r) => r.id);
  if (now.includes(rowId) === on || (!on && now.length <= 1)) return song;
  const want = new Set(on ? [...now, rowId] : now.filter((id) => id !== rowId));
  const ids = kitOf(def).filter((r) => want.has(r.id)).map((r) => r.id);
  const classic = def.rows.map((r) => r.id);
  return withTrack(song, trackId, (x) => {
    const next: Track = { ...x };
    if (ids.join() === classic.join()) delete next.rows;
    else next.rows = ids;
    if (!on) {
      next.blocks = x.blocks.map((b) => {
        if (!isDrumPattern(b.pattern) || !(rowId in b.pattern)) return b;
        const { [rowId]: _gone, ...rest } = b.pattern;
        return { ...b, pattern: rest };
      });
    }
    return next;
  });
}

export function removeTrack(song: Song, trackId: string): Song {
  if (song.tracks.length <= 1 || !trackById(song, trackId)) return song;
  return { ...song, tracks: song.tracks.filter((t) => t.id !== trackId) };
}

/** Switches to a built-in or saved sound by name. */
export function setSound(song: Song, trackId: string, name: string): Song {
  const t = trackById(song, trackId);
  if (!t) return song;
  const def = instrument(t.type);
  const saved = (song.mySounds[t.type] ?? []).find((m) => m.name === name);
  const sound = def.presets[name] ? presetSound(def, name) : saved ? { ...saved.params } : null;
  if (!sound) return song;
  return withTrack(song, trackId, (x) => ({ ...x, soundName: name, from: name, sound }));
}

/** The settings of the sound this track started from (see `Track.from`), if it still exists. */
export function homeSound(song: Song, track: Track): SoundSettings | undefined {
  const name = track.from ?? track.soundName;
  if (!name) return undefined;
  const def = instrument(track.type);
  if (def.presets[name]) return presetSound(def, name);
  return (song.mySounds[track.type] ?? []).find((m) => m.name === name)?.params;
}

/** Changes one setting of a sound. The sound no longer counts as the named preset. */
export function setSoundParam(song: Song, trackId: string, key: string, value: number | string): Song {
  // Settings are kept to three decimals, so saving and sharing write them exactly (docs/redesign/07, "Values on a grid").
  const v = typeof value === 'number' ? milli(value) : value;
  return withTrack(song, trackId, (x) => ({ ...x, soundName: null, sound: { ...x.sound, [key]: v } as Track['sound'] }));
}

/** Changes several settings of a sound at once (Punch, a wave with its harmonics). `undefined` removes a setting, so it goes back to its default. */
export function setSoundPatch(song: Song, trackId: string, patch: Partial<SoundSettings>): Song {
  const t = trackById(song, trackId);
  if (!t) return song;
  const sound: SoundSettings = { ...t.sound };
  let changed = false;
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) {
      if (k in sound) { delete sound[k]; changed = true; }
    } else if (JSON.stringify(sound[k]) !== JSON.stringify(v)) {
      sound[k] = Array.isArray(v) ? v.map((n) => (typeof n === 'number' ? milli(n) : n)) : typeof v === 'number' ? milli(v) : v;
      changed = true;
    }
  }
  return changed ? withTrack(song, trackId, (x) => ({ ...x, soundName: null, sound })) : song;
}

/** Keeps the instrument's current sound under a name, so it can be chosen again later. Same name = replaced. */
export function saveMySound(song: Song, trackId: string, name: string): Song {
  const t = trackById(song, trackId);
  const clean = name.trim().slice(0, 24);
  if (!t || !clean || instrument(t.type).presets[clean]) return song;
  const list = (song.mySounds[t.type] ?? []).filter((m) => m.name !== clean);
  const mySounds = { ...song.mySounds, [t.type]: [...list, { name: clean, params: { ...t.sound } }] };
  return withTrack({ ...song, mySounds }, trackId, (x) => ({ ...x, soundName: clean, from: clean }));
}

export function deleteMySound(song: Song, type: string, name: string): Song {
  const list = song.mySounds[type] ?? [];
  if (!list.some((m) => m.name === name)) return song;
  const mySounds = { ...song.mySounds, [type]: list.filter((m) => m.name !== name) };
  const tracks = song.tracks.map((t) => (t.type === type && t.soundName === name ? { ...t, soundName: null } : t));
  return { ...song, mySounds, tracks };
}

/** Loudness of the whole song, in dB. */
const dbValue = (db: number): number => tenth(Math.max(MIN_DB, Math.min(MAX_DB, db)));

/** The song's name. Empty means "Untitled song". */
export function setTitle(song: Song, title: string): Song {
  const t = title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE);
  if ((song.title ?? '') === t) return song;
  if (!t) {
    const { title: _gone, ...rest } = song;
    return rest;
  }
  return { ...song, title: t };
}

export function setMaster(song: Song, db: number): Song {
  const v = dbValue(db);
  return (song.master ?? 0) === v ? song : { ...song, master: v };
}

export function setVolume(song: Song, trackId: string, db: number): Song {
  const v = dbValue(db);
  return withTrack(song, trackId, (x) => (x.vol === v ? x : { ...x, vol: v }));
}

export function setMute(song: Song, trackId: string, mute: boolean): Song {
  return withTrack(song, trackId, (x) => (x.mute === mute ? x : { ...x, mute }));
}

export function setSolo(song: Song, trackId: string, solo: boolean): Song {
  return withTrack(song, trackId, (x) => (x.solo === solo ? x : { ...x, solo }));
}

/* ---------- whole song ---------- */

export function setTempo(song: Song, bpm: number): Song {
  const v = Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(bpm)));
  return v === song.bpm ? song : { ...song, bpm: v };
}

export function setSwing(song: Song, swing: number): Song {
  const v = milli(Math.max(0, Math.min(MAX_SWING, swing)));
  return v === song.swing ? song : { ...song, swing: v };
}

export function setKey(song: Song, key: number): Song {
  const v = ((Math.round(key) % 12) + 12) % 12;
  return v === song.key ? song : { ...song, key: v };
}

export function setScale(song: Song, scale: ScaleId): Song {
  return scale === song.scale ? song : { ...song, scale };
}

export function setProgression(song: Song, prog: number[]): Song {
  const ok = prog.length === beatsOf(song) && prog.every((d) => d >= 0 && d < 7 && d === Math.floor(d));
  return ok ? { ...song, prog: prog.slice() } : song;
}

export function setGuide(song: Song, guide: boolean): Song {
  return guide === song.guide ? song : { ...song, guide };
}

/** Changes how finely a bar is divided for blocks that have not chosen their own. Every note moves to the nearest new step. */
export function setGrid(song: Song, stepsPerBar: number): Song {
  if (stepsPerBar === song.stepsPerBar || !isGridFor(meterOf(song), stepsPerBar)) return song;
  const tracks = song.tracks.map((t) => ({
    ...t,
    blocks: t.blocks.map((b) =>
      b.grid === undefined ? withFx({ ...b, pattern: remapPattern(b.pattern, song.stepsPerBar, stepsPerBar) }, remapFx(b.fx, song.stepsPerBar, stepsPerBar)) : b,
    ),
  }));
  return { ...song, stepsPerBar, tracks };
}
