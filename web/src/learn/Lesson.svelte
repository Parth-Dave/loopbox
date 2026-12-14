<!--
  One lesson: four page tabs (Listen, Learn, Try, Check; a project's fourth is Save), then Done.
  On a wide screen a rail lists the area's lessons and this lesson's pages (learn-board, section 6).
  On Start here, the Try page's work goes into the learner's own song (course/yoursong.ts).
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { Song } from '../core/song/types';
  import Button from '../kit/Button.svelte';
  import Icon from '../kit/Icon.svelte';
  import { input } from '../kit/input.svelte';
  import type { LearnAudio, LearnPlayback } from './audio';
  import { ALL, topicOf } from './course';
  import { ADDS, songStart } from './course/yoursong';
  import type { Lesson } from './course/types';
  import Check from './Check.svelte';
  import Dock from './Dock.svelte';
  import Done from './Done.svelte';
  import LessonHead from './LessonHead.svelte';
  import Mark from './Mark.svelte';
  import PageBody from './PageBody.svelte';
  import { learnKeys } from './keys.svelte';
  import { finishLesson, finishPage, nextLesson, PAGES, routeIn, stateOf, update, type Progress } from './progress';
  import SavePage from './SavePage.svelte';
  import { after, markView, pageNames, whereLine } from './view';

  interface Props {
    lesson: Lesson;
    start: number;
    progress: Progress;
    audio: LearnAudio | null;
    playback: LearnPlayback;
    onprogress: (p: Progress) => void;
    onclose: () => void;
    onopen: (id: string) => void;
    onpractise: () => void;
    explain?: boolean;
    onexplain?: () => void;
  }
  let { lesson, start, progress, audio, playback, onprogress, onclose, onopen, onpractise, explain = false, onexplain }: Props = $props();

  let page = $state(untrack(() => start));
  /** The learner's song on each page, kept while the lesson is open. Finish your song opens on theirs. */
  let songs = $state.raw<(Song | undefined)[]>(untrack(() => (lesson.id === 'first-song' && progress.song ? [undefined, undefined, progress.song] : [])));
  let more = $state(false);

  const names = $derived(pageNames(lesson));
  const st = $derived(stateOf(progress, lesson.id));
  const pages = $derived([lesson.listen, lesson.learn, lesson.try]);
  const wide = $derived(input.layout === 'desktop');
  const route = $derived(routeIn(progress));
  const following = $derived(after(lesson, route));
  const siblings = $derived(ALL.filter((l) => l.topic === lesson.topic));
  const next = $derived(nextLesson(progress));
  const pagePlaying = $derived(playback.playing && playback.tag === 'page');
  const hasPlay = $derived(page < 3 && pages[page]?.play !== 'none');

  function go(to: number): void {
    audio?.stop();
    page = to;
    if (!st.done && to < PAGES) onprogress(update(progress, lesson.id, { at: to }));
    window.scrollTo({ top: 0 });
  }
  function forward(): void {
    let p = finishPage(progress, lesson.id, page);
    const add = ADDS[lesson.id];
    if (page === 2 && add && songs[2]) p = { ...p, song: add(p.song ?? songStart(), songs[2]) };
    onprogress(page === PAGES - 1 ? finishLesson(p, lesson.id, 0, 0) : p);
    go(page + 1);
  }
  function finishCheck(right: number, helped: number): void {
    onprogress(finishLesson(progress, lesson.id, right, helped));
    go(PAGES);
  }
  function keep(i: number, s: Song): void {
    const copy = songs.slice();
    copy[i] = s;
    songs = copy;
  }
  const where = $derived(whereLine(lesson, route));
</script>

{#snippet tabs()}
  <div class="steps" role="tablist" aria-label="Pages of this lesson">
    {#each names as name, i (name)}
      <button type="button" role="tab" aria-selected={page === i} class:on={page === i} class:dn={page !== i && (st.pages > i || st.done)} data-tab={i} data-help="Opens the {name} page of this lesson. Any page can be opened." data-help-title={name} onclick={() => go(i)}>
        {#if page !== i && (st.pages > i || st.done)}<Icon name="check" size={11} />{/if}{name}
      </button>
    {/each}
  </div>
{/snippet}

{#snippet readMore()}
  <Button small variant="quiet" aria-expanded={more} data-read-more data-help="A little more about this idea, and where it comes from." data-help-title="Read more" onclick={() => (more = !more)}><Icon name="learn" />Read more about {topicOf(lesson.topic).title.toLowerCase()}</Button>
  {#if more}<div class="more">{#each lesson.readMore as t (t)}<p>{t}</p>{/each}</div>{/if}
{/snippet}

<div class="lesson" class:wide data-lesson={lesson.id} data-page-index={page}>
  <LessonHead {where} title={lesson.title} {onclose} {explain} {onexplain}>{@render tabs()}</LessonHead>

  <div class="frame">
    {#if wide}
      <nav class="rail" aria-label="Lessons">
        <div class="grp">
          <span class="t-data">{topicOf(lesson.topic).title}</span>
          {#each siblings as l (l.id)}
            <button type="button" class="it" class:on={l.id === lesson.id} data-help="Opens this lesson." data-help-title={l.title} onclick={() => l.id !== lesson.id && onopen(l.id)}><Mark mark={markView(progress, l, next, route)} size="mini" />{l.title}</button>
          {/each}
        </div>
        <div class="grp">
          <span class="t-data">This lesson</span>
          {#each names as name, i (name)}
            <button type="button" class="it" class:on={page === i} data-help="Opens the {name} page of this lesson." data-help-title={name} onclick={() => go(i)}>
              <Mark mark={{ kind: st.pages > i || st.done ? 'done' : page === i ? 'next' : 'none', label: String(i + 1), pct: 0, help: false, project: false }} size="mini" />{name}
            </button>
          {/each}
        </div>
        {@render readMore()}
      </nav>
    {/if}

    <div class="main">
      {#if page < 3}
        {#key `${lesson.id}:${page}`}
          <PageBody page={pages[page]!} goals={page === 2 ? lesson.try.goals : undefined} initial={songs[page]} onsong={(s) => keep(page, s)} {audio} {playback} />
        {/key}
        {#if page === 1 && !wide}<div class="phone-more">{@render readMore()}</div>{/if}
        <Dock
          back={{ label: 'Back', disabled: page === 0, onclick: () => go(page - 1) }}
          next={{ label: 'Next', onclick: forward }}
          play={!wide && hasPlay ? { playing: pagePlaying, onclick: () => learnKeys.play?.() } : undefined}
        />
      {:else if page === 3 && lesson.project}
        <SavePage song={songs[2] ?? lesson.try.song} title={lesson.title} {audio} {playback} />
        <Dock back={{ label: 'Back', onclick: () => go(2) }} next={{ label: 'Finish lesson', onclick: forward }} />
      {:else if page === 3}
        {#key lesson.id}<Check {lesson} {audio} {playback} onback={() => go(2)} onfinish={finishCheck} />{/key}
      {:else}
        <Done {lesson} state={st} checked={lesson.check.length} {onpractise} yours={ADDS[lesson.id] ? progress.song : undefined} {audio} {playback} />
        <Dock
          back={{ label: 'All lessons', onclick: onclose }}
          next={following ? { label: `Next: ${following.title}`, arrow: false, onclick: () => onopen(following.id) } : undefined}
        />
      {/if}
    </div>
  </div>
</div>

<style>
  .lesson { display: flex; flex-direction: column; gap: 14px; min-height: 100dvh; padding: 14px 16px 0; max-width: 640px; margin: 0 auto; }
  .steps { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
  .steps button {
    font: 700 11px var(--font-ui); text-align: center; padding: 6px 0; border-radius: 8px; border: 0;
    background: var(--cell); color: var(--mute); display: flex; align-items: center; justify-content: center; gap: 4px; cursor: pointer;
  }
  .steps .dn { background: color-mix(in srgb, var(--t-sage) 38%, var(--card)); color: var(--ink); }
  .steps .on { background: var(--ink); color: var(--paper); }
  .frame { flex: 1; display: flex; min-height: 0; }
  .main { flex: 1; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .more { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border-left: 3px solid var(--edge); }
  .more p { margin: 0; font-size: 14px; line-height: 1.5; color: var(--mute); }
  .phone-more { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
  .wide { max-width: 1280px; padding: 16px 32px 0; }
  .wide .steps button { font-size: 12px; padding: 7px 0; }
  .wide .frame { display: grid; grid-template-columns: 250px minmax(0, 1fr); gap: 36px; padding-top: 6px; }
  .rail { display: flex; flex-direction: column; gap: 18px; border-right: 1.5px solid var(--edge); padding-right: 24px; align-items: flex-start; }
  .grp { display: flex; flex-direction: column; gap: 2px; align-self: stretch; }
  .grp .t-data { margin-bottom: 6px; color: var(--mute); }
  .it { display: flex; align-items: center; gap: 10px; padding: 7px 8px; border-radius: 9px; font: 500 14px var(--font-ui); color: var(--ink); background: none; border: 0; text-align: left; cursor: pointer; }
  .it.on { background: var(--cell); font-weight: 700; }
  .wide .main { max-width: 900px; }
</style>
