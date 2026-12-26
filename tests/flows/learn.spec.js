/* Learn: the map of music, routes, lessons, today's round and the Studio's keys
   (docs/redesign/20-learn-plan.md, learn-plan-board.html). Each runs at phone size with touch
   and at desktop size with a mouse. */
const { test, expect } = require('@playwright/test');
const { isPhone, press } = require('./helpers');

const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const pageIndex = (page) => page.locator('[data-lesson]').getAttribute('data-page-index');

/** Learn with nothing saved. Storage is cleared on the home page, so no Learn load is cut short. */
async function fresh(page) {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/learn');
  await expect(page.getByRole('heading', { name: 'Learn to make music' })).toBeVisible();
}

/** On a phone the map's areas are folded: opens every one. */
async function unfoldAll(page, info) {
  const folded = page.locator('button.tp-h[aria-expanded="false"]');
  for (let i = 0; i < 10 && (await folded.count()); i++) await press(page, info, folded.first());
}

/** Opens a lesson from the map, unfolding its area when it is folded. */
async function openLesson(page, info, id) {
  await expect(page.locator('[data-learn-map]')).toBeVisible();
  const row = page.locator(`[data-lesson-row="${id}"]`);
  if (!(await row.count())) await unfoldAll(page, info);
  await press(page, info, row);
  await expect(page.locator(`[data-lesson="${id}"]`)).toBeVisible();
}

/** Presses Show me until every goal line has ticked. */
async function showMe(page, info) {
  for (let i = 0; i < 60; i++) {
    if ((await page.locator('[data-met="false"]').count()) === 0) return;
    await press(page, info, page.locator('[data-show-me]'));
  }
  throw new Error('Show me did not finish the goals');
}

/** Answers the question on screen with its first choice, then Show answer if that was wrong. */
async function answer(page, info) {
  if (await page.locator('[data-feedback="right"], [data-feedback="answer"]').count()) return;
  const lane = page.locator('[data-question] .lane-scroll button');
  const option = page.locator('[data-question] [data-option="0"], [data-question] [data-key="0"]').first();
  if (await option.count()) await press(page, info, option);
  else if (await lane.count()) await press(page, info, lane.first());
  await press(page, info, page.locator('[data-check]'));
  const show = page.locator('[data-show-answer]');
  if (await show.count()) await press(page, info, show);
  await expect(page.locator('[data-feedback="right"], [data-feedback="answer"]')).toBeVisible();
}

/** Walks a lesson from where it opens to Done. */
async function walk(page, info) {
  for (let guard = 0; guard < 12; guard++) {
    const at = await pageIndex(page);
    if (at === '4') return;
    if (at === '2') await showMe(page, info);
    if (at === '3' && (await page.locator('[data-question]').count())) await answer(page, info);
    await press(page, info, page.locator('[data-next]'));
  }
  throw new Error('lesson did not reach Done');
}

