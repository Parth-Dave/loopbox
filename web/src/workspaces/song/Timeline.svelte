<!--
  The song as a grid: one row per instrument, one column per bar.
  It scrolls both ways; the bar numbers and instrument names stay put.
  There is no limit on bars or instruments, so only what is on screen is drawn.
  Look: docs/redesign/design-board.html (".tl").
  Effects on the song's bars are drawn over their bars only, each with a tab; the open effect's
  mark is outlined, and its tab and ends drag (docs/redesign/14, effect-drag-board.html).
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { instrument } from '../../core/audio/instruments';
  import { beatsOf, blockAt, blockById, gridOf, trackById, trackName } from '../../core/song/actions';
  import { effect as effectDef } from '../../core/audio/effects/registry';
  import type { Block as SongBlock, Track } from '../../core/song/types';
  import Block, { type BlockFx } from '../../kit/Block.svelte';
  import FxPill from '../../kit/FxPill.svelte';
  import LevelMeter from '../../kit/LevelMeter.svelte';
  import Slider from '../../kit/Slider.svelte';
  import TrackMix from '../mix/TrackMix.svelte';
  import SongFxPill from './SongFxPill.svelte';
  import ViewSwitch from './ViewSwitch.svelte';
  import Gestures from './Gestures.svelte';
  import Overview from './Overview.svelte';
  import type { Section } from '../../core/song/types';
  import { blockPicture } from './picture';
  import { blockMarks, blocksIn, dropNotes, findEffect, landing, placeWords, runOf, songStretch, type FxTarget } from '../../core/song/effects';
  import FxMark from '../../kit/FxMark.svelte';
  import { blockFxWords, outerFxWords, sameTarget } from '../effects/text';
  import { leaveEffect, openEffect } from '../effects/open';
  import { gestures, type DragInfo, type GestureHandlers } from '../../kit/gestures';
  import { input } from '../../kit/input.svelte';
  import { panels } from '../../kit/panels.svelte';
  import { timelineLayout } from '../../kit/timeline-layout';
  import { ms, reducedMotion, settle, T } from '../../kit/motion';
  import { tip } from '../../kit/tooltip.svelte';
  import { cmd } from '../../state/commands';
  import { playback } from '../../state/playback.svelte';
  import { songStore } from '../../state/song.svelte';
  import { ui } from '../../state/ui.svelte';
  import { levelText, MIX_MAX, MIX_MIN } from '../mix/levels';
  import { openAddInstrument, openBarMenu, openBlockMenu, openInstrument, openNotes, openSectionPanel } from './open';

  const song = $derived(songStore.song);
  const phone = $derived(input.layout === 'phone');

  /* ---------- Blocks or Mix (A2, E6) ----------
     What the rows draw lags the switch by a moment: the blocks slide away first, then
     the faders grow from the names. Going back, the blocks slide in. */
  let shown = $state(untrack(() => ui.view));
  let going = $state(false);
  let arriving = $state(false);
  $effect(() => {
    const want = ui.view;
    if (untrack(() => shown) === want) return;
    if (reducedMotion()) {
      shown = want;
      return;
    }
    going = true;
    const t1 = setTimeout(() => {
      going = false;
      shown = want;
      arriving = want === 'blocks';
    }, T.quick);
    const t2 = setTimeout(() => (arriving = false), T.quick + T.move);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  });
  const mixing = $derived(shown === 'mix');
  /** The faders grow out from the instrument names. */
  function grow(_node: Element) {
    if (reducedMotion()) return { duration: ms(T.quick), css: (t: number) => `opacity:${t}` };
    return { duration: T.move, easing: settle, css: (t: number) => `opacity:${t}; transform-origin: left center; transform: scaleX(${0.3 + 0.7 * t})` };
  }
  const loudest = $derived(Math.max(0, ...Object.values(playback.levels)));
  let masterGesture = 0;

  let scroller = $state<HTMLElement | null>(null);
  let head = $state<HTMLElement | null>(null);
  let addButton = $state<HTMLButtonElement | null>(null);
  let view = $state({ left: 0, top: 0, width: typeof innerWidth === 'number' ? Math.min(innerWidth - 28, 1200) : 360, height: 800 });

  /* Sizes from the board: near-square tiles. A phone shows three bars and the "+ Bar" column. */
  const layout = $derived(timelineLayout(phone, view.width, ui.zoom));
  const gap = $derived(layout.gap);
  /** Named sections take a thin row above the bar numbers (C5). */
  const secH = $derived(song.sections?.length && !mixing ? 18 : 0);
  const HEAD = $derived(layout.headHeight + secH);
  const labelW = $derived(layout.labelWidth);
  const barW = $derived(layout.barWidth);
  const rowH = $derived(layout.rowHeight);
  const pitch = $derived(barW + gap);
  const rowPitch = $derived(rowH + gap);

  /* ---------- what is on screen ---------- */

  let frame = 0;
  function measure(): void {
    if (!scroller) return;
    view = { left: scroller.scrollLeft, top: scroller.scrollTop, width: scroller.clientWidth, height: scroller.clientHeight };
  }
  function onScroll(): void {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(measure);
  }
  $effect(() => {
    if (!scroller) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(scroller);
    return () => ro.disconnect();
  });

  const visibleBars = $derived.by(() => {
    const first = Math.max(0, Math.floor((view.left - gap) / pitch) - 1);
    const last = Math.min(song.length - 1, Math.floor((view.left + view.width - labelW) / pitch) + 1);
    const out: number[] = [];
    for (let b = first; b <= last; b++) out.push(b);
    return out;
  });

  const visibleTracks = $derived.by(() => {
    const first = Math.max(0, Math.floor(view.top / rowPitch) - 1);
    const last = Math.min(song.tracks.length - 1, Math.floor((view.top + view.height - HEAD) / rowPitch) + 1);
    const out: { track: Track; row: number }[] = [];
    for (let i = first; i <= last; i++) out.push({ track: song.tracks[i]!, row: i });
    return out;
  });

  interface Cell {
    key: string;
    track: Track;
    row: number;
    /** First bar of the block, or the bar of the empty slot. */
    bar: number;
    span: number;
    ink: string;
    block?: SongBlock;
  }

  const cells = $derived.by(() => {
    const out: Cell[] = [];
    const first = visibleBars[0] ?? 0;
    const last = visibleBars[visibleBars.length - 1] ?? -1;
    for (const { track, row } of visibleTracks) {
      const ink = instrument(track.type).ink;
      let bar = first;
      while (bar <= last) {
        const b = blockAt(track, bar);
        if (b) {
          out.push({ key: b.id, track, row, bar: b.start, span: b.bars, ink, block: b });
          bar = b.start + b.bars;
        } else {
          out.push({ key: track.id + ':' + bar, track, row, bar, span: 1, ink });
          bar += 1;
        }
      }
      // A block being dragged must stay on screen even when its own bar scrolls away.
      if (drag && drag.trackId === track.id && !out.some((c) => c.key === drag!.key)) {
        const b = track.blocks.find((x) => x.id === drag!.key);
        if (b) out.push({ key: b.id, track, row, bar: b.start, span: b.bars, ink, block: b });
      }
    }
    return out;
  });

  /* ---------- effect marks (docs/redesign/effect-marks-board.html) ---------- */

  /** Effects on a block, for its rail. Remembered per block, since blocks are only replaced when they change. */
  const fxRails = new WeakMap<SongBlock, BlockFx | undefined>();
  function fxOf(block: SongBlock): BlockFx | undefined {
    if (!block.fx?.length) return undefined;
    if (fxRails.has(block)) return fxRails.get(block);
    const m = blockMarks(song, block);
    const steps = block.bars * gridOf(song, block);
    const items = [...m.whole.map((u) => ({ type: u.type, from: 0, to: steps })), ...m.spans.map((x) => ({ type: x.type, from: x.from, to: x.to }))];
    const out: BlockFx | undefined = items.length ? { steps, items } : undefined;
    fxRails.set(block, out);
    return out;
  }

  /** Effects on bars of the song, every instrument: each run of bars once (docs/redesign/14). */
  const colRuns = $derived((song.barFx ?? []).filter((f) => effectDef(f.type)).map((f) => ({ id: f.id, type: f.type, from: f.bar, to: f.to ?? f.bar + 1 })));
  /** Effect kinds on the bars where a run starts, for the pill there, in the order they were added. */
  const barFx = $derived.by(() => {
    const out = new Map<number, string[]>();
    for (const f of colRuns) {
      const list = out.get(f.from) ?? [];
      if (!list.includes(f.type)) list.push(f.type);
      out.set(f.from, list);
    }
    return out;
  });
  /** The bar numbers under a run: whether a run starts or ends there, so the dashed cells join up. */
  const barCover = $derived.by(() => {
    const out = new Map<number, { l: boolean; r: boolean }>();
    for (const f of colRuns) {
      for (let b = f.from; b < f.to; b++) {
        const c = out.get(b) ?? { l: false, r: false };
        out.set(b, { l: c.l || b === f.from, r: c.r || b === f.to - 1 });
      }
    }
    return out;
  });
  /** Effects on an instrument's bars: a tint over those bars, with a tab at its start. `all`: every bar. */
  interface Band {
    id: string;
    type: string;
    trackId: string;
    row: number;
    from: number;
    to: number;
    all: boolean;
    ink: string;
    /** Its place among the tabs starting on the same bar. */
    idx: number;
  }
  const bands = $derived.by(() => {
    const out: Band[] = [];
    for (const { track, row } of visibleTracks) {
      const ink = instrument(track.type).ink;
      const at = new Map<number, number>();
      for (const u of track.fx ?? []) {
        if (!effectDef(u.type)) continue;
        const from = u.bar ?? 0;
        const idx = at.get(from) ?? 0;
        at.set(from, idx + 1);
        out.push({ id: u.id, type: u.type, trackId: track.id, row, from, to: u.bar === undefined ? song.length : (u.to ?? u.bar + 1), all: u.bar === undefined, ink, idx });
      }
    }
    return out;
  });
  const typesOf = (list: readonly { type: string }[] | undefined): string[] => [...new Set((list ?? []).filter((u) => effectDef(u.type)).map((u) => u.type))];
  const names = (types: readonly string[]): string => types.map((t) => effectDef(t)?.label ?? t).join(', ');

  /** The kinds of effect on this block being heard now, so their marks turn solid.
      With reduced motion they change once per beat: a mark is solid for the beat it is in. */
  function litOf(block: SongBlock, fx: BlockFx | undefined): string[] {
    if (!fx || !playback.playing || playback.step < 0) return [];
    const bar = playback.bar;
    if (bar < block.start || bar >= block.start + block.bars || !block.on) return [];
    const grid = gridOf(song, block);
    const inBar = Math.floor((playback.step * grid) / Math.max(1, playback.res));
    let from = inBar;
    let to = inBar + 1;
    if (reducedMotion()) {
      const beats = Math.max(1, beatsOf(song));
      const beat = Math.floor((inBar * beats) / grid);
      from = Math.ceil((beat * grid) / beats);
      to = Math.ceil(((beat + 1) * grid) / beats);
    }
    const base = (bar - block.start) * grid;
    return fx.items.filter((f) => f.from < base + to && f.to > base + from).map((f) => f.type);
  }

  /** What a screen reader says about a block, with its own effects. */
  function blockLabel(c: Cell): string {
    const where = `${trackName(song, c.track)}, bar ${c.bar + 1}${c.span > 1 ? ` to ${c.bar + c.span}` : ''}`;
    if (!c.block) return `${where}, empty`;
    const words = c.block.fx?.length ? blockFxWords(song, c.block) : [];
    return words.length ? `${where}, effects: ${words.join('; ')}` : where;
  }
  /** Desktop hover card for a block with effects: its own, then those from further out. */
  function blockHint(c: Cell): string | undefined {
    if (phone || !c.block?.fx?.length) return undefined;
    const own = blockFxWords(song, c.block);
    if (!own.length) return undefined;
    const title = `${trackName(song, c.track)}, bar ${c.bar + 1}${c.span > 1 ? ` to ${c.bar + c.span}` : ''}`;
    return [title, ...own, ...outerFxWords(song, c.track, c.block)].join('\n');
  }

  const allOf = (t: Track): string[] => typesOf((t.fx ?? []).filter((u) => u.bar === undefined));

  /* ---------- the open effect's mark: outline, tab and ends, and dragging them (docs/redesign/14) ---------- */

  const openAt = $derived(ui.openFx && !mixing ? findEffect(song, ui.openFx) : null);
  const openRun = $derived(openAt ? runOf(song, openAt.target) : null);
  /** The bars shown for the open effect: its own, or those an end is being dragged to. */
  const liveRun = $derived(openRun && ui.fxLive && ui.fxLive.id === ui.openFx ? { ...openRun, from: ui.fxLive.from, to: ui.fxLive.to, all: false } : openRun);
  /** Where its mark sits: a run on an instrument's row or on every row (not the whole song, which has none), or a block's rail. */
  const openMark = $derived.by(() => {
    if (!openAt || !liveRun) return null;
    if (liveRun.scope === null && openRun?.all) return null;
    const row = liveRun.scope === null ? -1 : song.tracks.findIndex((t) => t.id === liveRun.scope);
    if (liveRun.scope !== null && row < 0) return null;
    return { row, from: liveRun.from, to: liveRun.to };
  });
  const openRail = $derived.by(() => {
    if (!openAt || openRun || !ui.openFx) return null;
    const st = songStretch(song, ui.openFx);
    if (!st) return null;
    const row = song.tracks.findIndex((t) => t.id === st.trackId);
    return row < 0 ? null : { row, at: st.from, from: Math.floor(st.from + 1e-9), bars: Math.max(1, Math.ceil(st.to - Math.floor(st.from + 1e-9) - 1e-9)) };
  });

  const xOf = (bar: number): number => labelW + gap + bar * pitch;
  const wOf = (from: number, to: number): number => (to - from) * pitch - gap;
  const yOf = (row: number): number => HEAD + gap + row * rowPitch;
  /** Top and height of a mark: one row, or every row (row -1). */
  const rowsOf = (row: number): { top: number; height: number } =>
    row < 0 ? { top: yOf(0), height: song.tracks.length * rowPitch - gap } : { top: yOf(row), height: rowH };

  /** The open effect's bars on the song, as words: "Bars 3–8". */
  const barsLabel = (from: number, to: number): string => (to - from > 1 ? `Bars ${from + 1}–${to}` : `Bar ${from + 1}`);

  /** Opens an effect from its tab or rail mark. On desktop it opens in the side panel (E6). */
  function openFxFrom(id: string, el: HTMLElement | null): void {
    if (ui.openFx === id) return;
    openEffect(id, { anchor: el });
  }
  function tabEl(id: string): HTMLElement | null {
    return scroller?.querySelector<HTMLElement>(`[data-fx-tab="${id}"]`) ?? null;
  }

  /* Dragging an end (rule 2): at once, no hold, like the loop's ends; it snaps to bars. */
  let cancelled = false;
  function endGesture(end: 'from' | 'to'): GestureHandlers {
    return {
      dragAtOnce: true,
      grab: true,
      onDragStart: () => {
        if (!openRun || !ui.openFx) return;
        cancelled = false;
        if (phone) panels.peek();
        ui.fxLive = { id: ui.openFx, from: openRun.from, to: openRun.to, end };
      },
      onDragMove: (d) => {
        const l = ui.fxLive;
        if (!l || !scroller) return;
        edgeScroll(d.x, d.y);
        const line = lineUnder(d.x);
        ui.fxLive = end === 'from' ? { ...l, from: Math.max(0, Math.min(l.to - 1, line)) } : { ...l, to: Math.min(song.length, Math.max(l.from + 1, line)) };
      },
      onDragEnd: (_d, lost) => {
        const l = ui.fxLive;
        ui.fxLive = null;
        if (!l || lost || cancelled || !openRun) return;
        if (l.from === openRun.from && l.to === openRun.to) return;
        cmd.setEffectRun(l.id, l.from, l.to);
      },
    };
  }
  function nudgeEnd(e: KeyboardEvent, end: 'from' | 'to'): void {
    const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!by || !openRun || !ui.openFx) return;
    e.preventDefault();
    e.stopPropagation();
    const from = end === 'from' ? Math.max(0, Math.min(openRun.to - 1, openRun.from + by)) : openRun.from;
    const to = end === 'to' ? Math.min(song.length, Math.max(openRun.from + 1, openRun.to + by)) : openRun.to;
    if (from !== openRun.from || to !== openRun.to) cmd.setEffectRun(ui.openFx, from, to);
  }

  /* Dragging the tab or the rail mark (rule 5, E4): hold until the ring fills, then drag (touch);
     press and move (mouse). It copies, as a block drag does; Alt as you let go moves it. */
  interface FxDrag {
    id: string;
    /** Bars between where it was grabbed and its first bar. */
    grab: number;
    /** The pointer, in the song's own coordinates, for the lifted tab. */
    x: number;
    y: number;
    /** Where it would land: null over a place that cannot take it, or where it started. */
    target: FxTarget | null;
    /** Over a place that cannot take it ("Nothing plays here"). */
    nothing: boolean;
    alt: boolean;
  }
  let fxDrag = $state<FxDrag | null>(null);

  /** The instrument row under a screen y, or null over the bar numbers (every instrument). */
  function rowUnder(y: number): number | null {
    if (!scroller) return 0;
    const r = scroller.getBoundingClientRect();
    if (y - r.top < HEAD) return null;
    const yy = y - r.top + scroller.scrollTop - HEAD - gap / 2;
    return Math.max(0, Math.min(song.tracks.length - 1, Math.floor(yy / rowPitch)));
  }
  function edgeScroll(x: number, y: number): void {
    if (!scroller) return;
    const r = scroller.getBoundingClientRect();
    if (x > r.right - 40) scroller.scrollLeft += 16;
    else if (x < r.left + labelW + 40) scroller.scrollLeft -= 16;
    // On a phone the open effect's sheet is the song's lower edge.
    const sheet = phone ? document.querySelector('[data-panel]')?.getBoundingClientRect().top : undefined;
    if (y > Math.min(r.bottom, sheet ?? Infinity) - 30) scroller.scrollTop += 12;
    else if (y < r.top + HEAD + 20 && y > r.top + HEAD) scroller.scrollTop -= 12;
  }
  /** The first bar of the open effect, for where it was grabbed. */
  const openFrom = $derived(openRun ? openRun.from : openRail ? openRail.from : 0);

  function tabGesture(id: string): GestureHandlers {
    const open = ui.openFx === id;
    if (!open) return { onTap: () => openFxFrom(id, tabEl(id)), onHold: () => openFxFrom(id, tabEl(id)) };
    return {
      grab: true,
      onDragStart: (d) => {
        if (!scroller) return;
        cancelled = false;
        if (phone) panels.peek();
        const r = scroller.getBoundingClientRect();
        fxDrag = {
          id,
          grab: Math.max(0, barUnder(d.x - d.dx) - openFrom),
          x: d.x - r.left + scroller.scrollLeft,
          y: d.y - r.top + scroller.scrollTop,
          target: null,
          nothing: false,
          alt: !!d.alt,
        };
      },
      onDragMove: (d) => {
        const g = fxDrag;
        if (!g || !scroller) return;
        edgeScroll(d.x, d.y);
        const r = scroller.getBoundingClientRect();
        const row = rowUnder(d.y);
        const scope = row === null ? null : (song.tracks[row]?.id ?? null);
        const at = landing(song, g.id, scope, Math.max(0, barUnder(d.x) - g.grab));
        const here = findEffect(song, g.id);
        const same = !!at && !!here && sameTarget(at, here.target);
        fxDrag = { ...g, x: d.x - r.left + scroller.scrollLeft, y: d.y - r.top + scroller.scrollTop, target: same ? null : at, nothing: !at, alt: !!d.alt };
      },
      onDragEnd: (d, lost) => {
        const g = fxDrag;
        fxDrag = null;
        if (!g || lost || cancelled || !g.target) return;
        if (d.alt) {
          cmd.moveEffect(g.id, g.target);
          return;
        }
        cmd.copyEffectTo(g.id, g.target);
        if ('trackId' in g.target) ui.fxCopied = { id: g.id, trackId: g.target.trackId, n: (ui.fxCopied?.n ?? 0) + 1 };
      },
    };
  }

  // Esc while dragging an effect or one of its ends: nothing changes.
  $effect(() => {
    if (!fxDrag && !ui.fxLive) return;
    const key = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      cancelled = true;
      fxDrag = null;
      ui.fxLive = null;
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });

  /** Where the dragged effect would land, as an outline: its bars on a row, or on every row. */
  const dropBox = $derived.by(() => {
    const t = fxDrag?.target;
    if (!t) return null;
    const run = runOf(song, t);
    if (run) return { row: run.scope === null ? -1 : song.tracks.findIndex((x) => x.id === run.scope), from: run.from, to: run.to };
    if (!('blockId' in t)) return null;
    const row = song.tracks.findIndex((x) => x.id === t.trackId);
    const tr = song.tracks[row];
    const b = tr && blockById(tr, t.blockId);
    if (!b) return null;
    if (t.level === 'block') return { row, from: b.start, to: b.start + b.bars };
    const bar = t.level === 'bar' ? b.start + t.barInBlock : b.start + Math.floor(t.step / gridOf(song, b));
    return { row, from: bar, to: bar + 1 };
  });
  /** The words beside it: what letting go does, what it replaces, what still wins there. */
  const dropWords = $derived.by(() => {
    const g = fxDrag;
    if (!g) return null;
    if (g.nothing) return { title: 'Nothing plays here', lines: [] as string[], warn: false };
    if (!g.target) return null;
    const n = dropNotes(song, g.id, g.target);
    const lines: string[] = [];
    if (!phone && !g.alt) lines.push('Alt: move instead');
    if (n.replaces) lines.push(n.replaces);
    else if (n.joins) lines.push(n.joins);
    if (n.stillWins) lines.push(n.stillWins);
    return { title: `${g.alt ? 'Move' : 'Copy'} · ${placeWords(song, g.target)}`, lines, warn: !!n.replaces };
  });

  /* Keys on the focused tab (desktop): ← → a bar, ↑ ↓ an instrument (↑ from the top: every
     instrument), D copies it to the next bars, Delete removes it. */
  function tabKeys(e: KeyboardEvent, id: string): void {
    if (ui.openFx !== id || !openAt) return;
    const run = openRun;
    const scope = run ? run.scope : 'trackId' in openAt.target ? openAt.target.trackId : null;
    const from = run ? run.from : (openRail?.from ?? 0);
    const len = run ? (run.all ? song.length : run.to - run.from) : (openRail?.bars ?? 1);
    const rowIdx = scope === null ? -1 : song.tracks.findIndex((t) => t.id === scope);
    let to: FxTarget | null = null;
    let copy = false;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') to = landing(song, id, scope, from + (e.key === 'ArrowLeft' ? -1 : 1));
    else if (e.key === 'ArrowUp') to = landing(song, id, rowIdx <= 0 ? null : song.tracks[rowIdx - 1]!.id, from);
    else if (e.key === 'ArrowDown') {
      const next = song.tracks[rowIdx + 1];
      if (next) to = landing(song, id, next.id, from);
    } else if (e.key === 'd' || e.key === 'D') {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      to = landing(song, id, scope, from + len);
      copy = true;
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      cmd.removeEffect(id);
      leaveEffect();
      return;
    } else return;
    e.preventDefault();
    e.stopPropagation();
    if (!to || sameTarget(to, openAt.target)) return;
    if (copy) cmd.copyEffectTo(id, to);
    else cmd.moveEffect(id, to);
    requestAnimationFrame(() => tabEl(id)?.focus());
  }

  /* Phone: the open effect's sheet covers the lower part of the song. The song gets room to
     scroll, and the open mark is brought up above the sheet (frame 1). */
  const roomUnder = $derived(phone && !!openAt && !mixing);
  const openRow = $derived(openMark ? openMark.row : openRail ? openRail.row : null);
  $effect(() => {
    const row = openRow;
    if (!phone || row === null || !ui.openFx) return;
    const t = setTimeout(() => {
      if (!scroller) return;
      const r = scroller.getBoundingClientRect();
      const sheet = document.querySelector('[data-panel]')?.getBoundingClientRect();
      const room = (sheet ? Math.min(sheet.top, r.bottom) : r.bottom) - r.top;
      // In the song's own coordinates: the mark, and what shows between the bar numbers and the sheet.
      const top = row < 0 ? HEAD : yOf(row);
      const bottom = top + rowH;
      let to = scroller.scrollTop;
      if (bottom + 12 > to + room) to = bottom + 12 - room;
      if (top - 14 < to + HEAD) to = top - 14 - HEAD;
      to = Math.max(0, to);
      if (to !== scroller.scrollTop) scroller.scrollTo({ top: to, behavior: reducedMotion() ? 'auto' : 'smooth' });
    }, T.move + 40);
    return () => clearTimeout(t);
  });

  const TAB_HELP = 'This effect, on these bars. Hold it (or press and drag) to copy it to other bars or another instrument; drop it on the bar numbers for every instrument.';
  const RAIL_HELP = "This effect, on these notes. Hold it (or press and drag) onto another block to copy it there, keeping its kind; drop it on the bar numbers for every instrument.";
  const ENDS = ['from', 'to'] as const;
  const END_HELP = 'Where the effect starts and stops. Drag an end, or use the arrow keys, to cover fewer or more bars.';

  /** The instrument pill opens the instrument at its effects. */
  function showTrackFx(trackId: string): void {
    openInstrument(trackId, 'effects');
  }

  function cellEl(trackId: string, bar: number): HTMLElement | null {
    return scroller?.querySelector<HTMLElement>(`[data-cell="${trackId}:${bar}"]`) ?? null;
  }

  /* ---------- pressing blocks ---------- */

  /** A block that has been held and is ready to be dragged. */
  let lifted = $state<string | null>(null);
  let drag = $state<{ key: string; trackId: string; row: number; from: number; bars: number; grab: number; dx: number; to: number | null; scroll0: number } | null>(null);

  function barUnder(x: number): number {
    if (!scroller) return 0;
    const r = scroller.getBoundingClientRect();
    return Math.floor((x - r.left + scroller.scrollLeft - labelW - gap / 2) / pitch);
  }

  function startDrag(c: Cell, d: DragInfo): void {
    if (!scroller) return;
    ui.select(c.track.id, c.bar);
    drag = {
      key: c.key, trackId: c.track.id, row: c.row, from: c.bar, bars: c.span,
      grab: Math.max(0, Math.min(c.span - 1, barUnder(d.x - d.dx) - c.bar)),
      dx: 0, to: null, scroll0: scroller.scrollLeft,
    };
  }

  function moveDrag(d: DragInfo): void {
    if (!drag || !scroller) return;
    const r = scroller.getBoundingClientRect();
    if (d.x > r.right - 40) scroller.scrollLeft += 16;
    else if (d.x < r.left + labelW + 40) scroller.scrollLeft -= 16;
    let to: number | null = Math.max(0, Math.min(song.length, barUnder(d.x) - drag.grab));
    // A copy cannot land on its own source.
    if (to < drag.from + drag.bars && to + drag.bars > drag.from) to = null;
    drag = { ...drag, dx: d.dx + scroller.scrollLeft - drag.scroll0, to };
  }

  function endDrag(_d: DragInfo, cancelled: boolean): void {
    const g = drag;
    drag = null;
    lifted = null;
    if (!g || cancelled || g.to === null) return;
    cmd.copyTo(g.trackId, g.from, g.to);
  }

  function blockGesture(c: Cell): GestureHandlers {
    const id = c.track.id;
    const bar = c.bar;
    if (!c.block) {
      return {
        onTap: () => {
          if (ui.picking || shiftTap) return;
          cmd.fill(id, bar);
        },
        onFlickUp: () => cmd.newIdea(id, bar),
        onMenu: () => openBlockMenu(id, bar, cellEl(id, bar)),
      };
    }
    return {
      // FLOW-02/03: a phone has no hover, so a tap both selects and mutes. With a mouse a click only selects.
      onTap: () => {
        // C6: with Select on (phone) or Shift held (mouse), a press adds the block to the pick.
        if (ui.picking || shiftTap) {
          ui.togglePick(id, bar, c.bar);
          return;
        }
        ui.select(id, bar);
        if (phone) cmd.toggle(id, bar);
      },
      onHoldStart: () => (lifted = c.key),
      onHoldEnd: () => (lifted = null),
      onHold: () => openNotes(id, bar, cellEl(id, bar)),
      onFlickUp: () => cmd.newIdea(id, bar),
      onMenu: () => openBlockMenu(id, bar, cellEl(id, bar)),
      onDragStart: (d) => startDrag(c, d),
      onDragMove: moveDrag,
      onDragEnd: endDrag,
    };
  }

  function barEl(bar: number): HTMLElement | null {
    return scroller?.querySelector<HTMLElement>(`[data-bar="${bar}"]`) ?? null;
  }
  function barGesture(bar: number): GestureHandlers {
    return {
      onTap: () => cmd.jump(bar),
      onHold: () => openBarMenu(bar, barEl(bar)),
      onMenu: () => openBarMenu(bar, barEl(bar)),
    };
  }

  function isSelected(c: Cell): boolean {
    const s = ui.selected;
    return !!s && s.trackId === c.track.id && s.bar >= c.bar && s.bar < c.bar + c.span;
  }

  /** The picked block, for the ring that travels to it (E5). With several picked, each has its own ring. */
  const picked = $derived(ui.many.length ? null : (cells.find((c) => isSelected(c)) ?? null));
  const manyKeys = $derived(new Set(ui.many.map((s) => s.trackId + ':' + s.bar)));
  /** Where copies of an effect would land, while the pointer is on a Copy to chip (docs/redesign/13, rule 7). */
  const previews = $derived.by(() => {
    const pv = ui.fxPreview;
    if (!pv) return [];
    const out: { key: string; row: number; from: number; to: number }[] = [];
    for (const id of pv.trackIds) {
      const row = song.tracks.findIndex((t) => t.id === id);
      const t = song.tracks[row];
      if (!t) continue;
      for (const b of blocksIn(t, pv.from, pv.to)) {
        out.push({ key: b.id, row, from: Math.max(b.start, pv.from), to: Math.min(b.start + b.bars, pv.to) });
      }
    }
    return out;
  });
  const pickedMany = $derived(ui.many.length ? cells.filter((c) => c.block && manyKeys.has(c.track.id + ':' + c.bar)) : []);
  /** Shift was held when this press started (desktop: add to the pick). */
  let shiftTap = false;

  /* ---------- named sections (C5) ---------- */
  /** Each section gets its own band colour, in turn (board frame p-long). */
  const SECTION_INKS = ['sage', 'rose', 'marigold', 'cobalt', 'violet', 'orange'] as const;
  const sectionLooping = (s: Section): boolean => playback.loop?.start === s.start && playback.loop?.bars === s.bars;
  function sectionGesture(s: Section): GestureHandlers {
    const el = (): HTMLElement | null => scroller?.querySelector<HTMLElement>(`[data-section="${s.start}"]`) ?? null;
    return {
      onTap: () => playback.setLoop(sectionLooping(s) ? null : { start: s.start, bars: s.bars }),
      onHold: () => openSectionPanel(s.start, el()),
      onMenu: () => openSectionPanel(s.start, el()),
    };
  }

  function cellStyle(c: Cell): string {
    const at = `grid-column: ${c.bar + 2} / span ${c.span}; grid-row: ${c.row + 2};`;
    return drag && drag.key === c.key ? `${at} translate: ${drag.dx}px -5px;` : lifted === c.key ? `${at} translate: 0 -5px;` : at;
  }

  const two = (n: number): string => (n < 10 ? '0' : '') + n;

  const BLOCK_HELP = $derived(
    phone
      ? 'One bar of this instrument. Tap it to mute or unmute it. Hold it to change its notes. Flick it up for a surprise pattern. Hold, then drag, to copy it to another bar.'
      : 'One bar of this instrument. Click to pick it: its notes show on the right. M mutes it, R writes a surprise pattern, and dragging copies it to another bar.',
  );
  const EMPTY_HELP = 'Nothing plays here yet. Press it to repeat what this instrument was playing before, or use Surprise me for something fresh.';

  /* ---------- the loop bracket (C3) ----------
     Over the bar numbers: which bars play round. Its two handles drag to loop fewer bars;
     its label, when a loop is set, goes back to the whole song. */
  let loopDrag = $state<{ start: number; end: number } | null>(null);
  const loopShown = $derived.by(() => {
    if (loopDrag) return loopDrag;
    const l = playback.loop;
    if (!l) return { start: 0, end: song.length - 1 };
    const start = Math.min(l.start, song.length - 1);
    return { start, end: Math.min(song.length - 1, l.start + l.bars - 1) };
  });
  const loopWords = $derived(`LOOP ${two(loopShown.start + 1)}${loopShown.end > loopShown.start ? '–' + two(loopShown.end + 1) : ''}`);

  /** The bar line nearest to a screen x, counting from 0 at the start of bar 1. */
  function lineUnder(x: number): number {
    if (!scroller) return 0;
    const r = scroller.getBoundingClientRect();
    return Math.round((x - r.left + scroller.scrollLeft - labelW - gap / 2) / pitch);
  }
  function commitLoop(start: number, end: number): void {
    playback.setLoop(start === 0 && end === song.length - 1 ? null : { start, bars: end - start + 1 });
  }
  function grabEdge(e: PointerEvent, edge: 'start' | 'end'): void {
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    loopDrag = { ...loopShown };
    const move = (ev: PointerEvent): void => {
      if (!loopDrag) return;
      const line = lineUnder(ev.clientX);
      loopDrag =
        edge === 'start'
          ? { start: Math.max(0, Math.min(loopDrag.end, line)), end: loopDrag.end }
          : { start: loopDrag.start, end: Math.min(song.length - 1, Math.max(loopDrag.start, line - 1)) };
    };
    const up = (): void => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      const d = loopDrag;
      loopDrag = null;
      if (d) commitLoop(d.start, d.end);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  function nudgeEdge(e: KeyboardEvent, edge: 'start' | 'end'): void {
    const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    const { start, end } = loopShown;
    if (edge === 'start') commitLoop(Math.max(0, Math.min(end, start + by)), end);
    else commitLoop(start, Math.min(song.length - 1, Math.max(start, end + by)));
  }

  /** D6: under a short song a phone shows the gestures as pictures. They fade as the song grows. */
  const blockCount = $derived(song.tracks.reduce((n, t) => n + t.blocks.length, 0));
  const teaching = $derived(phone && ui.teach && !mixing && blockCount <= 4);
  const teachFade = $derived(blockCount <= 2 ? 1 : blockCount === 3 ? 0.7 : 0.4);

  /** The beats of a bar, for the small marks under its number (C4). */
  const beatCount = $derived(beatsOf(song));

  /* ---------- keeping things in view ---------- */

  let touched = 0;

  /** Scroll so that this slot can be seen, allowing for the fixed names and numbers. */
  function reveal(row: number, bar: number, smooth = false): void {
    if (!scroller) return;
    const x = bar * pitch;
    const y = row * rowPitch;
    let left = scroller.scrollLeft;
    let top = scroller.scrollTop;
    const roomX = scroller.clientWidth - labelW - gap;
    const roomY = scroller.clientHeight - HEAD - gap;
    if (x < left) left = x;
    else if (x + barW > left + roomX) left = x + barW - roomX + gap;
    if (y < top) top = y;
    else if (y + rowH > top + roomY) top = y + rowH - roomY + gap;
    if (left !== scroller.scrollLeft || top !== scroller.scrollTop) {
      scroller.scrollTo({ left, top, behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
    }
  }

  // The selection moved (keyboard arrows, a new instrument): bring it into view.
  $effect(() => {
    const s = ui.selected;
    if (!s) return;
    untrack(() => {
      const row = song.tracks.findIndex((t) => t.id === s.trackId);
      if (row >= 0) reveal(row, s.bar, true);
    });
  });

  // A bar was added: show it. Another song opened: start at its first bar.
  let lastLength = untrack(() => song.length);
  let lastOpened = untrack(() => songStore.opened);
  $effect(() => {
    const n = song.length;
    const opened = songStore.opened;
    if (opened !== lastOpened) {
      lastOpened = opened;
      lastLength = n;
      scroller?.scrollTo({ left: 0, top: 0 });
      return;
    }
    if (n > lastLength && scroller) {
      const el = scroller;
      requestAnimationFrame(() => el.scrollTo({ left: el.scrollWidth, behavior: reducedMotion() ? 'auto' : 'smooth' }));
    }
    lastLength = n;
  });

  /* ---------- playhead ---------- */

  /* The line is placed every screen frame from the audio clock (playback.position()), so it
     moves at an even speed whatever the timing of the step callbacks, and swing does not
     make it lurch. With reduced motion it moves once per beat instead of gliding. */
  $effect(() => {
    const el = head;
    if (!el) return;
    if (!playback.playing) {
      el.style.opacity = '0';
      return;
    }
    let frame = 0;
    let lastBar = -1;
    const draw = (): void => {
      frame = requestAnimationFrame(draw);
      const pos = playback.position();
      if (pos === null) {
        el.style.opacity = '0';
        return;
      }
      const bar = Math.floor(pos);
      const still = reducedMotion();
      const beats = songStore.song.prog.length || 4;
      const frac = still ? Math.floor((pos - bar) * beats) / beats : pos - bar;
      el.style.opacity = '1';
      el.style.transform = `translateX(${(labelW + gap + bar * pitch + frac * barW).toFixed(2)}px)`;
      if (bar === lastBar) return;
      // A new bar: follow the music, unless the person is busy scrolling or dragging.
      lastBar = bar;
      if (!drag && performance.now() - touched > 2500 && scroller) {
        const left = bar * pitch;
        const room = scroller.clientWidth - labelW - gap;
        if (left < scroller.scrollLeft || left + barW > scroller.scrollLeft + room) {
          scroller.scrollTo({ left: Math.max(0, left - gap), behavior: still ? 'auto' : 'smooth' });
        }
      }
    };
    // First draw on the next frame, outside this effect, so sizes read while drawing do not restart it.
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  });
</script>

<div class="tl">
{#if !mixing}
  <Overview {scroller} left={view.left} width={view.width} {labelW} {pitch} {phone} />
{/if}
<!-- Only notes when the person last touched the song, so following the playhead does not fight their scrolling. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="scroller"
  class:phone
  bind:this={scroller}
  onscroll={onScroll}
  onpointerdowncapture={(e) => {
    touched = performance.now();
    shiftTap = e.shiftKey;
  }}
  onwheel={() => (touched = performance.now())}
  data-timeline
  tabindex="-1"
>
  <div
    class="canvas"
    role="group"
    aria-label="Song"
    style:gap="{gap}px"
    class:going
    class:arriving
    class:mixing
    style:--sec-h="{secH}px"
    style:padding-bottom={roomUnder ? '46dvh' : undefined}
    style:grid-template-columns={mixing ? `${labelW}px minmax(0, 1fr)` : `${labelW}px repeat(${song.length}, ${barW}px) ${barW}px`}
    style:grid-template-rows="{HEAD}px repeat({song.tracks.length}, {rowH}px){mixing ? ` ${rowH}px` : ''} auto"
  >
    <div class="back top"></div>
    <div class="back side"></div>
    <div class="corner">
      {#if phone}<ViewSwitch {phone} />{/if}
      {#if !phone}<SongFxPill />{/if}
    </div>

    {#if mixing}
      <div class="scale t-data" style:grid-column="2" aria-hidden="true"><span>quiet</span><span>loud</span></div>
    {/if}

    {#each mixing ? [] : visibleBars as bar (bar)}
      {@const bfx = barFx.get(bar)}
      {@const cov = barCover.get(bar)}
      <button
        type="button"
        class="num t-slab"
        class:fx={!!cov}
        class:fxl={!!cov?.l}
        class:fxr={!!cov?.r}
        style:margin-bottom={cov ? `-${gap}px` : undefined}
        style:padding-bottom={cov ? `${gap}px` : undefined}
        style:margin-right={cov && !cov.r ? `-${gap}px` : undefined}
        style:padding-right={cov && !cov.r ? `${gap}px` : undefined}
        class:now={playback.playing && playback.bar === bar}
        class:next={playback.next === bar}
        style:grid-column={bar + 2}
        aria-label="Bar {bar + 1}"
        data-bar={bar}
        data-help="A bar: one short stretch of the song, {beatsOf(song)} beat{beatsOf(song) === 1 ? '' : 's'} long. Press its number to play from there. Hold it (or right-click) to remove the bar."
        data-help-title="Bar {bar + 1}"
        use:gestures={barGesture(bar)}
        use:tip={'Click to play from here. Right-click for more.'}
      ><span class="n">{two(bar + 1)}</span><span class="tk" aria-hidden="true">{#each Array.from({ length: beatCount }) as _, k (k)}<i class:on={playback.playing && playback.bar === bar && playback.beat === k}></i>{/each}</span></button>
      {#if bfx}
        <span class="barpill" style:grid-column={bar + 2} style:margin-bottom={`-${gap}px`} style:padding-bottom={`${gap}px`}>
          <FxPill
            markOf={effectDef}
            types={bfx}
            lit={playback.playing && playback.bar === bar}
            label="Bar {bar + 1}, effects on every instrument: {names(bfx)}"
            hint={'Effects on this bar'}
            data-bar-fx={bar}
            data-help="Effects on bars of the song, heard on every instrument. The dashed band shows the bars they cover. Press to change them."
            data-help-title="Effects on bar {bar + 1}"
            onclick={(e) => openBarMenu(bar, barEl(bar) ?? e.currentTarget)}
          />
        </span>
      {/if}
    {/each}
    {#each mixing ? [] : colRuns as f (f.id)}
      <div
        class="cband"
        class:lit={playback.playing && playback.bar >= f.from && playback.bar < f.to}
        style:grid-column="{f.from + 2} / span {f.to - f.from}"
        style:grid-row="2 / span {song.tracks.length}"
        aria-hidden="true"
      ></div>
    {/each}

    {#if !mixing}
      <div
        class="loopb"
        class:set={!!playback.loop || !!loopDrag}
        style:grid-column="{loopShown.start + 2} / span {loopShown.end - loopShown.start + 1}"
        data-loop-bracket
        data-help="The bars that play round and round. Drag either end to loop fewer bars; press the label to loop the whole song again."
        data-help-title="Loop"
      >
        <!-- L10: the whole song loops without saying so; the label shows once fewer bars loop. -->
        {#if playback.loop}
          <button type="button" class="lt t-data" aria-label="Loop the whole song" data-loop-clear onclick={() => playback.setLoop(null)}>{loopWords} ×</button>
        {:else if loopDrag}
          <span class="lt t-data">{loopWords}</span>
        {/if}
        <button
          type="button"
          class="hd start"
          aria-label="Loop starts at bar {loopShown.start + 1}. Drag, or use the arrow keys"
          data-loop-edge="start"
          onpointerdown={(e) => grabEdge(e, 'start')}
          onkeydown={(e) => nudgeEdge(e, 'start')}
        ></button>
        <button
          type="button"
          class="hd end"
          aria-label="Loop ends at bar {loopShown.end + 1}. Drag, or use the arrow keys"
          data-loop-edge="end"
          onpointerdown={(e) => grabEdge(e, 'end')}
          onkeydown={(e) => nudgeEdge(e, 'end')}
        ></button>
      </div>
      {#each song.sections ?? [] as s, i (s.start)}
        <button
          type="button"
          class="sec t-data"
          style:--c="var(--t-{SECTION_INKS[i % SECTION_INKS.length]})"
          class:on={sectionLooping(s)}
          style:grid-column="{s.start + 2} / span {s.bars}"
          data-section={s.start}
          aria-label="{s.name}, bars {s.start + 1} to {s.start + s.bars}. Press to loop it"
          aria-pressed={sectionLooping(s)}
          data-help="A named part of the song. Press it to loop just these bars, press again for the whole song. Hold it (or right-click) to rename it or change its length."
          data-help-title={s.name}
          use:gestures={sectionGesture(s)}
          use:tip={'Click to loop. Right-click to rename.'}
        >{s.name}{#if s.bars >= 3 && ui.zoom !== 'far'}<span class="sb"> · bars {two(s.start + 1)}–{two(s.start + s.bars)}</span>{/if}</button>
      {/each}
    {/if}

    {#each visibleTracks as { track, row } (track.id)}
      {@const ink = instrument(track.type).ink}
      {@const tfx = allOf(track)}
      <!-- The whole cell opens the sound picker (the name button stretches over it); the effect pill sits on top. -->
      <div
        class="label"
        class:fx={tfx.length > 0}
        style:grid-row={row + 2}
        style:--c="var(--t-{ink})"
        style:margin-right={tfx.length ? `-${gap}px` : undefined}
        style:padding-right={tfx.length ? `${gap}px` : undefined}
      >
        <button
          type="button"
          class="lname"
          data-track={track.id}
          data-open={'instrument:' + track.id}
          data-help="An instrument: one row of the song. Press its name to open it: its sound, its volume, and effects on all of it."
          data-help-title={trackName(song, track)}
          aria-label="{trackName(song, track)} {track.soundName ?? 'Custom'}: open the instrument"
          onclick={() => openInstrument(track.id)}
          use:tip={'Sound, volume and effects'}
        >
          <span class="name"><i class="sw" data-ink={ink}></i><span>{trackName(song, track)} <small>{track.soundName ?? 'Custom'}</small></span></span>
        </button>
        {#if tfx.length}
          <FxPill
            markOf={effectDef}
            types={tfx}
            {ink}
            lit={playback.playing && !!blockAt(track, playback.bar)?.on}
            label="Effects on all of {trackName(song, track)}: {names(tfx)}"
            hint={'Effects on this instrument'}
            data-track-fx={track.id}
            data-help="Effects on everything this instrument plays. Its row is tinted to show it. Press to change them in Sounds."
            data-help-title="Effects on {trackName(song, track)}"
            onclick={() => showTrackFx(track.id)}
          />
        {/if}
        {#if mixing}
          <!-- in Mix the fader is beside the name -->
        {:else if phone}
          <LevelMeter level={playback.levels[track.id] ?? 0} {ink} segments={6} />
        {:else}
          <TrackMix trackId={track.id} size="mini" />
        {/if}
      </div>
      {#if mixing}
        <div class="mixrow" style:grid-row={row + 2} style:grid-column="2" in:grow>
          <TrackMix trackId={track.id} size="row" />
        </div>
      {/if}
      {#if tfx.length && !mixing}
        <div class="rband" style:grid-row={row + 2} style:grid-column="2 / span {song.length}" style:--c="var(--t-{ink})" aria-hidden="true"></div>
      {/if}
    {/each}
    {#each mixing ? [] : bands.filter((b) => !b.all) as b (b.id)}
      <div class="rband run" style:grid-row={b.row + 2} style:grid-column="{b.from + 2} / span {b.to - b.from}" style:--c="var(--t-{b.ink})" aria-hidden="true"></div>
    {/each}

    {#if mixing}
      <div class="label song" style:grid-row={song.tracks.length + 2}>
        <span class="name"><span>Whole song <small>{levelText(song.master ?? 0)}</small></span></span>
      </div>
      <div class="mixrow" style:grid-row={song.tracks.length + 2} style:grid-column="2" in:grow data-mix-song>
        <div class="songmix">
          <div class="f">
            <Slider
              label="Whole song volume"
              compact
              value={song.master ?? 0}
              min={MIX_MIN}
              max={MIX_MAX}
              step={1}
              display={levelText(song.master ?? 0)}
              help="How loud the whole song is. If it sounds harsh or crackly, turn this down."
              onstart={() => (masterGesture += 1)}
              oninput={(v) => cmd.setMaster(v, String(masterGesture))}
            />
          </div>
          <LevelMeter level={loudest} />
          {#if phone}<SongFxPill />{/if}
        </div>
      </div>
    {/if}

    {#if picked && !mixing}
      <div
        class="ring"
        class:lifting={lifted === picked.key || drag?.key === picked.key}
        style:left="{labelW + gap + picked.bar * pitch}px"
        style:top="{HEAD + gap + picked.row * rowPitch}px"
        style:width="{picked.span * barW + (picked.span - 1) * gap}px"
        style:height="{rowH}px"
        aria-hidden="true"
        data-ring
      ></div>
    {/if}

    {#each mixing ? [] : previews as p (p.key)}
      <div
        class="pv"
        style:left="{labelW + gap + p.from * pitch}px"
        style:top="{HEAD + gap + p.row * rowPitch}px"
        style:width="{(p.to - p.from) * pitch - gap}px"
        style:height="{rowH}px"
        aria-hidden="true"
        data-fx-preview
      ></div>
    {/each}

    {#each mixing ? [] : pickedMany as c (c.key)}
      <div
        class="ring many"
        style:left="{labelW + gap + c.bar * pitch}px"
        style:top="{HEAD + gap + c.row * rowPitch}px"
        style:width="{c.span * barW + (c.span - 1) * gap}px"
        style:height="{rowH}px"
        aria-hidden="true"
        data-many-ring
      ></div>
    {/each}

    {#each mixing ? [] : cells as c (c.key)}
      <Block
        ink={c.ink}
        empty={!c.block}
        muted={!!c.block && !c.block.on}
        selected={isSelected(c)}
        pulse={ui.pulse.spots.some((s) => s.trackId === c.track.id && s.bar >= c.bar && s.bar < c.bar + c.span) ? ui.pulse.n : 0}
        waiting={!!c.block && playback.waiting.includes(c.block.id)}
        lifted={lifted === c.key || drag?.key === c.key}
        target={!c.block && !!drag && drag.trackId === c.track.id}
        kick={c.block ? (playback.kicks[c.block.id] ?? 0) : 0}
        marks={c.block && ui.zoom !== 'far' ? blockPicture(c.block, c.track) : undefined}
        fx={c.block ? fxOf(c.block) : undefined}
        markOf={effectDef}
        width={c.span * barW + (c.span - 1) * gap}
        lit={c.block ? litOf(c.block, fxOf(c.block)) : []}
        hint={blockHint(c)}
        label={blockLabel(c)}
        cell="{c.track.id}:{c.bar}"
        help={c.block ? BLOCK_HELP : EMPTY_HELP}
        style={cellStyle(c)}
        gesture={blockGesture(c)}
        onfocus={(e) => {
          // Keyboard focus picks the block. A press picks it in its own handler, after the press is done,
          // so the layout does not change under a finger mid-tap.
          if ((e.currentTarget as HTMLElement).matches(':focus-visible')) ui.select(c.track.id, c.bar);
        }}
      >
        {#snippet actions()}
          {#if !phone && c.block}
            <button type="button" aria-label={c.block.on ? 'Mute' : 'Unmute'} use:tip={'Mute or unmute (M)'} onclick={() => cmd.toggle(c.track.id, c.bar)}>
              {c.block.on ? 'Mute' : 'Unmute'}
            </button>
            <button type="button" aria-label="Surprise me" use:tip={'Surprise me (R)'} onclick={() => cmd.newIdea(c.track.id, c.bar)}>Surprise</button>
          {/if}
        {/snippet}
      </Block>
    {/each}

    {#if drag && drag.to !== null}
      <div
        class="ghost"
        style:grid-column="{drag.to + 2} / span {Math.min(drag.bars, song.length + 1 - drag.to)}"
        style:grid-row={drag.row + 2}
      ></div>
    {/if}

    <!-- Each effect on an instrument's bars has a tab at its start: press it to open the effect.
         The open one's tab is the same element, so a tap that opens it is not taken by what appears. -->
    {#each mixing ? [] : bands as b (b.id)}
      {@const open = ui.openFx === b.id && !!openMark}
      <button
        type="button"
        class="ftab"
        class:c={!open}
        class:pick={open}
        class:held={open && !!fxDrag}
        style:--c="var(--t-{b.ink})"
        style:left="{open && openMark ? xOf(openMark.from) + 4 : xOf(b.from) + 4 + b.idx * 22}px"
        style:top="{yOf(b.row) - 11}px"
        aria-label={open
          ? `${effectDef(b.type)?.label ?? 'Effect'} on ${trackName(song, trackById(song, b.trackId)!)}, ${b.all ? 'all bars' : barsLabel(b.from, b.to).toLowerCase()}. Drag to copy it; the arrow keys move it, D copies it to the next bars, Delete removes it`
          : `${effectDef(b.type)?.label ?? 'Effect'} on ${trackName(song, trackById(song, b.trackId)!)}, ${b.all ? 'all bars' : barsLabel(b.from, b.to).toLowerCase()}: open it`}
        data-fx-tab={b.id}
        data-fx-tab-open={open || undefined}
        data-open={open ? undefined : 'effect:' + b.id}
        data-keeps-panel={open || undefined}
        data-help={TAB_HELP}
        data-help-title={effectDef(b.type)?.label}
        use:gestures={tabGesture(b.id)}
        onkeydown={(e) => tabKeys(e, b.id)}
      ><FxMark type={b.type} mark={effectDef(b.type)} size={phone ? 13 : 12} /></button>
    {/each}

    {#if openMark && openAt}
      {@const box = rowsOf(openMark.row)}
      {@const ink = openMark.row >= 0 ? instrument(song.tracks[openMark.row]!.type).ink : 'cobalt'}
      {#if openRun && ui.fxLive}
        {#each [{ from: openRun.from, to: Math.min(openRun.to, openMark.from) }, { from: Math.max(openRun.from, openMark.to), to: openRun.to }].filter((x) => x.to > x.from) as f (f.from)}
          <div class="ofade" style:left="{xOf(f.from) - 4}px" style:width="{wOf(f.from, f.to) + 8}px" style:top="{box.top - 4}px" style:height="{box.height + 8}px" aria-hidden="true"></div>
        {/each}
      {/if}
      <div
        class="omark"
        class:col={openMark.row < 0}
        style:--c="var(--t-{ink})"
        style:left="{xOf(openMark.from) - 4}px"
        style:width="{wOf(openMark.from, openMark.to) + 8}px"
        style:top="{box.top - 4}px"
        style:height="{box.height + 8}px"
        aria-hidden="true"
        data-fx-open-mark
      ></div>
      {#if ui.fxLive}
        <div class="fgh" style:left="{xOf(openMark.from) - 5}px" style:width="{wOf(openMark.from, openMark.to) + 10}px" style:top="{box.top - 5}px" style:height="{box.height + 10}px" aria-hidden="true"></div>
        <span class="fdl" style:left="{Math.max(labelW + gap, xOf(openMark.from) - 30)}px" style:top="{box.top - 40}px" data-fx-drag-label>{barsLabel(openMark.from, openMark.to)}</span>
      {/if}
      {#if ui.fxGap && ui.fxGap.id === ui.openFx}
        <div class="fhole" style:left="{xOf(ui.fxGap.from) - 5}px" style:width="{wOf(ui.fxGap.from, ui.fxGap.to) + 10}px" style:top="{box.top - 5}px" style:height="{box.height + 10}px" aria-hidden="true" data-fx-gap></div>
      {/if}
      {#if openMark.row < 0}
      <button
        type="button"
        class="ftab pick"
        class:held={!!fxDrag}
        style:left="{xOf(openMark.from) + 4}px"
        style:top="{box.top - 11}px"
        aria-label="{effectDef(openAt.use.type)?.label ?? 'Effect'} on {placeWords(song, openAt.target)}. Drag to copy it; the arrow keys move it, D copies it to the next bars, Delete removes it"
        data-fx-tab={openAt.use.id}
        data-fx-tab-open
        data-keeps-panel
        data-help={TAB_HELP}
        data-help-title="{effectDef(openAt.use.type)?.label} tab"
        use:gestures={tabGesture(openAt.use.id)}
        onkeydown={(e) => tabKeys(e, openAt.use.id)}
      ><FxMark type={openAt.use.type} mark={effectDef(openAt.use.type)} size={phone ? 13 : 12} /></button>
      {/if}
      {#each ENDS as end (end)}
        <button
          type="button"
          class="fend"
          class:act={ui.fxLive?.end === end}
          style:left="{end === 'from' ? xOf(openMark.from) - 4 : xOf(openMark.to - 1) + barW + 4}px"
          style:top="{box.top + box.height / 2}px"
          aria-label="{end === 'from' ? 'Starts at' : 'Ends at'} bar {end === 'from' ? openMark.from + 1 : openMark.to}. Drag, or use the arrow keys"
          data-fx-end={end}
          data-keeps-panel
          data-help={END_HELP}
          data-help-title="Ends of the effect"
          use:gestures={endGesture(end)}
          onkeydown={(e) => nudgeEnd(e, end)}
        ></button>
      {/each}
    {/if}

    {#if openRail && openAt && ui.openFx}
      <button
        type="button"
        class="ftab pick rail"
        style:left="{xOf(openRail.from) + (openRail.at - openRail.from) * barW + 3}px"
        style:top="{yOf(openRail.row) + rowH - 19}px"
        aria-label="{effectDef(openAt.use.type)?.label ?? 'Effect'} on {placeWords(song, openAt.target)}. Drag onto another block to copy it; the arrow keys move it, D copies it to the next bar, Delete removes it"
        data-fx-tab={ui.openFx}
        data-fx-tab-open
        data-fx-rail-open
        data-keeps-panel
        data-help={RAIL_HELP}
        data-help-title="{effectDef(openAt.use.type)?.label} on the notes"
        use:gestures={tabGesture(ui.openFx)}
        onkeydown={(e) => ui.openFx && tabKeys(e, ui.openFx)}
      ><FxMark type={openAt.use.type} mark={effectDef(openAt.use.type)} size={phone ? 12 : 11} /></button>
    {/if}

    {#if fxDrag}
      {#if dropBox}
        {@const box = rowsOf(dropBox.row)}
        <div
          class="fgh"
          class:warn={!!dropWords?.warn}
          style:left="{xOf(dropBox.from) - 5}px"
          style:width="{wOf(dropBox.from, dropBox.to) + 10}px"
          style:top="{box.top - 5}px"
          style:height="{box.height + 10}px"
          aria-hidden="true"
          data-fx-drop
        ></div>
      {/if}
      {#if openAt}
        <span class="ftab pick lift" style:left="{fxDrag.x - 8}px" style:top="{fxDrag.y - 22}px" aria-hidden="true"><FxMark type={openAt.use.type} mark={effectDef(openAt.use.type)} size={13} /></span>
      {/if}
      {#if dropWords}
        <span class="fdl" style:left="{Math.max(labelW + gap, fxDrag.x - 40)}px" style:top="{fxDrag.y + 30}px" data-fx-drag-label>
          {dropWords.title}
          {#each dropWords.lines as line (line)}<small>{#if line.startsWith('replaces')}<span class="wr">●</span> {/if}{line}</small>{/each}
        </span>
      {/if}
    {/if}

    {#if !mixing}
    <button
      type="button"
      class="addbar"
      style:grid-column={song.length + 2}
      style:grid-row="2 / span {song.tracks.length}"
      aria-label="Add a bar"
      data-add-bar
      data-help="Makes the song one bar longer. Each instrument repeats what it played in the bar before, so you can then change just the part you want."
      data-help-title="Add a bar"
      onclick={() => cmd.addBar()}
    >
      <b>+</b>Bar
    </button>
    {/if}

    <div class="addrow" style:grid-row={song.tracks.length + (mixing ? 3 : 2)}>
      <button
        type="button"
        class="addtrack"
        bind:this={addButton}
        style:width="{mixing ? view.width - 8 : Math.min(view.width - 2, labelW + (song.length + 1) * pitch - 1)}px"
        data-add-instrument
        data-help="Adds another instrument to the song: bass, a lead melody, chords or more drums. It arrives with a first idea already written."
        data-help-title="Add an instrument"
        onclick={() => openAddInstrument(addButton)}
      >+ Add an instrument</button>
    </div>

    {#if teaching}
      <div class="teachrow" style:grid-row={song.tracks.length + 3} style:width="{Math.min(view.width - 4, 380)}px" style:opacity={teachFade}>
        <Gestures cards onhide={() => ui.hideTeach()} />
      </div>
    {/if}

    <div class="head" class:gone={mixing} bind:this={head} style:top="{HEAD + gap}px" style:height="{song.tracks.length * rowPitch - gap}px" aria-hidden="true"></div>
  </div>
</div>
</div>

<style>
  .tl { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
  .scroller {
    flex: 1;
    min-height: 0;
    min-width: 0;
    overflow: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: var(--edge) transparent;
  }
  .scroller.phone { scrollbar-width: none; }
  .scroller.phone::-webkit-scrollbar { display: none; }
  /* The selection ring is drawn once and travels from block to block (E5). */
  .canvas :global(.block.selected) { box-shadow: none; }
  .ring {
    position: absolute;
    z-index: var(--z-lift);
    border-radius: calc(var(--r-block) + 4px);
    box-shadow: 0 0 0 2px var(--paper), 0 0 0 4.5px var(--ink);
    pointer-events: none;
    transition:
      left var(--t-quick) var(--ease-settle),
      top var(--t-quick) var(--ease-settle),
      width var(--t-quick) var(--ease-settle),
      height var(--t-quick) var(--ease-settle);
  }
  .ring.lifting { opacity: 0; }
  /* Where a copy of an effect would land: a dashed outline over that stretch of the block. */
  .pv {
    position: absolute;
    z-index: var(--z-lift);
    border-radius: var(--r-block);
    outline: 2px dashed var(--ink);
    outline-offset: -3px;
    background: color-mix(in srgb, var(--paper) 28%, transparent);
    pointer-events: none;
  }
  .canvas {
    position: relative;
    display: grid;
    width: max-content;
    min-width: 100%;
    padding: 0 6px 6px 0;
    align-items: stretch;
  }

  /* Paper behind the fixed row and column, so blocks pass underneath them. */
  .back {
    position: sticky;
    background: var(--paper);
    pointer-events: none;
  }
  .back.top {
    grid-column: 1 / -1;
    grid-row: 1;
    top: 0;
    z-index: 4;
    box-shadow: 0 5px 0 var(--paper);
  }
  .back.side {
    grid-column: 1;
    grid-row: 1 / -1;
    left: 0;
    z-index: 2;
    box-shadow: 5px 0 0 var(--paper);
  }
  /* Above the section labels and loop bracket, which scroll under it. */
  .corner {
    grid-column: 1;
    grid-row: 1;
    position: sticky;
    top: 0;
    left: 0;
    z-index: 8;
    background: var(--paper);
  }

  .num {
    grid-row: 1;
    position: sticky;
    top: 0;
    z-index: 5;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: stretch;
    gap: 4px;
    padding: 0 0 3px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--ink);
    font-size: 19px;
    text-align: left;
    touch-action: pan-x;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  .num:hover { color: var(--mute); }
  .num .n { line-height: 1; }
  /* Beat marks under the number (C4): the bar line strong, the beats light; the beat being heard lit. */
  .tk { display: flex; height: 6px; align-items: flex-end; }
  .tk i { flex: 1; height: 4px; border-left: 1.5px solid var(--edge); }
  .tk i:first-child { height: 6px; border-left-color: var(--ink); }
  .tk i.on { border-left-color: var(--hot); border-left-width: 3px; height: 6px; }

  /* The loop bracket (C3). */
  .loopb {
    grid-row: 1;
    align-self: start;
    position: sticky;
    top: calc(7px + var(--sec-h, 0px));
    z-index: 7;
    height: 9px;
    margin: 0 1px;
    border: 2px solid var(--mute);
    border-bottom: 0;
    border-radius: 7px 7px 0 0;
    pointer-events: none;
    transition: border-color var(--t-quick) var(--ease-settle);
  }
  .loopb.set { border-color: var(--ink); }
  .loopb .lt {
    position: absolute;
    left: 50%;
    top: -8px;
    transform: translateX(-50%);
    padding: 0 5px;
    border: 0;
    background: var(--paper);
    color: var(--mute);
    font-size: 9px;
    letter-spacing: 0.06em;
    white-space: nowrap;
    pointer-events: auto;
  }
  .loopb.set .lt { color: var(--ink); }
  .loopb button.lt:hover { text-decoration: underline; }
  .hd {
    position: absolute;
    top: -6px;
    width: 10px;
    height: 10px;
    padding: 0;
    border: 2px solid var(--paper);
    border-radius: 50%;
    background: var(--mute);
    cursor: ew-resize;
    touch-action: none;
    pointer-events: auto;
  }
  .loopb.set .hd { background: var(--ink); }
  .hd.start { left: -7px; }
  .hd.end { right: -7px; }
  /* Named sections (C5): a thin label over their bars, above the loop bracket. */
  .sec {
    grid-row: 1;
    align-self: start;
    position: sticky;
    top: 0;
    z-index: 7;
    height: 16px;
    margin: 0 1px;
    padding: 0 7px;
    border: 0;
    border-radius: 4px;
    background: color-mix(in srgb, var(--c) 55%, var(--paper));
    color: var(--ink);
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: background var(--t-quick) var(--ease-settle), color var(--t-quick) var(--ease-settle);
  }
  .sec:hover { background: color-mix(in srgb, var(--c) 75%, var(--paper)); }
  .sec .sb { font-weight: 400; }
  .sec.on { background: var(--ink); color: var(--paper); }
  .sec:focus-visible { outline: 2.5px solid var(--ink); outline-offset: 2px; }
  /* Each picked block of several: the ink ring and a dot in its corner (board frame d-multi). */
  .ring.many { transition: none; }
  .ring.many::after {
    content: '';
    position: absolute;
    top: 7px;
    right: 7px;
    width: 12px;
    height: 12px;
    border: 2px solid var(--paper);
    border-radius: 50%;
    background: var(--ink);
  }
  /* A finger gets a 44 px handle. */
  .hd::after { content: ''; position: absolute; inset: -9px; }
  @media (pointer: coarse) {
    .hd::after { inset: -17px; }
  }
  .num { position: sticky; }

  /* Effects on a bar of the song: the number's cell and a dashed band down the whole column,
     through every instrument and empty slot. The number's cell reaches down over the gap so
     the two join; it is opaque, since it stays put while the band scrolls under it. */
  .num.fx {
    margin-left: -3px;
    margin-right: -3px;
    padding-left: 3px;
    border: 1.5px dashed color-mix(in srgb, var(--ink) 42%, transparent);
    border-bottom: 0;
    border-radius: 13px 13px 0 0;
    background: color-mix(in srgb, var(--ink) 7%, var(--paper));
  }
  .barpill {
    grid-row: 1;
    position: sticky;
    top: 0;
    z-index: 6;
    display: flex;
    align-items: center;
    justify-self: start;
    margin-left: 34px;
    pointer-events: none;
  }
  .barpill > :global(*) { pointer-events: auto; }
  .phone .barpill { margin-left: 33px; }
  .cband {
    margin: 0 -3px -4px;
    border: 1.5px dashed color-mix(in srgb, var(--ink) 42%, transparent);
    border-top: 0;
    border-radius: 0 0 13px 13px;
    background: color-mix(in srgb, var(--ink) 7%, transparent);
    pointer-events: none;
  }
  .cband.lit { border-color: var(--hot); border-style: solid; }
  .num.fx.now { border-color: var(--hot); border-style: solid; }

  /* Effects on an instrument: its row tinted in its ink, from the name to the last bar. */
  .rband {
    margin: -2px -3px;
    border-radius: 13px;
    background: color-mix(in srgb, var(--c) 24%, transparent);
    pointer-events: none;
  }
  .num.now { color: var(--hot); }
  .num.next { text-decoration: underline; text-decoration-color: var(--hot); text-decoration-thickness: 3px; text-underline-offset: 3px; }

  .label {
    grid-column: 1;
    position: sticky;
    left: 0;
    z-index: 3;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 6px;
    min-width: 0;
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
  }
  /* The tinted row starts here; opaque, since the name stays put while the row scrolls under it. */
  .label.fx {
    margin-top: -2px;
    margin-bottom: -2px;
    padding-left: 3px;
    border-radius: 13px 0 0 13px;
    background: color-mix(in srgb, var(--c) 24%, var(--paper));
  }
  .lname {
    display: block;
    max-width: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    text-align: left;
    touch-action: manipulation;
  }
  /* The name's press area covers the whole cell; the pill and the loudness bar sit above it. */
  .lname::after { content: ''; position: absolute; inset: 0; border-radius: inherit; }
  .lname:focus-visible { outline: 0; }
  .label:has(.lname:focus-visible) { outline: 2.5px solid var(--ink); outline-offset: 2px; }
  .label > :global(.pill) { position: relative; z-index: 1; }
  .label:hover .name span,
  .label:global([data-panel-open]) .name span { text-decoration: underline; text-underline-offset: 3px; }
  .name {
    display: flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    font-size: 13px;
    font-weight: 700;
    line-height: 1.15;
  }
  .name span {
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .name small { display: block; color: var(--mute); font: 10px var(--font-mono); margin-top: 2px; }
  .phone .name { font-size: 12.5px; gap: 5px; }
  /* Desktop row header (A6): the row's own fader, mute and solo under its name. */
  .label > :global(.mix) { width: calc(100% - 8px); }
  .label :global(.mix .fader),
  .label :global(.mix .ms) { position: relative; z-index: 1; }
  .label > :global(.mix.mini .ms) { position: absolute; top: 6px; right: 8px; }
  .label:has(> :global(.mix.mini)) .lname { max-width: calc(100% - 58px); }
  .label > :global(.meter) { position: relative; }
  /* With effects on the instrument, the pill and the fader share the line under the name, so the header fits its row. */
  .label.fx:has(> :global(.mix.mini)) {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-content: center;
    align-items: center;
    gap: 6px;
  }
  .label.fx:has(> :global(.mix.mini)) .lname { grid-column: 1 / -1; }

  /* Blocks or Mix (A2, E6): the blocks slide away, then the faders grow from the names. */
  .canvas.going :global(.block),
  .canvas.going .addbar,
  .canvas.going .num,
  .canvas.going .ring { opacity: 0; translate: 24px 0; transition: opacity var(--t-quick) var(--ease-settle), translate var(--t-quick) var(--ease-settle); }
  .canvas.going .mixrow { opacity: 0; transition: opacity var(--t-quick) var(--ease-settle); }
  .canvas.arriving :global(.block),
  .canvas.arriving .num { animation: blocks-in var(--t-move) var(--ease-settle); }
  @keyframes blocks-in {
    from { opacity: 0; translate: 24px 0; }
  }
  .canvas.mixing { width: 100%; }
  .scale {
    grid-row: 1;
    position: sticky;
    top: 0;
    z-index: 5;
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-right: var(--scale-end, 140px);
    color: var(--mute);
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .mixrow { display: flex; align-items: center; min-width: 0; padding-right: 4px; }
  /* The whole-song fader ends where the others do (they have mute and solo after them). */
  .songmix { display: flex; align-items: center; gap: var(--s-2); width: 100%; min-width: 0; padding-right: var(--ms-w, 72px); }
  .phone .songmix { --ms-w: 88px; }
  .phone .scale { --scale-end: 156px; }
  .songmix .f { flex: 1; min-width: 0; }
  .label.song { padding-left: 2px; }
  .head.gone { display: none; }
  .teachrow { grid-column: 1 / -1; position: sticky; left: 0; transition: opacity var(--t-large) var(--ease-settle); }

  /* Effects on the song's bars (docs/redesign/14). A run on an instrument tints only its bars. */
  .rband.run { margin: -4px -4px; }
  /* The bar numbers over a run of bars join up: only the run's first and last cells have sides. */
  .num.fx:not(.fxl) { margin-left: 0; padding-left: 0; border-left: 0; border-top-left-radius: 0; }
  .num.fx:not(.fxr) { border-right: 0; border-top-right-radius: 0; }
  /* The tab at the start of each effect's run: press it to open the effect; once open, drag it. */
  .ftab {
    position: absolute;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 19px;
    height: 17px;
    padding: 2px 3px;
    border: 0;
    border-radius: 6px;
    background: var(--ink);
    color: var(--paper);
    touch-action: none;
    cursor: pointer;
  }
  .ftab.c { background: var(--c); color: var(--ink); }
  .ftab::after { content: ''; position: absolute; inset: -8px -6px; }
  @media (pointer: coarse) {
    .ftab::after { inset: -14px -12px; }
  }
  .ftab:focus-visible { outline: 2.5px solid var(--ink); outline-offset: 2px; }
  .ftab.pick { z-index: 6; cursor: grab; }
  .ftab.pick.rail { outline: 2px solid var(--ink); outline-offset: 1.5px; background: var(--paper); color: var(--ink); height: 15px; min-width: 15px; padding: 1px; border-radius: 4px; }
  .ftab.held { opacity: 0.35; }
  .ftab.lift {
    z-index: 9;
    pointer-events: none;
    transform: translateY(-4px);
    box-shadow: 0 5px 0 color-mix(in srgb, var(--ink) 30%, transparent);
    outline: 2px solid var(--hot);
  }
  /* A finger resting on the open tab: a ring fills until the hold counts, as on a block. */
  @property --tab-hold {
    syntax: "<percentage>";
    inherits: false;
    initial-value: 0%;
  }
  .ftab:global([data-holding])::before {
    content: '';
    position: absolute;
    inset: -5px;
    border-radius: 9px;
    border: 3px solid var(--hot);
    mask: conic-gradient(#000 var(--tab-hold), transparent 0);
    animation: tab-hold var(--t-hold) linear forwards;
    pointer-events: none;
  }
  @keyframes tab-hold { to { --tab-hold: 100%; } }
  /* The open effect's mark: outlined, with its ends. */
  .omark {
    position: absolute;
    z-index: 2;
    border-radius: 13px;
    background: color-mix(in srgb, var(--c) 30%, transparent);
    box-shadow: 0 0 0 2px var(--ink);
    pointer-events: none;
  }
  .omark.col { background: color-mix(in srgb, var(--ink) 7%, transparent); }
  .ofade {
    position: absolute;
    z-index: 2;
    border-radius: 13px;
    background: color-mix(in srgb, var(--paper) 55%, transparent);
    box-shadow: 0 0 0 1.5px var(--mute) inset;
    pointer-events: none;
  }
  .fgh {
    position: absolute;
    z-index: 3;
    border: 2px dashed var(--ink);
    border-radius: 12px;
    background: color-mix(in srgb, var(--paper) 22%, transparent);
    pointer-events: none;
  }
  .fgh.warn { border-color: var(--t-orange); background: color-mix(in srgb, var(--t-orange) 18%, transparent); }
  .fhole {
    position: absolute;
    z-index: 3;
    border: 2px dashed var(--t-orange);
    border-radius: 12px;
    background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--t-orange) 34%, transparent) 0 5px, transparent 5px 10px);
    pointer-events: none;
  }
  .fend {
    position: absolute;
    z-index: 4;
    width: 14px;
    height: 14px;
    margin: -7px 0 0 -7px;
    padding: 0;
    border: 2.5px solid var(--paper);
    border-radius: 50%;
    background: var(--ink);
    cursor: ew-resize;
    touch-action: none;
  }
  .fend::after { content: ''; position: absolute; inset: -9px; }
  @media (pointer: coarse) {
    .fend::after { inset: -17px; }
  }
  .fend.act { box-shadow: 0 0 0 7px color-mix(in srgb, var(--hot) 45%, transparent); }
  .fend:focus-visible { outline: 2.5px solid var(--ink); outline-offset: 3px; }
  .fdl {
    position: absolute;
    z-index: 10;
    max-width: 320px;
    padding: 5px 8px;
    border-radius: 9px;
    background: var(--ink);
    color: var(--paper);
    font: 700 10.5px var(--font-mono);
    letter-spacing: 0.03em;
    text-transform: uppercase;
    pointer-events: none;
  }
  .fdl small { display: block; margin-top: 2px; font: 400 11px var(--font-ui); text-transform: none; letter-spacing: 0; opacity: 0.9; }
  .fdl .wr { color: var(--t-orange); }

  .ghost {
    border: 2px dashed var(--ink);
    border-radius: var(--r-block);
    pointer-events: none;
    z-index: 1;
  }

  /* The dashed places where the song can grow. */
  .addbar,
  .addtrack {
    border: 0;
    outline: 1.5px dashed var(--mute);
    outline-offset: -1.5px;
    border-radius: var(--r-block);
    background: transparent;
    color: var(--mute);
    font-size: 12px;
    font-weight: 700;
    touch-action: manipulation;
  }
  .addbar:hover,
  .addtrack:hover,
  .addtrack:global([data-panel-open]) { color: var(--ink); outline-color: var(--ink); background: var(--cell); }
  .addbar:focus-visible,
  .addtrack:focus-visible { outline: 2.5px solid var(--ink); outline-offset: 2px; }
  .addbar {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 0;
  }
  .addbar b {
    font-family: var(--font-slab);
    font-weight: 400;
    font-size: 20px;
    line-height: 1;
  }
  .addrow {
    grid-column: 1 / -1;
    padding-top: 5px;
    z-index: 3;
  }
  .addtrack {
    position: sticky;
    left: 0;
    display: block;
    padding: 10px;
    text-align: center;
  }
  .phone .addtrack { padding: 12px; font-size: 13px; }

  /* The playhead overprints the blocks like a second ink. */
  .head {
    position: absolute;
    left: 0;
    width: 6px;
    margin-left: -3px;
    border-radius: 4px;
    background: var(--hot);
    mix-blend-mode: var(--blend);
    opacity: 0;
    pointer-events: none;
    z-index: 1;
    will-change: transform;
  }
</style>
