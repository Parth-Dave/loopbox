/* One mix per session or WAV. Use the Strudel sound registry with explicit Web
   Audio contexts. setAudioContext() would close the live one on each download. */
import { noteToMidi } from '@strudel/core';
import { getSound, registerSound } from 'superdough';
import { instrument } from '../../../core/audio/instruments';
import { settingOf } from '../../../core/audio/instruments/params';
import type { Song, Track } from '../../../core/song/types';
import { PACK, PACK_DRUMS } from '../pack/names';
import { customVoiceFactory, type CustomTrackVoice } from './custom';
import { inserts, Sends, type Effects } from './effects';
import { clamp, db, number, voiceAt, type HapValue, type Trigger, type Voice } from './voices';

const aliases: Record<string, string> = {
  bd: 'kick', sd: 'snare', cp: 'clap', hh: 'hat', ch: 'hat', oh: 'ohat', lt: 'tomlo',
  mt: 'tommid', ht: 'tomhi', cr: 'crash', rd: 'ride', sh: 'shaker', rs: 'rim',
  sin: 'sine', saw: 'sawtooth', tri: 'triangle', sq: 'square', noise: 'white',
};
const waves = ['sine', 'sawtooth', 'triangle', 'square'];
const sounds = new Set([...PACK.sounds, ...['lead', 'pad', 'bass', 'white', 'pink', 'brown', ...waves].map((s) => 'loopbox_' + s)]);
const source = Symbol('Loopbox voice');

// Pack names are registered once. An event carries the engine-specific data
// separately from pattern controls, so no shared song or context can leak.
for (const name of sounds) {
  registerSound(name, (time, event, ended) => {
    const hit: Trigger = (event as { [source]: Trigger })[source];
    return voiceAt(time, hit, ended);
  }, { type: 'synth' });
}

function pitch(raw: unknown, fallback: number) {
  if (typeof raw === 'string' && Number.isNaN(Number(raw))) {
    try { return clamp(number(noteToMidi(raw), fallback), 0, 127); }
    catch { return fallback; }
  }
  return clamp(number(raw, fallback), 0, 127);
}

function rowFor(v: HapValue, track: Track) {
  const name = String(v.s ?? (track.type === 'drums' ? 'kick' : track.type)).toLowerCase().replace(/^loopbox_/, '');
  return Object.hasOwn(aliases, name) ? aliases[name]! : name;
}

const empty: Effects = new Map();
interface Channel {
  gain: GainNode;
  sends: Sends;
  meter?: AnalyserNode;
  data: Float32Array<ArrayBuffer>;
  volume: number;
  last?: Voice;
  pitch?: number;
}

export class StrudelAudio {
  private bus: GainNode;
  private channels = new Map<string, Channel>();
  private custom = new Map<string, { type: string; out: GainNode; voice: CustomTrackVoice }>();
  private sounding = new Set<Voice>();
  private noiseVoices = new Set<Voice>();
  private closed = false;
  private bpm = 120;

  constructor(private ctx: BaseAudioContext, output: AudioNode = ctx.destination) {
    this.bus = ctx.createGain();
    this.bus.connect(output);
  }

  /** Keep the mixer responsive even on a single held note or a rest. */
  sync(song: Song): void {
    this.bpm = song.bpm;
    const solo = song.tracks.some((t) => t.solo);
    const byId = new Map(song.tracks.map((t) => [t.id, t]));
    for (const [id, channel] of this.channels) {
      const track = byId.get(id);
      const next = track && (solo ? track.solo : !track.mute) ? track.vol : -36;
      if (next !== channel.volume) {
        channel.gain.gain.setTargetAtTime(next <= -36 ? 0 : db(next) * Math.SQRT1_2, this.ctx.currentTime, .01);
        channel.volume = next;
      }
      if (!track) {
        channel.sends.dispose();
        channel.gain.disconnect();
        channel.meter?.disconnect();
        this.channels.delete(id);
        const c = this.custom.get(id);
        if (c) { c.voice.dispose(); c.out.disconnect(); this.custom.delete(id); }
      }
    }
  }

