<!--
  Feedback on the private metrics page (docs/redesign/17-feedback.md; feedback-board.html, frame
  "metrics"). Messages newest first, marked done here; an idea can become a wish, which visitors
  see with its votes in the Send feedback panel.
-->
<script lang="ts">
  import Segmented from '../kit/Segmented.svelte';
  import { titleFrom, TITLE_MAX, type FeedbackItem, type FeedbackList } from '../core/feedback';
  import { editFeedback, loadFeedback } from '../platform/feedback';

  interface Props {
    days: number;
  }
  let { days }: Props = $props();

  let list = $state.raw<FeedbackList | null>(null);
  let failed = $state(false);
  let view = $state<'new' | 'all'>('new');
  let kind = $state<'both' | 'problem' | 'idea'>('both');
  /** The idea being turned into a wish, and its title so far. */
  let naming = $state<{ id: number; title: string } | null>(null);
  let done = $state(new Map<number, boolean>());

  async function load(): Promise<void> {
    const res = await loadFeedback(days, view === 'all');
    failed = !res;
    if (res) {
      list = res;
      done = new Map();
    }
  }

  $effect(() => {
    void days;
    void view;
    void load();
  });

  const items = $derived((list?.items ?? []).filter((i) => kind === 'both' || i.kind === kind));
  const wishById = $derived(new Map((list?.wishes ?? []).map((w) => [w.id, w])));
  const isDone = (i: FeedbackItem): boolean => done.get(i.id) ?? i.done;
  const shortDay = (day: string): string => new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const PAGE: Record<string, string> = { home: 'Home', studio: 'Studio' };

  async function markDone(i: FeedbackItem): Promise<void> {
    const next = !isDone(i);
    done = new Map(done).set(i.id, next);
    if (!(await editFeedback({ op: 'done', id: i.id, done: next }))) done = new Map(done).set(i.id, !next);
  }

  async function addWish(): Promise<void> {
    if (!naming || !naming.title.trim()) return;
    const ok = await editFeedback({ op: 'wish', id: naming.id, title: naming.title });
    if (ok) {
      naming = null;
      await load();
    }
  }

  async function hide(id: number, hidden: boolean): Promise<void> {
    if (await editFeedback({ op: 'hide', wish: id, hidden })) await load();
  }
</script>

