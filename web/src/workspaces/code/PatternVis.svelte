<script lang="ts">
  import { beatsOf } from '../../core/song/actions';
  import type { Song } from '../../core/song/types';
  import { playback } from '../../state/playback.svelte';
  import { patternVisTracks, visWindow, type VisEvent, type VisTrack } from './vis-data';

  let { song, mode = 'pianoroll' }: { song: Song; mode?: 'pianoroll' | 'punchcard' } = $props();

  // Fixed, stable window: bars 1–4 (or the whole song when shorter). No window jumping while playing:
  // when the playhead leaves the window, visWindow returns null and the playhead hides.
  const FROM = 0;
  const MAX_BARS = 4;
  const ROW_H = 26;
  const PAD_Y = 4;

  let plotW = $state(0);

  const cycles = $derived(Math.min(MAX_BARS, Math.max(1, song.length)));
  const tracks = $derived(patternVisTracks(song, FROM, cycles));
  const beats = $derived(Math.max(1, beatsOf(song)));
  const plotH = $derived(ROW_H * Math.max(1, tracks.length));
  const cyclesLabel = $derived(`Bars 1–${cycles} of ${song.length}`);

  // Playhead bar position (fractional bars). Reading playback.bar/step/res (all reactive $state)
  // keeps this derived tied to the clock so it re-runs on every step; playback.position() reads
  // the non-reactive audio clock for a smoother within-bar position and is used when it reports one,
  // otherwise the reactive bar + step/res value is used. Exact within-step smoothness is limited to
  // clock-step granularity when the audio clock is unavailable (e.g. tests/SSR), which is fine here.
  const barPos = $derived.by(() => {
    if (!playback.playing) return null;
    const step = playback.step;
    const res = Math.max(1, playback.res);
    const byStep = step >= 0 ? playback.bar + Math.min(1, step / res) : null;
    const exact = playback.position();
    return exact !== null && Number.isFinite(exact) ? exact : byStep;
  });
  const playX = $derived(visWindow(FROM, cycles, barPos));

  const barLines = $derived(Array.from({ length: cycles + 1 }, (_, i) => (i / cycles) * 100));
  const beatLines = $derived.by(() => {
    const xs: number[] = [];
    for (let b = 0; b < cycles; b++) {
      for (let k = 1; k < beats; k++) xs.push(((b + k / beats) / cycles) * 100);
    }
    return xs;
  });
  const rowYs = $derived(Array.from({ length: tracks.length + 1 }, (_, i) =>
    Math.min(plotH - 0.5, i * ROW_H + 0.5)));

  function isLit(e: VisEvent): boolean {
    if (playX === null) return false;
    const at = playX * cycles;
    return at >= e.begin - 1e-4 && at <= e.end + 1e-4;
  }

  function centerY(track: VisTrack, ti: number, e: VisEvent): number {
    const y0 = ti * ROW_H;
    const inner = ROW_H - 2 * PAD_Y;
    if (e.kind === 'note' && e.pitch !== undefined) {
      const span = Math.max(1, track.pitchMax - track.pitchMin);
      const frac = Math.min(1, Math.max(0, (e.pitch - track.pitchMin) / span));
      return y0 + PAD_Y + (1 - frac) * inner;
    }
    const laneCount = Math.max(1, track.lanes.length);
    const lane = Math.min(laneCount - 1, Math.max(0, e.lane));
    return y0 + PAD_Y + ((lane + 0.5) / laneCount) * inner;
  }

  function barRect(track: VisTrack, ti: number, e: VisEvent): { x: number; y: number; w: number; h: number } {
    const y0 = ti * ROW_H;
    const inner = ROW_H - 2 * PAD_Y;
    const cy = centerY(track, ti, e);
    const h = e.kind === 'note'
      ? Math.max(3.5, Math.min(7, inner * 0.42))
      : Math.max(3, inner / Math.max(1, track.lanes.length) - 1.5);
    const y = Math.min(y0 + ROW_H - 1 - h, Math.max(y0 + 1, cy - h / 2));
    const w = Math.max(0.6, ((e.end - e.begin) / cycles) * 100);
    return { x: (e.begin / cycles) * 100, y, w, h };
  }

  function dotRadius(e: VisEvent): number {
    return 1.5 + Math.min(1.1, (e.end - e.begin) * 1.2);
  }
</script>

