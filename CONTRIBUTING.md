# Contributing to Loopbox

A lesson that trips you up is a useful bug report. Tell us what you were trying to play, what you clicked and what you heard. If you can, include a tiny example song you are comfortable making public.

Start with the [repository map](docs/architecture.md) and the [walkthrough of a song edit](docs/song-lifecycle.md).

## Your first change

1. Fork the repository, clone your fork and run `npm ci` with Node.js 24.
2. Start `npm run dev`. Try the change with a mouse and a narrow touch layout. A phone-sized browser window with a mouse can still select the desktop controls.
3. Keep each pull request focused on one change. Include a test that fails without the fix when possible.
4. In the pull request, explain what changes for the person making music, how you checked it and what still needs review. Include screenshots for layout changes. For sound changes, describe how to hear the difference with the same notes, tempo and volume.

For a new instrument, file format change or large interface change, open an issue first so we can discuss how it fits existing songs. Use original musical examples and include the license and source for any third-party assets.

## Checks

```sh
npm run check
npx playwright install chromium
npm run test:flows
```

The first command checks import boundaries, motion styles, TypeScript and Svelte, runs the unit tests, builds the app and checks the files in `dist/`. The second downloads the browser for the flow tests. On Linux you may also need browser system packages.

The flow suite starts its own preview on port 4176. Stop other previews on that port. For a quick pass while editing a lesson, run

```sh
npm run test:unit -- tests/unit/learn-course.test.ts
npm run test:flows -- tests/flows/learn.spec.js
```

For additional browser coverage, run `npx playwright install firefox webkit` and then `npm run test:engines`. Run one browser suite at a time. Generated reports and local databases stay out of Git.

## Things worth protecting

- Keep saved songs playable. Add IDs in [ids.ts](web/src/core/song/ids.ts) without renumbering old ones. Check old links and undo after changing the song format.
- Keep lesson playback independent of the song in Studio. Check that leaving an exercise returns to the original song.
- Keep the grid usable without color alone. Preserve keyboard navigation, accessible labels and touch targets.
- Leave credentials, private recordings and personal details out of issues, commits and screenshots.

For a private security report, see [SECURITY.md](SECURITY.md). Contributions are made under the [project license](LICENSE).
