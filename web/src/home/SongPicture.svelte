<!--
  The start of a song drawn small, for the home page (docs/redesign/home-board.html, frame
  h-c): one row per instrument, one cell per bar, each block in its instrument's colour with
  its notes. Muted blocks are striped and empty bars are dashed, as on the song screen.
  With no song it draws a made-up one, so a first visit still shows what a song looks like.
-->
<script lang="ts">
  import { instrument } from '../core/audio/instruments';
  import { blockAt } from '../core/song/actions';
  import type { Song } from '../core/song/types';
  import type { Marks } from '../kit/Block.svelte';
  import { blockPicture } from '../workspaces/song/picture';

  let { song, bars = 8, rows = 4 }: { song?: Song; bars?: number; rows?: number } = $props();

  interface Cell { ink: string; kind: 'on' | 'off' | 'empty'; marks?: Marks }

  // A made-up song for a first visit: drums, bass, lead and chords over four bars.
  const SAMPLE: [string, string, Marks][] = [
    ['cobalt', 'xxxx', { cols: 8, rows: 3, at: [[0, 2], [2, 2], [4, 2], [6, 2], [2, 0], [6, 0], [1, 1], [3, 1], [5, 1], [7, 1]] }],
    ['rose', 'xxx.', { cols: 8, rows: 4, at: [[0, 1], [2, 2], [3, 3], [5, 2], [7, 0]] }],
    ['marigold', '.xxo', { cols: 8, rows: 4, at: [[1, 2], [2, 1], [4, 2], [5, 0], [7, 1]] }],
    ['sage', 'x.x.', { cols: 2, rows: 3, at: [[0, 0], [1, 0], [0, 2], [1, 2]] }],
  ];

  const grid = $derived.by((): Cell[][] => {
    if (!song) {
      return SAMPLE.map(([ink, row, marks]) =>
        [...row].map((c) => (c === '.' ? { ink, kind: 'empty' } : { ink, kind: c === 'o' ? 'off' : 'on', marks })),
      );
    }
    const n = Math.min(bars, song.length);
    return song.tracks.slice(0, rows).map((track) => {
      const ink = instrument(track.type).ink;
      return Array.from({ length: n }, (_, bar): Cell => {
        const b = blockAt(track, bar);
        if (!b) return { ink, kind: 'empty' };
        return { ink, kind: b.on ? 'on' : 'off', marks: blockPicture(b, track) };
      });
    });
  });
  // Room for at least `bars` cells, so a one-bar song draws one normal cell, not a stretched one.
  const cols = $derived(Math.max(song ? bars : 1, grid[0]?.length ?? 1));
</script>

<div class="pic" style:--cols={cols} aria-hidden="true">
  {#each grid as row, r (r)}
    {#each row as cell, c (c)}
      <span class="cell {cell.kind}" class:light={['marigold', 'sage', 'orange'].includes(cell.ink)} style:--c="var(--t-{cell.ink})" style:grid-row={r + 1}>
        {#if cell.kind === 'on' && cell.marks}
          <svg viewBox="0 0 {cell.marks.cols} {cell.marks.rows}" preserveAspectRatio="none">
            {#each cell.marks.at as [x, y, length = 1] (x + ':' + y)}<rect x={x + 0.12} y={y + 0.2} width={length - 0.24} height="0.6" rx="0.15" fill="currentColor" />{/each}
          </svg>
        {/if}
      </span>
    {/each}
  {/each}
</div>

<style>
  .pic {
    display: grid;
    grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
    gap: var(--pic-gap, 5px);
    width: 100%;
  }
  .cell {
    height: var(--pic-h, 30px);
    border-radius: 7px;
    padding: 5px 6px;
    display: flex;
    background: var(--c);
    color: var(--paper);
  }
  .cell.light { color: var(--deep); }
  .cell svg { width: 100%; height: 100%; opacity: 0.8; }
  .cell.empty { background: transparent; border: 1.5px dashed var(--edge); }
  .cell.off { background: repeating-linear-gradient(135deg, var(--c) 0 3px, transparent 3px 7px); opacity: 0.75; }
</style>
