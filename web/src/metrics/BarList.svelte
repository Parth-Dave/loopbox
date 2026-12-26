<!-- A short ranked list with a thin bar per row: countries, devices, sites, pages, steps. -->
<script lang="ts">
  interface Props {
    rows: { label: string; n: number; note?: string }[];
    /** What 100% is; the largest row when not given. */
    of?: number;
    /** Show the share as a percentage next to the count. */
    percent?: boolean;
    empty?: string;
  }
  let { rows, of, percent = false, empty = 'Nothing yet' }: Props = $props();
  const max = $derived(of ?? Math.max(1, ...rows.map((r) => r.n)));
</script>

{#if rows.length}
  <div class="list">
    {#each rows as r (r.label)}
      <div class="row">
        <span class="t">{r.label}</span>
        <span class="bar"><b style:width="{Math.min(100, (r.n / max) * 100)}%"></b></span>
        <em>{#if percent}{Math.round((r.n / max) * 100)}% <small>{r.note ?? r.n}</small>{:else}{r.n}{/if}</em>
      </div>
    {/each}
  </div>
{:else}
  <p class="empty">{empty}</p>
{/if}

<style>
  .list { display: flex; flex-direction: column; gap: 6px; font-size: 13px; }
  .row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(60px, 34%) auto; gap: 10px; align-items: center; }
  .t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bar { display: block; }
  .bar b { display: block; height: 8px; border-radius: 0 4px 4px 0; background: var(--m-back); min-width: 2px; }
  em { font: 700 12px var(--font-mono); font-style: normal; text-align: right; white-space: nowrap; min-width: 32px; }
  em small { font-weight: 400; color: var(--mute); }
  .empty { margin: 0; color: var(--mute); font-size: 13px; }
</style>
