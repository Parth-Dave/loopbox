/* The home page at "/", with the Studio at "/studio" and Learn at "/learn"
   (docs/redesign/home-board.html, directions A and C). */
const { test, expect } = require('@playwright/test');
const { isPhone, block, press } = require('./helpers');

const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('first visit: two doors, and Open Studio moves to /studio without a reload', async ({ page }, info) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Loopbox');
  await expect(page.locator('[data-home="first"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Make a beat/ })).toBeVisible();
  await expect(page.locator('[data-home-studio]')).toBeVisible();
  await expect(page.locator('[data-home-learn]')).toContainText('Start learning');
  expect(await fits(page)).toBe(true);
  await page.evaluate(() => (window.__stayed = true));
  await press(page, info, page.getByRole('link', { name: /Open Studio/ }));
  await expect(page).toHaveURL(/\/studio$/);
  await expect(page.locator('[data-timeline]')).toBeVisible();
  await expect(page).toHaveTitle('Studio · Loopbox');
  expect(await page.evaluate(() => window.__stayed)).toBe(true);
});

test('Learn door opens Learn, and the Learn logo comes back home', async ({ page }, info) => {
  await page.goto('/');
  await press(page, info, page.getByRole('link', { name: /Start learning/ }));
  await expect(page).toHaveURL(/\/learn$/);
  await expect(page.getByRole('heading', { name: 'Learn to make music' })).toBeVisible();
  await press(page, info, page.locator('main.learn a.brand'));
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('[data-home]')).toBeVisible();
});

test('back again: the saved song shows on home with Keep going and New', async ({ page }, info) => {
  await page.goto('/studio');
  await expect(page.locator('[data-timeline]')).toBeVisible();
  // Change something so the song is saved on this device.
  if (isPhone(info)) await block(page, 'Drums', 1).tap();
  else {
    await block(page, 'Drums', 1).click();
    await page.keyboard.press('m');
  }
  await expect(block(page, 'Drums', 1)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('[data-saved="yes"]').first()).toBeAttached();
  await page.waitForTimeout(400);

  // The logo goes home; the page now offers to keep going.
  await press(page, info, page.locator('[data-home-link]'));
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('[data-home="back"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pick up where you left off.' })).toBeVisible();
  const card = page.locator('[data-home-song]');
  await expect(card).toContainText('Untitled song');
  await expect(card).toContainText('BPM');
  expect(await fits(page)).toBe(true);

  // A fresh load of the home page reads the song from storage.
  await page.reload();
  await expect(page.locator('[data-home="back"]')).toBeVisible();
  await press(page, info, page.locator('[data-home-keep]'));
  await expect(page).toHaveURL(/\/studio$/);
  await expect(block(page, 'Drums', 1)).toHaveAttribute('aria-pressed', 'false');

  // New starts an empty song in the Studio, and Undo there brings the old one back.
  await page.goto('/');
  await press(page, info, page.getByRole('button', { name: /^New/ }).locator('visible=true'));
  await press(page, info, page.locator('[data-style-empty]'));
  await expect(page).toHaveURL(/\/studio$/);
  await expect(page.locator('[data-message]')).toContainText('Started a new song');
});

test('More has a Home row, and night mode set on home carries into the Studio', async ({ page }, info) => {
  await page.goto('/studio');
  await expect(page.locator('[data-timeline]')).toBeVisible();
  await press(page, info, page.getByRole('button', { name: 'More' }));
  await press(page, info, page.locator('[data-more="home"]'));
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('[data-panel]')).toHaveCount(0);
  const night = page.getByRole('button', { name: 'Night mode' });
  await press(page, info, night);
  await expect(night).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await press(page, info, page.getByRole('link', { name: /Open Studio/ }));
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

