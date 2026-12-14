<!--
  Sound check: plays a short fixed phrase with every built-in sound, through the
  new audio code. Used to confirm by ear that sounds match the live app.
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { tone as Tone } from '../platform/tone';
  import { createGraph, mountTrack, wake, type AudioGraph, type MountedTrack } from '../core/audio/engine';
  import { INSTRUMENTS, presetSound, type InstrumentDef } from '../core/audio/instruments';
  import Button from '../kit/Button.svelte';
  import { PHRASE_SECONDS, phraseFor } from './phrase';

  const instruments = Object.values(INSTRUMENTS);

  let playing = $state<string | null>(null);
  let blocked = $state(false);

  let graph: AudioGraph | null = null;
  let current: MountedTrack | null = null;
  let timers: ReturnType<typeof setTimeout>[] = [];

  function stop(): void {
    timers.forEach(clearTimeout);
    timers = [];
    current?.dispose();
    current = null;
    playing = null;
  }

  async function play(def: InstrumentDef, name: string): Promise<void> {
    const id = `${def.id}/${name}`;
    if (playing === id) {
      stop();
      return;
    }
    if (!(await wake(Tone))) {
      blocked = true;
      return;
    }
    blocked = false;
    graph ??= createGraph(Tone);
    stop();
    const track = mountTrack(graph, def, presetSound(def, name));
    current = track;
    playing = id;
    const start = Tone.now() + 0.06;
    const gate = def.kind === 'notes' ? def.gate : undefined;
    for (const ev of phraseFor(def)) track.voice.play(ev.what, start + ev.at, gate);
    // The button lifts when the phrase ends; the sound is kept a little longer so its echo can fade.
    timers.push(setTimeout(() => { if (current === track) playing = null; }, PHRASE_SECONDS * 1000));
    timers.push(setTimeout(() => { if (current === track) stop(); }, (PHRASE_SECONDS + 3) * 1000));
  }

  onDestroy(() => {
    stop();
    graph?.dispose();
  });
</script>

<section class="check" aria-labelledby="check-title">
  <h2 id="check-title" class="t-slab">Sound check</h2>
  <p class="t-mute">Every built-in sound, played by the new audio code. Tap one to hear it.</p>

  {#if blocked}
    <p class="warn" role="alert">Your browser blocked sound. Tap a sound again.</p>
  {/if}

  <ul>
    {#each instruments as def (def.id)}
      <li>
        <span class="name"><i class="dot" style:background="var(--t-{def.ink})"></i>{def.label}</span>
        <span class="sounds">
          {#each Object.keys(def.presets) as name (name)}
            <Button pressed={playing === `${def.id}/${name}`} onclick={() => play(def, name)}>{name}</Button>
          {/each}
        </span>
      </li>
    {/each}
  </ul>
</section>

<style>
  .check {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  h2 {
    font-size: 22px;
  }
  ul {
    list-style: none;
    margin: 4px 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  li {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding: 12px;
    background: var(--card);
    border: 1.5px solid var(--edge);
    border-radius: var(--r-panel);
  }
  .name {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    width: 92px;
    font-weight: 700;
  }
  .dot {
    width: 16px;
    height: 16px;
    border-radius: 5px;
    flex: none;
  }
  .sounds {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .warn {
    background: var(--hot);
    color: var(--deep);
    border-radius: var(--r-block);
    padding: 8px 12px;
    font-weight: 700;
  }
</style>
