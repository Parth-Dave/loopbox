<!--
  FLOW-11: pick an instrument to add (design board, "Add an instrument").
  Each one arrives with a first loop already written.
-->
<script lang="ts">
  import { INSTRUMENTS, firstPresetName, presetGroups } from '../../core/audio/instruments';
  import { input } from '../../kit/input.svelte';
  import { panels } from '../../kit/panels.svelte';
  import { cmd } from '../../state/commands';
  import { songStore } from '../../state/song.svelte';

  const ABOUT: Record<string, string> = {
    drums: 'Kick, snare, clap and hats: the beat',
    bass: 'Low notes that follow the chords',
    lead: 'The melody that sits on top',
    pad: 'Harmony that sits behind the melody',
    piano: 'Struck keys for chords and melodies',
    guitar: 'Plucked strings, strums and muted notes',
  };
  const list = Object.values(INSTRUMENTS);
  /** A good next step: the first kind of instrument the song does not have yet. */
  const next = $derived(list.find((d) => !songStore.song.tracks.some((t) => t.type === d.id))?.id);

  /** Adds the instrument, on one of its sounds when a sound chip was pressed (docs/redesign/12). */
  function add(type: string, sound?: string): void {
    panels.close();
    cmd.addInstrument(type, sound);
  }
</script>

<div class="list" class:two={input.layout === 'desktop'}>
  {#each list as def (def.id)}
    {@const groups = presetGroups(def)}
    <div class="pick" style:--c="var(--t-{def.ink})">
      <button
        type="button"
        class="main"
        data-add={def.id}
        data-help="Adds {def.label} with its first sound, {firstPresetName(def)}, and a first loop already written."
        data-help-title={def.label}
        onclick={() => add(def.id)}
      >
        <span class="ic"></span>
        <span class="txt">
          <b>{def.label}{#if def.id === next}<span class="tag">Next step</span>{/if}</b>
          <small>{ABOUT[def.id] ?? 'Another instrument'}</small>
        </span>
      </button>
      {#snippet sound(name: string)}
          <button
            type="button"
            class="snd"
            data-add-sound="{def.id}/{name}"
            data-help="Adds {def.label} starting with its ready-made sound {name}. You can change the sound later in the instrument’s Sound tab."
            data-help-title="{def.label}: {name}"
            onclick={() => add(def.id, name)}
          >{name}</button>
      {/snippet}
      <span class="snds" role="group" aria-label="Start {def.label} as">
        {#each groups[0]?.names ?? [] as name (name)}
          {@render sound(name)}
        {/each}
        {#each songStore.song.mySounds[def.id] ?? [] as m (m.name)}
          <button
            type="button"
            class="snd mine"
            data-add-sound="{def.id}/{m.name}"
            data-help="A {def.label} sound you saved on this device. Adds {def.label} starting with it."
            data-help-title="{def.label}: {m.name}"
            onclick={() => add(def.id, m.name)}
          >{m.name}</button>
        {/each}
      </span>
      {#if groups.length > 1}
        <details class="style-sounds">
          <summary>Style sounds</summary>
          {#each groups.slice(1) as group (group.label)}
            <div class="snds"><span class="style-name">{group.label}</span>
              {#each group.names as name (name)}{@render sound(name)}{/each}
            </div>
          {/each}
        </details>
      {/if}
    </div>
  {/each}
</div>
{#if input.layout !== 'desktop'}
  <p class="note">Tap an instrument for its first sound, or tap a sound to start with that one. <b>Dashed</b> sounds are yours.</p>
{/if}

<style>
  .list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 260px;
  }
  .list.two {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .pick {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 9px;
    border: 1.5px solid var(--edge);
    border-radius: 12px;
    background: var(--paper);
    color: var(--ink);
  }
  .pick:hover { border-color: var(--ink); }
  .main {
    display: grid;
    grid-template-columns: 34px minmax(0, 1fr);
    gap: 10px;
    align-items: center;
    padding: 0;
    border: 0;
    border-radius: 9px;
    background: none;
    color: inherit;
    text-align: left;
    touch-action: manipulation;
  }
  .main:active { background: var(--cell); }
  .main:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  /* The sounds, under the name: ready-made ones, then the person's own (dashed). */
  .snds {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    padding: 2px 0 0 44px;
  }
  .style-sounds { padding-left: 44px; color: var(--mute); font-size: 11px; }
  .style-sounds summary { cursor: pointer; }
  .style-sounds .snds { padding-left: 0; align-items: center; }
  .style-name { min-width: 80px; }
  .snd {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 26px;
    padding: 3px 7px;
    border: 1.5px solid var(--edge);
    border-radius: 8px;
    background: var(--card);
    color: var(--ink);
    font-weight: 700;
    font-size: 11.5px;
    white-space: nowrap;
    touch-action: manipulation;
  }
  .snd:hover,
  .snd:focus-visible { background: var(--ink); color: var(--paper); border-color: var(--ink); outline: none; }
  .snd.mine { border-style: dashed; border-color: var(--c); }
  .snd.mine::before {
    content: '';
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--c);
  }
  .note { margin: 10px 0 0; font-size: 12px; color: var(--mute); line-height: 1.4; }
  .note b { color: var(--ink); }
  .ic {
    width: 34px;
    height: 34px;
    border-radius: 9px;
    background: var(--c);
  }
  .txt {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }
  b {
    display: flex;
    gap: 6px;
    align-items: center;
    font-size: 14px;
  }
  small { color: var(--mute); font-size: 12px; }
  .tag {
    font-family: var(--font-mono);
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    background: var(--hot);
    color: var(--deep);
    border-radius: 5px;
    padding: 1px 5px;
  }
</style>
