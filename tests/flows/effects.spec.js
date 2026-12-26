/* TASK-015: effects copied to "the same bar on every instrument" cover that bar, and the notes
   editor stays on the bar being worked on. A 12-bar song with blocks of different lengths and grids. */
const { test, expect } = require('@playwright/test');
const { isPhone, openApp, press, hold, panel, steady, toast } = require('./helpers');

/** Drums: a 4-bar block over bars 9 to 12. Bass: a 2-bar block over 11 to 12, 12 steps a bar.
    Lead: an 8-step block at bar 12. Piano: nothing at bar 12. Written in the app's saved format. */
async function seed(page) {
  await page.evaluate(async () => {
    const lanes = (n, g) => Array.from({ length: n }, (_, d) => Array.from({ length: g }, (_, i) => (i % 4 === d % 4 ? 1 : 0)));
    const drum = (g) => ({ kick: Array.from({ length: g }, (_, i) => (i % 4 === 0 ? 1 : 0)), hat: Array.from({ length: g }, () => 1) });
    const ones = (from, to) => Array.from({ length: to - from }, (_, i) => [from + i, 1]);
    const mk = (id, type, spans, pat) => ({
      id, type, soundName: null, sound: {}, vol: 0, mute: false, solo: false,
      blocks: spans.map(([start, bars, grid], k) => ({ id: `${id}b${k}`, start, bars, on: true, ...(grid ? { grid } : {}), pattern: pat(bars * (grid ?? 16)) })),
    });
    const tracks = [
      mk('dr', 'drums', [...ones(0, 8), [8, 4]], drum),
      mk('ba', 'bass', [...ones(0, 10), [10, 2, 12]], (n) => lanes(8, n)),
      mk('le', 'lead', [...ones(0, 11), [11, 1, 8]], (n) => lanes(8, n)),
      mk('pi', 'piano', ones(0, 11), (n) => lanes(8, n)),
    ];
    const records = tracks.map((t) => ['track:' + t.id, t]);
    records.push(['song', { v: 1, bpm: 120, swing: 0, key: 9, scale: 'minor', prog: [0, 0, 5, 6], guide: true, stepsPerBar: 16, length: 12, mySounds: {}, trackIds: tracks.map((t) => t.id) }]);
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

async function openBass(page, info) {
  await openApp(page);
  await seed(page);
  await page.reload();
  await page.locator('[data-timeline]').evaluate((el) => el.scrollTo(el.scrollWidth, 0));
  const cell = page.locator('[data-cell][aria-label^="Bass, bar 11 to 12"]');
  if (isPhone(info)) {
    await hold(page, cell);
    const ed = panel(page, 'notes');
    await steady(page, ed);
    return ed;
  }
  await cell.click();
  return page.locator('[data-inspector]');
}

const pageSwitch = (ed) => ed.getByRole('radiogroup', { name: 'Steps on screen' });

test('an effect on bar 12 copied to every instrument covers bar 12 on each, and the editor stays on bar 12', async ({ page }, info) => {
  const ed = await openBass(page, info);
  // The page switch names the song's bars; the bass block's second bar is bar 12.
  await expect(pageSwitch(ed).getByRole('radio')).toHaveText(['Bar 11', 'Bar 12']);
  await press(page, info, pageSwitch(ed).getByRole('radio', { name: 'Bar 12' }));
  await expect(ed.locator('[data-add-effect="bar"]')).toHaveText(/Effect on bar 12/i);
  await expect(ed.locator('[data-add-effect="block"]')).toHaveText(/Effect on bars 11–12/i);
  await press(page, info, ed.locator('[data-add-effect="bar"]'));
  await press(page, info, page.locator('[data-effect-picker] [data-effect="echo"]'));
  const fx = page.locator('[data-effect-panel="echo"]');
  await expect(fx.locator('[data-effect-where]')).toContainText('On Bass, bar 12');
  await expect(fx.getByRole('radio', { name: 'Bar 12, Bass' })).toBeChecked();
  // On desktop it opens in the side panel, so bar 12 stays in view.
  if (!isPhone(info)) await expect(page.locator('[data-inspector] [data-effect-panel="echo"]')).toBeVisible();

  const across = fx.locator('[data-copy-across]');
  await expect(across).toContainText(/the same bar 12 on/i);
  await expect(across).toContainText(/Piano has nothing in bar 12/);
  if (!isPhone(info)) {
    // Pointing at "Every instrument" outlines where the copies will land: Drums and Lead.
    await across.locator('[data-copy-to-track="all"]').hover();
    await expect(page.locator('[data-fx-preview]')).toHaveCount(2);
  }
  await press(page, info, across.locator('[data-copy-to-track="all"]'));
  await expect(toast(page)).toContainText('Echo copied to bar 12 of Drums and Lead');
  await expect(across.getByRole('button', { name: 'Copied to every instrument' })).toBeVisible();
  await expect(page.locator('[data-fx-preview]')).toHaveCount(0);

  // Every instrument playing in bar 12 has the echo on bar 12, whatever its block's length or grid.
  await expect(page.locator('[data-cell][aria-label^="Drums, bar 9 to 12"]')).toHaveAttribute('aria-label', /effects: Echo on bar 12$/);
  await expect(page.locator('[data-cell][aria-label^="Bass, bar 11 to 12"]')).toHaveAttribute('aria-label', /effects: Echo on bar 12$/);
  await expect(page.locator('[data-cell][aria-label^="Lead, bar 12"]')).toHaveAttribute('aria-label', /effects: Echo on bar 12$/);
  await expect(page.locator('[data-cell][aria-label^="Piano, bar 12"]')).not.toHaveAttribute('aria-label', /Echo/);

  // Back in the notes, the editor is still on bar 12: adding the effect did not send it to the block's first bar.
  if (isPhone(info)) await press(page, info, page.getByRole('button', { name: 'Back' }));
  else await page.keyboard.press('Escape');
  await expect(pageSwitch(ed).getByRole('radio', { name: 'Bar 12' })).toBeChecked();
  await expect(ed.locator('[data-effect-chip="echo"]')).toBeVisible();
});

test('"Bar 12, every instrument" puts one effect on the whole bar, and a smaller place that wins is named', async ({ page }, info) => {
  const ed = await openBass(page, info);
  await press(page, info, pageSwitch(ed).getByRole('radio', { name: 'Bar 12' }));
  // A muffle on step 3 of bar 12 first, then one on the whole bar.
  await press(page, info, ed.locator('[data-fx-step="14"]'));
  await press(page, info, page.locator('[data-effect-picker] [data-effect="muffle"]'));
  if (isPhone(info)) await press(page, info, page.getByRole('button', { name: 'Back' }));
  else await page.keyboard.press('Escape');
  await press(page, info, ed.locator('[data-add-effect="bar"]'));
  await press(page, info, page.locator('[data-effect-picker] [data-effect="muffle"]'));
  const fx = page.locator('[data-effect-panel="muffle"]');
  const over = fx.locator('[data-effect-over]');
  await expect(over).toContainText('Step 3 of bar 12 has its own Muffle, heard there instead.');

  // Plays on: bar 12, every instrument. One effect; the bar number gets its pill.
  await press(page, info, fx.getByRole('radio', { name: 'Bar 12, every instrument' }));
  await expect(toast(page)).toContainText('Muffle now on bar 12, every instrument');
  await expect(fx.locator('[data-effect-where]')).toContainText('On bar 12, every instrument');
  await expect(page.locator('[data-bar-fx="11"]')).toBeVisible();

  // The step's own one still wins there; "Use this one" takes it off, and Undo puts it back.
  await expect(over).toContainText('Bass, step 3 of bar 12 has its own Muffle');
  await press(page, info, over.locator('[data-use-this]'));
  await expect(toast(page)).toContainText('The Muffle on Bass, step 3 of bar 12 taken off');
  await expect(over).toHaveCount(0);
  await press(page, info, toast(page).getByRole('button', { name: 'Undo' }));
  await expect(over).toBeVisible();
});
