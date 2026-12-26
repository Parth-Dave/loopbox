<!-- Clean bridge hub for phone and desktop: one pairing card, one target & record card,
     a congruent input monitor, and folded guides/hardware MIDI for when you need them. -->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { trackName } from '../../core/song/actions';
  import { qrSvg } from '../../core/qr';
  import { copyText } from '../../platform/files';
  import { midiStore } from '../../state/midi.svelte';
  import { songStore } from '../../state/song.svelte';
  import MidiMonitor from './MidiMonitor.svelte';

  let copied = $state(false);
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  const qrMarkup = $derived(midiStore.pairUrl ? qrSvg(midiStore.pairUrl) : '');
  onDestroy(() => clearTimeout(copyTimer));

  async function copyLink(): Promise<void> {
    if (!(await copyText(midiStore.pairUrl))) return;
    copied = true;
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => (copied = false), 1500);
  }
</script>

<div class="mp-panel" data-midi-panel>
  <!-- 1. Phone link -->
  <section class="card">
    <div class="status-row">
      <span class="dot" class:ok={midiStore.phoneStatus === 'open'} class:busy={midiStore.phoneStatus === 'pairing' || midiStore.phoneStatus === 'connecting'} aria-hidden="true"></span>
      <b class="status-title">
        {midiStore.phoneStatus === 'open' ? 'Phone connected' : midiStore.phoneStatus === 'pairing' || midiStore.phoneStatus === 'connecting' ? 'Pairing phone…' : 'Phone link'}
      </b>
      {#if midiStore.phoneStatus === 'open'}
        <span class="spacer"></span>
        <span class="tag" data-midi-connected>Connected</span>
        <button type="button" class="b" data-midi-phone-stop onclick={() => midiStore.stopPhone()}>Disconnect</button>
      {:else}
        <span class="spacer"></span>
        <button
          type="button"
          class="b primary"
          data-midi-pair
          onclick={() => void midiStore.startPhonePair()}
        >{midiStore.phoneStatus === 'pairing' || midiStore.phoneStatus === 'connecting' ? 'New code' : midiStore.pairCode ? 'New code' : 'Pair a phone'}</button>
        {#if midiStore.phoneStatus !== 'idle'}
          <button type="button" class="b ghost" data-midi-phone-stop onclick={() => midiStore.stopPhone()}>Cancel</button>
        {/if}
      {/if}
    </div>

    {#if midiStore.pairCode && midiStore.phoneStatus !== 'open'}
      <div class="pairbox">
        {#if qrMarkup}
          <div class="qrbox" data-midi-qr aria-label="QR code to open the phone controller">{@html qrMarkup}</div>
        {/if}
        <div class="pair-side">
          <span class="kicker">Room code</span>
          <div class="code" data-midi-code>{midiStore.pairCode}</div>
          <button type="button" class="b wide" data-midi-copy onclick={copyLink}>{copied ? 'Copied' : 'Copy phone link'}</button>
        </div>
      </div>
      <p class="hint">Scan the QR with your phone camera, or copy the link and send it. The phone opens and connects by itself — sound plays on this computer.</p>
      <a class="mlink" data-midi-url href={midiStore.pairUrl} target="_blank" rel="noopener">Open controller link on this computer ↗</a>
    {/if}

    {#if midiStore.statusDetail}
      <p class="detail" data-midi-detail>{midiStore.statusDetail}</p>
    {/if}

    <details class="fold">
      <summary data-midi-guide-summary>Step-by-step &amp; troubleshooting</summary>
      <ol class="guide" data-midi-guide>
        <li>Click <b>Pair a phone</b>, then <b>scan the QR code</b> with your phone's camera (or <b>Copy phone link</b> and send it).</li>
        <li>The phone opens the controller on its own. Use its top bar to <b>Play</b> or <b>Record</b> into the block shown at the top.</li>
        <li>On the phone's <b>Blocks</b> tab you can switch which block is targeted; <b>Code</b> tab applies Strudel moves to the desktop block.</li>
        <li>If direct WebRTC is blocked by a network, the link switches automatically to a secure HTTPS relay and keeps working.</li>
      </ol>
    </details>
  </section>

  <!-- 2. Target & Record (shared with phone) -->
  <section class="card">
    <div class="field-row">
      <label class="lbl" for="midi-target">Instrument</label>
      <select
        id="midi-target"
        aria-label="MIDI target instrument"
        data-midi-target
        value={midiStore.targetTrackId ?? ''}
        onchange={(e) => midiStore.setTargetTrack(e.currentTarget.value || null)}
      >
        <option value="">Follow selected block</option>
        {#each songStore.song.tracks as t (t.id)}
          <option value={t.id}>{trackName(songStore.song, t)}</option>
        {/each}
      </select>
    </div>
    <div class="target-block">
      <span class="lbl">Block</span>
      <b data-midi-target-block>{midiStore.recordingLabel}</b>
    </div>
    <div class="rec-row">
      <button
        type="button"
        class="b primary grow"
        class:recording={midiStore.recording}
        data-midi-rec
        aria-pressed={midiStore.recording}
        data-help="Opens this block's notes in Record mode and loops it so phone or MIDI keyboard notes write into it."
        onclick={() => { if (midiStore.recording) midiStore.stopRecording(); else void midiStore.startRecording(); }}
      >{midiStore.recording ? 'Stop recording' : 'Record from phone / MIDI'}</button>
      <div class="rates" role="group" aria-label="Record speed">
        <button type="button" class:sel={midiStore.preferredRecordRate !== 1} data-midi-rate="0.5" aria-pressed={midiStore.preferredRecordRate !== 1} onclick={() => midiStore.setRecordRate(0.5)}>½×</button>
        <button type="button" class:sel={midiStore.preferredRecordRate === 1} data-midi-rate="1" aria-pressed={midiStore.preferredRecordRate === 1} onclick={() => midiStore.setRecordRate(1)}>1×</button>
      </div>
    </div>
    {#if midiStore.recording}
      <p class="ok" data-midi-rec-on>Recording into {midiStore.recordingLabel} — notes land on the grid and Undo works.</p>
    {/if}
  </section>

  <!-- 3. Live input monitor (same rows as phone Play tab) -->
  <section class="card">
    <div class="lbl">Live input monitor</div>
    <MidiMonitor compact />
  </section>

  <!-- 4. Hardware MIDI keyboards folded away cleanly -->
  <details class="fold card">
    <summary><b>MIDI keyboard / hardware input</b>{midiStore.webMidiRunning ? ` (${midiStore.devices.length} device${midiStore.devices.length === 1 ? '' : 's'})` : ''}</summary>
    <div class="fold-body">
      {#if !midiStore.webMidiSupported}
        <p class="hint">Web MIDI is not available in this browser (use Chrome or Edge). Phone pairing above still works.</p>
      {/if}
      <div class="row">
        {#if !midiStore.webMidiRunning}
          <button type="button" class="b primary" data-midi-enable onclick={() => void midiStore.startWebMidi()}>Enable MIDI input</button>
        {:else}
          <button type="button" class="b" data-midi-disable onclick={() => midiStore.stopWebMidi()}>Stop listening</button>
        {/if}
      </div>
      <ul class="devs" data-midi-devices>
        {#each midiStore.devices as name (name)}
          <li>{name}</li>
        {:else}
          <li class="mute">No MIDI devices connected</li>
        {/each}
      </ul>
    </div>
  </details>
</div>

<style>
  .mp-panel { display: flex; flex-direction: column; gap: 10px; width: min(350px, calc(100vw - 44px)); max-width: 100%; box-sizing: border-box; color: var(--ink); }
  .card { display: flex; flex-direction: column; gap: 9px; padding: 11px; border: 1.5px solid var(--edge); border-radius: 12px; background: var(--card); min-width: 0; }
  details.card { padding: 0; }
  .status-row { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; min-width: 0; }
  .spacer { flex: 1 1 auto; }
  .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--mute); flex: none; }
  .dot.ok { background: var(--t-sage, #58a87c); }
  .dot.busy { background: var(--hot, #e58aa8); }
  .status-title { font: 700 13px var(--font-ui); }
  .tag { font: 700 11px var(--font-ui); padding: 2px 7px; border-radius: 999px; background: color-mix(in srgb, var(--t-sage, #58a87c) 25%, transparent); color: var(--ink); }

  .pairbox { display: grid; grid-template-columns: 140px 1fr; gap: 12px; align-items: center; }
  .qrbox { background: #ffffff; padding: 6px; border-radius: 10px; border: 1.5px solid var(--edge); line-height: 0; }
  .qrbox :global(svg) { width: 124px; height: 124px; display: block; }
  .pair-side { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .kicker { font: 700 10.5px var(--font-ui); text-transform: uppercase; letter-spacing: 0.06em; color: var(--mute); }
  .code { padding: 8px 6px; border: 1.5px dashed var(--edge); border-radius: 9px; background: var(--paper); font: 700 22px/1.1 var(--font-mono); letter-spacing: 0.12em; text-align: center; user-select: all; }
  .wide { width: 100%; }

  .lbl { font: 700 11.5px var(--font-ui); color: var(--mute); white-space: nowrap; }
  .field-row, .target-block { display: flex; align-items: center; gap: 10px; }
  .field-row .lbl, .target-block .lbl { min-width: 62px; }
  .target-block b { font: 700 12.5px var(--font-ui); color: var(--ink); }
  select { flex: 1 1 auto; min-width: 0; padding: 6px 8px; border: 1.5px solid var(--edge); border-radius: 8px; background: var(--paper); color: var(--ink); font: 500 13px var(--font-ui); }

  .rec-row { display: flex; align-items: stretch; gap: 7px; }
  .grow { flex: 1 1 auto; }
  .rates { display: flex; border: 1.5px solid var(--edge); border-radius: 8px; overflow: hidden; }
  .rates button { min-width: 36px; border: 0; background: var(--paper); color: var(--ink); font: 700 12px var(--font-ui); cursor: pointer; }
  .rates button.sel { background: var(--ink); color: var(--paper); }

  .b { font: 700 12px var(--font-ui); padding: 7px 10px; border: 1.5px solid var(--edge); border-radius: 8px; background: var(--paper); color: var(--ink); cursor: pointer; }
  .b.primary { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  .b.primary.recording { background: var(--hot, #e58aa8); color: var(--ink); border-color: var(--hot, #e58aa8); }
  .b.ghost { background: transparent; }
  .b:focus-visible, select:focus-visible { outline: 2.5px solid var(--ink); outline-offset: 2px; }

  .hint { margin: 0; font: 500 11.5px/1.4 var(--font-ui); color: var(--mute); overflow-wrap: anywhere; }
  .mlink { font: 600 11.5px var(--font-ui); color: var(--ink); text-decoration-color: var(--hot, #e58aa8); overflow-wrap: anywhere; }
  .detail { margin: 0; font: 500 11.5px/1.4 var(--font-ui); color: var(--ink); overflow-wrap: anywhere; padding: 6px 8px; border-radius: 8px; background: var(--paper); }
  .ok { margin: 0; font: 700 11.5px/1.35 var(--font-ui); color: var(--ink); }

  .fold { border: 1.5px solid var(--edge); border-radius: 10px; background: var(--card); }
  details.card.fold { border: 0; background: transparent; }
  summary { cursor: pointer; font: 600 12px var(--font-ui); color: var(--ink); padding: 8px 10px; list-style-position: inside; }
  .guide { margin: 0; padding: 0 12px 10px 28px; font-size: 12px; line-height: 1.45; color: var(--ink); display: flex; flex-direction: column; gap: 5px; }
  .fold-body { padding: 0 11px 11px; display: flex; flex-direction: column; gap: 8px; }
  .row { display: flex; gap: 8px; }
  .devs { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 3px; font: 500 12px/1.3 var(--font-ui); }
  .mute { color: var(--mute); }
</style>
