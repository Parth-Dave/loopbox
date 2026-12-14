<!--
  Over the song (board frames p-long, p-zoom-far): once the song is wider than the screen, a
  small map of all of it (C1), and in the corner − and + for how wide the bars are drawn (C2). The lit window is what is on screen; press or drag
  the map to go there. Each line is an instrument, in its colour; muted blocks are grey.
-->
<script lang="ts">
  import { instrument } from '../../core/audio/instruments';
  import IconButton from '../../kit/IconButton.svelte';
  import { playback } from '../../state/playback.svelte';
  import { songStore } from '../../state/song.svelte';
  import { ui } from '../../state/ui.svelte';

  let {
    scroller,
    left,
    width,
    labelW,
    pitch,
    phone,
  }: { scroller: HTMLElement | null; left: number; width: number; labelW: number; pitch: number; phone: boolean } = $props();

  const song = $derived(songStore.song);
  /** The width of every bar and the "+ Bar" column. */
  const total = $derived((song.length + 1) * pitch);
  const room = $derived(Math.max(1, width - labelW));
  const wider = $derived(total > room + 4);
  const firstBar = $derived(Math.max(0, Math.floor(left / pitch)));
  const lastBar = $derived(Math.min(song.length, Math.ceil((left + room) / pitch)));

  let canvas = $state<HTMLCanvasElement | null>(null);
  let mapW = $state(0);
  const H = 22;

  // Draw the map again whenever the song, its size or the paper changes.
  $effect(() => {
    if (!canvas || !wider || mapW <= 0) return;
    void ui.night;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(mapW * dpr);
    canvas.height = Math.round(H * dpr);
    const g = canvas.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, mapW, H);
    const css = getComputedStyle(canvas);
    const muted = css.getPropertyValue('--edge').trim() || '#999';
    const n = song.tracks.length;
    const line = Math.max(1, Math.min(4, (H - 2) / Math.max(1, n)));
    const step = n > 1 ? (H - line) / (n - 1) : 0;
    const per = mapW / (song.length + 1);
    song.tracks.forEach((t, i) => {
      const ink = css.getPropertyValue('--t-' + instrument(t.type).ink).trim() || '#888';
      const y = n > 1 ? i * step : (H - line) / 2;
      for (const b of t.blocks) {
        g.fillStyle = b.on ? ink : muted;
        g.fillRect(b.start * per, y, Math.max(1, b.bars * per - (per > 3 ? 1 : 0)), line);
      }
    });
  });

  /** Go to where the map was pressed: that point in the middle of the screen. */
  function goTo(clientX: number, el: HTMLElement): void {
    if (!scroller) return;
    const r = el.getBoundingClientRect();
    const at = ((clientX - r.left) / Math.max(1, r.width)) * total;
    scroller.scrollTo({ left: Math.max(0, at - room / 2) });
  }
  let held = false;
  function down(e: PointerEvent): void {
    held = true;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    goTo(e.clientX, e.currentTarget as HTMLElement);
  }
  function move(e: PointerEvent): void {
    if (held) goTo(e.clientX, e.currentTarget as HTMLElement);
  }
  function up(): void {
    held = false;
  }
  function key(e: KeyboardEvent): void {
    if (!scroller) return;
    const by = e.key === 'ArrowRight' ? 4 : e.key === 'ArrowLeft' ? -4 : e.key === 'PageDown' ? 16 : e.key === 'PageUp' ? -16 : 0;
    if (e.key === 'Home') scroller.scrollTo({ left: 0 });
    else if (e.key === 'End') scroller.scrollTo({ left: total });
    else if (by) scroller.scrollBy({ left: by * pitch });
    else return;
    e.preventDefault();
  }
  const two = (n: number): string => (n < 10 ? '0' : '') + n;
</script>

<div class="ov" class:phone class:fits={!wider} data-overview>
  {#if wider}
    <div
      class="map"
      bind:clientWidth={mapW}
      role="slider"
      tabindex="0"
      aria-label="The whole song"
      aria-valuemin={1}
      aria-valuemax={song.length}
      aria-valuenow={firstBar + 1}
      aria-valuetext="Bars {firstBar + 1} to {lastBar} of {song.length}"
      data-help="A small map of the whole song. The lit window is what is on screen: press or drag to go somewhere else."
      data-help-title="Song map"
      onpointerdown={down}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={up}
      onkeydown={key}
    >
      <canvas bind:this={canvas} style:height="{H}px" aria-hidden="true"></canvas>
      <i class="win" style:left="{(left / total) * 100}%" style:width="{Math.min(100, (room / total) * 100)}%" aria-hidden="true"></i>
      {#if playback.playing}<i class="ph" style:left="{((playback.bar + 0.5) / (song.length + 1)) * 100}%" aria-hidden="true"></i>{/if}
    </div>
    <span class="where t-data" aria-hidden="true">{two(firstBar + 1)}–{two(lastBar)}</span>
  {/if}
  <span class="zoom" role="group" aria-label="Zoom, now {ui.zoom}" data-zoom={ui.zoom}>
    <IconButton
      icon="minus"
      label="Zoom out"
      hint="-"
      disabled={ui.zoom === 'far'}
      data-help="Narrower bars, so more of the song fits. At the farthest, blocks keep their colour but leave out their notes."
      data-help-title="Zoom out"
      onclick={() => ui.zoomBy(-1)}
    />
    <IconButton
      icon="plus"
      label="Zoom in"
      hint="+"
      disabled={ui.zoom === 'close'}
      data-help="Wider bars, so every note in a block can be read."
      data-help-title="Zoom in"
      onclick={() => ui.zoomBy(1)}
    />
  </span>
</div>

<style>
  .ov {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
    margin: 0 14px 8px 0;
    padding: 4px 5px;
    border: 1.5px solid var(--edge);
    border-radius: 10px;
    background: var(--card);
  }
  /* The whole song is on screen: no map, so no empty box, only − and +. */
  .ov.fits { padding: 0; border-color: transparent; background: none; margin-bottom: 2px; }
  .zoom { flex: none; display: flex; gap: 6px; margin-left: auto; }
  /* Drawn small, as on the board; a finger still gets a 44 px target (H4). */
  .ov .zoom :global(.icon) { position: relative; width: 30px; height: 30px; }
  .ov .zoom :global(.icon)::after { content: ''; position: absolute; inset: -7px; }
  .map {
    position: relative;
    flex: 1;
    min-width: 60px;
    height: 30px;
    padding: 4px 0;
    border-radius: 6px;
    background: var(--paper);
    cursor: pointer;
    touch-action: none;
    overflow: hidden;
  }
  .map:focus-visible { outline: 2.5px solid var(--ink); outline-offset: 2px; }
  canvas { display: block; width: 100%; }
  .win {
    position: absolute;
    top: 1px;
    bottom: 1px;
    min-width: 8px;
    border: 2px solid var(--ink);
    border-radius: 5px;
    background: color-mix(in srgb, var(--ink) 8%, transparent);
    pointer-events: none;
  }
  .ph { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: var(--hot); pointer-events: none; }
  .where { flex: none; font-size: 10.5px; color: var(--mute); font-variant-numeric: tabular-nums; }
  .ov.phone .where { display: none; }
</style>
