/* Starting an instrument on a sound, and choosing which drum rows a kit shows
   (docs/redesign/12, renders 1 to 4; DEC-025). Each runs at phone size with touch
   and at desktop size with a mouse. */
const { test, expect } = require('@playwright/test');
const { steady, isPhone, openApp, block, press, hold, toast, panel, openInstrument, needsSound } = require('./helpers');

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

/** The drums' notes: a sheet on a phone, the side panel on desktop. */
async function drumNotes(page, info) {
  if (isPhone(info)) {
    await hold(page, block(page, 'Drums', 1));
    const notes = panel(page, 'notes');
    await expect(notes).toBeVisible();
    await steady(page, notes);
    return notes;
  }
  await block(page, 'Drums', 1).click();
  return page.locator('[data-inspector]');
}

/** Back from the drum rows to the notes: the sheet's back arrow on a phone, Esc on desktop. */
async function leaveRows(page, info) {
  if (isPhone(info)) await press(page, info, panel(page, 'drum-rows').getByRole('button', { name: /^Back/ }));
  else await page.keyboard.press('Escape');
  await expect(panel(page, 'drum-rows')).toHaveCount(0);
}

test('Add an instrument on one of its sounds', async ({ page }, info) => {
  await press(page, info, page.locator('[data-add-instrument]'));
  const add = panel(page, 'add-instrument');
  await expect(add).toBeVisible();
  // Every instrument shows its sounds; the card's main part still adds the first one.
  await expect(add.locator('[data-add="pad"]')).toBeVisible();
  await expect(add.locator('[data-add-sound^="pad/"]').first()).toBeVisible();
  for (const chip of await add.locator('[data-add-sound]').all()) await expect(chip).toHaveAttribute('data-help', /.+/);
  await press(page, info, add.locator('[data-add-sound="pad/Organ"]'));
  await expect(add).toHaveCount(0);
  await expect(toast(page)).toContainText('Chords added, as Organ');
  await expect(page.locator('[data-track]', { hasText: 'Chords' })).toContainText('Organ');
});

test('A saved sound waits in Add an instrument, in another song too', async ({ page }, info) => {
  await press(page, info, page.locator('[data-add-instrument]'));
  await press(page, info, page.locator('[data-add="bass"]'));
  const sounds = await openInstrument(page, info, 'Bass');
  await press(page, info, sounds.getByRole('button', { name: /Save mine/ }));
  await sounds.getByLabel('Name for your sound').fill('Wobble');
  await sounds.getByLabel('Name for your sound').press('Enter');
  await expect(toast(page)).toContainText('Saved as Wobble');
  await page.keyboard.press('Escape');
  if (isPhone(info) && (await sounds.count())) await press(page, info, sounds.locator('.done'));

  // A new, empty song.
  if (isPhone(info)) {
    await press(page, info, page.locator('[data-open="more"]').first());
    await press(page, info, page.locator('[data-more="songs"]'));
  } else {
    await press(page, info, page.locator('[data-song-title]').first());
  }
  await press(page, info, page.locator('[data-songs-panel]').last().locator('[data-songs-new]'));
  await press(page, info, page.locator('[data-style-empty]'));
  await expect(page.locator('[data-panel]')).toHaveCount(0);

  await press(page, info, page.locator('[data-add-instrument]'));
  const mine = panel(page, 'add-instrument').locator('[data-add-sound="bass/Wobble"]');
  await expect(mine).toHaveClass(/mine/);
  await press(page, info, mine);
  await expect(toast(page)).toContainText('Bass added, as Wobble');
  await expect(page.locator('[data-track]', { hasText: 'Bass' })).toContainText('Wobble');
});

test('A new kit shows a standard set of rows; add one more, write on it, take it away, and Undo', async ({ page }, info) => {
  await needsSound(page);
  let notes = await drumNotes(page, info);
  const row = (label, n) => notes.getByRole('button', { name: `${label}, step ${n}`, exact: true });
  // The starter kit: kick, snare, hats, clap, three toms, crash and ride; it starts on a crash.
  for (const label of ['Crash', 'Ride', 'Open', 'Hat', 'Clap', 'Snare', 'High tom', 'Mid tom', 'Low tom', 'Kick']) await expect(row(label, 1)).toHaveCount(1);
  await expect(row('Crash', 1)).toHaveAttribute('aria-pressed', 'true');
  await expect(row('Rim', 1)).toHaveCount(0);

  const plus = notes.locator('[data-add-drum-row]');
  await expect(plus).toHaveText(/Drum row/);
  await expect(plus).toHaveAttribute('data-help', /.+/);
  await press(page, info, plus);
  const rows = panel(page, 'drum-rows');
  await expect(rows).toBeVisible();
  await expect(rows.locator('[data-drum-row]')).toHaveCount(12);
  await expect(rows.locator('[data-drum-row][aria-checked="true"]')).toHaveCount(10);
  const rim = rows.locator('[data-drum-row="rim"]');
  await expect(rim).toHaveAttribute('aria-checked', 'false');
  await expect(rim).toHaveAttribute('data-help', /.+/);
  await press(page, info, rim);
  await expect(rim).toHaveAttribute('aria-checked', 'true');
  await expect(toast(page)).toContainText('Rim row added');
  await leaveRows(page, info);

  notes = isPhone(info) ? panel(page, 'notes') : page.locator('[data-inspector]');
  await press(page, info, row('Rim', 3));
  await expect(row('Rim', 3)).toHaveAttribute('aria-pressed', 'true');

  // Taking the row away takes its hit; Undo brings both back.
  await press(page, info, notes.locator('[data-add-drum-row]'));
  await press(page, info, panel(page, 'drum-rows').locator('[data-drum-row="rim"]'));
  await expect(toast(page)).toContainText('Rim row taken away');
  await press(page, info, toast(page).getByRole('button', { name: 'Undo' }));
  await expect(panel(page, 'drum-rows').locator('[data-drum-row="rim"]')).toHaveAttribute('aria-checked', 'true');
  await leaveRows(page, info);
  notes = isPhone(info) ? panel(page, 'notes') : page.locator('[data-inspector]');
  await expect(row('Rim', 3)).toHaveAttribute('aria-pressed', 'true');
});

test('Surprise me fills the kit’s other rows too', async ({ page }, info) => {
  const notes = await drumNotes(page, info);
  const names = async () => (await notes.locator('button[aria-pressed="true"][aria-label*=", step "]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label').split(',')[0]))).filter((n, i, a) => a.indexOf(n) === i);
  const seen = new Set(await names());
  for (let i = 0; i < 12 && !['Ride', 'High tom', 'Mid tom', 'Low tom'].some((n) => seen.has(n)); i++) {
    await press(page, info, notes.getByRole('button', { name: 'Surprise me' }).first());
    for (const n of await names()) seen.add(n);
  }
  expect(['Ride', 'High tom', 'Mid tom', 'Low tom'].some((n) => seen.has(n))).toBe(true);
});
