<!-- What the reader had to repair when a song was opened, in plain words (docs/redesign/07, "The repairing reader"). -->
<script lang="ts">
  import { songStore } from '../state/song.svelte';
</script>

<div class="notices" data-notices>
  <ul>
    {#each songStore.notices as n, i (i)}
      <li>{n.what}</li>
    {/each}
  </ul>
  <p class="t-sub">{songStore.visiting ? 'The link itself is not changed, so nothing is lost.' : 'A copy of the song as it was is kept, so nothing is lost.'}</p>
</div>

<style>
  .notices { display: flex; flex-direction: column; gap: var(--s-3); max-width: 380px; }
  ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: var(--s-1); font-size: 14px; line-height: 1.5; }
</style>
