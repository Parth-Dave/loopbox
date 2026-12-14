/* Shared steps for the flow tests. Touch gestures are sent as real touch input,
   so the app's own gesture recogniser is what is being tested. */
const { expect } = require('@playwright/test');

const isPhone = (testInfo) => testInfo.project.name === 'phone';

/** Skips a flow that needs sound where the browser has none: Playwright's WebKit for Windows lacks Web Audio. */
async function needsSound(page) {
  const { test } = require('@playwright/test');
  test.skip(!(await page.evaluate(() => 'AudioContext' in window || 'webkitAudioContext' in window)), 'this browser build has no Web Audio');
}

async function openApp(page, hash = '') {
  await page.goto('/studio' + hash);
  if (!hash) await expect(page.locator('[data-timeline]')).toBeVisible();
}

/** A block or empty slot, by what a screen reader calls it: block(page, 'Drums', 1). */
function block(page, instrument, bar) {
  return page.locator(`[data-cell][aria-label^="${instrument}, bar ${bar}"]`);
}

async function press(page, testInfo, locator) {
  if (isPhone(testInfo)) await locator.tap();
  else await locator.click();
}

async function centre(locator) {
  const b = await locator.boundingBox();
  if (!b) throw new Error('element is not on screen');
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

async function touch(page) {
  if (page.context().browser()?.browserType().name() !== 'chromium') return pagePointer(page);
  if (!page.__cdp) page.__cdp = await page.context().newCDPSession(page);
  const send = (type, x, y) =>
    page.__cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(x), y: Math.round(y) }] });
  return { start: (x, y) => send('touchStart', x, y), move: (x, y) => send('touchMove', x, y), end: () => send('touchEnd') };
}

/** WebKit and Firefox have no touch input to drive from outside, so a finger is made in the
    page: touch pointer events sent to the element under the first point, which keeps them as
    a captured pointer would. The app's gesture recogniser reads pointer events. */
function pagePointer(page) {
  const send = (type, x, y) =>
    page.evaluate(
      ([type, x, y]) => {
        const w = window;
        if (type === 'pointerdown') w.__finger = { target: document.elementFromPoint(x, y) };
        const f = w.__finger;
        if (!f || !f.target) return;
        if (x != null) Object.assign(f, { x, y });
        const down = type !== 'pointerup';
        f.target.dispatchEvent(
          new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 9, pointerType: 'touch', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: down ? 1 : 0, clientX: f.x, clientY: f.y }),
        );
        if (!down) w.__finger = null;
      },
      [type, x ?? null, y ?? null],
    );
  return { start: (x, y) => send('pointerdown', x, y), move: (x, y) => send('pointermove', x, y), end: () => send('pointerup') };
}

/** Rest a finger on something for longer than the hold time, then lift. */
async function hold(page, locator) {
  const { x, y } = await centre(locator);
  const t = await touch(page);
  await t.start(x, y);
  await page.waitForTimeout(520);
  await t.end();
}

/** A hold by a real fingertip, which drifts a few pixels while it rests ([dx, dy] steps before and after the hold time). */
async function driftHold(page, locator, before, after) {
  const { x, y } = await centre(locator);
  const t = await touch(page);
  await t.start(x, y);
  for (const [dx, dy] of before) {
    await page.waitForTimeout(40);
    await t.move(x + dx, y + dy);
  }
  await page.waitForTimeout(520);
  for (const [dx, dy] of after) {
    await page.waitForTimeout(40);
    await t.move(x + dx, y + dy);
  }
  await t.end();
}

/** A quick upward stroke. */
async function flickUp(page, locator) {
  const { x, y } = await centre(locator);
  const t = await touch(page);
  await t.start(x, y);
  for (const dy of [10, 22, 36, 48]) await t.move(x, y - dy);
  await t.end();
}

/** Hold, then drag to another element and let go. */
async function holdDrag(page, from, to) {
  const a = await centre(from);
  const b = await centre(to);
  const t = await touch(page);
  await t.start(a.x, a.y);
  await page.waitForTimeout(520);
  for (let i = 1; i <= 6; i++) {
    await t.move(a.x + ((b.x - a.x) * i) / 6, a.y + ((b.y - a.y) * i) / 6);
    await page.waitForTimeout(20);
  }
  await t.end();
}

