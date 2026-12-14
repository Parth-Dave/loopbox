<!--
  Kit slider: one value on a thick line with a round handle, and plain words for its two ends.
  The value changes while dragging, so the sound can follow the finger.
    ink      a track ink name for the filled part; ink colour when left out
    compact  no label row: just the line (for the mix rows)
-->
<script lang="ts">
  interface Props {
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    /** Words for the low and high ends, e.g. "dark" and "bright". */
    lo?: string;
    hi?: string;
    /** Shown instead of the end words, e.g. "120 BPM". */
    display?: string;
    ink?: string;
    compact?: boolean;
    /** Explanation shown in "what is this?" mode and as a hover hint. */
    help?: string;
    oninput(value: number): void;
    /** A press on the handle began: one drag can then be one undo step. */
    onstart?(): void;
  }
  let { label, value, min, max, step = 1, lo, hi, display, ink, compact = false, help, oninput, onstart }: Props = $props();
  const uid = $props.id();
  const side = $derived(display ?? (lo && hi ? `${lo} to ${hi}` : ''));
</script>

<div
  class="slider"
  class:compact
  style:--c={ink ? `var(--t-${ink})` : 'var(--ink)'}
  data-help={help}
  data-help-title={help ? label : undefined}
  title={help}
>
  {#if !compact}
    <div class="top">
      <label for={uid}>{label}</label>
      {#if side}<output for={uid}>{side}</output>{/if}
    </div>
  {/if}
  <input
    id={uid}
    type="range"
    aria-label={compact ? label : undefined}
    {min}
    {max}
    {step}
    {value}
    style:--fill="{((value - min) / (max - min)) * 100}%"
    onpointerdown={() => onstart?.()}
    onkeydown={() => onstart?.()}
    oninput={(e) => oninput(Number(e.currentTarget.value))}
  />
</div>

<style>
  .slider {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    font-size: 13px;
  }
  label { font-weight: 700; }
  output { color: var(--mute); font-size: 12px; white-space: nowrap; }
  input {
    appearance: none;
    -webkit-appearance: none;
    width: 100%;
    height: 28px;
    margin: 0;
    background: transparent;
    touch-action: pan-y;
    cursor: pointer;
  }
  input::-webkit-slider-runnable-track {
    height: 12px;
    border-radius: 6px;
    background: linear-gradient(to right, var(--c) var(--fill), var(--cell) var(--fill));
  }
  input::-moz-range-track {
    height: 12px;
    border-radius: 6px;
    background: linear-gradient(to right, var(--c) var(--fill), var(--cell) var(--fill));
  }
  input::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 22px;
    height: 22px;
    margin-top: -5px;
    border-radius: 50%;
    background: var(--card);
    border: 1.5px solid var(--edge);
    box-shadow: 0 2px 0 var(--edge);
  }
  input::-moz-range-thumb {
    width: 19px;
    height: 19px;
    border-radius: 50%;
    background: var(--card);
    border: 1.5px solid var(--edge);
    box-shadow: 0 2px 0 var(--edge);
  }
  input:focus-visible { outline: none; }
  input:focus-visible::-webkit-slider-thumb { border-color: var(--ink); border-width: 2.5px; }
  input:focus-visible::-moz-range-thumb { border-color: var(--ink); border-width: 2.5px; }
  @media (pointer: coarse) {
    input { height: 34px; }
    input::-webkit-slider-thumb { width: 26px; height: 26px; margin-top: -7px; }
  }
</style>
