<!--
  Kit menu row: one choice in a floating panel.
    detail   small text on the right, e.g. the current value or a shortcut
    checked  the row is the current choice
    more     shows an arrow: the row goes one level deeper
    danger   for removing things
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import Icon, { type IconName } from './Icon.svelte';

  interface Props extends HTMLButtonAttributes {
    icon?: IconName;
    /** A track ink name: shows a colour square instead of an icon. */
    ink?: string;
    detail?: string;
    checked?: boolean;
    more?: boolean;
    danger?: boolean;
    children?: Snippet;
  }
  let { icon, ink, detail, checked, more = false, danger = false, children, type = 'button', ...rest }: Props = $props();
</script>

<button {type} class="item" class:danger class:checked aria-current={checked ? 'true' : undefined} {...rest}>
  {#if ink}
    <span class="sw" data-ink={ink} style:--c="var(--t-{ink})"></span>
  {:else if icon}
    <Icon name={icon} />
  {/if}
  <span class="label">{@render children?.()}</span>
  {#if detail}<span class="detail">{detail}</span>{/if}
  {#if checked}<Icon name="check" size={14} />{/if}
  {#if more}<Icon name="right" size={13} />{/if}
</button>

<style>
  .item {
    display: flex;
    align-items: center;
    gap: 9px;
    width: 100%;
    min-height: 32px;
    padding: 7px 9px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--ink);
    font-size: 13.5px;
    font-weight: 500;
    text-align: left;
    touch-action: manipulation;
  }
  .item:hover,
  .item:focus-visible,
  .item.checked { background: var(--cell); }
  .item:active { background: var(--beat); }
  .item:disabled { opacity: 0.45; cursor: default; background: transparent; }
  .label { flex: 1; min-width: 0; }
  .detail { font-family: var(--font-mono); font-size: 11px; color: var(--mute); white-space: nowrap; }
  .danger .label { text-decoration: underline; text-decoration-color: var(--hot); text-decoration-thickness: 2px; text-underline-offset: 3px; }
  /* On a phone the rows are the board's "lines": bold, ruled, value on the right. */
  @media (pointer: coarse) {
    .item { min-height: 46px; font-size: 15px; padding: 9px 4px; border-radius: 0; border-bottom: 1px solid var(--edge); font-weight: 700; }
    .item:last-child { border-bottom: 0; }
    .detail { font-family: var(--font-ui); font-size: 13px; font-weight: 400; }
  }
</style>
