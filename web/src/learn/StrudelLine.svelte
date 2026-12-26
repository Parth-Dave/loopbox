<!-- The Strudel code for what this lesson page is playing or editing, one compact line per track. -->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { Song } from '../core/song/types';
  import { copyText } from '../platform/files';
  import { learnStrudelLines, STRUDEL_LEGEND } from './strudel-code';

  let { song }: { song: Song } = $props();
  const lines = $derived(learnStrudelLines(song));
  let copied = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function copy(): Promise<void> {
    if (!(await copyText(lines.map((l) => l.code).join('\n')))) return;
    copied = true;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      copied = false;
      timer = undefined;
    }, 1400);
  }

  onDestroy(() => {
    if (timer) clearTimeout(timer);
  });
</script>

{#if lines.length > 0}
  <section class="strudel-line" data-learn-strudel>
    <div class="top">
      <b>In Strudel</b>
      <span class="leg">{STRUDEL_LEGEND}</span>
      <button
        type="button"
        class="copy"
        aria-label="Copy Strudel code"
        data-strudel-copy
        data-help="Copies the Strudel pattern shown here so you can paste it into a code block."
        onclick={copy}
      >{copied ? 'Copied' : 'Copy'}</button>
    </div>
    {#each lines as line (line.trackId)}
      <div class="sl" data-strudel-line={line.trackId}>
        <span class="lbl">{line.label}</span>
        <code data-strudel-code>{line.code}</code>
      </div>
    {/each}
  </section>
{/if}

<style>
  .strudel-line {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    max-width: 100%;
    border: 1.5px solid var(--edge);
    border-radius: 12px;
    background: var(--card);
    padding: 10px 12px;
  }
  .top { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; min-width: 0; }
  .top b { font-size: 14px; color: var(--ink); }
  .leg { flex: 1 1 180px; min-width: 0; font-size: 12px; line-height: 1.4; color: var(--mute); }
  .copy {
    margin-left: auto;
    font: inherit;
    font-size: 12px;
    font-weight: 700;
    color: var(--ink);
    background: var(--cell);
    border: 1px solid var(--edge);
    border-radius: 8px;
    padding: 3px 10px;
    cursor: pointer;
    flex: none;
  }
  .sl { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 8px; align-items: baseline; min-width: 0; }
  .lbl { font-size: 12px; font-weight: 700; color: var(--mute); min-width: 0; overflow-wrap: anywhere; }
  .sl code {
    display: block;
    white-space: normal;
    overflow-wrap: anywhere;
    max-width: 100%;
    min-width: 0;
    font: 12px/1.5 var(--font-mono);
    background: var(--cell);
    padding: 5px 8px;
    border-radius: 6px;
    color: var(--ink);
  }
</style>
