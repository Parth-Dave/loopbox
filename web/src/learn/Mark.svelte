<!-- A lesson's circle (docs/redesign/learn-board.html, section 2): empty, up next, a ring that
     fills page by page, or sage with a tick. A dot means an answer was shown; projects are square. -->
<script lang="ts">
  import Icon from '../kit/Icon.svelte';
  import type { MarkView } from './view';
  let { mark, size = 'normal' }: { mark: MarkView; size?: 'normal' | 'small' | 'mini' } = $props();
</script>

<span
  class="lc {size}"
  class:done={mark.kind === 'done'}
  class:next={mark.kind === 'next'}
  class:prog={mark.kind === 'prog'}
  class:help={mark.help}
  class:proj={mark.project}
  style:--p={mark.pct}
  data-mark={mark.kind}
  aria-hidden="true"
>
  {#if mark.kind === 'done'}<Icon name="check" size={size === 'normal' ? 15 : size === 'small' ? 13 : 11} />{:else if mark.kind === 'prog'}<b>{mark.label}</b>{:else}{mark.label}{/if}
</span>

<style>
  .lc {
    --d: 30px;
    width: var(--d); height: var(--d); flex: none; position: relative;
    border-radius: 50%; border: 2px solid var(--edge); background: var(--card); color: var(--ink);
    display: inline-flex; align-items: center; justify-content: center;
    font: 400 13px var(--font-slab);
  }
  .small { --d: 26px; font-size: 12px; }
  .mini { --d: 20px; font-size: 10px; border-width: 1.5px; }
  .done { background: var(--t-sage); border-color: var(--t-sage); color: #2C3352; }
  .next { background: var(--ink); border-color: var(--ink); color: var(--paper); box-shadow: 0 0 0 4px color-mix(in srgb, var(--hot) 55%, transparent); }
  .prog { border: none; background: conic-gradient(var(--ink) calc(var(--p) * 1%), var(--beat) 0); }
  .prog b { position: absolute; inset: 4px; border-radius: 50%; background: var(--card); display: flex; align-items: center; justify-content: center; font-weight: 400; }
  .mini.prog b { inset: 3px; }
  .help::after { content: ''; position: absolute; top: -3px; right: -4px; width: 11px; height: 11px; border-radius: 50%; background: var(--ink); border: 2.5px solid var(--card); }
  .mini.help::after { width: 8px; height: 8px; right: -3px; border-width: 2px; }
  .proj { border-radius: 9px; }
  .proj.prog b { border-radius: 6px; }
  .mini.proj { border-radius: 6px; }
</style>
