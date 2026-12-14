<!-- Draws the current hover hint. Mount it once, at the end of the app. -->
<script lang="ts">
  import { tips } from './tooltip.svelte';
</script>

{#if tips.current}
  <div class="tip t-data" class:above={tips.current.above} role="tooltip" style:left="{tips.current.x}px" style:top="{tips.current.y}px">
    {tips.current.text}
  </div>
{/if}

<style>
  .tip {
    position: fixed;
    z-index: 60;
    transform: translateX(-50%);
    pointer-events: none;
    padding: 4px 8px;
    border-radius: 7px;
    background: var(--ink);
    color: var(--paper);
    /* One line per entry; a hint never wraps. */
    white-space: pre;
    text-align: left;
    line-height: 1.5;
    text-transform: none;
    letter-spacing: 0;
  }
  .tip.above { transform: translate(-50%, -100%); }
</style>
