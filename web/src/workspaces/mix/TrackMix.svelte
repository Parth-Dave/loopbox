<!--
  One instrument's loudness, mute and solo, with a live meter. The same controls
  sit in the instrument panel's Volume part, in the Mix view of the song rows, in
  the desktop row headers and in the mixer drawer (docs/redesign/10, A1, A2, A6, A7).
    size  row: one line (Mix view)  mini: small, under a row name  panel: roomy  strip: a mixer strip
-->
<script lang="ts">
  import { instrument } from '../../core/audio/instruments';
  import { trackById, trackName } from '../../core/song/actions';
  import LevelMeter from '../../kit/LevelMeter.svelte';
  import Slider from '../../kit/Slider.svelte';
  import { cmd } from '../../state/commands';
  import { playback } from '../../state/playback.svelte';
  import { songStore } from '../../state/song.svelte';
  import { levelText, MIX_MAX, MIX_MIN } from './levels';

  let { trackId, size = 'row' }: { trackId: string; size?: 'row' | 'mini' | 'panel' | 'strip' } = $props();

  const song = $derived(songStore.song);
  const track = $derived(trackById(song, trackId));
  const name = $derived(track ? trackName(song, track) : '');
  const ink = $derived(track ? instrument(track.type).ink : 'cobalt');
  const anySolo = $derived(song.tracks.some((t) => t.solo));
  let gesture = 0;
</script>

{#if track}
  <div class="mix {size}" class:quiet={track.mute || (anySolo && !track.solo)} data-mix-track={track.id}>
    <div class="stand">
    <div class="fader">
      <Slider
        label="{name} volume"
        compact
        value={track.vol}
        min={MIX_MIN}
        max={MIX_MAX}
        step={1}
        {ink}
        display={levelText(track.vol)}
        help="How loud {name} is compared with the other instruments. All the way left is silent."
        onstart={() => (gesture += 1)}
        oninput={(v) => cmd.setVolume(track.id, v, String(gesture))}
      />
    </div>
    {#if size !== 'mini'}<LevelMeter level={playback.levels[track.id] ?? 0} {ink} segments={size === 'strip' ? 12 : 8} vertical={size === 'strip'} />{/if}
    </div>
    <div class="ms">
      <button
        type="button"
        class:act={track.mute}
        aria-label="Mute {name}"
        aria-pressed={track.mute}
        data-help="Mute {name}: silences this instrument for the whole song until you press it again. (Muting one block is done on the block.)"
        data-help-title="Mute {name}"
        onclick={() => cmd.muteTrack(track.id)}
      >M</button>
      <button
        type="button"
        class:act={track.solo}
        aria-label="Solo {name}"
        aria-pressed={track.solo}
        data-help="Solo: plays only this instrument (and any others set to solo), so you can hear it on its own."
        data-help-title="Solo {name}"
        onclick={() => cmd.soloTrack(track.id)}
      >S</button>
    </div>
  </div>
{/if}

<style>
  .mix { display: flex; align-items: center; gap: var(--s-2); min-width: 0; width: 100%; }
  .fader { flex: 1; min-width: 0; }
  .stand { display: contents; }
  .ms { display: flex; gap: var(--s-1); flex: none; }
  .ms button {
    width: 32px;
    height: 32px;
    padding: 0;
    border: 1.5px solid var(--edge);
    border-radius: 8px;
    background: var(--card);
    color: var(--ink);
    font-size: var(--fs-help);
    font-weight: 700;
    box-shadow: var(--depth-ledge);
    touch-action: manipulation;
    transition: transform var(--t-press) var(--ease-settle), box-shadow var(--t-press) var(--ease-settle);
  }
  .ms button:active { transform: translateY(var(--ledge)); box-shadow: none; }
  .ms button.act { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  .quiet .fader { opacity: 0.55; }
  .mini { gap: var(--s-1); }
  .mini .ms button { width: 22px; height: 20px; border-radius: 5px; font-size: 10px; box-shadow: none; }
  .panel .ms button { width: var(--touch); height: var(--touch); font-size: var(--fs-body); }
  /* A mixer strip: the fader stands upright beside its meter, mute and solo under it. */
  .strip { flex-direction: column; align-items: center; gap: var(--s-2); width: auto; }
  .strip .fader { flex: none; width: 30px; height: 112px; position: relative; }
  .strip .fader > :global(*) { position: absolute; left: 50%; top: 50%; width: 112px; transform: translate(-50%, -50%) rotate(-90deg); }
  .strip .stand { display: flex; align-items: center; gap: 6px; }
  .strip .ms { gap: 5px; }
  .strip .ms button { width: 30px; height: 26px; border-radius: 6px; font-size: 11px; }
  @media (pointer: coarse) {
    .row .ms button { width: 40px; height: 40px; font-size: var(--fs-body); }
  }
</style>
