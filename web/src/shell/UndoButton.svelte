<!--
  Undo (FLOW-13). A press takes back the last change; holding it (or right-clicking)
  lists the recent steps, newest first, to go back several at once (D2).
-->
<script lang="ts">
  import Button from '../kit/Button.svelte';
  import Icon from '../kit/Icon.svelte';
  import { gestures } from '../kit/gestures';
  import { panels } from '../kit/panels.svelte';
  import { cmd } from '../state/commands';
  import { songStore } from '../state/song.svelte';
  import UndoList from './UndoList.svelte';

  let { quiet = false }: { quiet?: boolean } = $props();
  let el = $state<HTMLButtonElement | null>(null);
  /** The release after a hold must not also undo. */
  let heldAt = -Infinity;

  function list(): void {
    if (!songStore.canUndo) return;
    heldAt = performance.now();
    // After a hold, the gestures action stops the click the finger's lift would make,
    // so it cannot land on the list that just opened.
    panels.open({ id: 'undo-list', title: 'Undo back to', component: UndoList, anchor: el, size: 'menu' });
  }
</script>

<span class="wrap" use:gestures={{ onHold: list, onMenu: list }}>
  <Button
    bind:el
    variant={quiet ? 'quiet' : 'plain'}
    disabled={!songStore.canUndo}
    title="Ctrl+Z · hold for the list"
    data-undo
    data-help="Takes back the last change. Hold it to see the recent changes and go back several at once."
    data-help-title="Undo"
    onclick={() => {
      if (performance.now() - heldAt > 600) cmd.undo();
    }}
  ><Icon name="undo" />Undo</Button>
</span>

<style>
  .wrap { display: inline-flex; }
  .wrap > :global(.btn) { gap: 6px; flex: 1; }
</style>
