/* MIDI input for the Studio: computer MIDI keyboards (Web MIDI) and a phone controller
   (WebRTC DataChannel), both played through the open song's Session preview voices.
   Lives in Svelte screen state so panels and the monitor can follow devices, pairing,
   held notes and sustain without touching browser MIDI APIs directly. */
import { tick, untrack } from 'svelte';
import { instrument } from '../core/audio/instruments';
import { shownRows, trackName } from '../core/song/actions';
import type { Track } from '../core/song/types';
import { KEYS, ROWS, SCALES, chordAt, rowNotes } from '../core/theory';
import { writeBlock, applyPatternMove, getStrudelMove } from '../core/strudel';
import {
  CANONICAL_DRUM_NOTE,
  blockMiniLine,
  blockMirrorFor,
  chordPads,
  controllerDrumPads,
  drumRowForMidi,
  isPhoneMessage,
  midiNoteLabel,
  parseMidi,
  type ControllerSpec,
  type MidiEvent,
} from '../core/midi';
import { checkCode } from '../platform/strudel/code';
import { PhoneLinkHost, WebMidiInput, type LinkState } from '../platform/midi';
import { songStore } from './song.svelte';
import { ui } from './ui.svelte';
import { playback } from './playback.svelte';
import { cmd, slotAt } from './commands';
import { noteKeys } from './note-keys.svelte';

type Source = 'midi' | 'phone';

interface HeldVoice {
  note: number;
  velocity: number;
  release: () => void;
}

export class MidiStore {
  webMidiSupported = $state(typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator);
  webMidiRunning = $state(false);
  devices = $state<string[]>([]);
  targetTrackId = $state<string | null>(null);
  /** Bar index of the block on the target track that phone keys/Record act on (synced with ui.selected). */
  targetBar = $state<number | null>(null);
  preferredRecordRate = $state(0.5);
  phoneStatus = $state<LinkState>('idle');
  pairCode = $state('');
  pairUrl = $state('');
  statusDetail = $state('');
  /** Notes currently sounding on the desktop monitor: MIDI note number -> velocity 0..1. */
  activeNotes = $state<Record<number, number>>({});
  lastNoteLabel = $state('');
  sustain = $state(false);
  sourceLabel = $state('');

  /** True when desktop's loop recorder is armed (reads the notes editor's own state). */
  get recording(): boolean {
    return noteKeys.bridge?.isRecording ?? false;
  }

  /** Label like "Drums · bar 1" for what the recorder writes into. */
  get recordingLabel(): string {
    const t = this.targetTrack;
    if (!t) return 'No instrument';
    const bar = this.recordBarOf(t.id);
    return `${trackName(songStore.song, t)} · bar ${bar + 1}`;
  }

  private wm?: WebMidiInput;
  private host?: PhoneLinkHost;
  /** Voices whose key is still physically down, by `${source}:${note}`. */
  private held = new Map<string, HeldVoice>();
  /** Voices released while the sustain pedal was down; they sound until the pedal lifts. */
  private pedal = new Map<string, HeldVoice>();
  /** Which input(s) currently hold the sustain pedal down. */
  private sustainOwners = new Set<Source>();
  private startingWebMidi = false;
  private startingPhone = false;
  private webMidiGen = 0;
  private phoneGen = 0;
  private specTimer: ReturnType<typeof setTimeout> | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private lastTickStep = -1;
  private lastTickPlaying = false;

  constructor() {
    songStore.session.onChange(() => {
      if (this.phoneStatus === 'open') this.scheduleSpec();
    });
    noteKeys.onBridgeChange = () => {
      if (noteKeys.bridge) this.preferredRecordRate = noteKeys.bridge.recordRate;
      if (this.phoneStatus === 'open') {
        this.sendSpec();
        this.sendRecState();
      }
    };
    if (typeof window !== 'undefined') {
      this.tickTimer = setInterval(() => this.tickPhone(), 110);
    }
    // Keep the phone pointed at the block the player selected on desktop (and back).
    if (typeof window !== 'undefined') {
      $effect.root(() => {
        let seen = ui.selected ? `${ui.selected.trackId}:${ui.selected.bar}` : '';
        $effect(() => {
          const sel = ui.selected;
          const key = sel ? `${sel.trackId}:${sel.bar}` : '';
          if (key === seen) return;
          seen = key;
          if (!sel) return;
          untrack(() => {
            const changed = this.targetTrackId !== sel.trackId || this.targetBar !== sel.bar;
            this.targetTrackId = sel.trackId;
            this.targetBar = sel.bar;
            if (changed && this.recording) this.stopRecording(false);
            if (this.phoneStatus === 'open') this.sendSpec();
          });
        });
      });
    }
  }

