<!--
  Blocks or Mix (docs/redesign/10, A2): the same song rows show the blocks, or one
  fader per instrument. Desktop: both choices side by side. Phone: one chip that
  names the other view. V switches too.
-->
<script lang="ts">
  import Icon from '../../kit/Icon.svelte';
  import { ui, type View } from '../../state/ui.svelte';

  let { phone = false }: { phone?: boolean } = $props();
  const HELP = 'Switches the song rows between their blocks and their volume. In Mix each instrument becomes a fader with mute and solo, in the same place. V does it too.';
  const set = (v: View): void => {
    ui.view = v;
  };
</script>

{#if phone}
  <button
    type="button"
    class="tog"
    data-view-switch
    aria-label={ui.view === 'mix' ? 'Show the blocks' : 'Show the mix'}
    data-help={HELP}
    data-help-title="Blocks or Mix"
    onclick={() => set(ui.view === 'mix' ? 'blocks' : 'mix')}
  >{#if ui.view === 'mix'}<Icon name="blocks" size={14} />Blocks{:else}<Icon name="faders" size={14} />Mix{/if}</button>
{:else}
  <span class="tog2" role="radiogroup" aria-label="Blocks or Mix" data-view-switch data-help={HELP} data-help-title="Blocks or Mix">
    {#each [['blocks', 'Blocks'], ['mix', 'Mix']] as [v, label] (v)}
      <button type="button" role="radio" aria-checked={ui.view === v} class:on={ui.view === v} data-view={v} title="V" onclick={() => set(v as View)}>
        <Icon name={v === 'mix' ? 'faders' : 'blocks'} size={13} />{label}
      </button>
    {/each}
  </span>
{/if}

<style>
  .tog {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 5px 8px;
    border: 1.5px solid var(--edge);
    border-radius: 9px;
    background: var(--card);
    color: var(--ink);
    box-shadow: 0 2px 0 var(--edge);
    font-weight: 700;
    font-size: 12px;
    white-space: nowrap;
    touch-action: manipulation;
    transition: transform var(--t-press) var(--ease-settle), box-shadow var(--t-press) var(--ease-settle);
  }
  .tog:active { transform: translateY(2px); box-shadow: none; }
  .tog2 {
    display: inline-flex;
    border: 1.5px solid var(--ink);
    border-radius: 9px;
    overflow: hidden;
  }
  .tog2 button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 9px;
    border: 0;
    background: transparent;
    color: var(--ink);
    font-weight: 700;
    font-size: 12px;
    transition: background var(--t-quick) var(--ease-settle), color var(--t-quick) var(--ease-settle);
  }
  .tog2 button.on { background: var(--ink); color: var(--paper); }
  @media (pointer: coarse) {
    .tog { position: relative; }
    .tog::after { content: ''; position: absolute; inset: -6px -2px; }
  }
</style>
