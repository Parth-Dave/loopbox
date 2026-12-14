/* Tone.js prints a banner in the console when it loads unless this is set first.
   The entry (main.ts) imports this file, so it runs before any page loads Tone.js. */
(globalThis as { TONE_SILENCE_LOGGING?: boolean }).TONE_SILENCE_LOGGING = true;
