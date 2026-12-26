/* Patterns & Strudel Learn route: area filter, interactive code lessons, multi-cycle preview and project walk. */
const { test, expect } = require('@playwright/test');
const { isPhone, press } = require('./helpers');

const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

async function freshLearn(page) {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/learn');
  await expect(page.getByRole('heading', { name: 'Learn to make music' })).toBeVisible();
}

async function showMeUntilMet(page, info) {
  for (let i = 0; i < 30; i++) {
    if ((await page.locator('[data-met="false"]').count()) === 0) return;
    await press(page, info, page.locator('[data-show-me]'));
  }
  throw new Error('goals did not all tick');
}

async function answerCurrent(page, info) {
  if (await page.locator('[data-feedback="right"], [data-feedback="answer"]').count()) return;
  await press(page, info, page.locator('[data-question] [data-option="0"]').first());
  await press(page, info, page.locator('[data-check]'));
  const show = page.locator('[data-show-answer]');
  if (await show.count()) await press(page, info, show);
  await expect(page.locator('[data-feedback="right"], [data-feedback="answer"]')).toBeVisible();
}

test('Patterns & code route opens Strudel lessons with 3-cycle preview, working goals and Check', async ({ page }, info) => {
  test.setTimeout(90000);
  await freshLearn(page);

  await press(page, info, page.locator('[data-route="patterns"]').first());
  await expect(page.locator('[data-continue]')).toContainText('Rhythm in words');
  await press(page, info, page.locator('[data-continue-go]'));
  await expect(page.locator('[data-lesson="strudel-words"]')).toBeVisible();

  // Listen page has interactive code part with 3 pattern cycles and no duplicate read-only card.
  await expect(page.locator('[data-learn-strudel-part]')).toBeVisible();
  await expect(page.locator('[data-cycle-row]')).toHaveCount(3);
  await expect(page.locator('[data-learn-strudel]')).toHaveCount(0);
  expect(await fits(page)).toBe(true);

  // Walk all pages via Show me and Check to Done.
  for (let guard = 0; guard < 10; guard++) {
    const at = await page.locator('[data-lesson]').getAttribute('data-page-index');
    if (at === '4') break;
    if (at === '2') await showMeUntilMet(page, info);
    if (at === '3' && (await page.locator('[data-question]').count())) {
      for (let q = 0; q < 4; q++) {
        await answerCurrent(page, info);
        if (await page.locator('[data-next]:not([disabled])').count()) break;
      }
    }
    await press(page, info, page.locator('[data-next]'));
  }
  await expect(page.locator('[data-done]')).toContainText('Complete');

  // Also open the multi-cycle alternation lesson directly and check token chips append valid code.
  await page.goto('/learn?lesson=strudel-chance');
  await expect(page.locator('[data-lesson="strudel-chance"]')).toBeVisible();
  await press(page, info, page.locator('[data-tab="2"]'));
  await expect(page.locator('[data-learn-strudel-part]')).toBeVisible();
  const area = page.locator('[data-learn-code]');
  await area.fill('s("bd ~ sd ~")');
  await press(page, info, page.locator('[data-pmove="degrade"]'));
  await expect(area).toHaveValue(/degradeBy/);
  expect(await page.locator('[data-learn-code-error]').count()).toBe(0);
  expect(await fits(page)).toBe(true);
});

test('Wide Learn map area filter narrows to Patterns & Strudel and restores all 6 areas', async ({ page }, info) => {
  test.skip(isPhone(info), 'desktop map filter');
  await freshLearn(page);
  const allRows = page.locator('[data-lesson-row]');
  await expect(allRows).toHaveCount(47);
  await press(page, info, page.locator('[data-topic-filter="patterns"]'));
  await expect(page.locator('[aria-label="Every lesson, by area of music"] [data-area]')).toHaveCount(1);
  await expect(allRows).toHaveCount(6);
  await press(page, info, page.locator('[data-topic-filter="all"]'));
  await expect(allRows).toHaveCount(47);
  expect(await fits(page)).toBe(true);
});
