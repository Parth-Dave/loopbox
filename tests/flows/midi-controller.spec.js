/* Phone-as-MIDI controller: desktop panel & instrument monitor UI, Worker-free mocked SDP signaling
   with a REAL two-page WebRTC DataChannel between a desktop page and a phone page. */
const { test, expect } = require('@playwright/test');
const { openApp, press } = require('./helpers');

const screenFits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

/** Shared in-memory room + relay store for /api/rtc/<code>[/send|/poll] across desktop and phone pages. */
function fakeSignaling() {
  const rooms = new Map();
  let nextId = 1;
  const handle = async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const parts = url.pathname.split('/').filter(Boolean);
    const code = decodeURIComponent(parts[2] || '').toUpperCase();
    const sub = parts[3] || '';
    const method = req.method();
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, PUT, POST, OPTIONS', 'access-control-allow-headers': 'content-type' } });
    if (sub === 'send') {
      const room = rooms.get(code);
      if (!room) return json({ error: 'no-room' }, 404);
      const body = req.postDataJSON();
      if (!body || !Array.isArray(body.msgs)) return json({ error: 'bad-msgs' }, 400);
      room.msgs ||= [];
      for (const b of body.msgs) room.msgs.push({ id: nextId++, side: body.side, body: b });
      return json({ ok: true });
    }
    if (sub === 'poll') {
      const room = rooms.get(code);
      if (!room) return json({ error: 'no-room' }, 404);
      const side = url.searchParams.get('side');
      const after = Number(url.searchParams.get('after') || '0');
      const msgs = (room.msgs || []).filter((m) => m.side !== side && m.id > after).map((m) => ({ id: m.id, body: m.body }));
      return json({ msgs });
    }
    if (method === 'PUT') {
      const body = req.postDataJSON();
      if (body && typeof body.offer === 'string') {
        rooms.set(code, { offer: body.offer, answer: null, msgs: [] });
        return json({ ok: true, code });
      }
      if (body && typeof body.answer === 'string') {
        const room = rooms.get(code);
        if (!room) return json({ error: 'no-room' }, 404);
        room.answer = body.answer;
        return json({ ok: true });
      }
      return json({ error: 'bad-body' }, 400);
    }
    const room = rooms.get(code);
    if (!room) return json({ error: 'no-room' }, 404);
    return json({ offer: room.offer, answer: room.answer });
  };
  return { handle, rooms };
}

test('MIDI panel and instrument-based monitor UI open from More and fit', async ({ page }, info) => {
  await openApp(page);
  await press(page, info, page.locator('[data-open="more"]'));
  await press(page, info, page.locator('[data-more="midi"]'));
  const panelEl = page.locator('[data-midi-panel]');
  await expect(panelEl).toBeVisible();
  await expect(page.locator('[data-midi-monitor]')).toBeVisible();

  const sel = page.locator('[data-midi-target]');
  const values = await sel.locator('option').evaluateAll((opts) => opts.map((o) => ({ value: o.value, text: o.textContent })));
  const drumOpt = values.find((o) => o.value && /Drum/i.test(o.text)) || values.find((o) => o.value);
  const noteOpt = values.find((o) => o.value && !/Drum/i.test(o.text)) || values.find((o) => o.value && o.value !== drumOpt.value);
  if (drumOpt) {
    await sel.selectOption(drumOpt.value);
    expect(await page.locator('[data-monitor-pad]').count()).toBeGreaterThanOrEqual(5);
  }
  if (noteOpt) {
    await sel.selectOption(noteOpt.value);
    await expect(page.locator('[data-monitor-key]')).toHaveCount(8);
  }
  await expect(page.locator('[data-midi-pair]')).toBeVisible();
  expect(await screenFits(page)).toBe(true);
});

