/* The flow matrix, one test per row (docs/redesign/04-screens-and-flows.md).
   Each test runs at phone size with touch and at desktop size with a mouse. */
const { test, expect } = require('@playwright/test');
const { steady, isPhone, openApp, block, press, hold, driftHold, flickUp, holdDrag, mouseDrag, dragIn, addInstrument, addBar, toast, panel, counter, openSongRow, openInstrument, showView, needsSound } = require('./helpers');

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

/** Phone: the dots beside the selected block open its menu. */
async function blockMenu(page, item) {
  await page.getByRole('button', { name: 'More for this block' }).tap();
  await panel(page, 'block-menu').getByRole('button', { name: item }).tap();
}

/** The notes editor for a block: a sheet on a phone, the side panel on desktop. */
async function openEditor(page, info, instrument, bar) {
  if (isPhone(info)) {
    await hold(page, block(page, instrument, bar));
    const notes = panel(page, 'notes');
    await expect(notes).toBeVisible();
    await steady(page, notes);
    return notes;
  }
  await block(page, instrument, bar).click();
  return page.locator('[data-inspector]');
}

test('FLOW-01 play and stop', async ({ page }, info) => {
  await needsSound(page);
  await addBar(page, info);
  const play = page.locator('[data-play]');
  await expect(play).toHaveText(/Play/i);
  await press(page, info, play);
  await expect(play).toHaveText(/Stop/i);
  // The song moves on to bar 2 and loops back to bar 1.
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 2 of 2', { timeout: 6000 });
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 2', { timeout: 6000 });
  await press(page, info, play);
  await expect(play).toHaveText(/Play/i);
  if (!isPhone(info)) {
    await page.locator('body').press('Space');
    await expect(play).toHaveText(/Stop/i);
    await page.locator('body').press('Space');
    await expect(play).toHaveText(/Play/i);
  }
});

