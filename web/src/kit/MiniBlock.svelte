<!-- A block drawn small, in its instrument's colour with its notes (docs/redesign/10, B1, B2):
     so a card or an editor shows at a glance which block it belongs to. -->
<script lang="ts">
  import type { Marks } from './Block.svelte';

  let { marks, ink, muted = false }: { marks?: Marks; ink: string; muted?: boolean } = $props();
  const LIGHT = ['marigold', 'sage', 'orange'];
</script>

<span class="mini" class:muted class:light={LIGHT.includes(ink)} style:--c="var(--t-{ink})" aria-hidden="true">
  {#if marks}
    <svg viewBox="0 0 {marks.cols} {marks.rows}" preserveAspectRatio="none">
      {#each marks.at as [x, y, length = 1] (x + ':' + y)}<rect x={x + 0.1} y={y + 0.15} width={length - 0.2} height="0.7" fill="currentColor" />{/each}
    </svg>
  {/if}
</span>

<style>
  .mini {
    flex: none;
    width: 46px;
    height: 32px;
    padding: 5px 6px;
    border-radius: 8px;
    background: var(--c);
    color: var(--paper);
    display: inline-flex;
  }
  .mini.light { color: var(--deep); }
  .mini.muted { background: var(--cell); color: var(--mute); }
  svg { width: 100%; height: 100%; }
</style>
