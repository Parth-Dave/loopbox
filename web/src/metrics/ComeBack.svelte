<!--
  Coming back: of the people who first came, how many came back within a day, a week and a month,
  then the weekly grid (each row is the people who first came that week).
-->
<script lang="ts">
  import type { Ratio, Report } from '../core/metrics/report';

  interface Props {
    returns: Report['returns'];
    cohorts: Report['cohorts'];
  }
  let { returns, cohorts }: Props = $props();

  const pct = (r: Ratio | null): string => (r ? `${Math.round((r.n / r.of) * 100)}%` : '—');
  const week = (day: string): string => new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const TILES = [
    ['A day', 'd1', 'Of the people who first came, how many came back the next day.'],
    ['A week', 'd7', 'Of the people who first came, how many came back within 7 days.'],
    ['A month', 'd30', 'Of the people who first came, how many came back within 30 days.'],
  ] as const;
</script>

<div class="tiles">
  {#each TILES as [label, key, help] (key)}
    {@const r = returns[key]}
    <div class="mini" data-help={help + ' "—" means not enough days have passed yet.'} data-help-title="Back within {label.toLowerCase()}">
      <span class="d">Back within {label.toLowerCase()}</span>
      <span class="n">{pct(r)}</span>
      <span class="d">{r ? `${r.n} of ${r.of}` : 'not yet'}</span>
    </div>
  {/each}
</div>

<div class="grid" role="table" aria-label="People coming back, by the week they first came">
  <span class="h rl" role="columnheader">First week</span>
  <span class="h" role="columnheader">New</span>
  {#each [0, 1, 2, 3, 4] as k (k)}<span class="h" role="columnheader">Wk {k}</span>{/each}
  {#each cohorts as c (c.week)}
    <span class="rl" role="rowheader">{week(c.week)}</span>
    <span class="h">{c.size}</span>
    {#each [0, 1, 2, 3, 4] as k (k)}
      {@const v = c.weeks[k]}
      {#if v === undefined}
        <span class="x"></span>
      {:else if !c.size}
        <span class="c">—</span>
      {:else}
        {@const p = Math.round((v / c.size) * 100)}
        <span class="c" style:background="color-mix(in srgb, var(--m-back) {k === 0 ? 70 : Math.min(70, 12 + p * 1.6)}%, var(--card))" title="{v} of {c.size}">{p}%</span>
      {/if}
    {/each}
  {/each}
</div>
<p class="cap">Each row is the people who first came that week; each box is how many of them were back in a later week.</p>

<style>
  .tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .mini { border: 1.5px solid var(--edge); border-radius: 12px; padding: 8px 10px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .d { font: 400 11px var(--font-mono); color: var(--mute); }
  .n { font-family: var(--font-slab); font-size: 22px; line-height: 1.1; }
  .grid { display: grid; grid-template-columns: 64px 36px repeat(5, minmax(0, 1fr)); gap: 3px; font-size: 11.5px; }
  .grid span { border-radius: 5px; padding: 5px 0; text-align: center; font-family: var(--font-mono); }
  .c { font-weight: 700; color: var(--ink); background: var(--cell); }
  .h { color: var(--mute); }
  .rl { text-align: left !important; color: var(--mute); }
  .cap { margin: 0; font-size: 12px; color: var(--mute); }
</style>