test('FLOW-01 a browser without sound says so on Play, and the message stays put', async ({ page }, info) => {
  await page.addInitScript(() => {
    for (const k of ['AudioContext', 'webkitAudioContext', 'OfflineAudioContext', 'webkitOfflineAudioContext']) delete window[k];
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.reload();
  const play = page.locator('[data-play]');
  await press(page, info, play);
  await expect(toast(page)).toContainText('Sound is off');
  await expect(play).toHaveText(/Play/i);
  expect(errors).toEqual([]);
});

test('FLOW-02 and FLOW-03 select and mute a block', async ({ page }, info) => {
  const drums = block(page, 'Drums', 1);
  await expect(drums).toHaveAttribute('aria-pressed', 'true');
  if (isPhone(info)) {
    // A tap selects and mutes.
    await drums.tap();
    await expect(drums).toHaveAttribute('aria-pressed', 'false');
    await expect(drums).toHaveClass(/selected/);
    await expect(page.locator('[data-block-actions]')).toContainText('Drums, bar 01 (muted)');
    await drums.tap();
    await expect(drums).toHaveAttribute('aria-pressed', 'true');
  } else {
    // A click only selects; the hover switch and M mute.
    await drums.click();
    await expect(drums).toHaveClass(/selected/);
    await expect(drums).toHaveAttribute('aria-pressed', 'true');
    await drums.hover();
    await page.getByRole('button', { name: 'Mute', exact: true }).click();
    await expect(drums).toHaveAttribute('aria-pressed', 'false');
    await drums.click();
    await page.keyboard.press('m');
    await expect(drums).toHaveAttribute('aria-pressed', 'true');
  }
});

test('FLOW-02 a block muted while playing waits for the bar line', async ({ page }, info) => {
  await needsSound(page);
  const drums = block(page, 'Drums', 1);
  await press(page, info, page.locator('[data-play]'));
  await expect(page.locator('[data-play]')).toHaveText(/Stop/i);
  await page.waitForTimeout(300); // let the first bar begin
  if (isPhone(info)) await drums.tap();
  else {
    await drums.click();
    await page.keyboard.press('m');
  }
  await expect(drums).toHaveClass(/waiting/);
  await expect(drums).not.toHaveClass(/waiting/, { timeout: 4000 });
  await expect(drums).toHaveAttribute('aria-pressed', 'false');
});

test('FLOW-04 edit notes', async ({ page }, info) => {
  const drums = block(page, 'Drums', 1);
  let editor;
  if (isPhone(info)) {
    // Holding the block opens the notes sheet and loops the block.
    await hold(page, drums);
    editor = panel(page, 'notes');
    await expect(editor).toBeVisible();
    await expect(editor.getByRole('button', { name: 'Loop this bar' })).toHaveAttribute('aria-pressed', 'true');
  } else {
    await drums.click();
    editor = page.locator('[data-inspector]');
  }
  const step = editor.getByRole('button', { name: 'Snare, step 2', exact: true });
  await expect(step).toHaveAttribute('aria-pressed', 'false');
  await press(page, info, step);
  await expect(step).toHaveAttribute('aria-pressed', 'true');
  await press(page, info, step);
  await expect(step).toHaveAttribute('aria-pressed', 'false');

  if (isPhone(info)) {
    // The second half of the bar is on the next page, named by the song's bar: "1 · 9–16".
    const laterSteps = editor.getByRole('radio', { name: '1 · 9–16' });
    await laterSteps.scrollIntoViewIfNeeded();
    await laterSteps.tap();
    await expect(editor.getByRole('button', { name: 'Kick, step 9', exact: true })).toBeVisible();
    await editor.getByRole('button', { name: 'Done' }).tap();
    await expect(editor).toBeHidden();
    // The button does the same as the hold.
    await page.getByRole('button', { name: 'Edit notes' }).tap();
    await expect(panel(page, 'notes')).toBeVisible();
  }
});

test('FLOW-04 a hold with a drifting fingertip still opens the notes', async ({ page }, info) => {
  test.skip(!isPhone(info), 'a touch hold; the mouse opens notes with a click');
  const drums = block(page, 'Drums', 1);
  // Drift while resting (under the hold slop), then drift after the hold (under the drag distance).
  for (const [before, after] of [[[[4, 3], [8, 5], [10, 6]], []], [[], [[5, 3], [10, 6], [13, 7]]]]) {
    await driftHold(page, drums, before, after);
    const notes = panel(page, 'notes');
    await expect(notes).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-panel]')).toHaveCount(0);
  }
  // Nothing was copied by the drift.
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 1');
});

test('FLOW-04 painting across steps is one undo', async ({ page }, info) => {
  test.skip(isPhone(info), 'mouse painting; the phone path is covered by taps above');
  await block(page, 'Drums', 1).click();
  const editor = page.locator('[data-inspector]');
  const hat = (n) => editor.getByRole('button', { name: `Clap, step ${n}`, exact: true });
  await mouseDrag(page, hat(2), hat(4));
  for (const n of [2, 3, 4]) await expect(hat(n)).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  for (const n of [2, 3, 4]) await expect(hat(n)).toHaveAttribute('aria-pressed', 'false');
});

test('FLOW-05 surprise me, with undo', async ({ page }, info) => {
  await addInstrument(page, info, 'bass');
  const bass = block(page, 'Bass', 1);
  if (isPhone(info)) {
    await flickUp(page, bass);
    await expect(toast(page)).toContainText('Surprise me for Bass');
    await toast(page).getByRole('button', { name: 'Undo' }).tap();
    await expect(toast(page)).toBeHidden();
    // The button does the same as the flick.
    await bass.tap();
    await page.getByRole('button', { name: 'Surprise me' }).tap();
    await expect(toast(page)).toContainText('Surprise me for Bass');
  } else {
    await bass.click();
    await page.keyboard.press('r');
    await expect(toast(page)).toContainText('Surprise me for Bass');
    await bass.hover();
    await page.locator('.quick').getByRole('button', { name: 'Surprise me' }).click();
    await expect(toast(page)).toContainText('Surprise me for Bass');
  }
});

test('FLOW-06 fill an empty slot', async ({ page }, info) => {
  await addBar(page, info);
  // Make bar 2 empty, then press the empty slot.
  if (isPhone(info)) {
    await block(page, 'Drums', 2).tap();
    await blockMenu(page, 'Delete');
  } else {
    await block(page, 'Drums', 2).click();
    await page.keyboard.press('Delete');
  }
  const slot = block(page, 'Drums', 2);
  await expect(slot).toHaveAttribute('aria-label', 'Drums, bar 2, empty');
  await press(page, info, slot);
  await expect(block(page, 'Drums', 2)).toHaveAttribute('aria-label', 'Drums, bar 2');
  await expect(block(page, 'Drums', 2)).toHaveAttribute('aria-pressed', 'true');
});

test('FLOW-07 copy a block to another bar', async ({ page }, info) => {
  await addBar(page, info);
  await addBar(page, info);
  await addInstrument(page, info, 'bass');
  // Empty Bass bar 3, then copy bar 1 onto it.
  if (isPhone(info)) {
    await block(page, 'Bass', 3).tap();
    await blockMenu(page, 'Delete');
    await expect(block(page, 'Bass', 3)).toHaveAttribute('aria-label', /empty/);
    await holdDrag(page, block(page, 'Bass', 1), block(page, 'Bass', 3));
  } else {
    await block(page, 'Bass', 3).click();
    await page.keyboard.press('Delete');
    await expect(block(page, 'Bass', 3)).toHaveAttribute('aria-label', /empty/);
    await mouseDrag(page, block(page, 'Bass', 1), block(page, 'Bass', 3));
  }
  await expect(toast(page)).toContainText('Copied to bar 3');
  await expect(block(page, 'Bass', 3)).toHaveAttribute('aria-label', 'Bass, bar 3');

  // "Copy to next bar" (D on desktop) grows the song when the block is in the last bar.
  if (isPhone(info)) await blockMenu(page, 'Copy to next bar');
  else await page.keyboard.press('d');
  await expect(toast(page)).toContainText('Copied to bar 4');
  await expect(block(page, 'Bass', 4)).toHaveAttribute('aria-label', 'Bass, bar 4');
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 4');
});

test('FLOW-08 add a bar', async ({ page }, info) => {
  await addBar(page, info);
  await expect(block(page, 'Drums', 2)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-bar="1"]')).toBeVisible();
  // The button at the end of the bar numbers does the same.
  await press(page, info, page.locator('[data-add-bar]'));
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 3');
});

test('FLOW-09 remove a bar', async ({ page }, info) => {
  await addBar(page, info);
  await addBar(page, info);
  const two = page.locator('[data-bar="1"]');
  if (isPhone(info)) await hold(page, two);
  else await two.click({ button: 'right' });
  await expect(panel(page, 'bar-menu')).toBeVisible();
  await press(page, info, panel(page, 'bar-menu').getByRole('button', { name: 'Remove this bar' }));
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 2');
  await expect(toast(page)).toContainText('Bar 2 removed');
  await press(page, info, toast(page).getByRole('button', { name: 'Undo' }));
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 3');
});

test('FLOW-10 jump to a bar', async ({ page }, info) => {
  await needsSound(page);
  await addBar(page, info);
  await addBar(page, info);
  // Stopped: pressing a bar number plays from there.
  await press(page, info, page.locator('[data-bar="2"]'));
  await expect(page.locator('[data-play]')).toHaveText(/Stop/i);
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 3 of 3');
  // Playing: the jump is marked and happens at the next bar line.
  await press(page, info, page.locator('[data-bar="1"]'));
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 2 of 3', { timeout: 6000 });
});

test('FLOW-11 add an instrument', async ({ page }, info) => {
  await addBar(page, info);
  await addInstrument(page, info, 'lead');
  // It arrives with an idea in every bar, selected.
  await expect(block(page, 'Lead', 1)).toHaveAttribute('aria-pressed', 'true');
  await expect(block(page, 'Lead', 2)).toHaveAttribute('aria-pressed', 'true');
  await expect(toast(page)).toContainText('Lead added');
  await addInstrument(page, info, 'lead');
  await expect(block(page, 'Lead 2', 1)).toBeVisible();
});

test('FLOW-12 tempo and key', async ({ page }, info) => {
  const tempo = page.locator('[data-readout="tempo"]');
  await openSongRow(page, info, 'tempo');
  await expect(panel(page, 'tempo')).toBeVisible();
  await press(page, info, panel(page, 'tempo').getByRole('button', { name: /Dance/ }));
  await expect(tempo).toContainText('124');
  await panel(page, 'tempo').getByRole('slider').fill('90');
  await expect(tempo).toContainText('90');

  // Desktop: the Key chip in the top bar switches panels in one press. Phone: back to the song, then Key.
  const key = page.locator('[data-readout="key"]');
  if (isPhone(info)) {
    await press(page, info, page.getByRole('button', { name: 'Back' }));
    await press(page, info, page.locator('[data-song-row="key"]'));
  } else {
    await press(page, info, key);
  }
  await expect(panel(page, 'tempo')).toBeHidden();
  await expect(panel(page, 'key')).toBeVisible();
  await press(page, info, panel(page, 'key').getByRole('radio', { name: 'D', exact: true }));
  await press(page, info, panel(page, 'key').getByRole('radio', { name: 'Major' }));
  await expect(key).toContainText('D');
  await expect(key).toContainText(/maj/i);
});

test('FLOW-13 undo and redo', async ({ page }, info) => {
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  await expect(undo).toBeDisabled();
  await addBar(page, info);
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 2');
  await press(page, info, undo);
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 1');
  // Undo says what it took back, and offers to bring it back (docs/redesign/10, D2).
  await expect(toast(page)).toContainText('Undone: Bar 2 added');
  if (isPhone(info)) {
    await page.locator('[data-open="more"]').tap();
    await panel(page, 'more').getByRole('button', { name: 'Redo' }).tap();
  } else {
    await page.locator('[data-redo]').click();
    await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 2');
    await page.locator('body').press('Control+z');
    await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 1');
    await page.locator('body').press('Control+Shift+z');
  }
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 2');
});

test('FLOW-13 the undo list goes back several steps at once', async ({ page }, info) => {
  await addBar(page, info);
  await addBar(page, info);
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 3');
  const undo = page.locator('[data-undo]');
  if (isPhone(info)) await hold(page, undo);
  else await undo.click({ button: 'right' });
  const list = panel(page, 'undo-list');
  await expect(list).toContainText('Bar 3 added');
  await expect(list).toContainText('Bar 2 added');
  await press(page, info, list.getByRole('button', { name: /Bar 2 added/ }));
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 1');
  await expect(toast(page)).toContainText('Undid 2 steps');
});

test('FLOW-14 contextual hints are opt-in and can be replayed', async ({ page }, info) => {
  await needsSound(page);
  const coach = page.locator('[data-coach]');
  await expect(coach).toBeHidden();
  await press(page, info, page.locator('[data-open="more"]'));
  await press(page, info, page.locator('[data-more="hints"]'));
  await expect(coach).toHaveAttribute('data-coach', '0');
  await press(page, info, page.locator('[data-play]'));
  await expect(coach).toHaveAttribute('data-coach', '1');
  await press(page, info, page.locator('[data-play]'));
  if (isPhone(info)) await block(page, 'Drums', 1).tap();
  else {
    await block(page, 'Drums', 1).click();
    await page.keyboard.press('m');
  }
  await expect(coach).toHaveAttribute('data-coach', '2');
  await addBar(page, info);
  await expect(coach).toBeHidden();
  // They stay away after a reload, and More brings them back.
  await page.reload();
  await expect(page.locator('[data-timeline]')).toBeVisible();
  await expect(coach).toBeHidden();
  await press(page, info, page.locator('[data-open="more"]'));
  await press(page, info, page.locator('[data-more="hints"]'));
  await expect(coach).toHaveAttribute('data-coach', '0');
});

test('FLOW-15 More menu goes deeper and back', async ({ page }, info) => {
  const more = page.locator('[data-open="more"]');
  await press(page, info, more);
  await expect(panel(page, 'more')).toBeVisible();
  await press(page, info, page.locator('[data-more="song"]'));
  await expect(panel(page, 'song')).toBeVisible();
  await expect(panel(page, 'more')).toBeHidden();
  await press(page, info, page.getByRole('button', { name: 'Back' }));
  await expect(panel(page, 'more')).toBeVisible();
  await press(page, info, page.locator('[data-more="new"]'));
  await press(page, info, page.locator('[data-style-empty]'));
  await expect(toast(page)).toContainText('Started a new song');
});

test('FLOW-16 change a block’s length', async ({ page }, info) => {
  await addBar(page, info);
  let editor;
  if (isPhone(info)) {
    await hold(page, block(page, 'Drums', 1));
    editor = panel(page, 'notes');
  } else {
    await block(page, 'Drums', 1).click();
    editor = page.locator('[data-inspector]');
  }
  await press(page, info, editor.getByRole('radio', { name: '2', exact: true }));
  await expect(toast(page)).toContainText('Now 2 bars long. It replaced the block after it.');
  await expect(block(page, 'Drums', 1)).toHaveAttribute('aria-label', 'Drums, bar 1 to 2');
  await expect(page.locator('[data-cell][aria-label^="Drums"]')).toHaveCount(1);
  // Four bars makes the song longer.
  await press(page, info, editor.getByRole('radio', { name: '4', exact: true }));
  await expect(counter(page)).toHaveAttribute('aria-label', /of 4$/);
});

test('FLOW-17 steps in a bar are chosen on the block', async ({ page }, info) => {
  await needsSound(page);
  await addBar(page, info);
  let editor = await openEditor(page, info, 'Drums', 1);
  const steps = editor.getByRole('radiogroup', { name: 'Steps in a bar' });
  await expect(steps.getByRole('radio', { name: '16, 1/16', exact: true })).toHaveAttribute('aria-checked', 'true');
  await press(page, info, steps.getByRole('radio', { name: '8, 1/8', exact: true }));
  await expect(toast(page)).toContainText('8 steps a bar');
  await expect(editor.getByRole('button', { name: /^Kick, step/ })).toHaveCount(8);
  // Only this block changed: the next bar still has sixteen.
  if (isPhone(info)) await editor.getByRole('button', { name: 'Done' }).tap();
  editor = await openEditor(page, info, 'Drums', 2);
  await expect(editor.getByRole('radiogroup', { name: 'Steps in a bar' }).getByRole('radio', { name: '16, 1/16', exact: true })).toHaveAttribute('aria-checked', 'true');
  // Both still play together.
  if (isPhone(info)) await editor.getByRole('button', { name: 'Done' }).tap();
  await press(page, info, page.locator('[data-play]'));
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 2 of 2', { timeout: 6000 });
});

test('FLOW-17 more tools: grooves for drums, chords and moves for notes', async ({ page }, info) => {
  let editor = await openEditor(page, info, 'Drums', 1);
  await press(page, info, editor.getByRole('button', { name: 'More tools' }));
  const groove = editor.locator('.fold .body').getByRole('button').first();
  await press(page, info, groove);
  await expect(toast(page)).toContainText('groove');
  if (isPhone(info)) {
    await editor.getByRole('button', { name: 'Done' }).tap();
    await expect(editor).toBeHidden();
  }

  await addInstrument(page, info, 'bass');
  editor = await openEditor(page, info, 'Bass', 1);
  const tools = editor.getByRole('button', { name: 'More tools' });
  if ((await tools.getAttribute('aria-expanded')) !== 'true') await press(page, info, tools);
  for (const name of ['Up', 'Down', 'Earlier', 'Later', 'Mutate', 'Use my chords', 'Change chords']) {
    await expect(editor.getByRole('button', { name, exact: true })).toBeVisible();
  }
  await press(page, info, editor.getByRole('button', { name: 'Use my chords' }));
  await expect(toast(page)).toContainText('Using the song');
});

test('FLOW-18 pick a built-in sound from the instrument panel', async ({ page }, info) => {
  const label = page.locator('[data-track]').first();
  await expect(label).toContainText('Boom');
  const inst = await openInstrument(page, info, 'Drums');
  const second = inst.locator('[data-sound]').nth(1);
  const name = await second.getAttribute('data-sound');
  await press(page, info, second);
  await expect(second).toHaveAttribute('aria-pressed', 'true');
  await expect(inst).toContainText(name);
  if (isPhone(info)) await press(page, info, inst.locator('.done'));
  await expect(label).toContainText(name);
});

test('the song is still there after a reload', async ({ page }, info) => {
  await addBar(page, info);
  await addInstrument(page, info, 'bass');
  await openSongRow(page, info, 'tempo');
  await press(page, info, panel(page, 'tempo').getByRole('button', { name: /Chill/ }));
  await page.waitForTimeout(700); // saving waits a moment after the last change
  await page.reload();
  await expect(block(page, 'Bass', 2)).toBeVisible();
  await expect(page.locator('[data-readout="tempo"]')).toContainText('85');
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 1 of 2');
});

test('narrow phone keeps selected metadata and navigation reachable', async ({ page }, info) => {
  test.skip(!isPhone(info), 'narrow reflow is a phone-only check');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.reload();
  await addInstrument(page, info, 'bass');
  await block(page, 'Bass', 1).tap();
  await expect(page.locator('[data-block-actions] .what b')).toContainText('Bass, bar 01');
  await expect(page.locator('[data-song-title]')).toBeVisible();
  await expect(page.locator('[data-play]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'More', exact: true })).toBeVisible();
  const metrics = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth }));
  expect(metrics.width).toBeLessThanOrEqual(metrics.viewport);
});