  private channel(track: Track): Channel {
    let channel = this.channels.get(track.id);
    if (channel) return channel;
    const gain = this.ctx.createGain();
    gain.gain.value = track.vol <= -36 ? 0 : db(track.vol) * Math.SQRT1_2;
    gain.connect(this.bus);
    // Sends return into this track's gain, so mute, solo and volume also move its ringing tails.
    const sends = new Sends(gain);
    let meter: AnalyserNode | undefined;
    if (!(this.ctx instanceof OfflineAudioContext)) {
      meter = this.ctx.createAnalyser();
      meter.fftSize = 1024;
      gain.connect(meter);
    }
    channel = { gain, sends, meter, data: new Float32Array(meter?.fftSize ?? 0), volume: track.vol };
    this.channels.set(track.id, channel);
    return channel;
  }

  /** Pump ducking follows kicks on every track, so each channel's send bus hears them. */
  private kick(at: number): void {
    for (const channel of this.channels.values()) channel.sends.kick(at);
  }

  levels(): Record<string, number> {
    const result: Record<string, number> = {};
    for (const [id, { meter, data }] of this.channels) {
      if (!meter) continue;
      meter.getFloatTimeDomainData(data);
      let sum = 0;
      for (const x of data) sum += x * x;
      result[id] = Math.min(1, Math.sqrt(sum / data.length));
    }
    return result;
  }

  private play(value: HapValue, track: Track, time: number, duration: number, cps: number, effects: Effects) {
    if (this.closed || value.s === '~' || value.s === '-' || value.s === '_') return [];
    const ctx = this.ctx;
    const channel = this.channel(track);
    const name = rowFor(value, track);
    const customFactory = customVoiceFactory(track.type);
    if (customFactory) {
      let c = this.custom.get(track.id);
      if (c && c.type !== track.type) {
        c.voice.dispose();
        c.out.disconnect();
        c = undefined;
      }
      if (!c) {
        const out = ctx.createGain();
        out.connect(channel.gain);
        c = { type: track.type, out, voice: customFactory(ctx, out, track) };
        this.custom.set(track.id, c);
      }
      const at = Math.max(ctx.currentTime, time);
      c.voice.trigger(name, value, at, duration, track, effects);
      return [];
    }
    const chosen = track.sound.sample;
    const kit = chosen === 'sample_studio' || chosen === 'sample_latin';
    const selected = name === track.type && typeof chosen === 'string' && chosen.startsWith('sample_');
    const row = selected ? chosen : kit && PACK_DRUMS.includes(name) ? chosen + '_' + name : name;
    const type = 'loopbox_' + row;
    const sample = row.startsWith('sample_');
    // Additional kit rows and missing sample files use the original patch.
    const fallbackRow = kit && PACK_DRUMS.includes(name) ? name : track.type;
    const fallbackType = 'loopbox_' + (fallbackRow === 'drums' ? 'kick' : fallbackRow);
    const sound = getSound(sounds.has(type) ? type : sounds.has(fallbackType) ? fallbackType : 'loopbox_lead')!;
    const drum = PACK_DRUMS.includes(row) || (kit && PACK_DRUMS.includes(name));
    const id = drum ? 'drums' : ['bass', 'lead', 'pad', 'piano', 'guitar'].includes(row) ? row : track.type;
    const def = instrument(id);
    const settings = waves.includes(row) ? { ...track.sound, wave: row as OscillatorType } : track.sound;
    const velocity = clamp(number(value.velocity, 1), 0, 2);
    if (velocity === 0 || value.speed === 0) return [];
    const t = Math.max(ctx.currentTime, number(time));
    const v = { ...value, secondsPerBeat: number(value.secondsPerBeat, 60 / this.bpm) };
    const fallback = def.kind === 'notes' ? def.base : 60;
    const notes = Array.isArray(value.note) ? value.note : [value.note ?? value.n];
    const pitches = notes.slice(0, 24).map((n: unknown) => pitch(n, fallback)).sort((a: number, b: number) => a - b);
    const strum = row === 'guitar' ? settingOf(def, settings, 'strum') * .03 : 0;
    return pitches.map((midi: number, i: number): Voice => {
      const delay = value.rake ? Math.min(value.rake[0], duration * value.rake[1]) : i * Math.min(strum, duration / pitches.length);
      const at = t + clamp(number(delay), 0, 2);
      const held = clamp(duration * (value.exact ? 1 : number(value.legato, 1)) - (at - t), .005, 32);
      const hit: Trigger = {
        ctx, midi, previous: value.slide ? channel.pitch : undefined,
        sound: settings, type: sample ? fallbackType : type, sample: sample ? row : undefined,
        value: v, velocity, duration: held,
      };
      if (row === 'bass') {
        channel.last?.stop(at);
        channel.pitch = midi;
      }
      const ended = () => {
        this.sounding.delete(voice);
        channel.sends.release(voice);
        voice.node.disconnect();
        if (channel.last === voice) channel.last = undefined;
      };
      const voice = sound.onTrigger(at, { ...value, [source]: hit, duration: held }, ended, cps) as Voice;
      this.sounding.add(voice);
      if (row === 'bass') channel.last = voice;
      if (name === 'kick' || row.endsWith('_kick')) this.kick(at);
      inserts(voice, at, held, def, settings, v, effects, channel.sends).connect(channel.gain);
      return voice;
    });
  }