<div class="pvis" data-pattern-vis={mode}>
  <div class="phead">
    <span class="pl">{tracks.length} tracks · {cyclesLabel}</span>
    <span class="pg">{mode === 'pianoroll' ? 'Pianoroll' : 'Punchcard'}</span>
  </div>
  {#if tracks.length === 0}
    <p class="empty">Nothing playing in these bars yet.</p>
  {:else}
    <div class="pbody">
      <div class="plabels" aria-hidden="true">
        {#each tracks as track (track.trackId)}
          <div class="tl" style:height={`${ROW_H}px`}>
            <i class="dot" style:background={`var(--t-${track.ink})`}></i>
            <span class="tname">{track.label}</span>
          </div>
        {/each}
      </div>
      <div class="pplot" bind:clientWidth={plotW}>
        <svg
          class="pvis-svg"
          data-vis-svg
          viewBox={`0 0 100 ${plotH}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={mode === 'pianoroll' ? 'Pattern piano roll' : 'Pattern punchcard'}
          style:height={`${plotH}px`}
        >
          <g class="grid" aria-hidden="true">
            {#each beatLines as x}
              <line class="vbeat" x1={x} x2={x} y1="0" y2={plotH} vector-effect="non-scaling-stroke" />
            {/each}
            {#each barLines as x}
              <line class="vbar" x1={x} x2={x} y1="0" y2={plotH} vector-effect="non-scaling-stroke" />
            {/each}
            {#each rowYs as y}
              <line class="hrow" x1="0" x2="100" y1={y} y2={y} vector-effect="non-scaling-stroke" />
            {/each}
          </g>
          {#each tracks as track, ti (track.trackId)}
            <g class="trk" style={`--c: var(--t-${track.ink})`}>
              {#each track.events as e, ei (`${ti}-${ei}`)}
                {@const lit = isLit(e)}
                {#if mode === 'pianoroll'}
                  {@const g = barRect(track, ti, e)}
                  <rect
                    class="ev"
                    class:lit={lit}
                    data-vis-event
                    data-lit={lit ? 'true' : undefined}
                    x={g.x}
                    y={g.y}
                    width={g.w}
                    height={g.h}
                    rx="0.5"
                    vector-effect="non-scaling-stroke"
                  />
                {:else}
                  {@const r = dotRadius(e)}
                  <ellipse
                    class="ev"
                    class:lit={lit}
                    data-vis-event
                    data-lit={lit ? 'true' : undefined}
                    cx={(e.begin / cycles) * 100}
                    cy={centerY(track, ti, e)}
                    rx={r * 100 / (plotW > 0 ? plotW : 300)}
                    ry={r}
                    vector-effect="non-scaling-stroke"
                  />
                {/if}
              {/each}
            </g>
          {/each}
        </svg>
        {#if playX !== null}
          <div class="ph" data-vis-playhead style:left={`${playX * 100}%`}></div>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .pvis { max-width: 100%; min-width: 0; border: 1.5px solid var(--edge); border-radius: 12px; background: var(--card); padding: 8px 10px; box-sizing: border-box; color: var(--ink); font-family: var(--font-ui); }
  .phead { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 6px; min-width: 0; }
  .pl { font-size: 11.5px; color: var(--ink); opacity: .72; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .pg { font-size: 10.5px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--ink); opacity: .85; flex: none; }
  .pbody { display: flex; align-items: stretch; gap: 6px; min-width: 0; }
  .plabels { width: 84px; flex: none; display: flex; flex-direction: column; min-width: 0; }
  .tl { display: flex; align-items: center; gap: 5px; min-width: 0; font-size: 11px; font-weight: 600; }
  .dot { width: 7px; height: 7px; border-radius: 50%; flex: none; display: block; }
  .tname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .pplot { position: relative; flex: 1 1 auto; min-width: 0; overflow: hidden; }
  .pvis-svg { display: block; width: 100%; }
  .grid line { stroke: var(--edge); }
  .vbeat { stroke-opacity: .35; }
  .vbar { stroke-opacity: .75; }
  .hrow { stroke-opacity: .5; }
  .ev { fill: var(--c, var(--ink)); }
  .ev.lit { fill: var(--hot); }
  .ph { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: var(--hot); border-radius: 1px; pointer-events: none; }
  .empty { margin: 4px 0 2px; font-size: 12.5px; color: var(--ink); opacity: .7; }
</style>
