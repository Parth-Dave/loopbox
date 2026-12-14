<!--
  FLOW-01: Play and Stop.
  Phone (board ".trans"): Undo, a big PLAY button on a pink ledge, More.
  Desktop: one primary Play button in the top bar; the bar counter sits beside it there.
-->
<script lang="ts">
  import Button from '../kit/Button.svelte';
  import { panels } from '../kit/panels.svelte';
  import PlayButton from '../kit/PlayButton.svelte';
  import { tip } from '../kit/tooltip.svelte';
  import { cmd } from '../state/commands';
  import { playback } from '../state/playback.svelte';
  import { songStore } from '../state/song.svelte';
  import MoreMenu from './MoreMenu.svelte';
  import UndoButton from './UndoButton.svelte';

  let { layout }: { layout: 'phone' | 'desktop' } = $props();
  let more = $state<HTMLButtonElement | null>(null);

  const PLAY_HELP = 'Starts the song, or stops it. The song keeps looping until you stop it, so you can change things while you listen.';
</script>

{#snippet mark()}
  {#if playback.starting}<i class="ring" aria-hidden="true"></i>{:else if playback.playing}<i class="sq" aria-hidden="true"></i>{:else}<i class="tri" aria-hidden="true"></i>{/if}
{/snippet}

{#if layout === 'phone'}
  <div class="trans">
    <UndoButton />
    <PlayButton playing={playback.playing} starting={playback.starting} help={PLAY_HELP} onclick={() => cmd.play()} />
    <Button
      bind:el={more}
      data-open="more"
      data-help="Song-wide settings: tempo, key, chords, swing, and starting a new song."
      data-help-title="More"
      onclick={() => panels.toggle({ id: 'more', title: 'More', component: MoreMenu, anchor: more, size: 'menu' })}
    >More</Button>
  </div>
{:else}
  <span class="one" use:tip={'Play or stop (Space)'}>
    <Button variant="primary" pressed={playback.playing} data-play data-help={PLAY_HELP} data-help-title="Play" onclick={() => cmd.play()}>
      {@render mark()}{playback.playing ? 'Stop' : 'Play'}
    </Button>
  </span>
{/if}

<style>
  .trans {
    display: flex;
    gap: 10px;
    align-items: stretch;
  }
  .trans :global(.btn) { min-height: 54px; padding-left: 14px; padding-right: 14px; }
  .trans :global(.btn[data-undo]) { flex-direction: column; gap: 2px; }
  .ring {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2.5px solid currentColor;
    border-right-color: transparent;
    animation: turn var(--t-loop) linear infinite;
  }
  @keyframes turn { to { rotate: 1turn; } }
  .one { display: inline-flex; }
  .one :global(.btn) { min-width: 78px; }
  .tri {
    width: 0;
    height: 0;
    border-left: 11px solid currentColor;
    border-top: 7px solid transparent;
    border-bottom: 7px solid transparent;
  }
  .sq {
    width: 12px;
    height: 12px;
    border-radius: 2px;
    background: currentColor;
  }
  .one .tri { border-left-width: 9px; border-top-width: 6px; border-bottom-width: 6px; }
  .one .sq { width: 10px; height: 10px; }
</style>