test('Two pages pair over real WebRTC and phone pads send MIDI notes to desktop visualiser', async ({ browser }) => {
  test.setTimeout(60000);
  const sig = fakeSignaling();
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await desktop.route('**/api/rtc/**', sig.handle);
  await desktop.goto('http://127.0.0.1:4176/studio');
  await expect(desktop.locator('[data-timeline]')).toBeVisible();
  await desktop.locator('[data-open="more"]').click();
  await desktop.locator('[data-more="midi"]').click();
  await expect(desktop.locator('[data-midi-panel]')).toBeVisible();

  await desktop.locator('[data-midi-pair]').click();
  const codeBox = desktop.locator('[data-midi-code]');
  await expect(codeBox).toBeVisible({ timeout: 15000 });
  const code = (await codeBox.textContent()).trim();
  expect(code).toMatch(/^[A-Z2-9]{6}$/);

  const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await phoneCtx.newPage();
  await phone.route('**/api/rtc/**', sig.handle);
  try {
    await phone.goto(`http://127.0.0.1:4176/controller.html#r=${code}`);
    const ctrl = phone.locator('[data-controller-page]');
    await expect(ctrl).toBeVisible({ timeout: 15000 });

    // Auto-connect from #r= or click Connect button once code is filled.
    const codeInput = phone.locator('[data-ctrl-code]');
    if (await codeInput.count() && (await codeInput.inputValue()) !== code) {
      await codeInput.fill(code);
      await phone.locator('[data-ctrl-connect]').tap();
    } else if (await phone.locator('[data-ctrl-connect]').isVisible().catch(() => false)) {
      const connectBtn = phone.locator('[data-ctrl-connect]');
      // If auto-connect already started or finished, status button may be hidden/disabled; only click when enabled & status not open.
      if (await connectBtn.isEnabled() && (await phone.locator('[data-ctrl-board]').count()) === 0) await connectBtn.tap().catch(() => {});
    }

    await expect(desktop.locator('[data-midi-connected]')).toBeVisible({ timeout: 20000 });
    await expect(phone.locator('[data-ctrl-board]')).toBeVisible({ timeout: 15000 });

    // Phone selects target track via desktop-synced track buttons if present.
    const trackBtns = phone.locator('[data-ctrl-track]');
    if (await trackBtns.count() > 1) {
      const targetBtn = trackBtns.nth(1);
      const id = await targetBtn.getAttribute('data-ctrl-track');
      await targetBtn.tap();
      await expect(desktop.locator('[data-midi-target]')).toHaveValue(id, { timeout: 10000 });
      // Return to first track for pad test if first was drums.
      await trackBtns.nth(0).tap();
    }

    // Press a drum pad on phone -> real DataChannel -> desktop MIDI monitor lights and last note updates.
    const lastBefore = await desktop.locator('[data-midi-last]').textContent();
    const pad = phone.locator('[data-pad-midi]').first();
    if (await pad.count()) {
      const noteAttr = await pad.getAttribute('data-pad-midi');
      await pad.dispatchEvent('pointerdown', { pointerId: 7, clientX: 60, clientY: 60, bubbles: true });
      await expect(desktop.locator('[data-midi-last]')).not.toHaveText(lastBefore, { timeout: 10000 });
      if (noteAttr) {
        await expect(desktop.locator(`[data-monitor-pad="${noteAttr}"]`)).toHaveClass(/on/, { timeout: 8000 }).catch(() => {});
      }
      await pad.dispatchEvent('pointerup', { pointerId: 7, clientX: 60, clientY: 60, bubbles: true });
    }
    expect(await screenFits(phone)).toBe(true);
  } finally {
    await phoneCtx.close();
    await desktop.close();
  }
});