test('first visit: the map, Your first beat page by page, Show answer, and Done', async ({ page }, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await fresh(page);
  await expect(page.locator('[data-route="start"]')).toBeVisible();
  await expect(page.locator('[data-continue]')).toContainText('Your first beat');
  await expect(page.locator('[data-continue]')).toContainText('Start here · 1 of 11');
  await expect(page.locator('[data-learn-song-soon]')).toContainText('Coming soon');
  await expect(page.locator('[data-round="soon"]')).toContainText('Opens after Your first beat');
  expect(await fits(page)).toBe(true);

  await press(page, info, page.locator('[data-continue-go]'));
  await expect(page.locator('[data-lesson="drum-kit"]')).toBeVisible();
  // Listen: the Studio's drum grid; a tap plays the drum and names it.
  await press(page, info, page.getByRole('button', { name: 'Kick, step 1', exact: true }));
  await expect(page.locator('[data-status]')).toContainText('Kick.');
  await expect(page.locator('[data-word="kick"]')).toHaveClass(/cur/);
  expect(await fits(page)).toBe(true);
  await press(page, info, page.locator('[data-next]'));

  // Learn: a glossary word opens its line.
  await press(page, info, page.locator('[data-term="backbeat"]'));
  await expect(page.locator('[data-glossary]')).toContainText('The snare on beats 2 and 4');
  await press(page, info, page.locator('[data-next]'));

  // Try: goals tick as they come true; Show me does one step at a time; Undo takes it back.
  await expect(page.locator('[data-met="true"]')).toHaveCount(0);
  await expect(page.locator('[data-undo]')).toBeDisabled();
  await press(page, info, page.locator('[data-show-me]'));
  await expect(page.locator('[data-undo]')).toBeEnabled();
  await showMe(page, info);
  await expect(page.locator('[data-met="true"]')).toHaveCount(3);
  await press(page, info, page.locator('[data-next]'));

  // Check: Show answer appears after the first Check, and opens Next.
  await expect(page.locator('[data-show-answer]')).toHaveCount(0);
  await expect(page.locator('[data-next]')).toBeDisabled();
  await answer(page, info);
  await expect(page.locator('[data-next]')).toBeEnabled();
  await walk(page, info);

  const done = page.locator('[data-done]');
  await expect(done).toContainText('Complete');
  await expect(done).toContainText('In the Studio');
  await expect(page.locator('[data-score]')).toContainText(/\d of \d on your own/);
  await expect(page.locator('[data-your-song]')).toBeVisible();
  await expect(page.locator('[data-next]')).toContainText('Next: Feel the beat, set the speed');
  await press(page, info, page.locator('[data-back]'));
  await unfoldAll(page, info);
  await expect(page.locator('[data-lesson-row="drum-kit"] [data-mark="done"]')).toBeVisible();
  await expect(page.locator('[data-continue]')).toContainText('Feel the beat, set the speed');
  expect(errors).toEqual([]);
});

test('every lesson on the map can be finished with Show me and Show answer', async ({ page }, info) => {
  test.setTimeout(600000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await fresh(page);
  await unfoldAll(page, info);
  const ids = await page.locator('[data-lesson-row]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-lesson-row')));
  expect(ids).toHaveLength(47);
  for (const id of ids) {
    await openLesson(page, info, id);
    await walk(page, info);
    await expect(page.locator('[data-done]')).toContainText('Complete');
    expect(await fits(page)).toBe(true);
    await press(page, info, page.locator('[data-close]'));
  }
  await expect(page.locator('[data-continue]')).toContainText('Route complete');
  expect(errors).toEqual([]);
});

test('a route changes what Continue opens, and stays picked', async ({ page }, info) => {
  await fresh(page);
  await press(page, info, page.locator('[data-route="beats"]'));
  await expect(page.locator('[data-continue]')).toContainText('Make beats · 1 of 12');
  await expect(page.locator('[data-continue]')).toContainText('Faster hats, busier beats');
  await page.reload();
  await expect(page.locator('[data-continue]')).toContainText('Faster hats, busier beats');
  await press(page, info, page.locator('[data-continue-go]'));
  await expect(page.locator('[data-lesson="split-beat"]')).toContainText('Make beats');
});

test('a page can be reopened from its tab, and Continue comes back to it', async ({ page }, info) => {
  await fresh(page);
  await openLesson(page, info, 'scales');
  await press(page, info, page.locator('[data-tab="2"]'));
  await expect(page.locator('[data-goals]')).toBeVisible();
  await press(page, info, page.locator('[data-close]'));
  await unfoldAll(page, info);
  await expect(page.locator('[data-lesson-row="scales"]')).toContainText('Page 3 of 4');
  await page.reload();
  await openLesson(page, info, 'scales');
  expect(await pageIndex(page)).toBe('2');
});

test('practice: a round of four, and Show answer counts as a miss', async ({ page }, info) => {
  await fresh(page);
  await openLesson(page, info, 'drum-kit');
  await walk(page, info);
  await press(page, info, page.locator('[data-practise]'));
  await expect(page.locator('main.learn')).toHaveAttribute('data-learn', 'practice');
  for (let i = 0; i < 4; i++) {
    await answer(page, info);
    await press(page, info, page.locator('[data-next]'));
  }
  await expect(page.locator('[data-practice-end]')).toBeVisible();
  await press(page, info, page.locator('[data-back]'));
  await expect(page.locator('[data-done]')).toBeVisible();
});

