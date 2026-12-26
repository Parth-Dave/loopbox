/* Release notes shown on the What's new & Changelog page (/whats-new, /changelog).
   Plain data only so it stays tiny, tree-shakeable and easy to verify in unit tests.
   Dates come from git history on branch strudel. */

export interface ReleaseHighlight {
  title: string;
  detail: string;
  area: 'Engine' | 'Code & Strudel' | 'Phone & MIDI' | 'Learn' | 'Studio';
}

export interface ChangelogEntry {
  date: string;
  label: string;
  badge?: string;
  title: string;
  summary: string;
  highlights: ReleaseHighlight[];
  items?: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    date: '2026-12-26',
    label: '26 December 2026',
    badge: 'Latest',
    title: 'Built on Strudel, live code, and your phone as a MIDI controller',
    summary:
      'Strudel is now Loopbox’s only sound engine. The whole song can be read and edited as Strudel code, every block speaks Strudel patterns, and a phone can pair by scanning a QR code to play and record into desktop blocks.',
    highlights: [
      {
        area: 'Engine',
        title: 'Strudel is the only sound engine',
        detail: 'Tone.js is gone. Loopbox’s synths, bass, piano, guitar, chords, drums, sound packs and effects play through Strudel and superdough. Echo and room tails now follow track mute, solo and volume, and the new Stop effect gives a tape-stop slowdown.',
      },
      {
        area: 'Code & Strudel',
        title: 'Timeline / Code switch & live Strudel visualisers',
        detail: 'Flip Studio between Timeline and Code to see the whole song as setcpm, named const loops and arrange lines. Edit loop lines inline, see which loop is playing, copy the program or open it on strudel.cc. Pianoroll and punchcard views are drawn from real Strudel queryArc events, and code blocks on the timeline draw their actual code notes.',
      },
      {
        area: 'Code & Strudel',
        title: 'Strudel on every block — starters, Pattern moves and live code',
        detail: 'Open any block’s menu for Strudel code (or tap Strudel in the notes header). Pick from 21 curated patterns, write code with live validation (mistakes keep the last working pattern playing), or tap Pattern moves — fast(2), slow(2), rev, ply(2), palindrome, euclid, struct, mask, degradeBy, swingBy, late/early, jux(rev) and every/firstOf — and watch real queryArc events change.',
      },
      {
        area: 'Phone & MIDI',
        title: 'Clean two-device bridge — QR pair and synced Play / Blocks / Code tabs',
        detail: 'More → MIDI & phone is a clean bridge hub with a QR code to scan with your phone camera. The phone has one shared transport bar and three clear tabs: Play (keys, pads, chords and visualiser), Blocks (live pattern mirror, block switching and Record speed) and Code (Strudel pattern moves). It uses WebRTC when direct links work and an ordered HTTPS relay when networks block them, and Play and Record state are always confirmed by desktop.',
      },
      {
        area: 'Phone & MIDI',
        title: 'Matching keys, pads and monitors on both screens',
        detail: 'Phone keys are the exact 8 scale rows of the block selected on desktop, in the same top-to-bottom order with matching note labels — and desktop’s live input monitor shows those same rows in the same order so lights match 1:1. Drum pads match only desktop’s visible kit rows. Recording writes into desktop’s loop recorder with Undo, plus native Web MIDI for hardware keyboards.',
      },
      {
        area: 'Learn',
        title: 'Learn shows the Strudel pattern as you learn',
        detail: 'Lessons show a live "In Strudel" pattern card that updates as you change notes, with a mini-notation legend, Copy button and new Strudel glossary terms.',
      },
    ],
  },
  {
    date: '2026-12-07',
    label: '7 December 2026',
    title: 'Learn rebuilt and open to everyone',
    summary: 'A clearer Learn map, lesson routes and note keys built from the Studio’s own grids.',
    highlights: [],
    items: [
      'Learn opened on loopbox.party with a rebuilt course map, routes and in-lesson keys.',
      'Google Analytics now loads only after you press Allow on the cookie consent card.',
      'Direction confirmed to build Loopbox’s sound engine on open-source Strudel (AGPL).',
    ],
  },
  {
    date: '2026-11-26',
    label: '26 November 2026',
    title: 'My songs, sharing, WAV download and style starters',
    summary: 'Save and share songs without an account, plus deeper sound and effects.',
    highlights: [],
    items: [
      'My songs library, share links carried in the URL, song files and WAV download.',
      'Procedural instruments, strings and the effects engine.',
      'Style starters, held notes on number keys, Surprise me and Studio polish.',
      'Send feedback and wishlist votes.',
    ],
  },
  {
    date: '2026-11-16',
    label: '16 November 2026',
    title: 'The redesigned Loopbox launches',
    summary: 'A new home page, timeline Studio and Learn replace the classic app.',
    highlights: [],
    items: [
      'New block-based timeline Studio designed phone-first.',
      'Songs stay on your device with nothing to install.',
    ],
  },
];

export const LATEST_RELEASE = CHANGELOG[0]!;
