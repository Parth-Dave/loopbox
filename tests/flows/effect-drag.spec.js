/* TASK-016: effects on a stretch of bars, narrowed again and dragged like blocks
   (docs/redesign/14-effect-ranges-and-drag.md, effect-drag-board.html storyboards A to D).
   The board's song: 8 bars; Drums in two 4-bar blocks, Bass in every bar, Lead over bars 3–4
   and 7–8, Piano over bars 1–4. Bass has a Muffle on all its bars, Lead a Muffle of its own
   (other settings) on bars 3–4, and Drums a Muffle on step 3 of bar 4. */
const { test, expect } = require('@playwright/test');
const { touch, isPhone, openApp, press, hold, panel, steady, toast } = require('./helpers');

async function seed(page) {
  await page.evaluate(async () => {
    const lanes = (n) => Array.from({ length: 8 }, (_, d) => Array.from({ length: n }, (_, i) => (i % 4 === d % 4 ? 1 : 0)));
    const drum = (n) => ({ kick: Array.from({ length: n }, (_, i) => (i % 4 === 0 ? 1 : 0)), hat: Array.from({ length: n }, () => 1) });
    const mk = (id, type, spans, pat, fx, blockFx = {}) => ({
      id, type, soundName: null, sound: {}, vol: 0, mute: false, solo: false,
      ...(fx ? { fx } : {}),
      blocks: spans.map(([start, bars], k) => ({ id: `${id}b${k}`, start, bars, on: true, pattern: pat(bars * 16), ...(blockFx[k] ? { fx: blockFx[k] } : {}) })),
    });
    const tracks = [
      mk('dr', 'drums', [[0, 4], [4, 4]], drum, null, { 0: [{ id: 'dm', type: 'muffle', amount: 0.5, span: { from: 50, to: 51 } }] }),
      mk('ba', 'bass', [0, 1, 2, 3, 4, 5, 6, 7].map((b) => [b, 1]), lanes, [{ id: 'bm', type: 'muffle', amount: 0.5 }]),
      mk('le', 'lead', [[2, 2], [6, 2]], lanes, [{ id: 'lm', type: 'muffle', amount: 0.3, bar: 2, to: 4 }]),
      mk('pi', 'piano', [[0, 4]], lanes),
    ];
    const records = tracks.map((t) => ['track:' + t.id, t]);
    records.push(['song', { v: 1, bpm: 120, swing: 0, key: 9, scale: 'minor', prog: [0, 0, 5, 6], guide: true, stepsPerBar: 16, length: 8, mySounds: {}, trackIds: tracks.map((t) => t.id) }]);
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open('loopbox', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('song');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    await new Promise((res, rej) => {
      const tx = db.transaction('song', 'readwrite');
      for (const [k, v] of records) tx.objectStore('song').put(v, k);
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  });
}

/** Opens the app on the board's song, with the phone's song scrolled to its start. */
async function start(page) {
  await openApp(page);
  await seed(page);
  await page.reload();
  await expect(tabOf(page, 'Bass')).toBeVisible();
}

/** An effect's tab on the song, by the instrument it is on. */
const tabOf = (page, name) => page.locator(`[data-fx-tab][aria-label^="Muffle on ${name}"]`).first();

/** The open effect: a half sheet on a phone, the side panel on desktop (E6). */
async function openTab(page, info, name) {
  await press(page, info, tabOf(page, name));
  const fx = page.locator('[data-effect-panel="muffle"]');
  await expect(fx).toBeVisible();
  if (isPhone(info)) await steady(page, fx);
  else await expect(page.locator('[data-inspector] [data-effect-panel="muffle"]')).toBeVisible();
  await expect(page.locator('[data-fx-open-mark]')).toBeVisible();
  // On a phone the song brings the open mark up above the sheet: wait until it is still.
  await page.waitForTimeout(400);
  await steady(page, page.locator('[data-fx-open-mark]'));
  return fx;
}

async function centre(locator) {
  const b = await locator.boundingBox();
  if (!b) throw new Error('element is not on screen');
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/** Drags from one point to another: a finger on a phone (`holdFirst`: rest until the ring fills),
    the mouse on desktop (`alt`: Alt held as it lets go). `during` runs before letting go. */
async function drag(page, info, a, b, { holdFirst = false, alt = false, during } = {}) {
  const steps = 8;
  if (isPhone(info)) {
    const t = await touch(page);
    await t.start(a.x, a.y);
    if (holdFirst) await page.waitForTimeout(520);
    for (let i = 1; i <= steps; i++) {
      await t.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps);
      await page.waitForTimeout(16);
    }
    if (during) await during();
    await t.end();
    // Chrome's touch emulation drops the first tap after an emulated drag (see helpers.dragIn):
    // spend it on the sheet's title, since a press outside the sheet closes it.
    await page.waitForTimeout(50);
    const title = await page.locator('[data-panel] h2').first().boundingBox().catch(() => null);
    if (title) await page.touchscreen.tap(title.x + 4, title.y + title.height / 2);
    else await page.touchscreen.tap(2, 2);
    return;
  }
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) await page.mouse.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps);
  if (during) await during();
  if (alt) await page.keyboard.down('Alt');
  await page.mouse.move(b.x + 1, b.y);
  await page.mouse.up();
  if (alt) await page.keyboard.up('Alt');
}

/** The middle of a bar on an instrument's row, or (row null) on the bar numbers. */
async function spot(page, row, bar) {
  const num = await page.locator(`[data-bar="${bar - 1}"]`).boundingBox();
  if (!num) throw new Error(`bar ${bar} is not on screen`);
  if (row === null) return { x: num.x + num.width / 2, y: num.y + num.height / 2 };
  const name = await page.locator('[data-track]', { hasText: row }).first().boundingBox();
  return { x: num.x + num.width / 2, y: name.y + name.height / 2 };
}

/** Narrows the open effect with the Bars row: bars `from` to `to`. */
async function setBars(page, info, fx, from, to) {
  const row = fx.locator('[data-effect-bars]');
  for (let i = 0; i < 8; i++) {
    const v = Number(await row.locator('[data-bars-to] [role="spinbutton"]').textContent());
    if (v <= to) break;
    await press(page, info, row.locator('[data-bars-to]').getByRole('button', { name: 'one less' }));
  }
  for (let i = 0; i < 8; i++) {
    const v = Number(await row.locator('[data-bars-from] [role="spinbutton"]').textContent());
    if (v >= from) break;
    await press(page, info, row.locator('[data-bars-from]').getByRole('button', { name: 'one more' }));
  }
  await expect(fx.locator('[data-effect-where]')).toContainText(`On Bass, bars ${from}–${to}`);
}

test('A: stretching an end narrows an effect, and All bars widens it again', async ({ page }, info) => {
  await start(page);
  const fx = await openTab(page, info, 'Bass');
  // Frame 1: the Bars row, all bars, and Take off some bars…; Copy to needs no block.
  await expect(fx.locator('[data-effect-where]')).toContainText('On all of Bass');
  await expect(fx.getByRole('radiogroup', { name: 'Plays on' }).getByRole('radio')).toHaveCount(2);
  const bars = fx.locator('[data-effect-bars]');
  await expect(bars.locator('[data-bars-from] [role="spinbutton"]')).toHaveText('1');
  await expect(bars.locator('[data-bars-to] [role="spinbutton"]')).toHaveText('8');
  await expect(bars.locator('[data-bars-all]')).toHaveAttribute('aria-pressed', 'true');
  await expect(fx.locator('[data-take-off-open]')).toBeVisible();
  await expect(fx.locator('[data-copy-across] [data-copy-to-track]:disabled')).toHaveCount(0);
  await expect(page.locator('[data-fx-end]')).toHaveCount(2);

  // Frame 2 and 5: drag the start end to bar 3; the label and the Bars row follow, then one change.
  const end = page.locator('[data-fx-end="from"]');
  const a = await centre(end);
  const b = await spot(page, 'Bass', 3);
  await drag(page, info, a, { x: b.x - 20, y: a.y }, {
    during: async () => {
      await expect(page.locator('[data-fx-drag-label]')).toHaveText('Bars 3–8');
      await expect(bars.locator('[data-bars-from] [role="spinbutton"]')).toHaveText('3');
    },
  });
  await expect(toast(page)).toContainText('Muffle now on Bass, bars 3–8');
  await expect(fx.locator('[data-effect-where]')).toContainText('On Bass, bars 3–8');
  await expect(fx.getByRole('radio', { name: /Bars 3–8, of Bass/ })).toBeChecked();
  await expect(bars.locator('[data-bars-all]')).not.toHaveAttribute('aria-pressed', 'true');

  // Undo, then the button path: the Bars row.
  await press(page, info, toast(page).getByRole('button', { name: 'Undo' }));
  await expect(fx.locator('[data-effect-where]')).toContainText('On all of Bass');
  await setBars(page, info, fx, 3, 8);
  await press(page, info, bars.locator('[data-bars-all]'));
  await expect(toast(page)).toContainText('Muffle now on all of Bass');
  await expect(fx.locator('[data-effect-where]')).toContainText('On all of Bass');

  if (!isPhone(info)) {
    // Keys on an end: → moves the start a bar.
    await page.locator('[data-fx-end="from"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(toast(page)).toContainText('Muffle now on Bass, bars 2–8');
  }
});

test('A: Take off some bars leaves a gap, with the same settings on both sides', async ({ page }, info) => {
  await start(page);
  const fx = await openTab(page, info, 'Bass');
  await press(page, info, fx.locator('[data-take-off-open]'));
  const take = fx.locator('[data-take-off]');
  // Frame 7: bars 5 to 6 by default, hatched on the song, and the line says what stays.
  await expect(take.locator('[data-gap-from] [role="spinbutton"]')).toHaveText('5');
  await expect(take.locator('[data-gap-to] [role="spinbutton"]')).toHaveText('6');
  await expect(page.locator('[data-fx-gap]')).toBeVisible();
  await expect(take).toContainText('It stays on bars 1–4 and 7–8, with the same settings');
  await press(page, info, take.locator('[data-take-off-go]'));
  await expect(toast(page)).toContainText('Muffle taken off bars 5–6 of Bass; it stays on bars 1–4 and 7–8');
  await expect(page.locator('[data-fx-gap]')).toHaveCount(0);
  await expect(fx.locator('[data-effect-where]')).toContainText('On Bass, bars 1–4');
  // Two pieces, each with its own tab.
  await expect(page.locator('[data-fx-tab][aria-label^="Muffle on Bass"]')).toHaveCount(2);
  await press(page, info, toast(page).getByRole('button', { name: 'Undo' }));
  await expect(fx.locator('[data-effect-where]')).toContainText('On all of Bass');
});

test('B: dragging the tab copies an effect to another instrument, with Move instead', async ({ page }, info) => {
  await start(page);
  const fx = await openTab(page, info, 'Bass');
  await setBars(page, info, fx, 3, 4);
  // Frame 3: hold the tab, drag it to Lead's bar 3. Orange: it replaces Lead's own Muffle.
  const tab = page.locator('[data-fx-tab-open]');
  const a = await centre(tab);
  const b = await spot(page, 'Lead', 3);
  await drag(page, info, a, { x: b.x - 20, y: b.y }, {
    holdFirst: true,
    during: async () => {
      await expect(page.locator('[data-fx-drag-label]')).toContainText('Copy · Lead, bars 3–4');
      await expect(page.locator('[data-fx-drag-label]')).toContainText("replaces Lead's own Muffle there");
      await expect(page.locator('[data-fx-drop]')).toHaveClass(/warn/);
    },
  });
  // Frame 4: it copies; the message offers Move instead and Undo; the Copy to chip shows a tick.
  await expect(toast(page)).toContainText('Muffle copied to Lead, bars 3–4. It replaced the Muffle that was there');
  await expect(toast(page).locator('[data-message-also]')).toHaveText('Move instead');
  await expect(fx.locator('[data-copy-to-track]', { hasText: 'Lead' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-fx-tab-open]')).toBeVisible();
  await expect(page.locator('[data-fx-tab][aria-label^="Muffle on Lead"]')).toHaveCount(1);
  // Move instead: the copy goes, and this one moves there.
  await press(page, info, toast(page).locator('[data-message-also]'));
  await expect(toast(page)).toContainText('Muffle now on Lead, bars 3–4');
  await expect(fx.locator('[data-effect-where]')).toContainText('On Lead, bars 3–4');

  // The button path: Other bars… copies it to bars 7–8 of Lead.
  await press(page, info, fx.locator('[data-copy-other-bars]'));
  await expect(fx.locator('[data-other-start] [role="spinbutton"]')).toHaveText('5');
  await press(page, info, fx.locator('[data-other-start]').getByRole('button', { name: 'one more' }));
  await press(page, info, fx.locator('[data-other-start]').getByRole('button', { name: 'one more' }));
  await press(page, info, fx.locator('[data-copy-other-go]'));
  await expect(toast(page)).toContainText('Muffle copied to Lead, bars 7–8');
});

test('C: onto the bar numbers copies an effect to every instrument, and names what still wins', async ({ page }, info) => {
  await start(page);
  const fx = await openTab(page, info, 'Bass');
  await setBars(page, info, fx, 3, 4);
  const tab = page.locator('[data-fx-tab-open]');
  const a = await centre(tab);
  const b = await spot(page, null, 3);
  await drag(page, info, a, { x: b.x - 20, y: b.y }, {
    holdFirst: true,
    during: async () => {
      await expect(page.locator('[data-fx-drag-label]')).toContainText('Copy · bars 3–4, every instrument');
      await expect(page.locator('[data-fx-drag-label]')).toContainText("Drums' own Muffle on step 3 of bar 4 still wins there");
    },
  });
  await expect(toast(page)).toContainText('Muffle copied to bars 3–4, every instrument');
  await expect(page.locator('[data-bar-fx="2"]')).toBeVisible();
  await expect(page.locator('.cband')).toHaveCount(1);
  if (!isPhone(info)) {
    // Desktop: Alt as you let go moves it instead.
    await press(page, info, toast(page).getByRole('button', { name: 'Undo' }));
    await expect(page.locator('[data-bar-fx]')).toHaveCount(0);
    const a2 = await centre(page.locator('[data-fx-tab-open]'));
    await drag(page, info, a2, { x: b.x - 20, y: b.y }, { alt: true });
    await expect(toast(page)).toContainText('Muffle now on bars 3–4, every instrument');
    await expect(fx.locator('[data-effect-where]')).toContainText('On bars 3–4, every instrument');
    // Esc while dragging changes nothing.
    const a3 = await centre(page.locator('[data-fx-tab-open]'));
    const c = await spot(page, 'Piano', 6);
    await drag(page, info, a3, c, { during: () => page.keyboard.press('Escape') });
    await expect(fx.locator('[data-effect-where]')).toContainText('On bars 3–4, every instrument');
  }
});

test('D: an effect on a block’s notes drags from its rail mark onto another block', async ({ page }, info) => {
  await start(page);
  // Open Drums' Muffle on step 3 of bar 4 from its chip: the row under the song on a phone, the notes on desktop.
  const drums = page.locator('[data-cell][aria-label^="Drums, bar 1 to 4"]');
  await press(page, info, drums);
  const chips = isPhone(info) ? page.locator('[data-block-actions] [data-effect-chip="muffle"]') : page.locator('[data-inspector] [data-effect-chip="muffle"]');
  if (isPhone(info) && (await drums.getAttribute('aria-pressed')) === 'false') await press(page, info, drums);
  await press(page, info, chips.first());
  const fx = page.locator('[data-effect-panel="muffle"]');
  await expect(fx.locator('[data-effect-where]')).toContainText('On Drums, step 3 of bar 4');
  if (isPhone(info)) await steady(page, fx);
  const rail = page.locator('[data-fx-rail-open]');
  await expect(rail).toBeVisible();
  const a = await centre(rail);
  const b = await spot(page, 'Piano', 4);
  await drag(page, info, a, b, {
    holdFirst: true,
    during: async () => {
      await expect(page.locator('[data-fx-drag-label]')).toContainText('Copy · Piano, step 3 of bar 4');
    },
  });
  await expect(toast(page)).toContainText('Muffle copied to step 3 of bar 4 of Piano');
  await expect(toast(page).locator('[data-message-also]')).toHaveText('Move instead');
  // Over an empty slot nothing plays: letting go does nothing.
  const a2 = await centre(page.locator('[data-fx-rail-open]'));
  const c = await spot(page, 'Lead', 2);
  await drag(page, info, a2, c, {
    holdFirst: true,
    during: async () => {
      await expect(page.locator('[data-fx-drag-label]')).toHaveText('Nothing plays here');
    },
  });
  await expect(toast(page)).toContainText('Muffle copied to step 3 of bar 4 of Piano');
});
