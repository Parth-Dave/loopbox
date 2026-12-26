# Changelog

The live version of this changelog is on the site at [loopbox.party/whats-new](https://loopbox.party/whats-new) (and `/changelog` in the app).

## 26 December 2026 — Newest

### A calmer Studio, a one-screen phone instrument, and Patterns & Strudel lessons

We stepped back and cleaned up the whole interface from scratch: one switch in Studio instead of stacked ones, one block editor with a Steps | Code switch, a phone that is simply a touch instrument with one Setup sheet, and a brand-new Strudel lesson track in Learn.

- **One switch, one editor — less clutter everywhere (Studio):** Studio’s desktop switch is now one clean Timeline · Mix · Code bar. Picking a block opens one calm inspector with its own Steps | Code switch and a clean two-row header — no chips overlapping the title, no 40-button popover covering your song. In whole-song Code view the step editor steps aside so code fills the screen.
- **Readable, idiomatic Strudel loops and calmer pattern moves (Code & Strudel):** Blocks write compact comma-separated mini-notation like s("bd ~ sd ~, hh*8") instead of stacks of separate calls, so Code view, block code and Learn all read like real Strudel. Pattern moves show 6 friendly favourites (Double, Reverse, Stereo and more) with more folded away and starters in one swipeable row.
- **Phone is now simply a touch instrument (Phone & MIDI):** When paired (by QR code, link or code), your phone shows one clean instrument screen: target and Play/Record bar on top, slim instrument chips, and big expanding pads or scale keys with the live visualiser. Switching target block, Record speed and Strudel pattern moves sit in one tidy Setup bottom sheet opened from the Setup button.
- **Matching monitors and a desktop phone chip (Phone & MIDI):** Desktop’s live input monitor mirrors the phone’s exact scale keys or visible drum rows in the same order. While a phone is connected, a small Phone chip appears in the desktop Studio top bar to reopen MIDI & phone without hunting through More.
- **New Patterns & Strudel area and Patterns & code route in Learn (Learn):** Six new hands-on lessons (Rhythm in words, Brackets and holds, Evenly spread, Fast reverse stereo, Chance and change, and the project Your pattern loop) teach mini-notation and Strudel transformations on real code blocks. Every lesson draws a 3-cycle pattern preview from real queryArc so you can see loops change across bars.
- **Cleaner Learn map and readable In Strudel cards (Learn):** Learn’s map now has area filter pills to focus on one topic or browse all 6 areas in balanced columns, and lessons are no longer greyed out to look locked. The In Strudel card on grid lessons wraps cleanly instead of clipping code, and Strudel lessons edit the real pattern directly.

## 26 December 2026 — Latest

### Built on Strudel, live code, and your phone as a MIDI controller

Strudel is now Loopbox’s only sound engine. The whole song can be read and edited as Strudel code, every block speaks Strudel patterns, and a phone can pair by scanning a QR code to play and record into desktop blocks.

- **Strudel is the only sound engine (Engine):** Tone.js is gone. Loopbox’s synths, bass, piano, guitar, chords, drums, sound packs and effects play through Strudel and superdough. Echo and room tails now follow track mute, solo and volume, and the new Stop effect gives a tape-stop slowdown.
- **Timeline / Code switch & live Strudel visualisers (Code & Strudel):** Flip Studio between Timeline and Code to see the whole song as setcpm, named const loops and arrange lines. Edit loop lines inline, see which loop is playing, copy the program or open it on strudel.cc. Pianoroll and punchcard views are drawn from real Strudel queryArc events, and code blocks on the timeline draw their actual code notes.
- **Strudel on every block — starters, Pattern moves and live code (Code & Strudel):** Open any block’s menu for Strudel code (or tap Strudel in the notes header). Pick from 21 curated patterns, write code with live validation (mistakes keep the last working pattern playing), or tap Pattern moves — fast(2), slow(2), rev, ply(2), palindrome, euclid, struct, mask, degradeBy, swingBy, late/early, jux(rev) and every/firstOf — and watch real queryArc events change.
- **Clean two-device bridge — QR pair and synced Play / Blocks / Code tabs (Phone & MIDI):** More → MIDI & phone is a clean bridge hub with a QR code to scan with your phone camera. The phone has one shared transport bar and three clear tabs: Play (keys, pads, chords and visualiser), Blocks (live pattern mirror, block switching and Record speed) and Code (Strudel pattern moves). It uses WebRTC when direct links work and an ordered HTTPS relay when networks block them, and Play and Record state are always confirmed by desktop.
- **Matching keys, pads and monitors on both screens (Phone & MIDI):** Phone keys are the exact 8 scale rows of the block selected on desktop, in the same top-to-bottom order with matching note labels — and desktop’s live input monitor shows those same rows in the same order so lights match 1:1. Drum pads match only desktop’s visible kit rows. Recording writes into desktop’s loop recorder with Undo, plus native Web MIDI for hardware keyboards.
- **Learn shows the Strudel pattern as you learn (Learn):** Lessons show a live "In Strudel" pattern card that updates as you change notes, with a mini-notation legend, Copy button and new Strudel glossary terms.

## 7 December 2026

### Learn rebuilt and open to everyone

A clearer Learn map, lesson routes and note keys built from the Studio’s own grids.

- Learn opened on loopbox.party with a rebuilt course map, routes and in-lesson keys.
- Google Analytics now loads only after you press Allow on the cookie consent card.
- Direction confirmed to build Loopbox’s sound engine on open-source Strudel (AGPL).

## 26 November 2026

### My songs, sharing, WAV download and style starters

Save and share songs without an account, plus deeper sound and effects.

- My songs library, share links carried in the URL, song files and WAV download.
- Procedural instruments, strings and the effects engine.
- Style starters, held notes on number keys, Surprise me and Studio polish.
- Send feedback and wishlist votes.

## 16 November 2026

### The redesigned Loopbox launches

A new home page, timeline Studio and Learn replace the classic app.

- New block-based timeline Studio designed phone-first.
- Songs stay on your device with nothing to install.

