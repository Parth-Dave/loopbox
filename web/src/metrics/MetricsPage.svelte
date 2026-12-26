<!--
  The private metrics page at /metrics (TASK-012, docs/redesign/metrics-board.html). The Worker's
  lock asks for the metrics key before this page loads (worker/lock.ts); the numbers come from
  GET /api/metrics and are never part of the page itself. Nothing links here.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from '../kit/Icon.svelte';
  import Segmented from '../kit/Segmented.svelte';
  import { inApp } from '../kit/route.svelte';
  import { addDays } from '../core/metrics/note';
  import { RANGES, type Report } from '../core/metrics/report';
  import { counted, loadMetrics, setCounted } from '../platform/metrics';
  import { learnOpen } from '../platform/site';
  import { ui } from '../state/ui.svelte';
  import BarList from './BarList.svelte';
  import ComeBack from './ComeBack.svelte';
  import DailyChart from './DailyChart.svelte';
  import FeedbackCard from './FeedbackCard.svelte';
  import StudioUsage from './StudioUsage.svelte';

  let report = $state.raw<Report | null>(null);
  let problem = $state<string | null>(null);
  let busy = $state(false);
  let site = $state('live');
  let days = $state(30);
  let countMe = $state(counted());
  let width = $state(1200);

  const WHY: Record<string, string> = {
    locked: 'This page is private. Open it again to enter the metrics key.',
    'not-set-up': 'The metrics key is not set yet. Set it with: npx wrangler secret put METRICS_KEY',
    failed: 'The numbers could not be loaded. Try again in a moment.',
  };

  async function load(): Promise<void> {
    busy = true;
    problem = null;
    const res = await loadMetrics(site, days);
    busy = false;
    if (res.ok) {
      report = res.report;
      site = res.report.site;
      countMe = counted();
      return;
    }
    problem = WHY[res.reason] ?? WHY.failed!;
    if (res.reason === 'locked') report = null;
  }

  onMount(() => void load());

  function choose(next: { site?: string; days?: number }): void {
    if (next.site) site = next.site;
    if (next.days) days = next.days;
    void load();
  }

  function toggleCount(): void {
    countMe = !countMe;
    setCounted(countMe);
  }

  const share = (n: number, of: number): string => (of ? `${Math.round((n / of) * 100)}%` : '—');
  const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));
  const weekday = (day: string): string => new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });
  const shortDay = (day: string): string => new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  let regions: Intl.DisplayNames | null = null;
  try {
    regions = new Intl.DisplayNames(['en'], { type: 'region' });
  } catch {
    regions = null;
  }
  const country = (code: string): string => (code === 'XX' || !code ? 'Unknown' : (regions?.of(code) ?? code));
  const DEVICE: Record<string, string> = { phone: 'Phone', computer: 'Computer', tablet: 'Tablet' };
  const KEPT: Record<string, string> = {
    bot: 'Bots, by their browser name',
    elsewhere: 'Sent from another site or a script',
    malformed: 'Broken or impossible notes',
    'feedback-bot': 'Feedback from bots',
    'feedback-limit': 'Feedback over the limit',
    'feedback-full': 'Feedback past the daily cap',
    'vote-bot': 'Votes from bots',
    'vote-limit': 'Votes over the limit',
  };

  /** The first rows of a list, with the rest added up as "Other". */
  function topRows(rows: [string, number][], name: (k: string) => string, n = 6): { label: string; n: number }[] {
    const head = rows.slice(0, n).map(([k, v]) => ({ label: name(k), n: v }));
    const rest = rows.slice(n).reduce((s, [, v]) => s + v, 0);
    return rest ? [...head, { label: `Other (${rows.length - n})`, n: rest }] : head;
  }

  const r = $derived(report);
  const phone = $derived(width < 900);
  const weekChange = $derived(r && r.people.weekBefore ? Math.round(((r.people.week - r.people.weekBefore) / r.people.weekBefore) * 100) : null);
  const steps = $derived.by(() => {
    if (!r) return [];
    const rows = [
      { label: 'Opened Studio', n: r.did.studio },
      { label: 'Pressed Play', n: r.did.play },
      { label: 'Changed the song', n: r.did.edit },
      { label: 'Started a new song', n: r.did.song },
    ];
    if (learnOpen || r.did.level) rows.push({ label: 'Passed a Learn level', n: r.did.level });
    return rows;
  });
  const pages = $derived.by(() => {
    if (!r) return [];
    const rows = [
      { label: 'Home', n: r.did.home },
      { label: 'Studio', n: r.did.studio },
    ];
    if (learnOpen || r.did.learn) rows.push({ label: 'Learn', n: r.did.learn });
    return rows.sort((a, b) => b.n - a.n);
  });
  const keptTotal = $derived(r ? r.kept.reduce((s, [, n]) => s + n, 0) : 0);
