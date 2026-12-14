<!--
  FLOW-14: three short starter hints, one at a time (board ".coach"). They are off
  until asked for in More; a hint goes away when the person does what it says.
-->
<script lang="ts">
  import { fly } from 'svelte/transition';
  import { ms, T } from '../kit/motion';
  import { COACH_STEPS, ui } from '../state/ui.svelte';

  let { layout }: { layout: 'phone' | 'desktop' } = $props();

  const HINTS = {
    phone: [
      'Press Play. Your first beat is ready.',
      'Tap a block to mute it. Flick it up for a surprise pattern, or hold it to change its notes.',
      'Make it longer with “+ Bar”, or fuller with “+ Add an instrument”.',
    ],
    desktop: [
      'Press Play, or the space bar. Your first beat is ready.',
      'Click a block to see its notes on the right. Press R for a surprise pattern, M to mute it.',
      'Make it longer with “+ Bar”, or fuller with “+ Add an instrument”.',
    ],
  };
</script>

{#if ui.coach < COACH_STEPS}
  {#key ui.coach}
    <aside class="coach {layout}" data-coach={ui.coach} in:fly={{ y: 10, duration: ms(T.quick) }}>
      <b>{ui.coach + 1}/{COACH_STEPS}</b>
      <p>{HINTS[layout][ui.coach]}</p>
      <button type="button" aria-label="Skip hints" onclick={() => ui.skipCoach()}>Skip</button>
    </aside>
  {/key}
{/if}

<style>
  .coach {
    position: absolute;
    z-index: 8;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 11px 12px;
    border-radius: var(--r-panel);
    background: var(--ink);
    color: var(--paper);
    font-size: 14px;
    font-weight: 500;
  }
  /* Phone: floats just above the buttons, pointing down at them. */
  .coach.phone {
    left: 0;
    right: 0;
    bottom: calc(100% + 12px);
  }
  .coach.phone::after {
    content: "";
    position: absolute;
    bottom: -6px;
    left: 50%;
    width: 12px;
    height: 12px;
    background: var(--ink);
    transform: translateX(-50%) rotate(45deg);
  }
  .coach.desktop {
    left: 18px;
    bottom: 46px;
    max-width: 440px;
  }
  b {
    flex: none;
    font-family: var(--font-mono);
    font-size: 11px;
    background: var(--hot);
    color: var(--deep);
    border-radius: 6px;
    padding: 2px 6px;
  }
  p { flex: 1; line-height: 1.3; }
  button {
    flex: none;
    border: 0;
    background: transparent;
    color: inherit;
    opacity: 0.75;
    font-size: 12px;
    font-weight: 700;
    min-height: 30px;
    padding: 2px 4px;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
