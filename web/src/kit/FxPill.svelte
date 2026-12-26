<!--
  Kit effect pill: the marks of the effects on a wider part of the song, as one small button
  (docs/redesign/effect-marks-board.html). Ink for the song and a bar of the song; the
  instrument's own ink for an instrument. Up to three marks, then "+n". Solid hot while heard.
-->
<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import FxMark, { type Mark } from './FxMark.svelte';
  import { tip } from './tooltip.svelte';

  /** Inks light enough that marks on them are drawn dark. */
  const LIGHT = ['marigold', 'sage', 'orange'];

  interface Props extends HTMLButtonAttributes {
    types: readonly string[];
    markOf?: (type: string) => Mark | undefined;
    /** A word after the marks, e.g. "Song". */
    word?: string;
    /** An instrument's ink; leave out for the song's ink pill. */
    ink?: string;
    /** One of these effects is being heard now. */
    lit?: boolean;
    label: string;
    hint?: string;
    el?: HTMLButtonElement | null;
  }
  let { types, markOf, word, ink, lit = false, label, hint, el = $bindable(null), ...rest }: Props = $props();
  const MAX = 3;
</script>

<button
  bind:this={el}
  type="button"
  class="pill"
  class:row={!!ink}
  class:lit
  style:--c={ink ? `var(--t-${ink})` : undefined}
  style:--m={ink ? (LIGHT.includes(ink) ? 'var(--deep)' : 'var(--paper)') : undefined}
  aria-label={label}
  use:tip={hint}
  {...rest}
>
  {#each types.slice(0, MAX) as t, i (t + i)}<FxMark type={t} mark={markOf?.(t)} size={ink ? 10 : 11} />{/each}
  {#if types.length > MAX}<span>+{types.length - MAX}</span>{/if}
  {#if word}<span class="word">{word}</span>{/if}
</button>

<style>
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 18px;
    padding: 0 5px;
    border: 0;
    border-radius: 6px;
    background: var(--ink);
    color: var(--paper);
    font: 700 9px/1 var(--font-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    flex: none;
    touch-action: manipulation;
    transition: background-color var(--t-press) var(--ease-settle);
  }
  .pill.row {
    height: 16px;
    padding: 0 4px;
    background: var(--c);
    color: var(--m);
  }
  .pill.lit { background: var(--hot); color: #1d2135; }
  .pill:hover { box-shadow: 0 0 0 2px var(--paper), 0 0 0 3.5px var(--ink); }
  .pill:focus-visible { outline: 2.5px solid var(--ink); outline-offset: 2px; }
  /* A bigger target for a finger than the pill looks. */
  @media (pointer: coarse) {
    .pill { position: relative; }
    .pill::after { content: ''; position: absolute; inset: -8px -4px; }
  }
</style>
