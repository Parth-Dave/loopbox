/* Single isolated CC0 hits, served locally. Only the voices a song selects are decoded.
   A missing file falls back to that track's synthesized voice. See /voices/credits.txt. */
import type { Song } from '../../core/song/types';

export const samples = {
  marimba: { label: 'Marimba', root: 60 },
  glock: { label: 'Glockenspiel', root: 72 },
  clav: { label: 'Clavisynth', root: 72 },
  epiano: { label: 'FM piano', root: 72 },
  vibes: { label: 'Vibraphone', root: 72 },
  recorder: { label: 'Recorder', root: 60 },
};
export const kits = {
  latin: { label: 'Hand percussion', kick: 'conga', snare: 'wood', clap: 'clap', hat: 'shaker', ohat: 'tamb' },
  studio: { label: 'Studio kit', kick: 'kick', snare: 'snare', clap: 'clap', hat: 'hat', ohat: 'tamb' },
};
type Key = keyof typeof samples;
const buffers = new Map<string, AudioBuffer>();
const loading = new Map<string, Promise<void>>();

export function warm(file: string, ctx: BaseAudioContext): Promise<void> {
  const pending = loading.get(file);
  if (pending) return pending;
  const get = (async () => {
    const response = await fetch('/voices/' + file + '.wav', { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw Error(file);
    const audio = await ctx.decodeAudioData(await response.arrayBuffer());
    buffers.set(file, audio);
  })().catch(() => { loading.delete(file); });
  loading.set(file, get);
  return get;
}

export async function prepare(song: Song, ctx: BaseAudioContext): Promise<void> {
  const files = new Set<string>();
  const choices = new Set<string>();
  for (const t of song.tracks) {
    if (typeof t.sound.sample === 'string') choices.add(t.sound.sample);
    for (const b of t.blocks) {
      if (b.code) for (const hit of b.code.match(/sample_[a-z0-9_]+/g) ?? []) choices.add(hit);
    }
  }
  for (const name of choices) {
    const key = name.slice(7);
    if (Object.hasOwn(samples, key)) files.add(key);
    for (const [id, kit] of Object.entries(kits)) {
      for (const [row, file] of Object.entries(kit)) {
        if (row !== 'label' && (key === id || key === id + '_' + row)) files.add(file);
      }
    }
  }
  await Promise.all([...files].map((file) => warm(file, ctx)));
}

export function sampleVoice(ctx: BaseAudioContext, name: string, midi: number, time: number, duration: number, output: AudioNode) {
  const key = name.slice(7);
  const [id, row] = key.split('_');
  const kit = Object.hasOwn(kits, id!) ? kits[id as keyof typeof kits] : undefined;
  const file = kit && row && Object.hasOwn(kit, row) ? kit[row as keyof typeof kit] : key;
  const buffer = buffers.get(file);
  if (!buffer) return null;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const env = ctx.createGain();
  const root = samples[key as Key]?.root;
  const speed = root ? Math.max(0.125, Math.min(8, 2 ** ((midi - root) / 12))) : 1;
  source.playbackRate.value = speed;
  const end = time + Math.min(buffer.duration / speed, root ? duration + 0.08 : 2);
  const peak = root ? 0.65 : 0.7;
  env.gain.setValueAtTime(peak, time);
  env.gain.setValueAtTime(peak, Math.max(time, end - 0.06));
  env.gain.linearRampToValueAtTime(0, end);
  source.connect(env).connect(output);
  source.start(time);
  source.stop(end);
  return { stop(at: number) { source.stop(Math.min(at, end)); } };
}
