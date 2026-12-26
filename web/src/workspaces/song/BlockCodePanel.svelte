<!-- A block's Strudel code workbench, shown inside the Notes inspector/sheet in its Code mode.
     Calm default: code box, one-line legend, live queryArc preview and 6 friendly Pattern moves;
     remaining moves fold away, starters sit in one horizontal row. -->
<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { instrument } from '../../core/audio/instruments';
  import { writeBlock, STRUDEL_MOVES, applyPatternMove } from '../../core/strudel';
  import { STRUDEL_STARTERS } from '../../core/strudel/starters';
  import Button from '../../kit/Button.svelte';
  import { ui } from '../../state/ui.svelte';
  import { copyText } from '../../platform/files';
  import { checkCode, hits, readPattern } from '../../platform/strudel/code';
  import { cmd } from '../../state/commands';
  import { songStore } from '../../state/song.svelte';

  let { trackId, blockId, inline = false }: { trackId: string; blockId: string; inline?: boolean } = $props();

  const song = $derived(songStore.song);
  const track = $derived(song.tracks.find((t) => t.id === trackId));
  const block = $derived(track?.blocks.find((b) => b.id === blockId));
  const kind = $derived(track && instrument(track.type).kind === 'drum' ? 'drums' : 'notes');
  const starters = $derived(STRUDEL_STARTERS.filter((s) => s.kind === 'both' || s.kind === kind));

  const DEFAULT_MOVE_IDS = ['fast2', 'euclid38', 'rev', 'slow2', 'jux', 'degrade'];
  const mainMoves = $derived(DEFAULT_MOVE_IDS.map((id) => STRUDEL_MOVES.find((m) => m.id === id)!).filter(Boolean));
  const extraMoves = $derived(STRUDEL_MOVES.filter((m) => !DEFAULT_MOVE_IDS.includes(m.id)));

  function initialCode(): string {
    const s = songStore.song;
    const t = s.tracks.find((x) => x.id === trackId);
    const b = t?.blocks.find((x) => x.id === blockId);
    return t && b ? b.code ?? writeBlock(s, t, b) : '';
  }

  let draft = $state(untrack(initialCode));
  const problem = $derived(checkCode(draft));
  let copied = $state(false);
  let moveSeq = 0;
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(copyTimer));

  /** Real queryArc events of the valid draft over its bar span, drawn compactly. */
  const arcPreview = $derived.by(() => {
    const read = readPattern(draft);
    if ('problem' in read) return null;
    const cycles = block && block.bars > 1 ? block.bars : 1;
    try {
      const found = hits(read.pattern, 0, cycles).slice(0, 160);
      const keys = [...new Set(found.map((h) => String(h.value.s ?? h.value.note ?? 'x')))].sort();
      const laneCount = Math.max(1, keys.length);
      return {
        count: found.length,
        cycles,
        dots: found.map((h) => {
          const key = String(h.value.s ?? h.value.note ?? 'x');
          const lane = keys.indexOf(key);
          return {
            x: Math.max(0, Math.min(cycles, h.begin)) / cycles * 300,
            w: Math.max(2, (h.end - h.begin) / cycles * 300),
            y: (lane + 0.5) / laneCount * 40,
          };
        }),
      };
    } catch {
      return null;
    }
  });

  // Follow code changes from outside typing (picking a starter, undo, back to steps).
  let seen = untrack(() => songStore.song.tracks.find((t) => t.id === trackId)?.blocks.find((b) => b.id === blockId)?.code);
  $effect(() => {
    const code = block?.code;
    if (code === seen) return;
    seen = code;
    if (!track || !block) return;
    draft = code ?? writeBlock(song, track, block);
  });

  function oninput(value: string): void {
    draft = value;
    if (checkCode(value) === null) cmd.setCode(trackId, blockId, value, 'typing');
  }

  function applyMove(id: string): void {
    if (!track || !block) return;
    const fallback = block.code ?? writeBlock(song, track, block);
    const base = checkCode(draft) === null ? draft : fallback;
    if (checkCode(base) !== null) return;
    const next = applyPatternMove(base, id);
    if (checkCode(next) !== null) return;
    draft = next;
    cmd.setCode(trackId, blockId, next, 'strudel-move-' + id + '-' + (++moveSeq));
  }

  function useStarter(code: string): void {
    draft = code;
    cmd.setCode(trackId, blockId, code, 'starter');
  }

  function toSteps(): void {
    if (block?.code === undefined) return;
    cmd.toSteps(trackId, blockId);
    if (inline) ui.notesMode = 'steps';
  }

  async function copy(): Promise<void> {
    if (!(await copyText(draft))) return;
    copied = true;
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => (copied = false), 1200);
  }
</script>

