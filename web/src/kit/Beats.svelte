<!-- The beats of the bar as small dots, the one being heard filled (docs/redesign/10, C4). `on` is -1 when stopped. -->
<script lang="ts">
  let { count = 4, on = -1 }: { count?: number; on?: number } = $props();
</script>

<span class="beats" aria-hidden="true" data-beats={on}>
  {#each Array.from({ length: count }) as _, i (i)}<i class:on={i === on}></i>{/each}
</span>

<style>
  .beats { display: inline-flex; gap: 3px; align-items: center; vertical-align: middle; }
  i { width: 7px; height: 7px; border-radius: 50%; border: 1.5px solid currentColor; transition: background var(--t-press) linear, border-color var(--t-press) linear; }
  i.on { background: var(--hot); border-color: var(--hot); }
</style>
