<!--
  Kit step grid: rows of on/off steps for drums or notes. Shows steps `from`..`to`
  so a narrow screen can page through a long pattern. Press and drag to paint.
    dense   the small grid beside the song on desktop; otherwise the finger-sized one
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { buzz, HOLD_MS, HOLD_SLOP_PX } from './motion';
  export interface GridRow {
    key: string | number;
    label: string;
    hint?: string;
    /** Melody rows drawn as piano keys (B6): the key's home note is marked. */
    piano?: 'key' | 'root';
    digit?: string;
  }
  interface Note { step: number; length?: number }
  interface Cell { row: string | number; step: number; id: string }
  interface Props {
    /** What the grid edits, read by screen readers, e.g. "Drums, bar 1". */
    label: string;
    rows: GridRow[];
    ink?: string;
    from: number;
    to: number;
    stepsPerBeat: number;
    dense?: boolean;
    /** Room for the row names, in pixels. Note names need little; drum names need more. */
    labelWidth?: number;
    isOn(row: string | number, step: number): boolean;
    /** Marks steps that fit the chord playing at that moment. */
    isGuide?(row: string | number, step: number): boolean;
    /** Marks notes that rub against the chord under them (Learn's "Why does this sound off?"). */
    isClash?(row: string | number, step: number): boolean;
    /** Optional labels above columns, aligned with the same label width and gaps as cells. */
    columnLabels?: string[];
    /** Display a pattern without allowing changes. */
    readOnly?: boolean;
    /** The step being played, or -1. */
    now?: number;
    ontoggle(row: string | number, step: number, on: boolean): void;
    onpaintstart?(): void;
    onpaintend?(): void;
    noteAt?(row: string | number, step: number): Note | undefined;
    selected?: { row: number; step: number } | null;
    cursor?: number;
    between?: boolean;
    total?: number;
    slides?: { row: number; step: number; toRow: number; toStep: number }[];
    oncursor?(step: number): void;
    onrow?(row: string | number): void;
    onpick?(row: number, step: number): void;
    onresize?(row: number, step: number, end: number, toRow: number): void;
    onpageedge?(direction: number): void;
  }
  let {
    label, rows, ink = 'cobalt', from, to, stepsPerBeat, dense = false, labelWidth = 20, isOn, isGuide, isClash, now = -1,
    ontoggle, onpaintstart, onpaintend, columnLabels, readOnly = false,
    noteAt, selected, cursor = -1, total = to, between = false, slides = [],
    oncursor, onrow, onpick, onresize, onpageedge,
  }: Props = $props();

  const steps = $derived(Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i));

  let root: HTMLElement;
  let painting = false;
  let touch = false;
  let mode = true;
  let last = '';
  let pointer = -1;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let edgeTimer: ReturnType<typeof setTimeout> | undefined;
  let edge = 0;
  let start: { cell: Cell; x: number; y: number } | null = null;
  let resizing = $state<{ row: number; from: number; end: number; toRow: number; moved: boolean } | null>(null);
  let hover = $state<{ row: number; step: number } | null>(null);
  onDestroy(() => { clearTimeout(timer); clearTimeout(edgeTimer); });

  function cellOf(target: EventTarget | Element | null): Cell | null {
    if (readOnly) return null;
    const c = (target as Element | null)?.closest?.('[data-step]') as HTMLElement | null;
    if (!c || !root.contains(c)) return null;
    const i = Number(c.dataset.row);
    const row = rows[i];
    if (!row) return null;
    return { row: row.key, step: Number(c.dataset.step), id: c.dataset.row + ':' + c.dataset.step };
  }

  function apply(c: Cell): void {
    if (c.id === last) return;
    last = c.id;
    if (isOn(c.row, c.step) === mode) return;
    ontoggle(c.row, c.step, mode);
    // A light tick under the finger for each step painted (D8; phones that allow it).
    if (touch) buzz(4);
  }

  function down(e: PointerEvent): void {
    if (e.button !== 0 || pointer !== -1) return;
    const c = cellOf(e.target);
    if (!c) return;
    pointer = e.pointerId;
    touch = e.pointerType !== 'mouse';
    oncursor?.(c.step);
    mode = !isOn(c.row, c.step);
    const note = noteAt?.(c.row, c.step);
    const handle = (e.target as Element).closest('[data-note-handle]');
    if (note && typeof c.row === 'number' && onresize && (handle || touch)) {
      const row = c.row;
      const select = (): void => {
        onpick?.(row, note.step);
        resizing = { row, from: note.step, end: note.step + (note.length ?? 1) - 1, toRow: row, moved: false };
      };
      if (handle) select();
      else {
        start = { cell: c, x: e.clientX, y: e.clientY };
        timer = setTimeout(() => {
          start = null;
          select();
          buzz();
        }, HOLD_MS);
      }
    } else beginPaint(c);
    try {
      root.setPointerCapture(e.pointerId);
    } catch {
      /* fine: painting still works while the pointer stays over the grid */
    }
  }

  function beginPaint(cell: Cell): void {
    painting = true;
    last = '';
    onpaintstart?.();
    apply(cell);
  }

  function pageAtEdge(direction: number): void {
    if (edge === direction) return;
    clearTimeout(edgeTimer);
    edge = direction;
    if (edge) {
      const turn = (): void => {
        if (!resizing || !edge || (edge > 0 ? to >= total : from <= 0)) return;
        onpageedge?.(edge);
        edgeTimer = setTimeout(turn, 520);
      };
      edgeTimer = setTimeout(turn, 450);
    }
  }

  function resizeAt(x: number, y: number): void {
    if (!resizing) return;
    const c = cellOf(document.elementFromPoint(x, y));
    const first = root.querySelector('[data-step]')?.getBoundingClientRect();
    const lastStep = root.querySelector('[data-step="' + (to - 1) + '"]')?.getBoundingClientRect();
    const end = c?.step ?? (first && lastStep ? (x < first.left ? from : x > lastStep.right ? to - 1 : resizing.end) : resizing.end);
    const row = typeof c?.row === 'number' ? c.row : resizing.toRow;
    resizing = { ...resizing, end, toRow: row, moved: true };
    pageAtEdge(lastStep && x >= lastStep.right - 2 ? 1 : first && x <= first.left + 2 ? -1 : 0);
  }

  function move(e: PointerEvent): void {
    if (pointer !== e.pointerId) return;
    if (resizing) { resizeAt(e.clientX, e.clientY); return; }
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > HOLD_SLOP_PX) {
      clearTimeout(timer);
      beginPaint(start.cell);
      start = null;
    }
    if (!painting) return;
    const c = cellOf(document.elementFromPoint(e.clientX, e.clientY));
    if (c) apply(c);
  }
  function up(e: PointerEvent, cancel = false): void {
    if (pointer !== e.pointerId) return;
    clearTimeout(timer);
    pageAtEdge(0);
    if (!cancel && resizing?.moved) {
      resizeAt(e.clientX, e.clientY);
      onresize?.(resizing.row, resizing.from, resizing.end, resizing.toRow);
      pageAtEdge(0);
    } else if (!cancel && start) beginPaint(start.cell);
    if (painting) onpaintend?.();
    painting = false;
    start = null;
    resizing = null;
    pointer = -1;
  }

  function point(e: PointerEvent): void {
    if (e.pointerType !== 'mouse') return;
    const c = cellOf(e.target);
    const note = c && noteAt?.(c.row, c.step);
    hover = note && typeof c?.row === 'number' ? { row: c.row, step: note.step } : null;
  }

  function shownNote(row: string | number, step: number): Note | undefined {
    if (!resizing?.moved || resizing.row !== row || step < resizing.from) return noteAt?.(row, step);
    const length = Math.max(1, resizing.end - resizing.from + 1);
    if (step < resizing.from + length) return { step: resizing.from, length };
    const own = noteAt?.(row, step);
    return own?.step === resizing.from ? undefined : own;
  }
  /** Keyboard: Enter or Space on a focused step. Pointer presses are handled above. */
  function click(e: MouseEvent): void {
    if (e.detail !== 0) return;
    const c = cellOf(e.target);
    if (!c) return;
    oncursor?.(c.step);
    onpaintstart?.();
    ontoggle(c.row, c.step, !isOn(c.row, c.step));
    onpaintend?.();
  }
