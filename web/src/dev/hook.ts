/* Development only: exposes the audio code on the page so a check script can
   render sounds and compare them with the live app. Not loaded in a build. */
import { cutoff } from '../core/audio/instruments/shaping';
import { INSTRUMENTS, presetSound } from '../core/audio/instruments';
import { engine } from '../platform/strudel/engine';
import { StrudelAudio } from '../platform/strudel/audio';
import { phraseFor, PHRASE_SECONDS } from './phrase';

declare global {
  interface Window {
    __loopbox?: unknown;
  }
}

window.__loopbox = { engine, StrudelAudio, INSTRUMENTS, presetSound, phraseFor, cutoff, PHRASE_SECONDS };