  private scheduleSpec(): void {
    if (this.specTimer !== null) clearTimeout(this.specTimer);
    this.specTimer = setTimeout(() => {
      this.specTimer = null;
      if (this.phoneStatus === 'open') this.sendSpec();
    }, 120);
  }

  /** The track MIDI plays: the chosen target, else the selected track, else the first. */
  get targetTrack() {
    const tracks = songStore.song.tracks;
    const id = this.targetTrackId;
    if (id) {
      const picked = tracks.find((t) => t.id === id);
      if (picked) return picked;
    }
    const selected = ui.selected?.trackId;
    if (selected) {
      const picked = tracks.find((t) => t.id === selected);
      if (picked) return picked;
    }
    return tracks[0];
  }

  get activeTrackLabel(): string {
    const track = this.targetTrack;
    return track ? trackName(songStore.song, track) : 'No instrument';
  }

  get phoneConnected(): boolean {
    return this.phoneStatus === 'open';
  }

  async startWebMidi(): Promise<boolean> {
    if (this.webMidiRunning) return true;
    if (this.startingWebMidi) return false;
    const gen = ++this.webMidiGen;
    this.startingWebMidi = true;
    // Must happen synchronously inside the click gesture so the browser lets sound start.
    void songStore.session.unlock();
    try {
      this.wm?.stop();
      const wm = new WebMidiInput();
      this.wm = wm;
      const names = await wm.start(
        (bytes, source) => {
          if (gen !== this.webMidiGen) return;
          const event = parseMidi(bytes);
          if (event) this.handleEvent(event, 'midi', source || 'MIDI');
        },
        (names) => {
          if (gen === this.webMidiGen) this.devices = names;
        },
      );
      if (gen !== this.webMidiGen) {
        wm.stop();
        return false;
      }
      this.devices = names ?? wm.devices();
      this.webMidiSupported = true;
      this.webMidiRunning = true;
      this.statusDetail = '';
      return true;
    } catch (err) {
      if (gen !== this.webMidiGen) return false;
      const message = err instanceof Error ? err.message : 'Could not start MIDI input.';
      if (/not supported|unsupported|requestmidiaccess/i.test(message)) this.webMidiSupported = false;
      this.statusDetail = message;
      this.webMidiRunning = false;
      this.devices = [];
      try {
        this.wm?.stop();
      } catch {
        /* already gone */
      }
      this.wm = undefined;
      return false;
    } finally {
      if (gen === this.webMidiGen) this.startingWebMidi = false;
    }
  }

  stopWebMidi(): void {
    this.webMidiGen++;
    this.startingWebMidi = false;
    this.releaseSource('midi');
    const wm = this.wm;
    this.wm = undefined;
    try {
      wm?.stop();
    } catch {
      /* already gone */
    }
    this.webMidiRunning = false;
    this.devices = [];
  }

  setTargetTrack(id: string | null): void {
    this.targetTrackId = id;
    if (id) this.targetBar = this.barForTrack(id);
    this.sendSpec();
  }

  setRecordRate(rate: number): void {
    const next = rate === 1 ? 1 : 0.5;
    this.preferredRecordRate = next;
    noteKeys.bridge?.setRecordRate(next);
    this.sendSpec();
    this.sendRecState();
  }

