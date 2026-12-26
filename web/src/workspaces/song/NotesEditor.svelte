<!--
  FLOW-04: the notes of the selected block.
  Phone: shown in a sheet (`sheet`), part of a bar at a time. Desktop: docked beside the song.
  The first row of buttons is the simple set from the design board. How long the block is and
  how many steps a bar has sit right under the grid; the remaining tools are one fold away.
-->
<script module lang="ts">
  /** The page last shown and its block. On a phone the sheet is rebuilt when coming back from
      an effect (it goes one level deeper), and it should come back on the same bar. */
  const lastPage = { blockId: undefined as string | undefined, page: 0 };
</script>

<script lang="ts">
  import { onDestroy, tick, untrack } from 'svelte';
  import { instrument } from '../../core/audio/instruments';
  import { effect as effectDef } from '../../core/audio/effects/registry';
  import { barSeconds } from '../../core/audio/render';
  import { blockStepAt, isOnset, nextAttack, noteAt, notesOf, recordStepAt } from '../../core/notes';
  import { beatsOf, gridOf, trackName } from '../../core/song/actions';
  import { defaultGrid, gridsFor, meterOf, noteValue, quartersPerBar } from '../../core/song/meter';
  import { BLOCK_LENGTHS } from '../../core/song/types';
  import { isDrumPattern } from '../../core/patterns';
  import { GROOVE_LIBRARY, rowNotes } from '../../core/theory';
  import { chordsOnSteps, gridRows, guideCell, laneOf, notePageSize, otherParts } from '../../core/song/beside';
  import ChordStrip from '../../kit/ChordStrip.svelte';
  import FaintRow from '../../kit/FaintRow.svelte';
  import Button from '../../kit/Button.svelte';
  import Chip from '../../kit/Chip.svelte';
  import Fold from '../../kit/Fold.svelte';
  import Segmented from '../../kit/Segmented.svelte';
  import StepGrid, { type GridRow } from '../../kit/StepGrid.svelte';
  import { input } from '../../kit/input.svelte';
  import { panels } from '../../kit/panels.svelte';
  import { trackStudioNoteGrid } from '../../platform/metrics';
  import { cmd, currentSlot } from '../../state/commands';
  import { keyDigit, noteHints, noteKeys, rowForDigit, type NotesAction } from '../../state/note-keys.svelte';
  import { playback } from '../../state/playback.svelte';
  import { songStore } from '../../state/song.svelte';
  import { ui } from '../../state/ui.svelte';
  import FxMark from '../../kit/FxMark.svelte';
  import { blockFxLevel } from '../../core/song/effects';
  import EffectChips from '../effects/EffectChips.svelte';
  import { openEffectPicker } from '../effects/open';
  import { blockChips } from '../effects/text';
  import { openChords, openDrumRows, openInstrument } from './open';
  import BlockCodePanel from './BlockCodePanel.svelte';
  import MiniBlock from '../../kit/MiniBlock.svelte';
  import { blockPicture } from './picture';

  let { sheet = false }: { sheet?: boolean } = $props();

  const lengths = [
    { value: 0, label: 'Sound' }, { value: 16, label: '1/16' }, { value: 8, label: '1/8' },
    { value: 4, label: '1/4' }, { value: 2, label: '1/2' }, { value: 1, label: '1 bar' },
  ];

  const song = $derived(songStore.song);
  const slot = $derived(currentSlot());
  const track = $derived(slot?.track);
  const block = $derived(slot?.block);
  const def = $derived(track ? instrument(track.type) : null);
  /** Steps in one bar of this block. */
  const grid = $derived(block ? gridOf(song, block) : song.stepsPerBar);
  const meter = $derived(meterOf(song));
  /** Steps in one beat of this block. */
  const perBeat = $derived(grid / beatsOf(song));
  const gridHelp = $derived(
    `How finely each bar of this block is divided. ${defaultGrid(meter)} suits most music; fewer is simpler, and counts that split a beat in three give a rolling, triplet feel. Other blocks keep their own setting.`,
  );
  const notes = $derived(def && def.kind === 'notes' ? rowNotes(def.base, song.key, song.scale) : []);
  const two = (n: number): string => (n < 10 ? '0' : '') + n;

  /* ---------- pages ---------- */

  const phone = $derived(input.layout === 'phone');
  const showKeys = $derived(!phone || input.tablet);
  /** Steps shown at once: a whole bar where it fits, otherwise part of one. */
  const pageSize = $derived(notePageSize(grid, beatsOf(song), phone ? (grid % 12 === 0 ? 12 : 8) : 24));
  const total = $derived(block ? block.bars * grid : 0);
  const pages = $derived(Math.max(1, Math.ceil(total / pageSize)));
  let wanted = $state(0);
  const page = $derived(Math.min(wanted, pages - 1));
  const from = $derived(page * pageSize);
  const to = $derived(Math.min(total, from + pageSize));
  let cursor = $state(0);
  let recording = $state(false);
  const recordSpeeds = [{ value: 0.5, label: '½ speed' }, { value: 1, label: 'Full speed' }];
  let recordRate = $state(0.5);
  let lastHit = $state('');
  let nextLength = $state(0);
  let picked = $state<{ row: number; step: number } | null>(null);
  let keysArea = $state<HTMLDivElement>();
  const keyOwner = {};

  // A different block starts on its first page; the same block keeps its page. Only the id is
  // watched: every change to the song makes a new block object, and the page must stay put.
  const blockId = $derived(block?.id);
  $effect(() => {
    if (blockId && def) return trackStudioNoteGrid();
  });
  $effect.pre(() => {
    const id = blockId;
    untrack(() => {
      if (id === lastPage.blockId) wanted = lastPage.page;
      else {
        wanted = 0;
        lastPage.blockId = id;
        lastPage.page = 0;
      }
      cursor = Math.min(Math.max(0, total - 1), wanted * pageSize);
      picked = null;
      setRecording(false);
    });
  });
  $effect(() => {
    lastPage.page = wanted;
  });

  const pageOptions = $derived.by(() => {
    if (!block) return [];
    return Array.from({ length: pages }, (_, i) => {
      const a = i * pageSize;
      // The song's bar numbers, as everywhere else (docs/redesign/13, rule 1): "Bar 12", or "12 · 1–8" for half a bar.
      const bar = block.start + Math.floor(a / grid) + 1;
      const range = `${(a % grid) + 1}–${((a + pageSize - 1) % grid) + 1}`;
      const label = pageSize >= grid ? `Bar ${bar}` : `${bar} · ${range}`;
      return { value: i, label };
    });
  });

  /* ---------- the grid ---------- */

  const rows = $derived.by((): GridRow[] => {
    if (!track) return [];
    const digits = new Map<string | number, string>();
    if (track && showKeys) for (let digit = 0; digit <= 9; digit++) {
      const row = rowForDigit(track, digit);
      if (row !== undefined) digits.set(row, String(digit));
    }
    return gridRows(song, track).map((row) => ({ ...row, digit: digits.get(row.key) }));
  });

  function cell(row: string | number, step: number): number | undefined {
    return laneOf(block?.pattern, row)?.[step];
  }

  function isOn(row: string | number, step: number): boolean {
    return !!cell(row, step);
  }

  function readNote(row: string | number, step: number) {
    const p = block?.pattern;
    return p && !isDrumPattern(p) ? noteAt(p[Number(row)] ?? [], step) : undefined;
  }

  const glide = $derived(def?.kind === 'notes' && def.mono && typeof track?.sound.glide === 'number' ? track.sound.glide : 0);
  const slides = $derived.by(() => {
    const p = block?.pattern;
    if (!glide || !p || isDrumPattern(p)) return [];
    return p.flatMap((lane, row) => notesOf(lane).flatMap((note) => {
      if (!note.length || note.step >= to || note.step + note.length < from) return [];
      const end = nextAttack(p, note.step, note.step + note.length);
      if (!end || end.row === row || end.step <= from || end.step >= to) return [];
      return [{ row: rows.length - 1 - row, step: end.step - 1, toRow: rows.length - 1 - end.row, toStep: end.step }];
    }));
  });

  function isGuide(row: string | number, step: number): boolean {
    return guideCell(song, grid, step, notes[Number(row)]);
  }

  /** The step of this block being played, counted in the block's own steps. */
  const now = $derived(
    block && playback.playing && playback.step >= 0 && playback.bar >= block.start && playback.bar < block.start + block.bars
      ? blockStepAt(playback.bar - block.start + playback.step / playback.res, 0, grid, total, (n) => Math.floor(n + 1e-8))
      : -1,
  );
  $effect(() => {
    if (recording && now >= 0) wanted = Math.floor(now / pageSize);
  });

  /** The song's chord on each beat of the steps on screen. */
  const beats = $derived(def && def.kind === 'notes' ? chordsOnSteps(song, grid, from, to) : []);

  // One press-and-drag across the grid is one undo step.
  let paint = '';
  let gesture = 0;
  function newGesture(): string {
    return 'notes:' + (block?.id ?? '') + ':' + performance.now() + ':' + ++gesture;
  }

  function stepLength(value: number): number | undefined {
    if (!value) return;
    return value === 1 ? grid : Math.max(1, Math.round((grid / quartersPerBar(meter)) * 4 / value));
  }

  const pickedNote = $derived(picked ? readNote(picked.row, picked.step) : undefined);
  const lengthValue = $derived(pickedNote ? lengths.find(({ value }) => stepLength(value) === pickedNote.length)?.value ?? -1 : nextLength);

  function chooseLength(value: number): void {
    if (track && block && picked && pickedNote) cmd.noteLength(track.id, block.id, picked.row, picked.step, stepLength(value));
    else nextLength = value;
  }

  function resize(row: number, step: number, end: number, toRow: number): void {
    if (!track || !block) return;
    const slide = glide > 0 && row !== toRow && end > step ? { row: toRow, step: end } : undefined;
    cmd.noteLength(track.id, block.id, row, step, Math.max(1, end - step + (slide ? 0 : 1)), slide);
  }

  function toggle(row: string | number, step: number, on: boolean): void {
    if (!track || !block || !def) return;
    picked = null;
    if (recording && (playback.playing || playback.starting)) { pressRow(row); return; }
    if (!cmd.step(track.id, block.id, row, step, on, stepLength(nextLength), paint)) return;
    if (!on) return;
    if (def.kind === 'drum') playback.preview(track.id, String(row));
    else playback.preview(track.id, [notes[Number(row)]!], def.gate);
  }

  function setCursor(step: number): void {
    cursor = Math.max(0, Math.min(total - 1, step));
    wanted = Math.floor(cursor / pageSize);
  }

  function changePage(next: number, focus = false): void {
    wanted = Math.max(0, Math.min(pages - 1, next));
    cursor = wanted * pageSize;
    if (focus) focusGrid();
  }

  function focusGrid(): void {
    void tick().then(() => keysArea?.querySelector<HTMLElement>('[data-step-grid]')?.focus({ preventScroll: true }));
  }

  const pressed = new Map<string, () => void>();
  function pressRow(row: string | number, code?: string): void {
    if (!track || !block || !def) return;
    const target = { track: track.id, block: block.id, grid };
    const drum = def.kind === 'drum';
    const what = drum ? String(row) : [notes[Number(row)]!];
    const gate = def.kind === 'notes' ? def.gate : undefined;
    const playing = playback.playing || (recording && playback.starting);
    const audible = playing && recording ? playback.position() : null;
    const step = !playing ? cursor : !recording ? -1
      : audible === null ? 0 : recordStepAt(audible, block.start, grid, total);
    const merge = newGesture();
    const length = drum ? undefined : stepLength(nextLength);
    const down = performance.now();
    const stepMs = barSeconds(song) * 1000 / (grid * (playing && recording ? recordRate : 1));
    let release = (): void => {};
    if (code && !playing && !drum) release = playback.holdPreview(track.id, what, gate);
    else playback.preview(track.id, what, gate);

    if (step >= 0) {
      picked = null;
      cmd.step(target.track, target.block, row, step, true, length, merge);
      if (recording) lastHit = `${rows.find((entry) => entry.key === row)?.label ?? 'Note'} · bar ${block.start + Math.floor(step / grid) + 1}, step ${(step % grid) + 1}`;
      if (playing) cursor = step;
      else if (step + 1 < total) {
        if (step + 1 >= to) focusGrid();
        setCursor(step + 1);
      }
    }
    if (code) pressed.set(code, () => {
      release();
      if (drum || step < 0 || block?.id !== target.block || grid !== target.grid || !isOnset(cell(row, step))) return;
      const steps = Math.floor((performance.now() - down) / stepMs + 0.35);
      if (steps > Math.max(1, length ?? 0)) cmd.step(target.track, target.block, row, step, true, steps, merge);
    });
  }

  function keyUp(e: KeyboardEvent): void {
    pressed.get(e.code)?.();
    pressed.delete(e.code);
  }

  function releaseKeys(): void {
    for (const finish of pressed.values()) finish();
    pressed.clear();
  }

  function closeNotes(): void {
    if (sheet) panels.close('esc');
    else {
      ui.clearSelection();
      document.querySelector<HTMLElement>('[data-timeline]')?.focus({ preventScroll: true });
    }
  }

  function act(action: NotesAction, dir = 1): void {
    if (!track || !block) return;
    if (action === 'close') { closeNotes(); return; }
    if (action === 'record') setRecording(!recording);
    if (action === 'clear') { cmd.clearStep(track.id, block.id, cursor); picked = null; }
    if (action === 'page') changePage(page + dir);
    if (action === 'step' || action === 'beat') setCursor(cursor + dir * (action === 'beat' ? perBeat : 1));
    focusGrid();
  }

  function playDigit(e: KeyboardEvent, digit: number): void {
    if (!track || e.repeat || pressed.has(e.code)) return;
    const row = rowForDigit(track, digit);
    if (row !== undefined) pressRow(row, e.code);
  }

  function keyDown(e: KeyboardEvent): void {
    if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || e.isComposing || !block || !track) return;
    const digit = keyDigit(e.code);
    const dir = e.code === 'ArrowLeft' || e.code === 'BracketLeft' ? -1 : 1;
    const action = e.code === 'KeyR' ? 'record' : e.code === 'Backspace' || e.code === 'Delete' ? 'clear'
      : e.code === 'Escape' ? 'close' : e.code === 'BracketLeft' || e.code === 'BracketRight' ? 'page'
      : e.code === 'ArrowLeft' || e.code === 'ArrowRight' ? (e.shiftKey ? 'beat' : 'step') : null;
    if (digit === undefined && !action && e.code !== 'Space') return;
    if (e.code === 'Space' && (e.target as HTMLElement).closest('[data-row-key]')) return;
    e.preventDefault();
    e.stopPropagation();
    if (digit !== undefined) playDigit(e, digit);
    else if (action) {
      if (!e.repeat || action === 'step' || action === 'beat' || action === 'page') act(action, dir);
    } else if (!e.repeat) void cmd.play();
  }

  function recordKey(e: KeyboardEvent): void {
    if (!recording || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || e.isComposing) return;
    if (panels.current && (!sheet || panels.current.id !== 'notes')) return;
    const target = e.target;
    if (target instanceof HTMLElement && (keysArea?.contains(target)
      || target.isContentEditable || target.closest('input, textarea, select'))) return;
    const digit = keyDigit(e.code);
    if (digit === undefined && e.code !== 'KeyR') return;
    e.preventDefault();
    e.stopPropagation();
    if (digit !== undefined) playDigit(e, digit);
    else if (!e.repeat) act('record');
  }

  $effect(() => {
    if (!recording) return;
    window.addEventListener('keydown', recordKey, true);
    return () => window.removeEventListener('keydown', recordKey, true);
  });

  function focusNotes(): void {
    noteKeys.focus = { owner: keyOwner, drums: def?.kind === 'drum' };
  }

  function blurNotes(e: FocusEvent): void {
    if (e.relatedTarget && keysArea?.contains(e.relatedTarget as Node)) return;
    if (noteKeys.focus?.owner === keyOwner) noteKeys.focus = null;
  }

  $effect(() => {
    if (!blockId) return;
    noteKeys.controls = { owner: keyOwner, run: act };
    noteKeys.bridge = {
      owner: keyOwner,
      get isRecording() { return recording; },
      get recordRate() { return recordRate; },
      startRecord: () => setRecording(true),
      stopRecord: () => setRecording(false),
      setRecordRate: (rate: number) => setRecordSpeed(rate),
      pressRow: (row, holdKey) => pressRow(row, 'midi:' + holdKey),
      releaseRow: (holdKey) => {
        const k = 'midi:' + holdKey;
        pressed.get(k)?.();
        pressed.delete(k);
      },
    };
    return () => {
      if (noteKeys.controls?.owner === keyOwner) noteKeys.controls = null;
      if (noteKeys.bridge?.owner === keyOwner) noteKeys.bridge = null;
    };
  });
  onDestroy(() => {
    setRecording(false);
    releaseKeys();
    if (noteKeys.focus?.owner === keyOwner) noteKeys.focus = null;
    if (noteKeys.bridge?.owner === keyOwner) noteKeys.bridge = null;
  });

  /* ---------- looping ---------- */

  const looping = $derived(!!block && !!playback.loop && playback.loop.start === block.start && playback.loop.bars === block.bars);

  function setRecordSpeed(rate: number): void {
    const next = rate === 1 ? 1 : 0.5;
    recordRate = next;
    if (recording && block) playback.setPractice({ start: block.start, bars: block.bars }, next);
  }

  // Mirror Record state and speed out to MIDI / phone (noteKeys.onBridgeChange set by midiStore).
  $effect(() => {
    void recording;
    void recordRate;
    untrack(() => noteKeys.onBridgeChange?.());
  });

  function setRecording(on: boolean): void {
    if (recording === on) return;
    releaseKeys();
    lastHit = '';
    recording = on;
    if (!on) playback.setPractice(null);
    else if (block) playback.setPractice({ start: block.start, bars: block.bars }, recordRate);
  }

  // While a loop is on it follows the block being edited (another block, or a new length).
  $effect(() => {
    const start = block?.start;
    const bars = block?.bars;
    const armed = recording;
    const rate = recordRate;
    if (start === undefined || bars === undefined) return;
    untrack(() => {
      if (armed) playback.setPractice({ start, bars }, rate);
      else if (playback.loop) playback.setLoop({ start, bars });
    });
  });

  /* ---------- effects on steps (the FX row) ---------- */

  /** The effects set on each single step of this block, by step. */
  const stepFx = $derived.by(() => {
    const out = new Map<number, string[]>();
    if (!block?.fx) return out;
    for (const f of block.fx) {
      if (!f.span || blockFxLevel(f, grid) !== 'step') continue;
      for (let s = f.span.from; s < f.span.to; s++) out.set(s, [...(out.get(s) ?? []), f.type]);
    }
    return out;
  });
  const fxSteps = $derived(Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i));
  /** The bar of the block the steps on screen belong to. */
  const barInView = $derived(Math.floor(from / grid));

  /* ---------- the other instruments, faintly (B3) ---------- */

  /** Up to three other instruments playing in the bars on screen: where their notes fall, in this block's steps. */
  const others = $derived(block && track ? otherParts(song, track.id, block.start, grid, from, to) : []);

  /* ---------- louder and softer (B5) ---------- */

  /** Each step on screen: is a note played, and is it louder or softer. */
  const accents = $derived.by(() => {
    if (!block || !track) return [];
    return fxSteps.map((st) => {
      const has = stepFx.get(st) ?? [];
      const note = rows.some((r) => isOnset(cell(r.key, st)));
      return { st, note, level: has.includes('loud') ? 'loud' : has.includes('soft') ? 'soft' : 'normal' };
    });
  });
  const ACCENT_WORDS: Record<string, string> = { loud: 'louder', soft: 'softer', normal: 'normal' };

  /** Facts under the editor's name: sound, length, steps. */
  const facts = $derived(
    track && block ? `${track.soundName ?? 'Custom'} · ${block.bars === 1 ? '1 bar' : block.bars + ' bars'} · ${grid} steps` : '',
  );

  let more = $state(false);
  /** Room for the row names: a drum name longer than "Snare" ("High tom") needs a wider column. */
  const labelWidth = $derived(def?.kind === 'drum' ? (rows.some((r) => String(r.label).length > 5) ? 56 : 38) + (showKeys ? 14 : 0) : showKeys ? 38 : 22);
