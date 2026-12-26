<!--
  The bar under the top bar (docs/redesign/07): only there when something about the open song
  needs a choice. One at a time, most urgent first:
    - changed in another tab: this tab has stopped saving; load that version or keep mine
    - a shared song: not saved until "Keep it" (or the first edit); Close goes back
    - not saved: storage is full or blocked; "Save as file" keeps a copy. Goes once a save works
-->
<script lang="ts">
  import { fileName, FILE_EXTENSION, songFile } from '../core/song/file';
  import Icon from '../kit/Icon.svelte';
  import { messages } from '../kit/messages.svelte';
  import { saveFile } from '../platform/files';
  import { cmd } from '../state/commands';
  import { songStore } from '../state/song.svelte';

  let { layout }: { layout: 'phone' | 'desktop' } = $props();

  const kind = $derived(songStore.otherTab ? 'tab' : songStore.visiting ? 'visit' : songStore.saveError ? 'warn' : null);
  const title = $derived(songStore.song.title?.trim() || 'Untitled song');

  function file(): void {
    const s = songStore.song;
    const ok = saveFile(fileName(s, FILE_EXTENSION), new Blob([songFile(s)], { type: 'application/octet-stream' }));
    messages.show(ok ? 'Song file saved' : 'This browser would not save the file either.', { kind: ok ? 'info' : 'warn' });
  }
</script>

{#if kind}
  <div class="wrap {layout}">
    {#if kind === 'visit'}
      <div class="bar visit" role="status" data-song-bar="visit">
        <div class="w">Shared song: {title}<small>Not saved. Your songs are not changed.</small></div>
        <button type="button" class="b ghost" data-shared-close data-help="Closes the shared song and goes back to the song you had open. Nothing is saved." data-help-title="Close" onclick={() => cmd.closeShared()}>Close</button>
        <button type="button" class="b keep" data-shared-keep data-help="Adds this song to My songs so you can change it. Your other songs stay as they are." data-help-title="Keep it" onclick={() => cmd.keepShared()}>Keep it</button>
      </div>
    {:else if kind === 'warn'}
      <div class="bar warn" role="alert" data-song-bar="not-saved">
        <Icon name="warn" size={18} />
        <div class="w">Not saved<small>Your browser’s storage is full or blocked.</small></div>
        <button type="button" class="b" data-not-saved-file data-help="Saves the song as a file on this device, so nothing is lost. This bar goes away once saving works again." data-help-title="Save as file" onclick={file}><Icon name="file" />Save as file</button>
      </div>
    {:else}
      <div class="tabbed" role="alert" data-song-bar="other-tab">
        <div class="bar info">
          <Icon name="tabs" size={18} />
          <div class="w">Changed in another tab<small>This tab has stopped saving.</small></div>
        </div>
        <div class="two">
          <button type="button" class="b" data-tab-theirs data-help="Opens the version saved in the other tab. The changes made here since are dropped." data-help-title="Load that version" onclick={() => void songStore.loadTheirs()}>Load that version</button>
          <button type="button" class="b" data-tab-mine data-help="Saves this tab’s song over the other tab’s version." data-help-title="Keep mine" onclick={() => songStore.keepMine()}>Keep mine</button>
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .wrap { padding: 8px 16px 0; }
  .wrap.desktop { padding: 10px 20px 0; }
  .bar { display: flex; align-items: center; gap: 10px; border-radius: 12px; padding: 8px 8px 8px 12px; font-weight: 700; font-size: 13px; }
  .w { flex: 1; min-width: 0; line-height: 1.3; }
  .w small { display: block; font-weight: 400; font-size: 12px; }
  .visit { background: var(--ink); color: var(--paper); }
  .warn { background: color-mix(in srgb, var(--t-orange) 30%, var(--card)); color: var(--ink); border: 1.5px solid var(--t-orange); }
  .info { background: var(--card); color: var(--ink); border: 1.5px solid var(--edge); }
  .b {
    display: inline-flex; align-items: center; gap: 6px; flex: none;
    min-height: 34px; padding: 6px 10px; border-radius: 10px;
    border: 1.5px solid var(--ink); background: var(--card); color: var(--ink);
    font: 700 13px var(--font-ui); cursor: pointer;
  }
  .visit .ghost { background: transparent; color: var(--paper); border-color: color-mix(in srgb, var(--paper) 45%, transparent); }
  .visit .keep { background: var(--hot); color: #2c3352; border-color: var(--hot); }
  .tabbed { display: flex; flex-direction: column; gap: 6px; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .two .b { justify-content: center; }
  .desktop .tabbed { flex-direction: row; align-items: stretch; }
  .desktop .tabbed .bar { flex: 1; }
  .desktop .two { display: flex; }
</style>
