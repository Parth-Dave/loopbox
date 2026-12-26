<!--
  Desktop layout: the top bar, the song on the left, and on the right a side panel that
  follows what you picked (docs/redesign/10, A5): the song when nothing is picked, an
  instrument when you press its name, a block's notes when you press a block. A trail
  says where you are. The mixer drawer (A7) opens along the bottom, and the line at the
  very bottom says what the thing under the pointer does, with the saved mark (G3, D7).
-->
<script lang="ts">
  import { noteHints, noteKeys } from '../state/note-keys.svelte';
  import { effect as effectDef } from '../core/audio/effects/registry';
  import { instrument } from '../core/audio/instruments';
  import { findEffect } from '../core/song/effects';
  import { trackById, trackName } from '../core/song/actions';
  import Icon from '../kit/Icon.svelte';
  import { currentSlot } from '../state/commands';
  import { songStore } from '../state/song.svelte';
  import { ui } from '../state/ui.svelte';
  import InstrumentPanel from '../workspaces/instrument/InstrumentPanel.svelte';
  import MixerDrawer from '../workspaces/mix/MixerDrawer.svelte';
  import NotesEditor from '../workspaces/song/NotesEditor.svelte';
  import ManyActions from '../workspaces/song/ManyActions.svelte';
  import SongPanel from '../workspaces/song/SongPanel.svelte';
  import EffectPanel from '../workspaces/effects/EffectPanel.svelte';
  import EffectPicker from '../workspaces/effects/EffectPicker.svelte';
  import SongWorkspace from '../workspaces/code/SongWorkspace.svelte';
  import Coach from './Coach.svelte';
  import SavedMark from './SavedMark.svelte';
  import SongBar from './SongBar.svelte';
  import TopBar from './TopBar.svelte';

  const song = $derived(songStore.song);
  const focus = $derived(ui.focus);
  const slot = $derived(focus.kind === 'block' ? currentSlot() : null);
  const focusTrack = $derived(
    focus.kind === 'track' ? trackById(song, focus.trackId) : slot ? slot.track : undefined,
  );
  const ink = $derived(focusTrack ? instrument(focusTrack.type).ink : null);
  const two = (n: number): string => (n < 10 ? '0' : '') + n;
  const where = $derived(
    slot ? `Bar ${two(slot.bar + 1)}${slot.block && slot.block.bars > 1 ? `–${two(slot.bar + slot.block.bars)}` : ''}` : '',
  );

  /** An effect shown in the side panel (docs/redesign/13, rule 7; 14, E6), and its name for the trail. */
  const side = $derived(focus.kind !== 'block' || slot ? ui.sideFx : null);
  /** The instrument an effect shown from the song belongs to, for the trail ("Song › Bass › Muffle"). */
  const sideTrack = $derived.by(() => {
    if (!side || side.kind !== 'effect' || focus.kind === 'block') return undefined;
    const at = findEffect(song, side.id);
    return at && 'trackId' in at.target ? trackById(song, at.target.trackId) : undefined;
  });
  const sideName = $derived.by(() => {
    if (!side) return '';
    if (side.kind === 'pick') return 'Add an effect';
    const at = findEffect(song, side.id);
    return (at && effectDef(at.use.type)?.label) || 'Effect';
  });

  /* ---------- the line at the bottom (G3) ---------- */
  const KEYS_LINE = 'Space play · R surprise me · M mute · D copy to next bar · V mix · Ctrl+K find anything · ? all keys';
  /** While an effect is open, its tab takes keys of its own (docs/redesign/14). */
  const FX_KEYS_LINE = 'Tab on the effect · ← → a bar · ↑ ↓ an instrument · D copy to the next bars · Alt as you let go: move';
  let said = $state<{ title: string; text: string } | null>(null);
  function hover(e: PointerEvent): void {
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-help]') : null;
    if (!el) {
      said = null;
      return;
    }
    const text = el.dataset.help ?? '';
    const first = text.match(/^.*?[.!?](\s|$)/)?.[0]?.trim() ?? text;
    said = { title: el.dataset.helpTitle ?? '', text: first };
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="shell" data-layout="desktop" onpointerover={hover} onpointerleave={() => (said = null)}>
  <TopBar layout="desktop" />
  <SongBar layout="desktop" />
  <div class="body" class:code-full={ui.codeShown}>
    <main><SongWorkspace /></main>
    {#if !ui.codeShown}
    <aside
      class="insp"
      class:inked={!!ink}
      style:--c={ink ? `var(--t-${ink})` : undefined}
      data-inspector
      data-focus={focus.kind}
      aria-label="Side panel"
    >
      <nav class="trail t-data" aria-label="Where you are" data-trail>
        {#if focus.kind === 'song' && !side}
          <b>Song</b>
        {/if}
        {#if focus.kind !== 'song' || side}
          <button type="button" onclick={() => ui.showSong()} data-help="Back to the whole song." data-help-title="Song">Song</button>
          <Icon name="right" size={9} />
          {#if focusTrack && focus.kind === 'block'}
            <button
              type="button"
              onclick={() => ui.showTrack(focusTrack.id)}
              data-help="Open this instrument: its sound, volume and effects."
              data-help-title={trackName(song, focusTrack)}
            >{trackName(song, focusTrack)}</button>
            <Icon name="right" size={9} />
            {#if side}
              <button
                type="button"
                onclick={() => (ui.sideFx = null)}
                data-help="Back to this block's notes."
                data-help-title={where}
              >{where}</button>
              <Icon name="right" size={9} />
              <b>{sideName}</b>
            {:else}
              <b>{where}</b>
            {/if}
          {:else if side}
            {#if sideTrack}
              <button
                type="button"
                onclick={() => ui.showTrack(sideTrack.id)}
                data-help="Open this instrument: its sound, volume and effects."
                data-help-title={trackName(song, sideTrack)}
              >{trackName(song, sideTrack)}</button>
              <Icon name="right" size={9} />
            {/if}
            <b>{sideName}</b>
          {:else if focus.kind === 'many'}
            <b>{ui.many.length} blocks</b>
          {:else if focusTrack}
            <b>{trackName(song, focusTrack)}</b>
          {/if}
        {/if}
      </nav>
      {#if side?.kind === 'effect' && focus.kind !== 'block'}
        {#key side.id}
          <EffectPanel id={side.id} step={side.step} bar={side.bar} side />
        {/key}
      {:else if side?.kind === 'pick' && focus.kind !== 'block'}
        <EffectPicker target={side.target} step={side.step} bar={side.bar} side />
      {:else if focus.kind === 'song'}
        <SongPanel />
      {:else if focus.kind === 'many'}
        <ManyActions />
      {:else if focus.kind === 'track'}
        {#key focus.trackId}
          <InstrumentPanel trackId={focus.trackId} part={focus.part} />
        {/key}
      {:else if side?.kind === 'effect'}
        {#key side.id}
          <EffectPanel id={side.id} step={side.step} bar={side.bar} side />
        {/key}
      {:else if side?.kind === 'pick'}
        <EffectPicker target={side.target} step={side.step} bar={side.bar} side />
      {:else}
        <NotesEditor />
        {#if slot}
          <button
            type="button"
            class="soundrow"
            data-sound-row
            data-help="This block plays with {trackName(song, slot.track)}'s sound. Press to open the instrument: its sound, volume and effects. The sound is the same in every bar."
            data-help-title="{trackName(song, slot.track)} sound"
            onclick={() => ui.showTrack(slot.track.id)}
          >
            <i class="sw" data-ink={instrument(slot.track.type).ink}></i>
            <span><b>{trackName(song, slot.track)} sound</b><small>{slot.track.soundName ?? 'Custom'}</small></span>
            <Icon name="right" size={12} />
          </button>
        {/if}
      {/if}
    </aside>
    {/if}
  </div>
  <Coach layout="desktop" />
  {#if ui.mixer}<MixerDrawer />{/if}
  <footer class="status t-data" data-status>
    <span class="say">{#if noteKeys.focus}{noteHints(noteKeys.focus.drums)}{:else if said}<b>{said.title}</b> {said.text}{:else}{ui.openFx && side ? FX_KEYS_LINE : KEYS_LINE}{/if}</span>
    <SavedMark words />
  </footer>
</div>

<style>
  .shell {
    position: relative;
    height: 100dvh;
    max-width: 1600px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .body.code-full { grid-template-columns: minmax(0, 1fr); }
  .body {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) clamp(376px, 28vw, 460px);
    gap: 18px;
    margin: 0 18px;
    padding-top: 14px;
    border-top: 2px solid var(--edge);
  }
  main {
    min-width: 0;
    min-height: 0;
    display: flex;
  }
  .insp {
    min-height: 0;
    overflow: auto;
    border-left: 1.5px solid var(--ink);
    padding: 0 4px 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    scrollbar-width: thin;
    scrollbar-color: var(--edge) transparent;
    transition: border-color var(--t-move) var(--ease-settle);
  }
  /* An instrument or its block: the panel's rule wears the instrument's colour. */
  .insp.inked { border-left-color: var(--c); border-left-width: 3px; }
  .trail {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: none;
    min-height: 22px;
    font-size: 10.5px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--mute);
  }
  .trail b { color: var(--ink); }
  .trail button {
    padding: 2px 4px;
    margin: 0 -4px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
  }
  .trail button:hover { color: var(--ink); background: color-mix(in srgb, var(--ink) 7%, transparent); }
  .soundrow {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    border: 1.5px solid var(--edge);
    border-radius: 12px;
    background: var(--card);
    color: var(--ink);
    text-align: left;
  }
  .soundrow:hover { border-color: var(--ink); }
  .soundrow span { flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .soundrow small { font: 10.5px var(--font-mono); color: var(--mute); }
  .status {
    flex: none;
    display: flex;
    align-items: center;
    gap: 14px;
    margin: 0 18px;
    padding: 8px 0 12px;
    border-top: 1px solid var(--edge);
    color: var(--mute);
    white-space: nowrap;
  }
  .say { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .say b { color: var(--ink); }
</style>
