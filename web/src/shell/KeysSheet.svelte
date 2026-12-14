<!--
  G2: every key in one sheet (press ?). Read from the same list as the command box, so it
  never says a key that does not work.
-->
<script lang="ts">
  import { actions, GROUPS, mod } from './actions';

  const keyed = actions().filter((a) => a.keys);
  const EXTRA: { group: string; label: string; keys: string }[] = [
    { group: 'Block', label: 'Move between blocks', keys: '← → ↑ ↓' },
    { group: 'Block', label: 'Pick several blocks', keys: 'Shift+click' },
    { group: 'Block', label: 'Pick the next one too', keys: 'Shift+→' },
    { group: 'Block', label: 'Stop picking several', keys: 'Esc' },
    { group: 'Help', label: 'Find anything', keys: mod() + 'K' },
  ];
  const rows = [...keyed.map((a) => ({ group: a.group as string, label: a.keyLabel ?? a.label, keys: a.keys! })), ...EXTRA];
</script>

<div class="keys" data-keys-sheet>
  {#each GROUPS as g (g)}
    {@const mine = rows.filter((r) => r.group === g)}
    {#if mine.length}
      <section>
        <h3>{g}</h3>
        <dl>
          {#each mine as r (r.label)}
            <dt>{r.label}</dt>
            <dd><kbd>{r.keys}</kbd></dd>
          {/each}
        </dl>
      </section>
    {/if}
  {/each}
  <p class="t-sub">When Notes has focus, R toggles Record and Backspace clears the step at the cursor. On the song, number keys audition the selected instrument.</p>
</div>

<style>
  .keys { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px 22px; }
  h3 { margin: 0 0 6px; font: 700 10px var(--font-mono); letter-spacing: 0.08em; text-transform: uppercase; color: var(--mute); }
  dl { display: grid; grid-template-columns: 1fr auto; gap: 6px 12px; margin: 0; align-items: center; }
  dt { font-size: 13px; font-weight: 600; }
  dd { margin: 0; text-align: right; }
  kbd {
    padding: 2px 6px;
    border: 1.5px solid var(--edge);
    border-bottom-width: 2.5px;
    border-radius: 5px;
    background: var(--card);
    font: 600 10.5px var(--font-mono);
    white-space: nowrap;
  }
  p { grid-column: 1 / -1; margin: 4px 0 0; }
</style>
