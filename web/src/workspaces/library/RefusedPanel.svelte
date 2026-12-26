<!--
  When a shared song cannot open (docs/redesign/07, "Opening a shared song", step 2): the reason in
  plain words and what to try. The song that was open stays open behind it.
-->
<script lang="ts">
  import type { Refusal } from '../../core/song/read';
  import Button from '../../kit/Button.svelte';
  import Icon from '../../kit/Icon.svelte';
  import { panels } from '../../kit/panels.svelte';
  import OpenSharedPanel from './OpenSharedPanel.svelte';

  let { reason, from = 'paste' }: { reason: Refusal; from?: 'link' | 'paste' | 'file' } = $props();

  const what = $derived(from === 'file' ? 'file' : 'link');
  const WORDS: Record<Refusal, (w: string) => [string, string]> = {
    'cut-off': (w) => [`This ${w} is incomplete`, `Part of it is missing, so the song cannot open. Ask for the ${w} again, or ask for the song as a file.`],
    'not-a-song': () => ['This is not a Loopbox song', 'Check that all of it was copied, or ask for the song as a file.'],
    'too-big': () => ['This song is too big to open from a link', 'Ask for the song as a file instead.'],
    newer: () => ['This song needs a newer Loopbox', 'Reload and try again.'],
    'nothing-playable': () => ['Nothing in this song could be read', 'Ask for the song again, or ask for it as a file.'],
    empty: () => ['There is nothing to open', 'Paste a link or a code first.'],
  };
  const words = $derived(WORDS[reason](what));
</script>

<div class="refused" role="alertdialog" aria-labelledby="refused-h" data-refused={reason}>
  <svg class="ill" viewBox="0 0 56 56" aria-hidden="true">
    <rect x="6" y="14" width="18" height="30" rx="5" fill="var(--t-cobalt)" />
    <rect x="28" y="14" width="10" height="30" rx="5" fill="var(--t-cobalt)" opacity=".45" />
    <path d="M42 14l8 30" stroke="var(--hot)" stroke-width="3" stroke-linecap="round" stroke-dasharray="4 4" />
  </svg>
  <h4 id="refused-h">{words[0]}</h4>
  <p>{words[1]}</p>
  <div class="two">
    {#if reason === 'newer'}
      <Button data-help="Loads the newest Loopbox. Your songs stay as they are." data-help-title="Reload" onclick={() => location.reload()}>Reload</Button>
    {:else}
      <Button
        data-refused-again
        data-help="Back to the box where you paste a link or a code."
        data-help-title="Paste again"
        onclick={() => panels.open({ id: 'open-shared', title: 'Open a shared song', component: OpenSharedPanel, size: 'panel' })}
      ><Icon name="paste" />Paste again</Button>
    {/if}
    <Button variant="primary" data-refused-ok onclick={() => panels.close()}>OK</Button>
  </div>
</div>

<style>
  .refused { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; padding: 18px 8px 8px; max-width: 340px; }
  .ill { width: 56px; height: 56px; }
  h4 { margin: 0; font-size: 19px; font-weight: 700; }
  p { margin: 0; font-size: 14px; line-height: 1.45; color: var(--mute); }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; width: 100%; margin-top: 8px; }
  .two :global(.btn) { gap: 8px; }
</style>
