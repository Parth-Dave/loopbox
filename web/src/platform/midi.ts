/* Browser MIDI input and the phone-to-desktop link for the controller page.
   Signaling goes through the Worker's /api/rtc/<code> room (worker/rtc.ts). Notes travel over a
   WebRTC DataChannel when direct P2P opens; when NAT/mDNS/firewall blocks WebRTC, the link falls
   back to ordered HTTPS batches on the same /api/rtc/<code>/send and /poll endpoints (Worker+D1).
   No imports: everything here is browser platform code. */

export type LinkState = 'idle' | 'pairing' | 'connecting' | 'open' | 'closed' | 'error';

/* Minimal structural Web MIDI types, so the file does not depend on whether the TypeScript DOM
   lib of the day ships the Web MIDI definitions. */
interface MidiMessageEventLike {
  data?: ArrayLike<number> | null;
}
interface MidiInputLike {
  id?: string;
  name?: string | null;
  onmidimessage: ((e: MidiMessageEventLike) => void) | null;
}
interface MidiInputMapLike {
  forEach(cb: (input: MidiInputLike) => void): void;
}
interface MidiAccessLike {
  inputs: MidiInputMapLike;
  onstatechange: ((e: unknown) => void) | null;
}
type MidiNavigator = {
  requestMIDIAccess?: (options?: { sysex?: boolean }) => Promise<MidiAccessLike>;
};

const NO_WEB_MIDI = 'Web MIDI is not supported in this browser. Use Chrome, Edge or a Web MIDI bridge.';
const INPUT_NAME = 'MIDI input';

/** Reads MIDI messages from every input the browser exposes, including ones plugged in later. */
export class WebMidiInput {
  private access: MidiAccessLike | null = null;
  private attached = new Set<MidiInputLike>();
  private onBytes: ((bytes: Uint8Array, source: string) => void) | null = null;
  private onDevices: ((names: string[]) => void) | null = null;

  /** Asks for MIDI access and starts listening. Calling it again just swaps callbacks and re-syncs. */
  async start(onBytes: (bytes: Uint8Array, source: string) => void, onDevices?: (names: string[]) => void): Promise<string[]> {
    if (this.access) {
      this.onBytes = onBytes;
      this.onDevices = onDevices ?? null;
      this.syncInputs();
      return this.devices();
    }
    if (typeof navigator === 'undefined' || !('requestMIDIAccess' in navigator)) throw new Error(NO_WEB_MIDI);
    const nav = navigator as unknown as MidiNavigator;
    if (typeof nav.requestMIDIAccess !== 'function') throw new Error(NO_WEB_MIDI);
    const access = await nav.requestMIDIAccess({ sysex: false });
    this.access = access;
    this.onBytes = onBytes;
    this.onDevices = onDevices ?? null;
    access.onstatechange = () => this.syncInputs();
    this.syncInputs();
    return this.devices();
  }

  /** Sorted names of the inputs currently attached. */
  devices(): string[] {
    const names: string[] = [];
    try {
      this.access?.inputs.forEach((input) => names.push(input.name || INPUT_NAME));
    } catch {
      /* inputs unreadable: report none */
    }
    return names.sort();
  }

  /** Detaches every listener; a later start() asks for access again. */
  stop(): void {
    for (const input of this.attached) {
      try {
        input.onmidimessage = null;
      } catch {
        /* input already gone */
      }
    }
    this.attached.clear();
    if (this.access) {
      try {
        this.access.onstatechange = null;
      } catch {
        /* access already gone */
      }
    }
    this.access = null;
    this.onBytes = null;
    this.onDevices = null;
  }

  /** Binds new inputs, unbinds those that left, and announces the sorted names. Never double-binds. */
  private syncInputs(): void {
    const access = this.access;
    if (!access) return;
    const current = new Set<MidiInputLike>();
    try {
      access.inputs.forEach((input) => current.add(input));
    } catch {
      /* inputs unreadable: treat as none present */
    }
    for (const input of [...this.attached]) {
      if (current.has(input)) continue;
      try {
        input.onmidimessage = null;
      } catch {
        /* input already gone */
      }
      this.attached.delete(input);
    }
    for (const input of current) {
      if (this.attached.has(input)) continue;
      input.onmidimessage = (e) => {
        try {
          const bytes = new Uint8Array(e.data ?? []);
          this.onBytes?.(bytes, input.name || INPUT_NAME);
        } catch {
          /* bad data from one input must never stop the others */
        }
      };
      this.attached.add(input);
    }
    const names = this.devices();
    try {
      this.onDevices?.(names);
    } catch {
      /* listener errors do not belong to the MIDI link */
    }
  }
}