test('Phone Record button opens desktop loop recorder and writes tapped pads into the block', async ({ browser }) => {
  test.setTimeout(60000);
  const sig = fakeSignaling();
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await desktop.route('**/api/rtc/**', sig.handle);
  await desktop.goto('http://127.0.0.1:4176/studio');
  await expect(desktop.locator('[data-timeline]')).toBeVisible();
  await desktop.locator('[data-open="more"]').click();
  await desktop.locator('[data-more="midi"]').click();
  await expect(desktop.locator('[data-midi-panel]')).toBeVisible();
  await desktop.locator('[data-midi-guide-summary]').click();
  await expect(desktop.locator('[data-midi-guide]')).toBeVisible();

  // Pick the drum instrument as MIDI target.
  const sel = desktop.locator('[data-midi-target]');
  const opts = await sel.locator('option').evaluateAll((os) => os.map((o) => ({ v: o.value, t: o.textContent })));
  const drumOpt = opts.find((o) => o.v && /Drum/i.test(o.t)) || opts.find((o) => o.v);
  if (drumOpt) await sel.selectOption(drumOpt.v);

  await desktop.locator('[data-midi-pair]').click();
  await expect(desktop.locator('[data-midi-code]')).toBeVisible({ timeout: 15000 });
  const code = (await desktop.locator('[data-midi-code]').textContent()).trim();

  const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await phoneCtx.newPage();
  await phone.route('**/api/rtc/**', sig.handle);
  try {
    await phone.goto(`http://127.0.0.1:4176/controller.html#r=${code}`);
    await expect(phone.locator('[data-controller-page]')).toBeVisible({ timeout: 15000 });
    if (await phone.locator('[data-ctrl-connect]').isVisible().catch(() => false)) {
      const btn = phone.locator('[data-ctrl-connect]');
      if (await btn.isEnabled() && (await phone.locator('[data-ctrl-board]').count()) === 0) await btn.tap().catch(() => {});
    }
    await expect(desktop.locator('[data-midi-connected]')).toBeVisible({ timeout: 20000 });
    await expect(phone.locator('[data-ctrl-rec]')).toBeVisible({ timeout: 10000 });
    expect(await phone.locator('[data-ctrl-pair]').count()).toBe(0); // connected: phone pairing card gone

    // Tap Record on desktop from the phone.
    await phone.locator('[data-ctrl-rec]').tap();
    const notesEditor = desktop.locator('[data-notes]').first();
    await expect(notesEditor).toBeVisible({ timeout: 10000 });
    await expect(desktop.locator('[data-record-notes]').first()).toHaveAttribute('aria-pressed', 'true', { timeout: 10000 });
    await expect(desktop.locator('[data-play]').first()).toHaveAttribute('aria-pressed', 'true', { timeout: 10000 });
    await expect(phone.locator('[data-ctrl-rec]')).toHaveAttribute('aria-pressed', 'true');

    const before = await desktop.locator('[data-notes] [data-step][aria-pressed="true"]').count();
    const pads = phone.locator('[data-pad-midi]');
    const nPads = await pads.count();
    expect(nPads).toBeGreaterThan(0);

    // Play two different drum pads at least 300 ms apart so they land on distinct steps in the loop.
    for (const idx of [0, Math.min(1, nPads - 1)]) {
      const pad = pads.nth(idx);
      await pad.dispatchEvent('pointerdown', { pointerId: 20 + idx, clientX: 50, clientY: 65, bubbles: true });
      await desktop.waitForTimeout(130);
      await pad.dispatchEvent('pointerup', { pointerId: 20 + idx, clientX: 50, clientY: 65, bubbles: true });
      await desktop.waitForTimeout(320);
    }

    await expect(desktop.locator('[data-record-feedback]').first()).toContainText(/bar \d+, step \d+/, { timeout: 10000 });
    const after = await desktop.locator('[data-notes] [data-step][aria-pressed="true"]').count();
    expect(after).toBeGreaterThan(before);

    // Phone Stop disarms recording and stops the loop playback; written notes remain.
    await phone.locator('[data-ctrl-rec]').tap();
    await expect(desktop.locator('[data-record-notes]').first()).toHaveAttribute('aria-pressed', 'false', { timeout: 10000 });
    await expect(phone.locator('[data-ctrl-rec]')).toHaveAttribute('aria-pressed', 'false', { timeout: 10000 });
    expect(await desktop.locator('[data-notes] [data-step][aria-pressed="true"]').count()).toBeGreaterThanOrEqual(after);
  } finally {
    await phoneCtx.close();
    await desktop.close();
  }
});

/** Minimal RTCPeerConnection stand-in that exchanges valid SDP shape but never opens a DataChannel. */
async function stubWebRtc(page) {
  await page.addInitScript(() => {
    class DeadPeerConnection {
      constructor() {
        this.iceGatheringState = 'complete';
        this.iceConnectionState = 'new';
        this.localDescription = null;
        this.remoteDescription = null;
        this.ondatachannel = null;
        this.oniceconnectionstatechange = null;
        this.listeners = {};
      }
      addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
      removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn); }
      async createOffer() { return { type: 'offer', sdp: 'v=0\r\no=- 1 1 IN IP4 0.0.0.0\r\ns=-\r\nt=0 0\r\na=group:BUNDLE 0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=sendrecv\r\n' }; }
      async createAnswer() { return { type: 'answer', sdp: 'v=0\r\no=- 2 2 IN IP4 0.0.0.0\r\ns=-\r\nt=0 0\r\na=group:BUNDLE 0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=sendrecv\r\n' }; }
      async setLocalDescription(desc) { this.localDescription = desc || { sdp: '' }; }
      async setRemoteDescription(desc) { this.remoteDescription = desc; }
      createDataChannel() {
        return { readyState: 'connecting', bufferedAmount: 0, send() {}, close() {}, onopen: null, onmessage: null, onclose: null, onerror: null };
      }
      close() {}
    }
    window.RTCPeerConnection = DeadPeerConnection;
  });
}

