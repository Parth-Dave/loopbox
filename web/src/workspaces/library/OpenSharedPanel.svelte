<!--
  Open a shared song (docs/redesign/07, "Link, code and file"): paste a link or a code, or pick a
  song file (a .loopbox file, or a text file holding a link or a code). It opens as a visitor song.
-->
<script lang="ts">
  import { FILE_EXTENSION } from '../../core/song/file';
  import Button from '../../kit/Button.svelte';
  import Icon from '../../kit/Icon.svelte';
  import { pasteText, pickTextFile } from '../../platform/files';
  import { openSharedText } from './open';

  let text = $state('');
  const canPaste = typeof navigator !== 'undefined' && !!navigator.clipboard?.readText;

  async function paste(): Promise<void> {
    const t = await pasteText();
    if (t) text = t.trim();
  }
  async function file(): Promise<void> {
    const f = await pickTextFile(`${FILE_EXTENSION},.txt,application/json,text/plain`);
    if (f) openSharedText(f.text, 'file');
  }
</script>

<form
  class="openp"
  data-open-shared
  onsubmit={(e) => {
    e.preventDefault();
    openSharedText(text, 'paste');
  }}
>
  <label class="lbl t-sub" for="shared-text">A link or a code someone sent you</label>
  <textarea
    id="shared-text"
    bind:value={text}
    rows="3"
    placeholder="https://loopbox.party/studio#s=…"
    spellcheck="false"
    autocomplete="off"
    data-shared-text
    data-help="Paste the whole link or code here. Nothing is sent anywhere: the song is in the link itself."
    data-help-title="Link or code"
  ></textarea>
  <div class="two">
    {#if canPaste}
      <Button data-shared-paste data-help="Puts what you copied into the box." data-help-title="Paste" onclick={paste}><Icon name="paste" />Paste</Button>
    {/if}
    <Button variant="primary" type="submit" disabled={!text.trim()} data-shared-open data-help="Opens the song. It is not saved until you keep it." data-help-title="Open">Open</Button>
  </div>
  <div class="or t-sub">or</div>
  <Button
    data-shared-file
    data-help="Opens a song file (.loopbox) someone sent you, or one you saved yourself."
    data-help-title="Open a file"
    onclick={file}
  ><Icon name="file" />Open a file</Button>
  <p class="note">A shared song opens as a copy. Your songs are not changed until you keep it.</p>
</form>

<style>
  .openp { display: flex; flex-direction: column; gap: 10px; min-width: min(340px, 86vw); max-width: 380px; }
  textarea { width: 100%; box-sizing: border-box; resize: vertical; padding: 10px 12px; border: 1.5px solid var(--ink); border-radius: 12px; background: var(--paper); color: var(--ink); font: 13px/1.4 var(--font-mono); word-break: break-all; }
  textarea:focus { outline: none; box-shadow: 0 0 0 2px var(--hot); }
  .two { display: flex; gap: 8px; }
  .two :global(.btn) { flex: 1; gap: 8px; }
  .openp > :global(.btn) { gap: 8px; }
  .or { text-align: center; }
  .note { margin: 0; font-size: 12px; color: var(--mute); line-height: 1.45; }
</style>