<section class="card fbm" data-feedback-card>
  <div class="top">
    <h2>Feedback<small>{list ? `${list.fresh} new · ${days} days` : ''}</small></h2>
    <span class="sp"></span>
    <Segmented label="Show" value={view} options={[{ value: 'new', label: 'New' }, { value: 'all', label: 'All' }]} onchange={(v) => (view = v as 'new' | 'all')} help="New shows messages not yet marked done; All shows every message in these days." />
    <Segmented label="Kind" value={kind} options={[{ value: 'both', label: 'Both' }, { value: 'problem', label: 'Problems' }, { value: 'idea', label: 'Ideas' }]} onchange={(v) => (kind = v as 'both' | 'problem' | 'idea')} help="Problems people hit, ideas they sent, or both." />
  </div>

  {#if failed}
    <p class="empty">The messages could not be loaded. Try again in a moment.</p>
  {:else if list && !items.length}
    <p class="empty">{view === 'new' ? 'Nothing new.' : 'No messages in these days.'}</p>
  {/if}

  {#if items.length}
    <ul>
      {#each items as i (i.id)}
        <li class:old={isDone(i)} data-feedback-item={i.id}>
          <span class="tag" class:idea={i.kind === 'idea'}>{i.kind === 'idea' ? 'Idea' : 'Problem'}</span>
          <span class="txt">{i.words}</span>
          <span class="acts">
            {#if i.kind === 'idea'}
              {#if i.wish !== null && wishById.get(i.wish)}
                <button type="button" class="on" data-help="This idea is on the wishlist visitors see. Its votes so far." data-help-title="On wishlist" onclick={() => hide(i.wish!, !wishById.get(i.wish!)!.hidden)}>{wishById.get(i.wish)!.hidden ? 'Hidden from wishlist' : `On wishlist · ▲ ${wishById.get(i.wish)!.votes}`}</button>
              {:else}
                <button type="button" data-add-wish data-help="Puts this idea on the wishlist visitors see in Send feedback, under a short title you write." data-help-title="Add to wishlist" onclick={() => (naming = { id: i.id, title: titleFrom(i.words) })}>Add to wishlist</button>
              {/if}
            {/if}
            <button type="button" class:on={isDone(i)} aria-pressed={isDone(i)} data-feedback-done data-help="Marks the message as read and dealt with. New hides it from then on." data-help-title="Done" onclick={() => markDone(i)}>Done</button>
          </span>
          <span class="meta">
            <span>{shortDay(i.day)}</span><span>{PAGE[i.page] ?? i.page}</span><span>{i.device} · {i.browser}</span><span>{i.country}</span>
            {#if i.song}<a href={`/studio#s=${i.song}`} target="_blank" rel="noopener" data-help="Opens the song they added, in a new tab." data-help-title="Open the song">Open the song</a>{/if}
          </span>
          {#if naming?.id === i.id}
            <form class="name" onsubmit={(e) => { e.preventDefault(); void addWish(); }}>
              <input bind:value={naming.title} maxlength={TITLE_MAX} aria-label="Wish title" data-wish-title data-help="The short title visitors see on the wishlist." data-help-title="Wish title" />
              <button type="submit" class="on" data-help="Adds the idea to the wishlist with this title." data-help-title="Add">Add</button>
              <button type="button" data-help="Leaves the wishlist as it is." data-help-title="Cancel" onclick={() => (naming = null)}>Cancel</button>
            </form>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}

  {#if list?.wishes.length}
    <div class="wl" data-wishlist-admin>
      <b>Wishlist</b>
      {#each list.wishes as w (w.id)}
        <span class:hidden={w.hidden}>{w.title} <b>▲ {w.votes}</b>
          <button type="button" class="small" data-help={w.hidden ? 'Shows this idea on the wishlist again.' : 'Takes this idea off the wishlist visitors see. Its votes are kept.'} data-help-title={w.hidden ? 'Show' : 'Hide'} onclick={() => hide(w.id, !w.hidden)}>{w.hidden ? 'Show' : 'Hide'}</button>
        </span>
      {/each}
    </div>
  {/if}
</section>

<style>
  .card { background: var(--card); border: 1.5px solid var(--edge); border-radius: 16px; box-shadow: 0 3px 0 var(--edge); min-width: 0; padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; }
  .top { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  h2 { margin: 0; font-size: 15px; display: flex; align-items: baseline; gap: 8px; }
  h2 small { font: 400 11px var(--font-mono); color: var(--mute); }
  .sp { flex: 1; }
  .empty { margin: 0; color: var(--mute); font-size: 14px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px 14px; padding: 12px 0; border-top: 1px solid var(--edge); align-items: start; }
  li.old { opacity: 0.5; }
  .tag { font: 700 11px var(--font-mono); text-transform: uppercase; letter-spacing: 0.04em; padding: 3px 7px; border-radius: 6px; color: #fff; background: var(--t-rose); margin-top: 2px; }
  .tag.idea { background: var(--t-cobalt); }
  .txt { font-size: 14.5px; line-height: 1.45; overflow-wrap: anywhere; white-space: pre-line; }
  .meta { grid-column: 2; font: 12px var(--font-mono); color: var(--mute); display: flex; gap: 10px; flex-wrap: wrap; }
  .meta a { color: var(--ink); font-weight: 700; }
  .acts { grid-column: 2; display: flex; gap: 8px; flex-wrap: wrap; }
  button { min-height: 30px; padding: 0 10px; border: 1.5px solid var(--ink); border-radius: 9px; background: transparent; color: var(--ink); font: 700 12.5px var(--font-ui); white-space: nowrap; cursor: pointer; }
  button.on { background: var(--ink); color: var(--paper); }
  button.small { min-height: 24px; padding: 0 7px; font-size: 11.5px; margin-left: 4px; }
  .name { grid-column: 2; display: flex; gap: 8px; flex-wrap: wrap; }
  .name input { flex: 1 1 220px; min-height: 32px; border: 1.5px solid var(--ink); border-radius: 9px; background: var(--paper); color: var(--ink); font: 14px var(--font-ui); padding: 0 10px; }
  .wl { padding-top: 12px; border-top: 1.5px solid var(--ink); display: flex; gap: 10px 22px; flex-wrap: wrap; align-items: center; font-size: 14px; }
  .wl b { font: 700 13px var(--font-mono); }
  .wl .hidden { opacity: 0.5; text-decoration: line-through; }
  @media (min-width: 900px) {
    li { grid-template-columns: auto minmax(0, 1fr) auto; }
    .acts { grid-column: 3; grid-row: 1 / span 2; justify-content: flex-end; }
    .name { grid-column: 2 / span 2; }
  }
</style>