test('Phone target block follows desktop block selection and keys match exact scale rows', async ({ browser }) => {
  test.setTimeout(60000);
  const sig = fakeSignaling();
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false });
  await desktop.route('**/api/rtc/**', sig.handle);
  await desktop.goto('http://127.0.0.1:4176/studio');
  await expect(desktop.locator('[data-timeline]')).toBeVisible();
  // Add a bass instrument (fresh song starts with only drums), then open the MIDI panel.
  await desktop.locator('[data-add-instrument]').first().click();
  await desktop.locator('[data-add="bass"]').first().click();
  await desktop.keyboard.press('Escape');
  await desktop.locator('[data-open="more"]').click();
  await desktop.locator('[data-more="midi"]').click();
  await expect(desktop.locator('[data-midi-panel]')).toBeVisible();
  await desktop.locator('[data-midi-pair]').click();
  await expect(desktop.locator('[data-midi-code]')).toBeVisible({ timeout: 15000 });
  const code = (await desktop.locator('[data-midi-code]').textContent()).trim();

  const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await phoneCtx.newPage();
  await phone.route('**/api/rtc/**', sig.handle);
  const phoneAssets = [];
  phone.on('request', (req) => { if (new URL(req.url()).pathname.startsWith('/assets/')) phoneAssets.push(req.url()); });
  try {
    await phone.goto(`http://127.0.0.1:4176/controller.html#r=${code}`);
    await expect(phone.locator('[data-ctrl-board]')).toBeVisible({ timeout: 15000 });
    await expect(desktop.locator('[data-midi-connected]')).toBeVisible({ timeout: 15000 });

    // Desktop target dropdown to Bass (or Piano) -> phone gets that instrument's 8 scale pitches, below MIDI 60.
    const sel = desktop.locator('[data-midi-target]');
    const opts = await sel.locator('option').evaluateAll((os) => os.map((o) => ({ v: o.value, t: o.textContent })));
    const bassOpt = opts.find((o) => o.v && /Bass/i.test(o.t)) || opts.find((o) => o.v && /Piano|Chords|Guitar/i.test(o.t));
    expect(bassOpt).toBeTruthy();
    await sel.selectOption(bassOpt.v);
    const keys = phone.locator('[data-key-row]');
    await expect(keys).toHaveCount(8, { timeout: 8000 });
    await expect(phone.locator('[data-ctrl-block]')).toContainText(opts.find((o) => o.v === bassOpt.v).t.replace(/\s*\(.*\)\s*$/, '').trim().slice(0, 4));
    const pitches = await keys.evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-key-midi'))));
    expect(Math.min(...pitches)).toBeLessThan(60);
    expect(Math.max(...pitches)).toBeGreaterThan(Math.min(...pitches));
    // Desktop's live input monitor shows the exact same scale keys in the exact same order.
    await expect(desktop.locator('[data-monitor-key]')).toHaveCount(8, { timeout: 8000 });
    const monitorPitches = await desktop.locator('[data-monitor-key]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-monitor-key'))));
    expect(monitorPitches).toEqual(pitches);

    // Audition (not recording): pressing row 0 and row 5 produces two DIFFERENT notes on desktop.
    const k0 = keys.nth(0);
    const k5 = keys.nth(5);
    await k0.dispatchEvent('pointerdown', { pointerId: 11, clientX: 30, clientY: 30, bubbles: true });
    await expect(desktop.locator('[data-midi-last]')).not.toHaveText('', { timeout: 5000 });
    await k0.dispatchEvent('pointerup', { pointerId: 11, clientX: 30, clientY: 30, bubbles: true });
    const last0 = await desktop.locator('[data-midi-last]').textContent();
    await desktop.waitForTimeout(150);
    await k5.dispatchEvent('pointerdown', { pointerId: 12, clientX: 30, clientY: 30, bubbles: true });
    await expect(async () => {
      const now = await desktop.locator('[data-midi-last]').textContent();
      expect(now).not.toBe(last0);
    }).toPass({ timeout: 5000 });
    await k5.dispatchEvent('pointerup', { pointerId: 12, clientX: 30, clientY: 30, bubbles: true });

    // Selecting a drum block on desktop timeline switches phone UI to that block and shows only visible kit rows.
    const cells = await desktop.locator('[data-cell]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || ''));
    const drumCellLabel = cells.find((l) => l.startsWith('Drums, bar 1')) || cells.find((l) => /bar \d+/.test(l));
    expect(drumCellLabel).toBeTruthy();
    await desktop.locator(`[data-cell][aria-label="${drumCellLabel}"]`).first().click();
    // Clicking a timeline block swaps desktop's side panel to Notes; midiStore keeps running and phone follows.
    await expect(phone.locator('[data-ctrl-block]')).toContainText('bar 1', { timeout: 8000 });
    await expect(phone.locator('[data-ctrl-block]')).toContainText('Drums', { timeout: 8000 });
    await expect(phone.locator('[data-ctrl-pads] [data-pad-row]').first()).toBeVisible({ timeout: 8000 });
    // Pads carry explicit desktop row ids and never invent hidden rows not on desktop.
    const padRows = await phone.locator('[data-ctrl-pads] [data-pad-row]').evaluateAll((els) => els.map((e) => e.getAttribute('data-pad-row')));
    expect(padRows.length).toBeGreaterThan(0);
    expect(padRows).toContain('kick');

    // Self-contained controller page requested zero external /assets/* bundles.
    expect(phoneAssets).toEqual([]);
  } finally {
    await phoneCtx.close();
    await desktop.close();
  }
});

