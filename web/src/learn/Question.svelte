<!--
  One question, in a lesson's Check or in practice (docs/redesign/learn-board.html, sections 4 and 5).
  Check, Hint, and after the first Check, Show answer. Showing the answer leaves the learner's
  own notes as they were; a Yours or Answer switch shows the answer in the same grid. A wrong copy
  says where it's off and marks that square; Hear both plays yours, then the clip. Space plays the clip.
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { instrument } from '../core/audio/instruments';
  import { trackName } from '../core/song/actions';
  import type { Song } from '../core/song/types';
  import BlockLane, { type LaneTrack } from '../kit/BlockLane.svelte';
  import Button from '../kit/Button.svelte';
  import Chip from '../kit/Chip.svelte';
  import Icon from '../kit/Icon.svelte';
  import KeyPicker from '../kit/KeyPicker.svelte';
  import Segmented from '../kit/Segmented.svelte';
  import Stepper from '../kit/Stepper.svelte';
  import type { LearnAudio, LearnPlayback } from './audio';
  import type { Part as PartSpec, Question } from './course/types';
  import { firstDifference } from './diff';
  import { claim } from './keys.svelte';
  import Part from './Part.svelte';
  import Rich from './Rich.svelte';

  interface Props {
    question: Question;
    audio: LearnAudio | null;
    playback: LearnPlayback;
    /** Right, or the answer was shown. `first`: right at the first Check. */
    onresolve: (r: { first: boolean; helped: boolean }) => void;
    onnew: () => void;
    /** False where there is no other question to try (today's round). */
    canNew?: boolean;
  }
  let { question: q, audio, playback, onresolve, onnew, canNew = true }: Props = $props();

  const ask = $derived(q.ask);
  let picked = $state<number | null>(null);
  let counts = $state<number[]>(untrack(() => (q.ask.kind === 'count' ? q.ask.fields.map((f) => f.min) : [])));
  let made = $state.raw<Song | null>(untrack(() => (q.ask.kind === 'make' ? q.ask.start : null)));
  let checks = $state(0);
  let right = $state<boolean | null>(null);
  let shown = $state(false);
  let hint = $state(false);
  let resolved = $state(false);
  let view = $state<'yours' | 'answer'>('yours');
  let played = $state(false);

  const ready = $derived(ask.kind !== 'choice' || picked !== null);

  function isRight(): boolean {
    if (ask.kind === 'choice') return picked === ask.correct;
    if (ask.kind === 'count') return ask.fields.every((f, i) => counts[i] === f.correct);
    return !!made && ask.matches(made);
  }

  function check(): void {
    checks += 1;
    right = isRight();
    if (right && !resolved) {
      resolved = true;
      onresolve({ first: checks === 1 && !shown, helped: shown });
    }
  }

  function show(): void {
    shown = true;
    view = 'answer';
    if (!resolved) {
      resolved = true;
      onresolve({ first: false, helped: true });
    }
  }

  const playingTag = $derived(playback.playing ? playback.tag : null);
  function play(song: Song, tag: string, kind: 'reference' | 'attempt' = 'reference'): void {
    if (!audio) return;
    if (playingTag === tag) return audio.stop();
    played = true;
    void audio.play(song, kind, true, tag);
  }
  const mine = (tag: string): LearnPlayback | null => (playingTag === tag ? playback : null);

  onMount(() => (q.clips.length ? claim('play', () => play(q.clips[0]!.song, 'clip 0')) : undefined));

  /* ---------- where it's off, and Hear both ---------- */
  const off = $derived(right === false && !shown && ask.kind === 'make' && made ? firstDifference(made, ask.correct, ask.parts) : null);
  let both = $state<0 | 1 | 2>(0);
  let bothSeen = false;
  function hearBoth(): void {
    if (!audio || !made) return;
    if (both) {
      both = 0;
      return audio.stop();
    }
    both = 1;
    bothSeen = false;
    void audio.play(made, 'attempt', true, 'both');
  }
  $effect(() => {
    const now = playback.playing && playback.tag === 'both';
    if (now) {
      bothSeen = true;
      return;
    }
    if (!bothSeen) return;
    bothSeen = false;
    if (both === 1 && q.clips[0]) {
      both = 2;
      void audio?.play(q.clips[0].song, 'reference', true, 'both');
    } else both = 0;
  });
  const marked = (track: string) => (off && off.track === track ? (row: string | number, col: number) => row === off.row && col === off.col : undefined);

  function changeMade(s: Song): void {
    made = s;
    right = null;
    audio?.updateAttempt(s);
  }

  /* The song lane to answer "which bar": blocks without their pictures, so the ear decides. */
  const laneClip = $derived(q.clips[0]?.song);
  const blankLane = $derived(
    laneClip
      ? laneClip.tracks.map((t): LaneTrack => ({
          id: t.id,
          label: trackName(laneClip, t),
          ink: instrument(t.type).ink,
          blocks: t.blocks.map((b) => ({ id: b.id, start: b.start, bars: b.bars, marks: { cols: 1, rows: 1, at: [] }, label: `Bar ${b.start + 1}` })),
        }))
      : [],
  );
  const pickedBlock = $derived(picked === null ? undefined : blankLane[0]?.blocks.find((b) => b.start === picked)?.id);

  const answerSong = $derived(q.reveal?.song ?? (ask.kind === 'make' ? ask.correct : q.clips[0]?.song));
  const partName = (p: PartSpec): string => (p.part === 'lane' ? 'song lane' : p.part === 'grid' ? 'grid' : 'Studio part');
  const fieldRight = (i: number): boolean => ask.kind === 'count' && counts[i] === ask.fields[i]!.correct;
