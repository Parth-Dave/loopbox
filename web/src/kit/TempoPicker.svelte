<!-- Kit tempo picker: the Studio's Tempo slider and its four presets. Values in, changes out. -->
<script lang="ts">
  import Chip from './Chip.svelte';
  import Slider from './Slider.svelte';

  interface Props {
    bpm: number;
    min: number;
    max: number;
    onchange: (bpm: number) => void;
  }
  let { bpm, min, max, onchange }: Props = $props();

  const PRESETS = [
    { label: 'Chill', bpm: 85 },
    { label: 'Steady', bpm: 105 },
    { label: 'Dance', bpm: 124 },
    { label: 'Rush', bpm: 150 },
  ];
</script>

<div class="tempopick">
  <Slider label="Tempo" value={bpm} {min} {max} lo="slow" hi="fast" display="{bpm} BPM" oninput={onchange} />
  <div class="presets">
    {#each PRESETS as p (p.label)}
      <Chip pressed={bpm === p.bpm} onclick={() => onchange(p.bpm)}>{p.label} {p.bpm}</Chip>
    {/each}
  </div>
</div>

<style>
  .tempopick {
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-width: min(300px, 80vw);
  }
  .presets {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
</style>
