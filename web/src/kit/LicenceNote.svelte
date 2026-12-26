<!--
  Open-source and licence notices required for the Strudel build (DEC-026, Strudel's FAQ and AGPL-3.0):
  Loopbox's own source availability, the AGPL text link, and Strudel's copyright notice kept in the interface.
-->
<script lang="ts">
  let { sourceHref }: { sourceHref: string } = $props();
  const external = $derived(!sourceHref.startsWith('mailto:'));
</script>

<div class="lic" data-licence>
  <p>Loopbox is free software under the <a href="/LICENSE.txt" target="_blank" rel="noopener">AGPL-3.0 licence</a> · <a href={sourceHref} target={external ? '_blank' : undefined} rel={external ? 'noopener' : undefined}>Source code</a></p>
  <p>Sound engine: <a href="https://codeberg.org/uzu/strudel" target="_blank" rel="noopener">Strudel</a> · Copyright (C) 2022–2025 Strudel contributors · AGPL-3.0-or-later</p>
</div>

<style>
  .lic { padding: 8px 12px; color: var(--mute); font: 11px/1.45 var(--font-ui, sans-serif); border-top: 1px solid var(--edge); }
  .lic p { margin: 2px 0; }
  .lic a { color: inherit; text-decoration: underline; }
</style>
