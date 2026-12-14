<!--
  G1: the command box (Ctrl+K). Type a few letters of anything the Studio can do; the
  arrows move, Enter runs it. Each row shows its key, so the box also teaches the keys.
-->
<script lang="ts">
  import Icon from '../kit/Icon.svelte';
  import { panels } from '../kit/panels.svelte';
  import { actions, find, pickedWords, type Action } from './actions';

  let typed = $state('');
  let at = $state(0);
  let box = $state<HTMLInputElement | null>(null);
  let list = $state<HTMLElement | null>(null);
  const all = actions();
  const picked = pickedWords();
  const shown = $derived(find(all, typed));
  $effect.pre(() => {
    void typed;
    at = 0;
  });
  $effect(() => {
    box?.focus();
  });
  $effect(() => {
    list?.querySelector(`[data-row="${at}"]`)?.scrollIntoView({ block: 'nearest' });
  });

  function run(a: Action | undefined): void {
    if (!a || a.can === false) return;
    panels.close('done');
    a.run();
  }

  function key(e: KeyboardEvent): void {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = shown.length;
      if (n) at = (at + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(shown[at]);
    }
  }
</script>

<div class="cmd" data-command-box>
  <label class="field">
    <Icon name="search" />
    <input
      bind:this={box}
      bind:value={typed}
      type="text"
      placeholder="Find anything: tempo, mute, bass…"
      aria-label="Find anything"
      role="combobox"
      aria-expanded="true"
      aria-controls="cmd-list"
      aria-activedescendant={shown.length ? `cmd-${at}` : undefined}
      autocomplete="off"
      spellcheck="false"
      onkeydown={key}
    />
    <span class="esc t-data">Esc to close</span>
  </label>
  <ul id="cmd-list" role="listbox" aria-label="Actions" bind:this={list}>
    {#each shown as a, i (a.id)}
      {@const prev = shown[i - 1]}
      {#if !typed && (!prev || prev.group !== a.group)}<li class="group" role="presentation">{a.group}</li>{/if}
      <!-- The keyboard stays in the box above: it moves through these rows and runs them with Enter. -->
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <li
        id="cmd-{i}"
        role="option"
        aria-selected={i === at}
        aria-disabled={a.can === false ? 'true' : undefined}
        class:on={i === at}
        class:off={a.can === false}
        data-row={i}
        data-action={a.id}
        onpointermove={() => (at = i)}
        onclick={() => run(a)}
      >
        {#if a.ink}<i class="sw" data-ink={a.ink}></i>{:else if a.icon}<Icon name={a.icon} />{/if}
        <span class="label">{a.label}{#if a.detail}<small>{a.detail}</small>{/if}</span>
        {#if a.keys}<kbd>{a.keys}</kbd>{/if}
      </li>
    {:else}
      <li class="none" role="presentation">Nothing called “{typed}”. Try another word.</li>
    {/each}
  </ul>
  <p class="foot t-data">↑↓ move · Enter run · Acts on what is picked: <b>{picked}</b></p>
</div>

<style>
  /* As wide as the popover allows (420 px less its padding), edge to edge inside it. */
  .cmd { display: flex; flex-direction: column; width: min(394px, calc(100vw - 42px)); margin: -7px -13px -13px; }
  .field {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 11px 13px;
    border-bottom: 1.5px solid var(--edge);
  }
  input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--ink);
    font: 600 15px var(--font-ui);
  }
  input::placeholder { color: var(--mute); font-weight: 400; }
  ul { list-style: none; margin: 0; padding: 6px; max-height: min(420px, 60dvh); overflow: auto; }
  .group { padding: 9px 9px 4px; font: 700 10px var(--font-mono); letter-spacing: 0.08em; text-transform: uppercase; color: var(--mute); }
  li[role='option'] {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 36px;
    padding: 6px 9px;
    border-radius: 8px;
    cursor: pointer;
  }
  li.on { background: var(--cell); box-shadow: inset 3px 0 0 var(--ink); }
  li.off { opacity: 0.45; cursor: default; }
  .label { flex: 1; min-width: 0; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sw { width: 14px; height: 14px; border-radius: 4px; background: var(--c, var(--t-cobalt)); border: 1.5px solid var(--edge); flex: none; }
  kbd {
    flex: none;
    padding: 2px 6px;
    border: 1.5px solid var(--edge);
    border-bottom-width: 2.5px;
    border-radius: 5px;
    background: var(--card);
    font: 600 10.5px var(--font-mono);
    color: var(--ink);
  }
  .label small { margin-left: 8px; font: 400 11px var(--font-ui); color: var(--mute); }
  .esc { flex: none; font-size: 10px; color: var(--mute); }
  .foot b { color: var(--ink); }
  .none { padding: 18px 10px; color: var(--mute); font-size: 13px; }
  .foot { margin: 0; padding: 7px 13px 9px; border-top: 1.5px solid var(--edge); color: var(--mute); font-size: 10.5px; }
</style>
