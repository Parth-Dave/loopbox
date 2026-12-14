<!-- FLOW-09: menu for a bar number (hold it on a phone, right-click it with a mouse). -->
<script lang="ts">
  import MenuItem from '../../kit/MenuItem.svelte';
  import { panels } from '../../kit/panels.svelte';
  import { cmd } from '../../state/commands';
  import { songStore } from '../../state/song.svelte';
  import EffectChips from '../effects/EffectChips.svelte';
  import { sectionAt } from '../../core/song/sections';
  import { findEffect } from '../../core/song/effects';
  import { openSectionPanel } from './open';

  let { bar }: { bar: number } = $props();

  /** Read the bar first: once the menu closes, its own details are gone. */
  function run(f: (bar: number) => void): void {
    const at = bar;
    panels.close();
    f(at);
  }
</script>

<div class="list">
  <MenuItem icon="play" onclick={() => run(cmd.jump)}>Play from here</MenuItem>
  <MenuItem
    icon="edit"
    data-name-section
    onclick={() => {
      const at = bar;
      const anchor = document.querySelector<HTMLElement>(`[data-bar="${at}"]`);
      panels.close();
      openSectionPanel(at, anchor);
    }}
  >{sectionAt(songStore.song, bar) ? 'Rename this section' : 'Name a section from here'}</MenuItem>
  <MenuItem
    icon="insert"
    data-bar-insert
    data-help="Adds an empty bar before this one. Everything from here moves one bar later; a block that runs across gets one bar longer."
    data-help-title="Insert a bar before"
    onclick={() => run(cmd.insertBar)}
  >Insert a bar before</MenuItem>
  <MenuItem
    icon="copy"
    data-bar-duplicate
    data-help="Adds a copy of this bar straight after it, with every instrument’s notes and effects. Later bars move one bar on."
    data-help-title="Duplicate this bar"
    onclick={() => run(cmd.duplicateBar)}
  >Duplicate this bar</MenuItem>
  <MenuItem icon="trash" danger disabled={songStore.song.length <= 1} onclick={() => run(cmd.removeBar)}>
    Remove this bar
  </MenuItem>
  <div class="fx">
    <span class="t-sub">Effects on this bar, every instrument</span>
    <EffectChips
      label="Effects on bar {bar + 1}"
      withWhere={false}
      chips={(songStore.song.barFx ?? []).filter((f) => f.bar <= bar && bar < (f.to ?? f.bar + 1)).map((use) => ({ use, target: findEffect(songStore.song, use.id)?.target ?? { level: 'songBar' as const, bar }, where: (use.to ?? use.bar + 1) > use.bar + 1 }))}
      adds={[{ label: 'Effect', target: { level: 'songBar', bar } }]}
    />
  </div>
</div>

<style>
  .list { display: flex; flex-direction: column; min-width: 200px; }
  .fx { display: flex; flex-direction: column; gap: 6px; padding: 10px 8px 4px; border-top: 1px solid var(--edge); margin-top: 4px; }
</style>
