<!--
  Kit faint row: where another instrument plays on the steps on screen, drawn faintly above a
  StepGrid (same label width, columns and gap) so notes can be fitted around it. It cannot be edited.
-->
<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements';

  interface Props extends HTMLAttributes<HTMLDivElement> {
    name: string;
    ink: string;
    /** One entry per step on screen. */
    on: boolean[];
    /** The first step on screen, for the words. */
    from: number;
    labelWidth: number;
    gap: string;
  }
  let { name, ink, on, from, labelWidth, gap, ...rest }: Props = $props();
  const where = $derived(on.map((v, i) => (v ? i + from + 1 : 0)).filter(Boolean).join(', ') || 'none');
</script>

<div
  class="ghost"
  style:--lw="{labelWidth}px"
  style:--cols={on.length}
  style:--gap={gap}
  style:--g="var(--t-{ink})"
  role="img"
  aria-label="{name} plays on steps {where}"
  {...rest}
>
  <i class="sw" data-ink={ink}></i>
  {#each on as hit, i (i)}<span class:hit></span>{/each}
</div>

<style>
  .ghost {
    display: grid;
    grid-template-columns: var(--lw) repeat(var(--cols), minmax(0, 1fr));
    gap: var(--gap);
    align-items: center;
    height: 10px;
    opacity: 0.8;
  }
  .ghost .sw { justify-self: end; margin-right: 6px; transform: scale(0.75); }
  .ghost span { height: 9px; display: flex; align-items: center; justify-content: center; }
  .ghost span.hit::after { content: ''; width: 5px; height: 5px; border-radius: 50%; background: var(--g); }
</style>
