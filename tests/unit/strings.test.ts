/* Piano and Guitar: their string models, and how they fit the shared instrument model. */
import { describe, expect, it } from 'vitest';
import { instrument, PARAMS, presetSound, type NoteInstrument, type ToneLib } from '../../web/src/core/audio/instruments';
import { guitarWave, pianoWave, stringPlan, stringWave } from '../../web/src/core/audio/instruments/strings-model';
import { cutoff, mountTrack, sendAmt, type AudioGraph } from '../../web/src/core/audio/engine';
import { addTrack, defaultSong, setSoundPatch } from '../../web/src/core/song/actions';
import { readSong } from '../../web/src/core/song/read';
import { readShare, writeShare } from '../../web/src/core/song/share';

const MODELS = { piano: pianoWave, guitar: guitarWave };

/** One note of a preset (with changes), 1.2 seconds long before Note length. */
function render(kind: 'piano' | 'guitar', midi: number, rate = 44100, patch = {}) {
  const def = instrument(kind);
  const plan = stringPlan(def, { ...presetSound(def), ...patch });
  return stringWave(MODELS[kind], plan, midi, rate, 1.2 * plan.play.gate);
}

function rms(data: Float32Array, from: number, to: number): number {
  let energy = 0;
  for (let i = from; i < to; i++) energy += data[i]! ** 2;
  return Math.sqrt(energy / (to - from));
}

/** Autocorrelation with a local parabolic peak. This measures generated audio,
 * rather than asserting that the plan contains the intended MIDI frequency. */
function measuredPitch(data: Float32Array, rate: number, expected: number): number {
  const centre = rate / expected;
  const start = Math.round(.08 * rate), end = Math.min(data.length, start + Math.round(.2 * rate));
  const score = (lag: number): number => {
    let cross = 0, a = 0, b = 0;
    for (let i = start; i < end; i++) {
      const x = data[i]!, y = data[i + lag]!;
      cross += x * y; a += x * x; b += y * y;
    }
    return cross / Math.sqrt(a * b);
  };
  let best = Math.round(centre), peak = -Infinity;
  for (let lag = Math.floor(centre * .9); lag <= Math.ceil(centre * 1.1); lag++) {
    const value = score(lag);
    if (value > peak) { peak = value; best = lag; }
  }
  const left = score(best - 1), right = score(best + 1);
  const offset = .5 * (left - right) / (left - 2 * peak + right);
  return rate / (best + offset);
}

/** Just enough of Tone.js to build a track and a string voice, counting what is made and freed. */
function fakeTone(offline = false) {
  const made = { sources: 0, buffers: 0, freed: 0, filter: null as Record<string, unknown> | null, send: 0 };
  const param = (value: number) => ({ value, rampTo(v: number) { this.value = v; } });
  class Node { connect() { return this; } dispose() { made.freed++; } }
  const T = {
    Filter: class extends Node { frequency: ReturnType<typeof param>; Q = param(1); rolloff: number;
      constructor(o: Record<string, number>) { super(); made.filter = o; this.frequency = param(o.frequency!); this.rolloff = o.rolloff!; } },
    Channel: class extends Node { volume = param(0); },
    Gain: class extends Node { gain: ReturnType<typeof param>; constructor(v: number) { super(); made.send = v; this.gain = param(v); } },
    Meter: class extends Node { getValue() { return 0; } },
    ToneAudioBuffer: { fromArray(data: Float32Array) { made.buffers++; return { length: data.length, duration: data.length / 44100, dispose() { made.freed++; } }; } },
    ToneBufferSource: class extends Node { constructor() { super(); made.sources++; } start() {} stop() {} },
    Time: (t: string | number) => ({ toSeconds: () => (typeof t === 'number' ? t : 0.5) }),
    getContext: () => ({ sampleRate: 44100, isOffline: offline }),
  };
  return { T: T as unknown as ToneLib, made };
}

