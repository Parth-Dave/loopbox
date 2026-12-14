<!--
  Kit icon button: a small square button that shows only an icon.
  `label` is required: it is what screen readers say and what the hover hint shows.
-->
<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import Icon, { type IconName } from './Icon.svelte';
  import { tip } from './tooltip.svelte';

  interface Props extends HTMLButtonAttributes {
    icon: IconName;
    label: string;
    /** Extra words for the hover hint, e.g. a shortcut: "R". */
    hint?: string;
    pressed?: boolean;
    /** tiny: sits on top of a block. */
    size?: 'normal' | 'tiny';
    el?: HTMLButtonElement | null;
  }
  let { icon, label, hint, pressed, size = 'normal', el = $bindable(null), type = 'button', ...rest }: Props = $props();
</script>

<button
  bind:this={el}
  {type}
  class="icon {size}"
  class:on={pressed === true}
  aria-label={label}
  aria-pressed={pressed}
  use:tip={hint ? `${label} (${hint})` : label}
  {...rest}
>
  <Icon name={icon} size={size === 'tiny' ? 13 : 17} />
</button>

<style>
  .icon {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 1.5px solid var(--edge);
    border-radius: var(--r-block);
    background: var(--card);
    color: var(--ink);
    box-shadow: 0 var(--ledge) 0 var(--edge);
    transition: transform var(--t-press) var(--ease-settle), box-shadow var(--t-press) var(--ease-settle);
    touch-action: manipulation;
  }
  .icon:active,
  .icon.on,
  .icon:global([data-panel-open]) {
    transform: translateY(var(--ledge));
    box-shadow: none;
  }
  .icon.on,
  .icon:global([data-panel-open]) {
    background: var(--ink);
    border-color: var(--ink);
    color: var(--paper);
  }
  .icon:disabled {
    opacity: 0.4;
    cursor: default;
    transform: none;
    box-shadow: 0 var(--ledge) 0 var(--edge);
  }
  .icon.tiny {
    width: 24px;
    height: 24px;
    border-radius: 7px;
    border-color: var(--deep);
    background: var(--card);
    box-shadow: none;
  }
  .icon.tiny:active { transform: scale(0.92); }
  .icon.tiny.on {
    transform: none;
    background: var(--deep);
    border-color: var(--deep);
  }
  @media (pointer: coarse) {
    .icon.normal { width: 46px; height: 46px; }
  }
</style>
