<!--
  Kit segmented control: a few choices in one outlined row, one of them chosen.
  Used for the Song / Sounds / Mix tabs on desktop and for small choices everywhere.
  With `grid`, the choices sit in rows of three, each with an optional small
  second line (`sub`), like the "Plays on" ladder of an effect (docs/redesign/effects-board.html).
-->
<script lang="ts" generics="T extends string | number">
  interface Option {
    value: T;
    label: string;
    /** A small second line under the label, e.g. "every instrument". */
    sub?: string;
    hint?: string;
  }
  interface Props {
    options: Option[];
    value: T;
    /** What the group chooses, read out by screen readers. */
    label: string;
    onchange(value: T): void;
    /** Explanation shown in "what is this?" mode. */
    help?: string;
    /** Allow a long set of choices to wrap onto multiple rows. */
    wrap?: boolean;
    /** Lay the choices out in rows of three. */
    grid?: boolean;
  }
  let { options, value, label, onchange, help, wrap = false, grid = false }: Props = $props();
</script>

<div
  class="seg"
  class:wrap
  class:grid
  role="radiogroup"
  aria-label={label}
  data-help={help}
  data-help-title={help ? label : undefined}
>
  {#each options as o (o.value)}
    <button
      type="button"
      role="radio"
      aria-checked={o.value === value}
      aria-label={o.sub ? `${o.label}, ${o.sub}` : undefined}
      class:on={o.value === value}
      title={o.hint}
      onclick={() => o.value !== value && onchange(o.value)}
    >{o.label}{#if o.sub}<small>{o.sub}</small>{/if}</button>
  {/each}
</div>

<style>
  .seg {
    display: inline-flex;
    border: 1.5px solid var(--ink);
    border-radius: var(--r-block);
    max-width: 100%;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .seg::-webkit-scrollbar { display: none; }
  .seg.wrap { flex-wrap: wrap; overflow: visible; }
  .seg.grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); overflow: hidden; width: 100%; }
  button {
    flex: 1 0 auto;
    min-width: 30px;
    min-height: 28px;
    padding: 5px 12px;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: var(--ink);
    font-size: 12.5px;
    font-weight: 700;
    white-space: nowrap;
    touch-action: manipulation;
    transition: background var(--t-press) var(--ease-settle);
  }
  .grid button {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 42px;
    padding: 6px 4px;
    line-height: 1.15;
    white-space: normal;
    text-align: center;
    border-left: 1px solid var(--edge);
    border-top: 1px solid var(--edge);
  }
  .grid button:nth-child(-n + 3) { border-top: 0; }
  .grid button:first-child { border-left: 0; }
  .grid button:nth-child(3n + 1) { border-left: 0; }
  small {
    display: block;
    margin-top: 2px;
    font-family: var(--font-mono);
    font-size: 9px;
    font-weight: 400;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    opacity: 0.75;
  }
  button:hover { background: var(--cell); }
  button.on {
    background: var(--ink);
    color: var(--paper);
  }
  button:focus-visible { outline-offset: -3px; }
  @media (pointer: coarse) {
    button { min-height: 38px; font-size: 13.5px; }
    .grid button { min-height: 46px; }
  }
</style>
