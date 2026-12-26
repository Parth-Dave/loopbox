<!--
  People each day, split into new and came back (stacked bars). Pointing at or tapping a day shows
  its numbers in the line above; "Show as table" swaps the chart for the same numbers in a table.
-->
<script lang="ts">
  import type { Report } from '../core/metrics/report';

  interface Props {
    daily: Report['daily'];
    today: string;
    height: number;
  }
  let { daily, today, height }: Props = $props();

  let width = $state(600);
  let picked = $state<number | null>(null);
  let table = $state(false);

  const fmt = (day: string): string =>
    day === today ? 'Today' : new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

  const L = 30;
  const T = 8;
  const B = 22;
  const wide = $derived(width >= 560);
  const R = $derived(wide ? 96 : 8);
  const max = $derived.by(() => {
    const top = Math.max(4, ...daily.map((d) => d.fresh + d.back));
    const step = top <= 10 ? 2 : top <= 40 ? 10 : top <= 100 ? 20 : top <= 400 ? 100 : 10 ** Math.floor(Math.log10(top));
    return Math.ceil(top / step) * step;
  });
  const ticks = $derived([0, max / 2, max]);
  const pw = $derived(Math.max(10, width - L - R));
  const ph = $derived(height - T - B);
  const step = $derived(pw / Math.max(1, daily.length));
  const bw = $derived(Math.max(2, Math.min(28, step - 2)));
  const every = $derived(Math.max(1, Math.ceil(daily.length / (width / 70))));
  const shown = $derived(daily[picked ?? daily.length - 1]);
  const y = (v: number): number => T + ph - (v / max) * ph;

  function point(e: PointerEvent): void {
    const box = (e.currentTarget as SVGElement).getBoundingClientRect();
    const i = Math.floor((e.clientX - box.left - L) / step);
    picked = i >= 0 && i < daily.length ? i : null;
  }

  function topPath(x: number, top: number, bottom: number): string {
    const r = Math.min(4, bw / 2, bottom - top);
    return `M${x},${bottom} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${bottom} Z`;
  }
</script>

<div class="head">
  <span class="legend"><i class="back"></i>Came back</span>
  <span class="legend"><i class="new"></i>New</span>
  <button type="button" class="link" aria-pressed={table} data-help="Shows the same numbers as a table." data-help-title="Show as table" onclick={() => (table = !table)}>{table ? 'Show as chart' : 'Show as table'}</button>
</div>
{#if shown}
  <p class="readout" aria-live="polite"><b>{fmt(shown.day)}</b> · {shown.fresh + shown.back} people · {shown.back} came back · {shown.fresh} new</p>
{/if}

{#if table}
  <div class="table">
    <table>
      <thead><tr><th>Day</th><th>People</th><th>Came back</th><th>New</th></tr></thead>
      <tbody>
        {#each [...daily].reverse() as d (d.day)}
          <tr><td>{fmt(d.day)}</td><td>{d.fresh + d.back}</td><td>{d.back}</td><td>{d.fresh}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <div class="chart" bind:clientWidth={width}>
    <svg
      {width}
      {height}
      viewBox="0 0 {width} {height}"
      role="img"
      aria-label="People each day, new and came back"
      onpointermove={point}
      onpointerdown={point}
      onpointerleave={() => (picked = null)}
    >
      {#each ticks as v (v)}
        {#if v}<line class="grid" x1={L} x2={L + pw} y1={y(v)} y2={y(v)} />{/if}
        <text x={L - 6} y={y(v) + 3.5} text-anchor="end">{v}</text>
      {/each}
      {#each daily as d, i (d.day)}
        {@const x = L + i * step + (step - bw) / 2}
        {@const yb = y(d.back)}
        <g opacity={picked === null || picked === i ? 1 : 0.45}>
          {#if d.back}<rect {x} y={yb} width={bw} height={T + ph - yb} class="back" />{/if}
          {#if d.fresh}<path d={topPath(x, y(d.back + d.fresh) - (d.back ? 2 : 0), yb - (d.back ? 2 : 0))} class="new" />{/if}
        </g>
        {#if (i % every === 0 && i < daily.length - every) || i === daily.length - 1}
          {@const last = i === daily.length - 1}
          <text x={last ? x + bw : x + bw / 2} y={height - 6} text-anchor={last ? 'end' : 'middle'}>{fmt(d.day)}</text>
        {/if}
        {#if wide && i === daily.length - 1}
          {#if d.back}<text class="lab" x={x + bw + 8} y={(yb + T + ph) / 2 + 4}>{d.back} came back</text>{/if}
          {#if d.fresh}<text class="lab" x={x + bw + 8} y={(y(d.back + d.fresh) + yb) / 2 + 4}>{d.fresh} new</text>{/if}
        {/if}
      {/each}
      <line class="base" x1={L} x2={L + pw} y1={T + ph} y2={T + ph} />
    </svg>
  </div>
{/if}

<style>
  .head { display: flex; gap: 14px; align-items: center; font-size: 12px; color: var(--mute); }
  .legend { display: inline-flex; align-items: center; gap: 6px; }
  .legend i { width: 10px; height: 10px; border-radius: 3px; }
  i.back, rect.back { background: var(--m-back); fill: var(--m-back); }
  i.new, path.new { background: var(--m-new); fill: var(--m-new); }
  .link { margin-left: auto; background: none; border: 0; padding: 10px 0; min-height: 44px; color: var(--ink); font: 700 12px var(--font-ui); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .readout { margin: 0; font-size: 12px; color: var(--mute); }
  .readout b { color: var(--ink); }
  .chart { width: 100%; touch-action: pan-y; }
  svg { display: block; }
  text { font-family: var(--font-mono); font-size: 10.5px; fill: var(--mute); }
  text.lab { font-family: var(--font-ui); font-size: 12px; font-weight: 700; fill: var(--ink); }
  .grid { stroke: var(--edge); stroke-width: 1; }
  .base { stroke: var(--ink); stroke-width: 1.5; }
  .table { max-height: 320px; overflow: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: right; padding: 6px 8px; border-top: 1px solid var(--edge); }
  th:first-child, td:first-child { text-align: left; }
  th { font: 400 11px var(--font-mono); color: var(--mute); text-transform: uppercase; letter-spacing: 0.06em; }
</style>
