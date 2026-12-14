<!-- The recent changes, newest first. Pressing one takes back it and everything after it (D2). -->
<script lang="ts">
  import Icon from '../kit/Icon.svelte';
  import MenuItem from '../kit/MenuItem.svelte';
  import { panels } from '../kit/panels.svelte';
  import { cmd } from '../state/commands';
  import { songStore } from '../state/song.svelte';

  const shown = $derived(songStore.undoNames.slice(0, 12));
</script>

<div class="list" data-undo-list>
  {#each shown as words, i (i)}
    <MenuItem
      onclick={() => {
        panels.close();
        cmd.undo(i + 1);
      }}
      detail={i === 0 ? 'last change' : `${i + 1} steps back`}
    >{words || 'A change'}</MenuItem>
  {/each}
  {#if songStore.undoNames.length > shown.length}
    <p class="t-sub more"><Icon name="more" size={14} />{songStore.undoNames.length - shown.length} older steps</p>
  {/if}
</div>

<style>
  .list { display: flex; flex-direction: column; min-width: 240px; }
  .more { display: flex; align-items: center; gap: var(--s-1); padding: var(--s-2) var(--s-3) var(--s-1); }
</style>