test('night mode keeps the phone controls readable and in bounds', async ({ page }, info) => {
  test.skip(!isPhone(info), 'theme reflow is covered on the phone layout');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 390, height: 700 });
  await page.reload();
  await page.locator('[data-open="more"]').tap();
  await page.locator('[data-more="night"]').tap();
  await expect(page.locator('[data-more="night"]')).toHaveAttribute('aria-pressed', 'true');
  const metrics = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    viewport: innerWidth,
    paper: getComputedStyle(document.documentElement).getPropertyValue('--paper').trim(),
    ink: getComputedStyle(document.documentElement).getPropertyValue('--ink').trim(),
  }));
  expect(metrics.width).toBeLessThanOrEqual(metrics.viewport);
  expect(metrics.paper).toBe('#1d2135');
  expect(metrics.ink).toBe('#e6e5dd');
  await page.locator('[data-more="night"]').tap();
});

test('FLOW-19 instrument panel: pick, shape and save a sound', async ({ page }, info) => {
  await addInstrument(page, info, 'bass');
  const sounds = await openInstrument(page, info, 'Bass');
  await expect(sounds).toHaveAttribute('data-instrument-panel', /.+/);
  const second = sounds.locator('[data-sound]').nth(1);
  const name = await second.getAttribute('data-sound');
  await press(page, info, second);
  await expect(second).toHaveAttribute('aria-pressed', 'true');

  // Simple: the Brightness and Space pad and Punch. Every other setting is a section away.
  await expect(sounds.locator('[data-pad]')).toBeVisible();
  await expect(sounds.getByRole('slider', { name: 'Punch' })).toBeVisible();
  await expect(sounds.locator('[data-section]')).toHaveText([/Wave/, /Note shape/, /Tone/, /Motion/, /Space/]);

  // Keep it under a name of your own.
  await press(page, info, sounds.getByRole('button', { name: /Save mine/ }));
  await sounds.getByLabel('Name for your sound').fill('Wobble');
  await sounds.getByLabel('Name for your sound').press('Enter');
  await expect(toast(page)).toContainText('Saved as Wobble');
  await expect(sounds.locator('[data-sound="Wobble"]')).toHaveAttribute('aria-pressed', 'true');

  // The song shows the sound by name.
  if (isPhone(info)) await press(page, info, sounds.locator('.done'));
  await expect(page.locator('[data-track]').nth(1)).toContainText('Wobble');
  expect(name).toBeTruthy();
});

