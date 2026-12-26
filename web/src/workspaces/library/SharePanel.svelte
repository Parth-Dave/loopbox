<!--
  Share (docs/redesign/07, "Share panel"; FLOW-28): the song's name, then a link (the song is in
  the link itself; nothing is uploaded), a code for places that break links, and a song file.
  Past 2,000 characters a line says the link is long; past 8,000 "Save as file" leads.
-->
<script lang="ts">
  import { fileName, FILE_EXTENSION, songFile } from '../../core/song/file';
  import { shareLink, writeShare } from '../../core/song/share';
  import Button from '../../kit/Button.svelte';
  import Icon from '../../kit/Icon.svelte';
  import { input } from '../../kit/input.svelte';
  import { messages } from '../../kit/messages.svelte';
  import { canShare, copyText, saveFile, shareSheet } from '../../platform/files';
  import { cmd } from '../../state/commands';
  import { songStore } from '../../state/song.svelte';

  /** Past this, some apps may cut the link. Past VERY, a file is the safe way. Both are provisional (docs/redesign/07). */
  const LONG = 2000;
  const VERY = 8000;

  const song = $derived(songStore.song);
  const site = typeof location !== 'undefined' ? location.origin + '/studio' : 'https://loopbox.party/studio';
  const link = $derived(shareLink(song, site));
  const size = $derived(link.length);
  const sheet = $derived(input.layout === 'phone' && canShare());
  let title = $state('');
  $effect.pre(() => {
    title = song.title ?? '';
  });

  async function copyLink(): Promise<void> {
    messages.show((await copyText(link)) ? 'Link copied' : 'This browser would not copy. Try Share… or Save as file.', { kind: 'info' });
  }
  async function copyCode(): Promise<void> {
    messages.show((await copyText(writeShare(song))) ? 'Code copied' : 'This browser would not copy. Try Save as file.', { kind: 'info' });
  }
  async function share(): Promise<void> {
    await shareSheet({ title: song.title?.trim() || 'A Loopbox song', url: link });
  }
  function file(): void {
    const ok = saveFile(fileName(song, FILE_EXTENSION), new Blob([songFile(song)], { type: 'application/octet-stream' }));
    messages.show(ok ? 'Song file saved' : 'This browser would not save the file.', { kind: 'info' });
  }
</script>

{#snippet fileButton(primary: boolean)}
  <Button
    variant={primary ? 'primary' : 'plain'}
    data-share-file
    data-help="Saves the song as a file (.loopbox) on this device. Send it, or open it later with “Open a shared song”. Works for songs of any length."
    data-help-title="Save as file"
    onclick={file}
  ><Icon name="file" />Save as file</Button>
{/snippet}
{#snippet linkButton(primary: boolean)}
  <Button
    variant={primary ? 'primary' : 'plain'}
    data-share-link
    data-help="Copies a link with the whole song inside it. Anyone who opens it hears a copy; nothing is uploaded."
    data-help-title="Copy link"
    onclick={copyLink}
  ><Icon name="link" />Copy link</Button>
{/snippet}

<div class="share" class:desk={!sheet && input.layout === 'desktop'} data-share-panel data-share-size={size}>
  <label class="name">
    <input
      bind:value={title}
      placeholder="Untitled song"
      maxlength="60"
      aria-label="Song name"
      data-share-title
      data-help="The song’s name. It travels with the link and names the file."
      data-help-title="Song name"
      onchange={() => cmd.setTitle(title)}
      onkeydown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
    />
    <span class="t-data count">{title.length} / 60</span>
  </label>

  {#if size > VERY}
    <div class="note warn" data-share-long="very"><Icon name="warn" /><span><b>Very long link</b> · {size.toLocaleString('en')} characters. Some apps cut links this long, so a file is the safe way to send it.</span></div>
  {/if}

  <div class="buttons">
    {#if size > VERY}
      {@render fileButton(true)}
      {@render linkButton(false)}
    {:else}
      {@render linkButton(true)}
    {/if}
    {#if sheet}
      <Button data-share-sheet data-help="Opens your phone’s own share menu with the link." data-help-title="Share…" onclick={share}><Icon name="out" />Share…</Button>
    {/if}
    <Button
      data-share-code
      data-help="Copies the song as a code, for places that break links. Paste it into “Open a shared song”."
      data-help-title="Copy code"
      onclick={copyCode}
    ><Icon name="code" />Copy code</Button>
    {#if size <= VERY}{@render fileButton(false)}{/if}
  </div>

  <p class="note">Anyone with the link can open a copy. Your other songs and your saved sounds are not included.</p>
  {#if size <= VERY}
    <p class="note len" data-share-long={size > LONG ? 'long' : 'short'}>
      {#if size > LONG}<b>Long link</b> · {size.toLocaleString('en')} characters. Some apps may cut it. Save as file is safer.{:else}<b>Short link</b> · {size.toLocaleString('en')} characters{/if}
    </p>
  {/if}
</div>

<style>
  .share { display: flex; flex-direction: column; gap: 10px; min-width: min(340px, 86vw); max-width: 380px; }
  .share.desk { max-width: 340px; }
  .name { display: flex; align-items: center; gap: 8px; padding: 11px 12px; border: 1.5px solid var(--ink); border-radius: 12px; background: var(--paper); }
  .name input { flex: 1; min-width: 0; border: 0; background: transparent; color: var(--ink); font: 700 16px var(--font-ui); outline: none; }
  .name:focus-within { box-shadow: 0 0 0 2px var(--hot); }
  .count { color: var(--mute); }
  .buttons { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .desk .buttons { grid-template-columns: repeat(3, auto); justify-content: start; }
  .buttons :global(.btn) { gap: 8px; white-space: nowrap; }
  .note { margin: 0; font-size: 12px; line-height: 1.45; color: var(--mute); }
  .note b { color: var(--ink); }
  .note.warn { display: flex; gap: 8px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; border: 1.5px solid var(--t-orange); background: color-mix(in srgb, var(--t-orange) 22%, var(--card)); color: var(--ink); font-size: 13px; }
</style>
