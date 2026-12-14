<!-- FLOW-12: how fast the song plays. The picker is the kit's, shared with Learn. -->
<script lang="ts">
  import { setTempo } from '../../core/song/actions';
  import { MAX_BPM, MIN_BPM } from '../../core/song/types';
  import TempoPicker from '../../kit/TempoPicker.svelte';
  import { songStore } from '../../state/song.svelte';

  // One visit to this panel is one undo step.
  const merge = 'tempo:' + Date.now();
</script>

<TempoPicker bpm={songStore.song.bpm} min={MIN_BPM} max={MAX_BPM} onchange={(v) => void songStore.apply((s) => setTempo(s, v), { merge })} />
