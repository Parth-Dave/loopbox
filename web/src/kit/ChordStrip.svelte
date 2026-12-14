<!--
  Kit chord strip: the song's chord over each beat of the steps on screen, lined up with a StepGrid
  below it (same label width, columns and gap). With `onclick` it is a button that opens the chords.
-->
<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements';

  interface Props extends HTMLAttributes<HTMLElement> {
    /** One entry per beat on screen: the chord's name and how many steps it covers. */
    beats: { name: string; span: number }[];
    labelWidth: number;
    cols: number;
    gap: string;
    onclick?: (e: MouseEvent & { currentTarget: HTMLElement }) => void;
  }
  let { beats, labelWidth, cols, gap, onclick, class: cls = '', ...rest }: Props = $props();
  const words = $derived(beats.map((b) => b.name).join(', '));
</script>

{#if onclick}
  <button type="button" class="strip {cls}" style:--lw="{labelWidth}px" style:--cols={cols} style:--gap={gap} aria-label="The song's chords: {words}. Change them." {...rest} {onclick}>
    <span></span>
    {#each beats as b, i (i)}<span style:grid-column="span {b.span}">{b.name}</span>{/each}
  </button>
{:else}
  <div class="strip {cls}" style:--lw="{labelWidth}px" style:--cols={cols} style:--gap={gap} {...rest} role="img" aria-label="The chords: {words}">
    <span></span>
    {#each beats as b, i (i)}<span style:grid-column="span {b.span}">{b.name}</span>{/each}
  </div>
{/if}

<style>
  .strip {
    display: grid;
    grid-template-columns: var(--lw) repeat(var(--cols), minmax(0, 1fr));
    gap: var(--gap);
    padding: 0;
    border: 0;
    background: transparent;
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--mute);
    text-align: left;
  }
  button.strip:hover { color: var(--ink); }
</style>
