const { test, expect } = require('@playwright/test');
const { press } = require('./helpers');

test('home, Studio and Learn work with static files alone', async ({ page, baseURL }, info) => {
  const unexpected = [];
  const origin = new URL(baseURL).origin;
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { value: false }));
  await page.route('**/*', route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === origin && req.method() === 'GET' &&
        ['document', 'script', 'stylesheet', 'image', 'font', 'manifest'].includes(req.resourceType())) {
      return route.continue();
    }
    unexpected.push([req.method(), req.resourceType(), url.pathname]);
    return route.abort();
  });

  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Source code' })).toHaveAttribute('href', /^https:\/\//);
  await press(page, info, page.locator('[data-privacy]'));
  await expect(page.locator('[data-privacy-panel]')).toContainText('Anyone with the link');
  await page.keyboard.press('Escape');

  await press(page, info, page.getByRole('link', { name: /Open Studio/ }));
  await expect(page.locator('[data-timeline]')).toBeVisible();
  await press(page, info, page.getByRole('button', { name: 'More' }));
  await expect(page.locator('[data-more="source"]')).toBeVisible();
  await press(page, info, page.locator('[data-more="privacy"]'));
  await expect(page.locator('[data-privacy-panel]')).toContainText('on this device');

  await page.goto('/learn?lesson=short-tune');
  await expect(page.locator('[data-lesson]')).toBeVisible();
  await page.goto('/');
  await expect(page.locator('[data-home]')).toBeVisible();
  expect(unexpected).toEqual([]);
});
