<!--
  Right-click menu for a block (design board, desktop menu); on the phone the same
  list opens from the dots beside the selected block. Every row is also a button or a key somewhere else.
-->
<script lang="ts">
  import MenuItem from '../../kit/MenuItem.svelte';
  import { input } from '../../kit/input.svelte';
  import { playback } from '../../state/playback.svelte';
  import { panels } from '../../kit/panels.svelte';
  import { cmd, slotAt } from '../../state/commands';
  import { songStore } from '../../state/song.svelte';
  import { openBlockCode, openNotes } from './open';

  let { trackId, bar }: { trackId: string; bar: number } = $props();
  const slot = $derived(slotAt(songStore.song, trackId, bar));
  /** C7: keys show where there is a keyboard. */
  const k = (key: string): string | undefined => (input.layout === 'desktop' ? key : undefined);
  const looping = $derived(!!slot?.block && playback.loop?.start === slot.block.start && playback.loop?.bars === slot.block.bars);
  function loop(): void {
    const b = slot?.block;
    panels.close();
    if (b) playback.setLoop(looping ? null : { start: b.start, bars: b.bars });
  }

  /** Read the block first: once the menu closes, its own details are gone. */
  function run(f: (trackId: string, bar: number) => void): void {
    const id = trackId;
    const at = bar;
    panels.close();
    f(id, at);
  }
  function clearNotes(): void {
    const id = trackId;
    const blockId = slot?.block?.id;
    panels.close();
    if (blockId) cmd.tool(id, blockId, 'clear');
  }
  function editCode(): void {
    const id = trackId;
    const blockId = slot?.block?.id;
    panels.close();
    if (blockId) openBlockCode(id, blockId);
  }
</script>

<div class="list">
  {#if slot?.block}
    <MenuItem icon="edit" detail={k('Enter')} onclick={() => run((id, at) => openNotes(id, at))}>Edit notes</MenuItem>
    <MenuItem
      icon="edit"
      data-block-code
      data-help="Write this block as Strudel code, or pick a starter pattern to try."
      data-help-title="Strudel code"
      onclick={editCode}
    >Strudel code</MenuItem>
    <MenuItem icon="idea" detail={k('R')} onclick={() => run(cmd.newIdea)}>Surprise me</MenuItem>
    <MenuItem icon={slot.block.on ? 'quiet' : 'sound'} detail={k('M')} onclick={() => run(cmd.toggle)}>{slot.block.on ? 'Mute' : 'Unmute'}</MenuItem>
    <MenuItem icon="copy" detail={k('D')} onclick={() => run(cmd.copyNext)}>Copy to next bar</MenuItem>
    <MenuItem icon="loop" detail={k('L')} onclick={loop}>{looping ? 'Stop looping' : 'Loop this block'}</MenuItem>
    <MenuItem icon="close" onclick={clearNotes}>Clear notes</MenuItem>
    <MenuItem icon="trash" detail={k('Del')} danger onclick={() => run(cmd.clear)}>Delete</MenuItem>
  {:else}
    <MenuItem icon="idea" detail={k('R')} onclick={() => run(cmd.newIdea)}>Surprise me</MenuItem>
    <MenuItem icon="plus" onclick={() => run(cmd.startEmpty)}>Start empty</MenuItem>
    <MenuItem icon="copy" onclick={() => run(cmd.fill)}>Repeat last</MenuItem>
  {/if}
</div>

<style>
  .list { display: flex; flex-direction: column; min-width: 192px; }
</style>
