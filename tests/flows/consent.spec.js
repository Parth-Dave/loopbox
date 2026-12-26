/* The analytics cookies question and the Privacy switch (docs/redesign/21-cookie-consent.md,
   consent-board.html). An automated browser is never asked, so each test here poses as an ordinary
   browser; requests to Google are stopped and only recorded, so the tests send nothing to Google. */
const { test, expect } = require('@playwright/test');
const { isPhone, press } = require('./helpers');

const TAG = 'googletagmanager.com/gtm.js?id=GTM-TLWJSHCM';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
});

/** Stops every request to Google and returns the list of what was asked for. */
async function stopGoogle(page) {
  const asked = [];
  await page.route(/googletagmanager\.com|google-analytics\.com/, (route) => {
    asked.push(route.request().url());
    return route.abort();
  });
  return asked;
}

test('home: the question waits for an answer, steps aside for a panel, and No thanks keeps Google off', async ({ page }, info) => {
  const asked = await stopGoogle(page);
  await page.goto('/');
  const card = page.locator('[data-consent]');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Can we use analytics cookies?');

  // An open panel hides the question; closing it brings the question back.
  await press(page, info, page.locator('[data-privacy]'));
  await expect(page.locator('[data-privacy-panel]')).toBeVisible();
  await expect(card).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-privacy-panel]')).toBeHidden();
  await expect(card).toBeVisible();

  await press(page, info, card.locator('[data-consent-no]'));
  await expect(card).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('loopbox.consent'))).toBe('no');

  await page.reload();
  await page.waitForTimeout(500);
  await expect(card).toBeHidden();
  await press(page, info, page.locator('[data-privacy]'));
  const setting = page.locator('[data-consent-setting]');
  await expect(setting.getByRole('radio', { name: 'Off' })).toBeChecked();
  expect(asked.filter((u) => u.includes(TAG))).toEqual([]);
});

test('Studio: the question sits above the play row; Allow loads the tag, and Privacy turns it off', async ({ page }, info) => {
  const asked = await stopGoogle(page);
  await page.goto('/studio');
  const card = page.locator('[data-consent]');
  await expect(card).toBeVisible();
  if (isPhone(info)) {
    const c = await card.boundingBox();
    const d = await page.locator('[data-dock]').boundingBox();
    expect(c.y + c.height).toBeLessThanOrEqual(d.y);
  }
  expect(asked.filter((u) => u.includes(TAG))).toEqual([]);

  await press(page, info, card.locator('[data-consent-yes]'));
  await expect(card).toBeHidden();
  await expect.poll(() => asked.filter((u) => u.includes(TAG)).length).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem('loopbox.consent'))).toBe('yes');

  // A later visit loads the tag straight away, without asking.
  await page.reload();
  await expect.poll(() => asked.filter((u) => u.includes(TAG)).length).toBe(2);
  await expect(card).toBeHidden();

  // Privacy (home footer) turns it off and stops Google Analytics on this page.
  await page.goto('/');
  await press(page, info, page.locator('[data-privacy]'));
  const setting = page.locator('[data-consent-setting]');
  await expect(setting.getByRole('radio', { name: 'On' })).toBeChecked();
  await press(page, info, setting.getByRole('radio', { name: 'Off' }));
  expect(await page.evaluate(() => localStorage.getItem('loopbox.consent'))).toBe('no');
  expect(await page.evaluate(() => window['ga-disable-G-S3N9LZ8BQH'])).toBe(true);
});
