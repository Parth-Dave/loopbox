<!--
  Kit button. Sits on a small ledge and drops onto it when pressed.
    variant  plain (default) | primary (the main action) | quiet (no ledge)
    pressed  for toggles: true keeps the button down and tells screen readers it is on
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  interface Props extends HTMLButtonAttributes {
    variant?: 'plain' | 'primary' | 'quiet';
    pressed?: boolean;
    small?: boolean;
    /** Gives the caller the button element, e.g. to anchor a panel to it. */
    el?: HTMLButtonElement | null;
    children?: Snippet;
  }

  let { variant = 'plain', pressed, small = false, el = $bindable(null), children, type = 'button', ...rest }: Props = $props();
</script>

<button bind:this={el} {type} class="btn {variant}" class:small class:down={pressed === true} aria-pressed={pressed} {...rest}>
  {@render children?.()}
</button>

<style>
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 34px;
    padding: 7px 11px;
    border: 1.5px solid var(--edge);
    border-radius: var(--r-block);
    background: var(--card);
    color: var(--ink);
    font-family: var(--font-ui);
    font-size: 13px;
    font-weight: 700;
    line-height: 1.1;
    white-space: nowrap;
    box-shadow: 0 var(--ledge) 0 var(--edge);
    transition: transform var(--t-press) var(--ease-settle), box-shadow var(--t-press) var(--ease-settle);
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
  }
  .btn.primary {
    background: var(--ink);
    border-color: var(--ink);
    color: var(--paper);
    box-shadow: 0 var(--ledge) 0 var(--hot);
  }
  .btn.quiet {
    background: transparent;
    box-shadow: none;
    font-weight: 500;
  }
  .btn:active,
  .btn.down,
  .btn:global([data-panel-open]) {
    transform: translateY(var(--ledge));
    box-shadow: none;
  }
  .btn.small {
    min-height: 28px;
    padding: 4px 9px;
    font-size: 12px;
  }
  .btn.quiet:hover { background: var(--cell); }
  .btn.quiet:active,
  .btn.quiet.down,
  .btn.quiet:global([data-panel-open]) {
    transform: none;
    background: var(--cell);
  }
  .btn:disabled {
    opacity: 0.45;
    cursor: default;
    transform: none;
  }
  .btn.plain:disabled { box-shadow: 0 var(--ledge) 0 var(--edge); }
  .btn.quiet:disabled { background: transparent; }
  /* Fingers need a bigger target than a mouse pointer. */
  @media (pointer: coarse) {
    .btn { min-height: 44px; font-size: 14px; padding: 9px 12px; }
    .btn.small { min-height: 38px; font-size: 13px; }
  }
</style>
