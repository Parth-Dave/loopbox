<script lang="ts">
  import type { StudioUsage } from '../core/metrics/report';
  import { middleBand, STUDIO_REASONS, STUDIO_STAGES, STUDIO_TIME_BANDS } from '../core/metrics/studio';
  import BarList from './BarList.svelte';

  let { usage }: { usage: StudioUsage } = $props();
  const total = $derived(usage.views.reduce((sum, row) => sum + row.bands.reduce((n, count) => n + count, 0), 0));
  const middle = $derived(middleBand(usage.views));
  const reasons = $derived(usage.reasons.filter((row) => row.count > 0).map((row) => ({
    label: STUDIO_REASONS[row.reason], n: row.count,
  })));
</script>

<h2>First Studio view</h2>
<p>One view per browser per day, from opening Studio until leaving it or closing the page. Time counts only while Studio is on screen.</p>
{#if total}
  <div class="table-wrap">
    <table aria-label="First Studio views by activity and time on screen">
      <thead><tr>
        <th scope="col">What happened</th>
        {#each STUDIO_TIME_BANDS as band (band)}<th scope="col">{band}</th>{/each}
      </tr></thead>
      <tbody>
        {#each usage.views as row (row.stage)}
          <tr>
            <th scope="row">{STUDIO_STAGES[row.stage]}</th>
            {#each row.bands as count}<td>{count}</td>{/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p>{total} {total === 1 ? 'view' : 'views'} recorded in this range.</p>
  {#if middle !== null}
    <p class="typical" data-typical-view>Typical view <strong>{STUDIO_TIME_BANDS[middle]}</strong> <span>at least half were this long or shorter</span></p>
  {/if}
{:else}
  <p>No first Studio views recorded yet.</p>
{/if}

<h3>What got in the way</h3>
<BarList rows={reasons} empty="No answers from Studio feedback yet." />

<style>
  h2, h3, p { margin: 0; }
  h2 { font-size: 16px; }
  h3 { font-size: 14px; }
  p { color: var(--mute); font-size: 13px; line-height: 1.45; }
  .table-wrap { min-width: 0; overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 8px 5px; border-bottom: 1px solid var(--edge); text-align: right; }
  th:first-child { text-align: left; }
  thead th:not(:first-child) { white-space: nowrap; }
  td { font-variant-numeric: tabular-nums; }
  .typical { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; color: var(--ink); }
  .typical strong { font-size: 15px; }
  .typical span { color: var(--mute); }
</style>
