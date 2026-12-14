<!--
  Draws the open panel. Mount it once, at the end of the app.
  Desktop: a popover that grows from its opener. Phone: the same content as a bottom sheet.
-->
<script lang="ts">
  import { fade } from 'svelte/transition';
  import { gestures } from './gestures';
  import { input } from './input.svelte';
  import { ms, reducedMotion, settle, T } from './motion';
  import { panels } from './panels.svelte';

  let el = $state<HTMLElement | null>(null);
  let place = $state({ left: 0, top: 0, originX: 50, originY: 0, maxHeight: 0, notch: -1, under: true });
  /** How far a finger has pulled the sheet down. It stays where it was let go when the sheet slides away. */
  let pull = $state(0);
  /** True while the finger is on the sheet: it follows with no delay. */
  let held = $state(false);
  /** 1 when the last change went deeper, -1 when it went back: the side the new page comes from. */
  let dir = $state(1);
  /** A half-height sheet that was pulled up to its full height. */
  let full = $state(false);
  let lastDepth = 0;
  const sheet = $derived(input.layout === 'phone');
  const spec = $derived(panels.current);
  const root = $derived(panels.root);
  const halfway = $derived(sheet && !!root?.half && !full);
  $effect.pre(() => {
    const d = panels.depth;
    dir = d >= lastDepth ? 1 : -1;
    lastDepth = d;
  });
  // Asked to show the song again: a half-height sheet goes back to half.
  $effect.pre(() => {
    if (panels.lowered) full = false;
  });
  /** A half sheet dropped lower still, while something on the song is dragged. */
  let peeking = $state(false);
  $effect.pre(() => {
    if (!panels.peeked) return;
    full = false;
    peeking = true;
  });
  $effect.pre(() => {
    if (full) peeking = false;
  });
  // A new panel starts where it belongs.
  $effect.pre(() => {
    void root?.id;
    pull = 0;
    full = false;
    peeking = false;
  });

  /** Where a popover goes: under its opener, flipped above when there is no room, kept on screen. */
  function position(): void {
    const anchor = root?.anchor;
    if (!el || sheet) return;
    const pw = el.offsetWidth;
    const ph = el.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 12;
    if (!anchor || !anchor.isConnected) {
      place = { left: Math.max(gap, (vw - pw) / 2), top: Math.max(gap, (vh - ph) / 3), originX: 50, originY: 50, maxHeight: vh - gap * 2, notch: -1, under: true };
      return;
    }
    const r = anchor.getBoundingClientRect();
    const below = vh - r.bottom - gap * 2;
    const above = r.top - gap * 2;
    const under = ph <= below || below >= above;
    const left = Math.min(Math.max(gap, r.left + r.width / 2 - pw / 2), Math.max(gap, vw - pw - gap));
    const top = under ? r.bottom + gap : Math.max(gap, r.top - gap - Math.min(ph, above));
    place = {
      left,
      top,
      originX: Math.round(((r.left + r.width / 2 - left) / Math.max(1, pw)) * 100),
      originY: under ? 0 : 100,
      maxHeight: under ? below : above,
      notch: Math.min(pw - 22, Math.max(22, r.left + r.width / 2 - left)),
      under,
    };
  }

  $effect(() => {
    // Re-place whenever the panel, its content or the layout changes.
    void spec;
    void sheet;
    if (!el) return;
    position();
    const ro = new ResizeObserver(position);
    ro.observe(el);
    window.addEventListener('resize', position);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', position);
    };
  });

  // Move the keyboard into a newly opened panel.
  $effect(() => {
    if (el && root) el.focus({ preventScroll: true });
  });

  let content = $state<HTMLDivElement>();
  $effect(() => {
    if (spec?.startAtTop && content) content.scrollTop = 0;
  });

  function outside(e: PointerEvent): void {
    if (!panels.root || !el) return;
    const target = e.target as Node | null;
    if (target && el.contains(target)) return;
    // Phone: Undo, Play and More stay in reach under a sheet (A4). Pressing them leaves the sheet open.
    if (sheet && target instanceof Element && target.closest('[data-dock]') && !target.closest('[data-open]')) return;
    // A message sits above every panel (D1): its Undo works without closing what is open.
    if (target instanceof Element && target.closest('[data-message]')) return;
    // What the open panel is about, drawn on the page (an effect's tab and ends): pressing it keeps the panel.
    if (target instanceof Element && target.closest('[data-keeps-panel]')) return;
    const anchor = panels.root.anchor;
    const onAnchor = !!(anchor && target && anchor.contains(target));
    // A press on another opener switches panels in one press, on every screen.
    const onOpener = target instanceof Element && !!target.closest('[data-open]');
    if (sheet && !onOpener) {
      // A sheet covers the song: the press that closes it must not also change what is underneath.
      panels.close('outside');
      swallow(e);
      return;
    }
    panels.close('outside', onAnchor);
  }

  /** Stop this press, and the click that follows it, from reaching what was pressed. */
  function swallow(e: PointerEvent): void {
    e.preventDefault();
    e.stopPropagation();
    const stop = (c: Event): void => {
      c.preventDefault();
      c.stopPropagation();
      done();
    };
    const done = (): void => {
      clearTimeout(timer);
      document.removeEventListener('click', stop, true);
      document.removeEventListener('pointerdown', done, true);
    };
    const timer = setTimeout(done, 700);
    document.addEventListener('click', stop, true);
    // The next press is a new one: let it through. (Added after this press has finished travelling.)
    setTimeout(() => document.addEventListener('pointerdown', done, true), 0);
  }

  function key(e: KeyboardEvent): void {
    if (!panels.root) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      panels.close('esc');
      return;
    }
    // Tab goes round inside the panel instead of wandering off behind it.
    if (e.key !== 'Tab' || !el) return;
    const stops = [...el.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
      (s) => !s.hasAttribute('disabled') && s.offsetParent !== null,
    );
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (!first || !last) return;
    const at = document.activeElement;
    const inside = !!at && el.contains(at) && at !== el;
    if (e.shiftKey ? !inside || at === first : !inside || at === last) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  }

  $effect(() => {
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', key);
    };
  });

  /** Grow from the opener (desktop) or slide up (phone). With less motion: a short fade. */
  function appear(_node: Element, { out = false }: { out?: boolean } = {}) {
    if (reducedMotion()) return { duration: ms(T.quick), css: (t: number) => `opacity:${t}` };
    if (sheet) {
      return { duration: out ? T.quick : T.move, easing: settle, css: (t: number) => `transform: translateY(${(1 - t) * 100}%)` };
    }
    return { duration: out ? T.press : T.quick, easing: settle, css: (t: number) => `opacity:${t}; transform: scale(${0.9 + 0.1 * t})` };
  }

  /** Going deeper: the next page slides in from the right; going back, from the left (E3). */
  function slide(_node: Element) {
    if (reducedMotion()) return { duration: ms(T.quick), css: (t: number) => `opacity:${t}` };
    return { duration: T.move, easing: settle, css: (t: number) => `opacity:${0.4 + 0.6 * t}; transform: translateX(${(1 - t) * dir * 36}px)` };
  }
