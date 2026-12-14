# From a click to a sound

Try a small experiment in Studio. Put a note in an empty bar, copy the bar and move one note in the copy. Undo once. The original bar should sound the same throughout.

## 1. Represent the music

[Song, Track and Block](../web/src/core/song/types.ts) are plain data. A song holds tempo, key, scale, meter and tracks. A track chooses an instrument and sound. Its blocks are ordered by starting bar and cannot overlap on the same track.

A block has a zero-based start bar, length in bars, on/off state and pattern. Its grid may override the song's default steps per bar. A two-bar block on a 16-step grid has 32 steps. Step 16 is the beginning of its second bar. It means the same musical time as step 8 on an eight-step grid.

[Patterns](../web/src/core/patterns.ts) represent drum rows and pitched notes differently. For a bass note that extends over multiple steps, use [the note helpers](../web/src/core/notes.ts) to distinguish an onset from a sustained note. Retriggering every occupied step changes the sound.

## 2. Edit without changing the original

| Stage | What to follow |
| --- | --- |
| Input | [NotesEditor.svelte](../web/src/workspaces/song/NotesEditor.svelte) connects [StepGrid](../web/src/kit/StepGrid.svelte) and keyboard recording to `cmd.step`. Recording uses `recordStepAt` to translate playback position into a step. |
| Command | [state/commands.ts](../web/src/state/commands.ts) calls `change(commands.step, …)`. The command describes the action and how changes from one gesture should group for undo. |
| Musical change | [core/song/commands.ts](../web/src/core/song/commands.ts) calls `setStep` in [actions.ts](../web/src/core/song/actions.ts). A copied pattern can share the old data until one copy is edited. |
| Session | [Session.apply](../web/src/core/session.ts) compares the old and new song references. An unchanged reference produces no undo entry. A change records the old song, updates playback and listeners, and schedules a save if the session has a saver. |
| Screen | [The Studio store](../web/src/state/song.svelte.ts) mirrors the session. [Timeline](../web/src/workspaces/song/Timeline.svelte) and the note editor display the new state. |

This is why edits return a new song. In-place mutation could change both copies and the earlier undo state.

## 3. Play it or export it

[Sequencer.advance](../web/src/core/audio/sequencer.ts) decides which musical events belong at each clock step. For grids of 12 and 16 steps per bar the common resolution is 48, so both rhythms line up. A note edit can take effect on the next step. A block mute waits for a bar boundary.

[Player](../web/src/core/audio/player.ts) schedules the events through [the audio engine](../web/src/core/audio/engine.ts). [Instruments](../web/src/core/audio/instruments/index.ts) register the available voices. [Effects](../web/src/core/audio/effects) process those voices. [Playback state](../web/src/state/playback.svelte.ts) connects the transport and visible playhead to the session.

For a WAV, [renderWav](../web/src/core/audio/render.ts) creates an offline stereo context, uses the player for the selected range and passes both channels to [encodeWav](../web/src/core/audio/wav.ts). The export includes the last selected bar and leaves time for decays. The renderer restores the live context in a `finally` block. A WAV is a recording. Use a file or a share link when someone should be able to edit the notes.

## 4. Save, share and reopen

| Destination | What is stored | Implementation |
| --- | --- | --- |
| My songs | IndexedDB database `loopbox`, object store `song`. The library holds the current ID and song cards. Individual tracks are stored separately. | [Storage adapter](../web/src/platform/storage.ts), [library](../web/src/core/song/library.ts) and [saver](../web/src/core/song/persist.ts) |
| Song file | A text envelope with a format number and one packed song. | [File reader and writer](../web/src/core/song/file.ts) |
| Share link | A compact representation of the song in the URL fragment. The link itself gives its recipient a copy. | [Share codec](../web/src/core/song/share.ts) and [stable IDs](../web/src/core/song/ids.ts) |
| Lesson progress | The current route, lesson state and in-progress project in browser storage under `loopbox.learn.v4`. | [Learn progress](../web/src/learn/progress.ts) |

The [reader](../web/src/core/song/read.ts) checks incoming song data. A shared song enters Studio as a visitor. Playing alone leaves My songs unchanged. Keeping it or making the first edit adds a local copy. If another tab saves the open song, the Studio store pauses saving until the person chooses a version.

## 5. Hear the same sound in a lesson

[LearnAudio](../web/src/learn/audio.ts) owns a separate session. On the Start here route, [the project rules](../web/src/learn/course/yoursong.ts) select the part to keep from each exercise. For example, `hits-rests` brings the kick pattern into four bars while preserving the other drum rows. `short-tune` brings in the lead.

When someone saves a project, [forStudio and saveToMySongs](../web/src/learn/songbook.ts) convert the lesson grid to a Studio grid and add a new library entry. They preserve the previously open song and notify other tabs. Simply returning to Studio leaves the exercise in Learn.

See the [development guide](development.md) for focused tests and the [repository map](architecture.md) for other entry points.
