# Repository map

Loopbox runs in the browser. Vite turns the Svelte pages, TypeScript modules, fonts and static artwork into files a web server can serve directly. Open the [song walkthrough](song-lifecycle.md) to follow one edit through the code, or the [development guide](development.md) to try a change.

## Where to look

| Path | What it owns |
| --- | --- |
| [web/index.html](../web/index.html) | Initial theme, social preview metadata, app mount point and entry script |
| [web/src/main.ts](../web/src/main.ts) | Font and CSS imports, Svelte mount and development hook |
| [web/src/App.svelte](../web/src/App.svelte) | Routing, lazy imports, shared song opening, floating panels and the active Studio layout |
| [web/static](../web/static) | Icons, font files and licenses, social cards, static host redirects and headers |
| [vite.config.mts](../vite.config.mts) | Build flags, page metadata, Studio and What's new/changelog HTML, Strudel licence bundle and output directory (self-contained controller.html is inlined by `scripts/build-controller.mjs`)|
| [scripts](../scripts) | Import boundaries, motion conventions and build output checks |
| [tests/unit](../tests/unit) | Pure music rules, lesson definitions, old song compatibility and storage behavior |
| [tests/flows](../tests/flows) | Playwright interactions on touch and desktop layouts |
| [.github](../.github) | The pull request checks and issue templates |

## What happens when a page opens

[The router](../web/src/kit/route.svelte.ts) watches the path and hash. App chooses a page, closes panels when moving between views, and enables Studio shortcuts only while Studio is active.

| Address | First place to read | What happens |
| --- | --- | --- |
| `/` | [HomePage.svelte](../web/src/home/HomePage.svelte) | Loads the browser's song library for the resume card. App starts loading the Studio module in the background after 1.5 seconds. |
| `/studio` | [studio.ts](../web/src/shell/studio.ts) | Connects sound to the Studio session. [Input detection](../web/src/kit/input.svelte.ts) selects the [phone](../web/src/shell/PhoneShell.svelte) or [desktop](../web/src/shell/DesktopShell.svelte) shell. |
| `/studio#s=…` | [Shared song opening](../web/src/workspaces/library/open.ts) | Waits for the local library, reads the fragment and opens a visitor copy. Older links starting with `/#s=` are routed here. |
| `/learn` | [LearnPage.svelte](../web/src/learn/LearnPage.svelte) | Restores local progress and shows the map, a lesson, practice, the daily round or the glossary. |
| `/learn?lesson=short-tune` | [Lesson.svelte](../web/src/learn/Lesson.svelte) | Opens the matching lesson, then replaces the address with `/learn`. Navigation within the lesson stays on that page. |
| `/whats-new` and `/changelog` | [WhatsNewPage.svelte](../web/src/workspaces/whatsnew/WhatsNewPage.svelte) and [changelog.ts](../web/src/core/changelog.ts) | Release highlights and dated changelog; also served as static `whats-new.html` and `changelog.html`. |
| `/#gallery` and `/#soundcheck` | [Gallery](../web/src/kit/Gallery.svelte) and [SoundCheck](../web/src/dev/SoundCheck.svelte) | Inspect a control in isolation or hear the instruments against repeatable phrases. |

## How the layers fit together

The arrows show selected imports. The [layer check](../scripts/check-layers.js) defines the complete rules.

```mermaid
flowchart TD
    App[App.svelte] --> Home[Home]
    App --> Studio[Studio shells]
    App --> Learn[Lessons]
    Studio --> Editors[Workspaces]
    Editors --> State[Studio state and commands]
    Editors --> Kit[UI kit]
    Home --> State
    Learn --> Kit
    Learn --> Core[Music and song model]
    State --> Core
    Learn --> Platform[Browser and audio adapters]
    State --> Platform
    Platform --> Core
```

- [core](../web/src/core) owns the song, patterns, theory, edits, playback rules and serialization. The caller supplies storage and the audio library. You can test edits without mounting a component.
- [platform](../web/src/platform) connects those interfaces to IndexedDB, file handling and the Strudel sound engine (`platform/strudel`). [kit](../web/src/kit) supplies generic components and input behavior.
- [state](../web/src/state) mirrors a Studio session into Svelte. [workspaces](../web/src/workspaces) contains the timeline, note editor, sound controls, effects, mixer and library. [shell](../web/src/shell) decides where those workspaces appear.
- [learn](../web/src/learn) uses the musical model, kit and platform directly. Its own session lets you change a lesson without editing the open Studio song. [home](../web/src/home) can read both Studio state and Learn progress.

## Where a change belongs

| Example | Change | Check |
| --- | --- | --- |
| A dragged note ends early | [NotesEditor](../web/src/workspaces/song/NotesEditor.svelte) for the gesture, [notes.ts](../web/src/core/notes.ts) for the musical result | [Note and style tests](../tests/unit/notes-styles.test.ts) |
| A hit plays on the wrong beat | [Schedule](../web/src/platform/strudel/schedule.ts) and the Strudel [engine](../web/src/platform/strudel/engine.ts) for pattern timing and audio scheduling | [Playback tests](../tests/unit/playback.test.ts) |
| A lesson accepts the wrong rhythm | [Rhythm questions](../web/src/learn/course/ask-rhythm.ts) and [the comparison logic](../web/src/learn/diff.ts) | [Learn flows](../tests/flows/learn.spec.js) |
| An older shared song opens differently | [Numeric IDs](../web/src/core/song/ids.ts), [share codec](../web/src/core/song/share.ts) and [reader](../web/src/core/song/read.ts) | [Share fixtures](../tests/unit/fixtures/share-strings.json) and [share tests](../tests/unit/share.test.ts) |

When a bug appears on only one layout, check the shell and input handling first. When the same edit fails on both layouts, reproduce it with a unit test in the song model.
