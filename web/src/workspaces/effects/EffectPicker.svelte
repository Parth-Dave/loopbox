<!--
  FLOW-26, "Add an effect" (design board): where it plays is chosen first, on the same "Plays on"
  ladder as the effect itself (docs/redesign/13), then an effect from the applicable groups.
  Picking one adds it and opens it. On desktop, from the notes, it sits in the side panel (`side`).
-->
<script lang="ts">
  import { allEffects, EFFECT_GROUPS } from '../../core/audio/effects/registry';
  import { instrument } from '../../core/audio/instruments';
  import { effectFits, effectsOn, placeWords, type FxTarget } from '../../core/song/effects';
  import { trackById } from '../../core/song/actions';
  import FxMark from '../../kit/FxMark.svelte';
  import Segmented from '../../kit/Segmented.svelte';
  import { cmd } from '../../state/commands';
  import { songStore } from '../../state/song.svelte';
  import Icon from '../../kit/Icon.svelte';
  import { leaveEffect, openEffect } from './open';
  import { placesFor, sameTarget } from './text';

  interface Props {
    target: FxTarget;
    /** The step in view, so "Step" can be offered. */
    step?: number;
    /** The bar of the block in view, for "Bar 12" when no step is. */
    bar?: number;
    /** Desktop: shown in the side panel in place of the notes, with "Back to the notes". */
    side?: boolean;
  }
  let { target, step = -1, bar = -1, side = false }: Props = $props();

  const song = $derived(songStore.song);
  const places = $derived(placesFor(song, target, step, bar));
  let chosen = $state(0);
  $effect.pre(() => {
    const i = places.findIndex((p) => sameTarget(p.target, target));
    chosen = Math.max(0, i);
  });
  const where = $derived(places[chosen]?.target ?? target);
  const trackId = $derived('trackId' in where ? where.trackId : null);
  const isDrums = $derived.by(() => {
    const t = trackId ? trackById(song, trackId) : undefined;
    return !!t && instrument(t.type).kind === 'drum';
  });
  const there = $derived(new Set(effectsOn(song, where).map((f) => f.type)));
  const groups = $derived(EFFECT_GROUPS.map((name) => ({
    name, items: allEffects().filter((e) => e.group === name && effectFits(song, where, e.id)),
  })).filter((group) => group.items.length));

  function pick(type: string): void {
    const id = cmd.addEffect(where, type);
    if (id) openEffect(id, { step, bar, replace: true });
  }
</script>

<div class="pick" data-effect-picker>
  {#if side}
    <div class="head">
      <button
        type="button"
        data-effect-back
        data-help="Back to the block's notes, without adding an effect."
        data-help-title="Back to the notes"
        onclick={leaveEffect}
      ><Icon name="left" size={12} />Add an effect</button>
    </div>
  {/if}
  <p class="where">On <b>{placeWords(song, where)}</b></p>
  {#if places.length > 1}
    <span class="t-sub">Plays on</span>
    <Segmented
      label="Plays on"
      grid
      options={places.map((p, i) => ({ value: i, label: p.label, sub: p.sub, hint: p.long }))}
      value={chosen}
      onchange={(i) => (chosen = i)}
      help="Which part of the song the effect covers: one step, a bar, the block, all of this instrument, one bar of every instrument, or the whole song. It can be changed later."
    />
  {/if}
  {#each groups as group (group.name)}
    <h3>{group.name}</h3>
    <div class="grid">
      {#each group.items as e (e.id)}
        {@const off = !!e.notesOnly && isDrums}
        <button
          type="button"
          class="tile"
          class:has={there.has(e.id)}
          data-effect={e.id}
          disabled={off}
          data-help="{e.help}{off ? ' Not for drums.' : ''}"
          data-help-title={e.label}
          aria-label="{e.label}: {e.blurb}{there.has(e.id) ? ' (already here: opens it)' : ''}"
          onclick={() => pick(e.id)}
        >
          <span class="ic"><FxMark type={e.id} mark={e} size={16} /></span>
          <span class="txt"><b>{e.label}</b><small>{off ? 'Not for drums' : there.has(e.id) ? 'Already here' : e.blurb}</small></span>
        </button>
      {/each}
    </div>
  {/each}
</div>

<style>
  .pick { display: flex; flex-direction: column; gap: 8px; min-width: 0; width: 100%; }
  h3 { margin: 4px 0 0; color: var(--mute); text-transform: uppercase; font: 700 10px var(--font-mono); letter-spacing: .04em; }
  .where { margin: 0; color: var(--mute); font-size: 12px; }
  .where b { color: var(--ink); }
  :global(.pop) .pick { width: 340px; max-width: 100%; }
  .head button { border: 0; background: transparent; color: var(--ink); font: inherit; font-weight: 700; font-size: 15px; display: inline-flex; align-items: center; gap: 4px; padding: 4px 0; cursor: pointer; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
  .tile {
    display: grid;
    grid-template-columns: 30px minmax(0, 1fr);
    gap: 8px;
    align-items: center;
    padding: 7px 8px;
    border: 1.5px solid var(--edge);
    border-radius: 11px;
    background: var(--paper);
    color: var(--ink);
    text-align: left;
    font: inherit;
    min-height: 44px;
    cursor: pointer;
  }
  .tile:hover { border-color: var(--ink); }
  .tile.has { border-color: var(--ink); }
  .tile:disabled { opacity: 0.45; cursor: default; }
  .tile:focus-visible { outline: 2px solid var(--ink); outline-offset: 1px; }
  .ic { width: 30px; height: 30px; border-radius: 8px; background: var(--ink); color: var(--paper); display: flex; align-items: center; justify-content: center; }
  .txt { min-width: 0; }
  .txt b { display: block; font-size: 12px; }
  .txt small { display: block; font-size: 10px; color: var(--mute); line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
