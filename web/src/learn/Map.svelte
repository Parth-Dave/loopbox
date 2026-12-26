<!--
  The Learn screen (docs/redesign/20, learn-plan-board frames 1 and 2): a map of every lesson by
  area of music, the routes through it, Continue on the picked route, and Today's round. Nothing
  is locked. On a phone the areas are folded cards; on a wide screen they sit side by side.
-->
<script lang="ts">
  import Button from '../kit/Button.svelte';
  import Chip from '../kit/Chip.svelte';
  import Icon from '../kit/Icon.svelte';
  import { ALL, TOPICS, topicOf } from './course';
  import { placeOn, ROUTES, routeOf } from './course/outline';
  import type { Lesson, RouteId, Topic } from './course/types';
  import Mark from './Mark.svelte';
  import { doneIn, nextLesson, PAGES, routeIn, stateOf, type Progress } from './progress';
  import Round from './Round.svelte';
  import { markView, pageNames, statusLine } from './view';

  interface Props {
    progress: Progress;
    wide: boolean;
    onopen: (id: string) => void;
    onroute: (id: RouteId) => void;
    onround: () => void;
    onglossary: () => void;
  }
  let { progress, wide, onopen, onroute, onround, onglossary }: Props = $props();

  const route = $derived(routeIn(progress));
  const r = $derived(routeOf(route));
  const next = $derived(nextLesson(progress));
  const nextFull = $derived(next ? ALL.find((l) => l.id === next.id) : undefined);
  const nextState = $derived(next ? stateOf(progress, next.id) : null);
  const nextStarted = $derived(!!nextState && (nextState.pages > 0 || nextState.at > 0));
  const place = $derived(next ? placeOn(route, next.id) : 0);
  let unfolded = $state<string[]>([]);

  const inArea = (t: Topic): Lesson[] => ALL.filter((l) => l.topic === t.id);
  const onRoute = (l: Lesson): boolean => placeOn(route, l.id) > 0;
  const toggle = (id: string): void => {
    unfolded = unfolded.includes(id) ? unfolded.filter((k) => k !== id) : [...unfolded, id];
  };
  const pct = (id: string): number => Math.round((stateOf(progress, id).pages / PAGES) * 100);
  // Six balanced columns-groups across 3 columns (~14–17 lessons each); filter pills narrow to one area.
  const COLUMNS: Topic['id'][][] = [['rhythm', 'sound'], ['melody', 'patterns'], ['chords', 'arrangement']];
  let topicFilter = $state<'all' | Topic['id']>('all');
  const shownColumns = $derived(topicFilter === 'all' ? COLUMNS : [[topicFilter]]);
</script>

