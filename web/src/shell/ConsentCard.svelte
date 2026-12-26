<!--
  The analytics cookies question (docs/redesign/consent-board.html, 21-cookie-consent.md). It shows at
  the bottom of the home page and the Studio until it is answered, and stays out of the way of an open
  panel. The home page leaves room for it (--consent-room), so its footer stays reachable. A phone shows a card above the play row; a desktop shows one low bar at the bottom centre.
  The page works while it shows. Privacy changes the answer later.
-->
<script lang="ts">
  import { fly } from 'svelte/transition';
  import Button from '../kit/Button.svelte';
  import { input } from '../kit/input.svelte';
  import { ms, settle, T } from '../kit/motion';
  import { panels } from '../kit/panels.svelte';
  import { consent } from '../platform/consent.svelte';

  /** Space to leave under the card, the same as the message bar's. `height` tells the message bar to rise above it. */
  let { bottom = 20, height = $bindable(0) }: { bottom?: number; height?: number } = $props();

  const shown = $derived(consent.ask && !panels.current);
  $effect(() => {
    if (!shown) height = 0;
  });
  // The home page leaves this much room at its foot, so its footer (with Privacy) stays above the question.
  $effect(() => {
    const root = document.documentElement.style;
    root.setProperty('--consent-room', shown && height ? `${height + bottom + 8}px` : '0px');
    return () => root.setProperty('--consent-room', '0px');
  });
</script>

{#if shown}
  <section
    class="consent"
    class:phone={input.layout !== 'desktop'}
    style:bottom="calc({bottom}px + env(safe-area-inset-bottom, 0px))"
    bind:offsetHeight={height}
    aria-label="Analytics cookies"
    data-consent
    transition:fly={{ y: 16, duration: ms(T.quick), easing: settle }}
  >
    <div class="words">
      <b>Can we use analytics cookies?</b>
      <p>Google Analytics shows us which parts of Loopbox people use, so we know what to make better. It keeps cookies in this browser. Your songs are not part of it.</p>
      <small>You can change this any time in Privacy.</small>
    </div>
    <div class="acts">
      <Button data-consent-no data-help="Google Analytics stays off in this browser. Loopbox works the same." data-help-title="No thanks" onclick={() => consent.set(false)}>No thanks</Button>
      <Button data-consent-yes data-help="Turns on Google Analytics in this browser. You can turn it off again in Privacy." data-help-title="Allow" onclick={() => consent.set(true)}>Allow</Button>
    </div>
  </section>
{/if}

<style>
  .consent {
    position: fixed;
    left: 0;
    right: 0;
    margin: 0 auto;
    z-index: var(--z-message);
    width: min(780px, calc(100vw - 40px));
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: var(--s-2) var(--s-5);
    padding: var(--s-3) var(--s-4);
    background: var(--card);
    color: var(--ink);
    border: 1.5px solid var(--edge);
    border-radius: var(--r-panel);
    box-shadow: 0 5px 0 var(--edge);
  }
  .words { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  b { font: 700 15px var(--font-ui); }
  p { margin: 0; font-size: 13.5px; line-height: 1.45; }
  small { font-size: 12px; color: var(--mute); }
  .acts { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-2); }
  .acts :global(.btn) { min-height: 40px; min-width: 112px; font-size: 14px; }

  /* A phone: one card above the play row, the two answers side by side under the words. */
  .consent.phone { width: auto; left: var(--s-3); right: var(--s-3); grid-template-columns: 1fr; padding: var(--s-4); }
  .phone .words { gap: var(--s-2); }
  .phone .acts :global(.btn) { min-height: 46px; font-size: 15px; }
</style>
