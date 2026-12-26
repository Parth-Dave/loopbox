<!--
  Problems are shown, not hidden (docs/redesign/10, D3): sound the browser refused, a newer
  copy of the app that saved here, and a song that had to be repaired when it was opened.
  Each one becomes a message with the press that fixes it. Draws nothing itself.
-->
<script lang="ts">
  import { messages } from '../kit/messages.svelte';
  import { panels } from '../kit/panels.svelte';
  import { playback } from '../state/playback.svelte';
  import { songStore } from '../state/song.svelte';
  import NoticesPanel from './NoticesPanel.svelte';

  let soundId = 0;
  let newerId = 0;
  let toldNotices = 0;

  $effect(() => {
    if (playback.blocked) {
      soundId = messages.show('Sound is off. Tap to turn it on.', {
        kind: 'warn',
        stay: 0,
        action: { label: 'Turn on', run: () => void playback.unlock() },
      });
    } else messages.hide(soundId);
  });

  // A failed save is shown by the bar under the top bar (SongBar.svelte). A newer app that saved here asks for a reload.
  $effect(() => {
    if (songStore.newerApp) {
      newerId = messages.show('A newer Loopbox has saved here. Reload to get it.', {
        kind: 'warn',
        stay: 0,
        action: { label: 'Reload', run: () => location.reload() },
      });
    } else messages.hide(newerId);
  });

  $effect(() => {
    const n = songStore.notices.length;
    const at = songStore.noticesAt;
    if (!songStore.ready || !n || toldNotices === at) return;
    toldNotices = at;
    const whose = songStore.visiting ? 'the shared song' : 'your song';
    messages.show(n === 1 ? `Opened ${whose} with 1 change.` : `Opened ${whose} with ${n} changes.`, {
      kind: 'info',
      stay: 8000,
      action: { label: 'Details', run: () => panels.open({ id: 'notices', title: n === 1 ? 'Opened with 1 change' : `Opened with ${n} changes`, component: NoticesPanel }) },
    });
  });
</script>
