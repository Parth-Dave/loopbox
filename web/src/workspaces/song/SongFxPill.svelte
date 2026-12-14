<!-- The mark that the whole song has effects: press it to change them. Shown only when there are some. -->
<script lang="ts">
  import { effect as effectDef } from '../../core/audio/effects/registry';
  import FxPill from '../../kit/FxPill.svelte';
  import { playback } from '../../state/playback.svelte';
  import { songStore } from '../../state/song.svelte';
  import { openSongEffects } from '../effects/open';

  const types = $derived([...new Set((songStore.song.fx ?? []).filter((u) => effectDef(u.type)).map((u) => u.type))]);
  const names = $derived(types.map((t) => effectDef(t)?.label ?? t).join(', '));
</script>

{#if types.length}
  <FxPill
    markOf={effectDef}
    {types}
    word="Song"
    lit={playback.playing}
    label="Song effects: {names}"
    hint={'Song effects'}
    data-song-fx
    data-help="The effects on the whole song, heard on every instrument. Press to change them; they are also in the song's panel."
    data-help-title="Song effects"
    onclick={(e) => openSongEffects(e.currentTarget)}
  />
{/if}
