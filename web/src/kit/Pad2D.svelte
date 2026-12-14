<!--
  Kit pad: one dot for two settings, from the classic app's sound sheet. Across is
  one setting (Brightness: dark to bright), up is the other (Space: dry to more
  space). Drag the dot or press anywhere; arrow keys move it (Shift: bigger steps).
  One drag is one undo step.
-->
<script lang="ts">
  import { dragXY } from './drag';

  interface Props {
    label: string;
    x: number;
    y: number;
    /** Names of the two settings, for the value read out. */
    xName: string;
    yName: string;
    left: string;
    right: string;
    top: string;
    ink?: string;
    help?: string;
    /** Words for a value, e.g. "62 · bright". */
    xWords?: (v: number) => string;
    yWords?: (v: number) => string;
    oninput(x: number, y: number): void;
    onstart?(): void;
    onend?(): void;
  }
  let { label, x, y, xName, yName, left, right, top, ink, help, xWords, yWords, oninput, onstart, onend }: Props = $props();

  const r = (v: number): number => Math.max(0, Math.min(1, Math.round(v * 1000) / 1000));
  const said = $derived(`${xName} ${xWords ? xWords(x) : Math.round(x * 100)}, ${yName} ${yWords ? yWords(y) : Math.round(y * 100)}`);
  let dragging = $state(false);

  const handlers = {
    start(): void {
      dragging = true;
      onstart?.();
    },
    move(_nx: number, _ny: number, e: PointerEvent): void {
      // The dot travels 15px inside each edge, so read the pointer the same way.
      const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
      oninput(r((e.clientX - b.left - 15) / Math.max(1, b.width - 30)), r(1 - (e.clientY - b.top - 15) / Math.max(1, b.height - 30)));
    },
    end(): void {
      dragging = false;
      onend?.();
    },
  };

  function key(e: KeyboardEvent): void {
    const step = e.shiftKey ? 0.1 : 0.02;
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const m = d[e.key];
    if (!m) return;
    e.preventDefault();
    if (!e.repeat) onstart?.();
    oninput(r(x + m[0]), r(y + m[1]));
    onend?.();
  }
</script>

<div
  class="pad"
  class:dragging
  style:--c={ink ? `var(--t-${ink})` : 'var(--ink)'}
  role="slider"
  tabindex="0"
  aria-label={label}
  aria-valuetext={said}
  aria-valuenow={Math.round(x * 100)}
  data-help={help}
  data-help-title={help ? label : undefined}
  data-pad
  use:dragXY={handlers}
  onkeydown={key}
>
  <span class="w l">{left}</span>
  <span class="w r">{right}</span>
  <span class="w t">{top}</span>
  <!-- Kept 15px inside the edges so the whole dot shows at either end. -->
  <div class="dot" style:left="calc(15px + {x} * (100% - 30px))" style:top="calc(15px + {1 - y} * (100% - 30px))"></div>
  <span class="bubble t-data" aria-hidden="true">{said}</span>
</div>

<style>
  .pad {
    position: relative;
    flex: 1 1 190px;
    min-width: 150px;
    height: 104px;
    border-radius: 10px;
    border: 1.5px solid var(--edge);
    background: var(--cell);
    touch-action: none;
    cursor: crosshair;
    outline: none;
  }
  .pad:focus-visible { border-color: var(--ink); box-shadow: 0 0 0 2px var(--ink); }
  .w { position: absolute; font-size: 10px; color: var(--mute); pointer-events: none; }
  .l { left: 6px; bottom: 4px; }
  .r { right: 6px; bottom: 4px; }
  .t { left: 6px; top: 4px; }
  .dot {
    position: absolute;
    width: 26px;
    height: 26px;
    margin: -13px 0 0 -13px;
    border-radius: 50%;
    background: var(--c);
    border: 3px solid var(--card);
    box-shadow: 0 0 0 1.5px var(--ink);
    pointer-events: none;
  }
  .dragging .dot { transform: scale(1.12); }
  .bubble {
    position: absolute;
    left: 50%;
    top: -26px;
    translate: -50% 4px;
    padding: 3px 7px;
    border-radius: 6px;
    background: var(--ink);
    color: var(--paper);
    font-size: 11px;
    white-space: nowrap;
    pointer-events: none;
    opacity: 0;
    transition: opacity var(--t-press) var(--ease-settle), translate var(--t-press) var(--ease-settle);
    z-index: 3;
  }
  .dragging .bubble,
  .pad:focus-visible .bubble { opacity: 1; translate: -50% 0; }
</style>
