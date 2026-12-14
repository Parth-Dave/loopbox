<!-- Example panel content for the gallery. -->
<script lang="ts">
  import Button from './Button.svelte';
  import { panels } from './panels.svelte';
  import Self from './GalleryPanel.svelte';

  let { name }: { name: string } = $props();
</script>

<div class="body">
  <p>This is the {name} panel.</p>
  <Button small data-deeper onclick={() => panels.push({ id: name + '-deeper', title: 'One level deeper', component: Self, props: { name: 'deeper' } })}>
    Go deeper
  </Button>
</div>

<style>
  .body {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
    min-width: 200px;
  }
  p { font-size: 14px; }
</style>
