<!--
  Practice for one lesson: five difficulties of fresh questions, four to a round. Three right out
  of four marks the difficulty Practised. Show answer counts as a miss (DEC-017).
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import Button from '../kit/Button.svelte';
  import Segmented from '../kit/Segmented.svelte';
  import Stamp from '../kit/Stamp.svelte';
  import type { LearnAudio, LearnPlayback } from './audio';
  import type { Lesson, Question as Q } from './course/types';
  import Dock from './Dock.svelte';
  import Dots from './Dots.svelte';
  import { LEVELS } from './progress';
  import Question from './Question.svelte';

  const ROUND = 4;
  const PASS = 3;

  interface Props {
    lesson: Lesson;
    practised: number;
    audio: LearnAudio | null;
    playback: LearnPlayback;
    onpractised: (level: number) => void;
    onstop: () => void;
  }
  let { lesson, practised, audio, playback, onpractised, onstop }: Props = $props();

  const makers = untrack(() => lesson.practice?.makers ?? []);
  let level = $state(untrack(() => Math.min(LEVELS, practised + 1)));
  const make = (): Q => makers[Math.floor(Math.random() * makers.length)]!(level, Math.random);
  let question = $state.raw<Q>(untrack(make));
  let marks = $state<('r' | 'm' | null)[]>(Array(ROUND).fill(null));
  let at = $state(0);
  let round = $state(0);
  let finished = $state(false);

  const right = $derived(marks.filter((m) => m === 'r').length);

  function start(l: number): void {
    audio?.stop();
    level = l;
    question = make();
    marks = Array(ROUND).fill(null);
    at = 0;
    finished = false;
    round += 1;
  }
  function resolve(r: { first: boolean; helped: boolean }): void {
    marks[at] = r.first && !r.helped ? 'r' : 'm';
  }
  function next(): void {
    audio?.stop();
    if (at < ROUND - 1) {
      at += 1;
      question = make();
      round += 1;
    } else {
      finished = true;
      if (right >= PASS) onpractised(level);
    }
    window.scrollTo({ top: 0 });
  }

  const options = $derived(Array.from({ length: LEVELS }, (_, i) => ({ value: i + 1, label: practised > i ? `${i + 1} ✓` : String(i + 1) })));
</script>

<div class="practice">
  <div class="lvl">
    <span class="lab">Difficulty</span>
    <Segmented label="Difficulty" options={options} value={level} onchange={start} />
  </div>

  {#if finished}
    <div class="end" data-practice-end>
      {#if right >= PASS}
        <div class="stamp"><Stamp>Practised</Stamp><span class="t-data">{right} of {ROUND} right</span></div>
        <p>Difficulty {level} is marked Practised.</p>
        <div class="acts">
          {#if level < LEVELS}<Button variant="primary" onclick={() => start(level + 1)}>Go on to difficulty {level + 1}</Button>{/if}
          <Button onclick={() => start(level)}>Another round</Button>
        </div>
      {:else}
        <p><b>{right} of {ROUND} right.</b> Three right out of four marks this difficulty Practised.</p>
        <div class="acts"><Button variant="primary" onclick={() => start(level)}>Try another round</Button></div>
      {/if}
    </div>
  {:else}
    <div class="qn"><span class="t-data">Question {at + 1} of {ROUND} · {question.kind}</span><Dots {marks} {at} /></div>
    {#key round}
      <Question {question} {audio} {playback} onresolve={resolve} onnew={() => { audio?.stop(); question = make(); round += 1; }} />
    {/key}
    {#if at === 0 && !marks[0]}<p class="rule">Three right out of four marks this difficulty Practised. Show answer counts as a miss.</p>{/if}
  {/if}
</div>
<Dock
  back={{ label: 'Stop practising', onclick: onstop }}
  next={finished ? undefined : { label: at < ROUND - 1 ? 'Next question' : 'See how it went', disabled: !marks[at], onclick: next }}
/>

<style>
  .practice { display: flex; flex-direction: column; gap: 14px; padding-bottom: 16px; }
  .lvl { display: flex; flex-direction: column; gap: 6px; }
  .lab { font-weight: 700; font-size: 13px; }
  .qn { display: flex; align-items: center; justify-content: space-between; gap: 10px; color: var(--mute); }
  .rule { margin: 0; font-size: 13px; color: var(--mute); line-height: 1.45; }
  .end { display: flex; flex-direction: column; gap: 14px; padding-top: 8px; }
  .end p { margin: 0; font-size: 15px; color: var(--mute); }
  .end b { color: var(--ink); }
  .stamp { display: flex; align-items: center; gap: 16px; padding: 8px 0 2px 6px; }
  .acts { display: flex; gap: 8px; flex-wrap: wrap; }
</style>
