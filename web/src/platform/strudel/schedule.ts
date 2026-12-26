/* One musical clock for the Studio, Learn and WAV. Query a whole Strudel cycle once,
   then hand its onsets to Web Audio, preserving subdivisions smaller than the editor grid. */
import { gridOf, blockAt } from '../../core/song/actions';
import { effectsAt, type Heard } from '../../core/song/effects';
import { meterOf, quartersPerBar } from '../../core/song/meter';
import type { Song, Block, Track } from '../../core/song/types';
import { writeBlock } from '../../core/strudel';
import { movingUse } from '../../core/strudel/motion';
import { allEffects, everyBars } from '../../core/audio/effects/registry';
import { instrument } from '../../core/audio/instruments';
import { Sequencer, type StepEvent } from '../../core/audio/sequencer';
import { barSeconds } from '../../core/audio/render';
import { hits, midi, readPattern, type Hit, type StrudelPattern, type Value } from './code';
import { tapeLag } from './pack/move';
import type { StrudelAudio } from './audio';

const noteFx = allEffects().filter((e) => e.note);
const drum = new Map(Object.entries({ bd: 'kick', sd: 'snare', hh: 'hat', cp: 'clap', oh: 'ohat' }));

interface TapeStop {
  amount: number;
  span: number;
  last: number;
  /** Bars of wall time after the stretch start when the music at `y` bars is heard. */
  atWall(y: number): number;
}

