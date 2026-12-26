/* My songs, sharing, the song file and download (docs/redesign/07, FLOW-28 to FLOW-32 and FLOW-34),
   and inserting or duplicating a bar (FLOW-09). Each runs at phone size with touch and at desktop
   size with a mouse. */
const fs = require('fs');
const { test, expect } = require('@playwright/test');
const { isPhone, openApp, press, hold, addBar, toast, panel, counter, needsSound } = require('./helpers');

test.beforeEach(async ({ page, context, browserName }) => {
  // Chromium copies only with the permission; the other engines do not know it.
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // Keeps what the app copies, since only Chromium lets a test read the clipboard back.
  await page.addInitScript(() => {
    const c = navigator.clipboard;
    if (!c) return;
    const write = c.writeText.bind(c);
    c.writeText = (text) => write(text).then(() => { window.__copied = text; });
  });
  await openApp(page);
});

const songsPanel = (page) => page.locator('[data-songs-panel]').last();
const rowTitles = (page) => songsPanel(page).locator('[data-song-row] .t b');

async function more(page, info, row) {
  await press(page, info, page.locator('[data-open="more"]').first());
  await press(page, info, page.locator(`[data-more="${row}"]`));
}

/** My songs: More on a phone, the song's name on desktop. */
async function openSongs(page, info) {
  if (isPhone(info)) await more(page, info, 'songs');
  else await press(page, info, page.locator('[data-song-title]').first());
  await expect(songsPanel(page)).toBeVisible();
}

async function close(page) {
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-panel]')).toHaveCount(0);
}

/** Renames the open song and waits for it to be saved. */
async function rename(page, info, title) {
  if (isPhone(info)) {
    await more(page, info, 'rename');
    await page.locator('[data-rename-input]').fill(title);
    await press(page, info, page.locator('[data-rename-save]'));
  } else {
    await press(page, info, page.locator('[data-song-title]').first());
    await page.locator('[data-songs-title]').fill(title);
    await page.locator('[data-songs-title]').press('Enter');
  }
  await close(page);
  await expect(page).toHaveTitle(`${title} · Loopbox`);
  await page.waitForTimeout(700);
}

async function newSong(page, info) {
  await openSongs(page, info);
  await press(page, info, songsPanel(page).locator('[data-songs-new]'));
  await press(page, info, page.locator('[data-style-empty]'));
  await expect(page.locator('[data-panel]')).toHaveCount(0);
}

async function copyLink(page, info) {
  if (isPhone(info)) await more(page, info, 'share');
  else await press(page, info, page.locator('[data-open="share"]'));
  await press(page, info, page.locator('[data-share-link]'));
  await expect(toast(page)).toContainText('Link copied');
  const link = await page.evaluate(() => window.__copied);
  await close(page);
  return link;
}

/** A second, empty browser, the same size as this one. */
async function stranger(browser, page, info) {
  const ctx = await browser.newContext({ viewport: page.viewportSize(), hasTouch: isPhone(info), isMobile: isPhone(info) });
  return ctx.newPage();
}

