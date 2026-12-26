<!--
  One picture of part of a sound, drawn from its settings (the approved renders,
  docs/redesign/sound-effects-board.html). Big and draggable on a section page,
  tiny and still in the section list. Dragging changes the same settings as the
  knobs beside it, so picture and knobs always agree.
    bars    harmonic levels; drag a bar to set it, double-click to put it back on the rule
    cycle   one cycle of the wave the harmonics make
    shape   a note's life: dots for Fade in, Fall, Hold and Ring out
    tone    the Brightness filter; the dot is Brightness (across) and Edge (up)
    motion  the pitch wobbling: Wobble speed across, Wobble up
    space   echo repeats fading: Space up
    hit     a drum hit fading (solid), the kick's pitch dropping (dashed); its length across
-->
<script lang="ts" module>
  export type PictureKind = 'bars' | 'cycle' | 'shape' | 'tone' | 'motion' | 'space' | 'hit';
</script>

<script lang="ts">
  import { levelsOf, ruleLevels, ruleOf } from '../../../core/audio/instruments/harmonics';
  import { settingOf } from '../../../core/audio/instruments/params';
  import type { InstrumentDef, SoundSettings } from '../../../core/audio/instruments/types';
  import { patchForBar } from '../edit';
  import { clamp01, dragXY } from '../../../kit/drag';
  import { barRects, bellPath, echoBars, envelopePoints, hitPaths, tonePath, toneDot, wavePath, wobblePath } from './draw';

  interface Props {
    kind: PictureKind;
    def: InstrumentDef;
    sound: SoundSettings;
    width: number;
    height: number;
    /** For `bars`: how many places to draw, so harmonics can be added past the last one. */
    slots?: number;
    /** For `hit`: which drum. */
    drum?: string;
    interactive?: boolean;
    /** Colour of the drawing; the instrument's ink. */
    ink?: string;
    label?: string;
    onchange?(patch: Partial<SoundSettings>): void;
    onstart?(): void;
    onend?(): void;
  }
  let { kind, def, sound, width: W, height: H, slots = 0, drum, interactive = false, ink, label, onchange, onstart, onend }: Props = $props();

  const v = (k: string): number => settingOf(def, sound, k);
  const has = (k: string): boolean => def.controls.some((c) => c.key === k);
  /** Edge on the tone picture: the track filter's (synths, drums) or the bass's own filter. */
  const edgeKey = $derived(has('peak') && !has('edge') ? 'peak' : 'edge');
  const lengthKey: Record<string, string> = {
    kick: 'kickLen', snare: 'snareLen', clap: 'clapLen', hat: 'hatLen', ohat: 'ohatLen',
    tommid: 'tomLen', shaker: 'shakerLen', crash: 'crashLen',
  };
  /** The setting the hit's length stands for. The rim has none: its click is always short. */
  const hitKey = $derived(drum ? lengthKey[drum] : 'kickLen');

  const heard = $derived(levelsOf(sound, def.kind === 'notes' ? def.waves[0] : 'sine'));
  /** The levels drawn: what is heard, then empty places up to `slots`. */
  const levels = $derived(heard.length >= slots ? heard : [...heard, ...Array<number>(slots - heard.length).fill(0)]);
  const bars = $derived(barRects(levels, W, H, levels.length > 20 ? 1 : 2));
  const env = $derived(envelopePoints(v('attack'), v('fall'), v('hold'), v('release'), W, H));
  const dots = $derived([
    [env.xa, env.top],
    [env.xd, env.ys],
    [(env.xd + env.xs) / 2, env.ys],
    [env.xr, env.base],
  ] as [number, number][]);
  const tone = $derived({ path: tonePath(v('bright'), v(edgeKey), W, H), dot: toneDot(v('bright'), v(edgeKey), W, H) });
  const hit = $derived(hitPaths(hitKey ? v(hitKey) : 0, drum === 'kick' ? v('kickDrop') : null, W, H));

  let selected = $state(-1);
  let dragDot = -1;

  function set(patch: Partial<SoundSettings>): void {
    onchange?.(patch);
  }

  const handlers = {
    start(x: number, y: number): boolean | void {
      if (!interactive) return false;
      onstart?.();
      if (kind === 'shape') {
        // The nearest of the four dots.
        let best = 0;
        let bestD = Infinity;
        dots.forEach(([dx, dy], i) => {
          const d = Math.hypot(dx - x * W, dy - (1 - y) * H);
          if (d < bestD) { bestD = d; best = i; }
        });
        dragDot = best;
        selected = best;
      }
    },
    move(x: number, y: number): void {
      const px = x * W;
      const py = (1 - y) * H;
      if (kind === 'bars') {
        const i = Math.min(levels.length - 1, Math.max(0, Math.floor(x * levels.length)));
        selected = i;
        set(patchForBar(sound, i, (H - py - 2) / (H - 4)));
      } else if (kind === 'shape') {
        const e = env;
        if (dragDot === 0) set({ attack: clamp01((px - e.x0) / (W * 0.24)) });
        else if (dragDot === 1) set({ fall: clamp01((px - e.xa - 8) / (W * 0.22)), hold: clamp01((e.base - py) / (e.base - e.top)) });
        else if (dragDot === 2) set({ hold: clamp01((e.base - py) / (e.base - e.top)) });
        else if (dragDot === 3) set({ release: clamp01((px - e.xs) / (W * 0.3)) });
      } else if (kind === 'tone') {
        set({ bright: clamp01(x), [edgeKey]: clamp01((0.4 - py / (H * 0.62)) / 0.55) });
      } else if (kind === 'motion') {
        set({ wobbleRate: clamp01(x), wobble: clamp01(Math.abs(y - 0.5) * 2) });
      } else if (kind === 'space') {
        set({ echo: clamp01(y) });
      } else if (kind === 'hit') {
        if (hitKey) set({ [hitKey]: clamp01(x) });
      }
    },
    end(): void {
      dragDot = -1;
      onend?.();
    },
  };

  function resetBar(): void {
    if (kind !== 'bars' || selected < 0 || !interactive) return;
    const rule = ruleLevels(ruleOf(sound));
    onstart?.();
    set(patchForBar(sound, selected, rule[selected] ?? 0));
    onend?.();
  }

  function key(e: KeyboardEvent): void {
    if (!interactive) return;
    if (kind === 'bars') {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        selected = Math.max(0, Math.min(levels.length - 1, (selected < 0 ? 0 : selected) + (e.key === 'ArrowLeft' ? -1 : 1)));
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const i = selected < 0 ? 0 : selected;
        selected = i;
        onstart?.();
        set(patchForBar(sound, i, (levels[i] ?? 0) + (e.key === 'ArrowUp' ? 0.05 : -0.05)));
        onend?.();
      } else return;
      e.preventDefault();
    }
  }

  const said = $derived(
    kind === 'bars' && selected >= 0 ? `Harmonic ${selected + 1}: ${Math.round((levels[selected] ?? 0) * 100)}` : label ?? '',
  );
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<svg
  class="pic {kind}"
  class:interactive
  viewBox="0 0 {W} {H}"
  width={W}
  height={H}
  style:--c={ink ? `var(--t-${ink})` : undefined}
  role={interactive && kind === 'bars' ? 'slider' : 'img'}
  aria-label={label}
  aria-valuetext={interactive && kind === 'bars' ? said : undefined}
  aria-valuenow={interactive && kind === 'bars' && selected >= 0 ? Math.round((levels[selected] ?? 0) * 100) : undefined}
  tabindex={interactive && kind === 'bars' ? 0 : undefined}
  data-picture={kind}
  use:dragXY={handlers}
  ondblclick={resetBar}
  onkeydown={key}
