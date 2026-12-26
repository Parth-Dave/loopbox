<!--
  The whole song as Strudel code: loops are editable in place, arrangement lines follow
  the timeline, and the live pattern visualisation sits on top.
-->
<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { writeSong } from '../../core/strudel';
  import Button from '../../kit/Button.svelte';
  import { copyText } from '../../platform/files';
  import { checkCode } from '../../platform/strudel/code';
  import { cmd } from '../../state/commands';
  import { playback } from '../../state/playback.svelte';
  import { songStore } from '../../state/song.svelte';
  import PatternVis from './PatternVis.svelte';
  import { applyLoopCode, lineLabel, loopRows, rowDraftLines, strudelUrl, type LoopRow } from './code-model';

  const song = $derived(songStore.song);
  const program = $derived(writeSong(song, { target: 'loopbox' }));
  const openProgram = $derived(writeSong(song, { target: 'strudel' }));
  const openUrl = $derived(strudelUrl(openProgram.text));
  const rows = $derived(loopRows(program));

  let vis = $state<'pianoroll' | 'punchcard'>('pianoroll');
  let drafts = $state<Record<string, string>>({});
  let seen = $state<Record<string, string>>({});

  /** Follow code changes from outside typing (starter, undo, back to steps). */
  $effect(() => {
    const current = rows;
    untrack(() => {
      const names = new Set<string>();
      for (const row of current) {
        names.add(row.name);
        if (seen[row.name] === row.code) continue;
        if (seen[row.name] !== undefined && row.name in drafts) delete drafts[row.name];
        seen[row.name] = row.code;
      }
      for (const name of Object.keys(seen)) {
        if (names.has(name)) continue;
        delete seen[name];
        delete drafts[name];
      }
    });
  });

  function draftFor(row: LoopRow): string {
    return row.name in drafts ? drafts[row.name]! : row.code;
  }

  const errors = $derived.by(() => {
    const out: Record<string, string> = {};
    for (const row of rows) {
      const draft = draftFor(row);
      if (draft === row.code) continue;
      const problem = checkCode(draft);
      if (problem) out[row.name] = problem.message;
    }
    return out;
  });

  const activePieces = $derived.by(() => {
    const set = new Set<string>();
    // Reading the transport makes the highlight follow every step and clear when stopped.
    const tick = `${playback.playing}:${playback.bar}:${playback.step}`;
    if (tick.startsWith('false')) return set;
    for (const mark of songStore.session.marks()) {
      set.add(mark.piece);
      if (mark.piece.startsWith('$')) set.add(mark.piece.replace(/^\$/, ''));
    }
    return set;
  });

  function editRow(row: LoopRow, value: string): void {
    drafts[row.name] = value;
    if (checkCode(value) === null) {
      applyLoopCode(row, value, (trackId, blockId, code) => cmd.setCode(trackId, blockId, code, 'cv:' + row.name));
    }
  }

  function backToSteps(row: LoopRow): void {
    for (const blockId of row.blockIds) cmd.toSteps(row.trackId, blockId);
  }

  let copied = $state(false);
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(copyTimer));

  async function copyProgram(): Promise<void> {
    if (!(await copyText(program.text))) return;
    copied = true;
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => (copied = false), 1400);
  }
</script>

