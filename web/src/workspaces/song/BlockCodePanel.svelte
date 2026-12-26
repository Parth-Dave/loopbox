<!-- Write one block as Strudel code, or pick a starter pattern. Invalid code keeps the last working pattern playing. -->
<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { instrument } from '../../core/audio/instruments';
  import { writeBlock, STRUDEL_MOVES, applyPatternMove } from '../../core/strudel';
  import { STRUDEL_STARTERS } from '../../core/strudel/starters';
  import Button from '../../kit/Button.svelte';
  import { panels } from '../../kit/panels.svelte';
  import { copyText } from '../../platform/files';
  import { checkCode, hits, readPattern } from '../../platform/strudel/code';
  import { cmd } from '../../state/commands';
  import { songStore } from '../../state/song.svelte';

  let { trackId, blockId }: { trackId: string; blockId: string } = $props();

  const song = $derived(songStore.song);
  const track = $derived(song.tracks.find((t) => t.id === trackId));
  const block = $derived(track?.blocks.find((b) => b.id === blockId));
  const kind = $derived(track && instrument(track.type).kind === 'drum' ? 'drums' : 'notes');
  const starters = $derived(STRUDEL_STARTERS.filter((s) => s.kind === 'both' || s.kind === kind));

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

  const MOVE_GROUPS = ['Time', 'Structure & chance', 'Stereo & cycles'] as const;
  const movesByGroup = $derived(MOVE_GROUPS.map((g) => ({
    group: g,
    items: STRUDEL_MOVES.filter((m) => m.group === g),
  })));

  /** Real queryArc events of the valid draft — Strudel patterns are queried over cycles, not fixed rows. */
  const arcPreview = $derived.by(() => {
    const read = readPattern(draft);
    if ('problem' in read) return null;
    const cycles = block && block.bars > 1 ? block.bars : 1;
    try {
      const found = hits(read.pattern, 0, cycles).slice(0, 200);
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
            w: Math.max(2.5, (h.end - h.begin) / cycles * 300),
            y: (lane + 0.5) / laneCount * 44,
          };
        }),
      };
    } catch {
      return null;
    }
  });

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

  // Follow code changes from outside typing (picking a starter, undo, back to steps).
  // Only react when the stored code itself changes, so an unfinished mistake stays in the box.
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

  function useStarter(code: string): void {
    draft = code;
    cmd.setCode(trackId, blockId, code, 'starter');
  }

  function toSteps(): void {
    if (block?.code === undefined) return;
    cmd.toSteps(trackId, blockId);
    const s = songStore.song;
    const t = s.tracks.find((x) => x.id === trackId);
    const b = t?.blocks.find((x) => x.id === blockId);
    if (t && b) draft = b.code ?? writeBlock(s, t, b);
  }

  async function copy(): Promise<void> {
    if (!(await copyText(draft))) return;
    copied = true;
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => (copied = false), 1200);
  }
</script>

