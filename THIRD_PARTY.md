# Third-party notices

## Sound engine and pattern language

- [Strudel](https://codeberg.org/uzu/strudel) (`@strudel/core`, `@strudel/mini`, `@strudel/tonal` and related packages, plus `superdough`) is distributed under the **GNU Affero General Public License v3.0 or later** (AGPL-3.0-or-later).
  Copyright (C) 2022–2025 Strudel contributors (<https://codeberg.org/uzu/strudel>). Source: <https://codeberg.org/uzu/strudel>.
- [Acorn](https://github.com/acornjs/acorn) (`acorn`, used to read pattern syntax safely) is distributed under the MIT license.
- Loopbox's own code is distributed under the GNU Affero General Public License v3.0 (`AGPL-3.0-only`, see [LICENSE](LICENSE)). Source repository: <https://github.com/Parth-Dave/loopbox>.

## Local voice samples

Loopbox serves a set of locally hosted, single-hit CC0 voice samples from `/voices/`. Their per-file sources and licences are listed in [`web/static/voices/credits.txt`](web/static/voices/credits.txt). Missing sample files fall back to Loopbox's synthesized voices.

## Interface and fonts

- [Svelte](https://svelte.dev/) is distributed under the MIT license. Exact dependency versions are in `package-lock.json`, and each package in `node_modules` carries its own licence file. The production build also writes dependency license texts to `dist/third-party-licenses.md` (via Vite's `build.license` option).
- Fonts via `@fontsource/archivo`, `@fontsource/bowlby-one` and `@fontsource/space-mono` are under the SIL Open Font License, version 1.1.
