<script lang="ts">
  import { onDestroy } from 'svelte';
  import { instrument } from '../../core/audio/instruments';
  import { createSession, type Session } from '../../core/session';
  import type { Meter } from '../../core/song/meter';
  import { STYLES, styleOf, type StyleStarter } from '../../core/song/style-catalog';
  import { startFromStyle } from '../../core/song/styles';
  import { MAX_SWING } from '../../core/song/types';
  import { chordAt, KEYS, SCALES } from '../../core/theory';
  import Button from '../../kit/Button.svelte';
  import Icon from '../../kit/Icon.svelte';
  import { input } from '../../kit/input.svelte';
  import { panels } from '../../kit/panels.svelte';
  import { route } from '../../kit/route.svelte';
  import { cmd } from '../../state/commands';
  import { playback } from '../../state/playback.svelte';
  import { songStore } from '../../state/song.svelte';

  let { mode = 'new', meter, home = false }: { mode?: 'new' | 'change'; meter?: Meter; home?: boolean } = $props();
  const songs = STYLES.map((style) => ({ style, song: startFromStyle(style) }));
  const onPhone = $derived(input.layout === 'phone');
  let chosen = $state<string | undefined>(undefined);
  let initial = false;
  $effect.pre(() => {
    if (initial) return;
    initial = true;
    chosen = mode === 'change' ? songStore.song.style : STYLES[0]!.id;
  });
  const current = $derived(styleOf(chosen));
  const noStyle = $derived(mode === 'new' ? 'Empty song' : 'No style');
  const noStyleHelp = $derived(mode === 'new' ? 'One bar of drums, nothing else' : 'Use the usual Studio ideas');
  const keyOf = (style: StyleStarter): string => KEYS[style.key] + ' ' + SCALES[style.scale].label.toLowerCase();

  let playing = $state<string | null>(null);
  let audioError = $state(false);
  let session: Session | null = null;
  let releasePreview: (() => void) | undefined;
  let request = 0;

  function stopPreview(): void {
    request++;
    playing = null;
    releasePreview?.();
    releasePreview = undefined;
    session?.close();
    session = null;
  }
  onDestroy(stopPreview);

  async function preview(style: StyleStarter): Promise<void> {
    const was = playing === style.id;
    stopPreview();
    if (was) return;
    chosen = style.id;
    if (songStore.session.soundHeld) { audioError = true; return; }
    playback.stop();
    releasePreview = playback.takePreview(stopPreview);
    audioError = false;
    playing = style.id;
    const wanted = request;
    try {
      const { engine } = await import('../../platform/strudel/engine');
      if (wanted !== request) return;
      const song = songs.find((entry) => entry.style.id === style.id)!.song;
      session = createSession({ song, engine });
      const s = session;
      const section = song.sections![style.preview]!;
      const from = style.id === 'edm' ? Math.max(0, section.start - 2) : section.start;
      s.onState((on) => { if (!on && request === wanted) stopPreview(); });
      const ok = await s.play(from, { through: Math.min(song.length - 1, from + 3) });
      if (wanted !== request || ok) return;
    } catch {
      if (wanted !== request) return;
    }
    stopPreview();
    audioError = true;
  }

  function choose(id?: string): void {
    if (playing && playing !== id) stopPreview();
    chosen = id;
  }

  function accept(style: StyleStarter | undefined): void {
    const fromHome = home;
    const emptyMeter = meter;
    stopPreview();
    if (mode === 'change') {
      cmd.style(style?.id);
      panels.back();
      return;
    }
    panels.close();
    cmd.newSong(emptyMeter, style);
    if (fromHome) route.go('/studio');
  }
</script>