</script>

<div class="metrics" bind:clientWidth={width} data-metrics>
  <header class="top">
    <a class="wm t-slab" href="/" use:inApp aria-label="Loopbox home" data-help="Back to the home page." data-help-title="Loopbox">LOOPBOX</a>
    <span class="pt t-slab">Metrics</span>
    <span class="sp"></span>
    {#if r && !phone}
      {#if r.sites.length > 1}
        <Segmented label="Site" value={site} options={r.sites.map((s) => ({ value: s, label: s === 'live' ? 'loopbox.party' : 'Staging' }))} onchange={(v) => choose({ site: v })} help="Which site's visitors to show: the public site or staging." />
      {/if}
      <Segmented label="Days" value={days} options={RANGES.map((d) => ({ value: d, label: `${d} days` }))} onchange={(v) => choose({ days: v })} help="How many days of numbers to show, ending today." />
      <button type="button" class="switch" role="switch" aria-checked={countMe} onclick={toggleCount} data-help="Off means this browser's own visits are never counted, so your testing does not show up. It turns off the first time the numbers load in this browser." data-help-title="Count this browser">Count this browser <i></i></button>
    {/if}
    <button type="button" class="round" aria-label="Night mode" aria-pressed={ui.night} data-help="Switches between day paper and night paper." data-help-title="Night mode" onclick={() => ui.toggleNight()}><Icon name="moon" size={17} /></button>
  </header>

  {#if !r}
    <div class="lock" data-metrics-lock>
      <span class="badge" aria-hidden="true"><svg viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></g></svg></span>
      {#if busy && !problem}
        <p>Loading the numbers…</p>
      {:else}
        <h1>This page is private</h1>
        <p role="alert">{problem ?? WHY.locked}</p>
        <a class="go" href="/metrics" data-help="Opens the page again from the site, which asks for the metrics key." data-help-title="Open again">Open again</a>
      {/if}
    </div>
  {:else}
    {#if phone}
      <div class="bar">
        {#if r.sites.length > 1}
          <Segmented label="Site" value={site} options={r.sites.map((s) => ({ value: s, label: s === 'live' ? 'Live' : 'Staging' }))} onchange={(v) => choose({ site: v })} help="Which site's visitors to show: the public site or staging." />
        {/if}
        <span class="sp"></span>
        <Segmented label="Days" value={days} options={RANGES.map((d) => ({ value: d, label: `${d} d` }))} onchange={(v) => choose({ days: v })} help="How many days of numbers to show, ending today." />
      </div>
    {/if}
    {#if problem}<p class="problem" role="alert">{problem}</p>{/if}

    <section class="tiles" aria-label="Main numbers" class:busy>
      <div class="tile" data-tile="today" data-help="Browsers that opened Loopbox today (UTC). One browser is one person." data-help-title="People today">
        <span class="l">People today</span><span class="n">{r.people.today}</span>
        <span class="d"><b>{signed(r.people.today - r.people.lastWeekSameDay)}</b> on last {weekday(addDays(r.today, -7))}</span>
      </div>
      <div class="tile" data-help="Browsers seen at least once in the last 7 days, each counted once." data-help-title="This week">
        <span class="l">This week</span><span class="n">{r.people.week}</span>
        <span class="d">{#if weekChange !== null}<b>{signed(weekChange)}%</b> on the week before{:else}last 7 days{/if}</span>
      </div>
      {#if !phone}
        <div class="tile" data-help="Browsers seen at least once in the last 30 days, each counted once." data-help-title="This month">
          <span class="l">This month</span><span class="n">{r.people.month}</span><span class="d">last 30 days</span>
        </div>
      {/if}
      <div class="tile" data-help="Of today's people, the share who had been here on an earlier day." data-help-title="Came back today">
        <span class="l">Came back today</span><span class="n">{share(r.backToday, r.people.today)}</span>
        <span class="d">{r.backToday} of {r.people.today}{phone ? '' : ' were here before'}</span>
      </div>
      {#if !phone}
        <div class="tile" data-help="People today divided by people this month. Higher means people come more often." data-help-title="Stickiness">
          <span class="l">Stickiness</span><span class="n">{share(r.people.today, r.people.month)}</span><span class="d">people today ÷ this month</span>
        </div>
      {:else}
        <div class="tile" data-help="Of the people who first came, how many came back within 7 days." data-help-title="Back within a week">
          <span class="l">Back in a week</span><span class="n">{r.returns.d7 ? share(r.returns.d7.n, r.returns.d7.of) : '—'}</span><span class="d">{r.returns.d7 ? `${r.returns.d7.n} of ${r.returns.d7.of}` : 'not yet'}</span>
        </div>
      {/if}
    </section>

    {#if r.site === r.sites[0]}<FeedbackCard {days} />{/if}

    {#if !r.visits}
      <p class="empty">No visits counted in these {r.days} days yet. Visits show up here about a minute after they happen.</p>
    {/if}

    <section class="row one">
      <div class="card">
        <h2>People each day<small>{shortDay(r.daily[0]?.day ?? r.today)} – {shortDay(r.today)}</small></h2>
        <DailyChart daily={r.daily} today={r.today} height={phone ? 170 : 300} />
      </div>
      <div class="card">
        <h2>Coming back<small>by first week</small></h2>
        <ComeBack returns={r.returns} cohorts={r.cohorts} />
      </div>
    </section>

    {#if r.studioUsage}
      <section class="card" data-studio-usage><StudioUsage usage={r.studioUsage} /></section>
    {/if}

    <section class="row three">
      <div class="card">
        <h2>What people do<small>of {r.visits} visits</small></h2>
        <BarList percent of={Math.max(1, r.visits)} rows={steps} />
        <div class="pair">
          <div class="mini" data-help="Recorded foreground minutes divided by counted Studio opens. Time is sent after roughly 30 seconds have accumulated." data-help-title="Time in Studio">
            <span class="d">Time in Studio, per visit</span><span class="n">{r.did.studio ? `${Math.round(r.minutes / r.did.studio)} min` : '—'}</span>
          </div>
          <div class="mini" data-help="How many times people pressed New song." data-help-title="Songs started">
            <span class="d">Songs started</span><span class="n">{r.did.song}</span>
          </div>
        </div>
        <h2>Pages</h2>
        <BarList rows={pages} />
      </div>
      <div class="card">
        <h2>Where from<small>country, visits</small></h2>
        <BarList rows={topRows(r.countries, country)} />
        <h2>Device</h2>
        <BarList rows={topRows(r.devices, (k) => DEVICE[k] ?? k)} />
      </div>
      <div class="card">
        <h2>Came from<small>other sites</small></h2>
        <BarList rows={topRows(r.refs, (k) => k || 'Typed, bookmarked or an app')} />
        <h2>Kept out<small>{r.days} days</small></h2>
        <div class="kept" data-help="Notes the counter threw away, so bots never mix into the people numbers. Cloudflare also blocks scanners before they reach the site; those are in Cloudflare's Security page." data-help-title="Kept out">
          <span class="n">{keptTotal}</span><span>notes thrown away</span>
          {#each r.kept as [why, n] (why)}<span class="n s">{n}</span><span class="s">{KEPT[why] ?? why}</span>{/each}
          <span class="n">{r.errorCount}</span><span>page errors people hit</span>
        </div>
        {#if r.errors.length}
          <details class="errors">
            <summary>Show the errors</summary>
            <ul>{#each r.errors as e, i (i)}<li><b>{shortDay(e.day)}</b> · {e.page ?? 'page'} · {e.message}</li>{/each}</ul>
          </details>
        {/if}
      </div>
    </section>

    <footer class="note">
      <span><b>Counted:</b> browsers, not people. Someone on a phone and a laptop counts twice.</span>
      <span><b>Not stored:</b> names, addresses, IP addresses, cookies or IDs.</span>
      <span>Kept for 13 months. Days are in UTC.</span>
      {#if phone}<button type="button" class="switch" role="switch" aria-checked={countMe} onclick={toggleCount} data-help="Off means this browser's own visits are never counted." data-help-title="Count this browser">Count this browser <i></i></button>{/if}
    </footer>
  {/if}
</div>

<style>
  .metrics {
    --m-back: #6278d6;
    --m-new: #e58aa8;
    min-height: 100dvh;
    padding: 14px 16px 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    max-width: 1440px;
    margin: 0 auto;
    color: var(--ink);
  }
  :global(:root[data-theme='dark']) .metrics { --m-back: #6e80da; --m-new: #cf7092; }
  @media (prefers-color-scheme: dark) {
    :global(:root:not([data-theme='light'])) .metrics { --m-back: #6e80da; --m-new: #cf7092; }
  }
  .top { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .wm { font-size: 22px; letter-spacing: 0.02em; text-shadow: 2px 2px 0 var(--hot); color: var(--ink); text-decoration: none; padding: 10px 0; }
  .pt { font-size: 18px; letter-spacing: 0.02em; }
  .sp { flex: 1; }
  .round { width: 44px; height: 44px; border-radius: 50%; border: 1.5px solid var(--edge); background: transparent; color: var(--ink); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
  .switch { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; background: none; border: 0; color: var(--ink); font: 500 13px var(--font-ui); cursor: pointer; padding: 0; }
  .switch i { width: 34px; height: 20px; border-radius: 10px; background: var(--edge); position: relative; flex: none; transition: background var(--t-press); }
  .switch i::after { content: ''; position: absolute; top: 3px; left: 3px; width: 14px; height: 14px; border-radius: 50%; background: var(--paper); transition: left var(--t-press); }
  .switch[aria-checked='true'] i { background: var(--ink); }
  .switch[aria-checked='true'] i::after { left: 17px; }
  .bar { display: flex; gap: 8px; align-items: center; }

  .lock { margin: auto; width: min(100%, 380px); display: flex; flex-direction: column; gap: 12px; text-align: center; padding: 40px 0; }
  .badge { width: 56px; height: 56px; border-radius: 50%; border: 1.5px solid var(--edge); display: flex; align-items: center; justify-content: center; align-self: center; }
  .badge svg { width: 26px; height: 26px; }
  .lock h1 { margin: 0; font-size: 20px; }
  .lock p { margin: 0; color: var(--mute); font-size: 14px; }
  .go { display: inline-flex; align-items: center; justify-content: center; text-decoration: none; background: var(--ink); color: var(--paper); border: 1.5px solid var(--ink); border-radius: 11px; padding: 12px 16px; min-height: 48px; font: 700 15px var(--font-ui); box-shadow: 0 3px 0 var(--hot); cursor: pointer; }
  .problem { margin: 0; color: var(--ink); font-weight: 700; font-size: 14px; }
  .empty { margin: 0; color: var(--mute); font-size: 14px; }

  .tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; transition: opacity var(--t-press); }
  .tiles.busy { opacity: 0.6; }
  .tile, .card { background: var(--card); border: 1.5px solid var(--edge); border-radius: 14px; box-shadow: 0 3px 0 var(--edge); min-width: 0; }
  .tile { padding: 11px 14px 12px; display: flex; flex-direction: column; gap: 3px; }
  .tile .n { font-family: var(--font-slab); font-size: 26px; line-height: 1.05; }
  .l { font-weight: 700; font-size: 13px; }
  .d { font: 400 11px var(--font-mono); color: var(--mute); }
  .d b { color: var(--ink); }
  .row { display: grid; gap: 14px; }
  .card { padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; border-radius: 16px; }
  .card h2 { margin: 6px 0 0; font-size: 15px; display: flex; align-items: baseline; gap: 6px; }
  .card h2:first-child { margin-top: 0; }
  .card h2 small { margin-left: auto; font: 400 11px var(--font-mono); color: var(--mute); }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; border-top: 1.5px solid var(--edge); padding-top: 10px; }
  .mini { border: 1.5px solid var(--edge); border-radius: 12px; padding: 8px 10px; display: flex; flex-direction: column; gap: 2px; }
  .mini .n { font-family: var(--font-slab); font-size: 22px; line-height: 1.1; }
  .kept { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; align-items: baseline; font-size: 13px; }
  .kept .n { font-family: var(--font-slab); font-size: 20px; text-align: right; }
  .kept .s { font-size: 12px; color: var(--mute); }
  .kept .n.s { font-size: 15px; color: var(--ink); }
  .errors { font-size: 12px; }
  .errors summary { cursor: pointer; font-weight: 700; min-height: 32px; }
  .errors ul { margin: 6px 0 0; padding-left: 18px; color: var(--mute); display: flex; flex-direction: column; gap: 4px; overflow-wrap: anywhere; }
  .note { display: flex; flex-wrap: wrap; gap: 6px 16px; align-items: center; font-size: 12px; color: var(--mute); border-top: 1.5px solid var(--edge); padding-top: 8px; margin-top: auto; }
  .note b { color: var(--ink); }

  @media (min-width: 900px) {
    .metrics { padding: 18px 32px 20px; gap: 16px; }
    .wm { font-size: 24px; }
    .pt { font-size: 20px; }
    .tiles { grid-template-columns: repeat(5, 1fr); gap: 12px; }
    .tile .n { font-size: 32px; }
    .row.one { grid-template-columns: minmax(0, 1fr) 400px; }
    .row.three { grid-template-columns: 1.25fr 1fr 1fr; }
  }
</style>
