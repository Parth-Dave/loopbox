<!--
  Phone layout, top to bottom: wordmark and the song chip, the bar line, the song, then
  by the thumb the picked block's buttons and Undo, Play and More. There are no tabs
  (docs/redesign/10, A4): the song, an instrument, a block and its notes each open as a
  sheet from the thing itself, and the sheets rise from behind the dock, so Undo, Play
  and More are always in reach and a message is never hidden.
-->
<script lang="ts">
  import { panels } from '../kit/panels.svelte';
  import { input } from '../kit/input.svelte';
  import { playback } from '../state/playback.svelte';
  import { songStore } from '../state/song.svelte';
  import { ui } from '../state/ui.svelte';
  import BlockActions from '../workspaces/song/BlockActions.svelte';
  import NotesEditor from '../workspaces/song/NotesEditor.svelte';
  import ManyActions from '../workspaces/song/ManyActions.svelte';
  import SongFxPill from '../workspaces/song/SongFxPill.svelte';
  import SongWorkspace from '../workspaces/code/SongWorkspace.svelte';
  import Roll from '../kit/Roll.svelte';
  import Beats from '../kit/Beats.svelte';
  import Icon from '../kit/Icon.svelte';
  import { beatsOf } from '../core/song/actions';
  import Coach from './Coach.svelte';
  import SongBar from './SongBar.svelte';
  import TopBar from './TopBar.svelte';
  import Transport from './Transport.svelte';

  const two = (n: number): string => (n < 10 ? '0' : '') + n;
  const length = $derived(songStore.song.length);
  const bar = $derived(playback.playing ? playback.bar + 1 : 1);
  const loop = $derived(playback.loop);
  // Select picks several blocks, so it shows once there are two to pick.
  const blockCount = $derived(songStore.song.tracks.reduce((n, t) => n + t.blocks.length, 0));
  /** With a sheet up the dock is only Undo, Play and More. */
  const sheetUp = $derived(!!panels.current);
  /** H5: on a tablet the picked block's notes sit under the song, like the desktop side panel. */
  const docked = $derived(input.tablet && !input.sideways && ui.view === 'blocks' && !!ui.selected && !ui.picking && !ui.many.length);
  const manyUp = $derived(ui.view === 'blocks' && (ui.picking || ui.many.length > 0));

  let dockH = $state(0);
  // Sheets and messages sit on top of the dock; on its side the dock is beside the song instead.
  $effect(() => {
    const h = input.sideways ? 0 : dockH;
    ui.dockH = h;
    const root = document.documentElement.style;
    root.setProperty('--dock-h', h + 'px');
    root.setProperty('--sheet-safe', h ? '0px' : 'env(safe-area-inset-bottom, 0px)');
    return () => {
      root.removeProperty('--dock-h');
      root.removeProperty('--sheet-safe');
      ui.dockH = 0;
    };
  });
</script>

<div class="shell" data-layout="phone">
  <TopBar layout="phone" />
  <div class="sub t-data">
    <span
      data-counter
      aria-label="Bar {bar} of {length}"
      data-help="Which bar is playing, and how many bars the song has."
      data-help-title="Bar counter"
    >Bar {two(bar)} / <Roll value={two(length)} /> <Beats count={beatsOf(songStore.song)} on={playback.beat} /></span>
    {#if ui.view === 'blocks'}<span class="fx"><SongFxPill /></span>{/if}
    {#if ui.view === 'blocks' && (ui.picking || blockCount > 1)}
      <button
        type="button"
        class="pick"
        class:on={ui.picking}
        aria-pressed={ui.picking}
        data-select-mode
        data-help="Turn on, then tap blocks to pick several at once: mute, copy or delete them together. Turn off to tap-mute again."
        data-help-title="Select"
        onclick={() => (ui.picking ? ui.clearPicks() : (ui.picking = true))}
      >Select</button>
    {/if}
    {#if ui.view === 'mix'}
      <span class="loop">Mix</span>
    {:else if loop}
      <span class="loop"><Icon name="loop" size={12} />Loop {two(loop.start + 1)}{loop.bars > 1 ? '–' + two(loop.start + loop.bars) : ''}</span>
    {/if}
  </div>
  <SongBar layout="phone" />
  <main class="song"><SongWorkspace /></main>
  {#if docked}
    <section
      class="docked"
      data-docked-editor
      aria-label="Notes of the picked block"
      data-help="The picked block's notes. On a tablet they stay open under the song: pick another block and they follow."
      data-help-title="Notes"
    >
      <NotesEditor />
    </section>
  {/if}
  <div class="dock" class:up={sheetUp} data-dock bind:offsetHeight={dockH}>
    {#if !sheetUp}
      <Coach layout="phone" />
      {#if manyUp}<ManyActions />{:else if ui.view === 'blocks' && !docked}<BlockActions />{/if}
    {/if}
    <Transport layout="phone" />
  </div>
</div>

<style>
  .shell {
    height: 100dvh;
    display: flex;
    flex-direction: column;
    gap: 10px;
    overflow: hidden;
    padding-left: env(safe-area-inset-left, 0px);
    padding-right: env(safe-area-inset-right, 0px);
  }
  .sub {
    flex: none;
    display: flex;
    justify-content: space-between;
    gap: 10px;
    margin: 0 14px;
    padding: 5px 0;
    border-top: 2px solid var(--edge);
    border-bottom: 1px solid var(--edge);
    font-size: 11.5px;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .sub .loop { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; }
  .sub [data-counter] { display: inline-flex; align-items: center; gap: 5px; }
  .sub .fx { display: flex; align-items: center; margin: -4px 0; }
  .pick {
    margin: -4px 0 -4px auto;
    padding: 2px 9px;
    border: 1.5px solid var(--edge);
    border-radius: 999px;
    background: transparent;
    color: var(--ink);
    font: 700 10.5px var(--font-mono);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    position: relative;
  }
  /* A finger gets a 44 px target around the small chip. */
  .pick::after { content: ''; position: absolute; inset: -10px -4px; }
  .pick.on { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  .pick + .loop { margin-left: 10px; }
  main {
    flex: 1;
    min-height: 0;
    display: flex;
  }
  main.song { padding: 0 0 0 14px; }
  .docked {
    flex: 0 1 auto;
    max-height: 50dvh;
    min-height: 0;
    overflow: auto;
    margin: 0 14px;
    padding: 12px 14px 14px;
    border: 1.5px solid var(--edge);
    border-radius: var(--r-panel);
    background: var(--card);
    box-shadow: 0 4px 0 var(--edge);
  }
  .dock {
    flex: none;
    position: relative;
    z-index: var(--z-dock);
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 0 14px max(8px, env(safe-area-inset-bottom, 0px));
    background: var(--paper);
  }
  /* A sheet is up: the dock's top edge meets the sheet. */
  .dock.up { padding-top: 8px; border-top: 1.5px solid var(--edge); }

  /* A phone on its side: the song keeps the height, the thumb controls move to its right. */
  @media (max-height: 520px) and (orientation: landscape) {
    .shell {
      display: grid;
      grid-template-columns: minmax(0, 1fr) min(320px, 42vw);
      grid-template-rows: auto minmax(0, 1fr);
      gap: 8px 14px;
    }
    .shell > :global(header),
    .shell > :global(.wrap) { grid-column: 1 / -1; }
    .sub { display: none; }
    main.song { grid-column: 1; grid-row: 2; }
    .dock {
      grid-column: 2;
      grid-row: 2;
      align-self: end;
      padding: 0 14px 8px 0;
      border-top: 0;
      z-index: auto;
    }
  }
</style>
