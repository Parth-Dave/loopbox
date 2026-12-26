import { choiceIndex, crushLevels, muffleHz } from '../audio/effects/sound';
import { instrument, kitOf } from '../audio/instruments';
import { expo } from '../audio/instruments/params';
import { playShape } from '../audio/instruments/shaping';
import { notesOf } from '../notes';
import { isDrumPattern } from '../patterns';
import { gridOf } from '../song/actions';
import { effectsAt, type Heard } from '../song/effects';
import { meterOf, quartersPerBar } from '../song/meter';
import type { Block, EffectUse, Song, Track } from '../song/types';
import { rowNotes } from '../theory';
import type { Program, ProgramLine, ProgramLoop, Target } from './types';

const num = (x: number) => Number(x.toFixed(6));
const externalDrums: Record<string, string> = {
  kick: 'bd', snare: 'sd', clap: 'cp', hat: 'hh', ohat: 'oh', rim: 'rim',
  tomlo: 'lt', tommid: 'mt', tomhi: 'ht', ride: 'rd', shaker: 'sh', crash: 'cr',
};

/** Native Strudel sounds for instruments the Loopbox pack normally supplies. */
const externalSounds: Record<string, string> = {
  piano: 'gm_piano',
  guitar: 'gm_acoustic_guitar_steel',
};

/** Effect suffixes written on a track line, in a stable order. */
const EFFECT_ORDER = ['muffle', 'thin', 'crush', 'drive', 'hall', 'echo', 'pan'] as const;

/**
 * One steady sound effect as a Strudel control suffix. Values match the numbers in
 * core/audio/effects/sound.ts where possible; `crush` and `distort` are close approximations:
 * - superdough's crush is a log2 bit-depth control (x = 2 ** (crush - 1)), so log2(crushLevels)
 *   gives the same quantizer scale as platform/strudel/audio/effects.ts.
 * - superdough's distort uses shape = exp(old) - 1; ln(1 + 12 * amount) gives the same gain
 *   (1 + 12 * amount) as Loopbox's drive, though the saturation curve is scurve rather than tanh.
 */
function effectChain(use: EffectUse): string | null {
  switch (use.type) {
    case 'muffle':
      return '.lpf(' + num(muffleHz(use.amount)) + ')';
    case 'thin':
      return '.hpf(' + num(expo(35, 1100, use.amount)) + ')';
    case 'crush':
      return '.crush(' + num(Math.log2(crushLevels(use.amount))) + ')';
    case 'drive':
      return '.distort(' + num(Math.log1p(12 * use.amount)) + ')';
    case 'hall':
      return '.room(' + num(use.amount) + ')';
    case 'echo':
      return '.delay(' + num(use.amount) + ')';
    case 'pan': {
      const direction = choiceIndex(use.extra ?? 0.5, 3);
      // Sway moves across the beat, so no single steady pan value represents it.
      if (direction === 2) return null;
      return '.pan(' + num(0.5 + (direction === 1 ? 0.5 : -0.5) * use.amount) + ')';
    }
    default:
      return null;
  }
}

/** Is this heard effect backed by a whole-song or whole-track placement (not a bar run or block override)? */
function wholeSpan(song: Song, track: Track, heard: Heard): boolean {
  const use = heard.use;
  if (heard.level === 'song') return (song.fx ?? []).some((f) => f.id === use.id && f.type === use.type);
  if (heard.level === 'track') {
    return (track.fx ?? []).some((f) => f.id === use.id && f.type === use.type && f.bar === undefined);
  }
  return false;
}

/** Sound effects heard the same, unmasked, on every bar of the song from a whole-song or whole-track placement. */
function steadyEffects(song: Song, track: Track): EffectUse[] {
  if (song.length <= 0) return [];
  const first = effectsAt(song, track, 0, 0);
  const out: EffectUse[] = [];
  for (const type of EFFECT_ORDER) {
    const heard = first.get(type);
    if (!heard) continue;
    const use = heard.use;
    if (use.move || !(heard.from === 0 && heard.to === song.length) || !wholeSpan(song, track, heard)) continue;
    let steady = true;
    for (let bar = 1; bar < song.length; bar++) {
      const h = effectsAt(song, track, bar, 0).get(type);
      if (
        !h || h.use.amount !== use.amount || h.use.extra !== use.extra || h.use.move !== use.move ||
        !(h.level === 'song' || h.level === 'track') || h.from !== 0 || h.to !== song.length ||
        !wholeSpan(song, track, h)
      ) {
        steady = false;
        break;
      }
    }
    if (steady) out.push(use);
  }
  return out;
}

/**
 * Swing as .swingBy(amount, subdivision). Loopbox shifts the offbeat step of each pair by
 * song.swing times one step (Schedule.step); Strudel's swingBy(amount, n) delays the second
 * half of each 1/n slice by amount / (2n). Choosing n = grid / (2 * pair) makes the delay
 * match song.swing * pair / grid for blocks on the song's grid. Mixed grids and typed code
 * blocks are approximations because the line carries one swing call for the whole track.
 */
function swingChain(song: Song): string {
  if (!(song.swing > 0) || !Number.isFinite(song.swing)) return '';
  const grid = song.stepsPerBar;
  const quarters = quartersPerBar(meterOf(song));
  if (!(grid > 0) || !(quarters > 0)) return '';
  const divisions = grid / quarters;
  const pair = divisions === 8 ? 2 : divisions === 4 || divisions === 2 ? 1 : 0;
  if (!pair) return '';
  const subdivisions = Math.round(grid / (2 * pair));
  if (!(subdivisions >= 1)) return '';
  return '.swingBy(' + num(Math.min(1, song.swing)) + ', ' + subdivisions + ')';
}

