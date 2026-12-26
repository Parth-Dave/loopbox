<!--
  Kit block: one block of a song, or an empty slot.
    states   on (shows a small picture of its notes) · muted (hatched outline) · waiting (will switch
             at the next bar) · selected · lifted (being dragged)
    empty    a dashed outline with a plus
    marks    where the notes are, for the small picture
    kick     change this number to make the block give a small kick (a note just played)
  Touch and mouse handling comes from the kit's gestures; pass the handlers in `gesture`.
-->
<script lang="ts" module>
  import type { RailItem } from './rail';
  /** The small picture of a block's notes: a grid `cols` wide and `rows` tall, and the squares that are on. */
  export interface Marks {
    cols: number;
    rows: number;
    at: [x: number, y: number, length?: number][];
  }
  /** Effects on a block, for its rail (docs/redesign/effect-marks-board.html): each one's steps
      in the block (a whole-block effect covers them all), and the block's length in steps. */
  export interface BlockFx {
    steps: number;
    items: RailItem[];
  }
  /** Inks light enough that marks on them are drawn dark. */
  const LIGHT = ['marigold', 'sage', 'orange'];
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import FxMark, { type Mark } from './FxMark.svelte';
  import { gestures, type GestureHandlers } from './gestures';
  import { input } from './input.svelte';
  import { layoutRail } from './rail';
  import { tip } from './tooltip.svelte';
  import { EASE, ms, reducedMotion, settle, T } from './motion';

  interface Props {
    /** Ink name: cobalt, rose, marigold, sage, orange or violet. */
    ink?: string;
    empty?: boolean;
    muted?: boolean;
    selected?: boolean;
    waiting?: boolean;
    lifted?: boolean;
    /** Lights up as a place a dragged block can land. */
    target?: boolean;
    over?: boolean;
    kick?: number;
    marks?: Marks;
    /** Effects on this block, if any: drawn as a rail along its bottom. */
    fx?: BlockFx;
    markOf?: (type: string) => Mark | undefined;
    /** The block's width in px, so the rail's marks can be placed without overlapping. */
    width?: number;
    /** Kinds of effect on this block being heard right now: their marks turn solid. */
    lit?: readonly string[];
    /** Hover card (desktop): what is on the block. One line per entry. */
    hint?: string;
    /** What a screen reader says, e.g. "Bass, bar 2". */
    label: string;
    gesture?: GestureHandlers;
    /** Grid placement and drag offset, set by the timeline. */
    style?: string;
    /** Small buttons shown on hover (desktop). */
    actions?: Snippet;
    el?: HTMLButtonElement | null;
    onfocus?(e: FocusEvent): void;
    onkeydown?(e: KeyboardEvent): void;
    cell?: string;
    /** Explanation shown in "what is this?" mode. */
    help?: string;
    /** Counts up when Undo or Redo changed this block: it pulses once (D2). */
    pulse?: number;
  }
  let {
    ink = 'cobalt', empty = false, muted = false, selected = false, waiting = false, lifted = false, target = false,
    over = false, kick = 0, marks, fx, markOf, width = 0, lit = [], hint, label, gesture = {}, style, actions, el = $bindable(null), onfocus, onkeydown, cell, help, pulse = 0,
  }: Props = $props();

  const phone = $derived(input.layout === 'phone');
  /** Rail sizes from the board: 18 px tall with 10 px marks on a phone, 16 and 9 on desktop. */
  const glyph = $derived(phone ? 10 : 9);
  const rail = $derived(fx && fx.items.length && width > 0 ? layoutRail(fx.items, fx.steps, width, glyph) : null);
  const markInk = $derived(LIGHT.includes(ink) ? 'var(--deep)' : 'var(--paper)');

  let first = true;
  $effect(() => {
    void kick;
    if (first) {
      first = false;
      return;
    }
    if (!kick || !el || empty || muted || reducedMotion()) return;
    el.animate([{ transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: ms(T.quick), easing: EASE.settle });
  });

  let lastPulse: number | null = null;
  $effect(() => {
    const p = pulse;
    const before = lastPulse;
    lastPulse = p;
    if (before === null || p === before || !p) return;
    if (!el || reducedMotion()) return;
    el.animate(
      [
        { transform: 'scale(1)', outline: '3px solid var(--hot)', outlineOffset: '2px' },
        { transform: 'scale(1.07)', outline: '3px solid var(--hot)', outlineOffset: '5px', offset: 0.4 },
        { transform: 'scale(1)', outline: '3px solid transparent', outlineOffset: '8px' },
      ],
      { duration: T.move * 2, easing: EASE.settle },
    );
  });

  // Added: the block pops onto its ledge. Cleared: the empty slot settles in (E4).
  let wasEmpty: boolean | null = null;
  $effect(() => {
    const now = empty;
    const before = wasEmpty;
    wasEmpty = now;
    if (before === null || before === now || !el || reducedMotion()) return;
    if (!now) el.animate([{ transform: 'scale(0.82)', opacity: 0.6 }, { transform: 'scale(1)', opacity: 1 }], { duration: T.quick, easing: EASE.spring });
    else el.animate([{ transform: 'scale(0.9)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: T.quick, easing: EASE.settle });
  });

  /** "Surprise me" and other new patterns: each new note drops in a moment after the one before. */
  function drop(_node: Element, { x }: { x: number }) {
    if (reducedMotion()) return { duration: 0 };
    return { delay: Math.min(x, 15) * (T.press / 4), duration: T.quick, easing: settle, css: (t: number) => `opacity:${t}; transform: translateY(${(1 - t) * -0.5}px)` };
  }
</script>

<div class="wrap" class:lifted {style}>
  <button
    bind:this={el}
    type="button"
    class="block"
    class:empty
    class:muted
    class:selected
    class:waiting
    class:target
    class:over
    class:railed={!!rail && !empty}
    class:phone
    style:--c="var(--t-{ink})"
    style:--m={markInk}
    aria-label={label}
    aria-pressed={empty ? undefined : !muted}
    data-cell={cell}
    data-help={help}
    data-help-title={help ? label : undefined}
    use:gestures={gesture}
    use:tip={hint}
    {onfocus}
    {onkeydown}
  >
    {#if empty}
      <span class="plus" aria-hidden="true">+</span>
    {:else if marks && !muted}
      <svg viewBox="0 0 {marks.cols} {marks.rows}" preserveAspectRatio="none" aria-hidden="true">
        {#each marks.at as [x, y, length = 1] (x + ':' + y)}
          <rect x={x + 0.1} y={y + 0.15} width={length - 0.2} height="0.7" rx="0.12" ry="0.12" fill="currentColor" in:drop={{ x }} />
        {/each}
      </svg>
    {/if}
  </button>
  {#if rail && !empty}
    <div class="rail" class:muted class:phone style:--c="var(--t-{ink})" style:--m={markInk} style:--gw="{glyph}px" aria-hidden="true" data-block-fx>
      <span class="base"></span>
      {#each rail.covers as c, i (i)}<i class="cov" style:left="{c.x}px" style:width="{c.w}px"></i>{/each}
      {#each rail.pips as x, i (i)}<i class="pip" style:left="{x}px"></i>{/each}
      {#each rail.marks as m (m.type)}
        <span class="g" class:lit={lit.includes(m.type)} style:left="{m.x}px" data-rail-mark={m.type}><FxMark type={m.type} mark={markOf?.(m.type)} size={glyph} /></span>
      {/each}
      {#if rail.more}<span class="more" style:left="{rail.more.x}px">+{rail.more.n}</span>{/if}
    </div>
  {/if}
  {#if actions}<div class="quick">{@render actions()}</div>{/if}
</div>

<style>
  .wrap {
    position: relative;
    min-width: 0;
  }
  .wrap.lifted {
    z-index: 5;
    pointer-events: none;
    filter: drop-shadow(0 8px 0 color-mix(in srgb, var(--deep) 25%, transparent));
  }
  .block {
    position: relative;
    display: block;
    width: 100%;
    height: 100%;
    padding: 6px 5px;
    border: 0;
    border-radius: var(--r-block);
    background: var(--c);
    color: var(--m);
    touch-action: pan-x;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    transition: opacity var(--t-press) var(--ease-settle);
  }
  svg {
    display: block;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .block.muted {
    background: repeating-linear-gradient(135deg, transparent 0 5px, var(--c) 5px 6.5px);
    outline: 1.5px solid var(--c);
    outline-offset: -1.5px;
  }
  /* A finger resting on a block: a ring fills around it until the hold counts (D5). */
  @property --hold {
    syntax: "<percentage>";
    inherits: false;
    initial-value: 0%;
  }
  .block:global([data-holding])::after {
    content: "";
    position: absolute;
    inset: -5px;
    border-radius: calc(var(--r-block) + 5px);
    border: 3px solid var(--ink);
    mask: conic-gradient(#000 var(--hold), transparent 0);
    animation: hold-fill var(--t-hold) linear forwards;
    pointer-events: none;
  }
  @keyframes hold-fill { to { --hold: 100%; } }
  .block.selected {
    box-shadow: 0 0 0 2px var(--paper), 0 0 0 4.5px var(--ink);
  }
  /* Waiting: the switch was flipped and takes effect at the next bar line. */
  .block.waiting {
    background-image: repeating-linear-gradient(135deg, color-mix(in srgb, var(--paper) 55%, transparent) 0 6px, transparent 6px 12px);
    background-color: var(--c);
    background-size: 34px 34px;
    outline: 0;
    opacity: 0.85;
    animation: wait var(--t-loop) linear infinite;
  }
  @keyframes wait {
    to { background-position: 34px 0; }
  }
  .block.empty {
    display: flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    outline: 1.5px dashed var(--mute);
    outline-offset: -1.5px;
    color: var(--mute);
    font-family: var(--font-slab);
    font-size: 16px;
    line-height: 1;
  }
  .block.empty:hover { background: var(--cell); }
  .block.target { outline-color: var(--ink); }
  .block.over {
    outline: 1.5px solid var(--ink);
    background: var(--cell);
  }
  .block:not(.empty).over { box-shadow: 0 0 0 2.5px var(--ink); }
  .block:focus-visible { outline: 2.5px solid var(--ink); outline-offset: 2px; }

  /* The effect rail: the bottom of a block that has effects of its own. The notes end above it.
     Drawn over the block, never in the way of a press. */
  .block.railed { --rail: 16px; padding-bottom: calc(var(--rail) + 3px); }
  .block.railed.phone { --rail: 18px; }
  .rail {
    --rail: 16px;
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: var(--rail);
    pointer-events: none;
    color: var(--m);
    border-top: 1px solid color-mix(in srgb, var(--m) 34%, transparent);
    background: color-mix(in srgb, var(--deep) 16%, transparent);
    border-radius: 0 0 var(--r-block) var(--r-block);
  }
  .rail.phone { --rail: 18px; }
  .rail.muted { color: var(--c); background: transparent; border-top-color: color-mix(in srgb, var(--c) 45%, transparent); }
  .rail .base { position: absolute; left: 5px; right: 5px; bottom: 2.5px; height: 1px; background: color-mix(in srgb, currentColor 30%, transparent); }
  .rail .cov { position: absolute; bottom: 2px; height: 2.5px; border-radius: 2px; background: currentColor; }
  .rail .pip { position: absolute; bottom: 2px; width: 3px; height: 4.5px; margin-left: -1.5px; border-radius: 1.5px; background: currentColor; }
  .rail .g { position: absolute; top: 1.5px; width: var(--gw); height: var(--gw); display: flex; border-radius: 3px; }
  /* Heard right now: the mark turns solid. */
  .rail .g.lit { background: currentColor; outline: 2px solid currentColor; }
  .rail .g.lit :global(svg) { color: var(--c); }
  .rail.muted .g.lit :global(svg) { color: var(--paper); }
  .rail .more { position: absolute; top: 2px; font: 700 8.5px/1 var(--font-mono); letter-spacing: -0.02em; }

  /* Quick actions when the mouse is over a block: small text buttons, top right. */
  .quick {
    position: absolute;
    top: 4px;
    right: 4px;
    display: none;
    gap: 3px;
    z-index: 8;
    min-width: max-content;
  }
  .quick :global(button) {
    border: 0;
    border-radius: 2px;
    padding: 2px 5px;
    background: var(--paper);
    color: var(--ink);
    font-size: 10px;
    font-weight: 700;
    line-height: 1.3;
    white-space: nowrap;
  }
  .quick :global(button:hover) { background: var(--ink); color: var(--paper); }
  @media (hover: hover) and (pointer: fine) {
    /* Keyboard focus shows them too; a block that was only clicked keeps its picture clear. */
    .wrap:hover,
    .wrap:has(:focus-visible) { z-index: 8; }
    .wrap:hover .quick,
    .wrap:has(:focus-visible) .quick { display: flex; }
  }
  @media (prefers-reduced-motion: reduce) {
    .block.waiting { animation: none; }
  }
</style>