test('today’s round: one question from a finished lesson, then done for the day', async ({ page }, info) => {
  await fresh(page);
  await openLesson(page, info, 'drum-kit');
  await walk(page, info);
  await press(page, info, page.locator('[data-back]'));
  await expect(page.locator('[data-round="open"]')).toContainText('Your first beat');
  await press(page, info, page.locator('[data-round-go]'));
  await expect(page.locator('[data-round-view]')).toBeVisible();
  await expect(page.locator('[data-new]')).toHaveCount(0);
  await answer(page, info);
  await press(page, info, page.locator('[data-next]'));
  await expect(page.locator('[data-round="done"]')).toContainText('Done for today');
  await page.reload();
  await expect(page.locator('[data-round="done"]')).toBeVisible();
});

test('a wrong copy says where it’s off and plays both', async ({ page }, info) => {
  await fresh(page);
  await openLesson(page, info, 'copy-beat');
  await press(page, info, page.locator('[data-tab="3"]'));
  await press(page, info, page.locator('[data-question] [aria-label="Kick, step 2"]'));
  await press(page, info, page.locator('[data-check]'));
  await expect(page.locator('[data-feedback="wrong"]')).toBeVisible();
  await expect(page.locator('[data-off]')).toContainText(/yours|Your/);
  await expect(page.locator('[data-hear-both]')).toBeVisible();
  await expect(page.locator('[data-show-answer]')).toBeVisible();
  await press(page, info, page.locator('[data-show-answer]'));
  await expect(page.locator('[data-check]')).toHaveCount(0);
});

test('a note that clashes can be explained and heard fixed', async ({ page }, info) => {
  await fresh(page);
  await openLesson(page, info, 'melody-chords');
  await press(page, info, page.locator('[data-tab="2"]'));
  await press(page, info, page.locator('[data-why-off]'));
  await expect(page.locator('[data-clash-words]')).toContainText(/Beat \d: \w+ over the \w+ chord\./);
  await expect(page.locator('[data-hear-fixed]')).toBeVisible();
});

test('a link to one lesson opens it, and the address goes back to /learn', async ({ page }) => {
  await page.goto('/learn?lesson=swing');
  await expect(page.locator('[data-lesson="swing"]')).toBeVisible();
  await expect(page).toHaveURL(/\/learn$/);
});

test('the Studio’s keys work in a lesson: number keys, undo, Space and H', async ({ page }, info) => {
  test.skip(isPhone(info), 'keys are for a keyboard');
  await fresh(page);
  await openLesson(page, info, 'drum-kit');
  await press(page, info, page.locator('[data-tab="2"]'));
  await expect(page.locator('[data-grid-hints]')).toBeVisible();
  const kick = page.getByRole('button', { name: 'Kick, step 1', exact: true });
  await expect(kick).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Digit1');
  await expect(kick).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Control+z');
  await expect(kick).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Control+Shift+z');
  await expect(kick).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Digit5');
  await expect(page.getByRole('button', { name: 'Snare, step 2', exact: true })).toHaveAttribute('aria-pressed', 'true');
  // Space plays and stops where the browser has sound (Playwright's WebKit for Windows has none).
  if (await page.evaluate(() => 'AudioContext' in window || 'webkitAudioContext' in window)) {
    await page.keyboard.press('Space');
    await expect(page.locator('[data-play]')).toContainText('Stop');
    await page.keyboard.press('Space');
    await expect(page.locator('[data-play]')).toContainText('Play');
  }
  await page.keyboard.press('KeyH');
  await expect(page.locator('body')).toHaveClass(/explain/);
  await press(page, info, page.locator('[data-show-me]'));
  await expect(page.locator('[data-explain]')).toContainText('Show me');
  await page.keyboard.press('KeyH');
  await expect(page.locator('body')).not.toHaveClass(/explain/);
});