  async startPhonePair(): Promise<boolean> {
    if (this.startingPhone) return false;
    const gen = ++this.phoneGen;
    this.startingPhone = true;
    let host: PhoneLinkHost | null = null;
    try {
      this.closeHost();
      if (ui.selected) {
        this.targetTrackId = ui.selected.trackId;
        this.targetBar = ui.selected.bar;
      } else if (this.targetTrack) {
        this.targetBar = this.barForTrack(this.targetTrack.id);
      }
      this.pairCode = '';
      this.pairUrl = '';
      this.statusDetail = '';
      this.phoneStatus = 'pairing';
      // Must happen synchronously inside the click gesture; incoming phone notes rely on it.
      void songStore.session.unlock();
      host = new PhoneLinkHost();
      this.host = host;
      host.onMessage = (msg) => {
        if (this.host !== host) return;
        this.handlePhoneMessage(msg);
      };
      host.onState = (state, detail) => {
        if (this.host !== host) return;
        this.onPhoneState(host!, state, detail);
      };
      const { code, url } = await host.start();
      if (gen !== this.phoneGen || this.host !== host) {
        this.detachAndClose(host);
        return false;
      }
      this.pairCode = code;
      this.pairUrl = url;
      if ((this.phoneStatus as LinkState) !== 'open' && (this.phoneStatus as LinkState) !== 'error') {
        this.phoneStatus = 'pairing';
        this.statusDetail = 'Open the link on a phone, or type the 6-character code.';
      }
      return true;
    } catch (err) {
      if (gen === this.phoneGen) {
        const message = err instanceof Error ? err.message : 'Could not start pairing';
        this.phoneStatus = 'error';
        this.statusDetail = message;
        if (host && this.host === host) {
          this.host = undefined;
          this.detachAndClose(host);
        }
      }
      return false;
    } finally {
      if (gen === this.phoneGen) this.startingPhone = false;
    }
  }

  stopPhone(): void {
    this.phoneGen++;
    this.startingPhone = false;
    if (this.recording) this.stopRecording(false);
    this.releaseSource('phone');
    this.closeHost();
    this.phoneStatus = 'idle';
    this.pairCode = '';
    this.pairUrl = '';
    this.statusDetail = '';
  }

  dispose(): void {
    if (this.tickTimer !== null) clearInterval(this.tickTimer);
    this.tickTimer = null;
    if (this.specTimer !== null) clearTimeout(this.specTimer);
    this.specTimer = null;
    this.stopRecording(false);
    this.stopWebMidi();
    this.stopPhone();
  }

  /* ---------- loop recording from MIDI / phone ---------- */

  private barForTrack(trackId: string): number {
    const song = songStore.song;
    const track = song.tracks.find((t) => t.id === trackId);
    if (!track) return 0;
    const want = this.targetBar ?? (ui.selected?.trackId === trackId ? ui.selected.bar : 0);
    const bar = Math.max(0, Math.min(song.length - 1, want));
    const hit = slotAt(song, trackId, bar);
    if (hit?.block) return hit.block.start;
    if (track.blocks[0]) return track.blocks[0].start;
    return bar;
  }

  private recordBarOf(trackId: string): number {
    return this.barForTrack(trackId);
  }

  /** Exact visible row for a pad/key press. Phone sends `hint` (row index or drum row id) so there is no guessing. */
  private rowForNote(track: Track, midi: number, hint?: string | number): string | number {
    const def = instrument(track.type);
    if (def.kind === 'drum') {
      const visible = shownRows(def, track);
      if (typeof hint === 'string' && visible.some((r) => r.id === hint)) return hint;
      const canonical = visible.find((r) => CANONICAL_DRUM_NOTE[r.id] === midi);
      if (canonical) return canonical.id;
      const mapped = drumRowForMidi(midi);
      if (visible.some((r) => r.id === mapped)) return mapped;
      return visible[0]?.id ?? 'kick';
    }
    const notes = rowNotes(def.base, songStore.song.key, songStore.song.scale, ROWS);
    if (!notes.length) return 0;
    if (typeof hint === 'number' && Number.isInteger(hint)) return Math.max(0, Math.min(notes.length - 1, hint));
    const exact = notes.indexOf(midi);
    if (exact >= 0) return exact;
    // Fold pitches from higher/lower octaves into the block's 8-row octave before snapping.
    let m = midi;
    while (m > notes[notes.length - 1]!) m -= 12;
    while (m < notes[0]!) m += 12;
    let best = 0;
    for (let i = 1; i < notes.length; i++) if (Math.abs(notes[i]! - m) < Math.abs(notes[best]! - m)) best = i;
    return best;
  }

  private pitchForRow(track: Track, row: string | number, fallback: number): number {
    const def = instrument(track.type);
    if (def.kind !== 'notes') return fallback;
    const notes = rowNotes(def.base, songStore.song.key, songStore.song.scale, ROWS);
    const i = typeof row === 'number' ? row : Number(row);
    return Number.isFinite(i) && notes[i] !== undefined ? notes[i]! : fallback;
  }