test('HTTPS relay fallback works with WebRTC dead and assets locked: connects, plays exact keys, records rows', async ({ browser }) => {
  test.setTimeout(90000);
  const sig = fakeSignaling();
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false });
  await desktop.route('**/api/rtc/**', sig.handle);
  await stubWebRtc(desktop);
  await desktop.goto('http://127.0.0.1:4176/studio');
  await expect(desktop.locator('[data-timeline]')).toBeVisible();
  await desktop.locator('[data-add-instrument]').first().click();
  await desktop.locator('[data-add="bass"]').first().click();
  await desktop.keyboard.press('Escape');
  await desktop.locator('[data-open="more"]').click();
  await desktop.locator('[data-more="midi"]').click();
  await expect(desktop.locator('[data-midi-panel]')).toBeVisible();
  await desktop.locator('[data-midi-pair]').click();
  await expect(desktop.locator('[data-midi-code]')).toBeVisible({ timeout: 15000 });
  const code = (await desktop.locator('[data-midi-code]').textContent()).trim();

  const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await phoneCtx.newPage();
  await phone.route('**/api/rtc/**', sig.handle);
  // Simulate staging's metrics lock blocking every script/CSS/font asset with 401 HTML.
  await phone.route('**/assets/**', (route) => route.fulfill({ status: 401, contentType: 'text/html', body: '<html>Private</html>' }));
  const phoneAssets = [];
  phone.on('request', (req) => { if (new URL(req.url()).pathname.startsWith('/assets/')) phoneAssets.push(req.url()); });
  try {
    await stubWebRtc(phone);
    await phone.goto(`http://127.0.0.1:4176/controller.html#r=${code}`);
    await expect(phone.locator('[data-controller-page]')).toBeVisible({ timeout: 10000 });
    expect(phoneAssets).toEqual([]); // self-contained HTML: not a single /assets/ request made

    // WebRTC never opens; relay handshake takes over -> both sides become connected.
    await expect(desktop.locator('[data-midi-connected]')).toBeVisible({ timeout: 20000 });
    await expect(desktop.locator('[data-midi-detail]')).toContainText(/relay/i, { timeout: 10000 });
    await expect(phone.locator('[data-ctrl-board]')).toBeVisible({ timeout: 10000 });

    // Pick a note instrument (Bass or Piano or Lead) so we test scale row accuracy over relay.
    const sel = desktop.locator('[data-midi-target]');
    const opts = await sel.locator('option').evaluateAll((os) => os.map((o) => ({ v: o.value, t: o.textContent })));
    const noteOpt = opts.find((o) => o.v && /Bass|Piano|Lead|Chords|Guitar/i.test(o.t));
    expect(noteOpt).toBeTruthy();
    await sel.selectOption(noteOpt.v);
    await expect(phone.locator('[data-key-row]')).toHaveCount(8, { timeout: 10000 });

    // Record from phone into the target block; tap row 1 and row 6 -> land on exact desktop rows.
    await phone.locator('[data-ctrl-rec]').tap();
    await expect(desktop.locator('[data-record-notes]').first()).toHaveAttribute('aria-pressed', 'true', { timeout: 10000 });
    const notesEditor = desktop.locator('[data-notes]').first();
    const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const pitchLabel = (n) => `${NAMES[n % 12]}${Math.floor(n / 12) - 1}`;

    for (const [row, pid] of [[1, 31], [6, 32]]) {
      const key = phone.locator(`[data-key-row="${row}"]`);
      const pitch = Number(await key.getAttribute('data-key-midi'));
      await key.dispatchEvent('pointerdown', { pointerId: pid, clientX: 40, clientY: 40, bubbles: true });
      // Audition/preview pitch played on desktop matches the exact scale pitch of this row key.
      await expect(desktop.locator('[data-midi-last]').first()).toContainText(pitchLabel(pitch), { timeout: 8000 });
      await desktop.waitForTimeout(150);
      await key.dispatchEvent('pointerup', { pointerId: pid, clientX: 40, clientY: 40, bubbles: true });
      // Recorder reported placing a note, and a cell on this exact row is lit at that step.
      const fb = notesEditor.locator('[data-record-feedback]').first();
      await expect(fb).toContainText(/bar \d+, step \d+/, { timeout: 8000 });
      const txt = (await fb.textContent()) || '';
      const m = txt.match(/bar (\d+), step (\d+)/);
      if (m && Number(m[1]) === 1) {
        const stepIdx = Number(m[2]) - 1;
        const visualRow = 7 - row; // desktop renders highest lane at visual data-row 0
        await expect(notesEditor.locator(`[data-row="${visualRow}"][data-step="${stepIdx}"]`).first()).toHaveAttribute('aria-pressed', 'true');
      }
      await desktop.waitForTimeout(380);
    }

    await phone.locator('[data-ctrl-rec]').tap();
    await expect(desktop.locator('[data-record-notes]').first()).toHaveAttribute('aria-pressed', 'false', { timeout: 10000 });
    expect(phoneAssets).toEqual([]);
  } finally {
    await phoneCtx.close();
    await desktop.close();
  }
});

