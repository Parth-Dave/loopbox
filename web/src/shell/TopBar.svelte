<!--
  The bar across the top (design board ".p-top" and ".d-top").
  Phone: wordmark, "?" and the song chip: its name over the tempo and key. Pressing it opens the song.
  Desktop (G4): wordmark and the song's name, then Play, the bar counter, tempo and key together,
  then Undo, Redo, What's this? and More. There are no tabs: each thing opens from itself (docs/redesign/10).
-->
<script lang="ts">
  import { KEYS, SCALES } from '../core/theory';
  import Button from '../kit/Button.svelte';
  import Chip from '../kit/Chip.svelte';
  import { panels } from '../kit/panels.svelte';
  import { cmd } from '../state/commands';
  import { playback } from '../state/playback.svelte';
  import { songStore } from '../state/song.svelte';
  import { ui } from '../state/ui.svelte';
  import Icon from '../kit/Icon.svelte';
  import { openKey, openSong, openTempo } from '../workspaces/song/open';
  import MoreMenu from './MoreMenu.svelte';
  import SharePanel from '../workspaces/library/SharePanel.svelte';
  import MidiPanel from '../workspaces/midi/MidiPanel.svelte';
  import { midiStore } from '../state/midi.svelte';
  import SongsPanel from '../workspaces/library/SongsPanel.svelte';
  import Transport from './Transport.svelte';
  import Roll from '../kit/Roll.svelte';
  import Beats from '../kit/Beats.svelte';
  import { beatsOf } from '../core/song/actions';
  import UndoButton from './UndoButton.svelte';
  import SavedMark from './SavedMark.svelte';
  import { inApp } from '../kit/route.svelte';

  let { layout }: { layout: 'phone' | 'desktop' } = $props();
  const song = $derived(songStore.song);
  let more = $state<HTMLButtonElement | null>(null);
  let shareBtn = $state<HTMLButtonElement | null>(null);

  const SHORT: Record<string, string> = { minor: 'min', major: 'maj', penta: 'penta', dorian: 'dor' };
  const two = (n: number): string => (n < 10 ? '0' : '') + n;
  const bar = $derived(playback.playing ? playback.bar + 1 : 1);
  const title = $derived(song.title?.trim() || 'Untitled song');
  const SONG_HELP = 'Your song. Press it for My songs, and for everything about the whole song: its name, tempo, key, chords, swing, overall volume and song effects.';

  const TEMPO_HELP = 'How fast the song plays, in beats per minute (BPM). Around 90 feels relaxed; around 125 is dance music.';
  const KEY_HELP = 'The set of notes the whole song uses. Every instrument follows it, so the song stays in tune when you change it.';
</script>

