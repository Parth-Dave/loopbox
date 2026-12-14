<!-- One song's menu in My songs: rename, copy ("<title> copy") and delete (with Undo; the last song stays). -->
<script lang="ts">
  import Button from '../../kit/Button.svelte';
  import MenuItem from '../../kit/MenuItem.svelte';
  import { panels } from '../../kit/panels.svelte';
  import { cmd } from '../../state/commands';
  import { songStore } from '../../state/song.svelte';

  let { id }: { id: string } = $props();
  const row = $derived(songStore.songs.find((r) => r.id === id));
  const last = $derived(songStore.songs.length <= 1);
  let naming = $state(false);
  let name = $state('');
  let field = $state<HTMLInputElement | null>(null);

  function rename(): void {
    cmd.renameSong(id, name);
    naming = false;
    panels.back();
  }
  $effect(() => {
    if (naming) field?.focus();
  });
</script>

<div class="menu" data-song-menu-panel>
  {#if naming}
    <form
      class="rename"
      onsubmit={(e) => {
        e.preventDefault();
        rename();
      }}
    >
      <input bind:this={field} bind:value={name} maxlength="60" placeholder="Untitled song" aria-label="New name" data-song-rename-input />
      <Button variant="primary" type="submit" data-song-rename-save>Save</Button>
    </form>
  {:else}
    <MenuItem
      icon="edit"
      data-song-rename
      data-help="Gives this song a new name."
      data-help-title="Rename"
      onclick={() => {
        name = row?.card?.title ?? '';
        naming = true;
      }}
    >Rename</MenuItem>
  {/if}
  <MenuItem
    icon="copy"
    data-song-duplicate
    data-help="Makes a copy of this song, named “… copy”, and opens it. The original stays as it is."
    data-help-title="Duplicate"
    onclick={() => {
      const at = id;
      panels.close();
      cmd.duplicateSong(at);
    }}
  >Duplicate</MenuItem>
  <MenuItem
    icon="trash"
    danger
    disabled={last}
    detail={last ? 'Your only song' : undefined}
    data-song-delete
    data-help="Deletes this song from this browser. Undo in the message brings it back. Your only song cannot be deleted."
    data-help-title="Delete"
    onclick={() => {
      const at = id;
      panels.back();
      cmd.deleteSong(at);
    }}
  >Delete</MenuItem>
</div>

<style>
  .menu { display: flex; flex-direction: column; min-width: 248px; }
  .rename { display: flex; gap: 8px; padding: 6px 4px 10px; }
  .rename input { flex: 1; min-width: 0; padding: 9px 11px; border: 1.5px solid var(--ink); border-radius: 10px; background: var(--paper); color: var(--ink); font: 700 15px var(--font-ui); }
</style>
