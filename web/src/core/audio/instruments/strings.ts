/* Piano and Guitar: struck and plucked strings. Each note is calculated into a buffer by
   the instrument's string model (strings-model.ts) and played through the same track filter, echo
   and effects as every instrument. Their settings are ordinary 0 to 1 settings (params.ts), so the
   sound panels, saved sounds and sharing treat them like any other instrument's. */
import { unexpo } from './params';
import { defineInstrument } from './registry';
import { gateOf } from './shaping';
import { guitarWave, pianoWave, stringPlan, stringWave, type StringModel } from './strings-model';
import type { AudioNodeLike, Control, NoteInstrument, SoundSection, SoundSettings, ToneLib, Voice } from './types';

/** Generated notes kept for replaying, per voice; the oldest go first. */
const CACHE_BYTES = 8 * 1024 * 1024;
/** Notes sounding at once; the oldest is faded out to make room. */
const MAX_VOICES = 24;

export function stringBuilder(def: NoteInstrument, model: StringModel, T: ToneLib, p: SoundSettings, out: AudioNodeLike): Voice {
  let plan = stringPlan(def, p);
  const cache = new Map<string, InstanceType<typeof T.ToneAudioBuffer>>();
  let cacheBytes = 0;
  const playing = new Set<InstanceType<typeof T.ToneBufferSource>>();
  const allocated = new Set<InstanceType<typeof T.ToneBufferSource>>();
  const context = T.getContext();
  const rate = context.sampleRate;
  const tidy = (source: InstanceType<typeof T.ToneBufferSource>): void => {
    playing.delete(source);
    // An offline download schedules every note before rendering; disposing a
    // source then would take its note out of the file. dispose() frees them.
    if (!context.isOffline) { allocated.delete(source); source.dispose(); }
  };
  return {
    play(what, time, gate, velocity = 1, articulation) {
      if (typeof what === 'string' || !what.length || velocity <= 0) return;
      const held = T.Time(gateOf(T, gate ?? def.gate, plan.play, articulation?.exact)).toSeconds();
      const strength = Math.min(2, Math.max(0, velocity));
      // Velocity also changes the tone; it is rounded so replayed notes can share a buffer.
      const timbre = Math.round(Math.min(1, strength) * 16) / 16;
      const pitches = [...new Set(what.filter(Number.isFinite))].sort((a, b) => a - b);
      for (const [index, pitch] of pitches.entries()) {
        const key = JSON.stringify([plan, pitch, held, timbre]);
        let buffer = cache.get(key);
        if (buffer) { cache.delete(key); cache.set(key, buffer); }
        else {
          const data = stringWave(model, plan, pitch, rate, held, timbre);
          buffer = T.ToneAudioBuffer.fromArray(data);
          cache.set(key, buffer); cacheBytes += data.byteLength;
          while (cacheBytes > CACHE_BYTES && cache.size > 1) {
            const [oldKey, old] = cache.entries().next().value!;
            cacheBytes -= old.length * 4; cache.delete(oldKey); old.dispose();
          }
        }
        if (playing.size >= MAX_VOICES) {
          const oldest = playing.values().next().value!;
          oldest.stop(time); playing.delete(oldest);
        }
        const source = new T.ToneBufferSource({ url: buffer, fadeOut: .008, onended: () => tidy(source) }).connect(out);
        playing.add(source); allocated.add(source);
        const start = time + index * (articulation?.exact ? Math.min(plan.strum, held / pitches.length) : plan.strum);
        source.start(start, 0, buffer.duration, strength);
        if (articulation?.dive) source.playbackRate.exponentialRampToValueAtTime(2 ** (-articulation.dive / 12), start + Math.max(0.01, held * 0.9));
      }
    },
    // A new shape is heard from the next note; ringing notes keep theirs, while
    // the track's filter, volume and effects still change them.
    update(next) { plan = stringPlan(def, next); return true; },
    dispose() {
      for (const source of allocated) source.dispose(); playing.clear(); allocated.clear();
      for (const buffer of cache.values()) buffer.dispose(); cache.clear(); cacheBytes = 0;
    },
  };
}

/** Strike's usual value, shared by the setting and Punch. */
const STRIKE = 0.45;