/** Resolves once ICE gathering finishes, sees the end-of-candidates signal, or the timeout passes.
    Never rejects: host candidates gathered so far are enough on a local network. */
export function waitIceComplete(pc: RTCPeerConnection, timeoutMs = 4000): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise<void>((resolve) => {
    let done = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (): void => {
      if (done) return;
      done = true;
      pc.removeEventListener('icegatheringstatechange', onState);
      pc.removeEventListener('icecandidate', onCandidate);
      if (timer !== undefined) clearTimeout(timer);
      resolve();
    };
    const onState = (): void => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    const onCandidate = (e: RTCPeerConnectionIceEvent): void => {
      if (e.candidate === null) finish();
    };
    pc.addEventListener('icegatheringstatechange', onState);
    pc.addEventListener('icecandidate', onCandidate);
    timer = setTimeout(finish, timeoutMs);
  });
}

/* ---- Phone-to-desktop link (WebRTC primary, HTTPS relay fallback) ------------------------------ */

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const CODE_LENGTH = 6;
const ICE: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }],
};
const ICE_WAIT_MS = 4000;
const POLL_MS = 1000;
const POLL_TIMEOUT_MS = 5000;
const PAIR_TIMEOUT_MS = 90_000;
const CHANNEL_OPEN_TIMEOUT_MS = 30_000;
const SEND_BUFFER_MAX = 1_000_000;
const DATA_CHANNEL = 'loopbox-midi';

/** Direct WebRTC gets this long to open; after that a verified relay link takes over. */
const RTC_PREFERENCE_MS = 3200;
const RELAY_POLL_OPEN_MS = 200;
const RELAY_POLL_HIDDEN_MS = 1500;
const RELAY_FETCH_TIMEOUT_MS = 4500;
const RELAY_BATCH_ITEMS = 20;
const RELAY_BATCH_CHARS = 48_000;

const BAD_CODE = 'Enter the 6-character code shown on your desktop.';
const NO_ROOM = 'Code not found or expired. Check the code on your desktop.';

/** 6 characters from the 32-character alphabet (each byte maps evenly: 256 / 32 = 8). */
function makeCode(): string {
  const bytes = new Uint8Array(CODE_LENGTH);
  crypto.getRandomValues(bytes);
  let code = '';
  for (const b of bytes) code += ALPHABET[b % ALPHABET.length];
  return code;
}

/** Base address for the signaling requests; an empty trailing slash never matters. */
function originOf(baseUrl?: string): string {
  if (baseUrl !== undefined) return baseUrl.replace(/\/+$/, '');
  return typeof location !== 'undefined' ? location.origin : '';
}

/** Turns a failed signaling response into a readable Error. */
async function failure(res: Response, what: string): Promise<Error> {
  let code = '';
  try {
    const body = (await res.json()) as { error?: unknown };
    if (typeof body?.error === 'string') code = body.error;
  } catch {
    /* response was not JSON */
  }
  if (res.status === 401 || code === 'locked') return new Error('The controller service is locked (401 locked). Unlock this site first, then try again.');
  if (res.status === 503 || code === 'not-set-up') return new Error('The controller service is not set up on this site yet (503 not-set-up).');
  if (res.status === 429) return new Error('Too many pairing attempts right now. Wait a few seconds and try again.');
  if (res.status === 400) return new Error(`The controller service refused the ${what} (400 ${code || 'invalid'}).`);
  if (res.status === 404) return new Error(NO_ROOM);
  if (res.status === 413 || code === 'body-too-large') return new Error('The connection details were too large to share.');
  return new Error(code ? `The controller service answered ${res.status} (${code}).` : `The controller service answered ${res.status}.`);
}