  /** Opens the target block's notes on desktop in Record mode and starts the practice loop. */
  async startRecording(): Promise<boolean> {
    const track = this.targetTrack;
    if (!track) {
      this.statusDetail = 'Add an instrument first to record into it.';
      this.sendRecState();
      return false;
    }
    if (this.recording) return true;
    this.targetTrackId = track.id;
    void songStore.session.unlock();
    const bar = this.recordBarOf(track.id);
    try {
      if (noteKeys.openNotes) noteKeys.openNotes(track.id, bar);
      else ui.select(track.id, bar);
      await tick();
      await tick();
      const bridge = noteKeys.bridge;
      if (!bridge) {
        this.statusDetail = 'Could not open the notes editor on desktop to record.';
        this.sendRecState();
        return false;
      }
      bridge.startRecord();
      bridge.setRecordRate(this.preferredRecordRate);
      if (!playback.playing && !playback.starting) void cmd.play();
      this.statusDetail = `Recording into ${this.recordingLabel}. Tap pads on your phone or play a MIDI keyboard.`;
      this.sendRecState();
      return true;
    } catch (err) {
      this.statusDetail = err instanceof Error ? err.message : 'Could not start recording.';
      this.sendRecState();
      return false;
    }
  }

  /** Stops recording and the loop playback, leaving written notes in the song (undoable). */
  stopRecording(stopPlayback = true): void {
    // Release any notes still held on the bridge before disarming so none resize or stick.
    for (const key of [...this.midiHeldRows.keys()]) {
      noteKeys.bridge?.releaseRow(key);
      this.midiHeldRows.delete(key);
    }
    noteKeys.bridge?.stopRecord();
    if (stopPlayback && (playback.playing || playback.starting)) void cmd.play();
    playback.setLoop(null);
    this.sendRecState();
  }

  /** MIDI keys currently held inside the bridge recorder: holdKey (`${source}:${note}`) -> note number. */
  private midiHeldRows = new Map<string, number>();

  private sendRecState(): void {
    if (this.phoneStatus === 'open') this.host?.send({ t: 'recState', on: this.recording, label: this.recordingLabel });
  }

  /* ---------- input events ---------- */

  private handleEvent(event: MidiEvent, source: Source, label: string, rowHint?: string | number): void {
    if (event.type === 'sustain' || (event.type === 'cc' && event.cc === 64)) {
      const on = event.type === 'sustain' ? event.on : event.value >= 0.5;
      this.setSustain(source, on);
      return;
    }
    if (event.type !== 'noteon' && event.type !== 'noteoff') return;

    const track = this.targetTrack;
    if (!track) return;
    let kind: 'drum' | 'notes' = 'notes';
    let gate = '8n';
    let row: string | number = 0;
    let pitch = event.note;
    try {
      const def = instrument(track.type);
      kind = def.kind;
      if (def.kind === 'notes' && def.gate) gate = def.gate;
      row = this.rowForNote(track, event.note, rowHint);
      pitch = this.pitchForRow(track, row, event.note);
    } catch {
      return;
    }

    if (this.recording && noteKeys.bridge) {
      const key = `${source}:${event.note}`;
      if (event.type === 'noteon' && event.velocity > 0) {
        // Bridge pressRow both plays the note and writes it onto the recorder's step grid.
        noteKeys.bridge.releaseRow(key);
        noteKeys.bridge.pressRow(row, key);
        this.midiHeldRows.set(key, event.note);
      } else {
        noteKeys.bridge.releaseRow(key);
        this.midiHeldRows.delete(key);
      }
      const velocity = Math.max(0, Math.min(1, event.velocity));
      if (event.type === 'noteon' && velocity > 0) this.activeNotes[event.note] = velocity;
      else delete this.activeNotes[event.note];
      this.lastNoteLabel = `${kind === 'drum' ? String(row) : midiNoteLabel(pitch)} · ${Math.round(velocity * 127)}`;
      this.sourceLabel = label;
      if (this.phoneStatus === 'open') this.host?.send({ t: 'active', notes: Object.keys(this.activeNotes).map(Number) });
      return;
    }

    if (event.type === 'noteon' && event.velocity > 0) {
      const key = `${source}:${event.note}`;
      // Re-striking a held key replaces its voice instead of stacking another one.
      this.releaseKey(key);
      const what: string | number[] = kind === 'drum' ? String(row) : [pitch];
      let release: () => void;
      try {
        release = songStore.session.holdPreview(track.id, what, gate);
      } catch {
        return;
      }
      const velocity = Math.max(0, Math.min(1, event.velocity));
      this.held.set(key, { note: event.note, velocity, release });
      this.lastNoteLabel = `${kind === 'drum' ? String(row) : midiNoteLabel(pitch)} · ${Math.round(velocity * 127)}`;
      this.sourceLabel = label;
      this.syncActive();
      return;
    }

    // noteoff, or a noteon with velocity 0.
    this.releaseNote(event.note, source);
  }

