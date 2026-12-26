<!--
  A Listen, Learn or Try page: a few short lines, the page's Studio parts on its own small song,
  Play, and on Try pages the goal lines that tick as they come true, with Undo, Clear and Show me.
  On a phone Play sits in the lesson's dock; Space plays or stops anywhere (learn/keys.svelte.ts).
  A page with `clash` explains the first note that rubs ("Why does this sound off?"); a page with
  `target` has its own button to hear the clip being copied.
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { instrument } from '../core/audio/instruments';
  import { createHistory } from '../core/song/history';
  import type { Song } from '../core/song/types';
  import Beats from '../kit/Beats.svelte';
  import Button from '../kit/Button.svelte';
  import Icon from '../kit/Icon.svelte';
  import { input } from '../kit/input.svelte';
  import Segmented from '../kit/Segmented.svelte';
  import { tip } from '../kit/tooltip.svelte';
  import type { LearnAudio, LearnPlayback } from './audio';
  import { firstClash } from './clash';
  import type { Goal, Page } from './course/types';
  import { claim } from './keys.svelte';
  import Part from './Part.svelte';
  import Rich from './Rich.svelte';
  import StrudelLine from './StrudelLine.svelte';

  interface Props {
    page: Page;
    goals?: Goal[];
    /** The learner's song from an earlier visit to this page. */
    initial?: Song;
    onsong?: (song: Song) => void;
    audio: LearnAudio | null;
    playback: LearnPlayback;
  }
  let { page, goals, initial, onsong, audio, playback }: Props = $props();

  const examples = $derived(page.examples ?? []);
  let example = $state(0);
  const startSong = (): Song => page.examples?.[0]?.song ?? page.song!;
  let song = $state.raw<Song>(untrack(() => initial ?? startSong()));
  let bar = $state(0);
  let picked = $state<string | undefined>(undefined);
  let row = $state<string | undefined>(undefined);
  const stickyMet = (s: Song): boolean[] => (goals ?? []).map((g) => !!g.sticky && g.met(s));
  let ticked = $state<boolean[]>(untrack(() => stickyMet(initial ?? startSong())));
  const history = createHistory<Song>();
  let canUndo = $state(false);
  let canRedo = $state(false);
  let why = $state(false);

  const wide = $derived(input.layout === 'desktop');
  const mine = $derived(playback.playing && (playback.tag === 'page' || playback.tag === 'fixed') ? playback : null);
  const playing = $derived(playback.playing && playback.tag === 'page');
  const beat = $derived(mine && mine.step >= 0 ? Math.floor((mine.step * mine.beats) / mine.resolution) : -1);

  function apply(s: Song): void {
    song = s;
    (goals ?? []).forEach((g, i) => { if (g.sticky && g.met(s)) ticked[i] = true; });
    onsong?.(s);
    audio?.updateAttempt(s);
    why = false;
  }
  function change(s: Song): void {
    history.push(song);
    apply(s);
    canUndo = history.canUndo();
    canRedo = false;
  }
  function undo(): void {
    const prev = history.undo(song);
    if (prev) apply(prev);
    canUndo = history.canUndo();
    canRedo = history.canRedo();
  }
  function redo(): void {
    const next = history.redo(song);
    if (next) apply(next);
    canUndo = history.canUndo();
    canRedo = history.canRedo();
  }

  function play(): void {
    if (!audio) return;
    if (playing) return audio.stop();
    void audio.play(song, 'attempt', page.play === 'once', 'page');
  }
  const playTarget = (): void => {
    if (!audio || !page.target) return;
    if (playback.playing && playback.tag === 'target') return audio.stop();
    void audio.play(page.target, 'reference', true, 'target');
  };

  onMount(() => {
    const off = [page.play !== 'none' ? claim('play', play) : () => {}, goals ? claim('undo', undo) : () => {}, goals ? claim('redo', redo) : () => {}];
    return () => off.forEach((f) => f());
  });

  function chooseExample(i: number): void {
    const was = playing;
    example = i;
    song = examples[i]!.song;
    if (was) void audio?.play(song, 'attempt', page.play === 'once', 'page');
  }

  const met = $derived((goals ?? []).map((g, i) => (g.sticky ? !!ticked[i] : g.met(song))));

  function showMe(): void {
    const open = (goals ?? []).findIndex((_, i) => !met[i]);
    if (open >= 0) change(goals![open]!.fix(song));
  }
  function clear(): void {
    ticked = stickyMet(page.song!);
    change(page.song!);
  }

  /* ---------- Why does this sound off? ---------- */
  const clash = $derived(page.clash ? firstClash(song, page.clash, bar) : null);
  function hearFixed(): void {
    if (!audio || !clash) return;
    if (playback.playing && playback.tag === 'fixed') return audio.stop();
    void audio.play(clash.fixed, 'reference', true, 'fixed');
  }

  const hasTempo = $derived((page.parts ?? []).some((p) => p.part === 'tempo'));
  /** A page with the beat dots as a part shows them there, not again beside Play. */
  const hasCount = $derived((page.parts ?? []).some((p) => p.part === 'count'));
  const drumWord = $derived.by(() => {
    if (!row) return '';
    for (const t of song.tracks) {
      const d = instrument(t.type);
      if (d.kind === 'drum') return [...(d.kit ?? []), ...d.rows].find((r) => r.id === row)?.label ?? '';
    }
    return '';
  });
  const status = $derived(goals ? '' : drumWord ? `${drumWord}. ${page.status ?? ''}` : (page.status ?? ''));
  const beatLine = $derived(hasTempo ? `${song.bpm} BPM: one beat every ${(60 / song.bpm).toFixed(1)} s` : beat >= 0 ? `Beat ${beat + 1}` : '');
