/* The private metrics page at /metrics and the visit counter (TASK-012,
   docs/redesign/metrics-board.html). The numbers come from a mocked /api/metrics. */
const { test, expect } = require('@playwright/test');
const { needsSound, openApp, press } = require('./helpers');

const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

function sample(days, site) {
  const today = '2026-11-16';
  const daily = Array.from({ length: days }, (_, i) => {
    const d = new Date(Date.UTC(2026, 10, 16 - (days - 1 - i)));
    return { day: d.toISOString().slice(0, 10), fresh: 10 + (i % 5), back: 3 + (i % 4) };
  });
  return {
    site, sites: ['live', 'staging'], days, today,
    people: { today: 42, lastWeekSameDay: 34, week: 186, weekBefore: 154, month: 512, range: 512 },
    backToday: 17, daily,
    returns: { d1: { n: 24, of: 100 }, d7: { n: 13, of: 100 }, d30: null },
    cohorts: [
      { week: '2026-10-19', size: 61, weeks: [61, 13, 9, 7, 5] },
      { week: '2026-10-26', size: 84, weeks: [84, 20, 13, 10] },
      { week: '2026-11-02', size: 112, weeks: [112, 29, 19] },
      { week: '2026-11-09', size: 139, weeks: [139, 39] },
      { week: '2026-11-16', size: 116, weeks: [116] },
    ],
    visits: 900,
    did: { home: 800, studio: 640, learn: 0, play: 520, edit: 300, song: 120, level: 0 },
    minutes: 3840,
    studioUsage: {
      views: [{ stage: 'played-edited', bands: [0, 2, 1, 0] }],
      reasons: [{ reason: 'starting', count: 2 }],
    },
    countries: [['IN', 500], ['US', 120], ['GB', 60], ['XX', 5]],
    devices: [['phone', 540], ['computer', 340], ['tablet', 20]],
    refs: [['', 500], ['whatsapp.com', 200], ['google.com', 120]],
    kept: [['bot', 140], ['elsewhere', 12]],
    errorCount: 2,
    errors: [{ day: today, page: 'studio', message: 'Something broke' }],
  };
}

/** Stands in for /api/metrics. The real one sits behind the Worker's lock (worker/lock.ts),
    which answers 401 until the browser holds the key's cookie; `open.yes` plays that part here. */
