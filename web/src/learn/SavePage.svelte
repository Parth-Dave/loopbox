<!-- A project's fourth page: the song as it stands, and Save to My songs, which keeps a copy for
     the Studio. The lesson does not open the Studio. -->
<script lang="ts">
  import type { Song } from '../core/song/types';
  import Button from '../kit/Button.svelte';
  import Icon from '../kit/Icon.svelte';
  import type { LearnAudio, LearnPlayback } from './audio';
  import Part from './Part.svelte';
  import { saveToMySongs } from './songbook';

  let { song, title, audio, playback }: { song: Song; title: string; audio: LearnAudio | null; playback: LearnPlayback } = $props();
  let state = $state<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const mine = $derived(playback.playing && playback.tag === 'save' ? playback : null);

  async function save(): Promise<void> {
    state = 'saving';
    state = (await saveToMySongs(song, title)) ? 'saved' : 'failed';
  }
</script>

<div class="save" data-save-page>
  <h3 class="lh">Keep your song</h3>
  <p class="lp">Here is the song you made. <b>Save to My songs</b> keeps a copy in the Studio, where you can open it later and keep going.</p>
  <Part part={{ part: 'lane' }} {song} playback={mine} {audio} />
  <div class="acts">
    <Button small onclick={() => (mine ? audio?.stop() : void audio?.play(song, 'reference', false, 'save'))}><Icon name={mine ? 'stop' : 'play'} />{mine ? 'Stop' : 'Play'}</Button>
    <Button variant="primary" disabled={state === 'saving' || state === 'saved'} data-save onclick={save}>{state === 'saved' ? 'Saved to My songs' : 'Save to My songs'}</Button>
  </div>
  {#if state === 'saved'}<p class="status" data-saved>Saved as "{title}". It is in My songs in the Studio.</p>{/if}
  {#if state === 'failed'}<p class="status">This browser would not store the song. Try again, or carry on without saving.</p>{/if}
</div>

<style>
  .save { display: flex; flex-direction: column; gap: 14px; padding-bottom: 16px; }
  .acts { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
</style>