{#if track && block}
  <div class="code-panel" class:inline data-block-code-panel>
    <div class="cp-status">
      <p class="ok" data-code-status>{block.code !== undefined ? 'Playing as Strudel code' : 'In steps — a move or edit plays as code'}</p>
      {#if block.code !== undefined}
        <Button small data-code-steps onclick={toSteps}>Back to steps</Button>
      {/if}
    </div>
    <textarea
      data-code-text
      spellcheck="false"
      rows={3}
      value={draft}
      oninput={(e) => oninput(e.currentTarget.value)}
      aria-label="Strudel code for this block"
      data-help="Write Strudel here. Valid code plays right away; a mistake keeps the last working code playing."
      data-help-title="Strudel code"
    ></textarea>
    <p class="legend">~ rest · * repeat · , layer · &lt;a b&gt; turn · @ hold · (3,8) euclid</p>
    {#if problem}
      <p class="error" role="alert" data-code-error>{problem.message}</p>
    {/if}
    {#if arcPreview}
      <div class="arcbox">
        <svg class="arcvis" data-code-events viewBox="0 0 300 40" role="img" aria-label="Events from Strudel queryArc">
          {#each Array.from({ length: arcPreview.cycles + 1 }, (_, i) => i) as c (c)}
            <line x1={c * (300 / arcPreview.cycles)} y1="0" x2={c * (300 / arcPreview.cycles)} y2="40" class="cycle-line" />
          {/each}
          {#each arcPreview.dots as d, i (i)}
            <rect x={d.x} y={d.y - 2} width={d.w} height="4" rx="1.5" class="ev" />
          {/each}
        </svg>
        <span class="arc-cap">{arcPreview.count} events</span>
      </div>
    {/if}

    <p class="label">Shape this pattern</p>
    <div class="moves" data-main-moves>
      {#each mainMoves as m (m.id)}
        <button type="button" class="mchip" data-move={m.id} title={m.hint} onclick={() => applyMove(m.id)}>
          <b>{m.label}</b><small>{m.strudel}</small>
        </button>
      {/each}
    </div>
    <details class="fold">
      <summary>More Strudel moves ({extraMoves.length})</summary>
      <div class="moves extra" data-more-moves>
        {#each extraMoves as m (m.id)}
          <button type="button" class="mchip" data-move={m.id} title={m.hint} onclick={() => applyMove(m.id)}>
            <b>{m.label}</b><small>{m.strudel}</small>
          </button>
        {/each}
      </div>
    </details>

    <div class="shead"><p class="label">Starter patterns</p><span class="shint">swipe →</span></div>
    <div class="starter-strip" data-starter-list>
      {#each starters as s (s.id)}
        <button type="button" class="schip" data-starter={s.id} title={s.hint} onclick={() => useStarter(s.code)}>{s.name}</button>
      {/each}
    </div>

    <div class="foot">
      <Button small data-code-copy onclick={copy}>{copied ? 'Copied' : 'Copy code'}</Button>
      {#if !inline}<Button small variant="primary" data-code-done onclick={() => { ui.notesMode = 'steps'; }}>Back to steps view</Button>{/if}
    </div>
  </div>
{/if}

<style>
  .code-panel { display: flex; flex-direction: column; gap: 9px; width: 100%; max-width: 100%; box-sizing: border-box; min-width: 0; }
  .cp-status { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; }
  .legend { margin: 0; font-size: 11px; line-height: 1.35; color: var(--mute); }
  textarea { width: 100%; min-height: 76px; resize: vertical; box-sizing: border-box; padding: 8px 10px; border: 1.5px solid var(--edge); border-radius: var(--r-block); background: var(--paper); color: var(--ink); font: 12px/1.45 var(--font-mono); }
  textarea:focus-visible { outline: 2px solid var(--ink); outline-offset: 1px; }
  .error { margin: 0; font-size: 11.5px; line-height: 1.35; color: var(--hot); }
  .ok { margin: 0; font-size: 11.5px; font-weight: 600; color: var(--mute); }
  .arcbox { display: flex; align-items: center; gap: 8px; }
  .arcvis { flex: 1 1 auto; min-width: 0; height: 36px; background: var(--paper); border: 1px solid var(--edge); border-radius: 7px; }
  .cycle-line { stroke: var(--edge); stroke-width: 1; }
  .ev { fill: var(--t-cobalt, #6278d6); }
  .arc-cap { flex: none; font: 600 10.5px var(--font-mono); color: var(--mute); }
  .label { margin: 2px 0 0; font-size: 12px; font-weight: 700; color: var(--ink); }
  .moves { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; }
  .moves.extra { margin-top: 7px; }
  .mchip { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; padding: 6px 8px; border: 1.5px solid var(--ink); border-radius: 9px; background: var(--card); color: var(--ink); text-align: left; cursor: pointer; }
  .mchip b { font: 700 11.5px var(--font-ui); }
  .mchip small { font: 500 9.5px var(--font-mono); color: var(--mute); overflow-wrap: anywhere; }
  .mchip:active { background: var(--ink); color: var(--paper); }
  .mchip:active small { color: var(--paper); }
  .fold { border: 1px solid var(--edge); border-radius: 8px; padding: 5px 8px; }
  .fold summary { cursor: pointer; font: 600 11.5px var(--font-ui); color: var(--ink); }
  .shead { display: flex; align-items: baseline; justify-content: space-between; }
  .shint { font-size: 10px; color: var(--mute); }
  .starter-strip { display: flex; flex-wrap: nowrap; gap: 6px; overflow-x: auto; padding-bottom: 3px; scrollbar-width: thin; min-width: 0; }
  .schip { flex: none; white-space: nowrap; min-height: 28px; padding: 4px 9px; border: 1.5px solid var(--edge); border-radius: 999px; background: var(--card); color: var(--ink); font: 600 11.5px var(--font-ui); cursor: pointer; }
  .schip:hover { border-color: var(--ink); }
  .foot { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
</style>
