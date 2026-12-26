<!--
  The song's panel (docs/redesign/10, A3), opened from the song's name: its name,
  tempo, key, chords, time signature and swing, how loud the whole song is, and the
  effects heard on everything. Phone: a sheet whose rows go one level deeper.
  Desktop: the side panel when nothing is picked; rows open their small panels.
-->
<script lang="ts">
  import { chordAt, KEYS, SCALES } from '../../core/theory';
  import { meterLabel, meterOf } from '../../core/song/meter';
  import { styleOf } from '../../core/song/style-catalog';
  import { MAX_SWING } from '../../core/song/types';
  import LevelMeter from '../../kit/LevelMeter.svelte';
  import { input } from '../../kit/input.svelte';
  import MenuItem from '../../kit/MenuItem.svelte';
  import Slider from '../../kit/Slider.svelte';
  import { panels } from '../../kit/panels.svelte';
  import { cmd } from '../../state/commands';
  import { playback } from '../../state/playback.svelte';
  import { songStore } from '../../state/song.svelte';
  import EffectChips from '../effects/EffectChips.svelte';
  import { levelText, MIX_MAX, MIX_MIN } from '../mix/levels';
  import { openChords, openKey, openSwing, openTempo, openTime, pushChords, pushKey, pushSwing, pushTempo, pushTime } from './open';
  import { openStylePicker } from './open-style';

  let { sheet = false }: { sheet?: boolean } = $props();

  const song = $derived(songStore.song);
  const style = $derived(styleOf(song.style));
  const swing = $derived(Math.round((song.swing / MAX_SWING) * 100));
  const loudest = $derived(Math.max(0, ...Object.values(playback.levels)));
  let gesture = 0;
  let title = $state('');
  $effect.pre(() => {
    title = song.title ?? '';
  });

  /** Phone: one level deeper in the sheet. Desktop: the row's own small panel. */
  const go = (push: () => void, open: (a: HTMLElement) => void) => (e: MouseEvent) =>
    input.layout === 'phone' ? push() : open(e.currentTarget as HTMLElement);
</script>

<section class="songp" class:sheet data-song-panel aria-label="Song">
  {#if sheet}
    <header class="band">
      <b>Song</b>
      <button type="button" class="done" onclick={() => panels.close('done')}>Done</button>
    </header>
  {/if}
  <label class="name">
    <span class="lbl">Name</span>
    <input
      bind:value={title}
      placeholder="Untitled song"
      maxlength="60"
      data-song-title-input
      data-help="The song’s name, shown at the top and used when you save or share it."
      data-help-title="Song name"
      onchange={() => cmd.setTitle(title)}
      onkeydown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
    />
  </label>

  <div class="list">
    <MenuItem more detail="{song.bpm} BPM" data-song-row="tempo" data-open="tempo" onclick={go(pushTempo, openTempo)}>Tempo</MenuItem>
    <MenuItem more detail="{KEYS[song.key]} {SCALES[song.scale].label.toLowerCase()}" data-song-row="key" data-open="key" onclick={go(pushKey, openKey)}>Key</MenuItem>
    <MenuItem more detail={song.prog.map((d) => chordAt(d, song.key, song.scale).name).join(' ')} data-song-row="chords" data-open="chords" onclick={go(pushChords, openChords)}>Chords</MenuItem>
    <MenuItem more detail={meterLabel(meterOf(song))} data-song-row="time" data-open="time" onclick={go(pushTime, openTime)}>Time signature</MenuItem>
    <MenuItem more detail={swing ? `${swing}%` : 'Off'} data-song-row="swing" data-open="swing" onclick={go(pushSwing, openSwing)}>Swing</MenuItem>
    <MenuItem more detail={style?.name ?? 'None'} data-song-row="style" data-help="Sets the feel for Surprise me and Mutate." data-help-title="Style"
      onclick={(e) => openStylePicker({ mode: 'change', nest: true, anchor: e.currentTarget as HTMLElement })}>Style</MenuItem>
  </div>
  {#if style}<p class="t-sub">Surprise me and Mutate write {style.name} ideas.</p>{/if}

  <div class="vol">
    <span class="lbl">Whole song volume</span>
    <div class="line">
      <div class="f">
        <Slider
          label="Whole song volume"
          compact
          value={song.master ?? 0}
          min={MIX_MIN}
          max={MIX_MAX}
          step={1}
          display={levelText(song.master ?? 0)}
          help="How loud the whole song is. If it sounds harsh or crackly, turn this down."
          onstart={() => (gesture += 1)}
          oninput={(v) => cmd.setMaster(v, String(gesture))}
        />
      </div>
      <LevelMeter level={loudest} />
    </div>
  </div>

  <div class="fx" data-song-fx-list>
    <span class="lbl">Song effects</span>
    <p class="t-sub">Heard on every instrument, all through the song.</p>
    <EffectChips
      label="Song effects"
      withWhere={false}
      chips={(song.fx ?? []).map((use) => ({ use, target: { level: 'song' as const } }))}
      adds={[{ label: 'Effect', target: { level: 'song' } }]}
    />
  </div>
</section>

<style>
  .songp { display: flex; flex-direction: column; gap: var(--s-4); min-width: 0; width: 100%; padding-bottom: var(--s-3); }
  .band {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: calc(-1 * var(--s-2)) -14px 0;
    padding: var(--s-2) 14px;
    border-bottom: 1px solid var(--edge);
    font-size: var(--fs-title);
  }
  .done {
    border: 0;
    background: transparent;
    color: var(--ink);
    min-height: var(--touch);
    padding: 0 var(--s-2);
    border-radius: 8px;
    font-weight: 700;
    font-size: var(--fs-button);
  }
  .lbl { font-weight: 700; font-size: var(--fs-body); }
  .name { display: flex; flex-direction: column; gap: var(--s-1); }
  .name input {
    border: 1.5px solid var(--edge);
    border-radius: var(--r-block);
    padding: 9px 11px;
    background: var(--card);
    color: var(--ink);
    font: 700 16px var(--font-ui);
  }
  .name input:focus { outline: 2px solid var(--ink); outline-offset: 1px; }
  .list { display: flex; flex-direction: column; border-top: 1px solid var(--edge); }
  .list :global(.item) { border-bottom: 1px solid var(--edge); border-radius: 0; }
  .vol, .fx { display: flex; flex-direction: column; gap: var(--s-2); }
  .line { display: flex; align-items: center; gap: var(--s-2); }
  .f { flex: 1; min-width: 0; }
  p { margin: 0; }
</style>
