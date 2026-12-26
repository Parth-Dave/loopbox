<!--
  Start-up (docs/redesign/10, D4): while the saved song is read, the paper, the
  wordmark and faint rows show at once instead of a blank page.
-->
<script lang="ts">
  import { input } from '../kit/input.svelte';

  const desktop = $derived(input.layout === 'desktop');
  const rows = 4;
  const bars = $derived(desktop ? 7 : 3);
</script>

<div class="start" class:desktop aria-busy="true" aria-label="Opening your song" data-startup>
  <header><span class="wm t-slab">LOOPBOX</span></header>
  <div class="rows">
    {#each Array.from({ length: rows }) as _, r (r)}
      <div class="row">
        <i class="name"></i>
        {#each Array.from({ length: bars }) as _, b (b)}<i class="blk" style:opacity={0.9 - r * 0.15}></i>{/each}
      </div>
    {/each}
  </div>
  {#if !desktop}<div class="dock"><i></i><i class="play"></i><i></i></div>{/if}
</div>

<style>
  .start {
    height: 100dvh;
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
    padding: 14px;
    overflow: hidden;
  }
  header { display: flex; align-items: center; min-height: 40px; }
  .desktop header { padding: 6px 4px; }
  .wm {
    font-size: 21px;
    letter-spacing: 0.02em;
    text-shadow: 2px 2px 0 var(--hot);
  }
  .rows {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-top: var(--s-6);
    border-top: 2px solid var(--edge);
  }
  .row { display: flex; gap: 8px; align-items: center; }
  .name { width: 74px; height: 14px; border-radius: 4px; background: var(--cell); flex: none; }
  .desktop .name { width: 150px; }
  .blk {
    flex: 1;
    max-width: 74px;
    height: 54px;
    border-radius: var(--r-block);
    background: var(--cell);
  }
  .dock { margin-top: auto; display: flex; gap: 10px; }
  .dock i { width: 66px; height: 54px; border-radius: var(--r-block); background: var(--cell); }
  .dock .play { flex: 1; background: var(--beat); }
</style>
