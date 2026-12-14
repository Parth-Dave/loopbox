<!--
  The Studio's notes editor grid on a lesson's song: drum rows or piano-key rows, the dots of the
  chord on each beat, the chord strip and the other instruments faintly, as NotesEditor draws
  them. It shows `bars` bars from `bar`; on a phone a long pattern is paged as in the Studio.
  An editable grid takes the Studio's keys (number keys, arrows, ⌫, [ ]) at its cursor; `fx`
  adds the Studio's Loud or Roll row under it; `clash` marks notes that rub against their chord.
-->
<script lang="ts">
  import { instrument } from '../core/audio/instruments';
  import { onMount } from 'svelte';
  import { digitForRow, rowForDigit } from '../core/note-keys';
  import { addEmptyBlock, beatsOf, blockAt, gridOf, harmonyOf, setNoteLength, setStep, trackById, trackName } from '../core/song/actions';
  import { addEffect, effectsOn, removeEffect, retypeEffect } from '../core/song/effects';
  import { chordsOnSteps, gridRows, guideCell, laneOf, notePageSize, otherParts } from '../core/song/beside';
  import { blockStepAt, noteAt } from '../core/notes';
  import type { Song } from '../core/song/types';
  import { chordForStep, clashesWith, rowNotes } from '../core/theory';
  import type { GridKey } from '../kit/grid-keys';
  import ChordStrip from '../kit/ChordStrip.svelte';
  import FaintRow from '../kit/FaintRow.svelte';
  import { input } from '../kit/input.svelte';
  import Segmented from '../kit/Segmented.svelte';
  import StepGrid from '../kit/StepGrid.svelte';
  import type { LearnAudio, LearnPlayback } from './audio';
  import type { Part } from './course/types';
  import { claim, type GridKeys } from './keys.svelte';

  interface Props {
    part: Extract<Part, { part: 'grid' }>;
    song: Song;
    /** Missing when the grid only shows (an answer, a fixed example). */
    onchange?: (song: Song) => void;
    playback?: LearnPlayback | null;
    audio?: LearnAudio | null;
    /** The bar picked in the song lane, when the part has no bar of its own. */
    bar?: number;
    /** A drum row was tapped (for the drum words beside the grid). */
    onrow?: (row: string) => void;
    /** Marks notes that rub against the chord under them. */
    clash?: boolean;
    /** Marks one square (where a copy is off), drawn like a clash. */
    mark?: (row: string | number, col: number) => boolean;
  }
  let { part, song, onchange, playback = null, audio = null, bar = 0, onrow, clash = false, mark }: Props = $props();

  const track = $derived(trackById(song, part.track));
  const def = $derived(track ? instrument(track.type) : null);
  const first = $derived(Math.min(part.bar ?? bar, Math.max(0, song.length - 1)));
  const bars = $derived(Math.max(1, Math.min(part.bars ?? 1, song.length - first)));
  const firstBlock = $derived(track ? blockAt(track, first) : undefined);
  /** Steps in one bar. */
  const grid = $derived(firstBlock ? gridOf(song, firstBlock) : song.stepsPerBar);
  const perBeat = $derived(Math.max(1, grid / beatsOf(song)));
  const total = $derived(bars * grid);

  const phone = $derived(input.layout === 'phone');
  const pageSize = $derived(phone ? notePageSize(grid, beatsOf(song), grid % 12 === 0 ? 12 : 8) : total <= 32 ? total : grid);
  const pages = $derived(Math.max(1, Math.ceil(total / pageSize)));
  let wanted = $state(0);
  const page = $derived(Math.min(wanted, pages - 1));
  const from = $derived(page * pageSize);
  const to = $derived(Math.min(total, from + pageSize));
  const pageOptions = $derived(
    Array.from({ length: pages }, (_, i) => {
      const a = i * pageSize;
      const b = first + Math.floor(a / grid) + 1;
      return { value: i, label: pageSize >= grid ? `Bar ${b}` : `${b} · ${(a % grid) + 1}–${((a + pageSize - 1) % grid) + 1}` };
    }),
  );

  const notes = $derived(def && def.kind === 'notes' ? rowNotes(def.base, song.key, song.scale) : []);
  const rows = $derived(track ? gridRows(song, track) : []);

  /** The block and its own step for a column on screen. */
  function cell(col: number): { barAt: number; step: number } {
    const barAt = first + Math.floor(col / grid);
    const b = track ? blockAt(track, barAt) : undefined;
    return { barAt, step: b ? (barAt - b.start) * gridOf(song, b) + (col % grid) : col % grid };
  }

  function isOn(row: string | number, col: number): boolean {
    const { barAt, step } = cell(col);
    const p = track ? blockAt(track, barAt)?.pattern : undefined;
    return !!laneOf(p, row)?.[step];
  }

  function readNote(row: string | number, col: number) {
    const { barAt, step } = cell(col);
    const b = track && blockAt(track, barAt);
    const note = noteAt(laneOf(b?.pattern, row) ?? [], step);
    return note && { ...note, step: col - step + note.step };
  }

  function isGuide(row: string | number, col: number): boolean {
    return guideCell(song, grid, col, notes[Number(row)]);
  }

  const editable = $derived(!!onchange && !part.fixed);

  /** A tap changes the notes when the grid can be changed; a grid that only shows still plays the tapped sound. */
  function toggle(row: string | number, col: number, on: boolean): void {
    if (!track || !def) return;
    if (editable) take();
    let s = song;
    if (editable) {
      const { barAt, step } = cell(col);
      if (!blockAt(track, barAt)) s = addEmptyBlock(s, track.id, barAt);
      const b = blockAt(trackById(s, track.id)!, barAt);
      if (!b) return;
      onchange!(setStep(s, track.id, b.id, row, step, on));
    }
    if (def.kind === 'drum') onrow?.(String(row));
    if (!audio || (editable && !on)) return;
    if (def.kind === 'drum') void audio.preview(s, track.id, String(row));
    else void audio.preview(s, track.id, [notes[Number(row)]!], def.gate);
  }

  /** Beat numbers over the columns: 1 & 2 & for eighths, 1 e & a for sixteenths. */
  const labels = $derived(
    Array.from({ length: to - from }, (_, i) => {
      const s = (from + i) % grid;
      if (s % perBeat === 0) return String(s / perBeat + 1);
      if (perBeat === 2) return '&';
      if (perBeat === 4) return ['', 'e', '&', 'a'][s % 4]!;
      return '';
    }),
  );

  const now = $derived(
    playback && playback.playing && playback.step >= 0 && playback.bar >= first && playback.bar < first + bars
      ? blockStepAt(playback.bar - first + playback.step / playback.resolution, 0, grid, total, (n) => Math.floor(n + 1e-8))
      : -1,
  );

  /* ---------- keys: the Studio's number keys, arrows, ⌫ and [ ] at a cursor ---------- */
  let cursor = $state(0);
  const keyRows = $derived(
    rows.map((r) => ({ ...r, digit: track && !phone && editable ? digitForRow(track, r.key) : undefined })),
  );
  function setCursor(c: number): void {
    cursor = Math.max(0, Math.min(total - 1, c));
    wanted = Math.floor(cursor / pageSize);
  }
  function clearAt(col: number): void {
    if (!track || !onchange) return;
    const { barAt, step } = cell(col);
    const b = blockAt(track, barAt);
    if (!b) return;
    let s = song;
    for (const r of rows) if (laneOf(b.pattern, r.key)?.[step]) s = setStep(s, track.id, b.id, r.key, step, false);
    if (s !== song) onchange(s);
  }
  function playRow(row: string | number): void {
    if (!track || !def || !audio) return;
    if (def.kind === 'drum') void audio.preview(song, track.id, String(row));
    else void audio.preview(song, track.id, [notes[Number(row)]!], def.gate);
  }
  function onKey(k: GridKey): void {
    if (!track) return;
    if (k.kind === 'digit') {
      const row = rowForDigit(track, k.digit);
      if (row === undefined) return;
      if (isOn(row, cursor)) playRow(row);
      else toggle(row, cursor, true);
    } else if (k.kind === 'move') setCursor(cursor + k.by);
    else if (k.kind === 'page') setCursor((page + k.by) * pageSize);
    else clearAt(cursor);
  }
  const keys: GridKeys = {
    get stepsPerBeat() { return perBeat; },
    key: (k) => onKey(k),
  };
  let release = (): void => {};
  /** This grid takes the keys when it is shown, and again when it is touched. */
  function take(): void {
    release();
    release = claim('grid', keys);
  }
  onMount(() => {
    if (editable) take();
    return () => release();
  });

  /* ---------- the Loud or Roll row, as the Studio's FX row ---------- */
  const fxCols = $derived(part.fx && track ? Array.from({ length: to - from }, (_, i) => from + i) : []);
  function fxAt(col: number): string | null {
    if (!track || !part.fx) return null;
    const { barAt, step } = cell(col);
    const b = blockAt(track, barAt);
    if (!b) return null;
    const here = effectsOn(song, { level: 'step', trackId: track.id, blockId: b.id, step });
    return here.find((f) => f.type === 'loud' || f.type === 'soft' || f.type === 'roll')?.type ?? null;
  }
  function pressFx(col: number): void {
    if (!track || !part.fx || !onchange || !editable) return;
    take();
    const { barAt, step } = cell(col);
    let s = song;
    if (!blockAt(track, barAt)) s = addEmptyBlock(s, track.id, barAt);
    const b = blockAt(trackById(s, track.id)!, barAt);
    if (!b) return;
    const target = { level: 'step' as const, trackId: track.id, blockId: b.id, step };
    const here = effectsOn(s, target);
    if (part.fx === 'roll') {
      const roll = here.find((f) => f.type === 'roll');
      return onchange(roll ? removeEffect(s, roll.id) : addEffect(s, target, 'roll'));
    }
    const loud = here.find((f) => f.type === 'loud');
    const soft = here.find((f) => f.type === 'soft');
    onchange(loud ? retypeEffect(s, loud.id, 'soft') : soft ? removeEffect(s, soft.id) : addEffect(s, target, 'loud'));
  }
  const FX_WORD: Record<string, string> = { loud: 'louder', soft: 'softer', roll: 'a roll' };

  /** Dragging a note's end makes it longer, as in the Studio. */
  function resize(row: number, col: number, end: number): void {
    if (!track || !onchange || !editable) return;
    take();
    const { barAt, step } = cell(col);
    const b = blockAt(track, barAt);
    if (b) onchange(setNoteLength(song, track.id, b.id, row, step, Math.max(1, end - col + 1)));
  }

  /* ---------- clash marks ---------- */
  function isClash(row: string | number, col: number): boolean {
    const pitch = notes[Number(row)];
    if (pitch === undefined) return false;
    const s = col % grid;
    if (s % perBeat !== 0 || !isOn(row, col)) return false; // an empty square is never a clash
    return clashesWith(pitch, chordForStep(s, harmonyOf(song), grid));
  }

  const beats = $derived(part.strip && def?.kind === 'notes' ? chordsOnSteps(song, grid, from, to) : []);
  const others = $derived(part.faint && track ? otherParts(song, track.id, first, grid, from, to) : []);
  const labelWidth = $derived(def?.kind === 'drum' ? (rows.some((r) => String(r.label).length > 5) ? 56 : 44) : 30);
  const gap = '4px';
