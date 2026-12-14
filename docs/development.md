# Development guide

For the layout of the code, see the [repository map](architecture.md). For playback, storage and sharing, see [From a click to a sound](song-lifecycle.md).

## Start the app

Use Node.js 24 and run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open [the local app](http://127.0.0.1:5173/). Press Play once to enable browser audio. Local saves belong to a browser origin. The development and preview servers use different ports, so they have separate song libraries. Download a song file to move a test case between them.

## Change a lesson

Try [Write a tune](http://127.0.0.1:5173/learn?lesson=short-tune) and follow its ID through the course.

1. Find `short-tune` in [outline.ts](../web/src/learn/course/outline.ts). This file defines lesson order, topics and routes. Preserve existing IDs because links and saved progress use them.
2. Locate the ID in [the lesson collections](../web/src/learn/course). [index.ts](../web/src/learn/course/index.ts) joins the collections to the outline. A missing lesson definition fails when the catalog loads.
3. Use [the lesson types](../web/src/learn/course/types.ts) to shape Listen, Learn and Try. A normal lesson ends with Check. A project can end with Save. Make the action clear enough to try with the sound on and the screen at phone width.
4. If the exercise contributes to the learner's song, inspect the matching rule in [yoursong.ts](../web/src/learn/course/yoursong.ts). It should preserve the parts made earlier.
5. Test the direct link, the map entry and resuming after a reload. Include an incorrect attempt as well as a correct one.

```sh
npm run test:unit -- tests/unit/learn-course.test.ts tests/unit/learn-music.test.ts
npm run test:flows -- tests/flows/learn.spec.js
```

## Change a starter

Open Studio and choose **More → Start a new song**. Preview a style and then open it. Listen to the same section in both places.

- [The style catalog](../web/src/core/song/style-catalog.ts) contains the `STYLES` entries, including written phrases. A phrase uses scale rows and sixteenth-note positions over four bars.
- [startFromStyle](../web/src/core/song/styles.ts) builds the editable song. [StylePicker](../web/src/workspaces/song/StylePicker.svelte) handles selection and previews.
- Check that muting a block, changing a note, undoing and reopening a share link all preserve the intended arrangement.

```sh
npm run test:unit -- tests/unit/notes-styles.test.ts tests/unit/share.test.ts
npm run test:flows -- tests/flows/notes-styles.spec.js
```

## Change a sound

Start with [the instrument registry](../web/src/core/audio/instruments/registry.ts) and an existing voice. A new timbre that uses an existing voice can usually be a preset. For a different synthesis method, follow the registration imports in [instruments/index.ts](../web/src/core/audio/instruments/index.ts). Keep IDs stable across saved songs and check [the share ID table](../web/src/core/song/ids.ts).

Listen at [the sound check page](http://127.0.0.1:5173/#soundcheck) and in a song. Compare the live loop with a WAV exported from the same bars. Pay attention to held notes, release tails and the first note after a loop wraps.

## Run and serve the build

| Command | Purpose |
| --- | --- |
| `npm run check` | Check layers, motion, types, unit tests, the preview build and public file boundaries |
| `npm run test:flows` | Build a new preview on port 4176 and run Chromium at phone and desktop sizes |
| `npm run test:engines` | Run the additional WebKit and Firefox projects |
| `npm run build` then `npm run preview` | Inspect a preview at [port 4173](http://127.0.0.1:4173/) |
| `npm run build:live` then `npm run check:public` | Build indexable pages and check the output before hosting |

Install the [test browsers](../CONTRIBUTING.md#checks) before running the flows. Run one suite at a time. The [static site test](../tests/flows/static.spec.js) checks that the three main pages work with only same-origin static requests.

Serve **only the contents of `dist/`** at the origin root. Serve `index.html` for `/` and `/learn`, and `studio.html` for `/studio`. Preserve query strings for lesson links. The [redirects](../web/static/_redirects) and [headers](../web/static/_headers) describe the intended behavior for hosts that support those files. Test direct navigation to both pages after a hard reload. The browser handles the shared-song fragment.

## Settings for a fork

No environment file is required. To change the source or contact links, copy [web/.env.example](../web/.env.example) to `web/.env.local` and restart Vite. Use an HTTPS URL for the source and community links. Keep secrets out of this file.

Before publishing a fork, update the canonical URL, social card URLs and artwork in [web/index.html](../web/index.html), [vite.config.mts](../vite.config.mts) and [web/static](../web/static). The Studio page generator looks for exact home-page metadata strings, so change both files together. Verify both generated pages and keep the font and dependency notices with the build.
