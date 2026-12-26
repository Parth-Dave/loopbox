/* Send feedback, the wishlist and the metrics page's Feedback card (docs/redesign/17-feedback.md,
   feedback-board.html). The Worker's answers are mocked; tests/unit/feedback.test.ts covers the Worker. */
const { test, expect } = require('@playwright/test');
const { openApp, press } = require('./helpers');

/** Stands in for the feedback endpoints. `next` is the status the next message gets. */
async function mockFeedback(page, wishes = []) {
  const sent = [];
  const votes = [];
  const state = { next: 204 };
  await page.route('**/api/feedback', (route) => {
    sent.push(JSON.parse(route.request().postData()));
    const status = state.next;
    return route.fulfill(status === 204 ? { status } : { status, contentType: 'application/json', body: JSON.stringify({ error: status === 429 ? 'limit' : 'full' }) });
  });
  await page.route('**/api/wishes', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(wishes) }));
  await page.route('**/api/vote', (route) => {
    votes.push(JSON.parse(route.request().postData()));
    return route.fulfill({ status: 204 });
  });
  return { sent, votes, state };
}

test('home footer: a problem is sent with the page and nothing else, then thanks', async ({ page }, info) => {
  const { sent } = await mockFeedback(page);
  await page.goto('/');
  await press(page, info, page.locator('[data-feedback]'));
  const panel = page.locator('[data-feedback-panel]');
  await expect(panel).toBeVisible();
  const send = panel.locator('[data-feedback-send]');
  await expect(send).toBeDisabled();
  await expect(panel.locator('[data-feedback-song]')).toHaveCount(0); // no open song on the home page
  await panel.locator('[data-feedback-words]').fill('Play makes no sound on my phone');
  await expect(panel).toContainText('31 / 1000');
  await press(page, info, send);
  await expect(panel.locator('[data-feedback-sent]')).toContainText("Thanks, it's sent");
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ k: 'problem', w: 'Play makes no sound on my phone', p: 'home', hp: '' });
  expect(sent[0].s).toBeUndefined();
  // Send unlocks on a 3000 ms timer; the elapsed timestamp in the click handler can land 1–2 ms under 3000.
  expect(sent[0].ms).toBeGreaterThanOrEqual(2950);
  await press(page, info, panel.getByRole('button', { name: 'Send another' }));
  await expect(panel.locator('[data-feedback-words]')).toHaveValue('');
});

test('More in the Studio: a problem can carry the open song; over the limit, the words are kept', async ({ page }, info) => {
  const { sent, state } = await mockFeedback(page);
  await openApp(page);
  await press(page, info, page.getByRole('button', { name: 'More', exact: true }));
  await press(page, info, page.locator('[data-more="feedback"]'));
  const panel = page.locator('[data-feedback-panel]');
  await panel.locator('[data-feedback-words]').fill('The bass stops after a minute');
  await panel.locator('[data-feedback-song]').check();
  state.next = 429;
  await press(page, info, panel.locator('[data-feedback-send]'));
  await expect(panel.locator('[data-feedback-warn="limit"]')).toContainText('try again in a minute');
  await expect(panel.locator('[data-feedback-words]')).toHaveValue('The bass stops after a minute');
  state.next = 204;
  await press(page, info, panel.locator('[data-feedback-send]'));
  await expect(panel.locator('[data-feedback-sent]')).toBeVisible();
  expect(sent).toHaveLength(2);
  expect(sent[1]).toMatchObject({ k: 'problem', p: 'studio' });
  expect(sent[1].s).toMatch(/^A[A-Za-z0-9_-]+$/);
});

test('an idea shows the wishlist; a vote counts once and is remembered', async ({ page }, info) => {
  const { votes } = await mockFeedback(page, [{ id: 7, title: 'More drum kits', votes: 24 }, { id: 9, title: 'Record my own voice', votes: 17 }]);
  await page.goto('/');
  await press(page, info, page.locator('[data-feedback]'));
  const panel = page.locator('[data-feedback-panel]');
  await expect(panel.locator('[data-wishlist]')).toHaveCount(0); // only under "An idea"
  await press(page, info, panel.getByRole('radio', { name: 'An idea' }));
  await expect(panel).toContainText('What would you like Loopbox to do?');
  const kits = panel.locator('[data-wish="7"]');
  await expect(kits).toHaveText('▲ 24');
  await press(page, info, kits);
  await expect(kits).toHaveAttribute('aria-pressed', 'true');
  await expect(kits).toHaveText('▲ 25');
  expect(votes).toEqual([{ w: 7, on: true }]);
  await page.keyboard.press('Escape');
  await press(page, info, page.locator('[data-feedback]'));
  await expect(panel.getByRole('radio', { name: 'An idea' })).toHaveAttribute('aria-checked', 'true'); // the draft is kept
  await expect(panel.locator('[data-wish="7"]')).toHaveAttribute('aria-pressed', 'true');
});

test('metrics: the Feedback card marks messages done and turns an idea into a wish', async ({ page }) => {
  const edits = [];
  const items = [
    { id: 2, day: '2026-11-18', kind: 'idea', words: 'more drum kits!! like 808', page: 'studio', device: 'phone', browser: 'Chrome', country: 'GB', song: null, done: false, wish: null },
    { id: 1, day: '2026-11-17', kind: 'problem', words: 'No sound on my iPhone', page: 'studio', device: 'phone', browser: 'Safari', country: 'IN', song: 'AbC', done: false, wish: null },
  ];
  await page.route('**/api/metrics**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(report()) }));
  await page.route('**/api/feedback/list**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items, fresh: 2, wishes: [] }) }));
  await page.route('**/api/feedback/edit', (route) => {
    edits.push(JSON.parse(route.request().postData()));
    return route.fulfill({ status: 204 });
  });
  await page.goto('/metrics');
  const card = page.locator('[data-feedback-card]');
  await expect(card).toContainText('2 new · 30 days');
  await expect(card.locator('[data-feedback-item="1"] a')).toHaveAttribute('href', '/studio#s=AbC');
  await card.locator('[data-feedback-item="1"] [data-feedback-done]').click();
  await expect(card.locator('[data-feedback-item="1"]')).toHaveClass(/old/);
  await card.getByRole('radio', { name: 'Ideas' }).click();
  await expect(card.locator('[data-feedback-item]')).toHaveCount(1);
  await card.locator('[data-add-wish]').click();
  await expect(card.locator('[data-wish-title]')).toHaveValue('More drum kits');
  await card.getByRole('button', { name: 'Add', exact: true }).click();
  await expect.poll(() => edits).toEqual([{ op: 'done', id: 1, done: true }, { op: 'wish', id: 2, title: 'More drum kits' }]);
});

function report() {
  const today = '2026-11-18';
  return {
    site: 'live', sites: ['live', 'staging'], days: 30, today,
    people: { today: 4, lastWeekSameDay: 3, week: 20, weekBefore: 15, month: 50, range: 50 },
    backToday: 1, daily: [{ day: today, fresh: 3, back: 1 }],
    returns: { d1: null, d7: null, d30: null }, cohorts: [],
    visits: 60, did: { home: 50, studio: 40, learn: 0, play: 30, edit: 20, song: 5, level: 0 }, minutes: 100,
    countries: [['IN', 40]], devices: [['phone', 40]], refs: [['', 40]], kept: [['feedback-limit', 2]], errorCount: 0, errors: [],
  };
}