/** The same tape curve as the pack's `.tapestop(amount, 0, 1, span)`: music time slows into wall time. */
function tapeStop(heard: Heard): TapeStop | null {
  const amount = Math.min(1, Math.max(0, Number(heard.use.amount)));
  const span = heard.to - heard.from;
  if (!(amount > 0) || !(span > 0) || !Number.isFinite(span)) return null;
  const played = (x: number): number => x - span * amount * tapeLag(x / span);
  const last = played(span);
  if (!(last > 1e-9) || !Number.isFinite(last)) return null;
  const atWall = (y: number): number => {
    if (y <= 0) return 0;
    if (y >= last) return span;
    let lo = 0;
    let hi = span;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (played(mid) < y) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  return { amount, span, last, atWall };
}

export function gateTime(gate: string | undefined, bpm: number): number {
  const spb = 60 / bpm;
  const m = /^(\d+)(n|t)(\.)?$/.exec(gate ?? '8n');
  if (!m) return spb / 2;
  const beats = (4 / Number(m[1])) * (m[2] === 't' ? 2 / 3 : 1) * (m[3] ? 1.5 : 1);
  return beats * spb;
}

function controlsAt(song: Song, t: Track, block: Block, at: number) {
  const step = Math.floor((at - block.start) * gridOf(song, block) + 1e-7);
  const heard = effectsAt(song, t, Math.floor(at), step);
  for (const [k, h] of heard) {
    if (h.use.move) heard.set(k, { ...h, use: movingUse(h.use, at - h.from) });
  }
  return heard;
}

/** Pattern-level chance is safe before slicing; bar-level fills and reversal run on one bar's hits
    in shapeBar so multi-bar blocks are never squeezed into a single bar. */
function transform(pattern: StrudelPattern, fx: Map<string, Heard>): StrudelPattern {
  const chance = fx.get('chance')?.use.amount;
  if (chance) pattern = pattern.degradeBy(chance);
  return pattern;
}

function shapeBar(events: Hit[], fx: Map<string, Heard>, bar: number, start: number): Hit[] {
  let out = events;
  const every = fx.get('every');
  if (every && (bar - every.from + 1) % everyBars(every.use.amount) === 0) {
    // Double the current bar's own rhythm (as fast(2) does on a one-bar pattern): play this bar's
    // hits in each half of the bar. Never pulls hits from neighbouring bars of a multi-bar block.
    out = out.flatMap((h) => {
      const b = (h.begin - start) / 2;
      const span = (h.end - h.begin) / 2;
      return [b, b + 0.5].map((at) => ({ ...h, begin: start + at, end: start + Math.min(1, at + span) }));
    }).filter((h) => h.begin < start + 1 - 1e-9);
  }
  if (fx.get('backwards')?.use.amount) {
    out = out.map((h) => ({ ...h, begin: start + (start + 1 - h.end), end: start + (start + 1 - h.begin) }))
      .filter((h) => h.begin >= start - 1e-9);
  }
  return [...out].sort((a, b) => a.begin - b.begin);
}

interface Part {
  block: Block;
  hits: Hit[];
  start: number;
}

/** Group notes with the same gate for guitar strums, bass articulation and chord effects. */
function together(events: Hit[]): Hit[] {
  const chords = new Map<string, Hit>();
  for (const e of events) {
    const v = e.value;
    if (v.note === undefined || !Number.isFinite(midi(v.note))) continue;
    const key = [e.begin, e.end, v.s, v.clip].join('/');
    const chord = chords.get(key);
    if (chord) (chord.value.note as number[]).push(midi(v.note));
    else chords.set(key, { ...e, value: { ...v, note: [midi(v.note)] } });
  }
  return [...chords.values(), ...events.filter((e) => e.value.note === undefined)].sort((a,b) => a.begin - b.begin);
}

export class Schedule {
  readonly clock = new Sequencer();
  private patterns = new Map<string, StrudelPattern | null>();
  private parts = new Map<string, Part>();
  private current?: Song;
  private kickBeat: number | null = null;
  private prevBar = -1;
  private bass = new Map<string, { next: number; pitch: number }>();
  private activeNoise = new Map<string, { handle: { stop(at?: number): void }; to: number }>();

  constructor(private audio: StrudelAudio) {}

  reset(from: number): void {
    this.clock.reset(from);
    this.prevBar = -1;
    this.parts.clear();
    this.bass.clear();
    this.kickBeat = null;
    this.stopNoise();
  }

  private stopNoise(keep?: Set<string>): void {
    for (const [id, active] of this.activeNoise) {
      if (keep && keep.has(id)) continue;
      active.handle.stop();
      this.activeNoise.delete(id);
    }
  }

  private part(song: Song, t: Track, b: Block, bar: number): Part {
    const saved = this.parts.get(t.id);
    if (saved?.block === b) return saved;
    const code = writeBlock(song, t, b);
    if (!this.patterns.has(code)) {
      if (this.patterns.size >= 256) this.patterns.delete(this.patterns.keys().next().value!);
      const parsed = readPattern(code);
      this.patterns.set(code, 'pattern' in parsed ? parsed.pattern : null);
    }
    const pattern = this.patterns.get(code);
    // One pattern cycle is one bar of the block: local to the block so starting mid-song,
    // looping or jumping to the block always plays the same cycle of the block.
    const start = bar - b.start;
    const fx = controlsAt(song, t, b, bar);
    const part: Part = { block: b, hits: [], start };
    if (pattern) {
      try {
        const events = hits(transform(pattern, fx), start, start + 1);
        const shaped = shapeBar(events, fx, bar, start);
        part.hits = b.code === undefined ? together(shaped) : shaped;
      } catch {
        // A bad alternation in a later cycle silences only that block.
      }
    }
    this.parts.set(t.id, part);
    return part;
  }

  step(song: Song, time: number, rate: number, through: number) {
    const pos = this.clock.advance(song);
    const { bar, step } = pos;
    const res = this.clock.res;
    const seconds = barSeconds(song) / rate;
    const quarters = quartersPerBar(meterOf(song));
    const played = new Set<string>();
    if (step === 0) {
      if (bar <= this.prevBar) {
        this.kickBeat = null;
        this.bass.clear();
      }
      this.prevBar = bar;
    }
    if (this.current !== song || !step) {
      this.parts.clear();
      this.current = song;
    }
    const solo = song.tracks.some((t) => t.solo);
    // Only clamp note ends to a loop end while playing inside that loop; before a deferred
    // loop change reaches the bar line the current bar still plays full-length notes.
    const loop = this.clock.loop;
    const loopEnd = loop ? loop.start + loop.bars : Infinity;
    const loopClamp = loop && bar >= loop.start && bar < loopEnd ? loopEnd : Infinity;
    const until = Math.min(through + 1, loopClamp, song.length);
    if (step === 0) {
      const wanted = new Map<string, { kind: 'rise' | 'dust'; amount: number; from: number; to: number }>();
      for (const t of song.tracks) {
        if (solo ? !t.solo : t.mute) continue;
        // Song/bar/track noise stretches play even where this instrument has no note block.
        for (const [kind, h] of effectsAt(song, t, bar, 0)) {
          if (kind !== 'rise' && kind !== 'dust' || wanted.has(h.use.id)) continue;
          const use = h.use.move ? movingUse(h.use, bar - h.from) : h.use;
          wanted.set(h.use.id, { kind, amount: use.amount, from: h.from, to: h.to });
        }
      }
      this.stopNoise(new Set(wanted.keys()));
      for (const [id, n] of wanted) {
        const active = this.activeNoise.get(id);
        if (active && active.to === n.to) continue;
        if (active) { active.handle.stop(); this.activeNoise.delete(id); }
        const stopAt = Math.min(n.to, until);
        if (stopAt <= bar) continue;
        const handle = this.audio.noise(n.kind, n.amount, time, Math.max(0.05, (stopAt - bar) * seconds),
          (bar - n.from) / (n.to - n.from), (stopAt - n.from) / (n.to - n.from));
        this.activeNoise.set(id, { handle, to: n.to });
      }
    }
    for (const t of song.tracks) {
      if (solo ? !t.solo : t.mute) continue;
      const b = blockAt(t, bar);
      if (!b || !this.clock.isLive(b)) continue;
      const part = this.part(song, t, b, bar);
      const grid = gridOf(song, b);
      const def = instrument(t.type);
      for (const [i, h] of part.hits.entries()) {
        const phase = h.begin - part.start;
        if (phase < 0 || Math.floor(phase * res + 1e-7) !== step) continue;
        const v = h.value;
        const at = bar + phase;
        if (at >= until - 1e-6) continue;
        const fx = controlsAt(song, t, b, at);
        const gridStep = Math.round(phase * grid);
        // Swing only shifts offbeat steps of a step-pattern grid. Code and off-grid onsets (such as
        // triplets) keep their own rhythm, so a triplet does not get pushed like a swung eighth.
        const onGrid = b.code === undefined && Math.abs(phase * grid - gridStep) < 1e-6;
        const divisions = grid / quarters;
        const pair = divisions === 8 ? 2 : divisions === 4 || divisions === 2 ? 1 : 0;
        const swing = onGrid && pair && gridStep % (2 * pair) === pair ? song.swing * pair / grid : 0;
        const onset = time + (phase - step / res + swing) * seconds;
        const ev: StepEvent = { trackId: t.id, what: [] };
        if (v.s && v.note === undefined && v.note !== 0 && v.n === undefined) {
          ev.what = drum.get(v.s) ?? v.s;
        } else {
          const pitches = v.note ?? v.n ?? 60;
          const notes = (Array.isArray(pitches) ? pitches : [pitches]).map(midi);
          if (!notes.every(Number.isFinite)) continue;
          ev.what = def.kind === 'notes' && def.mono ? notes.slice(0, 1) : notes;
        }
        for (const e of noteFx) {
          const heard = fx.get(e.id);
          if (heard) e.note!(heard.use, ev);
        }
        if (ev.what === 'kick') this.kickBeat = at * quarters;
        let duration = (h.end - h.begin) * (v.clip ?? v.legato ?? 1);
        const now = bar + phase;
        if (def.kind === 'notes' && def.mono && Array.isArray(ev.what)) {
          const next = part.hits[i + 1];
          const previous = this.bass.get(t.id);
          if (next) duration = Math.min(duration, next.begin - h.begin);
          if (Number(t.sound.glide) > 0.0017) {
            ev.slide = !!previous && Math.abs(previous.next - now) < 1e-6 && previous.pitch !== ev.what[0];
            ev.tie = !!next && next.begin - h.begin <= duration && at + duration < until;
          }
          this.bass.set(t.id, { next: now + duration, pitch: ev.what[0]! });
        }
        const length = Math.max(0.005, Math.min(duration, until - at) * seconds - swing * seconds);
        const n = ev.repeats ?? 1;
        let spacing = (b.code === undefined && v.clip !== 1 ? seconds / grid : length) / n;
        let gate = n > 1 ? spacing * 0.9 : length;
        let whenAt = onset;
        let move: { amount: number; a: number; b: number; run: number } | undefined;
        const stop = fx.get('stop');
        const tape = stop ? tapeStop(stop) : null;
        if (stop && tape) {
          const local = Math.max(0, at - stop.from);
          // The stop consumes only the music up to `last`, like .tapestop(). Late hits past it stop.
          if (local >= tape.last - 1e-9) continue;
          const clamped = Math.max(0, Math.min(duration, until - at));
          const x0 = tape.atWall(local);
          const localEnd = local + clamped;
          const x1 = localEnd >= tape.last ? tape.span : tape.atWall(Math.max(local, localEnd));
          if (![x0, x1].every(Number.isFinite)) continue;
          const width = Math.max(0, Math.min(tape.span, x1) - Math.max(0, x0));
          const nowPos = bar + step / res;
          const stretchStart = time + (stop.from - nowPos) * seconds;
          const mapped = Math.max(time, stretchStart + x0 * seconds + swing * seconds);
          const stretched = Math.max(0.005, width * seconds - swing * seconds);
          if (![stretchStart, mapped, stretched, width].every(Number.isFinite)) continue;
          whenAt = mapped;
          gate = n > 1 ? Math.max(0.005, (stretched / n) * 0.9) : stretched;
          spacing = n > 1 ? Math.max(0.001, stretched / n) : spacing;
          const a = Math.min(1, Math.max(0, x0 / tape.span));
          const b = Math.min(1, Math.max(a, x1 / tape.span));
          move = { amount: tape.amount, a, b, run: tape.span / Math.max(1e-6, width) };
        }
        const value: Value = {
          ...v, beat: at * quarters, secondsPerBeat: seconds / quarters, quarters,
          kickBeat: this.kickBeat, bar: at, grid, secondsPerBar: seconds, stepBeats: quarters / grid,
          slide: ev.slide, tie: ev.tie, dive: ev.dive, exact: true,
          velocity: (v.velocity ?? 1) * (ev.velocity ?? 1),
        };
        if (typeof ev.what === 'string') value.s = ev.what.startsWith('loopbox_') || ev.what.startsWith('sample_') ? ev.what : 'loopbox_' + ev.what;
        else {
          value.s ??= 'loopbox_' + t.type;
          value.note = ev.what;
        }
        if (move) value.movetape = move;
        for (let k = 0; k < n; k++) {
          const when = whenAt + k * spacing;
          if (ev.arp && Array.isArray(ev.what)) {
            const span = Math.min(seconds / grid, spacing) * ev.arp;
            ev.what.forEach((pitch, j, chord) => {
              const offset = span * j / chord.length;
              this.audio.trigger({ ...value, note: pitch }, t, when + offset, Math.max(0.005, gate - offset), 1 / seconds, fx);
            });
          } else this.audio.trigger(value, t, when, gate, 1 / seconds, fx);
        }
        played.add(t.id);
      }
    }
    return { pos, res, seconds, hits: [...played], waiting: this.clock.waiting(song) };
  }
}