</script>

{#if root && spec}
  {#if sheet && !halfway}
    <div class="scrim" aria-hidden="true" style:opacity={Math.max(0.15, 1 - pull / 320)} transition:fade={{ duration: ms(T.move) }}></div>
  {/if}
  {#key root.id}
    <div
      bind:this={el}
      class="panel {sheet ? 'sheet' : 'pop'} size-{spec.size ?? 'panel'}"
      class:above={!place.under}
      style:--notch={sheet || place.notch < 0 ? undefined : place.notch + 'px'}
      role="dialog"
      aria-modal={sheet ? 'true' : undefined}
      aria-label={spec.title}
      tabindex="-1"
      data-panel={spec.id}
      style:left={sheet ? undefined : place.left + 'px'}
      style:top={sheet ? undefined : place.top + 'px'}
      style:max-height={sheet || !place.maxHeight ? undefined : place.maxHeight + 'px'}
      style:transform-origin="{place.originX}% {place.originY}%"
      style:translate={sheet && pull > 0 ? `0 ${pull}px` : undefined}
      class:held
      class:halves={sheet && !!root.half}
      class:low={sheet && !!root.half && !!root.low}
      class:peek={sheet && !!root.half && peeking}
      class:full
      data-height={sheet && root.half ? (full ? 'full' : 'half') : undefined}
      in:appear
      out:appear={{ out: true }}
    >
      <header
        use:gestures={{
          dragAtOnce: true,
          onDragStart: () => {
            pull = 0;
            held = sheet;
          },
          onDragMove: (d) => (pull = sheet ? Math.max(0, d.dy) : 0),
          onDragEnd: (d) => {
            held = false;
            // Pulled up on a half sheet: it grows to full height.
            if (sheet && root?.half && !full && d.dy < -40) full = true;
            // Pulled down on a full one that started at half: back to half. Further: it slides away.
            else if (sheet && root?.half && full && d.dy > 70 && d.dy < 180) full = false;
            // Let go far enough: it slides away from where it is. Otherwise it springs back.
            else if (sheet && d.dy > 70) panels.close('done');
            pull = 0;
          },
        }}
      >
        {#if sheet && root.half}
          <button
            type="button"
            class="grip-btn"
            aria-label={full ? 'Make this smaller, to see the song' : 'Make this taller'}
            data-sheet-grip
            data-help="Drag this up for more room, or down to see the song again. A press switches between the two."
            data-help-title="Sheet height"
            onclick={() => (full = !full)}
          ><span class="grip" aria-hidden="true"></span></button>
        {:else if sheet}<span class="grip" aria-hidden="true"></span>{/if}
        {#if !spec.bare && !(spec.size === 'menu' && !sheet)}
        <div class="bar">
          {#if panels.depth > 1}
            {@const parent = spec.big ? panels.stack[panels.depth - 2] : null}
            <button class="back" class:named={!!parent} type="button" aria-label={parent ? `Back to ${parent.title}` : 'Back'} onclick={() => panels.back()}>
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
              {#if parent}<span>{parent.title}</span>{/if}
            </button>
          {/if}
          {#key spec.title}<h2 in:fade={{ duration: ms(T.quick) }}>{spec.big && panels.depth > 1 ? '' : spec.title}</h2>{/key}
          <button class="done" type="button" onclick={() => panels.close('done')}>Done</button>
        </div>
        {/if}
      </header>
      <div class="body" bind:this={content}>
        {#key spec.id}
          {@const Content = spec.component}
          <div class="page" in:slide>{#if spec.big && !spec.bare}<h3 class="big">{spec.title}</h3>{/if}<Content {...spec.props ?? {}} /></div>
        {/key}
      </div>
    </div>
  {/key}
{/if}

<style>
  /* The phone's dock (Undo, Play, More) stays above sheets: they rise from behind it.
     --dock-h is its height, set by the phone shell; 0 elsewhere. */
  .scrim {
    position: fixed;
    inset: 0 0 var(--dock-h, 0px);
    z-index: 40;
    background: color-mix(in srgb, var(--deep) 30%, transparent);
    pointer-events: none;
  }
  .panel {
    position: fixed;
    z-index: 41;
    display: flex;
    flex-direction: column;
    background: var(--card);
    color: var(--ink);
    border: 1.5px solid var(--edge);
    outline: none;
  }
  .pop {
    border-radius: var(--r-panel);
    box-shadow: 0 5px 0 var(--edge);
    width: max-content;
    min-width: 232px;
    max-width: min(420px, calc(100vw - 16px));
  }
  /* The little corner that points at the control the panel came from. */
  .pop::before {
    content: "";
    position: absolute;
    top: -7.5px;
    left: var(--notch, -100px);
    width: 12px;
    height: 12px;
    margin-left: -6px;
    background: var(--card);
    border-left: 1.5px solid var(--edge);
    border-top: 1.5px solid var(--edge);
    transform: rotate(45deg);
  }
  .pop.above::before {
    top: auto;
    bottom: -7.5px;
    transform: rotate(225deg);
  }
  .pop.size-menu { min-width: 204px; }
  .pop.size-menu::before { display: none; }
  .pop.size-tall { width: min(560px, calc(100vw - 16px)); max-width: none; }
  .pop.size-wide { width: min(640px, calc(100vw - 16px)); max-width: none; }
  .sheet {
    transition: translate var(--t-quick) var(--ease-spring), bottom var(--t-quick) var(--ease-settle);
    left: 0;
    right: 0;
    bottom: calc(var(--dock-h, 0px) + var(--msg-h, 0px));
    max-height: calc(88dvh - var(--dock-h, 0px) - var(--msg-h, 0px));
    border-radius: var(--r-sheet) var(--r-sheet) 0 0;
    border-width: 1.5px 0 0;
    padding-bottom: var(--sheet-safe, env(safe-area-inset-bottom, 0px));
  }
  /* Tablets and phones on their side: a sheet as wide as the screen is hard to read. */
  @media (min-width: 700px) {
    .sheet {
      max-width: 640px;
      margin: 0 auto;
      border-width: 1.5px 1.5px 0;
    }
  }
  .sheet.held { transition: none; }
  /* B1: half height leaves the song in view above; full gives the notes the room. */
  .sheet.halves {
    height: min(56dvh, calc(88dvh - var(--dock-h, 0px) - var(--msg-h, 0px)));
    transition: translate var(--t-quick) var(--ease-spring), bottom var(--t-quick) var(--ease-settle), height var(--t-move) var(--ease-settle);
  }
  .sheet.halves.low:not(.full) { height: min(42dvh, calc(88dvh - var(--dock-h, 0px) - var(--msg-h, 0px))); }
  .sheet.halves.peek:not(.full) { height: min(32dvh, calc(88dvh - var(--dock-h, 0px) - var(--msg-h, 0px))); }
  .sheet.halves.full { height: calc(88dvh - var(--dock-h, 0px) - var(--msg-h, 0px)); }
  .sheet.halves .body { flex: 1; min-height: 0; }
  .grip-btn {
    display: block;
    width: 100%;
    min-height: 22px;
    padding: 0;
    border: 0;
    background: transparent;
  }
  .grip-btn .grip { margin: 9px auto 6px; }
  header {
    flex: none;
    touch-action: none;
  }
  .grip {
    display: block;
    width: 36px;
    height: 4px;
    border-radius: 2px;
    background: var(--edge);
    margin: 9px auto 2px;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 11px 9px 4px 13px;
  }
  .sheet .bar { padding: 8px 10px 2px 14px; }
  h2 {
    flex: 1;
    font-weight: 700;
    font-size: 15px;
    line-height: 1.2;
  }
  .back,
  .done {
    border: 0;
    background: transparent;
    color: var(--ink);
    border-radius: 8px;
    min-height: 28px;
    padding: 3px 8px;
    font-weight: 500;
    font-size: 13px;
  }
  .sheet .back,
  .sheet .done { min-height: var(--touch); font-size: var(--fs-button); }
  .back {
    display: inline-flex;
    align-items: center;
    margin-left: -6px;
  }
  .back:hover,
  .done:hover { background: var(--cell); }
  .back.named { gap: 6px; font-weight: 700; }
  .big { margin: 0 4px 12px; font-size: 20px; font-weight: 700; line-height: 1.2; }
  .body {
    padding: 7px 13px 13px;
    overflow: auto;
    overscroll-behavior: contain;
  }
  .size-menu.pop .body { padding: 6px; }
  .sheet .body { padding: 8px 14px 16px; }
</style>