  private handlePhoneMessage(raw: unknown): void {
    let msg: unknown = raw;
    if (typeof msg === 'string') {
      try {
        msg = JSON.parse(msg);
      } catch {
        return;
      }
    }
    if (!isPhoneMessage(msg)) return;
    switch (msg.t) {
      case 'noteon':
        void songStore.session.unlock();
        this.handleEvent({ type: 'noteon', note: msg.m, velocity: msg.v / 127, channel: 0 }, 'phone', 'Phone', msg.r);
        break;
      case 'noteoff':
        this.handleEvent({ type: 'noteoff', note: msg.m, velocity: 0, channel: 0 }, 'phone', 'Phone', msg.r);
        break;
      case 'cc':
        if (msg.k === 64) this.handleEvent({ type: 'sustain', on: msg.v >= 0.5, channel: 0 }, 'phone', 'Phone');
        else this.handleEvent({ type: 'cc', cc: msg.k, value: msg.v, channel: 0 }, 'phone', 'Phone');
        break;
      case 'track':
        if (songStore.song.tracks.some((t) => t.id === msg.id)) {
          if (this.recording) this.stopRecording();
          this.targetTrackId = msg.id;
          this.targetBar = this.barForTrack(msg.id);
          ui.select(msg.id, this.targetBar);
          this.sendSpec();
        }
        break;
      case 'block': {
        const track = songStore.song.tracks.find((t) => t.id === msg.trackId);
        if (track) {
          if (this.recording) this.stopRecording(false);
          const bar = Math.max(0, Math.min(songStore.song.length - 1, msg.bar));
          const slot = slotAt(songStore.song, track.id, bar);
          this.targetTrackId = track.id;
          this.targetBar = slot?.block ? slot.block.start : (slot?.bar ?? bar);
          ui.select(track.id, this.targetBar);
          this.sendSpec();
          this.sendRecState();
        }
        break;
      }
      case 'transport': {
        void songStore.session.unlock();
        const onNow = playback.playing || playback.starting;
        if (onNow !== msg.on) void cmd.play();
        void tick().then(() => {
          this.sendSpec();
          this.sendRecState();
        });
        break;
      }
      case 'rate':
        this.setRecordRate(msg.value);
        break;
      case 'move': {
        const track = this.targetTrack;
        if (!track) break;
        const bar = this.barForTrack(track.id);
        const slot = slotAt(songStore.song, track.id, bar);
        const block = slot?.block;
        if (!block) {
          this.statusDetail = 'Pick a block on that instrument first to apply a Strudel move.';
          break;
        }
        const base = block.code ?? writeBlock(songStore.song, track, block);
        const next = applyPatternMove(base, msg.id);
        const move = getStrudelMove(msg.id);
        if (next !== base && move && checkCode(next) === null) {
          cmd.setCode(track.id, block.id, next, 'strudel-move');
          this.statusDetail = `Applied ${move.label} (${move.strudel}) to ${this.recordingLabel}.`;
          this.sendSpec();
        } else {
          this.statusDetail = 'That pattern move could not be applied to this block.';
        }
        break;
      }
      case 'rec':
        if (msg.on) void this.startRecording();
        else this.stopRecording();
        break;
      case 'hello':
        this.sendSpec();
        this.sendRecState();
        break;
      case 'recState':
      case 'spec':
      case 'active':
        break;
    }
  }

  /* ---------- voices ---------- */

  private releaseKey(key: string): void {
    const held = this.held.get(key);
    if (held) {
      this.held.delete(key);
      this.safeRelease(held.release);
    }
    const pedal = this.pedal.get(key);
    if (pedal) {
      this.pedal.delete(key);
      this.safeRelease(pedal.release);
    }
  }