{#snippet row(l: Lesson)}
  {@const s = stateOf(progress, l.id)}
  <button
    type="button"
    class="lr"
    class:cur={next?.id === l.id}
    class:off={!onRoute(l) && !s.done}
    data-lesson-row={l.id}
    data-help="Opens this lesson. Any lesson can be opened, on the route or not."
    data-help-title={l.title}
    onclick={() => onopen(l.id)}
  >
    <Mark mark={markView(progress, l, next, route)} size="small" />
    <span class="n"><b>{l.title}</b><small>{statusLine(s, l)}</small></span>
  </button>
{/snippet}

{#snippet area(t: Topic, foldable: boolean)}
  {@const ls = inArea(t)}
  {@const open = !foldable || unfolded.includes(t.id)}
  {@const here = ls.filter(onRoute).length}
  <section class="tp" style:--c="var(--t-{t.ink})" data-area={t.id}>
    {#if foldable}
      <button type="button" class="tp-h" aria-expanded={open} data-help="Shows or hides the lessons in this part of music." data-help-title={t.title} onclick={() => toggle(t.id)}>
        <i class="sw" data-ink={t.ink}></i><b>{t.title}</b><span class="t-data">{doneIn(progress, ls)} of {ls.length}</span>
      </button>
      {#if !open}
        <small class="sub">{here ? `${here} on ${r.title}` : 'None on this route'}</small>
        <span class="marks">{#each ls as l (l.id)}<span class:off={!onRoute(l) && !stateOf(progress, l.id).done}><Mark mark={markView(progress, l, next, route)} size="mini" /></span>{/each}</span>
      {/if}
    {:else}
      <div class="tp-h"><i class="sw" data-ink={t.ink}></i><b>{t.title}</b><span class="t-data">{doneIn(progress, ls)} of {ls.length}</span></div>
    {/if}
    {#if open}{#each ls as l (l.id)}{@render row(l)}{/each}{/if}
  </section>
{/snippet}

{#snippet routes()}
  <div class="routes" data-routes>
    <span class="t-data">{wide ? 'Pick a route' : 'Route'}</span>
    {#if wide}
      {#each ROUTES as x (x.id)}
        <button type="button" class="rt" class:on={x.id === route} aria-pressed={x.id === route} data-route={x.id} data-help="A route is a suggested order through the map, ending with a project. You can switch any time." data-help-title={x.title} onclick={() => onroute(x.id)}>
          <span class="radio"></span>
          <span class="t"><b>{x.title}</b><small>{x.about}</small></span>
          <span class="c">{doneIn(progress, x.ids.map((id) => ALL.find((l) => l.id === id)!))}/{x.ids.length}</span>
        </button>
      {/each}
    {:else}
      <div class="chips">
        {#each ROUTES as x (x.id)}
          <Chip keepCase pressed={x.id === route} data-route={x.id} data-help="A route is a suggested order through the map, ending with a project. You can switch any time." data-help-title={x.title} onclick={() => onroute(x.id)}>{x.title}</Chip>
        {/each}
      </div>
      <small class="about">{r.about} · {r.ids.length} lessons</small>
    {/if}
  </div>
{/snippet}

{#snippet cont()}
  {@const t = next ? topicOf(next.topic) : TOPICS[4]!}
  <section class="cont" style:--c="var(--t-{t.ink})" data-continue>
    <div class="band">
      {#if !next}
        <Mark mark={{ kind: 'done', label: '', pct: 100, help: false, project: false }} />
        <div class="t"><span class="t-data">{r.title}</span><b>Route complete</b></div>
      {:else if nextStarted}
        <div class="ring" style:--p={pct(next.id)} data-t="{nextState!.pages}/{PAGES}"></div>
        <div class="t"><span class="t-data">Continue · {r.title} · {place} of {r.ids.length}</span><b>{next.title}</b></div>
      {:else}
        <Mark mark={markView(progress, next, next, route)} />
        <div class="t"><span class="t-data">{r.title} · {place} of {r.ids.length} · {t.title}</span><b>{next.title}</b></div>
      {/if}
    </div>
    <div class="in">
      {#if !next}
        <p class="row2">Pick another route, or practise any lesson from its last page.</p>
      {:else if nextStarted}
        <p class="row2">Page {Math.min(PAGES, nextState!.at + 1)} of {PAGES}: {pageNames(next)[Math.min(PAGES - 1, nextState!.at)]}</p>
        <span class="go"><Button variant="primary" data-continue-go data-help="Opens the lesson where you stopped." data-help-title="Continue" onclick={() => onopen(next.id)}>Continue<Icon name="arrow" /></Button></span>
      {:else}
        <p class="row2">{next.about} · about {nextFull?.project ? 10 : 5} minutes</p>
        <span class="go"><Button variant="primary" data-continue-go data-help="Opens the next lesson on your route." data-help-title="Start" onclick={() => onopen(next.id)}>Start<Icon name="arrow" /></Button></span>
      {/if}
    </div>
  </section>
{/snippet}

{#snippet soon()}
  <div class="soon" data-learn-song-soon><div class="t"><b>Learn a song you love</b><small>Pick a song and learn its style. Coming soon.</small></div></div>
{/snippet}

<div class="map" class:wide data-learn-map>
  {#if wide}
    <div class="left">
      <span class="t-data">Learn</span>
      <h1>Learn to make music</h1>
      <p class="lp">Every lesson, sorted by what part of music it’s about. Pick a route, or open anything.</p>
      {@render routes()}
      {@render cont()}
      <Round {progress} {onround} />
      {@render soon()}
    </div>
    <div class="areas-wrap">
      <div class="tfilters" role="group" aria-label="Filter lessons by area">
        <button type="button" class="tf" class:on={topicFilter === 'all'} data-topic-filter="all" onclick={() => (topicFilter = 'all')}>All areas</button>
        {#each TOPICS as t (t.id)}
          <button type="button" class="tf" class:on={topicFilter === t.id} data-topic-filter={t.id} onclick={() => (topicFilter = t.id)}>{t.title}</button>
        {/each}
      </div>
      <div class="areas" class:single={topicFilter !== 'all'} aria-label="Every lesson, by area of music">
        {#each shownColumns as col, i (i)}
          <div class="col">{#each col as id (id)}{@render area(topicOf(id), false)}{/each}</div>
        {/each}
      </div>
    </div>
  {:else}
    <div class="intro">
      <span class="t-data">Learn</span>
      <h1>Learn to make music</h1>
      <p class="lp">Every lesson, sorted by what part of music it’s about. Pick a route, or open anything.</p>
    </div>
    {@render routes()}
    {@render cont()}
    <div class="maph"><b>The map</b><span class="t-data">{doneIn(progress, ALL)} of {ALL.length}</span></div>
    {#each TOPICS as t (t.id)}{@render area(t, true)}{/each}
    <Round {progress} {onround} />
    {@render soon()}
    <span class="gl"><Button variant="quiet" small data-help="Every word the lessons use, in one list." data-help-title="Glossary" onclick={onglossary}><Icon name="learn" />Glossary</Button></span>
  {/if}
</div>

<style>
  .map { display: flex; flex-direction: column; gap: 16px; padding-bottom: 32px; }
  .intro { display: flex; flex-direction: column; gap: 8px; padding-top: 6px; }
  .intro .t-data, .left > .t-data { color: var(--mute); }
  h1 { margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.01em; line-height: 1.2; }
  .lp { margin: 0; color: var(--mute); font-size: 15px; line-height: 1.5; }

  .routes { display: flex; flex-direction: column; gap: 8px; }
  .routes > .t-data { color: var(--mute); }
  .chips { display: flex; gap: 6px; flex-wrap: wrap; }
  .chips :global(button) { font-family: var(--font-ui); font-weight: 700; letter-spacing: 0; font-size: 14px; }
  .about { font-size: 12.5px; color: var(--mute); }
  .rt { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border: 1.5px solid var(--edge); border-radius: 14px; background: var(--card); font: inherit; color: var(--ink); text-align: left; width: 100%; cursor: pointer; }
  .rt.on { border-color: var(--ink); box-shadow: 0 0 0 2px var(--ink); }
  .rt .t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .rt b { font-size: 15px; }
  .rt small { font-size: 12px; color: var(--mute); }
  .rt .c { font: 12px var(--font-mono); color: var(--mute); }
  .radio { width: 18px; height: 18px; flex: none; border-radius: 50%; border: 2px solid var(--edge); background: var(--card); }
  .rt.on .radio { border: 5px solid var(--ink); }

  .cont, .tp { border: 1.5px solid var(--edge); border-radius: 18px; background: var(--card); box-shadow: 0 4px 0 var(--edge); overflow: hidden; flex: none; }
  .tp { border-radius: 16px; }
  .band { display: flex; align-items: center; gap: 12px; padding: 13px 16px; background: color-mix(in srgb, var(--c) 26%, var(--card)); }
  .band .t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .band b { font-size: 18px; }
  .band .t-data { color: var(--ink); }
  .in { padding: 12px 16px 16px; display: flex; flex-direction: column; gap: 10px; }
  .row2 { margin: 0; font-size: 13px; color: var(--mute); }
  .go { display: flex; }
  .go :global(button) { flex: 1; }
  .ring { width: 44px; height: 44px; border-radius: 50%; background: conic-gradient(var(--ink) calc(var(--p) * 1%), var(--beat) 0); position: relative; flex: none; }
  .ring::after { content: attr(data-t); position: absolute; inset: 5px; border-radius: 50%; background: var(--card); display: flex; align-items: center; justify-content: center; font: 700 11px var(--font-mono); color: var(--ink); }

  .maph { display: flex; align-items: baseline; gap: 10px; margin-top: 4px; }
  .maph b { font-size: 17px; }
  .maph .t-data { margin-left: auto; color: var(--mute); }
  .tp-h { display: flex; align-items: center; gap: 9px; padding: 11px 14px; background: color-mix(in srgb, var(--c) 20%, var(--card)); width: 100%; border: 0; font: inherit; color: var(--ink); text-align: left; }
  button.tp-h { cursor: pointer; }
  .tp-h b { font-size: 16px; flex: 1; }
  .tp-h .t-data { color: var(--ink); }
  .sub { display: block; padding: 8px 14px 6px; font-size: 12px; color: var(--mute); }
  .marks { display: flex; gap: 3px; flex-wrap: wrap; padding: 0 14px 11px; }
  .lr { display: flex; align-items: center; gap: 12px; padding: 9px 14px; border: 0; border-top: 1px solid var(--edge); width: 100%; background: none; font: inherit; color: var(--ink); text-align: left; cursor: pointer; }
  .tp-h + .lr { border-top: 0; }
  .lr.cur { background: color-mix(in srgb, var(--hot) 9%, var(--card)); }
  .n { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .n b { font-size: 14.5px; font-weight: 700; }
  .n small { font-size: 12px; color: var(--mute); }

  .soon { border: 1.5px dashed var(--mute); border-radius: 16px; padding: 12px 14px; display: flex; gap: 12px; align-items: center; color: var(--mute); }
  .soon .t { display: flex; flex-direction: column; gap: 2px; flex: 1; }
  .soon b { color: var(--ink); font-size: 15px; }
  .soon small { font-size: 12.5px; }
  .gl { align-self: flex-start; }

  .wide { display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: 28px; padding-top: 20px; align-items: start; }
  .left { display: flex; flex-direction: column; gap: 16px; }
  .left h1 { font-size: 28px; letter-spacing: -0.02em; }
  .left .lp { margin-top: -6px; }
  .areas-wrap { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .tfilters { display: flex; flex-wrap: wrap; gap: 6px; }
  .tf { min-height: 30px; padding: 4px 10px; border: 1.5px solid var(--edge); border-radius: 999px; background: var(--card); color: var(--ink); font: 600 11.5px var(--font-ui); cursor: pointer; }
  .tf.on { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  .areas { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; align-items: start; }
  .areas.single { grid-template-columns: minmax(0, 640px); }
  .col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .areas .lr { padding: 7px 12px; }
  .areas .n b { font-size: 13.5px; }
  .areas .n small { font-size: 11.5px; }
</style>
