<script lang="ts">
  import { effect } from '../../core/audio/effects/registry';
  import { wave } from '../../core/audio/effects/drawing';

  let { type, amount, extra, width = 258, height = 58 }: {
    type: string; amount: number; extra?: number; width?: number; height?: number;
  } = $props();

  const def = $derived(effect(type));
  const drawing = $derived(def?.draw?.(amount, extra ?? def.extra?.default ?? 0));
  function path(f: (x: number) => number): string {
    return Array.from({ length: 121 }, (_, i) => {
      const x = i / 120;
      const y = height / 2 - f(x) * (height / 2 - 5);
      return (i ? 'L' : 'M') + (x * width).toFixed(1) + ' ' + y.toFixed(1);
    }).join(' ');
  }
</script>

<svg class="pic" viewBox="0 0 {width} {height}" aria-hidden="true" data-fx-picture={type}>
  {#if drawing?.bars}
    {#each drawing.bars as hit, i (i)}
      <rect x={hit.x * width} y={height - 3 - hit.h * (height - 8)} width={Math.max(3, width * .035)}
        height={hit.h * (height - 8)} rx="2" fill={hit.faint ? 'var(--edge)' : 'var(--c)'} />
    {/each}
    {#if drawing.text}<text x={width - 4} y="11" text-anchor="end">{drawing.text}</text>{/if}
  {:else}
    <line x1="0" x2={width} y1={height / 2} y2={height / 2} stroke="var(--edge)" stroke-width="1" />
    <path d={path(wave)} fill="none" stroke="var(--edge)" stroke-width="1.5" />
    {#if drawing?.wave}<path d={path(drawing.wave)} fill="none" stroke="var(--c)" stroke-width="2.5" stroke-linejoin="round" />{/if}
  {/if}
</svg>

<style>
  .pic { display: block; width: 100%; height: auto; border-radius: 9px; background: var(--paper); }
  text { font: 700 9.5px var(--font-mono); fill: var(--mute); }
</style>
