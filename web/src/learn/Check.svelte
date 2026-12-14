<!-- A lesson's Check page: two or three questions on new clips. Answers shown still finish the
     lesson; the Done page says how many were answered without help. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { LearnAudio, LearnPlayback } from './audio';
  import type { Lesson } from './course/types';
  import Dock from './Dock.svelte';
  import Dots from './Dots.svelte';
  import Question from './Question.svelte';

  interface Props {
    lesson: Lesson;
    audio: LearnAudio | null;
    playback: LearnPlayback;
    onback: () => void;
    onfinish: (right: number, helped: number) => void;
  }
  let { lesson, audio, playback, onback, onfinish }: Props = $props();

  const n = untrack(() => lesson.check.length);
  let questions = $state.raw(untrack(() => lesson.check.map((m) => m(1, Math.random))));
  let marks = $state<('r' | 'm' | null)[]>(Array(n).fill(null));
  let helped = $state<boolean[]>(Array(n).fill(false));
  let at = $state(0);
  let round = $state(0);

  function resolve(r: { helped: boolean }): void {
    if (r.helped) helped[at] = true;
    marks[at] = helped[at] ? 'm' : 'r';
  }
  function fresh(): void {
    audio?.stop();
    questions = questions.map((q, i) => (i === at ? lesson.check[i]!(1, Math.random) : q));
    round += 1;
  }
  function next(): void {
    audio?.stop();
    if (at < n - 1) {
      at += 1;
      window.scrollTo({ top: 0 });
    } else onfinish(marks.filter((m) => m === 'r').length, helped.filter(Boolean).length);
  }
</script>

<div class="check">
  <div class="qn"><span class="t-data">Question {at + 1} of {n}</span><Dots {marks} {at} /></div>
  {#key `${at}:${round}`}
    <Question question={questions[at]!} {audio} {playback} onresolve={resolve} onnew={fresh} />
  {/key}
</div>
<Dock
  back={{ label: 'Back', onclick: () => { audio?.stop(); if (at > 0) at -= 1; else onback(); } }}
  next={{ label: at < n - 1 ? 'Next question' : 'Finish lesson', disabled: !marks[at], onclick: next }}
/>

<style>
  .check { display: flex; flex-direction: column; gap: 14px; padding-bottom: 16px; }
  .qn { display: flex; align-items: center; justify-content: space-between; color: var(--mute); }
</style>
