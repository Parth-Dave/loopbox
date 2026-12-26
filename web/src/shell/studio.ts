/* The Studio's code, loaded on its own when the Studio first opens (L13 in
   docs/redesign/16-launch-review.md): the home page paints without the shells or
   Strudel. Loading it gives the open song its sound. */
import { engine } from '../platform/strudel/engine';
import { songStore } from '../state/song.svelte';
import { noteKeys } from '../state/note-keys.svelte';
import { openNotes } from '../workspaces/song/open';

songStore.useSound(engine);
// Lets MIDI / phone recording open the notes editor for the instrument being played.
noteKeys.openNotes = (trackId: string, bar: number): void => openNotes(trackId, bar);

export { default as DesktopShell } from './DesktopShell.svelte';
export { default as PhoneShell } from './PhoneShell.svelte';
export { default as Explain } from './Explain.svelte';
export { default as Problems } from './Problems.svelte';
export { shortcuts } from './shortcuts';
