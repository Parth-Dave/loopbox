<!--
  One Studio part on a lesson's song (docs/redesign/15, "Every interactive part is a Studio part").
  Each change goes through the same core song function the Studio's command calls.
-->
<script lang="ts">
  import { instrument } from '../core/audio/instruments';
  import { PARAMS } from '../core/audio/instruments/params';
  import { effect as effectDef } from '../core/audio/effects/registry';
  import {
    blockAt, clearBlock, copyBlock, editBlock, homeSound, setKey, setMute, setProgression, setScale, setSolo, setSound, setSoundParam, setSwing, setTempo, setVolume,
    shownRows, trackById, trackName, useChords, type PatternTool,
  } from '../core/song/actions';
  import { addEffect, effectsOn, removeEffect, setEffect } from '../core/song/effects';
  import { COMMON_METERS, MAX_BEATS, METER_UNITS, fitProgression, meterLabel, meterOf } from '../core/song/meter';
  import { blockPicture } from '../core/song/picture';
  import { MAX_BPM, MAX_SWING, MIN_BPM, type Song } from '../core/song/types';
  import { chordAt, KEYS, PROG_IDEAS, rowNotes, SCALES, type ScaleId } from '../core/theory';
  import Beats from '../kit/Beats.svelte';
  import BlockLane, { type LaneTrack } from '../kit/BlockLane.svelte';
  import Button from '../kit/Button.svelte';
  import Chip from '../kit/Chip.svelte';
  import ChordPicker from '../kit/ChordPicker.svelte';
  import KeyPicker from '../kit/KeyPicker.svelte';
  import Knob from '../kit/Knob.svelte';
  import { levelText, MIX_MAX, MIX_MIN } from '../kit/levels';
  import MeterPicker from '../kit/MeterPicker.svelte';
  import MuteSolo from '../kit/MuteSolo.svelte';
  import Slider from '../kit/Slider.svelte';
  import TempoPicker from '../kit/TempoPicker.svelte';
  import type { LearnAudio, LearnPlayback } from './audio';
  import { inMeter } from './course/build';
  import type { Part, Tool } from './course/types';
  import GridPart from './GridPart.svelte';
  import StrudelPart from './StrudelPart.svelte';

  interface Props {
    part: Part;
    song: Song;
    onchange?: (song: Song) => void;
    playback?: LearnPlayback | null;
    audio?: LearnAudio | null;
    /** The bar picked in the song lane, shared by the page's parts. */
    bar?: number;
    picked?: string;
    onpick?: (bar: number, blockId: string) => void;
    /** The drum row last tapped, for the drum words. */
    row?: string;
    onrow?: (row: string) => void;
    /** Marks notes in the grid that rub against their chord. */
    clash?: boolean;
    /** Marks one square of the grid (where a copy is off). */
    mark?: (row: string | number, col: number) => boolean;
  }
  let { part, song, onchange, playback = null, audio = null, bar = 0, picked, onpick, row, onrow, clash = false, mark }: Props = $props();

  const set = (s: Song): void => onchange?.(s);
  const beat = $derived(playback && playback.playing && playback.step >= 0 ? Math.floor((playback.step * playback.beats) / playback.resolution) : -1);
  const beatsInBar = $derived(meterOf(song).beats);

  /* ---------- the song lane ---------- */
  const lane = $derived(
    song.tracks.map((t): LaneTrack => {
      const name = trackName(song, t);
      return {
        id: t.id,
        label: name,
        ink: instrument(t.type).ink,
        blocks: t.blocks.map((b) => ({
          id: b.id, start: b.start, bars: b.bars, marks: blockPicture(b, t),
          label: `${name}, bar ${b.start + 1}`,
          empty: !(Array.isArray(b.pattern) ? b.pattern.some((r) => r.some(Boolean)) : Object.values(b.pattern).some((r) => r.some(Boolean))),
        })),
      };
    }),
  );
  /** The block picked in the lane (the first one until another is pressed), and its instrument. */
  const pickedAt = $derived.by(() => {
    for (const t of song.tracks) {
      const b = t.blocks.find((x) => x.id === picked) ?? (picked ? undefined : t.blocks.find((x) => x.start === bar));
      if (b) return { track: t.id, id: b.id, start: b.start };
    }
    return undefined;
  });
  function pickBlock(id: string): void {
    for (const t of song.tracks) {
      const b = t.blocks.find((x) => x.id === id);
      if (b) onpick?.(b.start, id);
    }
  }

  /* ---------- key and chords ---------- */
  const scales = (Object.keys(SCALES) as ScaleId[]).map((id) => ({ value: id, label: SCALES[id].label }));
  function chooseKey(k: number, hear?: string): void {
    const s = setKey(song, k);
    set(s);
    const t = hear ? trackById(s, hear) : undefined;
    const d = t ? instrument(t.type) : null;
    if (t && d && d.kind === 'notes') void audio?.preview(s, t.id, [rowNotes(d.base, s.key, s.scale)[0]!], d.gate);
  }
  const keyName = $derived(`${KEYS[song.key]} ${SCALES[song.scale as ScaleId].label.toLowerCase()}`);
  const chords = $derived(Array.from({ length: 7 }, (_, d) => chordAt(d, song.key, song.scale)));
  const ideas = $derived(
    (song.scale === 'major' ? PROG_IDEAS.major : PROG_IDEAS.minor)
      .map((p) => fitProgression(p, song.prog.length))
      .filter((p, i, all) => all.findIndex((q) => q.join() === p.join()) === i),
  );
  /** A new progression, and (with `fill`) that instrument plays it, as Use my chords does. */
  function chooseChords(prog: number[], fill?: string): void {
    let s = setProgression(song, prog);
    const t = fill ? trackById(s, fill) : undefined;
    if (t) for (const b of t.blocks) s = useChords(s, t.id, b.id);
    set(s);
  }

  /* ---------- time signature ---------- */
  const NOTE: Record<number, string> = { 2: 'half note', 4: 'quarter note', 8: 'eighth note', 16: 'sixteenth note' };

  /* ---------- the Studio's block tools: on the block picked in the lane, or the part's instrument at that bar ---------- */
  const TOOL: Record<Tool, { label: string; help: string; chip: boolean }> = {
    copy: { label: 'Copy to next bar', help: 'Puts a copy of this block in the next bar.', chip: false },
    clear: { label: 'Clear', help: 'Removes every note in this block, so you can start from nothing.', chip: false },
    mutate: { label: 'Mutate', help: 'Changes a couple of notes at random and keeps the rest. Good for making a second bar that is nearly the same as the first.', chip: true },
    useChords: { label: 'Use my chords', help: 'Fills this block with the song\'s chords, one on each beat.', chip: true },
    up: { label: 'Up', help: 'Moves every note one step higher in the scale.', chip: true },
    down: { label: 'Down', help: 'Moves every note one step lower in the scale.', chip: true },
    earlier: { label: 'Earlier', help: 'Slides every note one step earlier in time.', chip: true },
    later: { label: 'Later', help: 'Slides every note one step later in time.', chip: true },
  };
  const EDIT: Partial<Record<Tool, PatternTool>> = { mutate: 'mutate', up: 'up', down: 'down', earlier: 'left', later: 'right' };
  function runTool(trackId: string, tool: Tool): void {
    const t = trackById(song, trackId);
    const b = t && blockAt(t, bar);
    if (tool === 'copy') return set(bar + 1 < song.length ? copyBlock(song, trackId, bar, bar + 1) : song);
    if (tool === 'clear') return set(clearBlock(song, trackId, bar));
    if (!b) return;
    if (tool === 'useChords') return set(useChords(song, trackId, b.id));
    const e = EDIT[tool];
    if (e) set(editBlock(song, trackId, b.id, e));
  }

  /* ---------- drum words ---------- */
  const drumRows = $derived.by(() => {
    const t = song.tracks.find((x) => instrument(x.type).kind === 'drum');
    const d = t ? instrument(t.type) : null;
    return d && d.kind === 'drum' && t ? [...shownRows(d, t), ...(d.kit ?? d.rows)] : [];
  });
  const wordOf = (id: string): { label: string; help: string } | undefined => {
    const r = drumRows.find((x) => x.id === id);
    if (!r) return undefined;
    // The Studio's help starts with the drum's full name ("Hi-hat: a short tick..."): that name heads the line.
    const m = /^([^:]{2,16}):\s*(.*)$/s.exec(r.help ?? '');
    return m ? { label: m[1]!, help: m[2]!.charAt(0).toUpperCase() + m[2]!.slice(1) } : { label: r.label, help: r.help ?? '' };
  };

  /* ---------- sound ---------- */
  function soundValue(trackId: string, key: string): number {
    const t = trackById(song, trackId);
    const v = t?.sound[key];
    if (typeof v === 'number') return v;
    const h = t ? homeSound(song, t)?.[key] : undefined;
    return typeof h === 'number' ? h : 0.5;
  }
  function homeValue(trackId: string, key: string): number | undefined {
    const t = trackById(song, trackId);
    const h = t ? homeSound(song, t)?.[key] : undefined;
    return typeof h === 'number' ? h : undefined;
  }

  /* ---------- effects ---------- */
  function fxOn(trackId: string): { id: string; type: string; amount: number }[] {
    return effectsOn(song, { level: 'track', trackId }).map((f) => ({ id: f.id, type: f.type, amount: f.amount }));
  }
  function toggleFx(trackId: string, type: string): void {
    const on = fxOn(trackId).find((f) => f.type === type);
    set(on ? removeEffect(song, on.id) : addEffect(song, { level: 'track', trackId }, type));
  }
