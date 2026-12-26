/// <reference types="svelte" />
/// <reference types="vite/client" />

/** False only in the live build (`vite build --mode live`): Learn shows "coming soon" there. Set in vite.config.mts. */
declare const __LEARN_OPEN__: boolean;
/** This build's number, minutes since 2020. Set in vite.config.mts. */
declare const __APP_BUILD__: number;
