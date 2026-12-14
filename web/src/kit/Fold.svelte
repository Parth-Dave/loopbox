<!--
  Kit fold: a dashed row that opens to show more. Advanced controls live behind
  one of these, so the first view stays simple and nothing is hidden for good.
    label   what is inside, e.g. "More controls"
    detail  small text on the right, e.g. "8 more"
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    label: string;
    detail?: string;
    open?: boolean;
    help?: string;
    children?: Snippet;
  }
  let { label, detail, open = $bindable(false), help, children }: Props = $props();
</script>

<div class="fold" class:open>
  <button type="button" class="head" aria-expanded={open} data-help={help} data-help-title={help ? label : undefined} onclick={() => (open = !open)}>
    <span>{label}</span>
    <span class="detail">{open ? 'Less' : (detail ?? 'Show')}</span>
  </button>
  {#if open}
    <div class="body">{@render children?.()}</div>
  {/if}
</div>

<style>
  .fold {
    display: flex;
    flex-direction: column;
    gap: 11px;
    min-width: 0;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 9px 11px;
    border: 1.5px dashed var(--mute);
    border-radius: var(--r-block);
    background: transparent;
    color: var(--mute);
    font-size: 13px;
    font-weight: 700;
    text-align: left;
    touch-action: manipulation;
  }
  .head:hover { color: var(--ink); border-color: var(--ink); }
  .open .head { color: var(--ink); border-style: solid; border-color: var(--edge); }
  .detail { font-weight: 400; }
  .body {
    display: flex;
    flex-direction: column;
    gap: 11px;
    min-width: 0;
  }
  @media (pointer: coarse) {
    .head { padding: 12px; font-size: 14px; }
  }
</style>
