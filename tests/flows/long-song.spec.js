/* No limits: a 500-bar, 24-instrument song opens, scrolls and edits, and only
   what is on screen is drawn (docs/redesign/02-song-model.md, 04-screens-and-flows.md). */
const { test, expect } = require('@playwright/test');
const { isPhone, openApp, block, press, counter } = require('./helpers');

const BARS = 500;
const TRACKS = 24;

/** Writes a long song straight into the browser's storage, in the app's own saved format. */
async function seed(page) {
  await page.evaluate(
    async ({ bars, tracks }) => {
      const lane = (on) => Array.from({ length: 16 }, (_, i) => (on && i % 4 === 0 ? 1 : 0));
      const ids = [];
      const records = [];
      for (let t = 0; t < tracks; t++) {
        const id = 'seed' + t;
        ids.push(id);
        const blocks = [];
        for (let b = 0; b < bars; b++) {
          blocks.push({ id: `${id}b${b}`, start: b, bars: 1, on: true, pattern: Array.from({ length: 8 }, (_, d) => lane(d === t % 8)) });
        }
        records.push(['track:' + id, { id, type: 'bass', soundName: null, sound: { wave: 'sawtooth' }, vol: 0, mute: false, solo: false, blocks }]);
      }
      records.push(['song', { v: 1, bpm: 120, swing: 0, key: 9, scale: 'minor', prog: [0, 0, 5, 6], guide: true, stepsPerBar: 16, length: bars, mySounds: {}, trackIds: ids }]);
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('loopbox', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('song');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      await new Promise((resolve, reject) => {
        const tx = db.transaction('song', 'readwrite');
        for (const [key, value] of records) tx.objectStore('song').put(value, key);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    },
    { bars: BARS, tracks: TRACKS },
  );
}

test('a 500-bar, 24-instrument song opens, scrolls and edits', async ({ page }, info) => {
  await openApp(page);
  await seed(page);
  await page.reload();
  await expect(counter(page)).toHaveAttribute('aria-label', `Bar 1 of ${BARS}`);

  // Only what is on screen is drawn: far fewer than the 12,000 blocks in the song.
  const drawn = await page.locator('[data-cell]').count();
  expect(drawn).toBeGreaterThan(0);
  expect(drawn).toBeLessThan(600);

  // Scroll to the far corner; the last bar and last instrument are there.
  const started = Date.now();
  await page.locator('[data-timeline]').evaluate((el) => el.scrollTo(el.scrollWidth, el.scrollHeight));
  const last = block(page, `Bass ${TRACKS}`, BARS);
  await expect(last).toBeVisible();
  expect(Date.now() - started).toBeLessThan(2000);
  expect(await page.locator('[data-cell]').count()).toBeLessThan(600);
  // The bar numbers and names stayed in place.
  await expect(page.locator(`[data-bar="${BARS - 1}"]`)).toBeVisible();

  // Editing still works out here.
  if (isPhone(info)) await last.tap();
  else {
    await last.click();
    await page.keyboard.press('m');
  }
  await expect(last).toHaveAttribute('aria-pressed', 'false');

  // Adding a bar past 500 is allowed.
  await press(page, info, page.locator('[data-add-bar]'));
  await expect(counter(page)).toHaveAttribute('aria-label', `Bar 1 of ${BARS + 1}`);
});
