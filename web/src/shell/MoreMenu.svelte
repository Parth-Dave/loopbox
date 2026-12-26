<!--
  FLOW-15: the More menu: what belongs to the app rather than to the song. At the top, the
  open song's name, My songs, Share and Download (docs/redesign/07); the song's own settings
  are one row away, in the Song panel. "Night mode" switches the paper between day and night
  and stays open, so it can be switched back. Below Learn, a link to the Loopbox Discord.
  The last line says where songs are kept.
-->
<script lang="ts">
  import { meterOf } from '../core/song/meter';
  import { KEYS, SCALES } from '../core/theory';
  import MenuItem from '../kit/MenuItem.svelte';
  import LicenceNote from '../kit/LicenceNote.svelte';
  import Icon from '../kit/Icon.svelte';
  import { panels } from '../kit/panels.svelte';
  import { messages } from '../kit/messages.svelte';
  import { cmd } from '../state/commands';
  import { songStore } from '../state/song.svelte';
  import { ui } from '../state/ui.svelte';
  import { inApp, route } from '../kit/route.svelte';
  import { contactEmail, discordUrl, learnOpen, sourceRequestMailto, sourceUrl } from '../platform/site';
  import { input } from '../kit/input.svelte';
  import { mod, openFind, openKeys } from './actions';
  import { openStylePicker } from '../workspaces/song/open-style';
  import SongPanel from '../workspaces/song/SongPanel.svelte';
  import DownloadPanel from '../workspaces/library/DownloadPanel.svelte';
  import RenamePanel from '../workspaces/library/RenamePanel.svelte';
  import SharePanel from '../workspaces/library/SharePanel.svelte';
  import SongsPanel from '../workspaces/library/SongsPanel.svelte';
  import PrivacyPanel from '../workspaces/library/PrivacyPanel.svelte';
  import FeedbackPanel from '../workspaces/library/FeedbackPanel.svelte';
  import MidiPanel from '../workspaces/midi/MidiPanel.svelte';
  import { download } from '../state/download.svelte';

  const song = $derived(songStore.song);
</script>

