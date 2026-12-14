<!--
  The small tick by the song's name (D7): it pops each time the song is saved in this
  browser. If saving failed it turns into a warning; the message bar says what to do.
-->
<script lang="ts">
  import Icon from '../kit/Icon.svelte';
  import { songStore } from '../state/song.svelte';

  let { words = false }: { words?: boolean } = $props();
  const failed = $derived(!!songStore.saveError);
</script>

<!-- Nothing is shown until the song is kept in My songs: an untouched first song is not saved yet. -->
{#if songStore.currentId !== null || failed}
{#key songStore.saves}
  <span
    class="saved"
    class:failed
    class:fresh={songStore.saves > 0}
    role="status"
    aria-label={failed ? 'Not saved' : 'Saved in this browser'}
    data-saved={failed ? 'no' : 'yes'}
    data-help="A tick means the song is kept in this browser, so it is here next time. It saves after every change."
    data-help-title="Saved"
  ><i><Icon name={failed ? "warn" : "check"} size={9} /></i>{#if words}<span>{failed ? 'Not saved' : 'Saved'}</span>{/if}</span>
{/key}
{/if}

<style>
  .saved { display: inline-flex; align-items: center; gap: 6px; flex: none; }
  .saved i {
    width: 13px;
    height: 13px;
    border-radius: 50%;
    background: var(--t-sage);
    color: var(--deep);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .failed i { background: var(--t-marigold); }
  .fresh i { animation: pop var(--t-move) var(--ease-spring); }
  @keyframes pop {
    from { transform: scale(0.4); }
    to { transform: scale(1); }
  }
</style>
