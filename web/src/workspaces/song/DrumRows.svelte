<!--
  Drum rows (docs/redesign/12, renders 3 and 4; DEC-025): every drum of the kit, grouped as
  it sits in the kit. A ticked row is shown on this instrument; pressing a row shows it or
  takes it away. Phone: one level deeper in the notes sheet. Desktop: a floating panel.
-->
<script lang="ts">
  import { instrument, kitOf } from '../../core/audio/instruments';
  import { shownRows, trackById } from '../../core/song/actions';
  import { input } from '../../kit/input.svelte';
  import { cmd } from '../../state/commands';
  import { songStore } from '../../state/song.svelte';

  let { trackId }: { trackId: string } = $props();

  const track = $derived(trackById(songStore.song, trackId));
  const def = $derived(track ? instrument(track.type) : null);
  const shown = $derived(new Set(def?.kind === 'drum' && track ? shownRows(def, track).map((r) => r.id) : []));
  const groups = $derived(
    def?.kind === 'drum'
      ? (def.groups ?? [{ label: 'Drums', rows: kitOf(def).map((r) => r.id) }]).map((g) => ({
          label: g.label,
          rows: kitOf(def).filter((r) => g.rows.includes(r.id)),
        }))
      : [],
  );
  /** The words after the drum's name in its help: "Crash: a long, bright splash…" → "A long, bright splash…". */
  const about = (help: string): string => {
    const rest = help.slice(help.indexOf(':') + 1).trim();
    return rest.charAt(0).toUpperCase() + rest.slice(1);
  };
</script>

<div class="rows" class:compact={input.layout === 'desktop'} data-drum-rows>
  {#each groups as g (g.label)}
    <div class="grp">{g.label}</div>
    {#each g.rows as r (r.id)}
      {@const on = shown.has(r.id)}
      <button
        type="button"
        class="drow"
        class:on
        role="switch"
        aria-checked={on}
        data-drum-row={r.id}
        data-help="{about(r.help)} {on ? 'Press to take this row away; its hits go with it, and Undo brings them back.' : 'Press to add its row to every block of this instrument.'}"
        data-help-title={r.label}
        onclick={() => track && cmd.setDrumRow(track.id, r.id, !on)}
      >
        <span class="box" aria-hidden="true">
          {#if on}<svg viewBox="0 0 12 12"><path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>{/if}
        </span>
        <span class="txt"><b>{r.label}</b><small>{about(r.help)}</small></span>
        <span class="v">{on ? 'shown' : 'add'}</span>
      </button>
    {/each}
  {/each}
  <p class="note">Taking a row away also takes its hits; Undo brings them back.</p>
</div>

<style>
  .rows {
    display: flex;
    flex-direction: column;
    min-width: 272px;
  }
  .grp {
    font: 700 10px var(--font-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--mute);
    padding: 8px 4px 2px;
  }
  .grp:first-child { padding-top: 0; }
  .drow {
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
    min-height: var(--touch, 44px);
    padding: 7px 4px;
    border: 0;
    border-top: 1px solid var(--edge);
    background: none;
    color: var(--ink);
    text-align: left;
    touch-action: manipulation;
  }
  .grp + .drow { border-top: 0; }
  .drow:hover { background: color-mix(in srgb, var(--ink) 6%, transparent); border-radius: 10px; }
  .drow:focus-visible { outline: 2px solid var(--ink); outline-offset: -2px; border-radius: 10px; }
  .box {
    width: 20px;
    height: 20px;
    border-radius: 6px;
    border: 1.5px solid var(--edge);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .on .box { background: var(--t-cobalt); border-color: var(--t-cobalt); color: #fff; }
  .box svg { width: 12px; height: 12px; }
  .txt { display: flex; flex-direction: column; min-width: 0; }
  .txt b { font-size: 14px; }
  .txt small { font-size: 12px; color: var(--mute); }
  .v {
    font: 400 10.5px var(--font-mono);
    color: var(--mute);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .note { margin: 8px 4px 0; font-size: 12px; color: var(--mute); line-height: 1.4; }
  /* Desktop: the list is a floating panel; the words under each drum are left to "What's this?". */
  .compact .txt small { display: none; }
  .compact .drow { min-height: 0; padding: 6px 4px; }
</style>