</script>

{#snippet whyOff()}
  {#if clash}
    {#if why}
      <div class="why" data-clash-help>
        <span data-clash-words><Rich text={clash.words} /></span>
        <span class="acts">
          <Button small data-hear-fixed data-help="Plays the bar with the rubbing note moved onto the chord." data-help-title="Hear it fixed" onclick={hearFixed}>
            <Icon name={playback.playing && playback.tag === 'fixed' ? 'stop' : 'play'} />{playback.playing && playback.tag === 'fixed' ? 'Stop' : 'Hear it fixed'}
          </Button>
        </span>
      </div>
    {:else}
      <span class="tg"><Button small data-why-off data-help="Names the striped note: which chord it's over and which note it rubs against." data-help-title="Why does this sound off?" onclick={() => (why = true)}>Why does this sound off?</Button></span>
    {/if}
  {/if}
{/snippet}

<div class="pb" class:try={!!goals} data-page={page.title}>
  <div class="head">
    <h3 class="lh">{page.title}</h3>
    {#each page.text ?? [] as t, i (i)}<Rich text={t} />{/each}
    {#if examples.length > 1}
      <Segmented label="Example" options={examples.map((e, i) => ({ value: i, label: e.label }))} value={example} onchange={chooseExample} />
    {/if}
    {#if page.target}
      <span class="tg">
        <Button data-target data-help="Plays the clip you're copying. Play yours with Play, and compare." data-help-title="Play the clip" onclick={playTarget}>
          <Icon name={playback.playing && playback.tag === 'target' ? 'stop' : 'play'} />{playback.playing && playback.tag === 'target' ? 'Stop' : 'Play the clip'}
        </Button>
      </span>
    {/if}
  </div>

  <div class="parts">
    {#each page.parts ?? [] as p, i (i)}
      <Part
        part={p}
        {song}
        onchange={change}
        playback={mine}
        {audio}
        {bar}
        {picked}
        onpick={(b, id) => { bar = b; picked = id; }}
        {row}
        onrow={(r) => (row = r)}
        clash={!!page.clash && p.part === 'grid' && p.track === page.clash}
      />
    {/each}
    {#if !wide}{@render whyOff()}{/if}
  </div>

  {#if !(page.parts ?? []).some((p) => p.part === 'strudel')}<StrudelLine {song} />{/if}

  <div class="side">
    {#if goals}
      <div class="goals" data-goals>
        {#each goals as g, i (g.text)}
          <div class="g" class:ok={met[i]} data-goal={i} data-met={met[i]}><u>{#if met[i]}<Icon name="check" size={12} />{/if}</u>{g.text}</div>
        {/each}
      </div>
    {/if}
    {#if (page.play !== 'none' && wide) || goals}
      <div class="acts">
        {#if page.play !== 'none' && wide}
          <span use:tip={'Play or stop (Space)'}>
            <Button small variant={playing ? 'primary' : 'plain'} data-play data-help="Plays this page's song, or stops it. It loops while you change things." data-help-title="Play" onclick={play}><Icon name={playing ? 'stop' : 'play'} />{playing ? 'Stop' : 'Play'}</Button>
          </span>
          {#if playing && !hasCount}<Beats count={mine?.beats ?? 4} on={beat} />{/if}
        {/if}
        {#if goals}
          <span use:tip={'Undo (Ctrl+Z)'}><Button small variant="quiet" disabled={!canUndo} data-undo data-help="Takes back your last change on this page." data-help-title="Undo" onclick={undo}>Undo</Button></span>
          <Button small variant="quiet" data-clear data-help="Puts the page back the way it started." data-help-title="Clear" onclick={clear}>Clear</Button>
          <Button small variant="quiet" data-show-me data-help="Does the next step for you, one at a time, so you can see how." data-help-title="Show me" onclick={showMe}>Show me</Button>
        {/if}
        {#if playing && beatLine && !goals && (hasTempo || !hasCount)}<span class="status">{beatLine}</span>{/if}
      </div>
    {/if}
    {#if wide}{@render whyOff()}{/if}
    {#if !wide && playing && beatLine && !goals && (hasTempo || !hasCount)}<span class="status">{beatLine}</span>{/if}
    {#if status}<p class="status" data-status>{status}</p>{/if}
  </div>
</div>

<style>
  .pb { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .head, .parts, .side { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .tg { display: flex; }
  .acts { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; color: var(--ink); }
  .goals { border: 1.5px solid var(--edge); border-radius: 12px; background: var(--card); padding: 2px 12px; }
  .g { display: flex; align-items: center; gap: 10px; padding: 8px 0; font-size: 14px; border-top: 1px solid var(--edge); color: var(--mute); }
  .g:first-child { border-top: 0; }
  .g u { width: 21px; height: 21px; border-radius: 50%; border: 2px solid var(--edge); flex: none; display: flex; align-items: center; justify-content: center; color: #2C3352; }
  .g.ok { color: var(--ink); }
  .g.ok u { background: var(--t-sage); border-color: var(--t-sage); }
  .why { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; border: 1.5px solid var(--edge); border-left: 5px solid var(--hot); border-radius: 12px; background: var(--card); padding: 12px 14px; }
  .why :global(.lp) { margin: 0; font-size: 14.5px; line-height: 1.5; color: var(--ink); }
  @media (min-width: 900px) {
    .pb { max-width: 900px; }
    .pb.try { display: grid; grid-template-columns: minmax(0, 560px) 300px; grid-template-areas: 'head side' 'parts side'; grid-template-rows: auto 1fr; gap: 14px 32px; align-items: start; }
    .try .head { grid-area: head; }
    .try .parts { grid-area: parts; }
    .try .side { grid-area: side; padding-top: 4px; }
    .try :global(.strudel-line) { grid-column: 1; min-width: 0; }
    .pb:not(.try) .parts, .pb:not(.try) :global(.strudel-line) { max-width: 640px; }
  }
</style>
