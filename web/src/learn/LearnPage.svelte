<!--
  Learn at "/learn" (docs/redesign/15, 20): the map of music, a lesson, practice, today's round and
  the glossary. Lessons play on their own session (LearnAudio) and never change the Studio's song.
  Progress stays on this device (progress.ts). "/learn?lesson=swing" opens that lesson, which is
  where the Studio's "Learn this" goes. The Studio's keys work here (docs/redesign/18): Space, H,
  Ctrl+Z, and the grid keys on the grid in use.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import Button from '../kit/Button.svelte';
  import Explain from '../kit/Explain.svelte';
  import { gridKey } from '../kit/grid-keys';
  import Icon from '../kit/Icon.svelte';
  import { input } from '../kit/input.svelte';
  import { inApp } from '../kit/route.svelte';
  import { countEvent } from '../platform/metrics';
  import type { LearnAudio, LearnPlayback } from './audio';
  import { lessonById, topicOf } from './course';
  import { roundFor } from './course/round';
  import type { RouteId } from './course/types';
  import Dock from './Dock.svelte';
  import Glossary from './Glossary.svelte';
  import { learnKeys } from './keys.svelte';
  import Lesson from './Lesson.svelte';
  import LessonHead from './LessonHead.svelte';
  import Map from './Map.svelte';
  import Practice from './Practice.svelte';
  import { loadProgress, PAGES, practised, saveProgress, stateOf, today, type Progress } from './progress';
  import Question from './Question.svelte';

  let { night = false, onnight }: { night?: boolean; onnight?: () => void } = $props();

  type View = { kind: 'map' } | { kind: 'lesson'; id: string; page: number } | { kind: 'practice'; id: string } | { kind: 'glossary' } | { kind: 'round' };
  let view = $state<View>({ kind: 'map' });
  let progress = $state.raw<Progress>(loadProgress());
  let audio = $state<LearnAudio | null>(null);
  let playback = $state<LearnPlayback>({ playing: false, kind: null, tag: null, bar: 0, step: -1, resolution: 16, beats: 4 });
  let explain = $state(false);
  let roundDone = $state(false);
  const wide = $derived(input.layout === 'desktop');

  onMount(() => {
    let disposed = false;
    let unsubscribe = (): void => {};
    void import('./audio').then(({ LearnAudio }) => {
      if (disposed) return;
      audio = new LearnAudio();
      unsubscribe = audio.subscribe((s) => (playback = s));
    });
    // A link to one lesson (the Studio's "Learn this"): open it, and leave the address at /learn.
    const id = new URLSearchParams(location.search).get('lesson');
    if (id && lessonById(id)) {
      open(id);
      history.replaceState(history.state, '', '/learn');
    }
    return () => {
      disposed = true;
      unsubscribe();
      audio?.dispose();
    };
  });

  function persist(p: Progress): void {
    const before = progress;
    progress = p;
    saveProgress(p);
    for (const id of Object.keys(p.lessons)) if (p.lessons[id]!.done && !before.lessons[id]?.done) countEvent('level', { p: 'learn' });
  }
  function show(next: View): void {
    audio?.stop();
    view = next;
    window.scrollTo({ top: 0 });
  }
  function open(id: string): void {
    const s = stateOf(progress, id);
    show({ kind: 'lesson', id, page: s.done ? PAGES : Math.min(PAGES - 1, s.at) });
  }
  function pickRoute(id: RouteId): void {
    persist({ ...progress, route: id });
  }
  let round = $state.raw<ReturnType<typeof roundFor>>(null);
  function startRound(): void {
    roundDone = false;
    round = roundFor(Object.keys(progress.lessons).filter((id) => progress.lessons[id]!.done), today());
    show({ kind: 'round' });
  }
  const lesson = $derived(view.kind === 'lesson' || view.kind === 'practice' ? lessonById(view.id) : undefined);

  /* ---------- keys ---------- */
  function typing(t: EventTarget | null): boolean {
    const el = t as HTMLElement | null;
    return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  }
  function key(e: KeyboardEvent): void {
    if (e.defaultPrevented || e.isComposing || typing(e.target)) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey && (e.key === 'z' || e.key === 'Z' || e.key === 'y')) {
      const redo = e.shiftKey || e.key === 'y';
      const run = redo ? learnKeys.redo : learnKeys.undo;
      if (run) {
        e.preventDefault();
        run();
      }
      return;
    }
    if (mod || e.altKey) return;
    if (e.code === 'Space') {
      if (!learnKeys.play || e.repeat) return;
      e.preventDefault();
      learnKeys.play();
      return;
    }
    if (e.code === 'KeyH' && !e.repeat) {
      e.preventDefault();
      explain = !explain;
      return;
    }
    const grid = learnKeys.grid;
    const k = grid ? gridKey(e, grid.stepsPerBeat) : null;
    if (grid && k) {
      e.preventDefault();
      grid.key(k);
    }
  }
</script>

<svelte:head><title>Learn · Loopbox</title></svelte:head>
<svelte:window onkeydown={key} />

