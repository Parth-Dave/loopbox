/* Flow checks for Strudel block code inside the block's Steps | Code inspector and Learn's Strudel line.
   Runs at phone size with touch and desktop size with a mouse (playwright.flows.config.js). */
const { test, expect } = require('@playwright/test');
const { isPhone, openApp, block, press, panel, needsSound } = require('./helpers');

const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

async function openStrudelCodePanel(page, info) {
  if (isPhone(info)) {
    const dots = page.getByRole('button', { name: 'More for this block' });
    if (await dots.isVisible().catch(() => false)) await dots.tap();
    else await block(page, 'Drums', 1).dispatchEvent('contextmenu');
  } else {
    await block(page, 'Drums', 1).click({ button: 'right' });
  }
  const menu = panel(page, 'block-menu');
  await expect(menu).toBeVisible();
  await press(page, info, menu.getByRole('button', { name: 'Strudel code' }));
  // One editor home: the notes inspector on desktop, the notes sheet on a phone.
  const codePanel = page.locator('[data-block-code-panel]').last();
  await expect(codePanel).toBeVisible({ timeout: 10000 });
  await expect(codePanel.locator('[data-code-text]')).toBeVisible();
  return codePanel;
}

test('Block Strudel code: starters, valid code plays and persists, invalid keeps last code, back to steps view', async ({ page, context }, info) => {
  await openApp(page);
  await needsSound(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});

  const codePanel = await openStrudelCodePanel(page, info);
  expect(await fits(page)).toBe(true);
  // No floating 776px popover: the code lives inside the block's notes inspector or sheet.
  await expect(page.locator('[data-panel="block-code"]')).toHaveCount(0);

  const firstStarter = codePanel.locator('[data-starter]').first();
  await expect(firstStarter).toBeVisible();
  await press(page, info, firstStarter);
  await expect(codePanel.locator('[data-code-error]')).toHaveCount(0);

  const area = codePanel.locator('[data-code-text]');
  await area.fill('s("bd(3,8)")');
  await expect(codePanel.locator('[data-code-error]')).toHaveCount(0);

  await area.fill('s("bd").struct(window.x)');
  await expect(codePanel.locator('[data-code-error]')).toBeVisible();
  await area.fill('s("bd(3,8)")');
  await expect(codePanel.locator('[data-code-error]')).toHaveCount(0);

  // Steps switch returns to the block's notes grid so we can press Play cleanly.
  await press(page, info, page.locator('[data-nmode="steps"]').last());
  await press(page, info, page.locator('[data-play]').first());
  await expect(page.locator('[data-play]').first()).toHaveAttribute('aria-pressed', 'true');
  await press(page, info, page.locator('[data-play]').first());

  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.locator('[data-timeline]')).toBeVisible();
  const reopened = await openStrudelCodePanel(page, info);
  await expect(reopened.locator('[data-code-text]')).toHaveValue('s("bd(3,8)")');

  // Back to steps converts back to the saved grid and returns the inspector to Steps view.
  await press(page, info, reopened.locator('[data-code-steps]').first());
  await expect(page.locator('[data-nmode="steps"]').last()).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('[data-code-steps]')).toHaveCount(0);
  expect(await fits(page)).toBe(true);
});

async function openLesson(page, info, id) {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/learn');
  await expect(page.getByRole('heading', { name: 'Learn to make music' })).toBeVisible();
  const folded = page.locator('button.tp-h[aria-expanded="false"]');
  for (let i = 0; i < 10 && (await folded.count()); i++) await press(page, info, folded.first());
  const row = page.locator(`[data-lesson-row="${id}"]`);
  await expect(row).toBeVisible();
  await press(page, info, row);
  await expect(page.locator(`[data-lesson="${id}"]`)).toBeVisible();
}

test('Learn shows the live Strudel pattern of the lesson and fits phone and desktop', async ({ page, context }, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await openLesson(page, info, 'drum-kit');
  await press(page, info, page.locator('[data-next]').first());
  const box = page.locator('[data-learn-strudel]').first();
  await expect(box).toBeVisible();
  const codes = box.locator('[data-strudel-code]');
  expect(await codes.count()).toBeGreaterThan(0);
  const firstText = (await codes.first().textContent()).trim();
  expect(firstText).toMatch(/s\(|note\(|stack\(|n\(/);
  expect(await fits(page)).toBe(true);

  await press(page, info, box.locator('[data-strudel-copy]').first());

  await press(page, info, page.locator('[data-next]').first());
  const showMe = page.locator('[data-show-me]').first();
  if (await showMe.count()) {
    await press(page, info, showMe);
    await expect(page.locator('[data-learn-strudel]').first()).toBeVisible();
  }
  expect(await fits(page)).toBe(true);
});

test('Pattern moves apply Strudel transforms with queryArc preview, and Notes Code switch opens inline editor', async ({ page }, info) => {
  test.setTimeout(45000);
  await openApp(page);
  await needsSound(page);

  const codePanel = await openStrudelCodePanel(page, info);
  await expect(codePanel.locator('[data-code-events]')).toBeVisible();
  const eventText = await codePanel.locator('.arc-cap').textContent();
  expect(eventText).toMatch(/\d+ events/);

  await press(page, info, codePanel.locator('[data-move="fast2"]'));
  await expect(codePanel.locator('[data-code-text]')).toHaveValue(/\.fast\(2\)/);
  await expect(codePanel.locator('[data-code-error]')).toHaveCount(0);

  await press(page, info, codePanel.locator('[data-move="euclid38"]'));
  await expect(codePanel.locator('[data-code-text]')).toHaveValue(/\.euclid\(3, 8\)/);
  await expect(codePanel.locator('[data-code-error]')).toHaveCount(0);

  // Switch to Steps in the header toolbar and back to Code via the header Code toggle.
  await press(page, info, page.locator('[data-nmode="steps"]').last());
  await expect(page.locator('[data-code-text]')).toHaveCount(0);
  await press(page, info, page.locator('[data-notes-strudel]').last());
  await expect(page.locator('[data-block-code-panel] [data-code-text]').last()).toBeVisible({ timeout: 10000 });
  expect(await fits(page)).toBe(true);
});