/** Parses one DataChannel message as JSON and hands it on; junk is dropped silently. */
function readMessage(e: MessageEvent, receive: (msg: unknown) => void): void {
  try {
    const parsed: unknown = JSON.parse(String(e.data));
    receive(parsed);
  } catch {
    /* not one of ours */
  }
}

/** Sends a JSON message when the channel is open and not backed up. Never throws. */
function sendJson(dc: RTCDataChannel | null, msg: unknown): void {
  if (!dc || dc.readyState !== 'open' || dc.bufferedAmount >= SEND_BUFFER_MAX) return;
  try {
    dc.send(JSON.stringify(msg));
  } catch {
    /* link dropped mid-send */
  }
}

function isEnvelope(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && typeof (v as { k?: unknown }).k === 'string';
}

const waitMs = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Ordered HTTPS relay over /api/rtc/<code>/send and /poll (Worker + D1).
 * Outgoing POST batches are serialized so note-on always precedes its note-off.
 */
class RelayLink {
  private cursor = 0;
  private closed = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private outbox: string[] = [];
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private postChain: Promise<boolean> = Promise.resolve(true);
  private notFoundCount = 0;

  constructor(
    private origin: string,
    private room: string,
    private side: 'host' | 'phone',
    private hooks: { onEnvelope: (env: Record<string, unknown>) => void; onLost: () => void },
  ) {}

  start(): void {
    void this.pollLoop();
  }

  stop(): void {
    this.closed = true;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    if (this.flushTimer !== null) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    this.outbox = [];
    this.hooks = { onEnvelope: () => {}, onLost: () => {} };
  }

  /** Queues a user message (coalesced into small batches for up to 15 ms to cut request count). */
  sendUser(value: unknown): void {
    if (this.closed) return;
    this.outbox.push(JSON.stringify({ k: 'm', v: value }));
    if (this.outbox.length > 400) this.outbox.splice(0, this.outbox.length - 400);
    if (this.flushTimer === null) {
      this.flushTimer = setTimeout(() => {
        this.flushTimer = null;
        const batch = this.outbox.splice(0);
        if (batch.length) void this.postBatches(batch);
      }, 15);
    }
  }

  /** Sends raw envelope strings immediately (serialized after earlier batches). Returns true if accepted. */
  postBatches(bodies: string[]): Promise<boolean> {
    if (this.closed || bodies.length === 0) return Promise.resolve(false);
    const chunks: string[][] = [];
    let cur: string[] = [];
    let chars = 0;
    for (const b of bodies) {
      if (cur.length >= RELAY_BATCH_ITEMS || (cur.length > 0 && chars + b.length > RELAY_BATCH_CHARS)) {
        chunks.push(cur);
        cur = [];
        chars = 0;
      }
      cur.push(b);
      chars += b.length;
    }
    if (cur.length) chunks.push(cur);

    const run = this.postChain.then(async () => {
      for (const c of chunks) {
        const ok = await this.postChunk(c);
        if (!ok) return false;
      }
      return true;
    });
    this.postChain = run.catch(() => false);
    return run.catch(() => false);
  }