{#if track && block}
  <div class="code-panel">
    <p class="legend">One bar is one Strudel cycle. ~ rest · * repeat · &lt;a b&gt; alternate · @n hold · (3,8) euclid · struct/mask · jux(rev) · speed/tremolo/phaser</p>
    <textarea
      data-code-text
      spellcheck="false"
      rows={4}
      value={draft}
      oninput={(e) => oninput(e.currentTarget.value)}
      aria-label="Strudel code for this block"
      data-help="Write Strudel here. Valid code plays right away; a mistake keeps the last working code playing. Back to steps returns to the notes grid."
      data-help-title="Strudel code"
    ></textarea>
    {#if problem}
      <p class="error" role="alert" data-code-error>{problem.message}</p>
    {:else}
      <p class="ok" data-code-status>{block.code !== undefined ? 'Playing as Strudel code' : 'In steps — editing code plays this block as code'}</p>
    {/if}
    {#if arcPreview}
      <svg class="arcvis" data-code-events viewBox="0 0 300 48" role="img" aria-label="Events from Strudel queryArc">
        {#each Array.from({ length: arcPreview.cycles + 1 }, (_, i) => i) as c (c)}
          <line x1={c * (300 / arcPreview.cycles)} y1="0" x2={c * (300 / arcPreview.cycles)} y2="48" class="cycle-line" />
        {/each}
        {#each arcPreview.dots as d, i (i)}
          <rect x={d.x} y={d.y - 2.5} width={d.w} height="5" rx="1.5" class="ev" />
        {/each}
      </svg>
      <p class="ok small">{arcPreview.count} events in {arcPreview.cycles === 1 ? 'this cycle' : `${arcPreview.cycles} cycles`} (from Strudel queryArc)</p>
    {/if}
    <p class="label">Pattern moves · apply a Strudel transformation</p>
    {#each movesByGroup as g (g.group)}
      <p class="subgroup">{g.group}</p>
      <div class="starters">
        {#each g.items as m (m.id)}
          <button
            type="button"
            class="chip"
            data-move={m.id}
            title={`${m.hint} → .${m.strudel}`}
            data-help={m.hint}
            data-help-title={m.strudel}
            onclick={() => applyMove(m.id)}
          >{m.label}</button>
        {/each}
      </div>
    {/each}
    <p class="label">Starter patterns</p>
    <div class="starters" data-starter-list>
      {#each starters as s (s.id)}
        <button
          type="button"
          class="chip"
          data-starter={s.id}
          title={s.hint}
          data-help={s.hint}
          data-help-title={s.name}
          onclick={() => useStarter(s.code)}
        >{s.name}</button>
      {/each}
    </div>
    <div class="foot">
      <Button small data-code-copy onclick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
      <Button small data-code-steps disabled={block.code === undefined} onclick={toSteps}>Back to steps</Button>
      <Button small variant="primary" data-code-done onclick={() => panels.close()}>Done editing</Button>
    </div>
  </div>
{/if}

<style>
  .code-panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: min(340px, calc(100vw - 40px));
    max-width: 100%;
    box-sizing: border-box;
    min-width: 0;
  }
  .code-panel > * { box-sizing: border-box; max-width: 100%; }
  .legend { margin: 0; font-size: 12px; line-height: 1.45; color: var(--mute); }
  textarea {
    width: 100%;
    min-height: 96px;
    resize: vertical;
    padding: 8px 10px;
    border: 1.5px solid var(--edge);
    border-radius: var(--r-block);
    background: var(--paper);
    color: var(--ink);
    font: 13px/1.5 var(--font-mono);
  }
  textarea:focus-visible { outline: 2px solid var(--ink); outline-offset: 1px; }
  .error { margin: 0; font-size: 12.5px; line-height: 1.4; color: var(--hot); }
  .ok { margin: 0; font-size: 12.5px; line-height: 1.4; color: var(--mute); }
  .label { margin: 2px 0 0; font-size: 12px; font-weight: 700; color: var(--ink); }
  .subgroup { margin: 0; font-size: 11px; font-weight: 600; color: var(--mute); }
  .small { font-size: 11px; }
  .arcvis { width: 100%; height: 48px; background: var(--paper); border: 1px solid var(--edge); border-radius: 8px; }
  .cycle-line { stroke: var(--edge); stroke-width: 1; }
  .ev { fill: var(--t-cobalt, #6278d6); }
  .starters { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip {
    display: inline-flex;
    align-items: center;
    min-height: 26px;
    padding: 3px 8px;
    border: 1.5px solid var(--ink);
    border-radius: var(--r-block);
    background: transparent;
    color: var(--ink);
    font-family: var(--font-ui);
    font-size: 12px;
    font-weight: 700;
    line-height: 1.2;
    white-space: nowrap;
    cursor: pointer;
    touch-action: manipulation;
  }
  .chip:hover { background: var(--cell); }
  .chip:active { background: var(--ink); color: var(--paper); }
  .foot { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 2px; }
  .foot :global(.btn:last-child) { margin-left: auto; }
  @media (pointer: coarse) {
    .chip { min-height: 36px; padding: 4px 10px; font-size: 13px; }
  }
</style>