<main class="learn" data-learn={view.kind}>
  {#if view.kind === 'lesson' && lesson}
    {#key lesson.id}
      <Lesson
        {lesson}
        start={view.page}
        {progress}
        {audio}
        {playback}
        {explain}
        onexplain={() => (explain = !explain)}
        onprogress={persist}
        onclose={() => show({ kind: 'map' })}
        onopen={open}
        onpractise={() => show({ kind: 'practice', id: lesson.id })}
      />
    {/key}
  {:else if view.kind === 'practice' && lesson}
    <div class="sheet" class:wide>
      <LessonHead
        where="Practise · {topicOf(lesson.topic).title}"
        title={lesson.title}
        closeLabel="Stop practising"
        {explain}
        onexplain={() => (explain = !explain)}
        onclose={() => show({ kind: 'lesson', id: lesson.id, page: PAGES })}
      />
      <Practice
        {lesson}
        practised={stateOf(progress, lesson.id).practised}
        {audio}
        {playback}
        onpractised={(level) => persist(practised(progress, lesson.id, level))}
        onstop={() => show({ kind: 'lesson', id: lesson.id, page: PAGES })}
      />
    </div>
  {:else if view.kind === 'round' && round}
    <div class="sheet" class:wide data-round-view>
      <LessonHead
        where="Today’s round · from {lessonById(round.lesson)?.title ?? 'a lesson'}"
        title="One question for today"
        closeLabel="Back to all lessons"
        {explain}
        onexplain={() => (explain = !explain)}
        onclose={() => show({ kind: 'map' })}
      />
      <Question
        question={round.question}
        {audio}
        {playback}
        onresolve={() => { roundDone = true; persist({ ...progress, round: today() }); }}
        onnew={() => {}}
        canNew={false}
      />
      <Dock back={{ label: 'All lessons', onclick: () => show({ kind: 'map' }) }} next={roundDone ? { label: 'Done', arrow: false, onclick: () => show({ kind: 'map' }) } : undefined} />
    </div>
  {:else}
    <div class="site" class:wide>
      <header class="top">
        <a class="wm brand t-slab" href="/" use:inApp aria-label="Loopbox home" data-help="Back to the Loopbox home page." data-help-title="Loopbox">LOOPBOX</a>
        {#if !wide}<span class="sp"></span>{/if}
        <nav class="nav" aria-label="Site">
          <a href="/studio" use:inApp data-help="The Studio: make songs with the same parts the lessons use." data-help-title="Studio">Studio</a>
          <a href="/learn" class="on" aria-current="page" data-help="Every lesson, on the map of music." data-help-title="Learn" onclick={(e) => { e.preventDefault(); show({ kind: 'map' }); }}>Learn</a>
        </nav>
        {#if wide}
          <span class="sp"></span>
          <Button small variant="quiet" pressed={view.kind === 'glossary'} data-glossary-open data-help="Every word the lessons use, in one list." data-help-title="Glossary" onclick={() => show(view.kind === 'glossary' ? { kind: 'map' } : { kind: 'glossary' })}><Icon name="learn" />Glossary</Button>
        {/if}
        <Button small variant="quiet" pressed={explain} aria-label="What’s this? Explain the controls" data-open="explain" data-explain-ui onclick={() => (explain = !explain)}>{wide ? 'What’s this?' : '?'}</Button>
        {#if onnight}
          <button type="button" class="night" aria-label="Night mode" aria-pressed={night} data-help="Switches between day paper and night paper." data-help-title="Night mode" onclick={onnight}><Icon name="moon" size={17} /></button>
        {/if}
      </header>
      {#if view.kind === 'glossary'}
        {#if !wide}<span class="back"><Button small variant="quiet" data-help="Back to the map of lessons." data-help-title="All lessons" onclick={() => show({ kind: 'map' })}><Icon name="left" />All lessons</Button></span>{/if}
        <Glossary />
      {:else}
        <Map {progress} {wide} onopen={open} onroute={pickRoute} onround={startRound} onglossary={() => show({ kind: 'glossary' })} />
      {/if}
    </div>
  {/if}
  <Explain on={explain} onoff={() => (explain = false)} />
</main>

<style>
  .learn { min-height: 100dvh; color: var(--ink); background: var(--paper); font-family: var(--font-ui); }
  .site, .sheet { max-width: 640px; margin: 0 auto; padding: 14px 16px 0; display: flex; flex-direction: column; gap: 14px; }
  .sheet { min-height: 100dvh; }
  .site.wide { max-width: 1280px; padding: 16px 32px 0; gap: 0; }
  .sheet.wide { max-width: 900px; padding: 16px 32px 0; }
  .top { display: flex; align-items: center; gap: 10px; }
  .wide .top { gap: 14px; padding-bottom: 14px; border-bottom: 2px solid var(--edge); }
  .sp { flex: 1; }
  .wm { font-size: 22px; letter-spacing: 0.02em; text-shadow: 2px 2px 0 var(--hot); color: var(--ink); text-decoration: none; }
  .wide .wm { font-size: 24px; }
  .nav { display: flex; gap: 4px; align-items: center; }
  .wide .nav { margin-left: 14px; }
  .nav a { font-weight: 700; font-size: 14px; padding: 9px 12px; border-radius: 9px; color: var(--ink); text-decoration: none; }
  .nav a.on { background: var(--cell); }
  .night {
    width: 38px; height: 38px; border-radius: 50%; flex: none;
    border: 1.5px solid var(--edge); background: var(--card); color: var(--ink);
    display: inline-flex; align-items: center; justify-content: center;
  }
  .night[aria-pressed='true'] { background: var(--cell); }
  .back { align-self: flex-start; }
  .learn :global(.lh) { font-size: 21px; font-weight: 700; letter-spacing: -0.01em; margin: 0; line-height: 1.2; text-wrap: balance; }
  .learn :global(.status) { margin: 0; font: 12px/1.5 var(--font-mono); color: var(--mute); }
  @media (min-width: 900px) {
    .learn :global(.lh) { font-size: 24px; }
  }
</style>