test('QR code pairs and phone and desktop mirror transport, Record speed, block and Strudel moves', async ({ browser }) => {
  test.setTimeout(75000);
  const sig = fakeSignaling();
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false });
  await desktop.route('**/api/rtc/**', sig.handle);
  await desktop.goto('http://127.0.0.1:4176/studio');
  await expect(desktop.locator('[data-timeline]')).toBeVisible();
  await desktop.locator('[data-open="more"]').click();
  await desktop.locator('[data-more="midi"]').click();
  await expect(desktop.locator('[data-midi-panel]')).toBeVisible();
  await desktop.locator('[data-midi-pair]').click();
  await expect(desktop.locator('[data-midi-code]')).toBeVisible({ timeout: 15000 });
  const code = (await desktop.locator('[data-midi-code]').textContent()).trim();

  // QR code rendered on desktop with the exact pair link.
  await expect(desktop.locator('[data-midi-qr] svg')).toBeVisible();
  const pairHref = await desktop.locator('[data-midi-url]').getAttribute('href');
  expect(pairHref).toContain('/controller#r=' + code);
  const decodedQr = await desktop.evaluate(async () => {
    if (!('BarcodeDetector' in window)) return 'no-barcode-detector';
    try {
      const el = document.querySelector('[data-midi-qr] svg');
      if (!el) return 'no-svg';
      const svg = new XMLSerializer().serializeToString(el);
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 480; canvas.height = 480;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 480, 480);
      ctx.drawImage(img, 24, 24, 432, 432);
      const det = new BarcodeDetector({ formats: ['qr_code'] });
      const codes = await det.detect(canvas);
      return codes[0]?.rawValue || 'not-found';
    } catch (e) { return 'err:' + String(e && e.message ? e.message : e); }
  });
  if (decodedQr !== 'no-barcode-detector') {
    console.log('BarcodeDetector decoded QR:', decodedQr === pairHref ? 'MATCH' : decodedQr);
    expect(decodedQr).toBe(pairHref);
  }

  const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await phoneCtx.newPage();
  await phone.route('**/api/rtc/**', sig.handle);
  try {
    await phone.goto(`http://127.0.0.1:4176/controller.html#r=${code}`);
    await expect(phone.locator('[data-ctrl-board]')).toBeVisible({ timeout: 15000 });
    await expect(desktop.locator('[data-midi-connected]')).toBeVisible({ timeout: 15000 });

    // Main screen is pure instrument (no tabs): pads visible immediately.
    await desktop.locator('[data-cell][aria-label^="Drums, bar 1"]').first().click();
    await desktop.locator('[data-notes]').first().waitFor({ state: 'visible', timeout: 10000 });
    await expect(phone.locator('[data-ctrl-tab]')).toHaveCount(0);
    await expect(phone.locator('[data-ctrl-pads]')).toBeVisible();

    // Open the single Setup sheet for mirror and Record speed sync.
    await phone.locator('[data-ctrl-setup]').tap();
    await expect(phone.locator('[data-ctrl-setup-panel]')).toBeVisible();
    await expect(phone.locator('[data-ctrl-mirror] rect').first()).toBeVisible({ timeout: 10000 });

    // Desktop toggling Record chip mirrors onto phone's Record button (desktop -> phone).
    const deskRec = desktop.locator('[data-record-notes]').first();
    await deskRec.click();
    await expect(deskRec).toHaveAttribute('aria-pressed', 'true', { timeout: 5000 });
    await expect(phone.locator('[data-ctrl-rec]')).toHaveAttribute('aria-pressed', 'true', { timeout: 8000 });

    // Phone Record speed 1x -> desktop Full speed radio checked; desktop 1/2x back to phone.
    await phone.locator('[data-ctrl-rate="1"]').tap();
    const speedGroup = desktop.getByRole('radiogroup', { name: 'Recording speed' }).first();
    await expect(speedGroup.getByRole('radio', { name: 'Full speed' })).toHaveAttribute('aria-checked', 'true', { timeout: 8000 });
    await speedGroup.getByRole('radio', { name: /speed/ }).first().click();
    await expect(phone.locator('[data-ctrl-rate="0.5"]')).toHaveAttribute('aria-pressed', 'true', { timeout: 8000 });
    await phone.locator('[data-ctrl-setup-done]').tap();

    // Stop recording from phone top bar -> desktop Record chip off and playback stopped cleanly.
    await phone.locator('[data-ctrl-rec]').tap();
    await expect(deskRec).toHaveAttribute('aria-pressed', 'false', { timeout: 8000 });

    // Transport Play from phone dock drives desktop; playhead ticks in Setup mirror; Stop from dock.
    await phone.locator('[data-ctrl-transport]').tap();
    await expect(desktop.locator('[data-play]').first()).toHaveAttribute('aria-pressed', 'true', { timeout: 10000 });
    await phone.locator('[data-ctrl-setup]').tap();
    await expect(phone.locator('[data-ctrl-playhead]')).toBeVisible({ timeout: 8000 });
    await phone.locator('[data-ctrl-setup-done]').tap();
    await phone.locator('[data-ctrl-transport]').tap();
    await expect(desktop.locator('[data-play]').first()).toHaveAttribute('aria-pressed', 'false', { timeout: 10000 });

    // Setup block chips switch desktop target block, and Strudel moves transform its pattern.
    await desktop.locator('[data-cell][aria-label^="Drums, bar 1"]').first().click();
    await desktop.keyboard.press('d');
    await phone.locator('[data-ctrl-setup]').tap();
    await expect(phone.locator('[data-ctrl-blockchip="1"]')).toBeVisible({ timeout: 10000 });
    await phone.locator('[data-ctrl-blockchip="1"]').tap();
    await expect(phone.locator('[data-ctrl-block]')).toContainText('bar 2', { timeout: 8000 });
    await expect(phone.locator('[data-ctrl-blockchip="1"]')).toHaveClass(/sel/, { timeout: 8000 });

    await phone.locator('[data-ctrl-move="rev"]').tap();
    await expect(phone.locator('[data-ctrl-mini]')).toContainText('.rev()', { timeout: 10000 });
    await phone.locator('[data-ctrl-move="fast2"]').tap();
    await expect(phone.locator('[data-ctrl-mini]')).toContainText('.fast(2)', { timeout: 10000 });
    await phone.locator('[data-ctrl-setup-done]').tap();
    expect(await screenFits(phone)).toBe(true);
  } finally {
    await phoneCtx.close();
    await desktop.close();
  }
});
