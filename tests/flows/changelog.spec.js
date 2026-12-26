/* What's new & Changelog page: direct URL, home footer link and Studio More menu. */
const { test, expect } = require('@playwright/test');

const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test("What's new and Changelog page opens from URL, home footer and Studio More menu and fits", async ({ page }, info) => {
  await page.goto('/whats-new');
  await expect(page.locator('[data-whatsnew-page]')).toBeVisible({ timeout: 10000 });
  await expect(page).toHaveTitle(/What's new/);
  await expect(page.locator('[data-whatsnew-card]')).toHaveCount(6);
  await expect(page.locator('[data-changelog-section]')).toBeVisible();
  expect(await fits(page)).toBe(true);

  // Home footer link opens it in-app.
  await page.goto('/');
  const footLink = page.locator('[data-whats-new]').first();
  await expect(footLink).toBeVisible();
  if (info.project.name === 'phone') await footLink.tap();
  else await footLink.click();
  await expect(page).toHaveURL(/\/whats-new$/);
  await expect(page.locator('[data-whatsnew-page]')).toBeVisible();

  // Studio More menu link opens it too, and Open Studio returns to Studio.
  await page.locator('[data-whatsnew-open-studio]').first().click();
  await expect(page.locator('[data-timeline]')).toBeVisible({ timeout: 15000 });
  await page.locator('[data-open="more"]').click();
  const moreItem = page.locator('[data-more="whatsnew"]');
  await expect(moreItem).toBeVisible();
  if (info.project.name === 'phone') await moreItem.tap();
  else await moreItem.click();
  await expect(page.locator('[data-whatsnew-page]')).toBeVisible({ timeout: 10000 });
  expect(await fits(page)).toBe(true);
});
