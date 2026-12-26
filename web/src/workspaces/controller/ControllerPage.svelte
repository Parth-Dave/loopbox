<!-- Phone controller: pairs with the desktop over the WebRTC link, sends MIDI notes as
     small JSON messages, and draws a live visual that matches the target instrument. -->
<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import {
    CONTROLLER_PAD_NOTES,
    isPhoneMessage,
    type ControllerSpec,
    type PhoneMessage,
  } from '../../core/midi';
  import { STRUDEL_MOVES } from '../../core/strudel';
  import { PhoneLinkClient, type LinkState } from '../../platform/midi';
  import { barHeightsFor, octaveNotesFor, visualParamsFor } from './controller-visual';

  type CtrlTab = 'play' | 'blocks' | 'code';

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const BLACK_PCS = [1, 3, 6, 8, 10];
  const OCTAVE_MIN = -2;
  const OCTAVE_MAX = 2;
  const CHORD_VELOCITY = 100;

  function readHashCode(): string {
    if (typeof location === 'undefined') return '';
    try {
      const params = new URLSearchParams(location.hash.replace(/^#/, ''));
      return (params.get('r') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    } catch {
      return '';
    }
  }

  const hashCode = readHashCode();
  const client = new PhoneLinkClient();

  let codeInput = $state(hashCode);
  let connState = $state<LinkState>('idle');
  let busy = $state(false);
  let errorText = $state('');
  let spec = $state<ControllerSpec | null>(null);
  let selectedTrackId = $state<string | null>(null);
  let chordMode = $state(false);
  let octaveShift = $state(0);
  let desktopActive = $state<number[]>([]);
  let localActive = $state<number[]>([]);
  let chordHeld = $state<number[]>([]);
  let frame = $state(0);
  let energy = $state(0);
  let recOn = $state(false);
  let recLabel = $state('');
  let playBar = $state(0);
  let desktopPlaying = $state(false);
  let tab = $state<CtrlTab>('play');

  const MOVE_GROUPS = ['Time', 'Structure & chance', 'Stereo & cycles'] as const;
  const codeMoveGroups = MOVE_GROUPS.map((g) => ({ group: g, items: STRUDEL_MOVES.filter((m) => m.group === g) }));

  const localCounts = new Map<number, number>();
  const pointers = new Map<number, { notes: number[]; chord: number | null; row?: string | number }>();
  let autoTried = false;
  let helloed = false;
  let ticker: ReturnType<typeof setInterval> | null = null;

  const statusText = $derived(
    connState === 'idle'
      ? 'Enter the code shown on desktop'
      : connState === 'connecting'
        ? 'Connecting…'
        : connState === 'open'
          ? 'Connected to desktop'
          : connState === 'pairing'
            ? 'Pairing…'
            : connState === 'error'
              ? errorText || 'Connection failed'
              : 'Disconnected — enter the code to reconnect',
  );

  const currentTrack = $derived(
    spec?.tracks.find((t) => t.id === selectedTrackId) ?? spec?.tracks[0] ?? null,
  );
  const currentKind: 'drum' | 'notes' = $derived(currentTrack?.kind ?? 'drum');
  const currentLabel = $derived(currentTrack?.label ?? (currentKind === 'drum' ? 'Drums' : 'Keys'));
  const inkName = $derived(currentTrack?.ink ?? 'cobalt');
  const chords = $derived(spec?.chords ?? []);
  const chordsAvailable = $derived(currentKind === 'notes' && chords.length > 0);
  const showChords = $derived(chordsAvailable && chordMode);
  const activeMidi = $derived([...new Set([...localActive, ...desktopActive])].sort((a, b) => a - b));
  const activeSet = $derived(new Set(activeMidi));
  const activeCount = $derived(activeMidi.length);
  const visual = $derived(
    visualParamsFor(currentKind, showChords ? 'chords' : (currentTrack?.id ?? currentLabel), inkName),
  );
  const bars = $derived(barHeightsFor(frame, activeCount, energy, visual.kind));

  const baseMidi = $derived(60 + octaveShift * 12);
  const keyboardNotes = $derived(octaveNotesFor(baseMidi, 24));
  const whiteKeys = $derived(
    keyboardNotes.filter((n) => !BLACK_PCS.includes(((n % 12) + 12) % 12)),
  );
  const blackKeys = $derived(
    keyboardNotes.filter((n) => BLACK_PCS.includes(((n % 12) + 12) % 12)),
  );
  const scalePitches = $derived(spec?.scaleNotes && spec.scaleNotes.length ? spec.scaleNotes : null);
  // Same top-to-bottom order and note labels as desktop's notes grid (gridRows is highest row on top).
  const scaleKeys = $derived((scalePitches ?? []).map((pitch, row) => ({ pitch, row })).reverse());
  const drumPads = $derived(
    spec?.drums?.length
      ? spec.drums.map((d) => ({ note: d.note, label: d.label, row: d.row as string | undefined }))
      : CONTROLLER_PAD_NOTES.map((p) => ({ ...p, row: undefined as string | undefined })),
  );
  const blockLabel = $derived(spec?.blockLabel ?? currentLabel);
  const playingNow = $derived(desktopPlaying);
  const rateVal = $derived(spec?.recordRate ?? 0.5);
  const mirrorView = $derived.by(() => {
    const m = spec?.mirror;
    if (!m || !m.rows.length) return null;
    const bars = Math.max(1, m.bars || spec?.blockBars || 1);
    const totalSteps = Math.max(1, m.stepsPerBar * bars);
    const rowH = Math.min(18, Math.max(8, 132 / m.rows.length));
    const height = m.rows.length * rowH;
    const rects: { x: number; y: number; w: number; h: number; o: number }[] = [];
    m.rows.forEach((row, ri) => {
      for (let i = 0; i < row.cells.length; i++) {
        const ch = row.cells[i];
        if (ch === 'x') rects.push({ x: (i / totalSteps) * 300, y: ri * rowH + 1.5, w: Math.max(2, 300 / totalSteps - 1), h: rowH - 3, o: 0.95 });
        else if (ch === '-') rects.push({ x: (i / totalSteps) * 300, y: ri * rowH + 4, w: 300 / totalSteps, h: Math.max(2, rowH - 8), o: 0.4 });
      }
    });
    const local = playBar - (spec?.targetBar ?? 0);
    const playX = playingNow && local >= -0.05 && local <= bars + 0.05 ? (Math.max(0, Math.min(bars, local)) / bars) * 300 : null;
    return { height, rects, playX, bars, labels: m.rows.map((r) => r.label) };
  });

  const stringPaths = $derived.by(() => {
    const e = Number.isFinite(energy) ? Math.max(0, Math.min(1, energy)) : 0;
    const live = activeCount > 0 || e > 0.01;
    return Array.from({ length: 8 }, (_, i) => {
      const y = 12 + i * 12.5;
      const wobble = Math.sin(frame * 0.42 + i * 1.27) * (0.55 + 0.45 * Math.sin(frame * 0.19 + i * 0.83));
      const amp = live ? (2.5 + e * 10) * wobble : 0;
      const controlY = (y + (Number.isFinite(amp) ? amp : 0)).toFixed(2);
      return `M0 ${y} Q150 ${controlY} 300 ${y}`;
    });
  });

  function noteName(note: number): string {
    const pc = ((note % 12) + 12) % 12;
    return `${NOTE_NAMES[pc]}${Math.floor(note / 12) - 1}`;
  }

  function send(msg: PhoneMessage): void {
    try {
      client.send(msg);
    } catch {
      /* the link closed mid-send */
    }
  }

  function sayHello(): void {
    if (helloed) return;
    helloed = true;
    send({ t: 'hello' });
  }

  function addLocal(note: number): void {
    localCounts.set(note, (localCounts.get(note) ?? 0) + 1);
    localActive = [...localCounts.keys()];
  }

  function removeLocal(note: number): void {
    const count = localCounts.get(note) ?? 0;
    if (count <= 1) localCounts.delete(note);
    else localCounts.set(note, count - 1);
    localActive = [...localCounts.keys()];
  }

  function releaseAll(): void {
    const held = [...localCounts.keys()];
    localCounts.clear();
    localActive = [];
    chordHeld = [];
    pointers.clear();
    if (connState === 'open') {
      for (const note of held) send({ t: 'noteoff', m: note });
    }
  }

  function velocityFromPosition(e: PointerEvent): number {
    const target = e.currentTarget;
    if (!target || typeof (target as HTMLElement).getBoundingClientRect !== 'function') return 0.75;
    const rect = (target as HTMLElement).getBoundingClientRect();
    const frac = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
    const clamped = Math.max(0, Math.min(1, frac));
    return 0.35 + 0.65 * clamped;
  }

  function capturePointer(e: PointerEvent): void {
    const target = e.currentTarget as Element | null;
    if (!target || typeof target.setPointerCapture !== 'function') return;
    try {
      target.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic pointer or browser without capture: leave/up still release */
    }
  }

  function pressNote(e: PointerEvent, note: number, velocity: number, row?: string | number): void {
    e.preventDefault();
    if (pointers.has(e.pointerId)) return;
    capturePointer(e);
    const v = Math.max(1, Math.min(127, Math.round(velocity * 127)));
    pointers.set(e.pointerId, row === undefined ? { notes: [note], chord: null } : { notes: [note], chord: null, row });
    addLocal(note);
    send(row === undefined ? { t: 'noteon', m: note, v } : { t: 'noteon', m: note, v, r: row });
    energy = Math.max(energy, v / 127);
    frame += 1;
  }

  function pressChord(e: PointerEvent, index: number, notes: number[]): void {
    e.preventDefault();
    if (pointers.has(e.pointerId)) return;
    capturePointer(e);
    const held = notes.slice();
    pointers.set(e.pointerId, { notes: held, chord: index });
    if (!chordHeld.includes(index)) chordHeld = [...chordHeld, index];
    for (const note of held) {
      addLocal(note);
      send({ t: 'noteon', m: note, v: CHORD_VELOCITY });
    }
    energy = Math.max(energy, CHORD_VELOCITY / 127);
    frame += 1;
  }

  function releasePointer(e: PointerEvent): void {
    const held = pointers.get(e.pointerId);
    if (!held) return;
    pointers.delete(e.pointerId);
    if (held.chord !== null) chordHeld = chordHeld.filter((i) => i !== held.chord);
    for (const note of held.notes) {
      removeLocal(note);
      send(held.row !== undefined ? { t: 'noteoff', m: note, r: held.row } : { t: 'noteoff', m: note });
    }
  }

  function selectTrack(id: string): void {
    const next = spec?.tracks.find((t) => t.id === id);
    if (!next) return;
    if (id === selectedTrackId && id === currentTrack?.id) return;
    releaseAll();
    selectedTrackId = id;
    if (next.kind === 'drum') chordMode = false;
    send({ t: 'track', id });
  }

  function toggleRecord(): void {
    releaseAll();
    // Mirror-only: phone's red Record state comes from desktop's confirmed recState.
    send({ t: 'rec', on: !recOn });
  }

  function toggleTransport(): void {
    // Mirror-only: phone reflects desktop's playing state via spec/tick.
    send({ t: 'transport', on: !playingNow });
  }

  function setRecordRate(value: 0.5 | 1): void {
    send({ t: 'rate', value });
  }

  function selectBlockChip(bar: number): void {
    const tid = currentTrack?.id ?? selectedTrackId;
    if (!tid) return;
    releaseAll();
    send({ t: 'block', trackId: tid, bar });
  }

  function applyMove(id: string): void {
    send({ t: 'move', id });
  }

  function toggleChordMode(): void {
    if (!chordsAvailable) return;
    releaseAll();
    chordMode = !chordMode;
  }

  function shiftOctave(delta: number): void {
    const next = Math.max(OCTAVE_MIN, Math.min(OCTAVE_MAX, octaveShift + delta));
    if (next === octaveShift) return;
    releaseAll();
    octaveShift = next;
  }

  async function connect(): Promise<void> {
    if (busy) return;
    const code = codeInput.trim().toUpperCase();
    codeInput = code;
    releaseAll();
    errorText = '';
    helloed = false;
    busy = true;
    connState = 'connecting';
    try {
      await client.connect(code);
      if ((connState as string) === 'error') return;
      connState = 'open';
      sayHello();
    } catch (err) {
      if (!errorText) errorText = err instanceof Error ? err.message : 'Could not connect to desktop';
      if ((connState as string) !== 'closed') connState = 'error';
      releaseAll();
    } finally {
      busy = false;
    }
  }

  client.onState = (state, detail) => {
    if (state === 'open') {
      connState = 'open';
      errorText = '';
      sayHello();
    } else if (state === 'error') {
      connState = 'error';
      recOn = false;
      desktopPlaying = false;
      errorText = detail ?? 'Could not connect to desktop';
      releaseAll();
      desktopActive = [];
    } else if (state === 'closed') {
      connState = 'closed';
      recOn = false;
      desktopPlaying = false;
      helloed = false;
      busy = false;
      releaseAll();
      desktopActive = [];
    } else if (state === 'connecting') {
      if (connState !== 'error') connState = 'connecting';
    } else if (state === 'pairing') {
      connState = 'pairing';
    } else if (state === 'idle' && !busy && connState !== 'error' && connState !== 'open') {
      connState = 'idle';
    }
  };

  client.onMessage = (raw) => {
    let msg: unknown = raw;
    if (typeof msg === 'string') {
      try {
        msg = JSON.parse(msg);
      } catch {
        return;
      }
    }
    if (!isPhoneMessage(msg)) return;
    if (msg.t === 'spec') {
      const nextSpec = msg.spec;
      const prevTrack = currentTrack;
      const prevBlockLabel = spec?.blockLabel;
      let nextSelected = selectedTrackId;
      const targetExists = !!nextSpec.targetTrackId && nextSpec.tracks.some((t) => t.id === nextSpec.targetTrackId);
      if (targetExists) nextSelected = nextSpec.targetTrackId;
      else if (!nextSelected || !nextSpec.tracks.some((t) => t.id === nextSelected)) {
        nextSelected = nextSpec.tracks[0]?.id ?? null;
      }
      const nextTrack = nextSpec.tracks.find((t) => t.id === nextSelected) ?? nextSpec.tracks[0] ?? null;
      const nextKind = nextTrack?.kind ?? 'drum';
      const nextHasChords = nextKind === 'notes' && nextSpec.chords.length > 0;
      const modeWillChange = chordMode && !nextHasChords;
      const selectionChanged =
        nextSelected !== selectedTrackId ||
        (prevTrack?.id ?? null) !== (nextTrack?.id ?? null) ||
        (prevTrack?.kind ?? null) !== (nextTrack?.kind ?? null);
      if (selectionChanged || modeWillChange || (prevBlockLabel !== undefined && prevBlockLabel !== nextSpec.blockLabel)) releaseAll();
      spec = nextSpec;
      selectedTrackId = nextSelected;
      if (nextSpec.playing !== undefined) desktopPlaying = nextSpec.playing;
      if (nextKind === 'drum' || modeWillChange) chordMode = false;
    } else if (msg.t === 'active') {
      desktopActive = msg.notes.slice();
    } else if (msg.t === 'recState') {
      recOn = msg.on;
      recLabel = msg.label ?? '';
    } else if (msg.t === 'tick') {
      playBar = msg.bar;
      desktopPlaying = msg.playing;
    }
  };

  function tick(): void {
    frame += 1;
    if (activeCount > 0) {
      energy = Math.max(energy * 0.955, 0.35);
    } else {
      const next = energy * 0.85;
      energy = next < 0.005 ? 0 : next;
    }
  }

  onMount(() => {
    ticker = setInterval(tick, 50);
    const releaseOnBlur = (): void => releaseAll();
    const releaseOnHide = (): void => {
      if (document.visibilityState === 'hidden') releaseAll();
    };
    window.addEventListener('blur', releaseOnBlur);
    document.addEventListener('visibilitychange', releaseOnHide);
    if (!autoTried && codeInput.length === 6) {
      autoTried = true;
      void connect();
    }
    return () => {
      if (ticker !== null) {
        clearInterval(ticker);
        ticker = null;
      }
      window.removeEventListener('blur', releaseOnBlur);
      document.removeEventListener('visibilitychange', releaseOnHide);
    };
  });

  onDestroy(() => {
    releaseAll();
    if (recOn) send({ t: 'rec', on: false });
    client.onMessage = null;
    client.onState = null;
    client.close();
  });
</script>

<div class="ctrl" data-controller-page style={`--ink-track: var(--t-${inkName}, var(--t-cobalt));`}>
  <header class="top">
    <b class="brand">Loopbox</b>
    <span class="status" data-ctrl-status>
      <span class="conn-dot" class:ok={connState === 'open'} aria-hidden="true"></span>{connState === 'open' ? 'Connected' : statusText}
    </span>
  </header>

  {#if connState !== 'open'}
    <section class="pair card" data-ctrl-pair>
      <h2>Connect to desktop</h2>
      <p class="steps">On desktop open <b>More → MIDI &amp; phone → Pair a phone</b> and scan its QR code — or type the 6-letter code below. The phone connects by itself.</p>
      <div class="pair-row">
        <input
          data-ctrl-code
          aria-label="6-character room code"
          maxlength="6"
          placeholder="CODE"
          value={codeInput}
          oninput={(e) => (codeInput = e.currentTarget.value.toUpperCase())}
          onkeydown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void connect();
            }
          }}
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
        />
        <button type="button" class="cbtn" data-ctrl-connect onclick={() => void connect()} disabled={busy}>
          {busy ? 'Connecting…' : 'Connect'}
        </button>
      </div>
      {#if errorText}
        <p class="err" data-ctrl-error>{errorText}</p>
      {/if}
    </section>
  {:else}
    <div class="cab" data-ctrl-board>
      <!-- One persistent transport bar on every tab, mirrored from desktop. -->
      <section class="dock" aria-label="Desktop target and transport">
        <div class="dock-top" data-ctrl-block>
          <span class="dot" class:rec={recOn} aria-hidden="true"></span>
          <b class="dock-name">{blockLabel}</b>
          {#if spec?.bpm}<span class="btag" data-ctrl-bpm>{Math.round(spec.bpm)}</span>{/if}
        </div>
        <div class="dock-btns">
          <button type="button" class="play-btn" class:on={playingNow} data-ctrl-transport aria-pressed={playingNow} onclick={toggleTransport}>
            {playingNow ? 'Stop song' : 'Play'}
          </button>
          <button type="button" class="rec-btn" class:on={recOn} data-ctrl-rec aria-pressed={recOn} onclick={toggleRecord}>
            <span class="rdot" aria-hidden="true"></span>{recOn ? 'Stop rec' : 'Record'}
          </button>
        </div>
      </section>

      <div class="tabs" role="tablist" aria-label="Controller mode">
        <button type="button" role="tab" class:sel={tab === 'play'} aria-selected={tab === 'play'} data-ctrl-tab="play" onclick={() => { releaseAll(); tab = 'play'; }}>Play</button>
        <button type="button" role="tab" class:sel={tab === 'blocks'} aria-selected={tab === 'blocks'} data-ctrl-tab="blocks" onclick={() => { releaseAll(); tab = 'blocks'; }}>Blocks</button>
        <button type="button" role="tab" class:sel={tab === 'code'} aria-selected={tab === 'code'} data-ctrl-tab="code" onclick={() => { releaseAll(); tab = 'code'; }}>Code</button>
      </div>

      {#if spec?.tracks?.length}
        <div class="tracks" data-ctrl-tracks role="group" aria-label="Instrument">
          {#each spec.tracks as t (t.id)}
            <button
              type="button"
              class:sel={t.id === (currentTrack?.id ?? selectedTrackId)}
              data-ctrl-track={t.id}
              style={`--c: var(--t-${t.ink}, var(--t-cobalt));`}
              onclick={() => selectTrack(t.id)}
            >{t.label}</button>
          {/each}
        </div>
      {:else}
        <p class="hint" data-ctrl-no-spec>Choose an instrument on desktop</p>
      {/if}

      {#if tab === 'play'}
        <div class="pane play-pane" role="tabpanel">
          {#if chordsAvailable || currentKind === 'notes'}
            <div class="modes">
              {#if chordsAvailable}
                <button type="button" class="mode-btn" data-chord-mode aria-pressed={showChords} onclick={toggleChordMode}>
                  {showChords ? 'Show keys' : 'Show chords'}
                </button>
              {/if}
              {#if currentKind === 'notes' && !showChords}
                {#if scaleKeys.length > 0}
                  <span class="scap">{scaleKeys.length} scale rows</span>
                {:else}
                  <div class="oct">
                    <button type="button" data-ctrl-oct-down aria-label="Octave down" onclick={() => shiftOctave(-1)} disabled={octaveShift <= OCTAVE_MIN}>−</button>
                    <span class="oct-lbl">{octaveShift > 0 ? '+' : ''}{octaveShift}</span>
                    <button type="button" data-ctrl-oct-up aria-label="Octave up" onclick={() => shiftOctave(1)} disabled={octaveShift >= OCTAVE_MAX}>+</button>
                  </div>
                {/if}
              {/if}
            </div>
          {/if}

          <section class="vis" data-ctrl-vis data-vis-kind={visual.kind} aria-label="Live instrument visualisation">
            {#if visual.kind === 'drums'}
              <div class="rings" data-vis-drums>
                {#each drumPads as p (p.note)}
                  <span class="ring" class:on={activeSet.has(p.note)} data-vis-ring={p.note}></span>
                {/each}
              </div>
            {:else if visual.kind === 'strings'}
              <svg class="strings" data-vis-strings viewBox="0 0 300 60" preserveAspectRatio="none" role="img" aria-label="Strings visualiser">
                {#each stringPaths as d, i}
                  <path class="string" class:on={activeCount > 0} data-vis-string={i} d={d} vector-effect="non-scaling-stroke" />
                {/each}
              </svg>
            {:else}
              <div class="bars" class:lit={activeCount > 0} data-vis-bars aria-hidden="true">
                {#each bars as h, i}
                  <span class="bar" data-vis-bar={i} style:height={`${Math.round(h * 100)}%`}></span>
                {/each}
              </div>
            {/if}
          </section>

          {#if currentKind === 'drum'}
            <div class="pads" data-ctrl-pads>
              {#each drumPads as p (p.note)}
                <button
                  type="button"
                  class="dpad"
                  class:lit={activeSet.has(p.note)}
                  data-pad-midi={p.note}
                  data-pad-row={p.row}
                  onpointerdown={(e) => pressNote(e, p.note, velocityFromPosition(e), p.row)}
                  onpointerup={releasePointer}
                  onpointercancel={releasePointer}
                  onpointerleave={releasePointer}
                  onlostpointercapture={releasePointer}
                  oncontextmenu={(e) => e.preventDefault()}
                >{p.label}</button>
              {/each}
            </div>
          {:else if showChords}
            <div class="chords" data-ctrl-chords>
              {#each chords as ch, i (i)}
                <button
                  type="button"
                  class="chord"
                  class:down={chordHeld.includes(i)}
                  data-chord={i}
                  onpointerdown={(e) => pressChord(e, i, ch.notes)}
                  onpointerup={releasePointer}
                  onpointercancel={releasePointer}
                  onpointerleave={releasePointer}
                  onlostpointercapture={releasePointer}
                  oncontextmenu={(e) => e.preventDefault()}
                >{ch.label}</button>
              {/each}
            </div>
          {:else if scaleKeys.length > 0}
            <div class="scalepad" data-ctrl-keys data-scale-keys>
              {#each scaleKeys as k (k.row)}
                <button
                  type="button"
                  class="scalekey"
                  class:down={activeSet.has(k.pitch)}
                  data-key-midi={k.pitch}
                  data-key-row={k.row}
                  onpointerdown={(e) => pressNote(e, k.pitch, velocityFromPosition(e), k.row)}
                  onpointerup={releasePointer}
                  onpointercancel={releasePointer}
                  onpointerleave={releasePointer}
                  onlostpointercapture={releasePointer}
                  oncontextmenu={(e) => e.preventDefault()}
                ><b>{noteName(k.pitch)}</b><small>{noteName(k.pitch)}{Math.floor(k.pitch / 12) - 1}</small></button>
              {/each}
            </div>
          {:else}
            <div class="fallback-pads" data-ctrl-keys>
              {#each keyboardNotes as note (note)}
                <button
                  type="button"
                  class="fpad"
                  class:down={activeSet.has(note)}
                  data-key-midi={note}
                  onpointerdown={(e) => pressNote(e, note, velocityFromPosition(e))}
                  onpointerup={releasePointer}
                  onpointercancel={releasePointer}
                  onpointerleave={releasePointer}
                  onlostpointercapture={releasePointer}
                  oncontextmenu={(e) => e.preventDefault()}
                >{noteName(note)}</button>
              {/each}
            </div>
          {/if}
          <p class="chint" data-ctrl-rechint>{recOn ? `Recording into ${recLabel || blockLabel}` : `Playing ${currentLabel}${spec?.keyLabel ? ' · ' + spec.keyLabel : ''}`}</p>
        </div>

      {:else if tab === 'blocks'}
        <div class="pane b-card" role="tabpanel">
          <div class="b-head"><b>Block on desktop</b><span class="b-meta">{spec?.blockBars ? spec.blockBars + (spec.blockBars === 1 ? ' bar' : ' bars') : ''}{spec?.keyLabel ? ' · ' + spec.keyLabel : ''}</span></div>
          {#if mirrorView}
            <svg class="mirror" data-ctrl-mirror viewBox={`0 0 300 ${mirrorView.height}`} preserveAspectRatio="none" role="img" aria-label="Desktop block notes">
              {#each mirrorView.rects as r, i (i)}
                <rect x={r.x.toFixed(2)} y={r.y.toFixed(2)} width={r.w.toFixed(2)} height={r.h.toFixed(2)} rx="1.5" opacity={r.o} fill="var(--ink-track)" />
              {/each}
              {#if mirrorView.playX !== null}
                <rect x={(mirrorView.playX - 1.5).toFixed(2)} y="0" width="3" height={mirrorView.height} class="playline" data-ctrl-playhead />
              {/if}
            </svg>
          {/if}

          <p class="b-sub">Target block on desktop</p>
          {#if spec?.trackBlocks && spec.trackBlocks.length > 0}
            <div class="blockgrid">
              {#each spec.trackBlocks as b (b.bar)}
                <button
                  type="button"
                  class="bchip"
                  class:sel={b.bar === spec.targetBar}
                  data-ctrl-blockchip={b.bar}
                  onclick={() => selectBlockChip(b.bar)}
                >Bar {b.bar + 1}{b.bars > 1 ? `–${b.bar + b.bars}` : ''}</button>
              {/each}
            </div>
          {:else}
            <p class="hint">Click a block on desktop to target it.</p>
          {/if}

          <div class="speed-row">
            <span class="b-lbl">Record speed</span>
            <div class="rates" role="group" aria-label="Recording speed">
              <button type="button" class:sel={rateVal !== 1} data-ctrl-rate="0.5" aria-pressed={rateVal !== 1} onclick={() => setRecordRate(0.5)}>½×</button>
              <button type="button" class:sel={rateVal === 1} data-ctrl-rate="1" aria-pressed={rateVal === 1} onclick={() => setRecordRate(1)}>1×</button>
            </div>
          </div>
          <p class="b-note">Clicking a block on desktop updates this phone; tapping a bar above also moves desktop's selection. Record and speed stay in sync.</p>
        </div>

      {:else}
        <div class="pane c-card" role="tabpanel">
          <div class="b-head"><b>Strudel pattern</b><span class="b-meta">on {blockLabel}</span></div>
          <pre class="c-code" data-ctrl-mini>{spec?.blockMini || 'silence'}</pre>
          <p class="c-legend">~ rest · *n repeat · &lt;a b&gt; cycle turns · @n hold · [..] group · (3,8) euclid</p>
          {#each codeMoveGroups as g (g.group)}
            <p class="c-group">{g.group}</p>
            <div class="mgrid">
              {#each g.items as m (m.id)}
                <button type="button" class="mbtn" data-ctrl-move={m.id} title={m.hint} aria-label={`Apply ${m.hint}`} onclick={() => applyMove(m.id)}>
                  <b>{m.label}</b><small>{m.strudel}</small>
                </button>
              {/each}
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .ctrl {
    --ink-track: var(--t-cobalt, #6278d6);
    min-height: 100dvh;
    max-width: 100%;
    box-sizing: border-box;
    padding: 10px 12px calc(12px + env(safe-area-inset-bottom, 0px));
    background: var(--paper, #eeece6);
    color: var(--ink, #2c3352);
    font-family: var(--font-ui, system-ui, -apple-system, 'Segoe UI', sans-serif);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .ctrl *, .ctrl *::before, .ctrl *::after { box-sizing: border-box; }
  button { touch-action: manipulation; cursor: pointer; }
  button:disabled { opacity: 0.45; cursor: default; }

  .top { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
  .brand { font: 700 17px var(--font-slab, system-ui, sans-serif); letter-spacing: 0.02em; }
  .status { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 600; color: var(--mute, #62677d); overflow-wrap: anywhere; text-align: right; }
  .conn-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--mute); display: inline-block; }
  .conn-dot.ok { background: var(--t-sage, #58a87c); }

  .card { background: var(--card, #f8f7f3); border: 1.5px solid var(--edge, #cfccc2); border-radius: 14px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
  .pair h2 { margin: 0; font-size: 16px; }
  .pair p { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--mute, #62677d); }
  .pair-row { display: flex; gap: 8px; }
  .pair input { flex: 1 1 auto; min-width: 0; padding: 10px 12px; border: 1.5px solid var(--edge, #cfccc2); border-radius: 10px; background: var(--paper, #eeece6); color: var(--ink); font: 700 20px ui-monospace, monospace; letter-spacing: 0.14em; text-transform: uppercase; }
  .cbtn { flex: none; padding: 10px 16px; border: 1.5px solid var(--ink); border-radius: 10px; background: var(--ink); color: var(--paper); font: 700 14px var(--font-ui, sans-serif); }
  .err { padding: 8px 10px; border-radius: 8px; background: color-mix(in srgb, var(--hot, #e58aa8) 22%, transparent); color: var(--ink) !important; }

  .cab { display: flex; flex-direction: column; gap: 9px; min-width: 0; }
  .dock { display: flex; flex-direction: column; gap: 7px; padding: 9px 10px; border: 1.5px solid var(--edge); border-radius: 12px; background: var(--card); }
  .dock-top { display: flex; align-items: center; gap: 7px; min-width: 0; }
  .dock-top .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--ink-track); flex: none; }
  .dock-top .dot.rec { background: var(--rose, #e58aa8); box-shadow: 0 0 0 3px color-mix(in srgb, var(--rose, #e58aa8) 30%, transparent); }
  .dock-name { flex: 1 1 auto; min-width: 0; font: 700 13.5px var(--font-ui, system-ui, sans-serif); color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .btag { font: 700 11px ui-monospace, monospace; color: var(--mute); flex: none; }
  .dock-btns { display: grid; grid-template-columns: 1fr 1.15fr; gap: 8px; }
  .play-btn { min-height: 42px; border: 2px solid var(--ink); border-radius: 10px; background: var(--paper); color: var(--ink); font: 700 14px var(--font-ui, sans-serif); }
  .play-btn.on { background: var(--t-sage, #8fc7b5); }
  .rec-btn { display: flex; align-items: center; justify-content: center; gap: 7px; min-height: 42px; border: 2px solid var(--ink); border-radius: 10px; background: var(--ink); color: var(--paper); font: 700 14px var(--font-ui, sans-serif); }
  .rec-btn .rdot { width: 10px; height: 10px; border-radius: 50%; background: var(--rose, #e58aa8); }
  .rec-btn.on { background: var(--rose, #e58aa8); color: var(--ink); border-color: var(--rose, #e58aa8); }
  .rec-btn.on .rdot { background: var(--ink); }

  .tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 3px; border: 1.5px solid var(--edge); border-radius: 11px; background: var(--card); }
  .tabs button { min-height: 34px; border: 0; border-radius: 8px; background: transparent; color: var(--ink); font: 700 13px var(--font-ui, system-ui, sans-serif); }
  .tabs button.sel { background: var(--ink); color: var(--paper); }

  .tracks { display: flex; flex-wrap: nowrap; gap: 6px; overflow-x: auto; scrollbar-width: none; min-width: 0; }
  .tracks button { flex: none; white-space: nowrap; min-height: 32px; padding: 5px 11px; border: 1.5px solid var(--edge); border-radius: 999px; background: var(--card); color: var(--ink); font: 600 12px var(--font-ui, system-ui, sans-serif); }
  .tracks button.sel { background: color-mix(in srgb, var(--c, var(--ink-track)) 25%, var(--card)); border-color: var(--c, var(--ink-track)); font-weight: 700; }

  .pane { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .modes { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 28px; }
  .mode-btn { min-height: 30px; padding: 4px 11px; border: 1.5px solid var(--ink); border-radius: 999px; background: var(--card); color: var(--ink); font: 700 12px var(--font-ui, sans-serif); }
  .scap { margin-left: auto; font-size: 11px; font-weight: 600; color: var(--mute); }
  .oct { margin-left: auto; display: flex; align-items: center; gap: 6px; }
  .oct button { width: 28px; height: 28px; border: 1.5px solid var(--edge); border-radius: 8px; background: var(--card); color: var(--ink); font-weight: 700; }
  .oct-lbl { font: 700 11px ui-monospace, monospace; color: var(--mute); }

  .vis { padding: 6px 8px; border: 1.5px solid var(--edge); border-radius: 11px; background: var(--card); display: flex; align-items: center; justify-content: center; min-height: 44px; }
  .rings { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; justify-items: center; width: 100%; }
  .ring { width: 18px; height: 18px; border-radius: 50%; border: 2px solid color-mix(in srgb, var(--ink-track) 50%, transparent); background: color-mix(in srgb, var(--ink-track) 12%, transparent); transition: transform var(--t-press), background var(--t-press); }
  .ring.on { background: var(--ink-track); transform: scale(1.2); }
  .strings { display: block; width: 100%; height: 34px; }
  .string { fill: none; stroke: var(--ink-track); stroke-width: 1.8; opacity: 0.3; transition: opacity var(--t-press); }
  .string.on { opacity: 0.95; }
  .bars { display: flex; align-items: flex-end; gap: 3px; width: 100%; height: 34px; }
  .bar { flex: 1 1 auto; min-height: 3px; border-radius: 2px; background: color-mix(in srgb, var(--ink-track) 40%, transparent); transition: height var(--t-press); }
  .bars.lit .bar { background: var(--ink-track); }

  .pads { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .dpad { min-height: 72px; padding: 6px 4px; border: 2px solid color-mix(in srgb, var(--ink) 30%, transparent); border-radius: 12px; background: var(--card); color: var(--ink); font: 700 12px/1.2 var(--font-ui, system-ui, sans-serif); touch-action: none; user-select: none; -webkit-user-select: none; transition: transform var(--t-press), background var(--t-press); }
  .dpad.lit { background: var(--ink-track); color: var(--ink); transform: scale(0.96); }
  .chords { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .chord { min-height: 68px; padding: 6px 4px; border: 2px solid var(--ink); border-radius: 12px; background: var(--card); color: var(--ink); font: 700 15px var(--font-ui, sans-serif); touch-action: none; user-select: none; }
  .chord.down { background: var(--ink-track); }
  .scalepad { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .scalekey { min-height: 80px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; border: 2px solid color-mix(in srgb, var(--ink) 30%, transparent); border-radius: 13px; background: var(--card); color: var(--ink); touch-action: none; user-select: none; -webkit-user-select: none; transition: transform var(--t-press), background var(--t-press); }
  .scalekey b { font: 700 22px var(--font-ui, system-ui, sans-serif); }
  .scalekey small { font: 600 11px var(--font-ui, sans-serif); color: var(--mute); }
  .scalekey.down { background: var(--ink-track); transform: scale(0.96); }
  .scalekey.down small { color: var(--ink); }
  .fallback-pads { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 5px; }
  .fpad { min-height: 54px; border: 1.5px solid var(--edge); border-radius: 8px; background: var(--card); color: var(--ink); font: 700 11px var(--font-ui, sans-serif); touch-action: none; }
  .fpad.down { background: var(--ink-track); }
  .chint { margin: 0; font-size: 11.5px; font-weight: 600; color: var(--mute); text-align: center; }

  .b-card, .c-card { padding: 12px; border: 1.5px solid var(--edge); border-radius: 13px; background: var(--card); }
  .b-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 10px; font-size: 13px; }
  .b-meta { font-size: 11px; font-weight: 600; color: var(--mute); overflow-wrap: anywhere; }
  .mirror { display: block; width: 100%; background: var(--paper); border: 1px solid var(--edge); border-radius: 9px; }
  .playline { fill: var(--hot, #e58aa8); }
  .b-sub, .b-lbl { margin: 0; font-size: 11.5px; font-weight: 700; color: var(--mute); }
  .blockgrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .bchip { min-height: 38px; padding: 6px 8px; border: 1.5px solid var(--edge); border-radius: 9px; background: var(--paper); color: var(--ink); font: 700 12px var(--font-ui, sans-serif); }
  .bchip.sel { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  .speed-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 4px; }
  .rates { display: flex; border: 1.5px solid var(--edge); border-radius: 9px; overflow: hidden; }
  .rates button { min-width: 46px; min-height: 34px; border: 0; background: var(--paper); color: var(--ink); font: 700 13px var(--font-ui, sans-serif); }
  .rates button.sel { background: var(--ink); color: var(--paper); }
  .b-note, .hint { margin: 0; font-size: 11.5px; line-height: 1.45; color: var(--mute); }

  .c-code { margin: 0; padding: 9px 10px; border-radius: 9px; background: var(--paper); color: var(--ink); font: 500 11.5px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 120px; overflow-y: auto; }
  .c-legend { margin: 0; font-size: 10.5px; line-height: 1.4; color: var(--mute); }
  .c-group { margin: 4px 0 -4px; font-size: 11px; font-weight: 700; color: var(--ink); }
  .mgrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .mbtn { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 2px; min-height: 48px; padding: 6px 8px; border: 1.5px solid var(--ink); border-radius: 9px; background: var(--paper); color: var(--ink); text-align: left; transition: transform var(--t-press), background var(--t-press); }
  .mbtn b { font: 700 11.5px var(--font-ui, sans-serif); }
  .mbtn small { font: 500 9.5px/1.2 ui-monospace, monospace; color: var(--mute); overflow-wrap: anywhere; }
  .mbtn:active { background: var(--ink); color: var(--paper); }
  .mbtn:active small { color: var(--paper); }
</style>