</script>

{#if part.part === 'strudel'}
  <StrudelPart {part} {song} onchange={onchange ? set : undefined} {playback} />
{:else if part.part === 'grid'}
  <GridPart {part} {song} onchange={onchange ? set : undefined} {playback} {audio} {bar} {onrow} {clash} {mark} />
{:else if part.part === 'lane'}
  <div class="lanepart" data-learn-lane>
    <BlockLane
      label="The lesson's song"
      bars={song.length}
      tracks={lane}
      selected={part.pick ? pickedAt?.id : undefined}
      playingBar={playback?.playing ? playback.bar : -1}
      onselect={part.pick ? pickBlock : undefined}
    />
  </div>
  {#if part.pick && pickedAt}
    <GridPart part={{ part: 'grid', track: pickedAt.track, bar: pickedAt.start }} {song} onchange={onchange ? set : undefined} {playback} {audio} {onrow} />
  {/if}
{:else if part.part === 'apart'}
  {#snippet muteSolo(lt: LaneTrack)}
    {@const t = song.tracks.find((x) => x.id === lt.id)}
    {#if t}<span data-apart-track={t.id}><MuteSolo name={lt.label} mute={t.mute} solo={t.solo} onmute={() => set(setMute(song, t.id, !t.mute))} onsolo={() => set(setSolo(song, t.id, !t.solo))} /></span>{/if}
  {/snippet}
  <div class="apart" data-learn-apart>
    <div class="lanepart">
      <BlockLane label="The track" bars={song.length} tracks={lane} playingBar={playback?.playing ? playback.bar : -1} controls={muteSolo} controlsWidth={74} />
    </div>
    {#if part.swing}
      <Slider
        label="Swing"
        value={Math.round(song.swing * 100)}
        min={0}
        max={Math.round(MAX_SWING * 100)}
        display={song.swing > 0 ? `${Math.round(song.swing * 100)}%` : 'Off'}
        help="Swing pushes every other hi-hat a little late, for a lazy, bouncing feel. All the way left is straight."
        oninput={(v) => set(setSwing(song, v / 100))}
      />
    {/if}
  </div>
{:else if part.part === 'swing'}
  <div data-learn-swing>
      <Slider
        label="Swing"
        value={Math.round(song.swing * 100)}
        min={0}
        max={Math.round(MAX_SWING * 100)}
        display={song.swing > 0 ? `${Math.round(song.swing * 100)}%` : 'Off'}
        help="Swing pushes every other hi-hat a little late, for a lazy, bouncing feel. All the way left is straight."
        oninput={(v) => set(setSwing(song, v / 100))}
      />
  </div>
{:else if part.part === 'sounds'}
  {@const t = trackById(song, part.track)}
  {#if t}
    <div class="sounds" data-learn-sounds={part.track}>
      <span class="sl"><i class="sw" style:--c="var(--t-{instrument(t.type).ink})"></i>{trackName(song, t)}</span>
      <div class="chips">
        {#each Object.keys(instrument(t.type).presets) as name (name)}
          <Chip pressed={t.soundName === name} data-sound={name} data-help="Plays {trackName(song, t)} with the {name} sound. The notes stay the same." data-help-title={name} onclick={() => { const s = setSound(song, t.id, name); set(s); void audio?.preview(s, t.id, instrument(t.type).kind === 'drum' ? 'kick' : [60]); }}>{name}</Chip>
        {/each}
      </div>
    </div>
  {/if}
{:else if part.part === 'key'}
  <KeyPicker
    keys={KEYS}
    key={song.key}
    scales={part.scale ? scales : undefined}
    scale={part.scale ? (song.scale as ScaleId) : undefined}
    onkey={(k) => chooseKey(k, part.part === 'key' ? part.hear : undefined)}
    onscale={(v) => set(setScale(song, v))}
  />
{:else if part.part === 'chords'}
  <ChordPicker
    {chords}
    prog={song.prog}
    ideas={part.ideas ? ideas : []}
    {keyName}
    onchord={(b, d) => chooseChords(song.prog.map((x, i) => (i === b ? d : x)), part.part === 'chords' ? part.fill : undefined)}
    onchords={(p) => chooseChords(p, part.part === 'chords' ? part.fill : undefined)}
  />
{:else if part.part === 'tempo'}
  <TempoPicker bpm={song.bpm} min={MIN_BPM} max={MAX_BPM} onchange={(v) => set(setTempo(song, v))} />
{:else if part.part === 'meter'}
  {@const m = meterOf(song)}
  <div class="meter">
    <p class="now"><b data-meter>{meterLabel(m)}</b> {m.beats} beat{m.beats === 1 ? '' : 's'} a bar, each one a {NOTE[m.unit]}.</p>
    <MeterPicker value={m} common={COMMON_METERS} units={METER_UNITS} maxBeats={MAX_BEATS} onchange={(v) => set(inMeter(song, v.beats, v.unit))} />
  </div>
{:else if part.part === 'tools'}
  {@const id = pickedAt?.track ?? part.track}
  <div class="acts" data-learn-tools>
    {#each part.tools as t (t)}
      {#if TOOL[t].chip}
        <Chip data-tool={t} data-help={TOOL[t].help} data-help-title={TOOL[t].label} onclick={() => runTool(id, t)}>{TOOL[t].label}</Chip>
      {:else}
        <Button small variant={t === 'clear' ? 'quiet' : 'plain'} data-tool={t} data-help={TOOL[t].help} data-help-title={TOOL[t].label} onclick={() => runTool(id, t)}>{TOOL[t].label}</Button>
      {/if}
    {/each}
  </div>
{:else if part.part === 'words'}
  <dl class="defs">
    {#each part.rows as r (r)}
      {@const w = wordOf(r)}
      {#if w}<div class:cur={row === r} data-word={r}><dt>{w.label}</dt><dd>{w.help}</dd></div>{/if}
    {/each}
  </dl>
{:else if part.part === 'count'}
  <div class="count" data-learn-count>
    <Beats count={beatsInBar} on={beat} />
    <span class="status">{beat >= 0 ? `Bar ${(playback?.bar ?? 0) + 1} · beat ${beat + 1}` : `${beatsInBar} beats a bar`}</span>
  </div>
{:else if part.part === 'sound'}
  {@const id = part.track}
  {@const t = trackById(song, id)}
  <div class="knobs">
    {#each part.params as key (key)}
      {@const p = PARAMS[key]}
      {#if p}
        <Knob
          label={p.label}
          value={soundValue(id, key)}
          home={homeValue(id, key)}
          lo={p.lo}
          hi={p.hi}
          display={p.display}
          ink={t ? instrument(t.type).ink : undefined}
          help={p.help}
          oninput={(v) => set(setSoundParam(song, id, key, v))}
        />
      {/if}
    {/each}
  </div>
{:else if part.part === 'mix'}
  <div class="mix">
    {#each song.tracks as t (t.id)}
      <Slider
        label="{trackName(song, t)} volume"
        value={t.vol}
        min={MIX_MIN}
        max={MIX_MAX}
        step={1}
        ink={instrument(t.type).ink}
        display={levelText(t.vol)}
        help="How loud {trackName(song, t)} is compared with the other instruments. All the way left is silent."
        oninput={(v) => set(setVolume(song, t.id, v))}
      />
    {/each}
  </div>
{:else if part.part === 'effects'}
  {@const id = part.track}
  {@const on = fxOn(id)}
  <div class="fx">
    <div class="chips">
      {#each part.types as type (type)}
        {@const d = effectDef(type)}
        {#if d}<Chip pressed={on.some((f) => f.type === type)} data-effect={type} data-help={d.help} data-help-title={d.label} onclick={() => toggleFx(id, type)}>{d.label}</Chip>{/if}
      {/each}
    </div>
    {#each on as f (f.id)}
      {@const d = effectDef(f.type)}
      {#if d}
        <Slider label="{d.label}: {d.amountLabel}" value={Math.round(f.amount * 100)} min={0} max={100} display={d.words(f.amount)} oninput={(v) => set(setEffect(song, f.id, { amount: v / 100 }))} />
      {/if}
    {/each}
  </div>
{/if}

<style>
  .lanepart { margin: 0 -5px; }
  .apart { display: flex; flex-direction: column; gap: 10px; }
  .sounds { display: flex; flex-direction: column; gap: 8px; }
  .sl { display: flex; align-items: center; gap: 6px; font-weight: 700; font-size: 13px; }
  .sw { width: 10px; height: 10px; border-radius: 3px; background: var(--c); flex: none; }
  .acts, .chips { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .meter { display: flex; flex-direction: column; gap: 10px; }
  .now { margin: 0; font-size: 14px; display: flex; gap: 10px; align-items: baseline; color: var(--mute); }
  .now b { font: 700 18px var(--font-mono); color: var(--ink); }
  .defs { margin: 0; display: flex; flex-direction: column; gap: 7px; }
  .defs div { display: grid; grid-template-columns: 62px minmax(0, 1fr); gap: 8px; font-size: 14px; line-height: 1.4; }
  .defs dt { font-weight: 700; }
  .defs dd { margin: 0; color: var(--mute); }
  .defs .cur dt { text-decoration: underline; text-decoration-color: var(--hot); text-decoration-thickness: 3px; text-underline-offset: 4px; }
  .count { display: flex; align-items: center; gap: 10px; color: var(--ink); }
  .status { font: 12px/1.5 var(--font-mono); color: var(--mute); }
  .knobs { display: flex; gap: 18px; flex-wrap: wrap; }
  .mix, .fx { display: flex; flex-direction: column; gap: 10px; }
</style>
