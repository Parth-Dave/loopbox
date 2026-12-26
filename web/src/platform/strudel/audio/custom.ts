/* Optional non-standard track voices, registered by dev-only tools (the private audio-review
   workspace plays decoded source stems by row). Production songs never register these.
   Custom voices receive the audio output node of their channel, so track volume, mute/solo and
   level meters in StrudelAudio still apply to them. */
import type { Track } from '../../../core/song/types';
import type { Effects } from './effects';
import type { HapValue } from './voices';

export interface CustomTrackVoice {
  /** `row` is the pattern row / sound name (with any leading `loopbox_` stripped).
      `time` is an absolute time on the AudioContext clock and `duration` is gate seconds;
      `value` also carries `bar`, `beat`, `secondsPerBeat` and `secondsPerBar`. */
  trigger(row: string, value: HapValue, time: number, duration: number, track: Track, effects: Effects): void;
  /** Stop currently ringing sounds at or after `at` (defaults to now). */
  stop(at?: number): void;
  dispose(): void;
}

export type CustomVoiceFactory = (ctx: BaseAudioContext, output: AudioNode, track: Track) => CustomTrackVoice;

const factories = new Map<string, CustomVoiceFactory>();

export function registerTrackVoice(type: string, make: CustomVoiceFactory): void {
  factories.set(type, make);
}

export function unregisterTrackVoice(type: string): void {
  factories.delete(type);
}

export function customVoiceFactory(type: string): CustomVoiceFactory | undefined {
  return factories.get(type);
}
