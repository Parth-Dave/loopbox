# Loopbox

[![Loopbox. Make a beat in your browser. Nothing to install.](web/static/og-home.png)](https://loopbox.party/)

**[Open Studio](https://loopbox.party/studio) · [Write a tune](https://loopbox.party/learn?lesson=short-tune) · [Try a rhythm lesson](https://loopbox.party/learn?lesson=hits-rests) · [Contribute](CONTRIBUTING.md)**

Have a tune stuck in your head? Click a square for the first note. If the next note goes up, click a square higher up. Press play, move a note, and listen again.

Loopbox is a browser music studio for beginners, built on the [Strudel](https://codeberg.org/uzu/strudel) pattern engine with Loopbox's own sound pack (AGPL-3.0). You can start with an empty bar, take apart one of seven starter songs, or follow a lesson. The lessons use the same grid and sounds as Studio. They run in their own session so you can experiment without losing your song.

- **Build a beat.** Place drum hits, record notes with number keys, and layer bass, chords and melody.
- **Turn it into a song.** Copy a bar, change the ending and arrange sections. Try an effect on a single hit or a whole track.
- **Share something playable.** Send an editable song link, save a `.loopbox` file, or export a stereo WAV.
- **Patterns & Strudel lessons in Learn.** Seven new hands-on lessons teach mini-notation, brackets, Euclidean rhythms and pattern transformations on real Strudel code blocks with multi-cycle queryArc previews.
- **Calm Studio & one-screen phone instrument.** One desktop Timeline · Mix · Code switch and inline block Steps | Code inspector; phone MIDI controller shows one touch Play screen plus a single Setup sheet.
- **Code view & Strudel pattern moves.** Switch Studio between Timeline and Code to see and edit the song's Strudel program, draw real `queryArc` pianoroll/punchcard visualisers, and apply Strudel transformations (`fast(2)`, `rev`, `euclid`, `struct`, `jux(rev)` and more) to blocks.
- **Phone & MIDI controller.** Pair a phone with a QR code or link to play exact scale rows and visible drum pads on desktop, record into desktop's loop recorder, apply Strudel moves and share live transport state; connect hardware MIDI keyboards with Web MIDI.
- **What's new & Changelog.** A built-in release notes and changelog page at [`/whats-new`](https://loopbox.party/whats-new).
- **Code view & Strudel pattern moves.** Switch Studio between Timeline and Code to see and edit the song's Strudel program, draw real `queryArc` pianoroll/punchcard visualisers, and apply Strudel transformations (`fast(2)`, `rev`, `euclid`, `struct`, `jux(rev)` and more) to blocks.
- **Phone & MIDI controller.** Pair a phone with a QR code or link to play exact scale rows and visible drum pads on desktop, record into desktop's loop recorder, apply Strudel moves and share live transport state; connect hardware MIDI keyboards with Web MIDI.
- **What's new & Changelog.** A built-in release notes and changelog page at [`/whats-new`](https://loopbox.party/whats-new).

Songs and lesson progress stay in the current browser. Save a file before clearing site data. Anyone with a share link can open the song it contains.

## Run locally

Use Node.js 24 and npm. From a checkout of this repository, run

```sh
npm ci
npm run dev
```

Open [Studio](http://127.0.0.1:5173/studio) or [Learn](http://127.0.0.1:5173/learn). Press play to start audio. You can edit, take lessons, save and export without an account, API keys or a server database.

This repository builds a standalone static app. The browser handles playback, editing, lesson progress, file import and WAV export. The build also emits a self-contained `/controller` phone controller page (`dist/controller.html`) and `/whats-new` / `/changelog` pages.

## How it works

- [Repository map](docs/architecture.md) — where the pages live and which modules can import each other.
- [From a click to a sound](docs/song-lifecycle.md) — follow one note through undo, playback, local saves and sharing.
- [Development guide](docs/development.md) — change a lesson or a starter, run a focused test and serve the build.

## Where to start

| I want to… | Start here |
| --- | --- |
| Write a lesson | [Course outline](web/src/learn/course/outline.ts) and [lesson types](web/src/learn/course/types.ts) |
| Make a starter song | [Styles](web/src/core/song/styles.ts) and [style catalog](web/src/core/song/style-catalog.ts) |
| Change a sound | [Instruments](web/src/core/audio/instruments) and [effects](web/src/core/audio/effects) |
| Work on the interface | [UI kit](web/src/kit), [Studio workspaces](web/src/workspaces) and [Learn](web/src/learn) |
| Fix a bug | [Development guide](docs/development.md) and [test instructions](CONTRIBUTING.md#checks) |

## License

Loopbox is available under the [GNU Affero General Public License, version 3](LICENSE) (AGPL-3.0-only). See [third-party notices](THIRD_PARTY.md) for the fonts and libraries.

> **Note:** This public repository is the static browser build. The feedback, visit-metrics, analytics and phone-pairing signaling/relay endpoints (`/api/rtc/*`) on loopbox.party run on a Cloudflare Worker with D1 that is not part of this repository. In a purely static deployment Studio, Code view, Learn, My songs, share links, WAV export and Web MIDI all work locally; the `/controller` page loads anywhere, while pairing a phone over the internet needs a host running those `/api/rtc/*` endpoints.
