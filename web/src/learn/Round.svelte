<!-- Today's round on the map (docs/redesign/20, section 6, board frame 1): one copy-by-ear
     question from a finished lesson. Answered today, it says so and waits for tomorrow. Before
     any lesson with a round is finished, it says which lesson opens it. -->
<script lang="ts">
  import Button from '../kit/Button.svelte';
  import Icon from '../kit/Icon.svelte';
  import { lessonById } from './course';
  import { routeOf } from './course/outline';
  import { ROUND, roundFor } from './course/round';
  import { routeIn, today, type Progress } from './progress';

  let { progress, onround }: { progress: Progress; onround: () => void } = $props();

  const day = today();
  const finished = $derived(Object.keys(progress.lessons).filter((id) => progress.lessons[id]!.done));
  const round = $derived(roundFor(finished, day));
  const done = $derived(progress.round === day);
  /** The first lesson on the route that brings a round, for the card before one is open. */
  const opener = $derived(lessonById(routeOf(routeIn(progress)).ids.find((id) => ROUND[id]) ?? 'drum-kit'));
</script>

{#if round}
  <section class="round" class:done data-round={done ? 'done' : 'open'}>
    <span class="nt" aria-hidden="true">♪</span>
    <div class="t">
      <span class="t-data">Today’s round</span>
      {#if done}
        <b>Done for today</b>
        <small>A new one tomorrow.</small>
      {:else}
        <b>{round.question.prompt}</b>
        <small>One question, from {lessonById(round.lesson)?.title ?? 'a lesson you finished'}.</small>
      {/if}
    </div>
    {#if !done}
      <Button small variant="primary" data-round-go data-help="One copy-by-ear question a day, from a lesson you’ve finished. It brings old lessons back without a test." data-help-title="Today’s round" onclick={onround}>Start<Icon name="arrow" /></Button>
    {:else}
      <span class="tick"><Icon name="check" size={14} /></span>
    {/if}
  </section>
{:else}
  <section class="round soon" data-round="soon">
    <span class="nt" aria-hidden="true">♪</span>
    <div class="t">
      <span class="t-data">Today’s round</span>
      <b>Copy by ear</b>
      <small>One short question a day from a lesson you’ve done. Opens after {opener?.title ?? 'your first lesson'}.</small>
    </div>
  </section>
{/if}

<style>
  .round { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: 1.5px solid var(--edge); border-radius: 16px; background: color-mix(in srgb, var(--t-marigold) 22%, var(--card)); flex: none; }
  .round.done, .round.soon { background: var(--card); }
  .nt { width: 40px; height: 40px; border-radius: 50%; flex: none; display: inline-flex; align-items: center; justify-content: center; font-size: 19px; color: var(--ink); background: color-mix(in srgb, var(--t-cobalt) 30%, var(--card)); border: 1.5px solid var(--edge); }
  .t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .t .t-data { color: var(--mute); }
  b { font-size: 15px; }
  small { font-size: 12.5px; color: var(--mute); }
  .tick { width: 26px; height: 26px; border-radius: 50%; background: var(--t-sage); color: #2C3352; display: inline-flex; align-items: center; justify-content: center; flex: none; }
</style>