test('FLOW-20 Mix view of the song rows: loudness, mute and solo', async ({ page }, info) => {
  await addInstrument(page, info, 'bass');
  await showView(page, info, 'mix');
  const mix = page.locator('[data-timeline]');
  await expect(mix.locator('[data-mix-song]')).toBeVisible();
  await expect(mix.locator('[data-mix-track]')).toHaveCount(2);
  const mute = mix.getByRole('button', { name: 'Mute Drums' });
  await press(page, info, mute);
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  const solo = mix.getByRole('button', { name: 'Solo Bass' });
  await press(page, info, solo);
  await expect(solo).toHaveAttribute('aria-pressed', 'true');
  await expect(mix.getByRole('slider', { name: 'Drums volume' })).toBeVisible();
  await expect(mix.getByRole('slider', { name: 'Whole song volume' })).toBeVisible();
});

test('FLOW-21 What’s this? explains a control without using it', async ({ page }, info) => {
  await needsSound(page);
  await press(page, info, page.locator('[data-open="explain"]').first());
  const bar = page.locator('[data-explain]');
  await expect(bar).toBeVisible();
  const play = page.locator('[data-play]');
  await press(page, info, play);
  await expect(bar).toContainText('Starts the song');
  await expect(play).toHaveText(/Play/i); // it was explained, not pressed
  await press(page, info, block(page, 'Drums', 1));
  await expect(block(page, 'Drums', 1)).toHaveAttribute('aria-pressed', 'true');
  await press(page, info, bar.getByRole('button', { name: 'Done' }));
  await expect(bar).toBeHidden();
  await press(page, info, play);
  await expect(play).toHaveText(/Stop/i);
});