  private async postChunk(chunk: string[]): Promise<boolean> {
    for (let attempt = 1; attempt <= 3; attempt++) {
      if (this.closed) return false;
      try {
        const ctrl = new AbortController();
        const kill = setTimeout(() => ctrl.abort(), RELAY_FETCH_TIMEOUT_MS);
        let res: Response;
        try {
          res = await fetch(`${this.origin}/api/rtc/${this.room}/send`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ side: this.side, msgs: chunk }),
            signal: ctrl.signal,
          });
        } finally {
          clearTimeout(kill);
        }
        if (res.ok) {
          this.notFoundCount = 0;
          return true;
        }
        if (res.status === 404) {
          this.notFoundCount++;
          if (this.notFoundCount >= 3) this.lost();
          return false;
        }
      } catch {
        /* network error or timeout: retry below */
      }
      if (this.closed) return false;
      await waitMs(200 * attempt);
    }
    return false;
  }

  private lost(): void {
    if (this.closed) return;
    const onLost = this.hooks.onLost;
    this.stop();
    onLost();
  }

  private async pollLoop(): Promise<void> {
    while (!this.closed) {
      let delay = RELAY_POLL_OPEN_MS;
      try {
        const ctrl = new AbortController();
        const kill = setTimeout(() => ctrl.abort(), RELAY_FETCH_TIMEOUT_MS);
        let res: Response;
        try {
          res = await fetch(`${this.origin}/api/rtc/${this.room}/poll?side=${this.side}&after=${this.cursor}`, {
            cache: 'no-store',
            headers: { accept: 'application/json' },
            signal: ctrl.signal,
          });
        } finally {
          clearTimeout(kill);
        }
        if (this.closed) return;
        if (res.status === 404) {
          this.notFoundCount++;
          if (this.notFoundCount >= 3) {
            this.lost();
            return;
          }
          delay = 900;
        } else if (!res.ok) {
          delay = 700;
        } else {
          this.notFoundCount = 0;
          const body = (await res.json()) as { msgs?: unknown };
          if (Array.isArray(body.msgs)) {
            for (const item of body.msgs) {
              if (typeof item !== 'object' || item === null) continue;
              const id = Number((item as { id?: unknown }).id);
              const raw = (item as { body?: unknown }).body;
              if (Number.isFinite(id) && id > this.cursor) this.cursor = id;
              if (typeof raw !== 'string') continue;
              try {
                const env: unknown = JSON.parse(raw);
                if (isEnvelope(env) && !this.closed) this.hooks.onEnvelope(env);
              } catch {
                /* ignore bad payload */
              }
            }
          }
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') delay = RELAY_POLL_HIDDEN_MS;
        }
      } catch {
        delay = 700;
      }
      if (this.closed) return;
      await new Promise<void>((resolve) => {
        this.timer = setTimeout(() => {
          this.timer = null;
          resolve();
        }, delay);
      });
    }
  }
}

function teardownPeer(dc: RTCDataChannel | null, pc: RTCPeerConnection | null): void {
  if (dc) {
    try {
      dc.onmessage = null;
      dc.onopen = null;
      dc.onclose = null;
      dc.onerror = null;
    } catch {
      /* already gone */
    }
    try {
      dc.close();
    } catch {
      /* already gone */
    }
  }
  if (pc) {
    try {
      pc.oniceconnectionstatechange = null;
      pc.ondatachannel = null;
    } catch {
      /* already gone */
    }
    try {
      pc.close();
    } catch {
      /* already gone */
    }
  }
}

/** Desktop side: opens a room, shows a code and a link, connects over WebRTC or HTTPS relay. */
export class PhoneLinkHost {
  onMessage: ((msg: unknown) => void) | null = null;
  onState: ((state: LinkState, detail?: string) => void) | null = null;

  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private poll: ReturnType<typeof setInterval> | null = null;
  private pollToken = 0;
  private polling = false;
  private pollStarted = 0;
  private origin = '';
  private state: LinkState = 'idle';
  private closed = false;

  private mode: 'rtc' | 'relay' | null = null;
  private relay: RelayLink | null = null;
  private relayReady = false;
  private rtcFailed = false;
  private startedAt = 0;
  private graceTimer: ReturnType<typeof setTimeout> | null = null;