</script>

{#if track && def}
  <div class="gridpart" data-learn-grid={track.id} data-bar={first}>
    {#if pages > 1}
      <Segmented label="Steps on screen" options={pageOptions} value={page} onchange={(v) => (wanted = v)} />
    {/if}
    {#each others as o (o.id)}
      <FaintRow name={o.name} ink={o.ink} on={o.on} {from} {labelWidth} {gap} data-ghost={o.id} />
    {/each}
    {#if beats.length}<ChordStrip {beats} {labelWidth} cols={to - from} {gap} />{/if}
    <StepGrid
      label="{trackName(song, track)}, {bars > 1 ? `bars ${first + 1} to ${first + bars}` : `bar ${first + 1}`}"
      rows={keyRows}
      ink={def.ink}
      {from}
      {to}
      stepsPerBeat={perBeat}
      {labelWidth}
      columnLabels={labels}
      {isOn}
      isGuide={song.guide ? isGuide : undefined}
      noteAt={def.kind === 'notes' ? readNote : undefined}
      isClash={mark ?? (clash && def.kind === 'notes' ? isClash : undefined)}
      {now}
      cursor={editable ? cursor : -1}
      oncursor={editable ? (c) => { take(); setCursor(c); } : undefined}
      onrow={editable && !phone ? (r) => { take(); onKey({ kind: 'digit', digit: Number(digitForRow(track, r)) }); } : undefined}
      onresize={editable && def.kind === 'notes' ? resize : undefined}
      ontoggle={toggle}
    />
    {#if part.fx}
      <div class="fxline" style:--lw="{labelWidth}px" style:--cols={to - from} role="group" aria-label={part.fx === 'roll' ? 'Rolls on steps' : 'Louder and softer'}>
        <span class="fxlab" data-help={part.fx === 'roll' ? 'Press a step to roll it: the hit plays two, three or four times inside its step.' : 'How hard each hit is played. Press a step: louder, then softer, then back to normal.'} data-help-title={part.fx === 'roll' ? 'Roll' : 'Louder and softer'}>{part.fx === 'roll' ? 'roll' : 'loud'}</span>
        {#each fxCols as c (c)}
          {@const f = fxAt(c)}
          <button
            type="button"
            class="fx {f ?? ''}"
            disabled={!editable}
            data-fx-step={c}
            data-fx={f ?? 'none'}
            aria-label="Step {(c % grid) + 1}: {f ? FX_WORD[f] : 'normal'}. Press to change."
            data-help={part.fx === 'roll' ? 'Press to roll this step, or press again to stop.' : 'Press: louder, then softer, then back to normal.'}
            data-help-title={part.fx === 'roll' ? 'Roll' : 'Loud and Soft'}
            onclick={() => pressFx(c)}
          >{f === 'loud' ? '▲' : f === 'soft' ? '•' : f === 'roll' ? '≡' : ''}</button>
        {/each}
      </div>
    {/if}
    {#if editable && !phone}<span class="hints" data-grid-hints>{def.kind === 'drum' ? '1–9, 0' : '1–8'} play and place · ← → step · Shift+← → beat · ⌫ clear{pages > 1 ? ' · [ ] page' : ''}</span>{/if}
  </div>
{/if}

<style>
  .gridpart { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .fxline { display: grid; grid-template-columns: var(--lw) repeat(var(--cols), minmax(0, 1fr)); gap: 4px; align-items: center; }
  .fxlab { font: 10.5px var(--font-mono); text-transform: uppercase; letter-spacing: 0.05em; color: var(--mute); }
  .fx { height: 24px; border-radius: 6px; border: 1.5px solid var(--edge); background: var(--card); color: var(--ink); font-size: 11px; padding: 0; cursor: pointer; }
  .fx.loud, .fx.roll { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  .fx.soft { background: var(--cell); }
  .hints { font: 11px var(--font-mono); color: var(--mute); }
</style>