test('FLOW-22 the song’s chords', async ({ page }, info) => {
  await openSongRow(page, info, 'chords');
  const chords = panel(page, 'chords');
  await expect(chords).toBeVisible();
  await press(page, info, chords.getByRole('button', { name: /^Beat 2:/ }));
  await press(page, info, chords.getByRole('radiogroup').getByRole('button').nth(3));
  await expect(chords.getByRole('button', { name: /^Beat 2:/ })).toHaveAttribute('aria-label', 'Beat 2: Dm');
});

test('FLOW-23 Night mode is a switch in More and is remembered', async ({ page }, info) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.reload();
  const html = page.locator('html');
  const night = page.locator('[data-more="night"]');
  await press(page, info, page.locator('[data-open="more"]'));
  await expect(night).toHaveAttribute('aria-pressed', 'false');
  await press(page, info, night);
  // The menu stays open, so the switch can be flipped straight back.
  await expect(night).toHaveAttribute('aria-pressed', 'true');
  await expect(html).toHaveAttribute('data-theme', 'dark');

  await page.reload();
  await expect(page.locator('[data-timeline]')).toBeVisible();
  await expect(html).toHaveAttribute('data-theme', 'dark');

  // Choosing what the device already uses goes back to following the device.
  await press(page, info, page.locator('[data-open="more"]'));
  await press(page, info, night);
  await expect(night).toHaveAttribute('aria-pressed', 'false');
  await expect(html).not.toHaveAttribute('data-theme', /.+/);
});

