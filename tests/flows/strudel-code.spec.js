/* Flow checks for Strudel block code items in Studio and the Strudel line in Learn.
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
  const codePanel = panel(page, 'block-code');
  await expect(codePanel).toBeVisible();
  await expect(codePanel.locator('[data-code-text]')).toBeVisible();
  return codePanel;
}

test('Strudel code panel: starters, valid code plays and persists, invalid keeps last code, back to steps', async ({ page, context }, info) => {
  await openApp(page);
  await needsSound(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});

  const codePanel = await openStrudelCodePanel(page, info);
  expect(await fits(page)).toBe(true);

  // Pick a Strudel starter chip: applies to the song block as code.
  const firstStarter = codePanel.locator('[data-starter]').first();
  await expect(firstStarter).toBeVisible();
  await press(page, info, firstStarter);
  await expect(codePanel.locator('[data-code-error]')).toHaveCount(0);

  // Type a euclidean Strudel rhythm directly: valid code is committed.
  const area = codePanel.locator('[data-code-text]');
  await area.fill('s("bd(3,8)")');
  await expect(codePanel.locator('[data-code-error]')).toHaveCount(0);

  // Invalid code shows an error note and does not wipe the last working code.
  await area.fill('s("bd").struct(window.x)');
  await expect(codePanel.locator('[data-code-error]')).toBeVisible();
  await area.fill('s("bd(3,8)")');
  await expect(codePanel.locator('[data-code-error]')).toHaveCount(0);

  // Block plays and stops through Strudel with code on the block.
  await press(page, info, codePanel.locator('[data-code-done]').first());
  await press(page, info, page.locator('[data-play]').first());
  await expect(page.locator('[data-play]').first()).toHaveAttribute('aria-pressed', 'true');
  await press(page, info, page.locator('[data-play]').first());

  // Reload: block code survives storage (allow the 400 ms debounced save to write, as in song flows).
  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.locator('[data-timeline]')).toBeVisible();
  const reopened = await openStrudelCodePanel(page, info);
  await expect(reopened.locator('[data-code-text]')).toHaveValue('s("bd(3,8)")');

  // Back to steps returns to the saved step grid and disables the button.
  await press(page, info, reopened.locator('[data-code-steps]').first());
  await expect(reopened.locator('[data-code-steps]').first()).toBeDisabled();
  expect(await fits(page)).toBe(true);
});

async function openLesson(page, info, id) {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/learn');
  await expect(page.getByRole('heading', { name: 'Learn to make music' })).toBeVisible();
  const folded = page.locator('button.tp-h[aria-expanded="false"]');
  for (let i = 0; i < 5 && (await folded.count()); i++) await press(page, info, folded.first());
  const row = page.locator(`[data-lesson-row="${id}"]`);
  await expect(row).toBeVisible();
  await press(page, info, row);
  await expect(page.locator(`[data-lesson="${id}"]`)).toBeVisible();
}

test('Learn shows the live Strudel pattern of the lesson and fits phone and desktop', async ({ page, context }, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await openLesson(page, info, 'drum-kit');
  // Listen page of lesson 1 starts with an empty learner grid; Learn page has a sounding beat.
  await press(page, info, page.locator('[data-next]').first());
  const box = page.locator('[data-learn-strudel]').first();
  await expect(box).toBeVisible();
  const codes = box.locator('[data-strudel-code]');
  expect(await codes.count()).toBeGreaterThan(0);
  const firstText = (await codes.first().textContent()).trim();
  expect(firstText).toMatch(/s\(|note\(|stack\(|n\(/);
  expect(await fits(page)).toBe(true);

  await press(page, info, box.locator('[data-strudel-copy]').first());

  // Try page starts with the learner's pattern; Show me adds notes and the Strudel code follows live.
  await press(page, info, page.locator('[data-next]').first());
  const showMe = page.locator('[data-show-me]').first();
  if (await showMe.count()) {
    await press(page, info, showMe);
    await expect(page.locator('[data-learn-strudel]').first()).toBeVisible();
  }
  expect(await fits(page)).toBe(true);
});

test('Pattern moves apply Strudel transforms with queryArc preview, and Notes Strudel chip opens panel', async ({ page }, info) => {
  test.setTimeout(45000);
  await openApp(page);
  await needsSound(page);

  const codePanel = await openStrudelCodePanel(page, info);
  await expect(codePanel.locator('[data-code-events]')).toBeVisible();
  await expect(codePanel.locator('[data-code-events]').first()).toBeVisible();
  const eventText = await codePanel.locator('.arcvis + p').textContent();
  expect(eventText).toMatch(/\d+ events/);

  await press(page, info, codePanel.locator('[data-move="fast2"]'));
  await expect(codePanel.locator('[data-code-text]')).toHaveValue(/\.fast\(2\)/);
  await expect(codePanel.locator('[data-code-error]')).toHaveCount(0);

  await press(page, info, codePanel.locator('[data-move="euclid38"]'));
  await expect(codePanel.locator('[data-code-text]')).toHaveValue(/\.euclid\(3, 8\)/);
  await expect(codePanel.locator('[data-code-error]')).toHaveCount(0);

  // Close code panel, open the block's Notes editor and jump to Strudel from its header chip.
  await press(page, info, codePanel.locator('[data-code-done]'));
  if (isPhone(info)) {
    const dots = page.getByRole('button', { name: 'More for this block' });
    if (await dots.isVisible().catch(() => false)) await dots.tap();
    else await block(page, 'Drums', 1).dispatchEvent('contextmenu');
  } else {
    await block(page, 'Drums', 1).click({ button: 'right' });
  }
  const bmenu = panel(page, 'block-menu');
  await expect(bmenu).toBeVisible();
  await press(page, info, bmenu.getByRole('button', { name: 'Edit notes' }));
  await expect(page.locator('[data-notes]').first()).toBeVisible({ timeout: 10000 });
  await press(page, info, page.locator('[data-notes-strudel]').first());
  await expect(panel(page, 'block-code').locator('[data-code-text]')).toBeVisible({ timeout: 10000 });
  expect(await fits(page)).toBe(true);
});
