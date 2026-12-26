<!--
  Studio song workspace: one calm switch per surface.
  Desktop: one segmented switch `Timeline · Mix · Code` (keeps data-view-mode, data-mode and data-view hooks).
  Phone: Timeline | Code switch here, with Timeline's own Blocks/Mix chip inside the timeline corner.
-->
<script lang="ts">
  import { input } from '../../kit/input.svelte';
  import { ui } from '../../state/ui.svelte';
  import Timeline from '../song/Timeline.svelte';
  import CodeView from './CodeView.svelte';

  const showMix = $derived(!ui.code && ui.view === 'mix');
  const showBlocks = $derived(!ui.code && ui.view !== 'mix');
</script>

<div class="swrap">
  <div class="sbar">
    {#if input.layout === 'desktop'}
      <span class="seg" role="radiogroup" aria-label="Timeline, Mix or Code" data-view-mode>
        <button
          type="button"
          role="radio"
          aria-checked={showBlocks}
          class:on={showBlocks}
          data-mode="timeline"
          data-view="blocks"
          data-help="Shows the song's blocks on the timeline."
          data-help-title="Timeline"
          onclick={() => { ui.setCode(false); ui.view = 'blocks'; }}
        >Timeline</button>
        <button
          type="button"
          role="radio"
          aria-checked={showMix}
          class:on={showMix}
          data-mode="mix"
          data-view="mix"
          data-help="Shows each instrument as a fader in place of its blocks. Shortcut: V."
          data-help-title="Mix"
          onclick={() => { ui.setCode(false); ui.view = 'mix'; }}
        >Mix</button>
        <button
          type="button"
          role="radio"
          aria-checked={ui.code}
          class:on={ui.code}
          data-mode="code"
          data-help="Shows the song written as Strudel code with a live pattern picture."
          data-help-title="Strudel Code view"
          onclick={() => ui.setCode(true)}
        >Code</button>
      </span>
    {:else}
      <span class="seg" role="radiogroup" aria-label="Timeline or Code" data-view-mode>
        <button type="button" role="radio" aria-checked={!ui.code} class:on={!ui.code} data-mode="timeline" onclick={() => ui.setCode(false)}>Timeline</button>
        <button type="button" role="radio" aria-checked={ui.code} class:on={ui.code} data-mode="code" onclick={() => ui.setCode(true)}>Code</button>
      </span>
    {/if}
  </div>
  <div class="sbody">
    {#if ui.code}
      <CodeView />
    {:else}
      <Timeline />
    {/if}
  </div>
</div>

<style>
  .swrap { flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; }
  .sbar { flex: none; display: flex; align-items: center; gap: 8px; padding: 4px 8px; min-height: 34px; box-sizing: border-box; }
  .seg { display: inline-flex; border: 1.5px solid var(--ink); border-radius: 9px; overflow: hidden; }
  .seg button { border: 0; background: var(--card); color: var(--ink); font: 700 12px var(--font-ui); padding: 4px 12px; cursor: pointer; min-height: 26px; }
  .seg button.on { background: var(--ink); color: var(--paper); }
  .sbody { flex: 1; min-height: 0; min-width: 0; display: flex; }
  .sbody > :global(.code-view) { flex: 1; min-height: 0; }
</style>
