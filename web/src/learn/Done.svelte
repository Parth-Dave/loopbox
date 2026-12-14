<!-- A lesson's last page: the stamp, what was learned, where the same part is in the Studio, and Practise. -->
<script lang="ts">
  import type { Song } from '../core/song/types';
  import Button from '../kit/Button.svelte';
  import Icon from '../kit/Icon.svelte';
  import Stamp from '../kit/Stamp.svelte';
  import type { Lesson } from './course/types';
  import type { LessonState } from './progress';
  import { LEVELS } from './progress';
  import type { LearnAudio, LearnPlayback } from './audio';
  import Part from './Part.svelte';
  import Rich from './Rich.svelte';

  interface Props {
    lesson: Lesson;
    state: LessonState;
    checked: number;
    onpractise: () => void;
    /** Start here: the learner's own song, with this lesson's piece in it. */
    yours?: Song;
    audio?: LearnAudio | null;
    playback?: LearnPlayback | null;
  }
  let { lesson, state, checked, onpractise, yours, audio = null, playback = null }: Props = $props();
  const playingYours = $derived(!!playback?.playing && playback.tag === 'yours');
  function playYours(): void {
    if (!audio || !yours) return;
    if (playingYours) return audio.stop();
    void audio.play(yours, 'reference', false, 'yours');
  }
</script>

<div class="done" data-done>
  <div class="stamp">
    <Stamp>Complete</Stamp>
    {#if checked > 0}<span class="t-data" data-score>{state.right} of {checked} on your own{state.helped ? ` · ${state.helped === 1 ? '1 answer shown' : `${state.helped} answers shown`}` : ''}</span>{/if}
  </div>
  <ul class="learned">
    {#each lesson.learned as l (l)}<li><u><Icon name="check" size={11} /></u>{l}</li>{/each}
  </ul>
  {#if yours}
    <div class="box" data-your-song>
      <div class="hd">Your song so far</div>
      <Part part={{ part: 'lane' }} song={yours} playback={playingYours ? playback : null} {audio} />
      <span class="go"><Button small data-play-yours data-help="Plays the song you're building across Start here. Each lesson adds a piece." data-help-title="Your song so far" onclick={playYours}><Icon name={playingYours ? 'stop' : 'play'} />{playingYours ? 'Stop' : 'Play your song'}</Button></span>
    </div>
  {/if}
  <div class="box">
    <div class="hd">In the Studio</div>
    <Rich text={lesson.studio} />
  </div>
  {#if lesson.practice}
    <div class="box row">
      <div class="col">
        <b>Practise</b>
        <span class="sub">{lesson.practice.label} · {LEVELS} difficulties</span>
        <span class="pips" aria-label="{state.practised} of {LEVELS} difficulties practised">{#each Array(LEVELS) as _, i (i)}<i class:on={i < state.practised}></i>{/each}</span>
      </div>
      <Button small data-practise data-help="More questions like the Check, five difficulties, as many as you like." data-help-title="Practise" onclick={onpractise}>Practise</Button>
    </div>
  {/if}
</div>

<style>
  .done { display: flex; flex-direction: column; gap: 14px; padding-bottom: 16px; }
  .stamp { display: flex; align-items: center; gap: 16px; padding: 8px 0 2px 6px; }
  .stamp .t-data { color: var(--mute); }
  .learned { display: flex; flex-direction: column; gap: 8px; margin: 0; padding: 0; list-style: none; }
  .learned li { display: flex; gap: 10px; align-items: flex-start; font-size: 15px; line-height: 1.4; }
  .learned u { width: 20px; height: 20px; border-radius: 50%; background: var(--t-sage); flex: none; display: flex; align-items: center; justify-content: center; color: #2C3352; margin-top: 1px; }
  .box { border: 1.5px solid var(--edge); border-radius: 14px; background: var(--card); padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
  .box :global(.lp) { font-size: 14px; line-height: 1.45; }
  .hd { font-weight: 700; font-size: 15px; }
  .go { display: flex; }
  .row { flex-direction: row; align-items: center; }
  .col { flex: 1; display: flex; flex-direction: column; gap: 5px; }
  .col b { font-size: 15px; }
  .sub { font-size: 13px; color: var(--mute); }
  .pips { display: flex; gap: 3px; }
  .pips i { width: 8px; height: 8px; border-radius: 2px; background: var(--cell); border: 1px solid var(--edge); }
  .pips i.on { background: var(--t-sage); border-color: var(--t-sage); }
</style>
