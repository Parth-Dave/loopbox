<!-- Interactive Strudel pattern part for lessons: edits a real Block.code on the lesson's song
     via pure core setBlockCode (played by the lesson's own Strudel session), offers lesson-chosen
     mini tokens and pattern moves, and draws 3 pattern cycles from real queryArc so learners
     see how patterns behave over time rather than only in one static bar. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { instrument } from '../core/audio/instruments';
  import { trackById, trackName } from '../core/song/actions';
  import { writeBlock, STRUDEL_MOVES, applyPatternMove } from '../core/strudel';
  import type { Song } from '../core/song/types';
  import { checkCode } from '../platform/strudel/code';
  import { setTrackPattern, previewCycles, insertMiniToken } from './pattern-tools';
  import type { LearnPlayback } from './audio';
  import type { StrudelPartSpec } from './course/types';

  let { part, song, onchange, playback = null }: {
    part: StrudelPartSpec;
    song: Song;
    onchange?: (s: Song) => void;
    playback?: LearnPlayback | null;
  } = $props();

  const track = $derived(trackById(song, part.track) ?? song.tracks[0]);
  const block = $derived(track ? (track.blocks.find((b) => b.start === 0) ?? track.blocks[0]) : undefined);
  const committed = $derived.by(() => {
    const t = trackById(song, part.track) ?? track;
    const b = t ? (t.blocks.find((x) => x.start === 0) ?? t.blocks[0]) : block;
    if (!t || !b) return 'silence';
    return (b.code ?? writeBlock(song, t, b)).trim();
  });

  let draft = $state(untrack(() => committed));
  const problem = $derived(checkCode(draft));
  const rows = $derived(previewCycles(problem ? committed : draft, 3));

  // Sync from outside edits (Show me, Clear, example switch, Undo) without resetting an unfinished draft.
  let seen = $state(untrack(() => committed));
  $effect(() => {
    const c = committed;
    untrack(() => {
      if (c === seen) return;
      seen = c;
      draft = c;
    });
  });

  function commit(next: string): void {
    draft = next;
    const code = checkCode(next);
    if (code !== null || !track || !block) return;
    onchange?.(setTrackPattern(song, track.id, next));
  }

  function addToken(token: string): void {
    commit(insertMiniToken(draft, token));
  }

  function applyMove(moveId: string): void {
    const base = checkCode(draft) === null ? draft : committed;
    const next = applyPatternMove(base, moveId);
    if (checkCode(next) !== null) return;
    commit(next);
  }

  const moves = $derived.by(() => {
    if (!part.moves?.length) return [] as NonNullable<typeof STRUDEL_MOVES[number]>[];
    return part.moves.map((id) => STRUDEL_MOVES.find((m) => m.id === id)).filter((m): m is (typeof STRUDEL_MOVES)[number] => !!m);
  });
  const ink = $derived(track ? instrument(track.type).ink : 'cobalt');
</script>

<div class="spart" data-learn-strudel-part style:--c="var(--t-{ink})" data-code-valid={!problem}>
  <div class="sp-head">
    <b>{part.label ?? `${track ? trackName(song, track) : 'Pattern'} in Strudel`}</b>
    <span class="sp-state">{problem ? 'Keeping last good code' : 'Plays live'}</span>
  </div>

  <textarea
    class="sp-box"
    data-learn-code
    rows={2}
    spellcheck="false"
    aria-label="Pattern code to edit"
    value={draft}
    oninput={(e) => commit(e.currentTarget.value)}
  ></textarea>

  {#if problem}
    <p class="sp-err" data-learn-code-error>{problem.message}</p>
  {:else}
    <p class="sp-hint">Mini-notation: <b>~</b> rest · <b>*n</b> repeat · <b>[a b]</b> tighten · <b>&lt;a b&gt;</b> turns per cycle · <b>,</b> layer · <b>@n</b> hold</p>
  {/if}

  {#if part.tokens?.length}
    <div class="sp-chips" role="group" aria-label="Add mini-notation">
      {#each part.tokens as tok (tok)}
        <button type="button" class="tchip" data-token={tok} onclick={() => addToken(tok)}>{tok}</button>
      {/each}
    </div>
  {/if}

  {#if moves.length}
    <div class="sp-moves" role="group" aria-label="Pattern moves">
      {#each moves as m (m.id)}
        <button type="button" class="mchip" data-pmove={m.id} title={m.hint} onclick={() => applyMove(m.id)}>{m.label}</button>
      {/each}
    </div>
  {/if}

  <div class="cyc" aria-label="Pattern preview over three cycles">
    <div class="cyc-h"><span>Pattern preview</span><small>one cycle = one bar of pattern time</small></div>
    {#each rows as r (r.cycle)}
      <div class="cyc-row" class:now={!!playback?.playing} data-cycle-row={r.cycle}>
        <span class="cyc-n">C{r.cycle + 1}</span>
        <svg viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden="true">
          <rect x="0" y="0" width="300" height="24" class="bg" />
          <line x1="75" y1="0" x2="75" y2="24" class="beat" />
          <line x1="150" y1="0" x2="150" y2="24" class="beat" />
          <line x1="225" y1="0" x2="225" y2="24" class="beat" />
          {#each r.bars as b, i (i)}
            <rect
              x={(b.x * 300 + 0.5).toFixed(2)}
              y={(2 + (b.lane / b.lanes) * 20).toFixed(2)}
              width={(b.w * 300 - 1).toFixed(2)}
              height={Math.max(3, (18 / b.lanes) - 1).toFixed(2)}
              rx="1.5"
              class="ev"
            />
          {/each}
        </svg>
      </div>
    {/each}
  </div>
</div>

<style>
  .spart { display: flex; flex-direction: column; gap: 8px; padding: 12px; border: 1.5px solid var(--edge); border-radius: 14px; background: var(--card); min-width: 0; }
  .sp-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 10px; font-size: 13.5px; }
  .sp-state { font-size: 11px; font-weight: 700; color: var(--mute); }
  .sp-box { width: 100%; box-sizing: border-box; padding: 9px 11px; border: 1.5px solid var(--ink); border-radius: 10px; background: var(--paper); color: var(--ink); font: 13px/1.45 var(--font-mono); resize: vertical; }
  .sp-err { margin: 0; font-size: 12px; color: var(--hot); font-weight: 600; }
  .sp-hint { margin: 0; font-size: 11.5px; line-height: 1.45; color: var(--mute); }
  .sp-chips, .sp-moves { display: flex; flex-wrap: wrap; gap: 6px; }
  .tchip { min-height: 34px; padding: 5px 11px; border: 1.5px solid var(--edge); border-radius: 8px; background: var(--paper); color: var(--ink); font: 700 12.5px var(--font-mono); cursor: pointer; }
  .mchip { min-height: 34px; padding: 5px 11px; border: 1.5px solid var(--ink); border-radius: 999px; background: var(--paper); color: var(--ink); font: 700 12px var(--font-ui); cursor: pointer; }
  .tchip:active, .mchip:active { background: var(--ink); color: var(--paper); }
  .cyc { display: flex; flex-direction: column; gap: 4px; margin-top: 2px; }
  .cyc-h { display: flex; justify-content: space-between; align-items: baseline; font-size: 11.5px; font-weight: 700; color: var(--ink); }
  .cyc-h small { font-weight: 500; color: var(--mute); font-size: 10.5px; }
  .cyc-row { display: grid; grid-template-columns: 26px minmax(0, 1fr); align-items: center; gap: 6px; }
  .cyc-n { font: 700 10.5px var(--font-mono); color: var(--mute); }
  .cyc-row svg { width: 100%; height: 22px; display: block; border-radius: 5px; }
  .bg { fill: var(--paper); stroke: var(--edge); stroke-width: 1; }
  .beat { stroke: var(--edge); stroke-width: 1; }
  .ev { fill: var(--c, var(--t-cobalt, #6278d6)); }
</style>
