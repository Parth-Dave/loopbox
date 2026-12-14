<!--
  Kit chip: a small labelled value that can be pressed, e.g. "120 BPM" or "A minor".
  It is a button; when it opens a panel it stays lit while the panel is open.
    dashed   an "add one" chip, e.g. "+ Save mine"
    keepCase note names, chord names and chord numbers, which keep their case (Am, Eb, vi)
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  interface Props extends HTMLButtonAttributes {
    pressed?: boolean;
    dashed?: boolean;
    keepCase?: boolean;
    children?: Snippet;
  }
  let { pressed, dashed = false, keepCase = false, children, type = 'button', ...rest }: Props = $props();
</script>

<button {type} class="chip" class:on={pressed === true} class:dashed class:keep={keepCase} aria-pressed={pressed} {...rest}>
  {@render children?.()}
</button>

<style>
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 26px;
    padding: 3px 8px;
    border: 1.5px solid var(--ink);
    border-radius: var(--r-block);
    background: transparent;
    color: var(--ink);
    font-family: var(--font-mono);
    font-size: 11.5px;
    font-weight: 700;
    line-height: 1.2;
    text-transform: uppercase;
    white-space: nowrap;
    touch-action: manipulation;
    transition: background var(--t-press) var(--ease-settle), color var(--t-press) var(--ease-settle);
  }
  .chip.dashed { border-style: dashed; }
  .chip.keep { text-transform: none; }
  .chip:hover { background: var(--cell); }
  .chip:active,
  .chip.on,
  .chip:global([data-panel-open]) {
    background: var(--ink);
    color: var(--paper);
  }
  @media (pointer: coarse) {
    .chip { min-height: 36px; padding: 4px 10px; font-size: 12px; }
  }
</style>
