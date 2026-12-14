<!--
  Kit Play button: the big PLAY on a pink ledge that sits by the thumb on a phone. The Studio's
  transport and a lesson's dock use the same one.
-->
<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements';

  interface Props extends HTMLButtonAttributes {
    playing?: boolean;
    /** The browser is still starting sound: a ring turns where the triangle was. */
    starting?: boolean;
    help?: string;
  }
  let { playing = false, starting = false, help, ...rest }: Props = $props();
</script>

<button type="button" class="play" class:down={playing} aria-pressed={playing} data-play data-help={help} data-help-title={help ? 'Play' : undefined} {...rest}>
  {#if starting}<i class="ring" aria-hidden="true"></i>{:else if playing}<i class="sq" aria-hidden="true"></i>{:else}<i class="tri" aria-hidden="true"></i>{/if}{playing ? 'STOP' : 'PLAY'}
</button>

<style>
  .play {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    height: 54px;
    border: 0;
    border-radius: var(--r-block);
    background: var(--ink);
    color: var(--paper);
    box-shadow: 0 4px 0 var(--hot);
    font-family: var(--font-slab);
    font-size: 18px;
    letter-spacing: 0.06em;
    touch-action: manipulation;
    transition: transform var(--t-press) var(--ease-settle), box-shadow var(--t-press) var(--ease-settle);
  }
  .play:active,
  .play.down {
    transform: translateY(4px);
    box-shadow: none;
  }
  .ring {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2.5px solid currentColor;
    border-right-color: transparent;
    animation: turn var(--t-loop) linear infinite;
  }
  @keyframes turn { to { rotate: 1turn; } }
  .tri {
    width: 0;
    height: 0;
    border-left: 11px solid currentColor;
    border-top: 7px solid transparent;
    border-bottom: 7px solid transparent;
  }
  .sq {
    width: 12px;
    height: 12px;
    border-radius: 2px;
    background: currentColor;
  }
</style>