test('a press outside a sheet closes it and leaves the song alone', async ({ page }, info) => {
  test.skip(!isPhone(info), 'sheets are the phone form of a panel');
  const drums = block(page, 'Drums', 1);
  await expect(drums).toHaveAttribute('aria-pressed', 'true');
  // The bar menu is a short sheet, so the block stays in view above it.
  await hold(page, page.locator('[data-bar="0"]'));
  await expect(panel(page, 'bar-menu')).toBeVisible();
  await drums.tap();
  await expect(panel(page, 'bar-menu')).toBeHidden();
  await expect(drums).toHaveAttribute('aria-pressed', 'true'); // not muted by the closing press
  await drums.tap();
  await expect(drums).toHaveAttribute('aria-pressed', 'false'); // the next press works as usual
});

test('a phone on its side keeps the song and the thumb controls on screen', async ({ page }, info) => {
  test.skip(!isPhone(info), 'the sideways layout belongs to the phone shell');
  await page.setViewportSize({ width: 844, height: 390 });
  const song = await page.locator('[data-timeline]').boundingBox();
  const dock = await page.locator('[data-dock]').boundingBox();
  const play = await page.locator('[data-play]').boundingBox();
  expect(song.height).toBeGreaterThan(150);
  expect(dock.x).toBeGreaterThanOrEqual(song.x + song.width - 1); // beside the song, not under it
  expect(play.y + play.height).toBeLessThanOrEqual(390);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(wide).toBeLessThanOrEqual(0);
});

test('the narrowest desktop window keeps the whole top bar on screen', async ({ page }, info) => {
  test.skip(isPhone(info), 'the top bar with every control is the desktop one');
  await page.setViewportSize({ width: 900, height: 600 });
  for (const control of [page.locator('[data-open="more"]'), page.locator('[data-open="explain"]'), page.getByRole('button', { name: 'Undo', exact: true })]) {
    const box = await control.boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(900);
  }
});

test('the playhead glides at an even speed, with swing on too', async ({ page }, info) => {
  await needsSound(page);
  await addBar(page, info);
  await openSongRow(page, info, 'swing');
  await panel(page, 'swing').getByRole('slider').fill('100');
  await page.keyboard.press('Escape');
  await press(page, info, page.locator('[data-play]'));
  await expect(page.locator('[data-play]')).toHaveText(/Stop/i);

  // Where the line is on each screen frame for about two seconds.
  const xs = await page.evaluate(
    () =>
      new Promise((done) => {
        const head = document.querySelector('[data-timeline] .head');
        const out = [];
        const t0 = performance.now();
        const frame = () => {
          if (getComputedStyle(head).opacity === '1') out.push(head.getBoundingClientRect().left);
          if (performance.now() - t0 < 2200) requestAnimationFrame(frame);
          else done(out);
        };
        requestAnimationFrame(frame);
      }),
  );
  expect(xs.length).toBeGreaterThan(30);
  let still = 0;
  let longestStill = 0;
  for (let i = 1; i < xs.length; i++) {
    const dx = xs[i] - xs[i - 1];
    if (dx < -40) continue; // the loop back to bar 1
    expect(dx).toBeGreaterThanOrEqual(-0.5); // never steps back inside the song
    expect(dx).toBeLessThan(14); // never jumps ahead (a bar line adds only the gap between bars)
    still = Math.abs(dx) < 0.05 ? still + 1 : 0;
    longestStill = Math.max(longestStill, still);
  }
  expect(longestStill).toBeLessThan(8); // never stalls for more than a few frames
});