test('What’s this? in the Studio links a control to the lesson that teaches it', async ({ page }, info) => {
  test.skip(isPhone(info), 'the tempo readout is in the wide top bar');
  await page.goto('/studio');
  await expect(page.locator('[data-timeline]')).toBeVisible();
  await press(page, info, page.locator('[data-open="explain"]').first());
  await press(page, info, page.locator('[data-readout="tempo"]').first());
  const link = page.locator('[data-explain-link]');
  await expect(link).toHaveText('Learn this');
  await press(page, info, link);
  await expect(page.locator('[data-lesson="beat-tempo"]')).toBeVisible();
  await expect(page).toHaveURL(/\/learn$/);
});

test('the first song project is saved to My songs, and the Studio keeps its open song', async ({ page }, info) => {
  await page.goto('/studio');
  await expect(page.locator('[data-timeline]')).toBeVisible();
  await renameStudioSong(page, info, 'Kept open');
  await page.goto('/learn');
  await openLesson(page, info, 'first-song');
  await press(page, info, page.locator('[data-tab="2"]'));
  await showMe(page, info);
  await press(page, info, page.locator('[data-next]'));
  await expect(page.locator('[data-save-page]')).toBeVisible();
  await press(page, info, page.locator('[data-save]'));
  await expect(page.locator('[data-saved]')).toContainText('Finish your song');
  await press(page, info, page.locator('[data-next]'));
  await expect(page.locator('[data-done]')).toContainText('Complete');

  await page.goto('/studio');
  await expect(page.locator('[data-timeline]')).toBeVisible();
  await expect(page).toHaveTitle('Kept open · Loopbox');
  if (isPhone(info)) {
    await press(page, info, page.locator('[data-open="more"]').first());
    await press(page, info, page.locator('[data-more="songs"]'));
  } else await press(page, info, page.locator('[data-song-title]').first());
  await expect(page.locator('[data-songs-panel]').last().locator('[data-song-row] .t b')).toContainText(['Finish your song', 'Kept open']);
});

/** Renames the Studio's song, which stores it in My songs. */
async function renameStudioSong(page, info, title) {
  if (isPhone(info)) {
    await press(page, info, page.locator('[data-open="more"]').first());
    await press(page, info, page.locator('[data-more="rename"]'));
    await page.locator('[data-rename-input]').fill(title);
    await press(page, info, page.locator('[data-rename-save]'));
  } else {
    await press(page, info, page.locator('[data-song-title]').first());
    await page.locator('[data-songs-title]').fill(title);
    await page.locator('[data-songs-title]').press('Enter');
  }
  await page.keyboard.press('Escape');
  await expect(page).toHaveTitle(`${title} · Loopbox`);
  await page.waitForTimeout(700);
}

test('the home page shows the next lesson and the Start here path', async ({ page }, info) => {
  await fresh(page);
  await openLesson(page, info, 'drum-kit');
  await walk(page, info);
  await page.goto('/');
  const card = page.locator('[data-home-learn]');
  await expect(card).toContainText('Learn · Start here · 2');
  await expect(card).toContainText('Feel the beat, set the speed');
  await expect(card).toContainText('1 of 11 Start here lessons complete.');
  await press(page, info, card.getByRole('link', { name: /Carry on with the lesson/ }));
  await expect(page).toHaveURL(/\/learn$/);
});

test('on a wide screen the map shows every area side by side, with a glossary and a rail', async ({ page }, info) => {
  test.skip(isPhone(info), 'the side-by-side map and the glossary button are for wide screens');
  await fresh(page);
  const areas = page.locator('[aria-label="Every lesson, by area of music"]');
  await expect(areas).toBeVisible();
  await expect(areas.locator('[data-area]')).toHaveCount(6);
  await press(page, info, page.locator('[data-glossary-open]'));
  await expect(page.locator('[data-learn-glossary]')).toContainText('Backbeat');
  await press(page, info, page.locator('[data-glossary-open]'));
  await openLesson(page, info, 'chords');
  await expect(page.getByRole('navigation', { name: 'Lessons' })).toContainText('Add a bass');
});