<section class="code-view" data-code-view>
  <header class="cv-bar">
    <div class="cv-head">
      <b>Song as Strudel code</b>
      <span class="cap">1 Strudel cycle = 1 bar · edit any loop's code; arrangement lines follow the timeline</span>
    </div>
    <div class="cv-actions">
      <Button
        small
        data-copy-program
        data-help="Copies the whole song as Strudel code, using the Loopbox sound names shown here."
        data-help-title="Copy song code"
        onclick={copyProgram}
      >{copied ? 'Copied' : 'Copy'}</Button>
      <a
        class="open"
        data-open-strudel
        href={openUrl}
        target="_blank"
        rel="noopener"
        data-help="Opens this song in plain Strudel at strudel.cc in a new tab."
        data-help-title="Open in strudel.cc"
      >Open in strudel.cc</a>
      <span class="seg" role="radiogroup" aria-label="Visualisation" data-vis-mode>
        <button
          type="button"
          role="radio"
          data-vis="pianoroll"
          aria-checked={vis === 'pianoroll'}
          class:on={vis === 'pianoroll'}
          onclick={() => (vis = 'pianoroll')}
        >Pianoroll</button>
        <button
          type="button"
          role="radio"
          data-vis="punchcard"
          aria-checked={vis === 'punchcard'}
          class:on={vis === 'punchcard'}
          onclick={() => (vis = 'punchcard')}
        >Punchcard</button>
      </span>
    </div>
  </header>

  <div class="vis-card">
    <div class="vis-head">
      <span class="bar-now" data-code-bar>{playback.playing ? 'Playing bar ' + (playback.bar + 1) : 'Stopped'}</span>
    </div>
    <PatternVis {song} mode={vis} />
  </div>

  <div class="loops">
    {#each rows as row (row.name)}
      {@const active = activePieces.has(row.name)}
      <div class="loop" class:on={active} data-loop-row={row.name} data-playing={active ? 'true' : 'false'}>
        <div class="loop-head">
          <span class="c-key">const</span>
          <b class="c-name">{row.name}</b>
          <span class="eq">=</span>
          <span class="live" class:on={active} data-loop-live>{active ? 'playing' : ''}</span>
          {#if row.own}
            <button
              type="button"
              class="mini-btn"
              data-loop-steps={row.name}
              data-help="Turns this loop back into the steps saved under its code."
              data-help-title="Back to steps"
              onclick={() => backToSteps(row)}
            >Steps</button>
          {/if}
        </div>
        <textarea
          class="c-code"
          rows={rowDraftLines(draftFor(row))}
          value={draftFor(row)}
          spellcheck="false"
          data-loop-code={row.name}
          aria-label={'Loop ' + row.name + ' code'}
          oninput={(e) => editRow(row, e.currentTarget.value)}
        ></textarea>
        {#if errors[row.name]}
          <p class="err" role="alert" data-loop-error={row.name}>{errors[row.name]}</p>
        {/if}
      </div>
    {/each}
  </div>

  <section class="arr" aria-label="Arrangement">
    <header class="arr-head">
      <b>Arrangement</b>
      <p class="note">Tracks follow timeline blocks and mutes. {'$:'} plays, {'_$:'} is muted.</p>
    </header>
    <div class="lines">
      {#each program.lines as line, i (i)}
        <div class="tl" class:muted={line.muted}>
          <code><span class="sig">{lineLabel(line)}</span> {line.code}</code>
        </div>
      {/each}
    </div>
  </section>
</section>

<style>
  .code-view {
    height: 100%;
    min-height: 0;
    min-width: 0;
    max-width: 100%;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px;
    box-sizing: border-box;
    overflow-y: auto;
  }
  .code-view > * {
    box-sizing: border-box;
    max-width: 100%;
    min-width: 0;
  }
  .cv-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }
  .cv-head {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1 1 220px;
  }
  .cv-head b { font-size: 15px; }
  .cap { font-size: 12px; line-height: 1.35; color: var(--mute); }
  .cv-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .open {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 28px;
    padding: 4px 9px;
    border: 1.5px solid var(--edge);
    border-radius: var(--r-block);
    background: var(--card);
    color: var(--ink);
    font-family: var(--font-ui);
    font-size: 12px;
    font-weight: 700;
    line-height: 1.1;
    white-space: nowrap;
    text-decoration: none;
    box-shadow: 0 var(--ledge) 0 var(--edge);
    touch-action: manipulation;
  }
  .open:active { transform: translateY(var(--ledge)); box-shadow: none; }
  .seg {
    display: inline-flex;
    border: 1.5px solid var(--ink);
    border-radius: 9px;
    overflow: hidden;
  }
  .seg button {
    display: inline-flex;
    align-items: center;
    padding: 4px 9px;
    border: 0;
    background: transparent;
    color: var(--ink);
    font-family: var(--font-ui);
    font-weight: 700;
    font-size: 12px;
    white-space: nowrap;
    cursor: pointer;
    touch-action: manipulation;
    transition: background var(--t-quick) var(--ease-settle), color var(--t-quick) var(--ease-settle);
  }
  .seg button.on { background: var(--ink); color: var(--paper); }
  .vis-card {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
    border: 1.5px solid var(--edge);
    border-radius: var(--r-block);
    background: var(--card);
    min-width: 0;
  }
  .vis-card > :global(*) { min-width: 0; max-width: 100%; overflow-x: auto; }
  .vis-head { display: flex; align-items: center; justify-content: flex-end; }
  .bar-now { font-size: 11.5px; font-weight: 700; color: var(--mute); font-family: var(--font-mono); }
  .loops { display: flex; flex-direction: column; gap: 8px; }
  .loop {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
    border: 1.5px solid var(--edge);
    border-radius: var(--r-block);
    background: var(--card);
    min-width: 0;
  }
  .loop.on { border-color: var(--hot); }
  .loop-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    min-width: 0;
    font-family: var(--font-mono);
    font-size: 12.5px;
  }
  .c-key { color: var(--mute); }
  .c-name { color: var(--ink); overflow-wrap: anywhere; }
  .eq { color: var(--mute); }
  .live { font-size: 11px; font-weight: 700; color: var(--hot); }
  .mini-btn {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    min-height: 26px;
    padding: 3px 8px;
    border: 1.5px solid var(--edge);
    border-radius: var(--r-block);
    background: var(--paper);
    color: var(--ink);
    font-family: var(--font-ui);
    font-size: 12px;
    font-weight: 700;
    line-height: 1.2;
    white-space: nowrap;
    cursor: pointer;
    touch-action: manipulation;
  }
  .mini-btn:active { background: var(--ink); color: var(--paper); }
  .c-code {
    width: 100%;
    min-width: 0;
    resize: vertical;
    padding: 7px 9px;
    border: 1.5px solid var(--edge);
    border-radius: var(--r-block);
    background: var(--paper);
    color: var(--ink);
    font: 12.5px/1.5 var(--font-mono);
    box-sizing: border-box;
  }
  .c-code:focus-visible { outline: 2px solid var(--ink); outline-offset: 1px; }
  .err { margin: 0; font-size: 12px; line-height: 1.4; color: var(--hot); overflow-wrap: anywhere; }
  .arr {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
    border: 1.5px solid var(--edge);
    border-radius: var(--r-block);
    background: var(--card);
    min-width: 0;
  }
  .arr-head { display: flex; flex-direction: column; gap: 2px; }
  .arr-head b { font-size: 13px; }
  .note { margin: 0; font-size: 12px; line-height: 1.4; color: var(--mute); }
  .lines { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .tl {
    min-width: 0;
    padding: 5px 7px;
    border-radius: 6px;
    background: var(--paper);
    font-family: var(--font-mono);
    font-size: 11.5px;
    line-height: 1.45;
  }
  .tl.muted { opacity: 0.65; }
  .tl code {
    display: block;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  .sig { font-weight: 700; color: var(--mute); }
  .tl.muted .sig { color: var(--mute); }
  @media (pointer: coarse) {
    .mini-btn { min-height: 34px; padding: 5px 10px; font-size: 13px; }
    .seg button { padding: 7px 11px; font-size: 13px; }
    .open { min-height: 36px; }
  }
</style>
