/* Flows for the polish round (docs/redesign/10-polish-and-interaction.md): each thing
   opens from itself, Blocks or Mix in place, the side panel that follows the pick, the
   mixer drawer, the loop bracket and the saved mark. Phone with touch, desktop with a mouse. */
const { test, expect } = require('@playwright/test');
const { isPhone, openApp, block, press, hold, panel, addInstrument, addBar, toast, openInstrument, showView, needsSound } = require('./helpers');

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test('A1 the instrument panel: Volume mutes the whole instrument', async ({ page }, info) => {
  await addInstrument(page, info, 'bass');
  const inst = await openInstrument(page, info, 'Bass');
  await press(page, info, inst.getByRole('radiogroup', { name: 'Part of Bass' }).getByRole('radio', { name: 'Volume' }));
  const volume = inst.locator('[data-part="volume"]');
  await expect(volume.getByRole('slider', { name: 'Bass volume' })).toBeVisible();
  const mute = volume.getByRole('button', { name: 'Mute Bass' });
  await press(page, info, mute);
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  await expect(toast(page)).toContainText('Bass muted');
});

test('A3 the song panel: name the song, and the saved mark shows it was kept', async ({ page }, info) => {
  await press(page, info, page.locator('[data-song-title]'));
  const name = page.locator('[data-song-title-input]');
  await name.fill('Night bus');
  await name.press('Enter');
  await expect(page.locator('[data-song-title]')).toContainText('Night bus');
  await expect(page.locator('[data-song-title] [data-saved="yes"]')).toBeVisible();
  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.locator('[data-song-title]')).toContainText('Night bus');
});

test('A4 phone: with a sheet up, Play and Undo stay in reach and leave the sheet open', async ({ page }, info) => {
  await needsSound(page);
  test.skip(!isPhone(info), 'the dock is the phone layout');
  await addInstrument(page, info, 'bass');
  const inst = await openInstrument(page, info, 'Bass');
  const play = page.locator('[data-play]');
  await press(page, info, play);
  await expect(play).toHaveText(/Stop/i);
  await expect(inst).toBeVisible();
  await press(page, info, inst.locator('[data-sound]').nth(1));
  await press(page, info, page.locator('[data-undo]'));
  await expect(inst).toBeVisible();
  await expect(toast(page)).toContainText('Undone: Bass sound');
  await press(page, info, play);
  await expect(play).toHaveText(/Play/i);
});

test('A2 Blocks or Mix: the rows become faders in place and back', async ({ page }, info) => {
  await addInstrument(page, info, 'bass');
  await showView(page, info, 'mix');
  const rows = page.locator('[data-timeline] [data-mix-track]');
  await expect(rows).toHaveCount(2);
  await expect(page.locator('[data-timeline] [data-cell]')).toHaveCount(0);
  await press(page, info, page.getByRole('button', { name: 'Solo Bass' }));
  await expect(page.getByRole('button', { name: 'Solo Bass' })).toHaveAttribute('aria-pressed', 'true');
  await showView(page, info, 'blocks');
  await expect(block(page, 'Bass', 1)).toBeVisible();
  if (!isPhone(info)) {
    // V switches too.
    await page.locator('body').click({ position: { x: 700, y: 600 } });
    await page.keyboard.press('v');
    await expect(rows).toHaveCount(2);
  }
});

test('A5 desktop: the side panel follows the pick, with a trail back to the song', async ({ page }, info) => {
  test.skip(isPhone(info), 'the side panel is the desktop layout');
  const side = page.locator('[data-inspector]');
  const trail = page.locator('[data-trail]');
  await block(page, 'Drums', 1).click();
  await expect(side).toHaveAttribute('data-focus', 'block');
  await expect(trail).toContainText(/Song.*Drums.*Bar 01/i);
  await side.locator('[data-sound-row]').click();
  await expect(side).toHaveAttribute('data-focus', 'track');
  await expect(side.locator('[data-instrument-panel]')).toBeVisible();
  await trail.getByRole('button', { name: 'Song' }).click();
  await expect(side).toHaveAttribute('data-focus', 'song');
  await expect(side.locator('[data-song-panel]')).toBeVisible();
});