  private releaseNote(note: number, source: Source): void {
    const preferred = `${source}:${note}`;
    let key: string | undefined;
    if (this.held.has(preferred)) key = preferred;
    else {
      // A noteoff may arrive from another source after a reconnect or fallback: release any voice
      // for this note so a lost noteoff can never leave a stuck voice or a stuck lit pad.
      for (const [k, voice] of this.held) {
        if (voice.note === note) {
          key = k;
          break;
        }
      }
    }
    if (key === undefined) return;
    const voice = this.held.get(key);
    if (!voice) return;
    this.held.delete(key);
    if (this.sustain) {
      const existing = this.pedal.get(key);
      if (existing) this.safeRelease(existing.release);
      this.pedal.set(key, voice);
    } else {
      this.safeRelease(voice.release);
    }
    this.syncActive();
  }

  private setSustain(source: Source, on: boolean): void {
    if (on) this.sustainOwners.add(source);
    else this.sustainOwners.delete(source);
    const next = this.sustainOwners.size > 0;
    if (next === this.sustain) return;
    this.sustain = next;
    if (!next) this.flushPedal();
    this.syncActive();
  }

  private clearSustainOwner(source: Source): void {
    if (!this.sustainOwners.delete(source)) return;
    if (this.sustainOwners.size === 0 && this.sustain) {
      this.sustain = false;
      this.flushPedal();
    }
  }

  private flushPedal(): void {
    const voices = [...this.pedal.values()];
    this.pedal.clear();
    for (const voice of voices) this.safeRelease(voice.release);
  }

  private releaseSource(source: Source): void {
    const prefix = `${source}:`;
    for (const key of [...this.midiHeldRows.keys()]) {
      if (!key.startsWith(prefix)) continue;
      this.midiHeldRows.delete(key);
      noteKeys.bridge?.releaseRow(key);
    }
    for (const [key, voice] of [...this.held]) {
      if (!key.startsWith(prefix)) continue;
      this.held.delete(key);
      this.safeRelease(voice.release);
    }
    for (const [key, voice] of [...this.pedal]) {
      if (!key.startsWith(prefix)) continue;
      this.pedal.delete(key);
      this.safeRelease(voice.release);
    }
    this.clearSustainOwner(source);
    this.syncActive();
  }

  /** Held and pedal-sustained voices are the single truth for lit notes. */
  private syncActive(): void {
    const next: Record<number, number> = {};
    for (const voice of this.pedal.values()) {
      next[voice.note] = Math.max(next[voice.note] ?? 0, voice.velocity);
    }
    for (const voice of this.held.values()) {
      next[voice.note] = Math.max(next[voice.note] ?? 0, voice.velocity);
    }
    this.activeNotes = next;
    this.sendActive();
  }

  private safeRelease(release: () => void): void {
    try {
      release();
    } catch {
      /* a dead voice must never stop the link or the rest of the release */
    }
  }

  /* ---------- phone link ---------- */

  private onPhoneState(host: PhoneLinkHost, state: LinkState, detail?: string): void {
    if (this.host !== host) return;
    this.phoneStatus = state;
    if (state === 'open') {
      this.statusDetail = detail || 'Phone connected — tap Record on the phone to write notes into desktop blocks.';
      if (ui.selected && !this.targetTrackId) {
        this.targetTrackId = ui.selected.trackId;
        this.targetBar = ui.selected.bar;
      }
      this.sendSpec();
      this.sendActive();
      this.sendRecState();
    } else if (state === 'error') {
      this.releaseSource('phone');
      if (this.recording) this.stopRecording(false);
      this.statusDetail = detail ?? 'Phone link error';
    } else if (state === 'closed') {
      this.releaseSource('phone');
      if (this.recording) this.stopRecording(false);
      this.statusDetail = detail ?? 'Phone disconnected';
    } else if ((state === 'pairing' || state === 'connecting') && detail) {
      this.statusDetail = detail;
    }
  }

  private detachAndClose(host: PhoneLinkHost): void {
    host.onMessage = null;
    host.onState = null;
    try {
      host.close();
    } catch {
      /* already closed */
    }
  }

  private closeHost(): void {
    const old = this.host;
    this.host = undefined;
    if (old) this.detachAndClose(old);
    this.releaseSource('phone');
  }