test('FLOW-24 start a song in 3/4: three chords, steps that fit three beats, and it plays', async ({ page }, info) => {
  await needsSound(page);
  await press(page, info, page.locator('[data-song-title]'));
  await expect(page.locator('[data-song-row="time"]')).toContainText('4/4');
  await press(page, info, page.locator('[data-song-row="time"]'));
  const time = panel(page, 'time');
  await expect(time.locator('[data-meter]')).toHaveText('4/4');
  await press(page, info, time.getByRole('button', { name: '3/4', exact: true }));
  await press(page, info, time.locator('[data-new-meter]'));
  await expect(toast(page)).toContainText('Started a new song in 3/4');

  await press(page, info, page.locator('[data-song-title]'));
  await expect(page.locator('[data-song-row="time"]')).toContainText('3/4');
  await press(page, info, page.locator('[data-song-row="chords"]'));
  const chords = panel(page, 'chords');
  await expect(chords.getByRole('button', { name: /^Beat \d:/ })).toHaveCount(3);
  if (isPhone(info)) await chords.getByRole('button', { name: 'Done' }).tap();
  else await page.keyboard.press('Escape');
  await expect(chords).toBeHidden();

  await addBar(page, info);
  const editor = await openEditor(page, info, 'Drums', 1);
  const steps = editor.getByRole('radiogroup', { name: 'Steps in a bar' });
  await expect(steps.getByRole('radio')).toHaveText(['61/8', '91/8 trip', '121/16', '181/16 trip', '241/32']);
  await expect(steps.getByRole('radio', { name: '12, 1/16', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(editor.getByRole('button', { name: /^Kick, step/ })).toHaveCount(12);
  if (isPhone(info)) await editor.getByRole('button', { name: 'Done' }).tap();
  await press(page, info, page.locator('[data-play]'));
  await expect(counter(page)).toHaveAttribute('aria-label', 'Bar 2 of 2', { timeout: 6000 });
  await press(page, info, page.locator('[data-play]'));

  // The song keeps its time signature after a reload.
  await page.waitForTimeout(600);
  await page.reload();
  await press(page, info, page.locator('[data-song-title]'));
  await expect(page.locator('[data-song-row="time"]')).toContainText('3/4');
});

test('FLOW-25 sound editor: sections, pictures that drag, fine settings, undo', async ({ page }, info) => {
  // Dragging plays a preview: without sound the "Sound is off" bar comes up and moves the sheet under the finger.
  await needsSound(page);
  await addInstrument(page, info, 'bass');
  const sounds = await openInstrument(page, info, 'Bass');

  // The pad sets Brightness (across) and Space (up) together.
  const pad = sounds.locator('[data-pad]');
  const before = await pad.getAttribute('aria-valuetext');
  await dragIn(page, info, pad, [0.5, 0.5], [0.95, 0.1]);
  await expect(pad).not.toHaveAttribute('aria-valuetext', before);
  await expect(pad).toHaveAttribute('aria-valuetext', /Brightness (9\d|100) · bright, Space (9\d|100) · spacious/);

  // Note shape: drag the Fade in dot to the right and the knob follows.
  await press(page, info, sounds.locator('[data-section="shape"]'));
  const shape = page.locator('[data-section-page="shape"]');
  await expect(shape).toBeVisible();
  const fadeIn = shape.getByRole('slider', { name: 'Fade in' });
  const was = Number(await fadeIn.getAttribute('aria-valuenow'));
  await dragIn(page, info, shape.locator('[data-picture="shape"]'), [0.03, 0.08], [0.25, 0.08]);
  expect(Number(await fadeIn.getAttribute('aria-valuenow'))).toBeGreaterThan(was + 20);
  // Fine settings are one fold away.
  const fold = shape.getByRole('button', { name: /Fine settings/ });
  if (!(await shape.getByRole('slider', { name: 'Note length' }).isVisible())) await press(page, info, fold);
  await expect(shape.getByRole('slider', { name: 'Note length' })).toBeVisible();

  // Wave: dragging a harmonic bar makes the wave Custom. The stages are tabs above the open one.
  await press(page, info, sounds.getByRole('tab', { name: 'Wave' }));
  const wave = page.locator('[data-section-page="wave"]');
  await expect(wave.locator('[data-wave="sine"]')).toHaveAttribute('aria-checked', 'true');
  await dragIn(page, info, wave.locator('[data-picture="bars"]'), [0.2, 0.9], [0.2, 0.3]);
  await expect(wave.locator('[data-wave="custom"]')).toHaveAttribute('aria-checked', 'true');

  // Back to the list: its summary says Custom.
  await press(page, info, page.locator('[data-back]'));
  await expect(sounds.locator('[data-pad]')).toBeVisible();
  await expect(sounds.locator('[data-section="wave"]')).toContainText('Custom');

  // One drag is one undo step: undo puts the plain wave back. Undo stays in reach with the panel open (A4).
  await press(page, info, page.locator('[data-undo]'));
  await expect(sounds.locator('[data-section="wave"]')).toContainText('Smooth');

  // Drums go by drum.
  await openInstrument(page, info, 'Drums');
  await expect(sounds.locator('[data-section]')).toHaveText([/Kick/, /Toms/, /Snare/, /Clap/, /Hats/, /Cymbals/, /Whole kit/]);
  await press(page, info, sounds.locator('[data-section="snare"]'));
  await expect(page.locator('[data-section-page="snare"] [data-hear="snare"]')).toBeVisible();
});

test('FLOW-26 effects: add one to a step, move it to the bar, a song effect from the song panel, undo, reload', async ({ page }, info) => {
  await addInstrument(page, info, 'bass');
  const editor = await openEditor(page, info, 'Bass', 1);

  // The FX row under the notes: press a step, pick Roll.
  await press(page, info, editor.locator('[data-fx-step="2"]'));
  const picker = page.locator('[data-effect-picker]');
  await expect(picker.getByRole('radio', { name: 'Step 3' })).toHaveAttribute('aria-checked', 'true');
  await press(page, info, picker.locator('[data-effect="roll"]'));
  const fx = page.locator('[data-effect-panel="roll"]');
  await expect(fx).toBeVisible();

  // "Plays on" moves it from the step to the whole bar, and says so.
  await expect(fx.locator('[data-effect-where]')).toContainText('On Bass, step 3 of bar 1');
  await press(page, info, fx.getByRole('radio', { name: 'Bar 1, Bass' }));
  await expect(fx.getByRole('radio', { name: 'Bar 1, Bass' })).toHaveAttribute('aria-checked', 'true');
  await expect(toast(page)).toContainText('Roll now on Bass, bar 1');
  if (isPhone(info)) {
    await press(page, info, page.getByRole('button', { name: 'Back' }));
    await expect(editor.locator('[data-effect-chip="roll"]')).toContainText(/Roll · Bar 1/i);
    await press(page, info, editor.getByRole('button', { name: 'Done' }));
  } else {
    // On desktop the effect sat in the side panel; Esc goes back to the notes.
    await expect(editor.locator('[data-effect-panel="roll"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(editor.locator('[data-effect-chip="roll"]')).toContainText(/Roll · Bar 1/i);
  }

  // The block on the song shows it: a rail along its bottom with the Roll mark, and it is read out.
  const marks = page.locator('[data-cell][aria-label^="Bass, bar 1"] ~ [data-block-fx]');
  await expect(marks.locator('[data-mark="roll"]')).toBeVisible();
  await expect(page.locator('[data-cell][aria-label^="Bass, bar 1"]')).toHaveAttribute('aria-label', /effects: Roll/);

  // A song effect, from the song's panel.
  await press(page, info, page.locator('[data-song-title]'));
  await press(page, info, page.locator('[data-song-panel] [data-add-effect="song"]'));
  await press(page, info, page.locator('[data-effect-picker] [data-effect="echo"]'));
  await expect(page.locator('[data-effect-panel="echo"]').getByRole('slider', { name: 'Time' })).toBeVisible();
  if (isPhone(info)) await press(page, info, page.getByRole('dialog', { name: 'Echo' }).getByRole('button', { name: 'Done' }));
  else await page.keyboard.press('Escape');
  if (!isPhone(info)) await expect(page.locator('[data-song-fx-list] [data-effect-chip="echo"]')).toBeVisible();

  // The song shows it as a pill, which opens the song's effects.
  const songPill = page.locator('[data-song-fx]');
  await expect(songPill.locator('[data-mark="echo"]')).toBeVisible();
  await press(page, info, songPill);
  await expect(page.locator('[data-song-effects] [data-effect-chip="echo"]')).toBeVisible();
  if (isPhone(info)) await press(page, info, page.getByRole('dialog', { name: 'Song effects' }).getByRole('button', { name: 'Done' }));
  else await page.keyboard.press('Escape');
  await expect(page.locator('[data-song-effects]')).toHaveCount(0);

  // Undo takes the song effect off again; the block's effect stays.
  await press(page, info, page.locator('[data-undo]'));
  await expect(songPill).toHaveCount(0);
  await expect(page.locator('[data-song-fx-list] [data-effect-chip="echo"]')).toHaveCount(0);

  // Saved with the song: the save waits for a 400 ms pause, then needs a moment to land, since
  // Safari drops a write still running when the page goes.
  await page.waitForTimeout(1000);
  await page.reload();
  await expect(page.locator('[data-cell][aria-label^="Bass, bar 1"] ~ [data-block-fx] [data-mark="roll"]')).toBeVisible();
});

test('FLOW-27 copy an effect to the same place on other instruments, then undo it in one go', async ({ page }, info) => {
  await addInstrument(page, info, 'bass');
  await addInstrument(page, info, 'lead');
  const editor = await openEditor(page, info, 'Bass', 1);
  await press(page, info, editor.locator('[data-fx-step="2"]'));
  await press(page, info, page.locator('[data-effect-picker] [data-effect="roll"]'));
  const fx = page.locator('[data-effect-panel="roll"]');

  // "Copy to" offers the other instruments by name, plus every one at once, for the same place.
  const across = fx.locator('[data-copy-across]');
  await expect(across).toContainText(/the same step 3 of bar 1 on/i);
  await expect(across.getByRole('button', { name: 'Copy to Drums' })).toBeEnabled();
  await press(page, info, across.locator('[data-copy-to-track="all"]'));
  await expect(toast(page)).toContainText(/Roll copied to step 3 of bar 1 of Drums and Lead/i);
  await expect(across.getByRole('button', { name: 'Copied to Drums' })).toBeVisible();

  if (isPhone(info)) {
    await press(page, info, page.getByRole('button', { name: 'Back' }));
    await press(page, info, editor.getByRole('button', { name: 'Done' }));
  } else {
    await page.keyboard.press('Escape');
  }
  for (const name of ['Drums', 'Lead']) {
    await expect(page.locator(`[data-cell][aria-label^="${name}, bar 1"]`)).toHaveAttribute('aria-label', /effects: Roll on step 3/);
  }

  // One undo takes both copies off; the bass keeps its own.
  await press(page, info, toast(page).getByRole('button', { name: 'Undo' }));
  await expect(page.locator('[data-cell][aria-label^="Drums, bar 1"]')).not.toHaveAttribute('aria-label', /effects/);
  await expect(page.locator('[data-cell][aria-label^="Lead, bar 1"]')).not.toHaveAttribute('aria-label', /effects/);
  await expect(page.locator('[data-cell][aria-label^="Bass, bar 1"]')).toHaveAttribute('aria-label', /effects: Roll/);
});
