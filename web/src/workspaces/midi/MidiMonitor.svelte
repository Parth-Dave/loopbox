<!-- Desktop input monitor: drawn from the exact same rows as the phone controller's Play surface
     (same order, same labels, same MIDI note keys), so lighting up on desktop matches phone 1:1. -->
<script lang="ts">
  import { instrument } from '../../core/audio/instruments';
  import { shownRows } from '../../core/song/actions';
  import { controllerDrumPads, scaleKeyItems } from '../../core/midi';
  import { midiStore } from '../../state/midi.svelte';
  import { songStore } from '../../state/song.svelte';

  let { compact = false }: { compact?: boolean } = $props();

  const song = $derived(songStore.song);
  const track = $derived(songStore.song.tracks.find((t) => t.id === midiStore.targetTrackId) ?? songStore.song.tracks[0]);
  const def = $derived(track ? instrument(track.type) : null);
  const isDrum = $derived(def?.kind === 'drum');
  const ink = $derived(def?.ink ?? 'cobalt');
  const pads = $derived(def?.kind === 'drum' && track ? controllerDrumPads(shownRows(def, track)) : []);
  const keys = $derived(def?.kind === 'notes' ? scaleKeyItems(def.base, song.key, song.scale) : []);
</script>

<div class="mm" data-midi-monitor class:compact style:--c={`var(--t-${ink})`}>
  <div class="strip">
    <span class="src" data-midi-source>{midiStore.sourceLabel || 'Waiting for input'}</span>
    <span class="lv" data-midi-last>{midiStore.lastNoteLabel || '—'}</span>
    {#if midiStore.sustain}<span class="sus">Sustain</span>{/if}
  </div>

  {#if isDrum}
    <div class="pads" aria-label="Desktop drum rows">
      {#each pads as pad (pad.note)}
        <div class="tile" data-monitor-pad={pad.note} data-monitor-row={pad.row} class:on={!!midiStore.activeNotes[pad.note]}>
          <span>{pad.label}</span>
        </div>
      {/each}
    </div>
  {:else}
    <div class="keys" aria-label="Desktop scale rows">
      {#each keys as k (k.row)}
        <div class="tile key" data-monitor-key={k.pitch} class:on={!!midiStore.activeNotes[k.pitch]}>
          <b>{k.label}</b><small>{k.sub}</small>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .mm {
    display: flex;
    flex-direction: column;
    gap: 7px;
    min-width: 0;
    padding: 9px;
    box-sizing: border-box;
    border: 1.5px solid var(--edge);
    border-radius: 12px;
    background: var(--card);
    color: var(--ink);
  }
  .mm.compact { gap: 5px; padding: 7px; }
  .strip { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; min-width: 0; }
  .src { font: 700 11.5px var(--font-ui); color: var(--ink); overflow-wrap: anywhere; }
  .lv { margin-left: auto; font: 700 11px var(--font-mono); color: var(--mute); white-space: nowrap; }
  .sus { padding: 1px 5px; border-radius: 5px; background: var(--ink); color: var(--paper); font: 700 10px var(--font-ui); }
  .pads, .keys { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
  .tile {
    min-height: 36px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 4px 3px;
    box-sizing: border-box;
    border: 1.5px solid var(--edge);
    border-radius: 8px;
    background: var(--paper);
    font: 700 10.5px/1.15 var(--font-ui);
    text-align: center;
    transition: background var(--t-press), border-color var(--t-press);
  }
  .tile b { font-size: 13px; }
  .tile small { font-size: 9.5px; font-weight: 600; color: var(--mute); }
  .tile.on { background: var(--c); border-color: var(--c); color: var(--deep); }
  .tile.on small { color: var(--deep); }
</style>
