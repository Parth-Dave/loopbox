<!--
  Kit song lane: bar numbers over one row of blocks per instrument, with the Studio timeline's
  geometry (kit/timeline-layout). The bar being played is underlined; pressing a block selects it.
  `controls` draws buttons beside each instrument's name (Learn puts Mute and Solo there), and
  `controlsWidth` makes room for them beside the name; on a phone they sit under the name instead.
-->
<script lang="ts" module>
  import type { Marks } from './Block.svelte';
  export interface LaneBlock { id: string; start: number; bars: number; marks: Marks; label: string; empty?: boolean; }
  export interface LaneTrack { id: string; label: string; ink: string; blocks: LaneBlock[]; }
</script>
<script lang="ts">
  import type { Snippet } from 'svelte';
  import Block from './Block.svelte';
  import { input } from './input.svelte';
  import { timelineLayout } from './timeline-layout';
  let { label, bars, tracks, selected, playingBar = -1, onselect, controls, controlsWidth = 0 }: {
    label: string; bars: number; tracks: LaneTrack[]; selected?: string;
    playingBar?: number; onselect?(id: string): void;
    controls?: Snippet<[LaneTrack]>; controlsWidth?: number;
  } = $props();
  let width = $state(360);
  const phone = $derived(input.layout === 'phone');
  const extra = $derived(controls && !phone ? controlsWidth : 0);
  // The scroller pads 5px each side; the bars fit inside that.
  const layout = $derived(timelineLayout(phone, width - 10 - extra));
</script>

<div class="lane-scroll" bind:clientWidth={width} role="group" aria-label={`${label} timeline`}>
  <div
    class="lane"
    style:gap="{layout.gap}px"
    style:grid-template-columns="{layout.labelWidth + extra}px repeat({bars}, {layout.barWidth}px)"
    style:grid-template-rows="{layout.headHeight}px repeat({tracks.length}, {layout.rowHeight}px)"
  >
    {#each Array(bars) as _, i}<span class="num t-slab" class:playing={playingBar === i} style:grid-column={i + 2} data-bar-number={i + 1}>{String(i + 1).padStart(2, '0')}</span>{/each}
    {#each tracks as track, row (track.id)}
      <div class="track" class:withc={!!controls} class:stack={!!controls && phone} style:grid-row={row + 2}><strong><i class="sw" data-ink={track.ink} style:--c="var(--t-{track.ink})"></i>{track.label}</strong>{#if controls}{@render controls(track)}{/if}</div>
      {#each track.blocks as block (block.id)}
        <Block
          label={block.label}
          ink={track.ink}
          marks={block.marks}
          empty={block.empty}
          selected={selected === block.id}
          width={block.bars * layout.barWidth + (block.bars - 1) * layout.gap}
          style={`grid-row: ${row + 2}; grid-column: ${block.start + 2} / span ${block.bars};`}
          gesture={onselect ? { onTap: () => onselect(block.id) } : undefined}
          onfocus={onselect ? () => onselect(block.id) : undefined}
        />
      {/each}
    {/each}
  </div>
</div>

<style>
  .lane-scroll { min-width: 0; overflow-x: auto; padding: 5px; }
  .lane { display: grid; width: max-content; min-width: 100%; align-items: stretch; }
  .num { grid-row: 1; display: flex; align-items: center; font-size: 19px; }
  .num.playing { text-decoration: underline; text-decoration-color: var(--hot); text-decoration-thickness: 3px; text-underline-offset: 4px; }
  .track { grid-column: 1; align-self: center; min-width: 0; }
  .track strong { display: flex; gap: 6px; align-items: center; font-size: 13px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .track.withc { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding-right: 8px; }
  .track.stack { flex-direction: column; align-items: flex-start; justify-content: center; padding-right: 0; }
</style>
