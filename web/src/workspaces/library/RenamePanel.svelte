<!-- More → the song's name: rename the open song (Undo covers it, as in the Song panel). -->
<script lang="ts">
  import Button from '../../kit/Button.svelte';
  import { panels } from '../../kit/panels.svelte';
  import { cmd } from '../../state/commands';
  import { songStore } from '../../state/song.svelte';

  let title = $state(songStore.song.title ?? '');
  let field = $state<HTMLInputElement | null>(null);
  $effect(() => {
    field?.focus();
    field?.select();
  });
</script>

<form
  class="rename"
  data-rename-panel
  onsubmit={(e) => {
    e.preventDefault();
    cmd.setTitle(title);
    panels.back();
  }}
>
  <label class="name">
    <input
      bind:this={field}
      bind:value={title}
      placeholder="Untitled song"
      maxlength="60"
      aria-label="Song name"
      data-rename-input
      data-help="The song’s name, shown at the top and used when you save or share it."
      data-help-title="Song name"
    />
    <span class="t-data count">{title.length} / 60</span>
  </label>
  <Button variant="primary" type="submit" data-rename-save>Save</Button>
</form>

<style>
  .rename { display: flex; flex-direction: column; gap: 10px; min-width: min(320px, 86vw); }
  .name { display: flex; align-items: center; gap: 8px; padding: 11px 12px; border: 1.5px solid var(--ink); border-radius: 12px; background: var(--paper); }
  .name input { flex: 1; min-width: 0; border: 0; background: transparent; color: var(--ink); font: 700 16px var(--font-ui); outline: none; }
  .name:focus-within { box-shadow: 0 0 0 2px var(--hot); }
  .count { color: var(--mute); }
</style>
