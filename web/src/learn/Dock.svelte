<!-- The lesson dock: Back and Next where the Studio keeps Play. On a phone, a page with a song
     has the Studio's big Play between them (docs/redesign/18, R4). -->
<script lang="ts">
  import Button from '../kit/Button.svelte';
  import Icon from '../kit/Icon.svelte';
  import PlayButton from '../kit/PlayButton.svelte';
  interface Side { label: string; onclick: () => void; disabled?: boolean }
  let { back, next, play }: { back?: Side; next?: Side & { arrow?: boolean }; play?: { playing: boolean; onclick: () => void } } = $props();
</script>

<div class="dock" class:withplay={!!play} data-dock>
  {#if back}<Button disabled={back.disabled} data-back data-help="Goes back a page." data-help-title={back.label} onclick={back.onclick}>{back.label}</Button>{/if}
  {#if play}<PlayButton playing={play.playing} help="Plays this page's song, or stops it. It loops while you change things." onclick={play.onclick} />{/if}
  {#if next}
    <span class="grow"><Button variant="primary" disabled={next.disabled} data-next data-help="Goes on to the next page." data-help-title={next.label} onclick={next.onclick}>{next.label}{#if next.arrow !== false}<Icon name="arrow" />{/if}</Button></span>
  {/if}
</div>

<style>
  .dock {
    position: sticky; bottom: 0; z-index: 2;
    margin: auto -16px 0; padding: 12px 16px calc(16px + env(safe-area-inset-bottom, 0px));
    border-top: 2px solid var(--edge); background: var(--paper);
    display: flex; gap: 10px; align-items: stretch;
  }
  .grow { flex: 1; display: flex; }
  .grow :global(button) { flex: 1; }
  .withplay .grow { flex: none; }
  .withplay :global(.btn) { min-height: 54px; }
  @media (min-width: 900px) {
    .dock { margin: auto 0 0; padding: 14px 0 18px; justify-content: space-between; }
    .grow { flex: none; }
    .grow :global(button) { flex: none; }
  }
</style>
