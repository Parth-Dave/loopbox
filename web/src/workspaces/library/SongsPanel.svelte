<!--
  My songs (docs/redesign/07, "My songs"; FLOW-30): every song in this browser. Press a song
  to open it; "…" renames, copies or deletes it. Phone: one level deeper from More. Desktop:
  the popover under the song's name, with the name itself at the top.
-->
<script lang="ts">
  import { openStylePicker } from '../song/open-style';
  import Button from '../../kit/Button.svelte';
  import Icon from '../../kit/Icon.svelte';
  import { panels } from '../../kit/panels.svelte';
  import { cmd } from '../../state/commands';
  import { songStore } from '../../state/song.svelte';
  import OpenSharedPanel from './OpenSharedPanel.svelte';
  import SongMenu from './SongMenu.svelte';
  import SongPicture from './SongPicture.svelte';
  import { plural, whenText } from './when';

  let { popover = false }: { popover?: boolean } = $props();

  const song = $derived(songStore.song);
  let title = $state('');
  $effect.pre(() => {
    title = song.title ?? '';
  });
  const isOpen = (id: string): boolean => id === songStore.currentId && !songStore.visiting;
</script>

<div class="songs" class:popover data-songs-panel>
  {#if popover}
    <label class="name">
      <input
        bind:value={title}
        placeholder="Untitled song"
        maxlength="60"
        aria-label="Song name"
        data-songs-title
        data-help="The open song’s name, shown at the top and used when you save or share it."
        data-help-title="Song name"
        onchange={() => cmd.setTitle(title)}
        onkeydown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
      />
      <span class="t-data count">{title.length} / 60</span>
    </label>
  {/if}

  <ul class="list" aria-label="My songs">
    {#each songStore.songs as row (row.id)}
      {@const c = row.card}
      <li class="row" class:open={isOpen(row.id)} data-song-row={row.id}>
        <button
          type="button"
          class="pick"
          aria-current={isOpen(row.id) ? 'true' : undefined}
          data-help="Opens this song. The song you leave is already saved."
          data-help-title="A song"
          onclick={() => {
            const id = row.id;
            panels.close();
            cmd.openSong(id);
          }}
        >
          <SongPicture card={c} />
          <span class="words">
            <span class="t"><b>{c?.title || 'Untitled song'}</b>{#if isOpen(row.id)}<span class="badge t-data">Open</span>{/if}</span>
            <span class="t-data meta">{c ? [plural(c.bars, 'bar'), plural(c.types.length, 'instrument'), whenText(c.changed)].filter(Boolean).join(' · ') : '…'}</span>
          </span>
        </button>
        <button
          type="button"
          class="dots"
          aria-label="More for {c?.title || 'Untitled song'}"
          data-song-menu={row.id}
          data-help="Rename, copy or delete this song."
          data-help-title="Song menu"
          onclick={() => panels.push({ id: 'song-menu', title: c?.title || 'Untitled song', component: SongMenu, props: { id: row.id } })}
        ><Icon name="more" /></button>
      </li>
    {:else}
      <li class="empty t-mute">Your first song joins this list when you change it.</li>
    {/each}
  </ul>

  <div class="two">
    <Button
      variant="primary"
      data-songs-new
      data-help="Starts a song with one drum bar or a style. The songs you have stay in this list."
      data-help-title="New song"
      onclick={() => openStylePicker({ nest: true })}
    ><Icon name="plus" />New song</Button>
    <Button
      data-songs-shared
      data-help="Opens a song someone sent you: paste its link or code, or pick its file."
      data-help-title="Open a shared song"
      onclick={() => panels.push({ id: 'open-shared', title: 'Open a shared song', component: OpenSharedPanel })}
    ><Icon name="paste" />Open a shared song</Button>
  </div>
  <p class="foot" data-songs-note>Songs are kept in this browser. Clearing site data deletes them. <b>Save as file</b> (in Share) keeps a copy.</p>
</div>

<style>
  .songs { display: flex; flex-direction: column; gap: 10px; min-width: min(350px, 86vw); max-width: 380px; }
  .name { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border: 1.5px solid var(--ink); border-radius: 12px; background: var(--paper); }
  .name input { flex: 1; min-width: 0; border: 0; background: transparent; color: var(--ink); font: 700 15px var(--font-ui); outline: none; }
  .name:focus-within { box-shadow: 0 0 0 2px var(--hot); }
  .count { color: var(--mute); }
  .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; max-height: min(52vh, 420px); overflow-y: auto; }
  .row { display: flex; align-items: center; border-radius: 12px; }
  .row + .row { border-top: 1px solid var(--edge); }
  .row.open { background: color-mix(in srgb, var(--ink) 6%, transparent); border-top-color: transparent; }
  .row.open + .row { border-top-color: transparent; }
  .empty { padding: 10px 6px; font-size: 13px; }
  .pick { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; min-height: var(--touch); padding: 8px; border: 0; background: transparent; color: var(--ink); text-align: left; cursor: pointer; border-radius: 12px; }
  .pick:hover { background: var(--cell); }
  .words { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .t { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .t b { font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .badge { font-size: 9px; padding: 1px 5px; border: 1.5px solid var(--ink); border-radius: 5px; flex: none; }
  .meta { color: var(--mute); font-size: 10px; }
  .dots { flex: none; width: 40px; min-height: var(--touch); border: 0; background: transparent; color: var(--mute); border-radius: 10px; display: grid; place-items: center; cursor: pointer; }
  .dots:hover { background: var(--cell); color: var(--ink); }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 4px; }
  .two :global(.btn) { gap: 8px; white-space: nowrap; }
  .foot { margin: 0; font-size: 12px; color: var(--mute); line-height: 1.45; }
  .foot b { color: var(--ink); }
</style>