  /** Creates the offer, uploads it, and returns the room code and phone link right away. */
  async start(baseUrl?: string): Promise<{ code: string; url: string }> {
    this.stopTimersAndRelay();
    this.teardownRtc();
    this.closed = false;
    this.state = 'idle';
    this.mode = null;
    this.relayReady = false;
    this.rtcFailed = false;
    const origin = originOf(baseUrl);
    this.origin = origin;
    const code = makeCode();
    const pc = new RTCPeerConnection(ICE);
    this.pc = pc;
    const dc = pc.createDataChannel(DATA_CHANNEL);
    this.bindChannel(dc, pc);
    pc.oniceconnectionstatechange = () => {
      if (this.closed || this.pc !== pc || this.mode === 'relay') return;
      if (pc.iceConnectionState === 'failed') {
        this.rtcFailed = true;
        if (!this.openRelayIfReady()) this.emit('connecting', 'Direct link blocked — trying HTTPS relay…');
      }
    };
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitIceComplete(pc, ICE_WAIT_MS);
      const res = await fetch(`${origin}/api/rtc/${code}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ offer: pc.localDescription?.sdp ?? offer.sdp ?? '' }),
      });
      if (!res.ok) throw await failure(res, 'offer');
    } catch (e) {
      const err = e instanceof Error ? e : new Error('Could not start the phone link.');
      this.teardownRtc();
      this.stopTimersAndRelay();
      if (!this.closed) this.emit('error', err.message);
      throw err;
    }
    if (this.closed) throw new Error('The link was closed.');
    this.startedAt = Date.now();
    this.emit('pairing');
    this.startPoll(code, pc);
    this.startRelay(code);
    this.graceTimer = setTimeout(() => {
      this.graceTimer = null;
      this.openRelayIfReady();
    }, RTC_PREFERENCE_MS);
    return { code, url: `${origin}/controller#r=${code}` };
  }

  /** Sends a message to the phone over the active transport. */
  send(msg: unknown): void {
    if (this.closed) return;
    if (this.mode === 'relay') this.relay?.sendUser(msg);
    else sendJson(this.dc, msg);
  }

  close(): void {
    if (this.closed) return;
    const was = this.state;
    this.closed = true;
    this.stopTimersAndRelay();
    this.teardownRtc();
    const notify = was === 'open' || was === 'pairing' || was === 'connecting';
    const onState = this.onState;
    this.onMessage = null;
    this.onState = null;
    this.state = 'closed';
    if (notify) {
      try {
        onState?.('closed');
      } catch {
        /* listener errors are not the link's */
      }
    }
  }

  private emit(state: LinkState, detail?: string): void {
    this.state = state;
    try {
      this.onState?.(state, detail);
    } catch {
      /* listener errors are not the link's */
    }
  }

  private bindChannel(dc: RTCDataChannel, pc: RTCPeerConnection): void {
    this.dc = dc;
    dc.onmessage = (e) => {
      if (this.closed || this.pc !== pc || this.mode === 'relay') return;
      readMessage(e, (msg) => this.onMessage?.(msg));
    };
    dc.onopen = () => {
      if (this.closed || this.pc !== pc || this.mode === 'relay') return;
      this.mode = 'rtc';
      this.stopTimersAndRelay();
      this.emit('open');
    };
    dc.onclose = () => {
      if (this.closed || this.pc !== pc || this.mode === 'relay') return;
      this.emit('closed');
    };
    dc.onerror = () => {
      if (this.closed || this.pc !== pc || this.mode === 'relay') return;
      if (this.mode !== 'rtc') {
        this.rtcFailed = true;
        this.openRelayIfReady();
      } else this.emit('error', 'Data channel error');
    };
  }

  private startPoll(code: string, pc: RTCPeerConnection): void {
    this.stopPoll();
    this.polling = false;
    this.pollStarted = Date.now();
    const token = this.pollToken;
    this.poll = setInterval(() => {
      void this.pollOnce(code, pc, token);
    }, POLL_MS);
  }

  private stopPoll(): void {
    if (this.poll !== null) {
      clearInterval(this.poll);
      this.poll = null;
    }
    this.pollToken++;
  }

  private async pollOnce(code: string, pc: RTCPeerConnection, token: number): Promise<void> {
    if (this.closed || this.pc !== pc || token !== this.pollToken || this.mode !== null) return;
    if (Date.now() - this.pollStarted > PAIR_TIMEOUT_MS) {
      this.stopPoll();
      if (!this.openRelayIfReady()) this.emit('error', 'Pairing timed out. Try a new code.');
      return;
    }
    if (this.polling) return;
    this.polling = true;
    let kill: ReturnType<typeof setTimeout> | undefined;
    try {
      const abort = typeof AbortController === 'function' ? new AbortController() : null;
      if (abort) kill = setTimeout(() => abort.abort(), POLL_TIMEOUT_MS);
      const res = await fetch(`${this.origin}/api/rtc/${code}`, {
        cache: 'no-store',
        headers: { accept: 'application/json' },
        signal: abort?.signal,
      });
      if (this.closed || this.pc !== pc || token !== this.pollToken || this.mode !== null) return;
      if (!res.ok) return;
      const body = (await res.json()) as { answer?: unknown };
      if (this.closed || this.pc !== pc || token !== this.pollToken || this.mode !== null) return;
      const answer = body.answer;
      if (typeof answer !== 'string' || answer.length === 0) return;
      this.stopPoll();
      try {
        await pc.setRemoteDescription({ type: 'answer', sdp: answer });
      } catch {
        this.rtcFailed = true;
        this.openRelayIfReady();
        return;
      }
      if (!this.closed && this.pc === pc && this.mode === null) this.emit('connecting');
    } catch {
      /* network hiccup: next tick tries again */
    } finally {
      if (kill !== undefined) clearTimeout(kill);
      if (token === this.pollToken) this.polling = false;
    }
  }

  private startRelay(code: string): void {
    this.relay?.stop();
    const r = new RelayLink(this.origin, code, 'host', {
      onEnvelope: (env) => this.onHostRelay(env),
      onLost: () => this.onRelayLost(),
    });
    this.relay = r;
    r.start();
  }

  private onHostRelay(env: Record<string, unknown>): void {
    if (this.closed) return;
    if (env.k === 'p') {
      const first = !this.relayReady;
      this.relayReady = true;
      void this.relay?.postBatches([JSON.stringify({ k: 'o' })]);
      if (this.mode === null) {
        if (this.rtcFailed) this.openRelay();
        else if (first) this.emit('pairing', 'Phone found — linking…');
      }
      return;
    }
    if (env.k === 'm' && 'v' in env) {
      this.relayReady = true;
      if (this.mode === null) this.openRelay();
      if (this.mode === 'relay') this.onMessage?.(env.v);
    }
  }

  private openRelayIfReady(): boolean {
    if (this.closed || this.mode !== null) return this.mode === 'relay';
    if (!this.relayReady) return false;
    this.openRelay();
    return true;
  }

  private openRelay(): void {
    if (this.closed || this.mode !== null) return;
    this.mode = 'relay';
    this.stopPoll();
    if (this.graceTimer !== null) clearTimeout(this.graceTimer);
    this.graceTimer = null;
    // Close WebRTC cleanly so it cannot deliver duplicate notes or close events later.
    this.teardownRtc();
    this.emit('open', 'Phone connected via HTTPS relay (this network blocks direct WebRTC).');
  }

  private onRelayLost(): void {
    this.relay = null;
    if (this.closed) return;
    if (this.mode === 'relay') {
      this.teardownRtc();
      this.emit('closed', 'Phone link lost. Pair again.');
    }
    // Before open (or in WebRTC mode), losing the optional relay simply leaves WebRTC to do its job.
  }

  private stopTimersAndRelay(): void {
    this.stopPoll();
    if (this.graceTimer !== null) clearTimeout(this.graceTimer);
    this.graceTimer = null;
    this.relay?.stop();
    this.relay = null;
  }

  private teardownRtc(): void {
    const dc = this.dc;
    const pc = this.pc;
    this.dc = null;
    this.pc = null;
    teardownPeer(dc, pc);
  }
}

/** Phone side: joins the desktop's room and connects over WebRTC or HTTPS relay. */
export class PhoneLinkClient {
  onMessage: ((msg: unknown) => void) | null = null;
  onState: ((state: LinkState, detail?: string) => void) | null = null;

  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private closed = false;
  private opened = false;
  private openError: Error | null = null;
  private waitOpen: { resolve: () => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> } | null = null;
  private state: LinkState = 'idle';