<div class="list">
  <MenuItem
    icon="edit"
    more
    detail="Rename"
    data-more="rename"
    data-help="Gives the open song a new name."
    data-help-title="Rename"
    onclick={() => panels.push({ id: 'rename', title: 'Rename', component: RenamePanel })}
  ><span class="songname">{song.title?.trim() || 'Untitled song'}</span></MenuItem>
  <MenuItem
    icon="songs"
    more
    detail={songStore.songs.length === 0 ? undefined : songStore.songs.length === 1 ? '1 song' : `${songStore.songs.length} songs`}
    data-more="songs"
    data-help="Every song in this browser: open one, start a new one, or open a song someone sent you."
    data-help-title="My songs"
    onclick={() => panels.push({ id: 'songs', title: 'My songs', component: SongsPanel, big: true })}
  >My songs</MenuItem>
  <MenuItem
    icon="share"
    more
    data-more="share"
    data-help="Send this song as a link, a code or a file. Nothing is uploaded: the song is in the link."
    data-help-title="Share"
    onclick={() => panels.push({ id: 'share', title: 'Share', component: SharePanel })}
  >Share</MenuItem>
  <MenuItem
    icon="download"
    more
    detail={download.busy ? 'Working…' : 'WAV'}
    data-more="download"
    data-help="Saves the song as a sound file (WAV) on this device."
    data-help-title="Download"
    onclick={() => panels.push({ id: 'download', title: 'Download', component: DownloadPanel, big: true })}
  >Download</MenuItem>
  <hr class="split" />
  <p class="mgrp">Studio &amp; help</p>
  <MenuItem
    icon="home"
    data-more="home"
    data-help="The Loopbox home page, with the Studio and Learn. Your song stays saved."
    data-help-title="Home"
    onclick={() => {
      panels.close();
      route.go('/');
    }}
  >Home</MenuItem>
  <MenuItem icon="song" more detail={`${song.bpm} BPM · ${KEYS[song.key]} ${SCALES[song.scale].label.toLowerCase()}`} data-more="song" data-help="The song's tempo, key, chords, time signature and swing." data-help-title="Song" onclick={() => panels.push({ id: 'song', title: 'Song', component: SongPanel })}>Song</MenuItem>
  <MenuItem icon="redo" detail={input.layout === 'desktop' ? mod() + 'Shift+Z' : undefined} disabled={!songStore.canRedo} onclick={() => cmd.redo()}>Redo</MenuItem>
  <MenuItem icon="search" data-more="find" detail={input.layout === 'desktop' ? mod() + 'K' : undefined} onclick={() => openFind()}>Find anything</MenuItem>
  {#if input.layout === 'desktop'}<MenuItem icon="keys" data-more="keys" detail="?" onclick={() => openKeys()}>All keys</MenuItem>{/if}
  <MenuItem
    icon="help"
    detail={input.layout === 'desktop' ? 'H' : undefined}
    data-more="explain"
    onclick={() => {
      panels.close();
      ui.setExplain(true);
    }}
  >What’s this? Explain the controls</MenuItem>
  <MenuItem
    icon="info"
    data-more="hints"
    onclick={() => {
      panels.close();
      ui.view = 'blocks';
      ui.restartCoach();
      messages.show('Starter hints are on.', { kind: 'info' });
    }}
  >Show the starter hints</MenuItem>
  <MenuItem icon="moon" data-more="night" aria-pressed={ui.night} detail={ui.night ? 'On' : 'Off'} onclick={() => ui.toggleNight()}>Night mode</MenuItem>
  <MenuItem icon="feedback" more data-more="feedback" data-help="Tell us what went wrong, or what you'd like Loopbox to do." data-help-title="Send feedback" onclick={() => panels.push({ id: 'feedback', title: 'Send feedback', component: FeedbackPanel, props: { page: 'studio' } })}>Send feedback</MenuItem>
  <p class="mgrp">Connect &amp; privacy</p>
  <MenuItem icon="sound" data-more="midi" data-help="Connect a MIDI keyboard, or pair your phone as a touch MIDI controller with live visualisation." data-help-title="MIDI & phone" onclick={() => panels.push({ id: 'midi', title: 'MIDI & phone', component: MidiPanel, props: {} })}>MIDI & phone</MenuItem>
  <MenuItem icon="privacy" more data-more="privacy" data-help="Where your songs are kept, and what Loopbox never does." data-help-title="Privacy" onclick={() => panels.push({ id: 'privacy', title: 'Privacy', component: PrivacyPanel })}>Privacy</MenuItem>
  {#if learnOpen}
    <a class="link-row" href="/learn" use:inApp onclick={() => panels.close()}><Icon name="learn" />Learn · lessons</a>
  {:else}
    <span class="link-row soon" data-learn-soon data-help="Short lessons on rhythm, notes, chords and songs. Coming soon." data-help-title="Learn"><Icon name="learn" />Learn · coming soon</span>
  {/if}
  <a class="link-row" href="/whats-new" use:inApp onclick={() => panels.close()} data-more="whatsnew" data-help="What's new in Loopbox and the full changelog." data-help-title="What's new"><Icon name="info" />What's new</a>
  <a class="link-row" href={discordUrl} target="_blank" rel="noopener" data-more="discord" data-help="Talk with other people making songs on Loopbox. Opens Discord in a new tab." data-help-title="Discord"><Icon name="community" />Join us on Discord</a>
  <a class="link-row" href="mailto:{contactEmail}" data-more="contact" data-help="Write to {contactEmail}. Opens your email app." data-help-title="Contact us"><Icon name="mail" />Contact us</a>
  <MenuItem
    icon="plus"
    danger
    data-more="new"
    onclick={() => openStylePicker({ meter: meterOf(song), nest: true })}
  >Start a new song</MenuItem>
  <p class="privacy" data-privacy>Your songs stay in this browser. Nothing is uploaded.</p>
  <LicenceNote sourceHref={sourceUrl ?? sourceRequestMailto} />
</div>

<style>
  .list { display: flex; flex-direction: column; min-width: 248px; }
  .mgrp { margin: 4px 12px 2px; font: 700 10.5px var(--font-ui); text-transform: uppercase; letter-spacing: 0.07em; color: var(--mute); }
  .link-row { display: flex; align-items: center; gap: 10px; min-height: 38px; padding: 8px 12px; border-top: 1px solid var(--edge); color: var(--ink); font: 700 12px var(--font-ui); text-decoration: none; }
  .link-row:hover { background: var(--cell); }
  .link-row.soon { color: var(--mute); }
  .link-row.soon:hover { background: none; }
  .songname { display: block; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .split { width: 100%; height: 4px; margin: 2px 0; border: 0; border-top: 1.5px solid var(--edge); border-bottom: 1.5px solid var(--edge); }
  .privacy { margin: 0; padding: 10px 12px 4px; font-size: 12px; color: var(--mute); border-top: 1px solid var(--edge); }
</style>