test('A7 desktop: the mixer drawer opens with X and closes from its button', async ({ page }, info) => {
  test.skip(isPhone(info), 'the drawer is the desktop layout');
  await addInstrument(page, info, 'bass');
  await page.locator('body').click({ position: { x: 700, y: 600 } });
  await page.keyboard.press('x');
  const drawer = page.locator('[data-mixer]');
  await expect(drawer).toBeVisible();
  await expect(drawer.locator('[data-mix-track]')).toHaveCount(2);
  await expect(drawer.getByRole('slider', { name: 'Whole song volume' })).toBeVisible();
  await drawer.getByRole('button', { name: 'Close the mixer' }).click();
  await expect(drawer).toBeHidden();
});

test('C3 the loop bracket: its ends loop fewer bars, its label goes back to the whole song', async ({ page }, info) => {
  await addBar(page, info);
  await addBar(page, info);
  const bracket = page.locator('[data-loop-bracket]');
  // The whole song loops without a label (L10).
  await expect(bracket).not.toContainText('LOOP');
  const end = bracket.locator('[data-loop-edge="end"]');
  await end.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(bracket).toContainText('LOOP 01–02');
  if (!isPhone(info)) {
    // The start handle drags along the bar numbers.
    const start = bracket.locator('[data-loop-edge="start"]');
    const from = await start.boundingBox();
    const to = await page.locator('[data-bar="1"]').boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + 4, from.y + from.height / 2, { steps: 6 });
    await page.mouse.up();
    await expect(bracket).toContainText('LOOP 02');
  }
  await press(page, info, bracket.locator('[data-loop-clear]'));
  await expect(bracket).not.toContainText('LOOP');
});

test('B1 phone: the notes sheet opens at half height with the song in view, its grip makes it full', async ({ page }, info) => {
  test.skip(!isPhone(info), 'the sheet is the phone layout');
  await hold(page, block(page, 'Drums', 1));
  const sheet = panel(page, 'notes');
  await expect(sheet).toHaveAttribute('data-height', 'half');
  await expect(page.locator('[data-timeline]')).toBeVisible();
  await press(page, info, sheet.locator('[data-sheet-grip]'));
  await expect(sheet).toHaveAttribute('data-height', 'full');
  // The header names the block and has the one Done.
  await expect(sheet.getByRole('button', { name: 'Done' })).toHaveCount(1);
});

test('B3 and B5: the notes show the other instruments faintly, and a lane for louder and softer', async ({ page }, info) => {
  await addInstrument(page, info, 'bass');
  let editor;
  if (isPhone(info)) {
    await hold(page, block(page, 'Bass', 1));
    editor = panel(page, 'notes');
  } else {
    await block(page, 'Bass', 1).click();
    editor = page.locator('[data-inspector]');
  }
  await expect(editor.locator('[data-ghost]').first()).toBeVisible();
  const first = editor.locator('[data-accent]').first();
  await expect(first).toHaveAttribute('data-level', 'normal');
  await press(page, info, first);
  await expect(first).toHaveAttribute('data-level', 'loud');
  await press(page, info, first);
  await expect(first).toHaveAttribute('data-level', 'soft');
  await press(page, info, first);
  await expect(first).toHaveAttribute('data-level', 'normal');
});