</script>

<svelte:window onkeyup={keyUp} onblur={releaseKeys} />

{#snippet heading(text: string)}
  <!-- B2: the editor wears its block: the colour, the small picture of its notes, and what it is. -->
  <header class="band" style:--c="var(--t-{def?.ink ?? 'cobalt'})">
    <div class="hd">
      <MiniBlock marks={block && track ? blockPicture(block, track) : undefined} ink={def?.ink ?? 'cobalt'} muted={!block || !block.on} />
      <h3 class="t-h"><span class="where">{text}</span>{#if facts}<small>{facts}</small>{/if}</h3>
      {#if sheet}<button type="button" class="done" onclick={() => panels.close('done')}>Done</button>{/if}
    </div>
    {#if block}
      <div class="controls">
        <Chip
          pressed={recording}
          aria-label="Record notes"
          data-record-notes
          data-help="Loops this block for recording. While playing, a number key or note-row tap lands on the nearest step."
          data-help-title="Record"
          onclick={() => { ui.notesMode = 'steps'; act('record'); }}
        ><i class="rec" class:active={recording}></i>Record</Chip>
        <Chip
          pressed={looping}
          disabled={recording}
          aria-label="Loop this bar"
          data-help="Keeps playing just this block over and over while you work on it, instead of the whole song."
          data-help-title="Loop"
          onclick={() => playback.setLoop(looping ? null : { start: block.start, bars: block.bars })}
        >{looping ? 'Looping' : 'Loop'}</Chip>
        <span class="nmode" role="radiogroup" aria-label="Block editor mode" data-notes-mode>
          <button type="button" role="radio" aria-checked={ui.notesMode === 'steps'} class:on={ui.notesMode === 'steps'} data-nmode="steps" onclick={() => (ui.notesMode = 'steps')}>Steps</button>
          <button type="button" role="radio" aria-checked={ui.notesMode === 'code'} class:on={ui.notesMode === 'code'} data-nmode="code" data-notes-strudel data-help="See and edit this block as a Strudel pattern, or apply Strudel moves." data-help-title="Strudel code" onclick={() => (ui.notesMode = 'code')}>Code</button>
        </span>
      </div>
    {/if}
  </header>
{/snippet}

<div class="editor" class:sheet data-notes>
  {#if !slot || !track}
    <p class="t-sub">Pick a block in the song to see its notes here.</p>
  {:else if !block}
    {@render heading(`${trackName(song, track)}, bar ${two(slot.bar + 1)}`)}
    <p class="t-sub">Nothing plays here yet.</p>
    <div class="acts">
      <Button
        variant="primary"
        data-help="Writes a fresh pattern for this instrument that fits the song's key and chords. Press again for another."
        data-help-title="Surprise me"
        onclick={() => cmd.newIdea(track.id, slot.bar)}
      >Surprise me</Button>
      <Button data-help="Makes a block with no notes, so you can write every note yourself." data-help-title="Start empty" onclick={() => cmd.startEmpty(track.id, slot.bar)}>Start empty</Button>
    </div>
  {:else}
    {@render heading(
      `${trackName(song, track)}, ${block.bars > 1 ? `bars ${two(block.start + 1)} to ${two(block.start + block.bars)}` : `bar ${two(block.start + 1)}`}${block.on ? '' : ' (muted)'}`,
    )}
    {#if ui.notesMode === 'code'}
      <BlockCodePanel trackId={track.id} blockId={block.id} inline />
    {:else}
    {#if recording}
      <div class="record-tools" role="group" aria-label="Recording controls">
        <div class="record-actions">
          <Button data-record-play onclick={() => void cmd.play()} disabled={playback.starting}>
            {playback.playing ? 'Stop loop' : 'Play loop'}
          </Button>
          <Segmented label="Recording speed" options={recordSpeeds} value={recordRate} onchange={(rate) => setRecordSpeed(rate)} />
        </div>
        <p class="t-sub" data-record-feedback role="status">
          {#if playback.playing || playback.starting}
            {now < 0 ? `Waiting for bar ${block.start + 1}` : lastHit || (showKeys ? 'Play the number keys or tap a note row' : 'Tap a note row to record')}
          {:else}
            {lastHit || 'Step entry while stopped'}
          {/if}
        </p>
      </div>
    {/if}

    <div class="gridwrap">
      {#each others as o (o.id)}
        <FaintRow
          name={o.name}
          ink={o.ink}
          on={o.on}
          {from}
          {labelWidth}
          gap={sheet || phone ? '4px' : '2px'}
          data-ghost={o.id}
          data-help="What {o.name} plays at the same time, drawn faintly, so you can fit your notes around it. It cannot be changed here."
          data-help-title="{o.name}, faintly"
        />
      {/each}
      {#if beats.length}
        <ChordStrip
          {beats}
          {labelWidth}
          cols={to - from}
          gap={sheet || phone ? '4px' : '2px'}
          class={sheet ? 'in-sheet' : undefined}
          data-help="The chord the song is on at each beat. Notes marked with a dot belong to that chord, so they always sound right. Press to change the chords."
          data-help-title="Chords"
          onclick={(e) => openChords(e.currentTarget)}
        />
      {/if}
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <div class="note-keys" role="group" aria-label="Note controls" bind:this={keysArea} onkeydown={keyDown} onfocusin={focusNotes} onfocusout={blurNotes}>
        <StepGrid
          label="{trackName(song, track)} notes"
          {rows}
          ink={def?.ink}
          {from}
          {to}
          {total}
          stepsPerBeat={perBeat}
          dense={!sheet && !phone}
          {labelWidth}
          {isOn}
          {isGuide}
          {now}
          {slides}
          noteAt={def?.kind === 'notes' ? readNote : undefined}
          selected={picked}
          cursor={recording || (showKeys && noteKeys.focus?.owner === keyOwner) ? cursor : -1}
          between={noteValue(meter, grid) === '1/32'}
          oncursor={setCursor}
          onrow={(row) => pressRow(row)}
          onpick={(row, step) => (picked = { row, step })}
          onresize={def?.kind === 'notes' ? resize : undefined}
          onpageedge={(dir) => changePage(page + dir)}
          ontoggle={toggle}
          onpaintstart={() => (paint = newGesture())}
        />
        {#if showKeys}
          <div class="note-hints">
            <span class="t-sub" class:unfocused={noteKeys.focus?.owner !== keyOwner}>{noteHints(def?.kind === 'drum')}</span>
            <button type="button" class="clear-step" onclick={() => act('clear')}>Clear step</button>
          </div>
        {/if}
      </div>
      <div class="fxline" style:--lw="{labelWidth}px" style:--cols={to - from} style:--gap={sheet || phone ? '4px' : '2px'} role="group" aria-label="Effects on steps">
        <span class="fxlab" data-help="The FX row: press a step to give it an effect, such as a roll or an accent. A dark square has one." data-help-title="FX row">FX</span>
        {#each fxSteps as st (st)}
          {@const has = stepFx.get(st) ?? []}
          <button
            type="button"
            class="fxl"
            class:has={has.length > 0}
            data-fx-step={st}
            aria-label="Step {(st % grid) + 1}: {has.length ? has.join(', ') : 'no effect'}. Add or change an effect."
            onclick={(e) => openEffectPicker({ level: 'step', trackId: track.id, blockId: block.id, step: st }, { step: st, anchor: e.currentTarget })}
          >{#if has.length}<FxMark type={has[0]!} mark={effectDef(has[0]!)} />{/if}</button>
        {/each}
      </div>
      <div class="acc" style:--lw="{labelWidth}px" style:--cols={to - from} style:--gap={sheet || phone ? '4px' : '2px'} style:--c="var(--t-{def?.ink ?? 'cobalt'})" role="group" aria-label="Louder and softer">
        <span class="fxlab" data-help="How hard each note is played. Press a step: louder, then softer, then back to normal. It uses the Loud and Soft effects." data-help-title="Louder and softer">loud</span>
        {#each accents as a (a.st)}
          <button
            type="button"
            class="ac {a.level}"
            class:note={a.note}
            data-accent={a.st}
            data-level={a.level}
            aria-label="Step {(a.st % grid) + 1}: {ACCENT_WORDS[a.level]}. Press to change."
            onclick={() => cmd.accent(track.id, block.id, a.st)}
          ><i></i></button>
        {/each}
      </div>
    </div>
    {#if def?.kind === 'notes'}
      {#if glide}
        <button type="button" class="glide" onclick={() => openInstrument(track.id)}>
          <b>Glide</b><span>{Math.round(glide * 100)}% · Bass sound</span>
        </button>
      {/if}
      <div class="size">
        <span class="t-sub">Note length</span>
        <Segmented
          label="Note length"
          options={lengths}
          value={lengthValue}
          onchange={chooseLength}
          wrap
          help="Changes the picked note’s length. With no note picked, it sets the length of new notes. Sound uses the instrument’s own gate."
        />
      </div>
    {/if}
    {#if def?.kind === 'drum'}
      <button
        type="button"
        class="addrow"
        data-add-drum-row
        data-help="Shows the drums this instrument does not use yet: crash, ride, shaker, rim and three toms. A row you add is in every block of this instrument; one you take away goes with its hits."
        data-help-title="Drum rows"
        onclick={(e) => openDrumRows(track.id, e.currentTarget)}
      >+ Drum row</button>
    {/if}
    <EffectChips
      label="Effects in this block"
      chips={blockChips(song, track.id, block.id)}
      bar={barInView}
      adds={[
        { label: `Effect on bar ${block.start + barInView + 1}`, target: { level: 'bar', trackId: track.id, blockId: block.id, barInBlock: barInView } },
        ...(block.bars > 1
          ? [{ label: `Effect on bars ${block.start + 1}–${block.start + block.bars}`, target: { level: 'block' as const, trackId: track.id, blockId: block.id } }]
          : []),
      ]}
    />

    {#if pages > 1}
      <div class="rowx">
        <Segmented label="Steps on screen" options={pageOptions} value={page} onchange={(v) => changePage(v)} />
      </div>
    {/if}

    {#if !sheet}
      <div class="acts wrap">
        <Button
          data-help="Writes a fresh pattern for this instrument that fits the song's key and chords. Press again for another. Undo brings the old one back."
          data-help-title="Surprise me"
          onclick={() => cmd.newIdea(track.id, block.start)}
        >Surprise me</Button>
        <Button variant="quiet" data-help="Removes every note in this block, so you can start from nothing." data-help-title="Clear" onclick={() => cmd.tool(track.id, block.id, 'clear')}>Clear</Button>
        <Button variant="quiet" data-help="Puts a copy of this block in the next bar." data-help-title="Copy to next bar" onclick={() => cmd.copyNext(track.id, block.start)}>Copy to next bar</Button>
      </div>
    {/if}

    <div class="sizes">
      <div class="size">
        <span class="t-sub">Steps in a bar</span>
        <Segmented
          label="Steps in a bar"
          options={gridsFor(meter).map((n) => ({ value: n, label: String(n), sub: noteValue(meter, n) }))}
          value={grid}
          grid
          onchange={(n) => cmd.setBlockGrid(track.id, block.id, n)}
          help={gridHelp}
        />
      </div>
      <div class="size">
        <span class="t-sub">Length in bars</span>
        <Segmented
          label="Length in bars"
          options={BLOCK_LENGTHS.map((n) => ({ value: n as number, label: String(n) }))}
          value={block.bars}
          onchange={(n) => cmd.setLength(track.id, block.id, n)}
          help="How many bars this block lasts before it repeats. A longer block lets a melody or beat take more time to come round."
        />
      </div>
    </div>

    <Fold label="More tools" detail={def?.kind === 'drum' ? 'Grooves, move, mutate' : 'Chords, move, mutate'} bind:open={more}>
      {#if def?.kind === 'drum'}
        <div class="tool">
          <span class="t-sub">Grooves</span>
          <div class="rowx">
            {#each Object.entries(GROOVE_LIBRARY) as [name, groove] (name)}
              <Chip data-help={groove.help} data-help-title={name} title={groove.help} onclick={() => cmd.groove(track.id, block.id, name)}>{name}</Chip>
            {/each}
          </div>
        </div>
      {:else}
        <div class="tool">
          <span class="t-sub">Chords</span>
          <div class="rowx">
            <Chip
              data-help="Fills this block with the song's chords, one on each beat."
              data-help-title="Use my chords"
              onclick={() => cmd.useChords(track.id, block.id)}
            >Use my chords</Chip>
            <Chip data-help="Choose which chord the song plays on each beat." data-help-title="Change chords" onclick={(e) => openChords(e.currentTarget)}>Change chords</Chip>
          </div>
        </div>
      {/if}
      <div class="tool">
        <span class="t-sub">Move the notes</span>
        <div class="rowx">
          {#if def?.kind === 'notes'}
            <Chip data-help="Moves every note one step higher in the scale." data-help-title="Up" onclick={() => cmd.tool(track.id, block.id, 'up')}>Up</Chip>
            <Chip data-help="Moves every note one step lower in the scale." data-help-title="Down" onclick={() => cmd.tool(track.id, block.id, 'down')}>Down</Chip>
          {/if}
          <Chip data-help="Slides every note one step earlier in time." data-help-title="Earlier" onclick={() => cmd.tool(track.id, block.id, 'left')}>Earlier</Chip>
          <Chip data-help="Slides every note one step later in time." data-help-title="Later" onclick={() => cmd.tool(track.id, block.id, 'right')}>Later</Chip>
          <Chip
            data-help="Changes a couple of notes at random and keeps the rest. Good for making a second bar that is nearly the same as the first."
            data-help-title="Mutate"
            onclick={() => cmd.tool(track.id, block.id, 'mutate')}
          >Mutate</Chip>
        </div>
      </div>
    </Fold>

    {#if sheet}
      <div class="acts">
        <Button
          data-help="Writes a fresh pattern for this instrument that fits the song's key and chords. Press again for another."
            data-help-title="Surprise me"
          onclick={() => cmd.newIdea(track.id, block.start)}
          >Surprise me</Button>
        <Button data-help="Removes every note in this block." data-help-title="Clear" onclick={() => cmd.tool(track.id, block.id, 'clear')}>Clear</Button>
      </div>
    {/if}
    {/if}
  {/if}
</div>

<style>
  .editor {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }
  .editor.sheet { gap: 11px; }
  .band {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0 0 2px;
    padding: 8px 12px 9px;
    border-top: 5px solid var(--c);
    border-radius: 12px;
    background: color-mix(in srgb, var(--c) 30%, var(--card));
  }
  .sheet .band { margin: -8px -14px 0; border-radius: 0; padding: 6px 14px 10px; }
  .hd { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .hd h3 { display: flex; flex-direction: column; gap: 1px; min-width: 0; margin: 0; }
  .hd h3 small { font: 400 10.5px var(--font-mono); color: var(--mute); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .where {
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .controls { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
  .controls :global(.chip) { padding-inline: 8px; }
  .nmode { margin-left: auto; display: inline-flex; border: 1.5px solid var(--ink); border-radius: 9px; overflow: hidden; }
  .nmode button { border: 0; background: var(--card); color: var(--ink); font: 700 11.5px var(--font-ui); padding: 4px 10px; min-height: 25px; cursor: pointer; }
  .nmode button.on { background: var(--ink); color: var(--paper); }
  .rec { width: 7px; height: 7px; border-radius: 50%; border: 1px solid currentColor; }
  .rec.active { background: var(--hot); border-color: var(--hot); }
  .note-keys, .note-hints { min-width: 0; }
  .note-hints { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .note-hints .unfocused { visibility: hidden; }
  .clear-step { white-space: nowrap; }
  .clear-step, .glide {
    border: 1px solid var(--edge);
    border-radius: 8px;
    background: var(--paper);
    color: var(--ink);
    font-size: 12px;
    padding: 5px 8px;
    cursor: pointer;
  }
  .glide { display: flex; justify-content: space-between; align-items: center; min-height: 32px; }
  .glide span { color: var(--mute); }
  .done {
    flex: none;
    min-height: var(--touch);
    padding: 0 4px 0 6px;
    border: 0;
    background: transparent;
    color: var(--ink);
    font-weight: 700;
    font-size: var(--fs-button);
  }
  /* B5: louder and softer, one bar per step. */
  .acc {
    display: grid;
    grid-template-columns: var(--lw) repeat(var(--cols), minmax(0, 1fr));
    gap: var(--gap);
    align-items: end;
    height: 30px;
    margin-top: 3px;
  }
  .ac {
    height: 100%;
    min-width: 0;
    padding: 0;
    border: 0;
    border-radius: 3px;
    background: transparent;
    display: flex;
    align-items: flex-end;
  }
  .ac i { display: block; width: 100%; height: 4px; border-radius: 2px; background: var(--cell); transition: height var(--t-quick) var(--ease-settle); }
  .ac.note i { height: 14px; background: var(--c); }
  .ac.loud i { height: 26px; background: var(--c); box-shadow: inset 0 3px 0 var(--ink); }
  .ac.soft i { height: 7px; background: color-mix(in srgb, var(--c) 55%, var(--cell)); }
  .ac:hover i { outline: 1.5px solid var(--ink); }
  .ac:focus-visible { outline: 2px solid var(--ink); outline-offset: 1px; }
  .addrow {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 38px;
    padding: 8px 10px;
    border: 1.5px dashed var(--mute);
    border-radius: 10px;
    background: none;
    color: var(--ink);
    font-weight: 700;
    font-size: 13px;
    touch-action: manipulation;
  }
  .addrow:hover { border-color: var(--ink); }
  .addrow:focus-visible { outline: 2px solid var(--ink); outline-offset: 1px; }
  .gridwrap {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }
  .fxline {
    display: grid;
    grid-template-columns: var(--lw) repeat(var(--cols), minmax(0, 1fr));
    gap: var(--gap);
    margin-top: 3px;
  }
  .fxlab { font-family: var(--font-mono); font-size: 9px; color: var(--mute); display: flex; align-items: center; }
  .fxl {
    height: 22px;
    min-width: 0;
    padding: 0;
    border-radius: 7px;
    border: 1.5px dashed var(--edge);
    background: transparent;
    color: var(--paper);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
  }
  .fxl:hover { border-color: var(--ink); }
  .fxl.has { border: 0; background: var(--ink); }
  .fxl:global([data-panel-open]) { border: 2px solid var(--ink); }
  .fxl:focus-visible { outline: 2px solid var(--ink); outline-offset: 1px; }
  .gridwrap :global(.strip.in-sheet) { padding: 8px 0 5px; margin-top: -6px; }
  .rowx {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 8px;
    min-width: 0;
  }
  .acts {
    display: flex;
    gap: 9px;
  }
  .acts.wrap { flex-wrap: wrap; gap: 6px; }
  .sheet .acts :global(.btn) { flex: 1; padding-left: 4px; padding-right: 4px; }
  .sizes {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 16px;
  }
  .size,
  .tool {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
</style>
