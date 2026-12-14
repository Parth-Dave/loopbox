import { instrument } from '../audio/instruments';
import type { DrumInstrument, NoteInstrument } from '../audio/instruments/types';
import { toLane, type Note } from '../notes';
import { genPattern, groovePattern, type DrumPattern, type NotePattern, type Rng } from '../patterns';
import { chordForStep, mod12, ROWS, rowNotes, type Harmony } from '../theory';
import {
  addEmptyBlock, addTrack, clearBlock, defaultSong, harmonyOf, setBlockLength, setBlockPattern, setStep, setVolume, shownRows,
} from './actions';
import { addEffect, setEffect, type FxTarget } from './effects';
import { fxId } from './fxlist';
import type { DrumHits, Energy, PhraseNote, StyleDrums, StylePart, StyleStarter } from './style-catalog';
import type { Song, Track } from './types';

function random(seed: number): Rng {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** Original, deterministic starters. Each part is a normal editable block in the song,
    four bars at most, written from the style's phrases and drum groove. */
export function startFromStyle(style: StyleStarter): Song {
  let song = {
    ...defaultSong(), style: style.id, bpm: style.bpm, swing: style.swing, key: style.key, scale: style.scale,
    prog: [...style.progression], tracks: [], title: style.name,
  } as Song;
  for (const part of style.parts) {
    song = addTrack(song, part.instrument, random(91), part.sound);
    const track = song.tracks.at(-1)!;
    song = setVolume(clearBlock(song, track.id, 0), track.id, part.volume);
  }
  let start = 0;
  song.sections = style.sections.map(([name, bars]) => {
    const section = { name, bars, start };
    start += bars;
    return section;
  });
  song.length = start;
  const grid = song.stepsPerBar;
  const harmony = harmonyOf(song);
  for (const [i, part] of style.parts.entries()) {
    const track = song.tracks[i]!;
    const def = instrument(track.type);
    for (const index of part.sections) {
      const { start, bars } = song.sections![index]!;
      const energy = style.sections[index]![2];
      const blocks = Math.ceil(bars / 4);
      for (let b = 0; b < blocks; b++) {
        const count = Math.min(4, bars - b * 4);
        song = addEmptyBlock(song, track.id, start + b * 4);
        const block = song.tracks[i]!.blocks.at(-1)!;
        song = setBlockLength(song, track.id, block.id, count);
        const last = b === blocks - 1;
        // A build ends on a beat of silence, so the drop lands.
        const until = energy === 'build' && last ? count * grid - grid / 4 : count * grid;
        const pattern = def.kind === 'drum'
          ? drumBlock(def, style.drums, energy, { bars: count, grid, until, rows: shownRows(def, track).map((row) => row.id), crash: b === 0 && (energy === 'mid' || energy === 'high'), fill: last })
          : noteBlock(def, harmony, phraseFor(part, energy, b), count, grid, until)
            ?? genPattern(def, harmony, { steps: count * grid, stepsPerBar: grid, beats: song.prog.length, feel: style.feel, rng: random(31 + i * 101 + index * 97 + b * 29) });
        song = setBlockPattern(song, track.id, block.id, pattern);
      }
    }
  }
  return styleEffects(song, style.id);
}

/** The loudest sections play the high phrase; the second four bars of a section answer the first. */
function phraseFor(part: StylePart, energy: Energy, block: number): readonly PhraseNote[] | undefined {
  if (energy === 'high' && part.high) return part.high;
  return block % 2 === 1 && part.answer ? part.answer : part.phrase;
}

/** A written phrase on this grid, silent from step `until`. A chords part plays the chord's notes at each time. */
function noteBlock(def: NoteInstrument, harmony: Harmony, notes: readonly PhraseNote[] | undefined, bars: number, grid: number, until: number): NotePattern | undefined {
  if (!notes) return;
  const steps = bars * grid;
  const scale = rowNotes(def.base, harmony.key, harmony.scale);
  const lanes = scale.map((): Note[] => []);
  const at = (sixteenths: number): number => Math.round((sixteenths * grid) / 16);
  for (const [row, start, length] of notes) {
    const step = at(start);
    if (step >= until) continue;
    const note = { step, length: length === undefined ? undefined : Math.max(1, Math.min(until, at(start + length)) - step) };
    if (def.idea !== 'chords') {
      lanes[row]?.push(note);
      continue;
    }
    const chord = chordForStep(step, harmony, grid).pcs;
    scale.forEach((pitch, r) => {
      if (r < ROWS - 1 && chord.includes(mod12(pitch))) lanes[r]!.push(note);
    });
  }
  return lanes.map((lane) => toLane(lane, steps));
}

/** The hits of one bar: quiet rows only in a low section, the lift in a high one, the fill in a
    section's last bar, and a crash where a section lands. A build keeps its quiet rows for two bars,
    then only the snare rolls, faster bar by bar. */
function drumBar(drums: StyleDrums, energy: Energy, bar: number, fill: boolean, crash: boolean): DrumHits {
  const quiet = energy === 'low' || (energy === 'build' && bar < 2);
  const hits: Record<string, readonly number[]> = energy === 'build' && !quiet
    ? {}
    : quiet ? Object.fromEntries(drums.quiet.map((row) => [row, drums.groove[row] ?? []])) : { ...drums.groove };
  if (energy === 'high') Object.assign(hits, drums.lift);
  if (energy === 'build') {
    const every = [4, 2, 1, 1][Math.min(bar, 3)]!;
    hits.snare = Array.from({ length: 16 / every }, (_, i) => i * every);
  } else if (fill) Object.assign(hits, drums.fill);
  if (crash && bar === 0) hits.crash = [0];
  return hits;
}

function drumBlock(def: DrumInstrument, drums: StyleDrums, energy: Energy, o: { bars: number; grid: number; until: number; rows: readonly string[]; crash: boolean; fill: boolean }): DrumPattern {
  const out: Record<string, number[]> = {};
  for (let bar = 0; bar < o.bars; bar++) {
    const hits = drumBar(drums, energy, bar, o.fill && bar === o.bars - 1, o.crash);
    const one = groovePattern(def, hits as Record<string, number[]>, { steps: o.grid, stepsPerBar: o.grid, rows: o.rows });
    for (const [row, lane] of Object.entries(one)) {
      out[row] ??= new Array<number>(o.bars * o.grid).fill(0);
      out[row].splice(bar * o.grid, o.grid, ...lane.map((cell, step) => (bar * o.grid + step < o.until ? cell : 0)));
    }
  }
  return out;
}

/** The step of the last note to start in a note block. */
function lastNote(pattern: NotePattern): number {
  let last = -1;
  for (const lane of pattern) lane.forEach((cell, step) => { if ((cell === 1 || cell === 3) && step > last) last = step; });
  return last;
}

function styleEffects(song: Song, id: string): Song {
  const type = (name: string): Track => song.tracks.find((t) => t.type === name)!;
  const track = (name: string): FxTarget => ({ level: 'track', trackId: type(name).id });
  const whole: FxTarget = { level: 'song' };
  const on = (target: FxTarget, name: string, amount?: number, extra?: number): void => {
    const id = fxId();
    song = addEffect(song, target, name, id);
    if (amount !== undefined || extra !== undefined) song = setEffect(song, id, { amount, extra });
  };
  if (id === 'house') {
    on(track('pad'), 'echo', 0.38);
    on(track('pad'), 'pump', 0.4, 1);
  }
  if (id === 'techno') {
    on(track('bass'), 'drive', 0.35);
    on(track('pad'), 'echo', 0.5, 0.5);
    on({ level: 'songBar', bar: 8, to: 12 }, 'sweep');
    on({ level: 'songBar', bar: 10, to: 12 }, 'rise');
  }
  if (id === 'edm') {
    on({ level: 'songBar', bar: 4, to: 8 }, 'sweep');
    on({ level: 'songBar', bar: 4, to: 8 }, 'rise');
    on(track('pad'), 'pump', 0.5, 1);
    on(track('lead'), 'pump', 0.35, 1);
    // The last beats of the snare roll play twice as fast, up to the silence.
    const drums = type('drums');
    const build = drums.blocks.find((b) => b.start === 4)!;
    const beat = song.stepsPerBar / 4;
    for (let step = 3 * song.stepsPerBar + 2 * beat; step < 3 * song.stepsPerBar + 3 * beat; step++) {
      song = addEffect(song, { level: 'step', trackId: drums.id, blockId: build.id, step }, 'roll');
    }
  }
  if (id === 'synthwave') {
    on(track('lead'), 'echo', 0.62, 0.7);
    on(track('drums'), 'hall', 0.38, 0);
    on(track('pad'), 'spread', 0.6);
  }
  if (id === '8-bit-adventure') {
    on(whole, 'crush', 0.34);
    const lead = type('lead');
    for (const block of lead.blocks) {
      const step = lastNote(block.pattern as NotePattern);
      if (step >= 0) song = addEffect(song, { level: 'step', trackId: lead.id, blockId: block.id, step }, 'roll');
    }
  }
  if (id === 'lo-fi') {
    on(whole, 'muffle', 0.4);
    on(whole, 'dust', 0.45);
    on(track('lead'), 'echo', 0.4);
  }
  if (id === 'trap') {
    on(track('lead'), 'echo', 0.36);
    const drums = type('drums');
    for (const block of drums.blocks) {
      for (let step = song.stepsPerBar + 14; step < block.bars * song.stepsPerBar; step += 2 * song.stepsPerBar) {
        song = addEffect(song, { level: 'step', trackId: drums.id, blockId: block.id, step }, 'roll');
      }
    }
  }
  return song;
}