  trigger(value: HapValue, track: Track, time: number, duration: number, cps: number, effects: Effects = empty): void {
    this.play(value, track, time, duration, cps, effects);
  }

  /** Song-level Rise/Dust noise over a whole effect stretch, on the mix bus rather than one
      instrument's track channel (so it never vanishes when a track is muted or turned down). */
  noise(kind: 'rise' | 'dust', amount: number, time: number, duration: number, begin: number, end: number): Voice {
    const at = Math.max(this.ctx.currentTime, time);
    let voice: Voice;
    const ended = () => { this.noiseVoices.delete(voice); voice.node.disconnect(); };
    voice = voiceAt(at, {
      ctx: this.ctx, type: 'loopbox_' + kind, sound: {},
      value: { begin, end, secondsPerBeat: 60 / this.bpm },
      midi: 60, duration, velocity: clamp(amount, 0, 2),
    }, ended);
    this.noiseVoices.add(voice);
    voice.node.connect(this.bus);
    return voice;
  }

  preview(track: Track, what: string | number[], gateSeconds: number, held = false): () => void {
    const row = typeof what === 'string';
    const value = row ? { s: what } : { note: what };
    const voices = this.play(value, track, this.ctx.currentTime, held && !row ? 12 : number(gateSeconds, .25), this.bpm / 240, empty);
    return () => { for (const voice of voices) voice.stop(this.ctx.currentTime); };
  }

  stop(): void {
    for (const voice of this.sounding) voice.stop(this.ctx.currentTime);
    this.sounding.clear();
    for (const voice of this.noiseVoices) voice.stop(this.ctx.currentTime);
    this.noiseVoices.clear();
    // Channel gains are disconnected below, so drop custom voices too; play() rebuilds them on a fresh channel.
    for (const c of this.custom.values()) { c.voice.dispose(); c.out.disconnect(); }
    this.custom.clear();
    for (const channel of this.channels.values()) {
      channel.sends.dispose();
      channel.gain.disconnect();
      channel.meter?.disconnect();
    }
    this.channels.clear();
  }

  dispose(): void {
    this.closed = true;
    this.stop();
    this.bus.disconnect();
  }
}