test('G1 and G2 desktop: Ctrl+K finds and runs an action; ? lists every key', async ({ page }, info) => {
  test.skip(isPhone(info), 'keys are the desktop layout');
  await page.locator('body').click({ position: { x: 700, y: 600 } });
  await page.keyboard.press('Control+k');
  const box = page.locator('[data-command-box]');
  await expect(box).toBeVisible();
  await box.getByRole('combobox').fill('tempo');
  await page.keyboard.press('Enter');
  await expect(box).toBeHidden();
  await expect(panel(page, 'tempo')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('body').click({ position: { x: 700, y: 600 } });
  await page.keyboard.press('?');
  const keys = page.locator('[data-keys-sheet]');
  await expect(keys).toContainText('Shift+Space');
  await expect(keys).toContainText('Add a bar');
});

test('H6 Studio and Learn share one page: no reload between them', async ({ page }, info) => {
  await page.evaluate(() => (window.__stayed = true));
  await press(page, info, page.getByRole('button', { name: 'More' }));
  await press(page, info, page.getByRole('link', { name: 'Learn · lessons' }));
  await expect(page).toHaveURL(/\/learn$/);
  await expect(page.locator('main.learn')).toBeVisible();
  expect(await page.evaluate(() => window.__stayed)).toBe(true);
  await press(page, info, page.getByRole('link', { name: 'Studio', exact: true }));
  await expect(page.locator('[data-timeline]')).toBeVisible();
  expect(await page.evaluate(() => window.__stayed)).toBe(true);
});

test('H5 tablet: the picked block’s notes dock under the song', async ({ page }, info) => {
  test.skip(!isPhone(info), 'a tablet uses the touch layout');
  await page.setViewportSize({ width: 820, height: 1180 });
  await press(page, info, block(page, 'Drums', 1));
  const docked = page.locator('[data-docked-editor]');
  await expect(docked).toBeVisible();
  await expect(docked.getByRole('button', { name: 'Snare, step 2', exact: true })).toBeVisible();
  await expect(page.locator('[data-panel]')).toHaveCount(0);
});

test('C2 and C1: zoom changes the bar width; a long song gets a map that moves the view', async ({ page }, info) => {
  const zoom = page.locator('[data-overview] [data-zoom]');
  const width = async () => (await page.locator('[data-bar="0"]').boundingBox()).width;
  const normal = await width();
  await press(page, info, zoom.getByRole('button', { name: 'Zoom out' }));
  await expect.poll(width).toBeLessThan(normal * 0.8);
  await expect(zoom).toHaveAttribute('data-zoom', 'far');
  await press(page, info, zoom.getByRole('button', { name: 'Zoom in' }));
  await press(page, info, zoom.getByRole('button', { name: 'Zoom in' }));
  await expect.poll(width).toBeGreaterThan(normal * 1.2);
  // Close bars on a song wider than the screen: the map shows, and pressing its far end goes there.
  for (let i = 0; i < 8; i++) await addBar(page, info);
  const map = page.locator('[data-overview] [role="slider"]');
  await expect(map).toBeVisible();
  const box = await map.boundingBox();
  await press(page, info, map);
  if (isPhone(info)) await page.touchscreen.tap(box.x + box.width - 3, box.y + box.height / 2);
  else await page.mouse.click(box.x + box.width - 3, box.y + box.height / 2);
  await expect.poll(() => page.locator('[data-timeline]').evaluate((el) => el.scrollLeft)).toBeGreaterThan(100);
});

test('C5 named sections: name bars from the bar menu, press the name to loop them', async ({ page }, info) => {
  await addBar(page, info);
  const num = page.locator('[data-bar="0"]');
  if (isPhone(info)) await hold(page, num);
  else await num.click({ button: 'right' });
  await press(page, info, panel(page, 'bar-menu').locator('[data-name-section]'));
  const form = page.locator('[data-section-panel]');
  await press(page, info, form.getByRole('button', { name: 'Intro' }));
  await press(page, info, form.getByRole('button', { name: 'Save' }));
  const sec = page.locator('[data-section="0"]');
  await expect(sec).toContainText('Intro');
  await expect(toast(page)).toContainText('Intro: bars 1–2');
  await press(page, info, sec);
  await expect(sec).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-loop-bracket]')).toContainText('LOOP 01–02');
});

test('C6 pick several blocks: mute or clear them together, as one step', async ({ page }, info) => {
  await addBar(page, info);
  if (isPhone(info)) {
    await press(page, info, page.locator('[data-select-mode]'));
    await press(page, info, block(page, 'Drums', 1));
    await press(page, info, block(page, 'Drums', 2));
  } else {
    await block(page, 'Drums', 1).click();
    await block(page, 'Drums', 2).click({ modifiers: ['Shift'] });
    await expect(page.locator('[data-inspector]')).toHaveAttribute('data-focus', 'many');
  }
  const many = page.locator('[data-many-actions]');
  await expect(many.locator('[data-many-count]')).toHaveText('2 blocks picked');
  await expect(page.locator('[data-many-ring]')).toHaveCount(2);
  await press(page, info, many.getByRole('button', { name: /^Mute/ }));
  await expect(toast(page)).toContainText('2 blocks muted');
  await expect(block(page, 'Drums', 1)).toHaveAttribute('aria-pressed', 'false');
  await expect(block(page, 'Drums', 2)).toHaveAttribute('aria-pressed', 'false');
  await press(page, info, many.getByRole('button', { name: /Clear notes/ }));
  await expect(toast(page)).toContainText('2 blocks cleared');
  await press(page, info, page.locator('[data-undo]'));
  await expect(toast(page)).toContainText('Undone');
});
