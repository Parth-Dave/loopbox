/* The Studio's code, loaded on its own when the Studio first opens: the home page paints without the shells or
   Tone.js. Loading it gives the open song its sound. */
import { tone } from '../platform/tone';
import { songStore } from '../state/song.svelte';

songStore.useSound(tone);

export { default as DesktopShell } from './DesktopShell.svelte';
export { default as PhoneShell } from './PhoneShell.svelte';
export { default as Explain } from './Explain.svelte';
export { default as Problems } from './Problems.svelte';
export { shortcuts } from './shortcuts';