test('FLOW-28 share a song', async ({ page, browser }, info) => {
  await addBar(page, info);
  await rename(page, info, 'Night bus');
  const link = await copyLink(page, info);
  expect(link).toMatch(/\/studio#s=A/);

  const other = await stranger(browser, page, info);
  await other.goto(link);
  const bar = other.locator('[data-song-bar="visit"]');
  await expect(bar).toContainText('Shared song: Night bus');
  await expect(counter(other)).toHaveAttribute('aria-label', 'Bar 1 of 2');
  await press(other, info, bar.locator('[data-shared-keep]'));
  await expect(bar).toHaveCount(0);
  expect(await other.evaluate(() => location.hash)).toBe('');
  await openSongs(other, info);
  await expect(rowTitles(other)).toHaveText(['Night bus']);
  await other.reload();
  await expect(other).toHaveTitle('Night bus · Loopbox');
  await openSongs(other, info);
  await expect(rowTitles(other)).toHaveText(['Night bus']);
  await other.context().close();
});

test('FLOW-29 a shared song leaves my song alone', async ({ page }, info) => {
  await rename(page, info, 'Shared one');
  const link = await copyLink(page, info);
  await addBar(page, info);
  await rename(page, info, 'Mine');
  await page.goto('/');
  await page.goto(link);
  await expect(page.locator('[data-song-bar="visit"]')).toContainText('Shared one');
  await press(page, info, page.locator('[data-shared-close]'));
  await expect(page.locator('[data-song-bar]')).toHaveCount(0);
  await expect(page).toHaveTitle('Mine · Loopbox');
  await page.reload();
  await expect(page).toHaveTitle('Mine · Loopbox');
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 2');
  await openSongs(page, info);
  await expect(rowTitles(page)).toHaveText(['Mine']);
});

test('FLOW-30 My songs', async ({ page }, info) => {
  await rename(page, info, 'First');
  await newSong(page, info);
  await rename(page, info, 'Second');
  await openSongs(page, info);
  await expect(rowTitles(page)).toHaveText(['Second', 'First']);
  // Switch
  await press(page, info, songsPanel(page).locator('[data-song-row] .pick').nth(1));
  await expect(page).toHaveTitle('First · Loopbox');
  // Rename a song that is not open
  await openSongs(page, info);
  await press(page, info, songsPanel(page).locator('[data-song-menu]').first());
  await press(page, info, page.locator('[data-song-rename]'));
  await page.locator('[data-song-rename-input]').fill('Second, renamed');
  await press(page, info, page.locator('[data-song-rename-save]'));
  await expect(rowTitles(page)).toHaveText(['Second, renamed', 'First']);
  // Duplicate opens the copy, after the original
  await press(page, info, songsPanel(page).locator('[data-song-menu]').nth(1));
  await press(page, info, page.locator('[data-song-duplicate]'));
  await expect(page).toHaveTitle('First copy · Loopbox');
  // Delete with Undo
  await openSongs(page, info);
  await expect(rowTitles(page)).toHaveText(['Second, renamed', 'First', 'First copy']);
  await press(page, info, songsPanel(page).locator('[data-song-menu]').first());
  await press(page, info, page.locator('[data-song-delete]'));
  await expect(rowTitles(page)).toHaveText(['First', 'First copy']);
  await press(page, info, toast(page).getByRole('button', { name: 'Undo' }));
  await expect(rowTitles(page)).toHaveText(['Second, renamed', 'First', 'First copy']);
  // All there after a reload, with the same song open
  await page.reload();
  await expect(page).toHaveTitle('First copy · Loopbox');
  await openSongs(page, info);
  await expect(rowTitles(page)).toHaveText(['Second, renamed', 'First', 'First copy']);
  await expect(songsPanel(page).locator('[aria-current="true"]')).toContainText('First copy');
});

test('FLOW-31 song file', async ({ page }, info) => {
  await addBar(page, info);
  await rename(page, info, 'Backed up');
  if (isPhone(info)) await more(page, info, 'share');
  else await press(page, info, page.locator('[data-open="share"]'));
  const saving = page.waitForEvent('download');
  await press(page, info, page.locator('[data-share-file]'));
  const file = await saving;
  expect(file.suggestedFilename()).toBe('Backed up.loopbox');
  const path = info.outputPath('Backed up.loopbox');
  await file.saveAs(path);
  await close(page);
  // Delete the song (a second one is needed: the last song cannot be deleted).
  await newSong(page, info);
  await openSongs(page, info);
  await press(page, info, songsPanel(page).locator('[data-song-menu]').nth(1));
  await press(page, info, page.locator('[data-song-delete]'));
  await expect(rowTitles(page)).toHaveCount(1);
  // Open the file
  await press(page, info, songsPanel(page).locator('[data-songs-shared]'));
  const choosing = page.waitForEvent('filechooser');
  await press(page, info, page.locator('[data-shared-file]'));
  await (await choosing).setFiles(path);
  await expect(page.locator('[data-song-bar="visit"]')).toContainText('Backed up');
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 2');
  expect(fs.readFileSync(path, 'utf8')).toContain('"loopbox":1');
});

test('FLOW-32 a broken link', async ({ page }, info) => {
  await rename(page, info, 'Untouched');
  const link = await copyLink(page, info);
  await page.goto('/');
  await page.goto(link.slice(0, link.length - 6));
  await expect(page.locator('[data-refused="cut-off"]')).toContainText('This link is incomplete');
  await press(page, info, page.locator('[data-refused-ok]'));
  await expect(page.locator('[data-song-bar]')).toHaveCount(0);
  await expect(page).toHaveTitle('Untouched · Loopbox');
});

test('FLOW-34 download as audio', async ({ page }, info) => {
  await needsSound(page);
  await addBar(page, info);
  await rename(page, info, 'Night bus');
  await more(page, info, 'download');
  await expect(page.locator('[data-download-info]')).toContainText('Night bus.wav');
  const saving = page.waitForEvent('download', { timeout: 30000 });
  await press(page, info, page.locator('[data-download-start]'));
  const file = await saving;
  expect(file.suggestedFilename()).toBe('Night bus.wav');
  const wav = fs.readFileSync(await file.path());
  expect(wav.subarray(0, 4).toString()).toBe('RIFF');
  expect(wav.subarray(8, 12).toString()).toBe('WAVE');
  let peak = 0;
  for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
  expect(peak).toBeGreaterThan(1000);
  await expect(toast(page)).toContainText('Saved Night bus.wav');
});

test('FLOW-09 insert and duplicate a bar', async ({ page }, info) => {
  await addBar(page, info);
  const barMenu = async (n) => {
    const num = page.locator(`[data-bar="${n}"]`);
    if (isPhone(info)) await hold(page, num);
    else await num.click({ button: 'right' });
    await expect(panel(page, 'bar-menu')).toBeVisible();
  };
  await barMenu(0);
  await press(page, info, panel(page, 'bar-menu').locator('[data-bar-duplicate]'));
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 3');
  await expect(toast(page)).toContainText('Bar 1 duplicated');
  await barMenu(0);
  await press(page, info, panel(page, 'bar-menu').locator('[data-bar-insert]'));
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 4');
  await expect(toast(page)).toContainText('Bar 1 added');
  await press(page, info, toast(page).getByRole('button', { name: 'Undo' }));
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 3');
});