>
  {#if kind === 'bars'}
    {#each bars as b, i (i)}
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={Math.min(3, b.w / 3)} class:hi={i === selected} />
    {/each}
    {#if selected >= 0 && bars[selected]}
      <circle class="dot" cx={bars[selected]!.x + bars[selected]!.w / 2} cy={bars[selected]!.y} r="5" />
    {/if}
  {:else if kind === 'cycle'}
    <path class="line" d={sound.wave === 'bell' ? bellPath(W, H) : wavePath(heard, W, H, 1)} />
  {:else if kind === 'shape'}
    <path class="area" d="{env.path} Z" />
    <path class="line thick" d={env.path} />
    {#if interactive}
      {#each dots as [x, y], i (i)}
        <circle class="handle" class:on={i === selected} cx={x} cy={y} r={i === selected ? 8 : 6.5} />
      {/each}
    {/if}
  {:else if kind === 'tone'}
    <path class="area" d="{tone.path} L{W} {H} L0 {H} Z" />
    <path class="line thick" d={tone.path} />
    {#if interactive}<circle class="handle on" cx={tone.dot.x} cy={tone.dot.y} r="7" />{/if}
  {:else if kind === 'motion'}
    <path class="mid" d="M0 {H / 2} H{W}" />
    <path class="line thick" d={wobblePath(v('wobble'), v('wobbleRate'), v('wobble') > 0 ? v('wobbleDelay') * 0.5 : 0, W, H)} />
  {:else if kind === 'space'}
    {#each echoBars(v('echo'), W, H) as b, i (i)}
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="2" style:opacity={1 - i * 0.13} />
    {/each}
  {:else if kind === 'hit'}
    <path class="area" d="{hit.fade} L{W} {H} L0 {H} Z" />
    <path class="line thick" d={hit.fade} />
    {#if hit.pitch}<path class="pitch" d={hit.pitch} />{/if}
  {/if}
</svg>

<style>
  .pic {
    display: block;
    max-width: 100%;
    height: auto;
    border-radius: 9px;
    background: var(--cell);
    overflow: visible;
    --c: var(--ink);
  }
  .interactive { cursor: crosshair; touch-action: none; }
  .interactive.bars { cursor: ns-resize; }
  .interactive:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  rect { fill: var(--c); }
  rect.hi { fill: var(--ink); }
  .line { fill: none; stroke: var(--c); stroke-width: 1.8; stroke-linejoin: round; }
  .line.thick { stroke-width: 2.5; }
  .cycle .line { stroke: var(--ink); }
  .area { fill: var(--c); opacity: 0.25; }
  .mid { stroke: var(--edge); stroke-dasharray: 3 3; }
  .pitch { fill: none; stroke: var(--ink); stroke-width: 1.6; stroke-dasharray: 4 3; }
  .handle { fill: var(--c); stroke: var(--card); stroke-width: 3; }
  .handle.on { fill: var(--ink); }
  .dot { fill: var(--card); stroke: var(--ink); stroke-width: 2; }
</style>