  private origin = '';
  private mode: 'rtc' | 'relay' | null = null;
  private relay: RelayLink | null = null;
  private relayReady = false;
  private rtcFailed = false;
  private startedAt = 0;
  private graceTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;

  async connect(code: string, baseUrl?: string): Promise<void> {
    const room = code.trim().toUpperCase();
    if (!CODE.test(room)) throw new Error(BAD_CODE);
    this.stopAux();
    this.cleanupAfterFailure();
    this.closed = false;
    this.opened = false;
    this.openError = null;
    this.mode = null;
    this.relayReady = false;
    this.rtcFailed = false;
    this.state = 'idle';
    const origin = originOf(baseUrl);
    this.origin = origin;

    // Start the relay path alongside WebRTC; whichever is ready when preferred wins.
    this.startRelay(room);

    const pc = new RTCPeerConnection(ICE);
    this.pc = pc;
    pc.ondatachannel = (e) => {
      if (this.closed || this.pc !== pc || this.mode === 'relay') return;
      this.dc = e.channel;
      this.bindChannel(e.channel, pc);
      if (e.channel.readyState === 'open') this.handleOpen(pc);
    };
    pc.oniceconnectionstatechange = () => {
      if (this.closed || this.pc !== pc || this.mode === 'relay') return;
      if (pc.iceConnectionState === 'failed') {
        this.rtcFailed = true;
        this.openRelayIfReady();
      }
    };
    this.startedAt = Date.now();
    this.graceTimer = setTimeout(() => {
      this.graceTimer = null;
      this.openRelayIfReady();
    }, RTC_PREFERENCE_MS);
    this.emit('connecting');
    try {
      const res = await fetch(`${origin}/api/rtc/${room}`, { cache: 'no-store', headers: { accept: 'application/json' } });
      if (res.status === 404 && this.mode !== 'relay') throw new Error(NO_ROOM);
      if (!res.ok && this.mode !== 'relay') throw await failure(res, 'code');
      if (res.ok) {
        const body = (await res.json()) as { offer?: unknown };
        const offer = typeof body.offer === 'string' ? body.offer : '';
        if (!offer) throw new Error(NO_ROOM);
        await pc.setRemoteDescription({ type: 'offer', sdp: offer });
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await waitIceComplete(pc, ICE_WAIT_MS);
        const sent = await fetch(`${origin}/api/rtc/${room}`, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ answer: pc.localDescription?.sdp ?? answer.sdp ?? '' }),
        });
        if (sent.status === 404 && this.mode !== 'relay') throw new Error(NO_ROOM);
        if (!sent.ok && this.mode !== 'relay') throw await failure(sent, 'answer');
      }
      if (this.closed) throw new Error('The link was closed.');
      if (this.mode === 'relay' || this.opened) {
        if (this.opened) return;
        this.openRelayNow();
        return;
      }
      await this.awaitOpen();
    } catch (e) {
      if (this.mode === 'relay') return; // relay already connected us; WebRTC failure is irrelevant
      const err = e instanceof Error ? e : new Error('Could not connect to the desktop.');
      this.cleanupAfterFailure();
      if (!this.closed) this.emit('error', err.message);
      throw err;
    }
  }

  /** Sends a message to the desktop over the active transport. */
  send(msg: unknown): void {
    if (this.closed) return;
    if (this.mode === 'relay') this.relay?.sendUser(msg);
    else sendJson(this.dc, msg);
  }

  close(): void {
    if (this.closed) return;
    const was = this.state;
    this.closed = true;
    this.stopAux();
    this.cleanupAfterFailure();
    const notify = was === 'open' || was === 'connecting' || was === 'pairing';
    const onState = this.onState;
    this.onMessage = null;
    this.onState = null;
    this.state = 'closed';
    if (notify) {
      try {
        onState?.('closed');
      } catch {
        /* listener errors are not the link's */
      }
    }
  }

  private emit(state: LinkState, detail?: string): void {
    this.state = state;
    try {
      this.onState?.(state, detail);
    } catch {
      /* listener errors are not the link's */
    }
  }

  private startRelay(room: string): void {
    this.relay?.stop();
    const r = new RelayLink(this.origin, room, 'phone', {
      onEnvelope: (env) => this.onPhoneRelay(env),
      onLost: () => this.onRelayLost(),
    });
    this.relay = r;
    r.start();
    void r.postBatches([JSON.stringify({ k: 'p' })]);
    this.pingTimer = setInterval(() => {
      if (this.closed || this.mode !== null) {
        if (this.pingTimer !== null) clearInterval(this.pingTimer);
        this.pingTimer = null;
        return;
      }
      void r.postBatches([JSON.stringify({ k: 'p' })]);
    }, 900);
  }

  private onPhoneRelay(env: Record<string, unknown>): void {
    if (this.closed) return;
    if (env.k === 'o' || env.k === 'm') {
      this.relayReady = true;
      if (this.mode === 'relay') {
        if (env.k === 'm' && 'v' in env) this.onMessage?.(env.v);
        return;
      }
      if (this.mode !== null) return;
      if (env.k === 'm' || this.rtcFailed || Date.now() - this.startedAt >= RTC_PREFERENCE_MS) {
        this.openRelayNow();
      }
    }
  }

  private openRelayIfReady(): boolean {
    if (this.closed || this.mode !== null) return this.mode === 'relay';
    if (!this.relayReady) return false;
    this.openRelayNow();
    return true;
  }

  private openRelayNow(): void {
    if (this.closed || this.mode !== null) return;
    this.mode = 'relay';
    if (this.graceTimer !== null) clearTimeout(this.graceTimer);
    this.graceTimer = null;
    if (this.pingTimer !== null) clearInterval(this.pingTimer);
    this.pingTimer = null;
    const dc = this.dc;
    const pc = this.pc;
    this.dc = null;
    this.pc = null;
    teardownPeer(dc, pc);
    this.opened = true;
    this.openError = null;
    this.settleOpen(null);
    this.emit('open', 'Connected to desktop (HTTPS relay)');
  }

  private onRelayLost(): void {
    this.relay = null;
    if (this.closed) return;
    if (this.mode === 'relay') {
      this.opened = false;
      this.emit('closed', 'Connection to desktop lost. Reconnect below.');
    }
  }

  private handleOpen(pc: RTCPeerConnection): void {
    if (this.closed || this.pc !== pc || this.mode === 'relay' || this.opened) return;
    this.mode = 'rtc';
    this.stopAux();
    this.opened = true;
    this.openError = null;
    this.settleOpen(null);
    this.emit('open');
  }

  private bindChannel(dc: RTCDataChannel, pc: RTCPeerConnection): void {
    dc.onmessage = (e) => {
      if (this.closed || this.pc !== pc || this.mode === 'relay') return;
      readMessage(e, (msg) => this.onMessage?.(msg));
    };
    dc.onopen = () => this.handleOpen(pc);
    dc.onclose = () => {
      if (this.closed || this.pc !== pc || this.mode === 'relay') return;
      if (!this.opened) {
        const err = new Error('The link closed before it opened. Try again.');
        this.openError ??= err;
        this.settleOpen(err);
      } else {
        this.emit('closed');
      }
    };
    dc.onerror = () => {
      if (this.closed || this.pc !== pc || this.mode === 'relay') return;
      if (!this.opened) {
        this.rtcFailed = true;
        this.openRelayIfReady();
      } else {
        this.emit('error', 'Data channel error');
      }
    };
  }

  private stopAux(): void {
    if (this.graceTimer !== null) clearTimeout(this.graceTimer);
    this.graceTimer = null;
    if (this.pingTimer !== null) clearInterval(this.pingTimer);
    this.pingTimer = null;
    this.relay?.stop();
    this.relay = null;
  }

  private awaitOpen(): Promise<void> {
    if (this.opened || this.dc?.readyState === 'open') {
      this.opened = true;
      return Promise.resolve();
    }
    if (this.openError) return Promise.reject(this.openError);
    if (this.closed) return Promise.reject(new Error('The link was closed.'));
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waitOpen = null;
        reject(new Error('Connected to room, but link did not open in time. Tap Connect to try again.'));
      }, CHANNEL_OPEN_TIMEOUT_MS);
      this.waitOpen = { resolve, reject, timer };
    });
  }

  private settleOpen(error: Error | null): void {
    const waiter = this.waitOpen;
    if (!waiter) return;
    this.waitOpen = null;
    clearTimeout(waiter.timer);
    if (error) waiter.reject(error);
    else waiter.resolve();
  }

  /** Tears down a half-built or finished link without calling back. */
  private cleanupAfterFailure(): void {
    this.stopAux();
    this.opened = false;
    this.openError = null;
    this.settleOpen(new Error('The link was closed.'));
    const dc = this.dc;
    const pc = this.pc;
    this.dc = null;
    this.pc = null;
    teardownPeer(dc, pc);
  }
}
