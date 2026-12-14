<!-- A level meter: small segments that light with how loud something is right now (0 to 1). Rests empty when nothing plays. -->
<script lang="ts">
  let { level = 0, ink, segments = 8, vertical = false }: { level?: number; ink?: string; segments?: number; vertical?: boolean } = $props();
  /** Meters read loudness on a curve, so quiet sounds still show. */
  const lit = $derived(Math.round(Math.sqrt(Math.max(0, Math.min(1, level))) * segments));
</script>

<span class="meter" class:vertical style:--c={ink ? `var(--t-${ink})` : 'var(--ink)'} aria-hidden="true" data-meter={lit}>
  {#each Array.from({ length: segments }) as _, i (i)}<i class:on={i < lit} class:top={i >= segments - 1}></i>{/each}
</span>

<style>
  .meter { display: inline-flex; gap: 2px; align-items: center; flex: none; }
  .meter.vertical { flex-direction: column-reverse; }
  i { width: 5px; height: 4px; border-radius: 1px; background: var(--cell); transition: background var(--t-press) linear; }
  .vertical i { width: 10px; height: 4px; }
  i.on { background: var(--c); }
  i.on.top { background: var(--hot); }
</style>
