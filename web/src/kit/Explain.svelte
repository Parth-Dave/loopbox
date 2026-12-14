<!--
  Kit "What's this?" mode: a way to learn the app by poking at it. While it is on, pressing any
  control explains it in plain words instead of using it. Done (or Esc) goes straight back.
  A control explains itself by carrying data-help (and data-help-title). The Studio and Learn
  both use this one.
    below   controls the bar sits above on a phone (a dock or tabs), as a selector
    link    an extra link for some controls, e.g. the lesson that teaches them
-->
<script lang="ts">
  import { fly } from 'svelte/transition';
  import { ms, T } from './motion';
  import { inApp } from './route.svelte';

  interface Props {
    on: boolean;
    onoff: () => void;
    below?: string;
    link?: (el: HTMLElement) => { href: string; label: string } | undefined;
  }
  let { on, onoff, below = '[data-dock], [data-tabs]', link }: Props = $props();

  let marked: HTMLElement | null = null;
  let explained = $state<{ title: string; text: string; link?: { href: string; label: string } } | null>(null);
  /** Distance from the bottom of the screen, so the bar never covers the controls it explains. */
  let bottom = $state(14);

  function place(): void {
    const under = document.querySelector(below);
    bottom = under ? Math.round(window.innerHeight - under.getBoundingClientRect().top) + 10 : 40;
  }

  function unmark(): void {
    marked?.removeAttribute('data-explained');
    marked = null;
  }

  /** The press that would have used a control: explain it instead. */
  function press(e: Event): void {
    const target = e.target as HTMLElement | null;
    if (!target || target.closest('[data-explain-ui]')) return;
    e.stopPropagation();
    const el = target.closest<HTMLElement>('[data-help]');
    if (el && e.cancelable) e.preventDefault();
    if (e.type !== 'pointerdown') return;
    unmark();
    if (!el) {
      explained = null;
      return;
    }
    marked = el;
    el.setAttribute('data-explained', 'true');
    const title = el.dataset.helpTitle ?? el.getAttribute('aria-label') ?? el.textContent?.trim() ?? '';
    explained = { title, text: el.dataset.help ?? '', link: link?.(el) };
  }

  function key(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onoff();
    }
  }

  $effect(() => {
    if (!on) return;
    explained = null;
    // Touch scrolling is left alone, so a long page can still be looked over.
    const events = ['pointerdown', 'pointerup', 'click', 'contextmenu'] as const;
    for (const type of events) document.addEventListener(type, press, { capture: true, passive: false });
    window.addEventListener('keydown', key, true);
    window.addEventListener('resize', place);
    document.body.classList.add('explain');
    place();
    return () => {
      for (const type of events) document.removeEventListener(type, press, { capture: true });
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('resize', place);
      document.body.classList.remove('explain');
      unmark();
    };
  });
</script>

{#if on}
  <aside class="explain" data-explain-ui data-explain role="status" style:--bottom="{bottom}px" in:fly={{ y: 12, duration: ms(T.quick) }}>
    <div class="text">
      {#if explained}
        <b>{explained.title}</b>
        <p>{explained.text}</p>
      {:else}
        <b>What’s this?</b>
        <p>Press anything with a dotted outline to see what it does. Nothing will change while this is on.</p>
      {/if}
    </div>
    {#if explained?.link}
      <a class="go" href={explained.link.href} use:inApp data-explain-link onclick={onoff}>{explained.link.label}</a>
    {/if}
    <button type="button" onclick={onoff}>Done</button>
  </aside>
{/if}

<style>
  .explain {
    position: fixed;
    z-index: 70;
    left: 50%;
    bottom: var(--bottom, 14px);
    transform: translateX(-50%);
    width: min(460px, calc(100vw - 28px));
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 11px 12px;
    border-radius: var(--r-panel);
    background: var(--ink);
    color: var(--paper);
    box-shadow: 0 4px 0 var(--hot);
  }
  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 13.5px;
  }
  p { line-height: 1.35; font-weight: 500; }
  button, .go {
    flex: none;
    border: 0;
    border-radius: 3px;
    min-height: 34px;
    padding: 4px 12px;
    background: var(--paper);
    color: var(--ink);
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    text-decoration: none;
    font-size: 14px;
  }
  .go { background: var(--hot); color: #fff; white-space: nowrap; }
  :global(body.explain [data-explained]) { outline-style: solid !important; outline-width: 2.5px !important; }
</style>
