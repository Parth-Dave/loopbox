<script module lang="ts">
  export interface Mark { mark: string; solid?: boolean }
</script>

<script lang="ts">
  let { type, mark, size = 12 }: { type: string; mark?: Mark; size?: number } = $props();
</script>

<svg class="mark" viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" data-mark={type}>
  {#if mark}
    <path d={mark.mark} fill={mark.solid ? 'currentColor' : 'none'} stroke={mark.solid ? 'none' : 'currentColor'} stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
  {:else}
    <circle cx="8" cy="8" r="2.5" fill="currentColor" />
  {/if}
</svg>

<style>
  .mark { flex: none; display: block; }
</style>
