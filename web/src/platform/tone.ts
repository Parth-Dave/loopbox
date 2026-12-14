/* The one place the app imports Tone.js as a value. The engine takes it as an argument. */
import * as Tone from 'tone';
import type { ToneLib } from '../core/audio/instruments/types';

export const tone: ToneLib = Tone;

/* An iPhone with its ring/silent switch on plays web audio silently unless the page says it
   plays music. Safari 16.4 and later read this before sound starts; other browsers lack it. */
type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };
try {
  const session = (navigator as AudioSessionNavigator).audioSession;
  if (session) session.type = 'playback';
} catch {
  /* an older Safari, or a browser that refuses: sound behaves as before */
}
