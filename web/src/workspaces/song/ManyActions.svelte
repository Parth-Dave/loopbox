<!--
  C6: several blocks picked together (board frame d-multi). Mute, Surprise me, copy or
  clear them in one go, as one undo step. Phone: in the dock while Select is on.
  Desktop: in the side panel (Shift+click, or Shift and an arrow key).
-->
<script lang="ts">
  import { blocksAt } from '../../core/song/many';
  import { trackName, trackById } from '../../core/song/actions';
  import Button from '../../kit/Button.svelte';
  import Icon from '../../kit/Icon.svelte';
  import { input } from '../../kit/input.svelte';
  import { cmd } from '../../state/commands';
  import { songStore } from '../../state/song.svelte';
  import { ui } from '../../state/ui.svelte';

  const song = $derived(songStore.song);
  const list = $derived(blocksAt(song, ui.many));
  const n = $derived(list.length);
  const allMuted = $derived(n > 0 && list.every((x) => !x.block.on));
  const desktop = $derived(input.layout === 'desktop');
  const two = (v: number): string => (v < 10 ? '0' : '') + v;
  /** "DRUMS, BASS · BARS 05–06" */
  const facts = $derived.by(() => {
    if (!n) return desktop ? 'Shift-click blocks to pick them' : 'Tap blocks to pick them';
    const names = [...new Set(list.map((x) => trackName(song, trackById(song, x.trackId)!)))].join(', ');
    const from = Math.min(...list.map((x) => x.block.start)) + 1;
    const to = Math.max(...list.map((x) => x.block.start + x.block.bars));
    return `${names} · ${from === to ? `bar ${two(from)}` : `bars ${two(from)}–${two(to)}`}`;
  });
  const key = (k: string): string | undefined => (desktop ? k : undefined);
</script>

<section class="many" class:desk={desktop} data-many-actions aria-label="Picked blocks">
  <header class="band">
    <div class="t">
      <b data-many-count>{n === 0 ? 'Pick blocks' : n === 1 ? '1 block picked' : `${n} blocks picked`}</b>
      <small>{facts}</small>
    </div>
    <button
      type="button"
      class="done"
      data-many-done
      data-help="Stops picking several blocks. Nothing changes. Esc does the same."
      data-help-title="Done picking"
      onclick={() => ui.clearPicks()}
    >Done</button>
  </header>
  <div class="acts">
    <Button
      disabled={!n}
      data-help="Mutes every picked block, or unmutes them if they are all muted."
      data-help-title="Mute together"
      onclick={() => cmd.many(allMuted ? 'unmute' : 'mute')}
    ><Icon name={allMuted ? 'sound' : 'quiet'} />{allMuted ? 'Unmute' : 'Mute'}{#if key('M')}<kbd>M</kbd>{/if}</Button>
    <Button
      disabled={!n}
      data-help="A new pattern in every picked block, each for its own instrument. Undo brings the old ones back."
      data-help-title="Surprise me"
      onclick={() => cmd.many('surprise')}
    ><Icon name="idea" />Surprise me{#if key('R')}<kbd>R</kbd>{/if}</Button>
    <Button
      disabled={!n}
      data-help="Copies the picked blocks, keeping their shape, into the bars straight after the last one. The copies are then picked, so you can copy again."
      data-help-title="Copy to next bars"
      onclick={() => cmd.many('copy')}
    ><Icon name="copy" />Copy to next bars{#if key('D')}<kbd>D</kbd>{/if}</Button>
    <Button
      disabled={!n}
      data-help="Takes every note out of the picked blocks. The blocks stay, empty, so you can write them again."
      data-help-title="Clear notes"
      onclick={() => cmd.many('clear')}
    ><Icon name="trash" />Clear notes{#if key('Del')}<kbd>Del</kbd>{/if}</Button>
  </div>
  <p class="t-sub">{desktop ? 'Shift-click adds or removes a block. Esc lets go.' : 'Tap a block to add it or take it out.'}</p>
</section>

<style>
  .many { display: flex; flex-direction: column; gap: 10px; }
  .band {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 10px 9px 12px;
    border-top: 5px solid var(--ink);
    border-radius: 12px;
    background: color-mix(in srgb, var(--ink) 16%, var(--card));
  }
  .t { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
  .t b { font-size: 15px; }
  .t small { font: 400 10px var(--font-mono); letter-spacing: 0.06em; text-transform: uppercase; color: var(--mute); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .done { flex: none; min-height: 36px; padding: 0 8px; border: 0; background: transparent; color: var(--ink); font-weight: 700; font-size: var(--fs-button); }
  .acts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .acts :global(.btn) { justify-content: flex-start; gap: 8px; }
  kbd { margin-left: auto; padding: 1px 5px; border: 1.5px solid var(--edge); border-radius: 4px; font: 600 10px var(--font-mono); color: var(--mute); }
  p { margin: 0; }
  .many:not(.desk) { padding: 0 0 2px; }
</style>
