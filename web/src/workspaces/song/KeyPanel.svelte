<!-- FLOW-12: the key and scale every instrument plays in. The picker itself is the kit's, shared with Learn. -->
<script lang="ts">
  import { setGuide, setKey, setScale } from '../../core/song/actions';
  import { KEYS, SCALES, type ScaleId } from '../../core/theory';
  import KeyPicker from '../../kit/KeyPicker.svelte';
  import { songStore } from '../../state/song.svelte';

  const song = $derived(songStore.song);
  const scales = (Object.keys(SCALES) as ScaleId[]).map((id) => ({ value: id, label: SCALES[id].label }));
</script>

<KeyPicker
  keys={KEYS}
  key={song.key}
  {scales}
  scale={song.scale}
  about="Every instrument follows the key, so the song stays in tune when you change it."
  guide={song.guide}
  onkey={(k) => songStore.apply((s) => setKey(s, k))}
  onscale={(v) => songStore.apply((s) => setScale(s, v))}
  onguide={(on) => songStore.apply((s) => setGuide(s, on))}
/>
