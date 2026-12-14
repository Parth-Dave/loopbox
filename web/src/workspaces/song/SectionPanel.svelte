<!--
  C5: name a run of bars, from the bar menu or by holding a section's name. A name is only
  a label over the bars; press it on the timeline to loop that part of the song.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { MAX_SECTION_NAME, SECTION_NAMES, sectionAt } from '../../core/song/sections';
  import Button from '../../kit/Button.svelte';
  import Chip from '../../kit/Chip.svelte';
  import { panels } from '../../kit/panels.svelte';
  import { cmd } from '../../state/commands';
  import { playback } from '../../state/playback.svelte';
  import { songStore } from '../../state/song.svelte';

  let { bar }: { bar: number } = $props();
  // The panel starts from the bar it was opened on; it does not follow later changes to it.
  const at = untrack(() => bar);

  const song = $derived(songStore.song);
  const existing = sectionAt(songStore.song, at);
  const start = existing ? existing.start : at;
  const loop = playback.loop;
  let name = $state(existing?.name ?? '');
  // A new section covers the looped bars when the loop starts here, else four bars.
  let bars = $state(existing?.bars ?? (loop && loop.start === at ? loop.bars : Math.min(4, songStore.song.length - at)));
  const most = $derived(song.length - start);
  const two = (n: number): string => (n < 10 ? '0' : '') + n;

  function save(): void {
    if (!name.trim()) return;
    cmd.setSection(start, bars, name);
    panels.close('done');
  }
  function remove(): void {
    cmd.removeSection(start);
    panels.close('done');
  }
</script>

<form class="sec" data-section-panel onsubmit={(e) => { e.preventDefault(); save(); }}>
  <div class="names" role="group" aria-label="Common names">
    {#each SECTION_NAMES as n (n)}
      <Chip pressed={name === n} onclick={() => (name = n)}>{n}</Chip>
    {/each}
  </div>
  <label class="field">
    <span class="t-sub">Name</span>
    <input
      type="text"
      bind:value={name}
      maxlength={MAX_SECTION_NAME}
      placeholder="Intro, Verse, Drop…"
      aria-label="Section name"
      data-section-name
    />
  </label>
  <div class="len">
    <span class="t-sub">Bars {two(start + 1)}–{two(start + bars)}</span>
    <span class="step">
      <Button small aria-label="One bar fewer" disabled={bars <= 1} onclick={() => (bars = Math.max(1, bars - 1))}>−</Button>
      <b class="t-data" aria-live="polite">{bars} bar{bars === 1 ? '' : 's'}</b>
      <Button small aria-label="One bar more" disabled={bars >= most} onclick={() => (bars = Math.min(most, bars + 1))}>+</Button>
    </span>
  </div>
  <div class="acts">
    {#if existing}<Button variant="quiet" onclick={remove}>Remove name</Button>{/if}
    <Button variant="primary" type="submit" disabled={!name.trim()}>Save</Button>
  </div>
</form>

<style>
  .sec { display: flex; flex-direction: column; gap: 12px; min-width: 260px; }
  .names { display: flex; flex-wrap: wrap; gap: 6px; }
  .field { display: flex; flex-direction: column; gap: 5px; }
  input {
    min-height: 38px;
    padding: 6px 10px;
    border: 1.5px solid var(--edge);
    border-radius: var(--r-block);
    background: var(--card);
    color: var(--ink);
    font: 600 14px var(--font-ui);
  }
  input:focus-visible { outline: 2.5px solid var(--ink); outline-offset: 1px; }
  .len { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .step { display: inline-flex; align-items: center; gap: 8px; }
  .step b { min-width: 52px; text-align: center; font-size: 12px; }
  .acts { display: flex; justify-content: flex-end; gap: 8px; }
</style>
