<!-- The small picture of a song in My songs: up to three instruments and which of the first three bars have a block. -->
<script lang="ts">
  import { instrument } from '../../core/audio/instruments';
  import type { Card } from '../../core/song/library';

  let { card }: { card: Card | undefined } = $props();
  const rows = $derived(card?.rows ?? []);
  const inkOf = (type: string): string => {
    try {
      return instrument(type).ink;
    } catch {
      return 'cobalt';
    }
  };
</script>

<span class="pic" aria-hidden="true">
  {#each [0, 1, 2] as r (r)}
    {#each [0, 1, 2] as b (b)}
      {@const row = rows[r]}
      <i class:on={!!row?.on[b]} style:--c={row ? `var(--t-${inkOf(row.type)})` : undefined}></i>
    {/each}
  {/each}
</span>

<style>
  .pic {
    display: grid;
    grid-template-columns: repeat(3, 9px);
    grid-auto-rows: 9px;
    gap: 2px;
    padding: 7px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--ink) 9%, var(--card));
    flex: none;
  }
  i { border-radius: 2px; }
  i.on { background: var(--c); }
</style>
