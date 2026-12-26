/* Whole-song Strudel Code view (Timeline / Code switch), inline loop editing, live marks and
   pianoroll/punchcard visualisation. Runs on phone (touch) and desktop (mouse). */
const { test, expect } = require('@playwright/test');
const { openApp, press, needsSound } = require('./helpers');

const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('Timeline/Code switch: view code, visualise, live highlight, edit loop and back to steps', async ({ page }, info) => {
  await openApp(page);
  await needsSound(page);
  const timelineRadio = page.locator('[data-view-mode] [data-mode="timeline"]');
  const codeRadio = page.locator('[data-view-mode] [data-mode="code"]');
  await expect(timelineRadio).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('[data-timeline]')).toBeVisible();

  await press(page, info, codeRadio);
  await expect(codeRadio).toHaveAttribute('aria-checked', 'true');
  const cv = page.locator('[data-code-view]');
  await expect(cv).toBeVisible();
  await expect(page.locator('[data-timeline]')).toHaveCount(0);
  expect(await fits(page)).toBe(true);

  // Open in strudel.cc long link carries base64 code after #.
  const openLink = cv.locator('[data-open-strudel]');
  await expect(openLink).toBeVisible();
  const href = await openLink.getAttribute('href');
  expect(String(href).startsWith('https://strudel.cc/#')).toBe(true);

  // Pianoroll drawn from real Strudel events; punchcard toggle swaps mode.
  await expect(page.locator('[data-pattern-vis]')).toBeVisible();
  expect(await cv.locator('[data-vis-event]').count()).toBeGreaterThan(0);
  await press(page, info, cv.locator('[data-vis="punchcard"]'));
  await expect(page.locator('[data-pattern-vis="punchcard"]')).toBeVisible();
  await press(page, info, cv.locator('[data-vis="pianoroll"]'));
  await expect(page.locator('[data-pattern-vis="pianoroll"]')).toBeVisible();

  // Play: playhead and live loop highlight appear from session.marks().
  const play = page.locator('[data-play]').first();
  await press(page, info, play);
  await expect(play).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-loop-row][data-playing="true"]').first()).toBeVisible({ timeout: 6000 });
  await expect(page.locator('[data-vis-playhead]').first()).toBeVisible();
  await press(page, info, play);
  await expect(play).toHaveAttribute('aria-pressed', 'false');

  // Edit first loop inline with valid Strudel; back to steps restores.
  const area = cv.locator('[data-loop-code]').first();
  const initial = await area.inputValue();
  await area.fill('s("bd*3")');
  await expect(area).toHaveValue('s("bd*3")');
  await expect(cv.locator('[data-loop-error]')).toHaveCount(0);

  // Invalid inline code shows a row error without crashing or wiping last valid loop.
  await area.fill('s("bd").jux(window.x)');
  await expect(cv.locator('[data-loop-error]').first()).toBeVisible();
  await area.fill('s("bd*3")');
  await expect(cv.locator('[data-loop-error]')).toHaveCount(0);

  const stepsBtn = cv.locator('[data-loop-steps]').first();
  await expect(stepsBtn).toBeVisible();
  await press(page, info, stepsBtn);
  expect(await area.inputValue()).toBe(initial);

  expect(await fits(page)).toBe(true);
  await press(page, info, timelineRadio);
  await expect(page.locator('[data-timeline]')).toBeVisible();
  await expect(timelineRadio).toHaveAttribute('aria-checked', 'true');
});
