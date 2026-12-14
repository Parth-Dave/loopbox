<!-- A round's questions as dots: right, missed, the current one, and those to come. -->
<script lang="ts">
  import Icon from '../kit/Icon.svelte';
  let { marks, at }: { marks: ('r' | 'm' | null)[]; at: number } = $props();
</script>

<span class="dots" aria-hidden="true">
  {#each marks as m, i (i)}
    <i class:r={m === 'r'} class:m={m === 'm'} class:c={!m && i === at}>{#if m === 'r'}<Icon name="check" size={10} />{:else if m === 'm'}<Icon name="close" size={10} />{/if}</i>
  {/each}
</span>

<style>
  .dots { display: flex; gap: 5px; }
  i { width: 18px; height: 18px; border-radius: 50%; background: var(--cell); border: 1.5px solid var(--edge); display: flex; align-items: center; justify-content: center; }
  i.r { background: var(--t-sage); border-color: var(--t-sage); color: #2C3352; }
  i.m { background: var(--card); color: var(--mute); }
  i.c { background: var(--ink); border-color: var(--ink); }
</style>
