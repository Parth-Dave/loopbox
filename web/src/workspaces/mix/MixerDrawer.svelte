<!--
  Desktop mixer drawer (docs/redesign/10, A7): along the bottom, one strip per
  instrument and one for the whole song, so every level can be seen and set at once
  while the song stays in view. X, or the Mixer button in the song's corner, opens and closes it.
-->
<script lang="ts">
  import { instrument } from '../../core/audio/instruments';
  import { trackName } from '../../core/song/actions';
  import Icon from '../../kit/Icon.svelte';
  import LevelMeter from '../../kit/LevelMeter.svelte';
  import Slider from '../../kit/Slider.svelte';
  import { cmd } from '../../state/commands';
  import { playback } from '../../state/playback.svelte';
  import { songStore } from '../../state/song.svelte';
  import { ui } from '../../state/ui.svelte';
  import { levelText, MIX_MAX, MIX_MIN } from './levels';
  import TrackMix from './TrackMix.svelte';
  import { fly } from 'svelte/transition';
  import { ms, settle, T } from '../../kit/motion';

  const song = $derived(songStore.song);
  const loudest = $derived(Math.max(0, ...Object.values(playback.levels)));
  let gesture = 0;
</script>

<section class="drawer" aria-label="Mixer" data-mixer transition:fly={{ y: 40, duration: ms(T.move), easing: settle }}>
  <div class="strips">
    {#each song.tracks as track (track.id)}
      {@const ink = instrument(track.type).ink}
      <div class="strp" style:--c="var(--t-{ink})">
        <span class="nm"><i class="sw" data-ink={ink}></i>{trackName(song, track)}</span>
        <TrackMix trackId={track.id} size="strip" />
      </div>
    {/each}
    <div class="strp song">
      <span class="nm">Whole song</span>
      <div class="vf">
        <span class="up">
          <Slider
            label="Whole song volume"
            compact
            value={song.master ?? 0}
            min={MIX_MIN}
            max={MIX_MAX}
            step={1}
            display={levelText(song.master ?? 0)}
            help="How loud the whole song is. If it sounds harsh or crackly, turn this down."
            onstart={() => (gesture += 1)}
            oninput={(v) => cmd.setMaster(v, String(gesture))}
          />
        </span>
        <LevelMeter level={loudest} segments={12} vertical />
      </div>
      <span class="t-data lv">{levelText(song.master ?? 0)}</span>
    </div>
  </div>
  <button
    type="button"
    class="close"
    aria-label="Close the mixer"
    data-help="Closes the mixer. X opens it again."
    data-help-title="Mixer"
    onclick={() => (ui.mixer = false)}
  >Mixer <Icon name="down" size={11} /></button>
</section>

<style>
  .drawer {
    flex: none;
    display: flex;
    align-items: flex-start;
    gap: var(--s-3);
    margin: 0 18px;
    padding: 10px 0 6px;
    border-top: 2px solid var(--ink);
  }
  .strips { flex: 1; min-width: 0; display: flex; gap: var(--s-3); overflow-x: auto; padding-bottom: 4px; scrollbar-width: thin; }
  .strp {
    flex: none;
    width: 96px;
    padding: 8px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 7px;
    border: 1.5px solid var(--edge);
    border-radius: 12px;
    background: var(--card);
  }
  .strp.song { margin-left: var(--s-2); border-color: var(--ink); }
  .nm {
    display: flex;
    align-items: center;
    gap: 5px;
    max-width: 100%;
    font-weight: 700;
    font-size: 12px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .vf { display: flex; align-items: center; gap: 6px; height: 112px; }
  .up { display: block; width: 30px; height: 112px; position: relative; }
  .up > :global(*) { position: absolute; left: 50%; top: 50%; width: 112px; transform: translate(-50%, -50%) rotate(-90deg); }
  .lv { font-size: 9.5px; color: var(--mute); }
  .close {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 6px 10px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--mute);
    font-weight: 700;
  }
  .close:hover { color: var(--ink); background: color-mix(in srgb, var(--ink) 7%, transparent); }
</style>
