/* Download as audio (FLOW-32): renders the open song, or some of its bars, into a WAV and saves it.
   The steps are shown in the Download panel, which can be closed: the work carries on and a
   message says when the file is saved. The live sound waits meanwhile (Session.holdSound). */
import { renderWav, type RenderRange } from '../core/audio/render';
import { fileName } from '../core/song/file';
import { messages } from '../kit/messages.svelte';
import { saveFile } from '../platform/files';
import { tone } from '../platform/tone';
import { songStore } from './song.svelte';

export type DownloadStep = 'idle' | 'ready' | 'playing' | 'writing' | 'saving' | 'done' | 'failed';

class Download {
  step = $state<DownloadStep>('idle');
  /** Bars played into the file so far, and in all. */
  bar = $state(0);
  bars = $state(0);
  private run = 0;

  get busy(): boolean {
    return this.step === 'ready' || this.step === 'playing' || this.step === 'writing' || this.step === 'saving';
  }

  /** Renders and saves. Resolves when it is saved, failed or cancelled. */
  async start(range: RenderRange): Promise<void> {
    if (this.busy) return;
    const run = ++this.run;
    const song = songStore.song;
    const name = fileName(song, '.wav');
    this.bars = range.to - range.from + 1;
    this.bar = 0;
    this.step = 'ready';
    songStore.session.holdSound(true);
    // Let the panel show its first step before the work takes the main thread.
    await new Promise((r) => setTimeout(r, 30));
    try {
      const wav = await renderWav(tone, song, range, {
        onBar: (done) => {
          if (run !== this.run) return;
          this.step = 'playing';
          this.bar = done;
        },
      });
      if (run !== this.run) return;
      this.step = 'writing';
      await new Promise((r) => setTimeout(r, 30));
      const blob = new Blob([wav], { type: 'audio/wav' });
      this.step = 'saving';
      if (!saveFile(name, blob)) throw new Error('save refused');
      this.step = 'done';
      messages.show(`Saved ${name}`, { kind: 'done' });
    } catch {
      if (run !== this.run) return;
      this.step = 'failed';
      messages.show('The download did not work. Try again, or try fewer bars.', { kind: 'warn' });
    } finally {
      songStore.session.holdSound(false);
    }
  }

  /** Stops waiting for the file: nothing is saved. */
  cancel(): void {
    if (!this.busy) return;
    this.run += 1;
    this.step = 'idle';
    songStore.session.holdSound(false);
  }

  /** Back to the start page of the panel. */
  reset(): void {
    if (!this.busy) this.step = 'idle';
  }
}

export const download = new Download();
