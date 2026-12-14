<!-- A lesson's top line: close, where it sits, its name, and What's this?. The page tabs come in as children. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import Button from '../kit/Button.svelte';
  import IconButton from '../kit/IconButton.svelte';
  interface Props {
    where: string;
    title: string;
    onclose: () => void;
    closeLabel?: string;
    explain?: boolean;
    onexplain?: () => void;
    children?: Snippet;
  }
  let { where, title, onclose, closeLabel = 'Back to all lessons', explain = false, onexplain, children }: Props = $props();
</script>

<header class="lt">
  <IconButton icon="close" label={closeLabel} data-close data-help="Leaves this lesson. Your place is kept." data-help-title={closeLabel} onclick={onclose} />
  <div class="t"><span class="t-data">{where}</span><h1>{title}</h1></div>
  {#if onexplain}
    <span class="ex"><Button variant="quiet" small pressed={explain} aria-label="What’s this? Explain the controls" data-open="explain" data-explain-ui onclick={onexplain}><span class="long">What’s this?</span><span class="short" aria-hidden="true">?</span></Button></span>
  {/if}
  {#if children}<div class="extra">{@render children()}</div>{/if}
</header>

<style>
  .lt { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .t { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1; }
  .t .t-data { color: var(--mute); }
  h1 { margin: 0; font-size: 18px; font-weight: 700; line-height: 1.2; }
  .extra { flex-basis: 100%; }
  .long { display: none; }
  @media (min-width: 900px) {
    .lt { padding-bottom: 14px; border-bottom: 2px solid var(--edge); flex-wrap: nowrap; gap: 14px; }
    h1 { font-size: 20px; }
    .extra { flex-basis: 420px; flex-shrink: 0; order: 3; }
    .ex { order: 4; }
    .long { display: inline; }
    .short { display: none; }
  }
</style>
