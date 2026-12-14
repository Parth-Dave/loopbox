<!--
  Kit stamp: the inked "Passed" mark pressed onto a finished lesson (H6). It lands once,
  like a rubber stamp; with less motion it simply fades in.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ms, reducedMotion, T } from './motion';

  let { children, ink = 'sage' }: { children?: Snippet; ink?: string } = $props();

  function press(_n: Element) {
    if (reducedMotion()) return { duration: ms(T.quick), css: (t: number) => `opacity:${t}` };
    // Comes down large and faint, lands with a small overshoot.
    return {
      duration: T.move,
      css: (t: number) => {
        const s = t < 0.7 ? 1.6 - (0.65 * t) / 0.7 : 0.95 + ((t - 0.7) / 0.3) * 0.05;
        return `opacity:${Math.min(1, t * 2)}; transform: rotate(-7deg) scale(${s})`;
      },
    };
  }
</script>

<span class="stamp" style:--c="var(--t-{ink})" data-stamp in:press>{@render children?.()}</span>

<style>
  .stamp {
    display: inline-block;
    padding: 5px 12px 4px;
    border: 3px solid var(--ink);
    border-radius: 8px;
    outline: 1.5px solid var(--ink);
    outline-offset: 2px;
    background: color-mix(in srgb, var(--c) 45%, transparent);
    color: var(--ink);
    font: 800 15px var(--font-display, var(--font-ui));
    letter-spacing: 0.14em;
    text-transform: uppercase;
    transform: rotate(-7deg);
  }
</style>