<div class="styles" class:phone={onPhone} data-styles={mode}>
  <div class="choices">
    <button type="button" class="empty" data-style-empty onclick={() => mode === 'new' ? accept(undefined) : choose(undefined)} aria-pressed={!current}>
      <span class="plus"><Icon name="plus" size={20} /></span>
      <span><b>{noStyle}</b><small>{noStyleHelp}</small></span>
    </button>
    <h3>{mode === 'new' ? 'Start from a style' : 'Style for new ideas'}</h3>
    <div class="cards">
      {#each songs as { style, song } (style.id)}
        <div class="card" class:selected={chosen === style.id}>
          <button type="button" class="choice" data-style-pick={style.id} aria-pressed={chosen === style.id} onclick={() => choose(style.id)}>
            <b>{style.name}</b>
            <div class="arrangement" aria-hidden="true" style:--bars={song.length}>
              {#each song.tracks as track, row (track.id)}
                {#each track.blocks as block (block.id)}
                  <i style:grid-row={row + 1} style:grid-column={(block.start + 1) + ' / span ' + block.bars} style:--c="var(--t-{instrument(track.type).ink})"></i>
                {/each}
              {/each}
            </div>
            <small>{style.bpm} BPM · {keyOf(style)}</small>
          </button>
          <button type="button" class="hear" data-style-preview={style.id} aria-label={(playing === style.id ? 'Stop ' : 'Preview ') + style.name} onclick={() => void preview(style)}>
            <Icon name={playing === style.id ? 'stop' : 'play'} size={13} />
          </button>
        </div>
      {/each}
    </div>
  </div>
  <div class="detail">
    {#if current}
      <b class="name">{current.name}</b>
      <p>{current.about}</p>
      {#if mode === 'new'}
        <h3>Song</h3>
        <dl>
          <dt>Tempo</dt><dd>{current.bpm} BPM{current.swing ? `, ${Math.round((current.swing / MAX_SWING) * 100)}% swing` : ''}</dd>
          <dt>Key</dt><dd>{keyOf(current)}</dd>
          <dt>Chords</dt><dd>{current.progression.map((d) => chordAt(d, current.key, current.scale).name).join(' ')}</dd>
          <dt>Sections</dt><dd>{current.sections.map(([name, bars]) => name + ' ' + bars).join(' · ')}</dd>
          <dt>Effects</dt><dd>{current.effects}</dd>
        </dl>
        <h3>Instruments</h3>
        <ul>{#each current.parts as part (part.instrument)}<li><b>{instrument(part.instrument).label}</b><span>{part.sound}</span></li>{/each}</ul>
      {/if}
    {:else if mode === 'change'}
      <b class="name">No style</b>
    {/if}
    {#if mode === 'change'}<p>Sets the feel for Surprise me and Mutate.</p>{/if}
    {#if audioError}<p role="status">Audio preview could not start.</p>{/if}
    <Button variant="primary" data-style-start onclick={() => accept(current)}>
      {mode === 'change' ? (current ? 'Use ' + current.name : 'Remove style') : current ? 'Start with ' + current.name : 'Start empty song'}
    </Button>
  </div>
</div>

<style>
  .styles { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(180px, 1fr); gap: 16px; width: min(600px, calc(100vw - 50px)); }
  .styles.phone { width: 100%; grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .choices, .detail { display: flex; flex-direction: column; gap: 9px; min-width: 0; }
  .cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
  .phone .cards { grid-template-columns: 1fr; }
  .card, .empty { border: 1.5px solid var(--edge); border-radius: 10px; background: var(--paper); }
  .card { position: relative; min-width: 0; }
  .card.selected { border-color: var(--ink); }
  .choice, .empty {
    display: grid;
    gap: 4px;
    width: 100%;
    padding: 7px 8px;
    text-align: left;
    color: var(--ink);
    font: inherit;
    cursor: pointer;
  }
  .choice { border: 0; background: transparent; border-radius: inherit; gap: 8px; padding: 10px; }
  .choice b { padding-right: 29px; line-height: 1.1; font-size: 13px; }
  .choice small, .empty small { display: block; color: var(--mute); font: 10px var(--font-mono); }
  .empty { grid-template-columns: 42px 1fr; align-items: center; gap: 9px; background: var(--card); border-style: dashed; }
  .empty b { display: block; font-size: 13px; }
  .plus { display: grid; place-items: center; height: 33px; border: 1px dashed var(--edge); border-radius: 7px; }
  .arrangement { display: grid; grid-template-columns: repeat(var(--bars), minmax(0, 1fr)); grid-auto-rows: 6px; align-content: center; row-gap: 3px; padding: 3px 7px; min-height: 48px; background: var(--card); border: 1px solid var(--edge); border-radius: 8px; }
  .arrangement i { background: var(--c); border-radius: 2px; margin-right: 1px; }
  .hear { position: absolute; top: 5px; right: 7px; display: grid; place-items: center; width: 28px; height: 28px; border: 1.5px solid var(--edge); border-radius: 50%; background: var(--card); color: var(--ink); cursor: pointer; }
  .hear:hover { border-color: var(--ink); }
  .phone .choice { grid-template-columns: 58px minmax(0, 1fr); grid-template-rows: auto auto; align-items: center; column-gap: 8px; padding-right: 46px; }
  .phone .choice b { padding: 0; align-self: end; }
  .phone .choice small { grid-column: 2; }
  .phone .arrangement { grid-row: 1 / span 2; grid-column: 1; min-height: 35px; grid-auto-rows: 4px; row-gap: 2px; }
  .phone .hear { top: 50%; transform: translateY(-50%); height: 35px; width: 35px; }
  .detail { border-left: 1px solid var(--edge); padding-left: 14px; }
  .phone .detail { border-left: 0; padding-left: 0; border-top: 1px solid var(--edge); padding-top: 9px; }
  .detail p { color: var(--mute); font-size: 12px; margin: 0; }
  h3 { color: var(--mute); font: 700 10px var(--font-mono); margin: 0; text-transform: uppercase; }
  dl { display: grid; grid-template-columns: minmax(54px, auto) 1fr; gap: 4px 8px; font-size: 11px; margin: 0; }
  dt { color: var(--mute); }
  dd { margin: 0; }
  ul { display: grid; gap: 4px; padding: 0; margin: 0; list-style: none; font-size: 11px; }
  li { display: flex; justify-content: space-between; gap: 10px; border-bottom: 1px solid var(--edge); padding-block: 3px; }
  .detail :global(.btn) { align-self: stretch; }
  /* On a phone the details sit under the list, so the button stays in reach at the foot of the sheet. */
  .phone .detail :global(.btn) { position: sticky; bottom: 8px; z-index: 1; box-shadow: 0 0 0 8px var(--paper); }
  .choice:focus-visible, .hear:focus-visible, .empty:focus-visible { outline: 2px solid var(--t-cobalt); outline-offset: 1px; }
</style>
