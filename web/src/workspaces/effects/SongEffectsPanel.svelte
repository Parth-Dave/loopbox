<!--
  "Song effects" as a panel, opened from the song pill in the grid's corner
  (docs/redesign/effect-marks-board.html). The same list as in Mix.
-->
<script lang="ts">
  import { songStore } from '../../state/song.svelte';
  import EffectChips from './EffectChips.svelte';

  const song = $derived(songStore.song);
</script>

<div class="songfx" data-song-effects>
  <p>Heard on every instrument, all through the song.</p>
  <EffectChips
    label="Song effects"
    withWhere={false}
    chips={(song.fx ?? []).map((use) => ({ use, target: { level: 'song' as const } }))}
    adds={[{ label: 'Effect', target: { level: 'song' } }]}
  />
</div>

<style>
  .songfx { display: flex; flex-direction: column; gap: 10px; }
  p { margin: 0; color: var(--mute); font-size: 13px; }
</style>
