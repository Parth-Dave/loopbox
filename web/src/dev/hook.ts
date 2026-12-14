/* Development only: exposes the audio code on the page so a check script can
   render sounds and compare them with the live app. Not loaded in a build. */
import { tone as Tone } from '../platform/tone';
import { cutoff } from '../core/audio/engine';
import { INSTRUMENTS, presetSound } from '../core/audio/instruments';
import { phraseFor, PHRASE_SECONDS } from './phrase';

declare global {
  interface Window {
    __loopbox?: unknown;
  }
}

window.__loopbox = { Tone, INSTRUMENTS, presetSound, phraseFor, cutoff, PHRASE_SECONDS };
