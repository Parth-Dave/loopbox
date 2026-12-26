<!--
  Studio song workspace: Timeline / Code switch (lead decision on WISH-012, TASK-020).
  Timeline keeps Blocks/Mix (ViewSwitch) inside Timeline unchanged; Code shows CodeView.
-->
<script lang="ts">
  import { ui } from '../../state/ui.svelte';
  import Timeline from '../song/Timeline.svelte';
  import CodeView from './CodeView.svelte';
</script>

<div class="swrap">
  <div class="sbar">
    <span class="seg" role="radiogroup" aria-label="Timeline or Code" data-view-mode>
      <button
        type="button"
        role="radio"
        aria-checked={!ui.code}
        class:on={!ui.code}
        data-mode="timeline"
        data-help="Shows the song's blocks on the timeline. Switch to Code to see the same song written as Strudel."
        data-help-title="Timeline view"
        onclick={() => ui.setCode(false)}
      >Timeline</button>
      <button
        type="button"
        role="radio"
        aria-checked={ui.code}
        class:on={ui.code}
        data-mode="code"
        data-help="Shows the song written as Strudel code with a live pattern picture. Edit any loop's code and hear it play."
        data-help-title="Strudel Code view"
        onclick={() => ui.setCode(true)}
      >Code</button>
    </span>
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
