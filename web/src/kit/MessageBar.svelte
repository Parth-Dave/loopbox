<!--
  The message bar (docs/redesign/10, D1). Mount it once, at the end of the app.
  Icon, words, an action such as Undo, and a thin line that runs out. A finger or
  pointer resting on it pauses the line; a swipe sideways or down sends it away.
  It sits above every panel, so an open sheet never hides it.
-->
<script lang="ts">
  import { fly } from 'svelte/transition';
  import Icon, { type IconName } from './Icon.svelte';
  import { messages, type MessageKind } from './messages.svelte';
  import { ms, settle, T } from './motion';

  /** Space to leave under the bar, e.g. for a phone's play row. */
  let { bottom = 16 }: { bottom?: number } = $props();

  const ICON: Record<MessageKind, IconName> = { done: 'check', undo: 'check', info: 'info', warn: 'warn' };

  let drag = $state({ x: 0, y: 0 });
  /** The bar's height while it shows. A phone sheet rises above it (--msg-h), so a message never covers a sheet's buttons. */
  let height = $state(0);
  $effect(() => {
    const h = messages.current ? height : 0;
    document.documentElement.style.setProperty('--msg-h', h ? h + 14 + 'px' : '0px');
  });
  let start = $state<{ x: number; y: number; id: number } | null>(null);

  /** Read everything before hiding: once hidden, the message is gone. */
  function press(id: number, run: () => void): void {
    messages.hide(id);
    run();
  }

  function down(e: PointerEvent): void {
    if ((e.target as Element).closest('button')) return;
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    messages.pause();
  }
  function move(e: PointerEvent): void {
    if (!start || e.pointerId !== start.id) return;
    drag = { x: e.clientX - start.x, y: Math.max(0, e.clientY - start.y) };
  }
  function up(e: PointerEvent): void {
    if (!start || e.pointerId !== start.id) return;
    start = null;
    const away = Math.abs(drag.x) > 70 || drag.y > 36;
    drag = { x: 0, y: 0 };
    if (away) messages.hide();
    else if (e.pointerType !== 'mouse') messages.resume();
  }
</script>

<div class="host" bind:offsetHeight={height} style:bottom="calc({bottom}px + env(safe-area-inset-bottom, 0px))" aria-live="polite">
  {#if messages.current}
    {@const m = messages.current}
    {#key m.id}
      <div
        class="msg {m.kind}"
        class:held={!!start}
        class:two={!!m.also && !!m.action}
        role="status"
        data-message={m.kind}
        style:translate="{drag.x}px {drag.y}px"
        style:opacity={1 - Math.min(0.6, Math.abs(drag.x) / 200 + drag.y / 120)}
        in:fly={{ y: 16, duration: ms(T.quick), easing: settle }}
        out:fly={{ y: 16, duration: ms(T.press), easing: settle }}
        onpointerenter={(e) => e.pointerType === 'mouse' && messages.pause()}
        onpointerleave={(e) => e.pointerType === 'mouse' && messages.resume()}
        onpointerdown={down}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={up}
      >
        <span class="ic"><Icon name={ICON[m.kind]} /></span>
        <span class="text">{m.text}</span>
        {#if m.also}
          {@const also = m.also}
          <button type="button" class="act also" data-message-also onclick={() => press(m.id, also.run)}>{also.label}</button>
        {/if}
        {#if m.action}
          {@const action = m.action}
          <button type="button" class="act" onclick={() => press(m.id, action.run)}>
            {#if m.kind === 'undo'}<Icon name="undo" size={14} />{/if}{action.label}
          </button>
        {/if}
        <button type="button" class="x" aria-label="Close message" onclick={() => messages.hide()}><Icon name="close" size={14} /></button>
        {#if m.stay > 0}
          <i class="left" class:paused={messages.paused} style:animation-duration="{m.stay}ms" aria-hidden="true"></i>
        {/if}
      </div>
    {/key}
  {/if}
</div>

<style>
  .host {
    position: fixed;
    left: 0;
    right: 0;
    z-index: var(--z-message);
    display: grid;
    place-items: center;
    pointer-events: none;
    padding: 0 var(--s-3);
  }
  .msg {
    grid-area: 1 / 1;
    position: relative;
    overflow: hidden;
    pointer-events: auto;
    touch-action: none;
    display: flex;
    align-items: center;
    gap: var(--s-2);
    width: min(100%, 440px);
    min-height: 48px;
    padding: var(--s-1) var(--s-1) var(--s-1) var(--s-3);
    border-radius: 12px;
    background: var(--ink);
    color: var(--paper);
    box-shadow: var(--depth-message);
    font-size: var(--fs-body);
    font-weight: 700;
    transition: translate var(--t-quick) var(--ease-spring), opacity var(--t-quick) var(--ease-settle);
  }
  .msg.held { transition: none; }
  .ic { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; flex: none; }
  .done .ic, .undo .ic { background: var(--t-sage); color: var(--deep); }
  .info .ic { background: var(--t-cobalt); color: var(--deep); }
  .warn .ic { background: var(--t-marigold); color: var(--deep); }
  .text { flex: 1; min-width: 0; line-height: 1.3; }
  button {
    border: 0;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 38px;
    font-weight: 700;
    font-size: var(--fs-body);
    flex: none;
  }
  .act {
    padding: 0 var(--s-3);
    border-radius: 9px;
    background: var(--paper);
    color: var(--ink);
  }
  .x {
    justify-content: center;
    width: 32px;
    padding: 0;
    border-radius: 8px;
    background: transparent;
    color: color-mix(in srgb, var(--paper) 70%, transparent);
  }
  .left {
    position: absolute;
    left: 0;
    bottom: 0;
    height: 3px;
    width: 100%;
    background: var(--hot);
    transform-origin: left;
    animation-name: run-out;
    animation-timing-function: linear;
    animation-fill-mode: forwards;
  }
  .left.paused { animation-play-state: paused; }
  /* Two actions ("Move instead" and Undo): the words keep the first line, the buttons go under them. */
  .msg.two { flex-wrap: wrap; row-gap: 4px; padding-top: var(--s-2); padding-bottom: var(--s-2); }
  .msg.two .text { flex: 1 1 calc(100% - 22px - 32px - 2 * var(--s-2)); }
  .msg.two .x { order: 1; }
  .msg.two .act { order: 2; }
  .msg.two .also { margin-left: auto; }
  @keyframes run-out { to { transform: scaleX(0); } }
  @media (pointer: coarse) {
    .msg { font-size: var(--fs-button); }
    .act { min-height: var(--touch); font-size: var(--fs-button); }
    .x { min-height: var(--touch); width: var(--touch); }
  }
  @media (prefers-reduced-motion: reduce) {
    .left { animation: none; }
  }
</style>