describe('procedural piano and guitar', () => {
  for (const kind of ['piano', 'guitar'] as const) {
    it(`${kind}: normal note instrument and every preset survives saving/sharing`, () => {
      const def = instrument(kind) as NoteInstrument;
      expect(def.kind).toBe('notes');
      expect(def.mono).not.toBe(true);
      for (const name of Object.keys(def.presets)) {
        let song = addTrack(defaultSong(), kind, () => .5);
        const track = song.tracks.at(-1)!;
        song = setSoundPatch(song, track.id, { ...presetSound(def, name), hardness: .23, damping: .67,
          ...(kind === 'guitar' ? { pick: .8, strum: .6 } : {}) });
        expect(readSong(song).ok).toBe(true);
        const decoded = readShare(writeShare(song));
        expect(decoded.ok).toBe(true);
        if (!decoded.ok) throw new Error(decoded.reason);
        expect(decoded.notices).toEqual([]);
        expect(decoded.song.tracks.at(-1)!.type).toBe(kind);
        expect(decoded.song.tracks.at(-1)!.sound).toMatchObject(song.tracks.at(-1)!.sound);
      }
    });

    for (const rate of [44100, 48000]) for (const midi of [45, 57, 69, 81]) {
      it(`${kind}: MIDI ${midi} stays tuned at ${rate} Hz and ends cleanly`, () => {
        const data = render(kind, midi, rate);
        expect(data.every(Number.isFinite)).toBe(true);
        const expected = 440 * 2 ** ((midi - 69) / 12);
        const cents = 1200 * Math.log2(measuredPitch(data, rate, expected) / expected);
        expect(Math.abs(cents)).toBeLessThan(12);
        expect(rms(data, Math.round(.05 * rate), Math.round(.2 * rate))).toBeGreaterThan(.003);
        expect(Math.abs(data.at(-1)!)).toBeLessThan(.00001);
        expect(data.length).toBeLessThan(rate * 5);
      });
    }

    it(`${kind}: damping shortens the ringing string, and Strike changes the sound`, () => {
      const ringing = render(kind, 57, 44100, { damping: 0 });
      const muted = render(kind, 57, 44100, { damping: 1 });
      const tail = (data: Float32Array) => rms(data, 33075, 44100);
      expect(tail(muted)).toBeLessThan(tail(ringing) * .8);
      const soft = render(kind, 69, 44100, { hardness: 0 });
      const hard = render(kind, 69, 44100, { hardness: 1 });
      expect(rms(Float32Array.from(hard, (value, index) => value - soft[index]!), 0, 8820)).toBeGreaterThan(.005);
    });
  }
});

describe('piano and guitar fit the shared instrument model', () => {
  it('their sounds are plain settings the panels describe, and nothing else', () => {
    for (const kind of ['piano', 'guitar']) {
      const def = instrument(kind);
      const keys = def.controls.map((c) => c.key);
      for (const c of def.controls) expect(PARAMS[c.key]?.help, `${kind} ${c.key}`).toBeTruthy();
      for (const [name, sound] of Object.entries(def.presets)) {
        for (const [key, v] of Object.entries(sound)) {
          expect(keys, `${kind}/${name} ${key}`).toContain(key);
          expect(typeof v === 'number' && v >= 0 && v <= 1, `${kind}/${name} ${key}`).toBe(true);
        }
      }
    }
  });

  it('only Guitar spreads a chord: Strum belongs to its settings, not to a name', () => {
    expect(stringPlan(instrument('guitar'), { strum: 1 }).strum).toBeCloseTo(0.03);
    expect(stringPlan(instrument('piano'), { strum: 1 }).strum).toBe(0);
  });

  it('a sound with Brightness and Echo taken away plays at their defaults, as the panel shows', () => {
    const { T, made } = fakeTone();
    const graph = { T, master: {}, fxIn: {} } as unknown as AudioGraph;
    const track = mountTrack(graph, instrument('piano'), {});
    expect(made.filter!.frequency).toBeCloseTo(cutoff(0.8));
    track.setSound({ bright: 0.3, echo: 0.5 });
    expect(track.filter.frequency.value).toBeCloseTo(cutoff(0.3));
    expect(track.send.gain.value).toBeCloseTo(sendAmt(0.5));
    // The synths' defaults are 0, as num() gave before.
    mountTrack(graph, { ...instrument('lead'), build: () => ({ play() {}, dispose() {} }) }, {});
    expect(made.filter!.frequency).toBeCloseTo(cutoff(0));
  });

  it('frees every note and buffer it made; an offline download keeps its notes until then', () => {
    for (const offline of [false, true]) {
      const { T, made } = fakeTone(offline);
      const voice = instrument('guitar').build(T, presetSound(instrument('guitar'), 'Steel'), {} as never);
      voice.play([48, 52, 55], 0, '4n', 1);
      voice.play([48, 52, 55], 1, '4n', 1);
      expect(made.sources).toBe(6);
      expect(made.buffers).toBe(3);
      voice.dispose();
      expect(made.freed).toBe(9);
    }
  });
});
