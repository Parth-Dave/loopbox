import { instrument, kitOf } from '../audio/instruments';
import { playShape } from '../audio/instruments/shaping';
import { notesOf } from '../notes';
import { isDrumPattern } from '../patterns';
import { gridOf } from '../song/actions';
import { meterOf, quartersPerBar } from '../song/meter';
import type { Block, Song, Track } from '../song/types';
import { rowNotes } from '../theory';
import type { Program, ProgramLine, ProgramLoop, Target } from './types';

const num = (x: number) => Number(x.toFixed(6));
const externalDrums: Record<string, string> = {
  kick: 'bd', snare: 'sd', clap: 'cp', hat: 'hh', ohat: 'oh', rim: 'rim',
  tomlo: 'lt', tommid: 'mt', tomhi: 'ht', ride: 'rd', shaker: 'sh', crash: 'cr',
};

/** A lane is written separately so overlapping gates and simultaneous notes survive. */
function laneCode(lane: number[], token: string, steps: number, drums: boolean, clip: number): string[] {
  const groups = new Map<number, string[]>();
  for (const { step, length } of notesOf(lane)) {
    const gate = drums || length !== undefined ? 1 : clip;
    let cells = groups.get(gate);
    if (!cells) groups.set(gate, cells = Array(steps).fill('~'));
    cells[step] = length && length > 1 ? token + '@' + length : token;
    if (length) cells.fill('', step + 1, step + length);
  }
  return [...groups].map(([gate, cells]) => {
    const body = cells.filter(Boolean).join(' ');
    return (drums ? 's' : 'note') + '("' + body + '")' + (drums ? '' : '.clip(' + num(gate) + ')');
  });
}

export function writeBlock(song: Song, track: Track, block: Block, target: Target = 'loopbox'): string {
  if (block.code !== undefined) return block.code;
  const def = instrument(track.type);
  const grid = gridOf(song, block);
  const steps = grid * block.bars;
  const voices: string[] = [];
  const p = block.pattern;
  if (def.kind === 'drum' && isDrumPattern(p)) {
    for (const { id } of kitOf(def)) {
      if (p[id]) voices.push(...laneCode(p[id]!, target === 'loopbox' ? id : externalDrums[id]!, steps, true, 1));
    }
  } else if (def.kind === 'notes' && !isDrumPattern(p)) {
    const notes = rowNotes(def.base, song.key, song.scale, p.length);
    const quarters = quartersPerBar(meterOf(song));
    const gate = 4 / parseInt(def.gate) * playShape(def, track.sound).gate;
    p.forEach((lane, row) => voices.push(...laneCode(lane, String(notes[row]), steps, false, gate * grid / quarters)));
  }
  if (!voices.length) return 'silence';
  const body = voices.length === 1 ? voices[0]! : 'stack(\n  ' + voices.join(',\n  ') + '\n)';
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
    const wave = t.sound.wave === 'bell' ? 'sine' : t.sound.wave === 'custom' ? 'triangle' : t.sound.wave;
    const sound = target === 'loopbox' ? 'loopbox_' + t.type : wave ?? 'triangle';
    const suffix = t.type === 'drums' ? (target === 'loopbox' ? '.bank("loopbox")' : '') : '.s("' + sound + '")';
    const code = 'arrange(' + sections.join(', ') + ')' + suffix;
    text += (muted ? '_$' : '$') + ': ';
    lines.push({ trackId: t.id, orbit, code, at: text.length, volume: t.vol, muted });
    text += code + '.orbit(' + orbit + ').postgain(' + num(t.vol <= -36 ? 0 : 10 ** (t.vol / 20)) + ')\n\n';
  }
  return { cpm, bars: song.length, loops, lines, text };
}
