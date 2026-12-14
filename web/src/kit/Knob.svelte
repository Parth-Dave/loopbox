<!--
  Kit knob: a round control for one sound setting, 0 to 1. The ring fills with the
  instrument's ink, a line on the dial points at the value, and a small tick marks the
  value of the chosen sound, so you can always find your way back.
    drag      up/down or left/right; 200 px is the whole range; hold Shift to go four times slower
    wheel     small steps, but only when the wheel is not busy scrolling the page
    click     on the ring: glides to that point
    dblclick  back to `home` (the chosen sound's own value)
    keys      arrows (Shift: bigger steps), Page Up/Down, Home/End
  While hovered, focused or turned, a bubble shows the value in plain words.
-->
<script lang="ts" module>
  /** When the wheel last moved something other than a knob; a wheel that is scrolling the page keeps doing so. */
  let foreignWheel = 0;
  if (typeof window !== 'undefined') {
    window.addEventListener(
      'wheel',
      (e) => {
        if (!(e.target instanceof Element && e.target.closest('[data-knob]'))) foreignWheel = performance.now();
      },
      { capture: true, passive: true },
    );
  }
</script>

<script lang="ts">
  import { reducedMotion } from './motion';

  interface Props {
    label: string;
    /** 0 to 1. */
    value: number;
    ink?: string;
    help?: string;
    /** Words for the two ends, e.g. "dark" and "bright". */
    lo?: string;
    hi?: string;
    /** Shown instead of the number and words, e.g. "120 BPM". */
    display?: (value: number) => string;
    /** The value of the chosen sound: marked on the ring, and where a double-click goes back to. */
    home?: number;
    small?: boolean;
    oninput(value: number): void;
    /** A new turn began (drag, wheel burst, key, click): one turn can then be one undo step. */
    onstart?(): void;
    /** A turn ended: for example, play a test note. */
    onend?(): void;
  }
  let { label, value, ink, help, lo, hi, display, home, small = false, oninput, onstart, onend }: Props = $props();

  const SWEEP = 270;
  const START = 135; // degrees clockwise from 3 o'clock: the bottom-left end of the ring
  const R = 23;
  const C = 2 * Math.PI * R;

  let dial = $state<HTMLElement | null>(null);
  let dragging = $state(false);
  let gliding = 0;

  const clamp = (v: number): number => Math.max(0, Math.min(1, Math.round(v * 1000) / 1000));
  const words = (v: number): string => (lo && hi ? (v < 0.34 ? lo : v > 0.66 ? hi : 'medium') : '');
  const said = $derived(display ? display(value) : [String(Math.round(value * 100)), words(value)].filter(Boolean).join(' · '));
  const angle = (v: number): number => START + v * SWEEP;

  function set(v: number): void {
    const next = clamp(v);
    if (next !== value) oninput(next);
  }

  /* ---------- drag, and click on the ring ---------- */

  let lastX = 0;
  let lastY = 0;
  let travelled = 0;
  let acc = 0;
  let from = 0;
  let downAt: { x: number; y: number } | null = null;

  function down(e: PointerEvent): void {
    if (e.button !== 0) return;
    e.preventDefault();
    cancelAnimationFrame(gliding);
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    travelled = 0;
    acc = 0;
    from = value;
    downAt = { x: e.clientX, y: e.clientY };
    onstart?.();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
  }
  function move(e: PointerEvent): void {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    travelled += Math.abs(dx) + Math.abs(dy);
    if (travelled < 3) return;
    // Right or up turns it up. Shift is read on every move, so it can be pressed half way.
    acc += ((dx - dy) / 200) * (e.shiftKey ? 0.25 : 1);
    set(from + acc);
  }
  function up(): void {
    if (!dragging) return;
    dragging = false;
    if (travelled < 3 && downAt && dial) glideToPoint(downAt.x, downAt.y);
    else onend?.();
    downAt = null;
  }

  /** A click on the ring: move to the value under the pointer, quickly but not in one jump. */
  function glideToPoint(x: number, y: number): void {
    if (!dial) return;
    const r = dial.getBoundingClientRect();
    const dx = x - (r.left + r.width / 2);
    const dy = y - (r.top + r.height / 2);
    if (Math.hypot(dx, dy) < r.width * 0.18) {
      onend?.();
      return; // the middle has no direction
    }
    const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    const rel = (deg - START + 360) % 360;
    const target = rel <= SWEEP ? rel / SWEEP : rel > SWEEP + (360 - SWEEP) / 2 ? 0 : 1;
    glide(target);
  }

  function glide(target: number): void {
    cancelAnimationFrame(gliding);
    const start = value;
    if (reducedMotion() || Math.abs(target - start) < 0.01) {
      set(target);
      onend?.();
      return;
    }
    const t0 = performance.now();
    const step = (): void => {
      const k = Math.min(1, (performance.now() - t0) / 140);
      set(start + (target - start) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) gliding = requestAnimationFrame(step);
      else onend?.();
    };
    gliding = requestAnimationFrame(step);
  }

  function reset(): void {
    if (home === undefined) return;
    onstart?.();
    glide(home);
  }

  /* ---------- wheel ---------- */

  let wheelAt = 0;
  let wheelEnd = 0;
  $effect(() => {
    const el = dial;
    if (!el) return;
    const wheel = (e: WheelEvent): void => {
      const now = performance.now();
      // Still scrolling the page or a list: let the wheel carry on doing that.
      if (now - foreignWheel < 450) return;
      e.preventDefault();
      cancelAnimationFrame(gliding);
      if (now - wheelAt > 600) onstart?.();
      wheelAt = now;
      const d = -Math.sign(e.deltaY || -e.deltaX) * (e.shiftKey ? 0.005 : 0.02);
      set(value + d);
      clearTimeout(wheelEnd);
      wheelEnd = window.setTimeout(() => onend?.(), 350);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });

  /* ---------- keys ---------- */

  function key(e: KeyboardEvent): void {
    const big = e.shiftKey ? 0.1 : 0.01;
    const to: Record<string, number> = {
      ArrowUp: value + big, ArrowRight: value + big, ArrowDown: value - big, ArrowLeft: value - big,
      PageUp: value + 0.1, PageDown: value - 0.1, Home: 0, End: 1,
    };
    if (!(e.key in to)) return;
    e.preventDefault();
    e.stopPropagation();
    cancelAnimationFrame(gliding); // a key press wins over a glide still under way
    if (!e.repeat) onstart?.();
    set(to[e.key]!);
    onend?.();
  }
</script>

<div class="knob" class:small class:dragging style:--c={ink ? `var(--t-${ink})` : 'var(--ink)'} data-help={help} data-help-title={help ? label : undefined} data-knob>
  <div
    bind:this={dial}
    class="dial"
    role="slider"
    tabindex="0"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={Math.round(value * 100)}
    aria-valuetext={said}
    title={help}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={up}
    ondblclick={reset}
    onkeydown={key}
  >
    <svg viewBox="0 0 56 56" aria-hidden="true">
      <circle class="track" cx="28" cy="28" r={R} stroke-dasharray="{(C * SWEEP) / 360} {C}" transform="rotate({START} 28 28)" />
      <circle class="fill" cx="28" cy="28" r={R} stroke-dasharray="{(C * SWEEP * value) / 360} {C}" transform="rotate({START} 28 28)" />
      {#if home !== undefined}
        <path class="home" d="M {28 + R + 5} 28 L {28 + R - 5} 28" transform="rotate({angle(home)} 28 28)" />
      {/if}
      <circle class="cap" cx="28" cy="28" r="15" />
      <path class="pointer" d="M 31 28 L 41 28" transform="rotate({angle(value)} 28 28)" />
    </svg>
    <span class="bubble t-data" aria-hidden="true">{said}</span>
  </div>
  <span class="name">{label}</span>
</div>

<style>
  .knob {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    font-weight: 700;
    min-width: 0;
  }
  .dial {
    position: relative;
    width: 56px;
    height: 56px;
    border-radius: 50%;
    touch-action: none;
    cursor: grab;
    outline: none;
  }
  .dragging .dial { cursor: grabbing; }
  .small .dial { width: 42px; height: 42px; }
  @media (pointer: coarse) {
    .dial { width: 62px; height: 62px; }
    .small .dial { width: 50px; height: 50px; }
  }
  svg {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  circle { fill: none; }
  .track { stroke: var(--cell); stroke-width: 6; stroke-linecap: round; }
  .fill { stroke: var(--c); stroke-width: 6; stroke-linecap: round; }
  .home { stroke: var(--ink); stroke-width: 2; stroke-linecap: round; opacity: 0.55; }
  .cap {
    fill: var(--paper);
    stroke: var(--ink);
    stroke-width: 2;
    transition: fill var(--t-press) var(--ease-settle);
  }
  .dragging .cap,
  .dial:hover .cap { fill: var(--card); }
  .pointer { stroke: var(--ink); stroke-width: 3; stroke-linecap: round; }
  .dial:focus-visible .cap { stroke-width: 3; }
  .dial:focus-visible::after {
    content: "";
    position: absolute;
    inset: -4px;
    border-radius: 50%;
    border: 2px solid var(--ink);
  }

  /* The value in plain words, above the dial while it is hovered, focused or turned. */
  .bubble {
    position: absolute;
    left: 50%;
    bottom: calc(100% + 6px);
    translate: -50% 4px;
    padding: 3px 7px;
    border-radius: 6px;
    background: var(--ink);
    color: var(--paper);
    font-size: 11px;
    font-weight: 400;
    white-space: nowrap;
    pointer-events: none;
    opacity: 0;
    transition: opacity var(--t-press) var(--ease-settle), translate var(--t-press) var(--ease-settle);
    z-index: 3;
  }
  .dragging .bubble,
  .dial:focus-visible .bubble { opacity: 1; translate: -50% 0; }
  @media (hover: hover) {
    .dial:hover .bubble { opacity: 1; translate: -50% 0; }
  }
  .name { white-space: nowrap; }
  .small .name { font-size: 11px; }
</style>
