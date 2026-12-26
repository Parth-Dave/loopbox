<!--
  Kit stepper: ‹ 3 › — a whole number with a button either side (docs/redesign/effect-drag-board.html,
  the Bars row). The number takes the arrow keys too. `live` lights it while the same value is
  being dragged somewhere else on the screen.
-->
<script lang="ts">
  interface Props {
    /** What the number is, for screen readers: "First bar". */
    label: string;
    value: number;
    min: number;
    max: number;
    live?: boolean;
    help?: string;
    helpTitle?: string;
    onchange(value: number): void;
    [key: `data-${string}`]: unknown;
  }
  let { label, value, min, max, live = false, help, helpTitle, onchange, ...rest }: Props = $props();

  function set(v: number): void {
    const n = Math.max(min, Math.min(max, v));
    if (n !== value) onchange(n);
  }
  function key(e: KeyboardEvent): void {
    const by = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : 0;
    if (!by) return;
    e.preventDefault();
    set(value + by);
  }
</script>

<span class="stp" class:live data-help={help} data-help-title={helpTitle} {...rest}>
  <button type="button" aria-label="{label}: one less" disabled={value <= min} onclick={() => set(value - 1)}>‹</button>
  <b
    role="spinbutton"
    tabindex="0"
    aria-label={label}
    aria-valuenow={value}
    aria-valuemin={min}
    aria-valuemax={max}
    onkeydown={key}
  >{value}</b>
  <button type="button" aria-label="{label}: one more" disabled={value >= max} onclick={() => set(value + 1)}>›</button>
</span>

<style>
  .stp {
    display: inline-flex;
    align-items: stretch;
    border: 1.5px solid var(--ink);
    border-radius: var(--r-block);
    overflow: hidden;
    background: var(--card);
  }
  button {
    min-width: 34px;
    padding: 6px 10px;
    border: 0;
    background: transparent;
    color: var(--mute);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
    touch-action: manipulation;
  }
  button:hover:not(:disabled) { color: var(--ink); background: var(--cell); }
  button:disabled { opacity: 0.35; cursor: default; }
  b {
    min-width: 34px;
    padding: 7px 2px;
    border-left: 1px solid var(--edge);
    border-right: 1px solid var(--edge);
    font-family: var(--font-slab);
    font-weight: 400;
    font-size: 17px;
    line-height: 1;
    text-align: center;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  b:focus-visible { outline: 2.5px solid var(--ink); outline-offset: -3px; }
  .live b { background: color-mix(in srgb, var(--hot) 40%, transparent); }
</style>
