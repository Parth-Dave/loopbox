<!-- The progression editor (one chord per beat of the song's meter) used by the notes grid and key controls. The picker is the kit's, shared with Learn. -->
<script lang="ts">
  import { fitProgression } from '../../core/song/meter';
  import { chordAt, KEYS, PROG_IDEAS, SCALES, type ScaleId } from '../../core/theory';
  import ChordPicker from '../../kit/ChordPicker.svelte';
  import { cmd } from '../../state/commands';
  import { songStore } from '../../state/song.svelte';

  const song = $derived(songStore.song);
  const keyName = $derived(`${KEYS[song.key]} ${SCALES[song.scale as ScaleId].label.toLowerCase()}`);
  const chords = $derived(Array.from({ length: 7 }, (_, d) => chordAt(d, song.key, song.scale)));
  /** Ideas are written for four beats; stretched or cut to this song's beats. */
  const ideas = $derived(
    (song.scale === 'major' ? PROG_IDEAS.major : PROG_IDEAS.minor)
      .map((p) => fitProgression(p, song.prog.length))
      .filter((p, i, all) => all.findIndex((q) => q.join() === p.join()) === i),
  );
</script>

<ChordPicker {chords} prog={song.prog} {ideas} {keyName} onchord={(beat, degree) => cmd.setChord(beat, degree)} onchords={(prog) => cmd.setChords(prog)} />
