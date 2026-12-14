<!-- More → Swing: delays every second step a little, for a looser feel. -->
<script lang="ts">
  import { setSwing } from '../../core/song/actions';
  import { meterOf, stepsPerQuarter } from '../../core/song/meter';
  import { MAX_SWING } from '../../core/song/types';
  import Slider from '../../kit/Slider.svelte';
  import { songStore } from '../../state/song.svelte';

  const merge = 'swing:' + Date.now();
  const song = $derived(songStore.song);
  // Swing moves every second eighth or sixteenth; a grid that splits the beat in three already rolls.
  const triplet = $derived(![2, 4, 8].includes(stepsPerQuarter(meterOf(song), song.stepsPerBar)));
</script>

<div class="panel">
  <Slider
    label="Swing"
    value={Math.round((song.swing / MAX_SWING) * 100)}
    min={0}
    max={100}
    lo="straight"
    hi="loose"
    display="{Math.round((song.swing / MAX_SWING) * 100)}%"
    oninput={(v) => songStore.apply((s) => setSwing(s, (v / 100) * MAX_SWING), { merge })}
  />
  {#if triplet}
    <p class="t-mute">Swing is not used while the grid is {song.stepsPerBar} steps a bar.</p>
  {/if}
</div>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: min(280px, 80vw);
  }
  p { font-size: 13px; max-width: 280px; }
</style>