/** Native Strudel sound name for an instrument when exporting without the Loopbox pack. */
function externalSound(track: Track): string {
  const fixed = externalSounds[track.type];
  if (fixed) return fixed;
  const wave = track.sound.wave === 'bell' ? 'sine' : track.sound.wave === 'custom' ? 'triangle' : track.sound.wave;
  return wave ?? (track.type === 'bass' ? 'sine' : 'sawtooth');
}

/** One lane's mini-notation cells grouped by gate (explicitly held notes use @n at gate 1; unheld notes share the instrument gate). */
function laneCells(lane: number[], token: string, steps: number, drums: boolean, clip: number): Map<number, string> {
  const groups = new Map<number, string[]>();
  for (const { step, length } of notesOf(lane)) {
    const gate = drums || length !== undefined ? 1 : clip;
    let cells = groups.get(gate);
    if (!cells) groups.set(gate, (cells = Array(steps).fill('~')));
    cells[step] = length && length > 1 ? token + '@' + length : token;
    if (length) cells.fill('', step + 1, step + length);
  }
  return new Map([...groups].map(([gate, cells]) => [gate, cells.filter(Boolean).join(' ')]));
}

export function writeBlock(song: Song, track: Track, block: Block, target: Target = 'loopbox'): string {
  if (block.code !== undefined) return block.code;
  const def = instrument(track.type);
  const grid = gridOf(song, block);
  const steps = grid * block.bars;
  // Lanes that share a gate combine as comma-separated mini-notation lanes inside one s("...") or
  // note("...") call — idiomatic Strudel (`s("bd ~ sd ~, hh hh hh hh")`) instead of stack(s(...), s(...)).
  const byGate = new Map<number, string[]>();
  const addLane = (lane: number[], token: string, drums: boolean, gateScale: number): void => {
    for (const [gate, text] of laneCells(lane, token, steps, drums, gateScale)) {
      let list = byGate.get(gate);
      if (!list) byGate.set(gate, (list = []));
      list.push(text);
    }
  };
  const p = block.pattern;
  if (def.kind === 'drum' && isDrumPattern(p)) {
    for (const { id } of kitOf(def)) {
      if (p[id]) addLane(p[id]!, target === 'loopbox' ? id : externalDrums[id]!, true, 1);
    }
  } else if (def.kind === 'notes' && !isDrumPattern(p)) {
    const notes = rowNotes(def.base, song.key, song.scale, p.length);
    const quarters = quartersPerBar(meterOf(song));
    const gate = 4 / parseInt(def.gate) * playShape(def, track.sound).gate;
    p.forEach((lane, row) => addLane(lane, String(notes[row]), false, gate * grid / quarters));
  }
  if (byGate.size === 0) return 'silence';
  const voices: string[] = [];
  for (const [gate, lanes] of byGate) {
    const call = (def.kind === 'drum' ? 's("' : 'note("') + lanes.join(', ') + '")';
    voices.push(def.kind === 'drum' ? call : call + '.clip(' + num(gate) + ')');
  }
  const body = voices.length === 1 ? voices[0]! : 'stack(' + voices.join(', ') + ')';
  return block.bars > 1 ? body + '.slow(' + block.bars + ')' : body;
}

export function writeSong(song: Song, options: { target?: Target } = {}): Program {
  const target = options.target ?? 'loopbox';
  const cpm = song.bpm / quartersPerBar(meterOf(song));
  let text = 'setcpm(' + num(cpm) + ')\n\n';
  const loops: ProgramLoop[] = [];
  const lines: ProgramLine[] = [];
  const solo = song.tracks.some((t) => t.solo);
  for (const [index, t] of song.tracks.entries()) {
    const sections: string[] = [];
    let cursor = 0;
    for (const block of t.blocks) {
      if (block.start > cursor) sections.push('[' + (block.start - cursor) + ', silence]');
      const code = writeBlock(song, t, block, target);
      const name = t.type + (index + 1) + '_' + (block.start + 1);
      text += 'const ' + name + ' = ';
      loops.push({ name, code, at: text.length, trackId: t.id, blockIds: [block.id], own: block.code !== undefined });
      text += code + '\n';
      sections.push('[' + block.bars + ', ' + (block.on ? name : 'silence') + ']');
      cursor = block.start + block.bars;
    }
    if (cursor < song.length) sections.push('[' + (song.length - cursor) + ', silence]');
    const muted = solo ? !t.solo : t.mute;
    const orbit = index + 1;
    const sound = target === 'loopbox' ? 'loopbox_' + t.type : externalSound(t);
    const suffix = t.type === 'drums' ? (target === 'loopbox' ? '.bank("loopbox")' : '') : '.s("' + sound + '")';
    const effects = steadyEffects(song, t).map(effectChain).filter((x): x is string => x !== null).join('');
    const swing = swingChain(song);
    const code = 'arrange(' + sections.join(', ') + ')' + suffix + effects + swing;
    text += (muted ? '_$' : '$') + ': ';
    lines.push({ trackId: t.id, orbit, code, at: text.length, volume: t.vol, muted });
    text += code + '.orbit(' + orbit + ').postgain(' + num(t.vol <= -36 ? 0 : 10 ** (t.vol / 20)) + ')\n\n';
  }
  return { cpm, bars: song.length, loops, lines, text };
}