async function mouseDrag(page, from, to) {
  const a = await centre(from);
  const b = await centre(to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(a.x + ((b.x - a.x) * i) / 6, a.y + ((b.y - a.y) * i) / 6);
  await page.mouse.up();
}

/** Drag inside one element between two points given as fractions of its box (x right, y down); a finger on a phone, the mouse on desktop. */
/** A sheet may still be sliding up: wait until the thing stops moving before aiming at it. Returns its box. */
async function steady(page, locator) {
  // Two still readings in a row: a slow engine (WebKit) can pause a slide for one frame.
  let b = await locator.boundingBox();
  let stillFor = 0;
  for (let i = 0; i < 30 && b; i++) {
    await page.waitForTimeout(50);
    const n = await locator.boundingBox();
    stillFor = n && Math.abs(n.x - b.x) < 0.5 && Math.abs(n.y - b.y) < 0.5 ? stillFor + 1 : 0;
    b = n;
    if (stillFor >= 2) break;
  }
  return b;
}

async function dragIn(page, testInfo, locator, from, to) {
  const b = await steady(page, locator);
  if (!b) throw new Error('element is not on screen');
  const at = ([fx, fy]) => ({ x: b.x + fx * b.width, y: b.y + fy * b.height });
  const a = at(from);
  const z = at(to);
  const steps = 8;
  if (isPhone(testInfo)) {
    const t = await touch(page);
    await t.start(a.x, a.y);
    for (let i = 1; i <= steps; i++) await t.move(a.x + ((z.x - a.x) * i) / steps, a.y + ((z.y - a.y) * i) / steps);
    await t.end();
    // Chrome's touch emulation drops the first tap after an emulated drag, even one over plain text
    // (checked 2026-11-15), so spend that tap somewhere harmless: the empty top-left corner, or with
    // a sheet up its own top-left corner (a press outside a sheet closes it).
    await page.waitForTimeout(50);
    const sheet = await page.locator('[data-panel]').first().boundingBox().catch(() => null);
    if (sheet) await page.touchscreen.tap(sheet.x + 6, sheet.y + 6);
    else await page.touchscreen.tap(2, 2);
  } else {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    for (let i = 1; i <= steps; i++) await page.mouse.move(a.x + ((z.x - a.x) * i) / steps, a.y + ((z.y - a.y) * i) / steps);
    await page.mouse.up();
  }
}

/** Add an instrument through the app's own control. */
async function addInstrument(page, testInfo, id) {
  await press(page, testInfo, page.locator('[data-add-instrument]'));
  await press(page, testInfo, page.locator(`[data-add="${id}"]`));
}

async function addBar(page, testInfo) {
  await press(page, testInfo, page.locator('[data-add-bar]'));
}

/** A setting of the whole song: press the song's name, then its row in the song's panel (A3). */
async function openSongRow(page, testInfo, row) {
  await press(page, testInfo, page.locator('[data-song-title]'));
  await press(page, testInfo, page.locator(`[data-song-row="${row}"]`));
}

/** An instrument's panel, opened by pressing its name (A1). On a phone a sheet already up is closed first. */
async function openInstrument(page, testInfo, name) {
  const up = page.locator('[data-instrument-panel] .done');
  if (isPhone(testInfo) && (await up.count())) await press(page, testInfo, up);
  await press(page, testInfo, page.locator('[data-track]', { hasText: name }).first());
  const inst = page.locator('[data-instrument-panel]');
  await inst.waitFor();
  return inst;
}

/** Switch the song rows between blocks and faders (A2). */
async function showView(page, testInfo, view) {
  if (isPhone(testInfo)) {
    const sw = page.locator('[data-view-switch]');
    if ((await sw.textContent()).trim().toLowerCase().includes(view)) await press(page, testInfo, sw);
  } else {
    await press(page, testInfo, page.locator(`[data-view="${view}"]`));
  }
}

/** The toast on screen (not one that is fading out). */
const toast = (page) => page.locator('[data-message]:not([inert])');
const panel = (page, id) => page.locator(`[data-panel="${id}"]`);
const counter = (page) => page.locator('[data-counter]');

module.exports = { needsSound, touch, steady, isPhone, openApp, block, press, hold, driftHold, flickUp, holdDrag, mouseDrag, dragIn, addInstrument, addBar, toast, panel, counter, openSongRow, openInstrument, showView };
