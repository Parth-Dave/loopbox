<!--
  Sound check: plays a short fixed phrase with every built-in sound, through the
  Strudel audio code. Used to confirm by ear that sounds match the live app.
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { INSTRUMENTS, presetSound, type InstrumentDef } from '../core/audio/instruments';
  import { SONG_VERSION, type Song, type Track } from '../core/song/types';
  import { StrudelAudio } from '../platform/strudel/audio';
  import { prepare } from '../platform/strudel/library';
  import Button from '../kit/Button.svelte';
  import { PHRASE_SECONDS, phraseFor } from './phrase';

  const instruments = Object.values(INSTRUMENTS);
  const BPM = 120;

  let playing = $state<string | null>(null);
  let blocked = $state(false);

  let ctx: AudioContext | null = null;
  let audio: StrudelAudio | null = null;
  let timers: ReturnType<typeof setTimeout>[] = [];
  let run = 0;

  function stop(): void {
    run++;
    timers.forEach(clearTimeout);
    timers = [];
    audio?.stop();
    playing = null;
  }

  async function ensureAudio(): Promise<boolean> {
    try {
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'playback';
      if (!ctx || ctx.state === 'closed') {
        audio?.dispose();
        ctx = new AudioContext({ latencyHint: 'interactive' });
        audio = new StrudelAudio(ctx);
      }
      if (ctx.state !== 'running') await ctx.resume();
      return ctx.state === 'running';
    } catch {
      return false;
    }
  }

  function gateSeconds(gate: string, secondsPerBeat: number): number {
    const match = /^(\d+)/.exec(gate);
    const n = match ? Number(match[1]) : 8;
    return (4 / n) * secondsPerBeat;
  }

  async function play(def: InstrumentDef, name: string): Promise<void> {
    const id = `${def.id}/${name}`;
    if (playing === id) {
      stop();
      return;
    }
    stop();
    const request = run;
    if (!(await ensureAudio())) {
      if (request === run) blocked = true;
      return;
    }
    if (request !== run) return;
    blocked = false;
    playing = id;
    const track: Track = {
      id: `soundcheck-${def.id}`, type: def.id, soundName: name, from: name,
      sound: presetSound(def, name), vol: 0, mute: false, solo: false, blocks: [],
    };
    const song: Song = {
      v: SONG_VERSION, bpm: BPM, swing: 0, key: 9, scale: 'minor', prog: [0, 0, 0, 0], guide: false,
      stepsPerBar: 16, length: 1, tracks: [track], mySounds: {},
    };
    try {
      await prepare(song, ctx!);
      if (request !== run) return;
      const audioNow = audio;
      const ctxNow = ctx;
      if (!audioNow || !ctxNow) return;
      const secondsPerBeat = 60 / BPM;
      const secondsPerBar = secondsPerBeat * 4;
      const cps = 1 / secondsPerBar;
      const noteGate = def.kind === 'notes' ? gateSeconds(def.gate, secondsPerBeat) : secondsPerBeat / 2;
      const start = ctxNow.currentTime + 0.06;
      for (const ev of phraseFor(def)) {
        const timing = { secondsPerBeat, secondsPerBar, quarters: 4, bar: 0, beat: ev.at / secondsPerBeat, grid: 16, stepBeats: 0.25, exact: true };
        const value = typeof ev.what === 'string'
          ? { ...timing, s: 'loopbox_' + ev.what }
          : { ...timing, note: ev.what };
        audioNow.trigger(value, track, start + ev.at, noteGate, cps);
      }
      // The button lifts when the phrase ends; the sound is kept a little longer so its echo can fade.
      timers.push(setTimeout(() => { if (request === run) playing = null; }, PHRASE_SECONDS * 1000));
      timers.push(setTimeout(() => { if (request === run) stop(); }, (PHRASE_SECONDS + 3) * 1000));
    } catch {
      if (request === run) {
        stop();
        blocked = true;
      }
    }
  }

  onDestroy(() => {
    stop();
    audio?.dispose();
    audio = null;
    const closing = ctx;
    ctx = null;
    if (closing && closing.state !== 'closed') void closing.close();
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
