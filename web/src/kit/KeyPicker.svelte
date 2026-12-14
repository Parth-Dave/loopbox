<!--
  Kit key picker: the twelve key chips and the scale switch, as the Studio's Key panel shows them.
  Values in, changes out: the Studio's panel and Learn's lessons each pass their own song's key.
    scales   the scale switch, shown when given
    guide    shown with its chip only when given ("Show notes that fit the chords")
-->
<script lang="ts" generics="S extends string">
  import Chip from './Chip.svelte';
  import Segmented from './Segmented.svelte';

  interface Props {
    /** Note names, C first. */
    keys: readonly string[];
    key: number;
    scales?: { value: S; label: string }[];
    scale?: S;
    about?: string;
    guide?: boolean;
    onkey: (key: number) => void;
    onscale?: (scale: S) => void;
    onguide?: (on: boolean) => void;
  }
  let { keys, key, scales, scale, about, guide, onkey, onscale, onguide }: Props = $props();
</script>

<div class="keypick">
  {#if about}<p class="t-mute">{about}</p>{/if}
  <div class="keys" role="radiogroup" aria-label="Key">
    {#each keys as k, i (k)}
      <Chip role="radio" aria-checked={key === i} keepCase pressed={key === i} data-key={i} onclick={() => onkey(i)}>{k}</Chip>
    {/each}
  </div>
  {#if scales && scale !== undefined && onscale}
    <Segmented label="Scale" options={scales} value={scale} onchange={(v) => onscale(v)} />
  {/if}
  {#if guide !== undefined && onguide}
    <Chip pressed={guide} onclick={() => onguide(!guide)}>Show notes that fit the chords</Chip>
  {/if}
</div>

<style>
  .keypick {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
    max-width: 340px;
  }
  p { font-size: 13px; }
  .keys {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 6px;
    width: 100%;
  }
  .keys :global(.chip) { justify-content: center; }
</style>
