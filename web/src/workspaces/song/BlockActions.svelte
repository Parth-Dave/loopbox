<!--
  Phone: the picked block as a card by the thumb (docs/redesign/10, B1 "peek"): its colour
  and notes, its name, sound, length and steps, then its buttons and effects. The three
  buttons match the three touch gestures: hold opens the notes, flick up writes a surprise
  pattern, tap mutes. The dots open the rest (copy, clear, delete). Under it, the gestures
  as small pictures (B7), unless the bigger teaching cards are showing under the song.
-->
<script lang="ts">
  import { instrument } from '../../core/audio/instruments';
  import { gridOf, trackName } from '../../core/song/actions';
  import MiniBlock from '../../kit/MiniBlock.svelte';
  import { input } from '../../kit/input.svelte';
  import { ui } from '../../state/ui.svelte';
  import Gestures from './Gestures.svelte';
  import { blockPicture } from './picture';
  import { blockCount, TEACH_UNTIL } from './teach';
  import Button from '../../kit/Button.svelte';
  import { cmd, currentSlot } from '../../state/commands';
  import { songStore } from '../../state/song.svelte';
  import EffectChips from '../effects/EffectChips.svelte';
  import { blockChips } from '../effects/text';
  import { openBlockMenu, openNotes } from './open';

  const slot = $derived(currentSlot());
  let editButton = $state<HTMLButtonElement | null>(null);
  let menuButton = $state<HTMLButtonElement | null>(null);
  const two = (n: number): string => (n < 10 ? '0' : '') + n;
  const teaching = $derived(input.layout === 'phone' && ui.teach && blockCount(songStore.song) <= TEACH_UNTIL);
  const ink = $derived(slot ? instrument(slot.track.type).ink : 'cobalt');
  const facts = $derived.by(() => {
    if (!slot) return '';
    const sound = slot.track.soundName ?? 'Custom';
    if (!slot.block) return `${sound} · nothing here yet`;
    const b = slot.block;
    return `${sound} · ${b.bars === 1 ? '1 bar' : b.bars + ' bars'} · ${gridOf(songStore.song, b)} steps`;
  });

  const IDEA_HELP = 'Writes a fresh pattern for this instrument that fits the song. Press again for another. Undo brings the old one back. Same as flicking the block up.';
</script>

<div class="selbar" data-block-actions>
  {#if slot}
    {@const id = slot.track.id}
    {@const bar = slot.bar}
    <div class="peek" style:--c="var(--t-{ink})">
      <div class="band what" title="{trackName(songStore.song, slot.track)}, bar {two(bar + 1)}{slot.block ? (slot.block.on ? '' : ' (muted)') : ' (empty)'}">
        <MiniBlock marks={slot.block ? blockPicture(slot.block, slot.track) : undefined} {ink} muted={!slot.block || !slot.block.on} />
        <span class="t">
          <b>{trackName(songStore.song, slot.track)}, bar {two(bar + 1)}{slot.block ? (slot.block.on ? '' : ' (muted)') : ' (empty)'}</b>
          <small>{facts}</small>
        </span>
        <button type="button" class="dots" bind:this={menuButton} aria-label="More for this block" onclick={() => openBlockMenu(id, bar, menuButton)}>
          <span></span><span></span><span></span>
        </button>
      </div>
      <div class="in">
        <div class="acts">
          {#if slot.block}
            <Button
              variant="primary"
              bind:el={editButton}
              data-help="Opens this block's notes so you can change them one by one. Same as holding the block."
              data-help-title="Edit notes"
              onclick={() => openNotes(id, bar, editButton)}
            >Edit notes</Button>
            <Button data-help={IDEA_HELP} data-help-title="Surprise me" onclick={() => cmd.newIdea(id, bar)}>Surprise me</Button>
            <Button
              data-help="Silences this block without losing its notes. It switches at the start of the next bar, so the music never stumbles. Same as tapping the block."
              data-help-title="Mute"
              onclick={() => cmd.toggle(id, bar)}
            >{slot.block.on ? 'Mute' : 'Unmute'}</Button>
          {:else}
            <Button variant="primary" data-help={IDEA_HELP} data-help-title="Surprise me" onclick={() => cmd.newIdea(id, bar)}>Surprise me</Button>
            <Button data-help="Makes a block with no notes, so you can write every note yourself." data-help-title="Start empty" onclick={() => cmd.startEmpty(id, bar)}>Start empty</Button>
            <Button data-help="Repeats what this instrument was playing in the bar before." data-help-title="Repeat last" onclick={() => cmd.fill(id, bar)}>Repeat last</Button>
          {/if}
        </div>
        {#if slot.block}
          <EffectChips
            label="Effects on this block"
            scroll
            chips={blockChips(songStore.song, id, slot.block.id)}
            bar={slot.bar - slot.block.start}
            adds={[{ label: 'Effect', target: { level: 'block', trackId: id, blockId: slot.block.id } }]}
          />
        {/if}
      </div>
    </div>
  {/if}
  {#if !teaching}<Gestures />{/if}
</div>

<style>
  .selbar {
    display: flex;
    flex-direction: column;
    gap: 9px;
  }
  .peek {
    border: 1.5px solid var(--edge);
    border-radius: 16px;
    overflow: hidden;
    background: var(--card);
    box-shadow: 0 3px 0 var(--edge);
  }
  .band {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 12px 7px;
    border-top: 5px solid var(--c);
    background: color-mix(in srgb, var(--c) 30%, var(--card));
  }
  .t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
  .t b { font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .t small { font: 10.5px var(--font-mono); color: var(--mute); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .in { display: flex; flex-direction: column; gap: 9px; padding: 10px 12px 12px; }
  .dots {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    width: var(--touch);
    height: 38px;
    margin: -6px -10px -6px 0;
    border: 0;
    border-radius: 8px;
    background: transparent;
    touch-action: manipulation;
  }
  .dots span {
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: var(--ink);
  }
  .dots:active,
  .dots:global([data-panel-open]) { background: var(--cell); }
  .acts {
    display: flex;
    gap: 8px;
  }
  .acts :global(.btn) {
    flex: 1;
    min-width: 0;
    padding-left: 4px;
    padding-right: 4px;
  }
</style>