</script>

<!-- The steps are real buttons; the group only listens so that one press can paint across several of them. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
<div
  bind:this={root}
  class="grid"
  class:dense
  data-step-grid
  tabindex={oncursor ? 0 : undefined}
  role="group"
  aria-label={label}
  style:--cols={steps.length}
  style:--lw="{labelWidth}px"
  style:--c="var(--t-{ink})"
  onpointerdown={down}
  onpointermove={move}
  onpointerup={(e) => up(e)}
  onpointercancel={(e) => up(e, true)}
  onpointerover={point}
  onpointerleave={() => (hover = null)}
  oncontextmenu={(e) => { if (onresize) e.preventDefault(); }}
  onclick={click}
>
  {#if columnLabels}
    <span class="header-spacer" aria-hidden="true"></span>
    {#each steps as s (s)}<span class="column-label" aria-hidden="true">{columnLabels[s - from] ?? ''}</span>{/each}
  {/if}
  {#each rows as row, i (row.key)}
    {#if onrow && row.digit !== undefined}
      <button type="button" class="name row-key" class:piano={!!row.piano} class:root={row.piano === 'root'} title={row.hint}
        aria-label="Play {row.label} at the cursor" data-row-key={row.digit} onclick={() => onrow?.(row.key)}>
        <kbd>{row.digit}</kbd><span>{row.label}</span>
      </button>
    {:else}
      <span class="name" class:piano={!!row.piano} class:root={row.piano === 'root'} title={row.hint} data-help={row.hint} data-help-title={row.hint ? row.label : undefined}>{row.label}</span>
    {/if}
    {#each steps as s (s)}
      {@const note = shownNote(row.key, s)}
      {@const on = noteAt ? !!note : isOn(row.key, s)}
      {@const length = note?.length ?? 1}
      {@const held = !!note && length > 1}
      {@const tail = !!note && s > note.step}
      {@const joined = !!note && s + 1 < note.step + length && s + 1 < to}
      {@const end = !!note && s === Math.min(to - 1, note.step + length - 1)}
      {@const picked = !!note && selected?.row === row.key && selected.step === note.step}
      {@const highlighted = !!note && hover?.row === row.key && hover.step === note.step}
      <button
        type="button"
        class="cell"
        class:on
        class:held
        class:tail
        class:joined
        class:picked
        class:highlighted
        class:cursor={cursor === s}
        class:between={between && s % 2 === 1}
        class:beat={s % stepsPerBeat === 0}
        class:now={s === now}
        class:guide={!on && isGuide?.(row.key, s)}
        class:clash={on && !!isClash?.(row.key, s)}
        class:want={!on && !!isClash?.(row.key, s)}
        data-clash={on && isClash?.(row.key, s) ? 'true' : undefined}
        data-want={!on && isClash?.(row.key, s) ? 'true' : undefined}
        data-row={i}
        data-step={s}
        data-held={held ? length : undefined}
        data-note-start={note?.step}
        aria-label="{row.label}, step {s + 1}"
        aria-pressed={on}
        disabled={readOnly}
        onfocus={() => oncursor?.(s)}
      >
        {#if end && onresize}
          <span class="handle" data-note-handle title="Drag to change the note length" aria-hidden="true"></span>
        {/if}
      </button>
    {/each}
  {/each}
  {#if slides.length}
    <svg class="slides" viewBox="0 0 {steps.length} {rows.length}" preserveAspectRatio="none" aria-hidden="true">
      {#each slides as slide}
        {@const x = slide.step - from + 0.7}
        {@const y = slide.row + 0.5}
        {@const end = slide.toStep - from + 0.3}
        {@const mid = (x + end) / 2}
        {@const toY = slide.toRow + 0.5}
        <path d="M{x} {y} C{mid} {y} {mid} {toY} {end} {toY}" vector-effect="non-scaling-stroke" />
      {/each}
    </svg>
  {/if}
</div>

<style>
  .cell.clash {
    background-image: repeating-linear-gradient(135deg, rgba(0, 0, 0, 0.22) 0 3px, transparent 3px 7px);
    outline: 3px solid var(--hot);
    outline-offset: -3px;
  }
  /* An empty square marked as where a note goes (Learn's "where it's off"). */
  .cell.want {
    background-image: repeating-linear-gradient(135deg, color-mix(in srgb, var(--hot) 40%, transparent) 0 3px, transparent 3px 7px);
    outline: 2px dashed var(--hot);
    outline-offset: -2px;
  }
  .grid {
    position: relative;
    display: grid;
    grid-template-columns: var(--lw) repeat(var(--cols), minmax(0, 1fr));
    gap: 4px;
    align-items: center;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .grid.dense { gap: 2px; }
  .name {
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--mute);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .name.row-key {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: 3px;
    border: 0;
    padding: 1px 2px;
    background: transparent;
    text-align: left;
  }
  .row-key span { overflow: hidden; text-overflow: ellipsis; }
  .row-key kbd {
    flex: 0 0 13px;
    border: 1px solid var(--edge);
    border-radius: 3px;
    color: var(--ink);
    background: var(--card);
    font: 700 9px var(--font-mono);
    text-align: center;
  }
  /* B6: a melody's rows as the white keys of a piano, the home note of the key darker. */
  .name.piano {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    padding-right: 5px;
    border: 1.5px solid var(--edge);
    border-left: 0;
    border-radius: 0 5px 5px 0;
    background: var(--card);
    color: var(--ink);
    font-weight: 700;
  }
  .name.piano.root { background: color-mix(in srgb, var(--ink) 12%, var(--card)); border-color: var(--ink); }
  .header-spacer { min-width: 0; }
  .column-label {
    color: var(--mute);
    font-family: var(--font-mono);
    font-size: 10px;
    line-height: 1;
    text-align: center;
  }
  .cell {
    position: relative;
    height: 28px;
    min-width: 0;
    padding: 0;
    border: 0;
    border-radius: 7px;
    background: var(--cell);
  }
  .dense .cell {
    height: 18px;
    border-radius: 4px;
  }
  .cell.beat { background: var(--beat); }
  .cell.between { background: color-mix(in srgb, var(--cell) 57%, var(--paper)); }
  .cell.on { background: var(--c); }
  .cell.held:not(.tail) { background: color-mix(in srgb, var(--c) 78%, var(--ink)); }
  .cell.held.tail { border-top-left-radius: 0; border-bottom-left-radius: 0; }
  .cell.held.joined { border-top-right-radius: 0; border-bottom-right-radius: 0; }
  .cell.joined::before {
    position: absolute;
    content: '';
    inset: 0 -4px 0 calc(100% - 1px);
    background: var(--c);
    pointer-events: none;
  }
  .dense .cell.joined::before { right: -2px; }
  .cell.picked { outline: 1px solid var(--ink); outline-offset: -1px; }
  .cell.cursor { outline: 1.5px solid var(--ink); outline-offset: -1px; }
  .handle {
    position: absolute;
    z-index: 2;
    inset: 1px 0 1px auto;
    width: 40%;
    max-width: 10px;
    background: var(--ink);
    border: 1px solid var(--paper);
    border-radius: 5px;
    cursor: ew-resize;
    visibility: hidden;
  }
  .cell:is(.highlighted, :hover, :focus-visible, .picked) .handle { visibility: visible; }
  .slides { position: absolute; inset: 0 0 0 calc(var(--lw) + 4px); width: calc(100% - var(--lw) - 4px); height: 100%; pointer-events: none; overflow: visible; }
  .slides path { fill: none; stroke: var(--c); stroke-width: 4px; stroke-linecap: round; }
  .cell.guide::after {
    content: "";
    position: absolute;
    left: 50%;
    top: 50%;
    width: 4px;
    height: 4px;
    margin: -2px 0 0 -2px;
    border-radius: 50%;
    background: var(--mute);
    opacity: 0.6;
  }
  /* The step being heard (B4): a soft hot column; a note being heard gets an ink ring. */
  .cell.now { box-shadow: inset 0 0 0 9px color-mix(in srgb, var(--hot) 22%, transparent); }
  .cell.on.now { box-shadow: 0 0 0 2px var(--ink); }
  .cell:focus-visible { outline-offset: 1px; border-radius: 5px; }
  @media (pointer: coarse) {
    .cell { height: 30px; }
  }
</style>