</script>

<div class="q" data-question={q.kind}>
  <h3 class="lh">{q.prompt}</h3>
  {#if q.text}<Rich text={q.text} />{/if}

  <div class="clips">
    {#each q.clips as c, i (i)}
      <Button data-clip={i} data-help="Plays {q.clips.length === 1 ? 'the clip' : `clip ${c.label}`} once. Press again to stop. Space does the same." data-help-title={q.clips.length === 1 ? 'Play the clip' : `Play ${c.label}`} onclick={() => play(c.song, `clip ${i}`)}>
        <Icon name={playingTag === `clip ${i}` ? 'stop' : 'play'} />
        {#if playingTag === `clip ${i}`}Stop{:else if q.clips.length === 1}Play the clip{played ? ' again' : ''}{:else}Play {c.label}{/if}
      </Button>
    {/each}
  </div>

  {#if ask.kind === 'choice'}
    {#if ask.view === 'keys'}
      <KeyPicker keys={ask.options} key={picked ?? -1} onkey={(k) => { picked = k; right = null; }} />
    {:else if ask.view === 'lane' && laneClip}
      <BlockLane
        label="The clip"
        bars={laneClip.length}
        tracks={blankLane}
        selected={pickedBlock}
        playingBar={playingTag === 'clip 0' ? playback.bar : -1}
        onselect={(id) => { const b = blankLane[0]?.blocks.find((x) => x.id === id); if (b) { picked = b.start; right = null; } }}
      />
    {:else}
      {@const long = ask.options.some((o) => o.length > 14)}
      <div class="chips" class:cols={!long && ask.options.length <= 4} class:long style:--n={ask.options.length} role="radiogroup" aria-label={q.prompt}>
        {#each ask.options as o, i (o)}
          <Chip
            role="radio"
            aria-checked={picked === i}
            pressed={picked === i && !shown}
            keepCase={ask.keepCase || long}
            data-option={i}
            data-answer={shown || right ? (i === ask.correct ? 'right' : picked === i ? 'wrong' : undefined) : undefined}
            data-help="Picks this answer. Press Check when you're ready."
            data-help-title={o}
            onclick={() => { if (!shown) { picked = i; right = null; } }}
          >{#if (shown || right) && i === ask.correct}<Icon name="check" size={13} />{/if}{o}</Chip>
        {/each}
      </div>
    {/if}
  {:else if ask.kind === 'count'}
    <div class="fields" style:--n={ask.fields.length}>
      {#each ask.fields as f, i (f.label)}
        <div class="fld">
          <span>{f.label}</span>
          <div class="v">
            <Stepper label={f.label} value={counts[i]!} min={f.min} max={f.max} data-count={i} onchange={(v) => { counts[i] = v; right = null; }} />
            {#if (shown || checks > 0) && fieldRight(i)}<span class="ok"><Icon name="check" size={18} /></span>{:else if shown}<span class="ans-n" data-answer-count={i}>Answer: {f.correct}</span>{/if}
          </div>
        </div>
      {/each}
    </div>
  {:else if made}
    {#if shown}
      <Segmented label="Whose notes" options={[{ value: 'yours' as const, label: 'Yours' }, { value: 'answer' as const, label: 'Answer' }]} value={view} onchange={(v) => (view = v)} />
    {/if}
    {#each ask.parts as p, i (i)}
      {#if view === 'answer' && shown}
        <Part part={p} song={ask.correct} playback={mine('answer')} {audio} />
      {:else}
        <Part part={p} song={made} onchange={changeMade} playback={mine('yours') ?? (both === 1 ? mine('both') : null)} {audio} mark={p.part === 'grid' ? marked(p.track) : undefined} />
      {/if}
    {/each}
  {/if}

  {#if !shown && !right}
    <div class="checkrow">
      <Button variant="primary" disabled={!ready} data-check data-help="Checks your answer. Wrong is fine: you can listen again and change it." data-help-title="Check" onclick={check}>Check</Button>
      <Button variant="quiet" data-hint data-help="A tip on what to listen for." data-help-title="Hint" onclick={() => (hint = true)}>Hint</Button>
      {#if checks > 0 && !resolved}<Button variant="quiet" data-show-answer data-help="Shows the answer and why. The lesson still finishes; the Done page counts it as shown." data-help-title="Show answer" onclick={show}>Show answer</Button>{/if}
    </div>
  {/if}

  {#if shown}
    <div class="fb ans" data-feedback="answer">
      <b>{q.answer}</b>
      <p>{q.why}</p>
      {#if q.reveal}
        {#each q.reveal.parts as p, i (i)}
          {#if i === 0}<span class="part">The clip, in the {partName(p)}</span>{/if}
          <Part part={p} song={q.reveal.song} playback={mine('answer')} {audio} />
        {/each}
      {/if}
      <div class="acts">
        {#if answerSong}<Button small data-play-answer onclick={() => play(answerSong, 'answer')}><Icon name={playingTag === 'answer' ? 'stop' : 'play'} />{playingTag === 'answer' ? 'Stop' : 'Play the answer'}</Button>{/if}
        {#if made}<Button small onclick={() => play(made!, 'yours', 'attempt')}><Icon name={playingTag === 'yours' ? 'stop' : 'play'} />{playingTag === 'yours' ? 'Stop' : 'Play yours'}</Button>{/if}
        {#if canNew}<Button small variant="quiet" data-new data-help="A fresh question of the same kind." data-help-title="Try a new one" onclick={onnew}>Try a new one</Button>{/if}
      </div>
    </div>
  {:else if right}
    <div class="fb ok" data-feedback="right">
      <b>Right. {q.answer}</b>
      <p>{q.why}</p>
      <div class="acts">
        {#if made}<Button small onclick={() => play(made!, 'yours', 'attempt')}><Icon name={playingTag === 'yours' ? 'stop' : 'play'} />{playingTag === 'yours' ? 'Stop' : 'Play yours'}</Button>{/if}
        {#if canNew}<Button small variant="quiet" data-new data-help="A fresh question of the same kind." data-help-title="Try a new one" onclick={onnew}>Try a new one</Button>{/if}
      </div>
    </div>
  {:else if right === false}
    <div class="fb" data-feedback="wrong">
      <b>Not yet.</b>
      {#if off}<p class="off" data-off>{off.words}</p>{/if}
      <p>{hint || !off ? q.hint : 'Change it and check again, or press Hint.'}</p>
      {#if made && q.clips[0]}
        <div class="acts">
          <Button small data-hear-both data-help="Plays your version once, then the clip, so you can hear the difference." data-help-title="Hear both" onclick={hearBoth}><Icon name={both ? 'stop' : 'play'} />{both === 1 ? 'Yours…' : both === 2 ? 'The clip…' : 'Hear both'}</Button>
        </div>
      {/if}
    </div>
  {:else if hint}
    <div class="fb" data-feedback="hint"><p>{q.hint}</p></div>
  {/if}
</div>

<style>
  .q { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .clips { display: flex; gap: 8px; flex-wrap: wrap; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chips.cols { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); }
  .chips.cols :global(button) { justify-content: center; }
  /* Answers that are sentences: one per line, in the reading font. */
  .chips.long { display: grid; grid-template-columns: minmax(0, 1fr); }
  .chips.long :global(button) { justify-content: flex-start; text-align: left; white-space: normal; height: auto; font-family: var(--font-ui); font-weight: 600; letter-spacing: 0; font-size: 14px; padding-top: 8px; padding-bottom: 8px; }
  .fields { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 12px; }
  .fld { display: flex; flex-direction: column; gap: 6px; }
  .fld > span { font-weight: 700; font-size: 13px; }
  .v { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .ok { color: var(--t-sage); display: inline-flex; }
  .ans-n { font: 700 14px var(--font-mono); color: var(--ink); border-bottom: 3px solid var(--t-sage); }
  .checkrow, .acts { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .fb { border-left: 3px solid var(--edge); padding: 3px 0 3px 12px; display: flex; flex-direction: column; gap: 9px; font-size: 14px; line-height: 1.45; }
  .fb.ans, .fb.ok { border-color: var(--t-sage); }
  .fb p { margin: 0; color: var(--mute); }
  .fb .off { color: var(--ink); font-weight: 600; }
  .chips :global([data-answer='right']) { box-shadow: 0 0 0 2.5px var(--t-sage); }
  .chips :global([data-answer='wrong']) { text-decoration: line-through; opacity: 0.6; }
  .part { font: 10.5px var(--font-mono); letter-spacing: 0.06em; text-transform: uppercase; color: var(--mute); }
</style>
