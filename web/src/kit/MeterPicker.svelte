<!--
  Kit time-signature picker: the common choices, beats in a bar, and which note is one beat, as the
  Studio's Time signature panel shows them. Values in, changes out.
-->
<script lang="ts">
  import Chip from './Chip.svelte';
  import IconButton from './IconButton.svelte';
  import Segmented from './Segmented.svelte';

  interface Meter {
    beats: number;
    unit: number;
  }
  interface Props {
    value: Meter;
    common: readonly Meter[];
    units: readonly number[];
    maxBeats: number;
    onchange: (m: Meter) => void;
  }
  let { value, common, units, maxBeats, onchange }: Props = $props();

  const NOTE: Record<number, string> = { 2: 'half note', 4: 'quarter note', 8: 'eighth note', 16: 'sixteenth note' };
  const label = (m: Meter): string => `${m.beats}/${m.unit}`;
  const setBeats = (n: number): void => onchange({ ...value, beats: Math.max(1, Math.min(maxBeats, n)) });
</script>

<div class="meterpick">
  <div class="chips" role="radiogroup" aria-label="Common time signatures">
    {#each common as m (label(m))}
      <Chip pressed={m.beats === value.beats && m.unit === value.unit} data-meter-choice={label(m)} onclick={() => onchange({ ...m })}>{label(m)}</Chip>
    {/each}
  </div>

  <div class="custom">
    <div class="field">
      <span class="t-sub">Beats in a bar</span>
      <div class="stepper">
        <IconButton icon="minus" label="Fewer beats" disabled={value.beats <= 1} onclick={() => setBeats(value.beats - 1)} />
        <span class="t-data count" data-beats>{value.beats}</span>
        <IconButton icon="plus" label="More beats" disabled={value.beats >= maxBeats} onclick={() => setBeats(value.beats + 1)} />
      </div>
    </div>
    <div class="field">
      <span class="t-sub">One beat is a</span>
      <Segmented
        label="One beat is a"
        options={units.map((u) => ({ value: u, label: String(u), hint: NOTE[u] }))}
        value={value.unit}
        onchange={(u) => onchange({ ...value, unit: u })}
        help="The bottom number: 4 means each beat is a quarter note, 8 an eighth note. Tempo always counts quarter notes."
      />
    </div>
  </div>
</div>

<style>
  .meterpick { display: flex; flex-direction: column; gap: 12px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .custom { display: flex; flex-wrap: wrap; gap: 14px 20px; }
  .field { display: flex; flex-direction: column; gap: 6px; }
  .stepper { display: flex; align-items: center; gap: 8px; }
  .count { min-width: 2ch; text-align: center; font-size: 16px; }
</style>