async function mockApi(page) {
  const asked = [];
  const open = { yes: true };
  await page.route('**/api/metrics**', (route) => {
    const url = new URL(route.request().url());
    asked.push(url.search);
    if (!open.yes) return route.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"locked"}' });
    const body = sample(Number(url.searchParams.get('days')) || 30, url.searchParams.get('site') || 'live');
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  return { asked, open };
}

test('metrics: says the page is private until the key is in, then shows the numbers; this browser stops counting itself', async ({ page }) => {
  const { asked, open } = await mockApi(page);
  open.yes = false;
  await page.goto('/metrics');
  await expect(page).toHaveTitle('Metrics · Loopbox');
  const lock = page.locator('[data-metrics-lock]');
  await expect(lock).toContainText('This page is private');
  await expect(lock.getByRole('link', { name: 'Open again' })).toHaveAttribute('href', '/metrics');

  open.yes = true;
  await lock.getByRole('link', { name: 'Open again' }).click();
  await expect(page.locator('[data-tile="today"]')).toContainText('42');
  await expect(page.getByText('Came back today')).toBeVisible();
  await expect(page.getByRole('heading', { name: /People each day/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Coming back/ })).toBeVisible();
  await expect(page.getByText('India')).toBeVisible();
  const studio = page.getByRole('table', { name: 'First Studio views by activity and time on screen' });
  await expect(studio.getByRole('row', { name: /Played and edited/ })).toContainText('2');
  await expect(page.locator('[data-typical-view]')).toContainText('30s–2m');
  await expect(page.getByText('I wasn’t sure how to start')).toBeVisible();
  expect(await fits(page)).toBe(true);
  expect(await page.evaluate(() => [localStorage.getItem('loopbox.metricsSeen'), localStorage.getItem('loopbox.noCount')])).toEqual(['yes', 'off']);

  // Another range asks again. Counting turned back on stays on after the next load.
  await page.getByRole('radio', { name: /^7 d/ }).click();
  await expect.poll(() => asked.some((q) => q.includes('days=7'))).toBe(true);
  await page.getByRole('switch', { name: /Count this browser/ }).first().click();
  await page.reload();
  await expect(page.locator('[data-tile="today"]')).toContainText('42');
  expect(await page.evaluate(() => localStorage.getItem('loopbox.noCount'))).toBeNull();
});

test('records the first Studio view and a voluntary reason once per day', async ({ page }, info) => {
  const notes = new Map();
  const ofKind = (kind) => [...notes.values()].filter((note) => note.k === kind);
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { value: false }));
  await page.route('**/api/hit', (route) => {
    // A navigation can retry an unacknowledged note. The Worker stores the note ID once.
    for (const note of route.request().postDataJSON()) notes.set(note.i, note);
    return route.fulfill({ status: 204 });
  });

  const visibility = (state) => page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { value: s, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);

  await openApp(page);
  await needsSound(page);
  // A hidden tab pauses the view; it carries on when the visitor comes back.
  await visibility('hidden');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('loopbox.studioView')))).toMatchObject({ played: false });
  expect(ofKind('studio-view')).toHaveLength(0);
  await visibility('visible');
  await press(page, info, page.locator('[data-play]'));
  await expect(page.locator('[data-play]')).toHaveAttribute('aria-pressed', 'true');
  await press(page, info, page.getByRole('button', { name: 'More', exact: true }));
  await press(page, info, page.locator('[data-more="feedback"]'));
  const feedback = page.locator('[data-feedback-panel]');
  await press(page, info, feedback.getByText('What got in the way?'));
  await press(page, info, feedback.getByRole('button', { name: 'I ran out of ideas for what to try' }));
  await expect(feedback.getByRole('status')).toHaveText('Thanks, that helps.');
  await page.goto('/');
  await expect.poll(() => ofKind('studio-view')).toMatchObject([{ p: 'studio', m: 'played' }]);
  expect(ofKind('studio-reason')).toMatchObject([{ p: 'studio', m: 'ideas' }]);

  await openApp(page);
  await press(page, info, page.getByRole('button', { name: 'More', exact: true }));
  await press(page, info, page.locator('[data-more="feedback"]'));
  await expect(feedback.getByText('What got in the way?')).toHaveCount(0);
  await page.goto('/');
  expect(ofKind('studio-view')).toHaveLength(1);
});

test('sends a Studio view kept by a page closed while hidden, on the day it happened', async ({ page }) => {
  const notes = [];
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { value: false }));
  await page.route('**/api/hit', (route) => {
    notes.push(...route.request().postDataJSON());
    return route.fulfill({ status: 204 });
  });
  await page.goto('/');
  const day = await page.evaluate(() => {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    localStorage.setItem('loopbox.visit', JSON.stringify({ first: yesterday, last: yesterday }));
    localStorage.setItem('loopbox.studioView', JSON.stringify({ day: yesterday, ms: 95000, counted: true, notes: true, played: true, edited: false }));
    return yesterday;
  });
  await page.reload();
  await expect.poll(() => notes.filter((n) => n.k === 'studio-view')).toMatchObject([{ d: day, f: day, v: 1, m: 'played' }]);
  expect(await page.evaluate(() => localStorage.getItem('loopbox.studioView'))).toBeNull();
});

test('metrics: the chart can be read as a table', async ({ page }) => {
  await mockApi(page);
  await page.goto('/metrics');
  await page.getByRole('button', { name: 'Show as table' }).click();
  await expect(page.getByRole('cell', { name: 'Today' })).toBeVisible();
  await page.getByRole('button', { name: 'Show as chart' }).click();
  await expect(page.getByRole('img', { name: /People each day/ })).toBeVisible();
});

test('the counter and the Google tag send nothing from an automated browser, and home’s Privacy panel says nothing names you', async ({ page }) => {
  const hits = [];
  page.on('request', (r) => (r.url().includes('/api/hit') || r.url().includes('googletagmanager.com')) && hits.push(r.url()));
  await page.goto('/');
  // Privacy, in the footer: nothing that names you (L2).
  await page.locator('[data-privacy]').click();
  await expect(page.locator('[data-privacy-panel]')).toContainText('Nothing that names you');
  await page.keyboard.press('Escape');
  await page.locator('[data-home]').click({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(3500);
  expect(hits).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('loopbox.visit'))).toBeNull();
});
