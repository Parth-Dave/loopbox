<!--
  More → Time signature: how many beats a bar has. A song's time signature is chosen when the
  song is started and never changed afterwards, so its notes are never moved. This panel shows the
  current one and starts a new song in another (the old song stays in My songs).
-->
<script lang="ts">
  import { COMMON_METERS, MAX_BEATS, METER_UNITS, meterLabel, meterOf, type Meter } from '../../core/song/meter';
  import Button from '../../kit/Button.svelte';
  import MeterPicker from '../../kit/MeterPicker.svelte';
  import { panels } from '../../kit/panels.svelte';
  import { cmd } from '../../state/commands';
  import { songStore } from '../../state/song.svelte';

  const NOTE: Record<number, string> = { 2: 'half note', 4: 'quarter note', 8: 'eighth note', 16: 'sixteenth note' };
  const current = $derived(meterOf(songStore.song));
  let pick = $state<Meter>({ ...meterOf(songStore.song) });

  const beatsWord = (n: number): string => `${n} beat${n === 1 ? '' : 's'}`;
</script>

<div class="panel">
  <p class="now"><b class="t-data" data-meter>{meterLabel(current)}</b> This song: {beatsWord(current.beats)} a bar, each one a {NOTE[current.unit]}.</p>
  <p class="t-mute hint">A song keeps its time signature, so its notes never move. To use another, start a new song in it.</p>

  <MeterPicker value={pick} common={COMMON_METERS} units={METER_UNITS} maxBeats={MAX_BEATS} onchange={(m) => (pick = m)} />

  <Button
    variant="primary"
    data-new-meter
    onclick={() => {
      panels.close();
      cmd.newSong(pick);
    }}
  >Start a new song in {meterLabel(pick)}</Button>
</div>

<style>
  .panel { display: flex; flex-direction: column; gap: 12px; min-width: min(320px, 82vw); max-width: 380px; }
  .now { font-size: 14px; display: flex; gap: 10px; align-items: baseline; }
  .now b { font-size: 22px; }
  .hint { font-size: 13px; }
</style>
