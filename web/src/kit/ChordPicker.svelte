<!--
  Kit chord picker: the seven chords of a key, a box per beat and the progression ideas, as the
  Studio's Chords panel shows them. Pick a beat, then a chord; the next beat is picked after.
  Values in, changes out: the caller turns `onchord` and `onchords` into a change of its own song.
-->
<script lang="ts">
  import Chip from './Chip.svelte';

  interface ChordName {
    name: string;
    roman: string;
  }
  interface Props {
    /** The seven chords of the key, by scale degree. */
    chords: ChordName[];
    /** One degree per beat. */
    prog: number[];
    /** Progression ideas, already fitted to the beats in a bar. */
    ideas?: number[][];
    /** The key, for the words: "C major". */
    keyName: string;
    onchord: (beat: number, degree: number) => void;
    onchords: (prog: number[]) => void;
  }
  let { chords, prog, ideas = [], keyName, onchord, onchords }: Props = $props();

  const beats = $derived(prog.length);
  const countWord = $derived(['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][beats] ?? String(beats));
  let selected = $state<number | null>(null);
  const selectBeat = (beat: number): void => {
    selected = selected === beat ? null : beat;
  };
  const choose = (degree: number): void => {
    if (selected === null) return;
    onchord(selected, degree);
    selected = selected < beats - 1 ? selected + 1 : null;
  };
  const useIdea = (p: number[]): void => {
    onchords(p);
    selected = null;
  };
</script>

<div class="chordpick">
  <p class="hint">{keyName} gives you these seven chords. Pick a beat, then choose a chord.</p>
  <div class="choices" role="radiogroup" aria-label="Chords in {keyName}">
    {#each chords as chord, degree (degree)}
      <Chip keepCase pressed={selected !== null && prog[selected] === degree} data-degree={degree} onclick={() => choose(degree)}>
        <b>{chord.name}</b><small>{chord.roman}</small>
      </Chip>
    {/each}
  </div>
  <span class="label">{selected === null ? `Your ${countWord} chord${beats === 1 ? '' : 's'}, one per beat: tap a beat to change it` : `Beat ${selected + 1} selected: choose a chord above`}</span>
  <div class="beats" role="list" aria-label="Your chords, one per beat" style:--cols={Math.min(beats, 4)}>
    {#each prog as degree, beat (beat)}
      {@const chord = chords[degree]!}
      <button type="button" class:selected={selected === beat} data-beat={beat} aria-label="Beat {beat + 1}: {chord.name}" aria-pressed={selected === beat} onclick={() => selectBeat(beat)}>
        <b>{chord.name}</b><small>Beat {beat + 1}</small>
      </button>
    {/each}
  </div>
  {#if ideas.length}
    <div class="ideas">
      <span class="label">Try a progression</span>
      <div class="idea-row">
        {#each ideas as idea, i (i)}
          <Chip keepCase pressed={idea.join() === prog.join()} onclick={() => useIdea(idea)}>{idea.map((d) => chords[d]!.roman).join(' · ')}</Chip>
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .chordpick { display: flex; flex-direction: column; gap: 12px; min-width: min(340px, 82vw); }
  .hint, .label { font-size: 13px; }
  .label { color: var(--mute); }
  .choices { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  .choices :global(.chip) { justify-content: center; min-height: 40px; flex-direction: column; gap: 1px; }
  .choices small, .beats small { font: 10px var(--font-mono); color: var(--mute); }
  .beats { display: grid; grid-template-columns: repeat(var(--cols, 4), minmax(0, 1fr)); gap: 6px; }
  .beats button { display: flex; flex-direction: column; align-items: center; gap: 2px; min-height: 54px; padding: 8px 4px; border: 1.5px solid var(--edge); border-radius: var(--r-block); background: var(--cell); color: var(--ink); }
  .beats button:hover, .beats button.selected { border-color: var(--ink); background: var(--beat); }
  .ideas { display: flex; flex-direction: column; gap: 6px; }
  .idea-row { display: flex; flex-wrap: wrap; gap: 6px; }
</style>