  private tickPhone(): void {
    const host = this.host;
    if (!host || this.phoneStatus !== 'open') {
      this.lastTickPlaying = false;
      this.lastTickStep = -1;
      return;
    }
    const playing = playback.playing || playback.starting;
    const pos = playback.position() ?? (playing ? playback.bar + Math.max(0, playback.step) / Math.max(1, playback.res) : playback.bar);
    const safePos = Number.isFinite(pos) && pos >= 0 ? pos : playback.bar;
    const bucket = playing ? Math.floor(safePos * songStore.song.stepsPerBar) : -1;
    if (playing !== this.lastTickPlaying) {
      this.lastTickPlaying = playing;
      this.sendSpec();
      host.send({ t: 'tick', bar: safePos, playing });
      this.lastTickStep = bucket;
      return;
    }
    if (playing && bucket !== this.lastTickStep) {
      this.lastTickStep = bucket;
      host.send({ t: 'tick', bar: safePos, playing });
    }
  }

  private sendSpec(): void {
    const host = this.host;
    if (!host) return;
    const song = songStore.song;
    const tracks = song.tracks.map((t) => {
      let kind: 'drum' | 'notes' = 'notes';
      let ink = 'cobalt';
      try {
        const def = instrument(t.type);
        kind = def.kind;
        ink = def.ink;
      } catch {
        /* unknown instrument: keep a safe notes/cobalt entry */
      }
      return { id: t.id, label: trackName(song, t), kind, ink };
    });
    let chords: { label: string; notes: number[] }[] = [];
    let targetBar = 0;
    let blockLabel = '';
    let scaleNotes: number[] = [];
    let drums: { row: string; label: string; note: number }[] = [];
    let trackBlocks: { bar: number; bars: number }[] = [];
    let blockBars = 1;
    let blockMuted = false;
    let blockMini = '';
    let mirror: ControllerSpec['mirror'] | undefined;
    try {
      const track = this.targetTrack;
      if (track) {
        trackBlocks = track.blocks.map((b) => ({ bar: b.start, bars: b.bars })).sort((a, b) => a.bar - b.bar);
        const def = instrument(track.type);
        targetBar = this.barForTrack(track.id);
        const slot = slotAt(song, track.id, targetBar);
        const block = slot?.block;
        const startBar = block ? block.start : targetBar;
        const bars = block ? block.bars : 1;
        targetBar = startBar;
        blockBars = bars;
        blockMuted = block ? !block.on : false;
        blockLabel = `${trackName(song, track)} · ${bars > 1 ? `bars ${startBar + 1}–${startBar + bars}` : `bar ${startBar + 1}`}${block && !block.on ? ' (muted)' : ''}`;
        if (block) {
          blockMini = blockMiniLine(song, track, block);
          mirror = blockMirrorFor(song, track, block);
        }
        if (def.kind === 'notes') {
          scaleNotes = rowNotes(def.base, song.key, song.scale, ROWS);
          // Triads voiced inside this track's own scale rows so chord pads land on exact rows.
          const wide = rowNotes(def.base, song.key, song.scale, 14);
          chords = [0, 1, 2, 3, 4, 5, 6].map((deg) => ({
            label: chordAt(deg, song.key, song.scale).name,
            notes: [wide[deg]!, wide[deg + 2]!, wide[deg + 4]!],
          }));
        } else {
          drums = controllerDrumPads(shownRows(def, track));
          chords = chordPads(song);
        }
      }
    } catch {
      chords = [];
    }
    const spec: ControllerSpec = {
      targetTrackId: this.targetTrack?.id ?? null,
      tracks,
      chords,
      targetBar,
      blockLabel,
      scaleNotes,
      drums,
      bpm: song.bpm,
      playing: playback.playing || playback.starting,
      keyLabel: `${KEYS[song.key] ?? 'C'} ${SCALES[song.scale]?.label ?? ''}`.trim(),
      recordRate: noteKeys.bridge?.recordRate ?? this.preferredRecordRate,
      blockBars,
      blockMuted,
      blockMini,
      mirror,
      trackBlocks,
    };
    host.send({ t: 'spec', spec });
  }

  private sendActive(): void {
    const host = this.host;
    if (!host || this.phoneStatus !== 'open') return;
    const notes = Object.keys(this.activeNotes)
      .map(Number)
      .sort((a, b) => a - b);
    host.send({ t: 'active', notes });
  }
}

export const midiStore = new MidiStore();
