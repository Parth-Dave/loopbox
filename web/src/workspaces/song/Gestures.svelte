<!--
  The four block gestures as small pictures (docs/redesign/10, B7, D6). `cards`: the
  bigger teaching cards under a short song, with a way to hide them; otherwise one line
  of chips by the thumb. Every gesture also has a button.
-->
<script lang="ts">
  let { cards = false, onhide }: { cards?: boolean; onhide?: () => void } = $props();
  const ITEMS = [
    { id: 'tap', word: 'Tap', chip: 'mute', card: 'a block to mute it' },
    { id: 'hold', word: 'Hold', chip: 'notes', card: 'to change its notes' },
    { id: 'flick', word: 'Flick', chip: 'new idea', card: 'up for a new idea' },
    { id: 'drag', word: 'Drag', chip: 'copy', card: 'to copy it', cardWord: 'Hold and drag' },
  ] as const;
</script>

{#snippet pic(id: string)}
  <svg viewBox="0 0 22 22" aria-hidden="true" class="pic {id}">
    {#if id === 'tap'}
      <circle cx="11" cy="11" r="3.2" fill="currentColor" /><circle class="ring" cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2" opacity=".45" />
    {:else if id === 'hold'}
      <circle cx="11" cy="11" r="3.2" fill="currentColor" /><path class="arc" d="M11 3.2a7.8 7.8 0 1 1-7.8 7.8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" />
    {:else if id === 'flick'}
      <g class="up"><circle cx="11" cy="16" r="3.2" fill="currentColor" /><path d="M11 11V3.5M7.5 6.8L11 3.3l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></g>
    {:else}
      <g class="side"><circle cx="6" cy="11" r="3.2" fill="currentColor" /><path d="M11 11h8M16 7.8l3.2 3.2-3.2 3.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></g>
    {/if}
  </svg>
{/snippet}

{#if cards}
  <div class="teach" data-teach>
    <div class="cards">
      {#each ITEMS as g (g.id)}
        <div class="card">{@render pic(g.id)}<span><b>{'cardWord' in g ? g.cardWord : g.word}</b>{g.card}</span></div>
      {/each}
    </div>
    <div class="foot">
      <span>Every gesture also has a button.</span>
      <button
        type="button"
        data-help="Hides these pictures. They come back with “Show the starter hints” in More."
        data-help-title="Hide these"
        onclick={() => onhide?.()}
      >Hide these</button>
    </div>
  </div>
{:else}
  <div class="gest" aria-label="Gestures on a block" role="note" data-gestures>
    {#each ITEMS as g (g.id)}<span class="chip">{@render pic(g.id)}<span><b>{g.word}</b> {g.chip}</span></span>{/each}
  </div>
{/if}

<style>
  .gest {
    display: flex;
    justify-content: space-between;
    gap: 4px;
    padding-top: 8px;
    border-top: 2px solid var(--edge);
  }
  .chip { display: flex; align-items: center; gap: 4px; font-size: 11.5px; color: var(--mute); white-space: nowrap; }
  .chip b { color: var(--ink); }
  .pic { width: 22px; height: 22px; color: var(--ink); flex: none; }
  .teach { display: flex; flex-direction: column; gap: 8px; margin-top: 14px; }
  .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .card {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    border: 1.5px solid var(--edge);
    border-radius: 12px;
    background: var(--card);
    font-size: 12.5px;
    color: var(--mute);
  }
  .card span { display: flex; flex-direction: column; gap: 1px; }
  .card b { color: var(--ink); font-size: 13.5px; }
  .card .pic { width: 30px; height: 30px; }
  .foot { display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: var(--mute); }
  .foot button { padding: 6px 0; border: 0; background: transparent; color: var(--ink); font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
  /* The teaching cards move (D6): a tap pulses, a hold fills, a flick rises, a drag slides. */
  .card .ring { animation: pulse var(--t-loop) var(--ease-settle) infinite alternate; transform-origin: 11px 11px; }
  .card .arc { stroke-dasharray: 50; animation: fill calc(var(--t-loop) * 2) linear infinite; }
  .card .up { animation: rise var(--t-loop) var(--ease-settle) infinite alternate; }
  .card .side { animation: slide var(--t-loop) var(--ease-settle) infinite alternate; }
  @keyframes pulse { from { transform: scale(0.7); } to { transform: scale(1.05); } }
  @keyframes fill { from { stroke-dashoffset: 50; } to { stroke-dashoffset: 0; } }
  @keyframes rise { from { transform: translateY(2px); } to { transform: translateY(-2px); } }
  @keyframes slide { from { transform: translateX(-1px); } to { transform: translateX(2px); } }
  @media (prefers-reduced-motion: reduce) {
    .card .ring, .card .arc, .card .up, .card .side { animation: none; }
  }
</style>