function stringControls(guitar: boolean): Control[] {
  return [
    { key: 'hardness', section: 'shape', depth: 'main', default: STRIKE },
    { key: 'attack', section: 'shape', depth: 'main', default: 0 },
    { key: 'fall', section: 'shape', depth: 'main', default: 0.5 },
    { key: 'hold', section: 'shape', depth: 'main', default: 0.85 },
    { key: 'release', section: 'shape', depth: 'main', default: 0.3 },
    { key: 'gate', section: 'shape', depth: 'fine', default: 0.5 },
    ...(guitar ? [{ key: 'strum', section: 'shape', depth: 'main', default: 0 } as Control] : []),
    { key: 'damping', section: 'tone', depth: 'main', default: 0.35 },
    ...(guitar ? [{ key: 'pick', section: 'tone', depth: 'main', default: 0.4 } as Control] : []),
    { key: 'bright', section: 'tone', depth: 'main', default: 0.8 },
    { key: 'peak', section: 'tone', depth: 'fine', default: unexpo(1 / 12, 12, 1) },
    { key: 'slope', section: 'tone', depth: 'fine', default: 1 / 6 },
    { key: 'octave', section: 'tone', depth: 'fine', default: 0.5 },
    { key: 'tune', section: 'tone', depth: 'fine', default: 0.5 },
    { key: 'echo', section: 'space', depth: 'main', default: 0 },
  ];
}

function stringSections(name: string, shape: string, tone: string): SoundSection[] {
  return [
    { id: 'shape', label: 'Note shape', about: shape },
    { id: 'tone', label: 'Tone', about: tone },
    { id: 'space', label: 'Space', about: `How much ${name} goes to the song’s echo and room.` },
  ];
}

const STRIKE_PUNCH = {
  help: 'How hard the string is struck or plucked. More gives a brighter start.',
  get: (p: SoundSettings): number => (typeof p.hardness === 'number' ? p.hardness : STRIKE),
  set: (_p: SoundSettings, v: number): Partial<SoundSettings> => ({ hardness: v }),
};

export const piano: NoteInstrument = defineInstrument<NoteInstrument>({
  id: 'piano', label: 'Piano', kind: 'notes', base: 48, gate: '4n', ink: 'violet', idea: 'chords',
  waves: [], controls: stringControls(false), punch: STRIKE_PUNCH, params: [],
  sections: stringSections('piano', 'A hammer strikes the strings. Their overtones fade at different speeds.', 'How quickly the strings lose brightness and stop ringing.'),
  presets: {
    Natural: { hardness: 0.45, damping: 0.25, attack: 0, fall: 0.6, hold: 0.92, release: 0.45, bright: 0.85, echo: 0.08 },
    Soft: { hardness: 0.08, damping: 0.45, attack: 0.025, fall: 0.5, hold: 0.85, release: 0.38, bright: 0.72, echo: 0.1 },
    Bright: { hardness: 0.85, damping: 0.15, attack: 0, fall: 0.65, hold: 0.9, release: 0.48, bright: 0.95, echo: 0.08 },
  },
  build: (T, p, out): Voice => stringBuilder(piano, pianoWave, T, p, out),
});

export const guitar: NoteInstrument = defineInstrument<NoteInstrument>({
  id: 'guitar', label: 'Guitar', kind: 'notes', base: 48, gate: '4n', ink: 'orange', idea: 'chords',
  waves: [], controls: stringControls(true), punch: STRIKE_PUNCH, params: [],
  sections: stringSections('guitar', 'Plucked strings fade naturally. Strum spreads a chord from low notes to high.', 'Damping softens the string; Pick position changes which overtones ring.'),
  presets: {
    Nylon: { hardness: 0.3, damping: 0.52, pick: 0.48, strum: 0, attack: 0, fall: 0.6, hold: 0.9, release: 0.25, bright: 0.83, echo: 0.05 },
    Steel: { hardness: 0.75, damping: 0.16, pick: 0.18, strum: 0.35, attack: 0, fall: 0.65, hold: 0.9, release: 0.38, bright: 0.95, echo: 0.08 },
    Muted: { hardness: 0.5, damping: 0.95, pick: 0.32, strum: 0.1, attack: 0, fall: 0.3, hold: 0.35, release: 0.06, bright: 0.8, echo: 0 },
  },
  build: (T, p, out): Voice => stringBuilder(guitar, guitarWave, T, p, out),
});