<header class="bar {layout}">
  <a
    class="wm t-slab"
    href="/"
    use:inApp
    aria-label="Loopbox home"
    data-home-link
    data-help="Goes to the Loopbox home page, with the Studio and Learn. Your song stays saved."
    data-help-title="Home"
  >{#if layout === 'phone'}<span class="back"><Icon name="left" size={11} /></span>{/if}LOOPBOX</a>
  {#if layout === 'desktop'}
    <button
      type="button"
      class="title"
      class:on={ui.focus.kind === 'song'}
      aria-label="Song: {title}. Open the song"
      data-song-title
      data-help={SONG_HELP}
      data-help-title="Song"
      onclick={(e) => {
        openSong();
        panels.toggle({ id: 'songs', title: 'My songs', component: SongsPanel, props: { popover: true }, anchor: e.currentTarget, size: 'panel' });
      }}
    ><span class="tname">{title}</span><Icon name="down" size={11} /><SavedMark /></button>
    <span class="gap"></span>
    <span class="cluster">
    <Transport layout="desktop" />
    <span
      class="count"
      data-counter
      aria-label="Bar {bar} of {song.length}"
      data-help="Which bar is playing, and how many bars the song has. After the last bar the song loops back to the first."
      data-help-title="Bar counter"
    >Bar {two(bar)} /&nbsp;<Roll value={two(song.length)} />&nbsp;<Beats count={beatsOf(song)} on={playback.beat} /></span>
    <Chip aria-label="Tempo: {song.bpm} beats a minute" data-open="tempo" data-readout="tempo" data-help={TEMPO_HELP} data-help-title="Tempo" onclick={(e) => openTempo(e.currentTarget)}>
      <Roll value={song.bpm} /> BPM
    </Chip>
    <Chip aria-label="Key: {KEYS[song.key]} {SCALES[song.scale].label}" data-open="key" data-readout="key" data-help={KEY_HELP} data-help-title="Key" onclick={(e) => openKey(e.currentTarget)}>
      {KEYS[song.key]} {SCALES[song.scale].label}
    </Chip>
    </span>
    <span class="gap"></span>
    <UndoButton quiet />
    <span class="wide"><Button variant="quiet" disabled={!songStore.canRedo} title="Ctrl+Shift+Z" data-redo onclick={() => cmd.redo()}>Redo</Button></span>
    <Button variant="quiet" pressed={ui.explain} aria-label="What’s this? Explain the controls" data-open="explain" data-explain-ui onclick={() => ui.setExplain(!ui.explain)}>
      <span class="long">What’s this?</span><span class="short" aria-hidden="true">?</span>
    </Button>
    {#if midiStore.phoneStatus === 'open'}
      <Chip data-phone-pill aria-label="Phone controller connected. Open MIDI and phone panel" onclick={() => panels.push({ id: 'midi', title: 'MIDI & phone', component: MidiPanel, props: {} })}>● Phone</Chip>
    {/if}
    <Button
      bind:el={shareBtn}
      data-open="share"
      data-help="Send this song as a link, a code or a file. Nothing is uploaded: the song is in the link."
      data-help-title="Share"
      onclick={() => panels.toggle({ id: 'share', title: 'Share', component: SharePanel, anchor: shareBtn, size: 'panel' })}
    ><Icon name="share" />Share</Button>
    <Button
      bind:el={more}
      data-open="more"
      data-help="Night paper, the starter hints, Learn, and starting a new song."
      data-help-title="More"
      onclick={() => panels.toggle({ id: 'more', title: 'More', component: MoreMenu, anchor: more, size: 'menu' })}
    >More</Button>
  {:else}
    <span class="gap"></span>
    <button
      type="button"
      class="ask"
      class:on={ui.explain}
      aria-label="What is this? Explain the controls"
      aria-pressed={ui.explain}
      data-open="explain"
      data-explain-ui
      onclick={() => ui.setExplain(!ui.explain)}
    >?</button>
    <button
      type="button"
      class="songchip"
      aria-label="Song: {title}, {song.bpm} beats a minute, {KEYS[song.key]} {SCALES[song.scale].label}. Open the song"
      data-open="song"
      data-song-title
      data-help={SONG_HELP}
      data-help-title="Song"
      onclick={() => openSong()}
    >
      <b><span class="tname">{title}</span><SavedMark /></b>
      <small><span data-readout="tempo"><Roll value={song.bpm} /> BPM</span> · <span data-readout="key">{KEYS[song.key]} {SHORT[song.scale] ?? song.scale}</span></small>
    </button>
  {/if}
</header>

<style>
  .bar {
    flex: none;
    display: flex;
    align-items: center;
  }
  .bar.phone {
    gap: 8px;
    padding: max(14px, env(safe-area-inset-top, 0px)) 14px 0;
  }
  .bar.desktop {
    gap: 12px;
    padding: 16px 18px 14px;
  }
  .wm {
    font-size: 21px;
    letter-spacing: 0.02em;
    text-shadow: 2px 2px 0 var(--hot);
    color: var(--ink);
    text-decoration: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    /* A 44 px target without making the bar taller (H4). */
    padding: 11px 0;
    margin: -11px 0;
  }
  /* On a phone, a small back mark shows the logo is the way home. */
  .wm .back {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 1.5px solid var(--edge);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    text-shadow: none;
  }
  .desktop .wm { margin-right: 8px; }
  .gap { flex: 1; min-width: 0; }

  /* Desktop: the bar counter looks like the chips beside it, but is only a readout. */
  .count {
    display: inline-flex;
    align-items: center;
    min-height: 26px;
    padding: 3px 8px;
    border: 1.5px solid var(--ink);
    border-radius: var(--r-block);
    font-family: var(--font-mono);
    font-size: 11.5px;
    font-weight: 700;
    text-transform: uppercase;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .short { display: none; }
  @media (max-width: 1099px) {
    .wide { display: none; }
  }
  /* The narrowest desktop window: tighten up so nothing runs off the right edge. */
  @media (max-width: 1019px) {
    .bar.desktop { gap: 8px; }
    .desktop .wm { margin-right: 2px; }
    .long { display: none; }
    .short { display: inline; padding: 0 3px; }
  }
  /* A phone on its side has very little height: a slimmer bar. */
  @media (max-height: 520px) and (orientation: landscape) {
    .bar.phone { padding-top: max(8px, env(safe-area-inset-top, 0px)); }
  }

  /* Desktop: the song's name by the wordmark opens the song (A3). */
  .title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    max-width: 260px;
    padding: 6px 8px;
    border: 0;
    border-radius: 9px;
    background: transparent;
    color: var(--ink);
    font: 700 15px var(--font-ui);
    white-space: nowrap;
  }
  .title:hover { background: color-mix(in srgb, var(--ink) 7%, transparent); }
  .title.on { background: var(--ink); color: var(--paper); }
  .tname { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  /* Play, where the song is and how it is set, kept together in the middle. */
  .cluster {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 5px 8px 5px 5px;
    border: 1.5px solid var(--edge);
    border-radius: 14px;
    background: var(--card);
  }

  /* Phone: the song chip, its name over the tempo and key. */
  .songchip {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 1px;
    min-width: 0;
    max-width: 58vw;
    min-height: 40px;
    padding: 4px 9px 5px;
    border: 1.5px solid var(--ink);
    border-radius: 10px;
    background: transparent;
    color: var(--ink);
    text-align: left;
    touch-action: manipulation;
  }
  .songchip b { display: flex; align-items: center; gap: 5px; max-width: 100%; font-size: 13px; white-space: nowrap; }
  .songchip small { font: 700 9.5px var(--font-mono); letter-spacing: 0.06em; color: var(--mute); text-transform: uppercase; white-space: nowrap; }
  .songchip:active,
  .songchip:global([data-panel-open]) { background: var(--ink); color: var(--paper); }
  .songchip:active small,
  .songchip:global([data-panel-open]) small { color: var(--paper); opacity: 0.75; }
  .ask {
    width: 34px;
    height: 34px;
    border: 1.5px solid var(--edge);
    border-radius: 50%;
    background: transparent;
    color: var(--mute);
    font-weight: 700;
    font-size: 15px;
    touch-action: manipulation;
  }
  .ask.on { background: var(--hot); border-color: var(--hot); color: var(--deep); }
  /* Touch: the round "?" keeps its look but takes a 44 px press (H4). */
  @media (pointer: coarse) {
    .ask { position: relative; }
    .ask::after { content: ""; position: absolute; inset: -5px; }
    .songchip { min-height: var(--touch); }
  }
</style>
