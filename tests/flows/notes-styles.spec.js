const { test, expect } = require('@playwright/test');
const { addInstrument, block, hold, holdDrag, isPhone, mouseDrag, needsSound, openApp, panel, press, steady, toast } = require('./helpers');

async function editLead(page, info) {
  await openApp(page);
  await needsSound(page);
  await addInstrument(page, info, 'lead');
  if (isPhone(info)) await hold(page, block(page, 'Lead', 1));
  else await block(page, 'Lead', 1).click();
  const editor = page.locator('[data-notes]').filter({ has: page.locator('[data-step-grid]') });
  await press(page, info, editor.getByRole('button', { name: 'Clear', exact: true }));
  return editor;
}

test('held notes can be drawn, resized, removed and restored from storage', async ({ page }, info) => {
  const editor = await editLead(page, info);
  const step = (n) => editor.locator('[data-row="0"][data-step="' + n + '"]');
  const length = editor.getByRole('radiogroup', { name: 'Note length' });
  await press(page, info, length.getByRole('radio', { name: '1/8', exact: true }));
  await press(page, info, step(0));
  await expect(step(1)).toHaveAttribute('data-held', '2');
  await steady(page, step(1));
  if (isPhone(info)) await holdDrag(page, step(0), step(4));
  else {
    await step(1).hover();
    await mouseDrag(page, step(1).locator('[data-note-handle]'), step(4));
  }
  await expect(step(4)).toHaveAttribute('data-held', '5');
  await expect(step(4)).toHaveAttribute('data-note-start', '0');
  await page.waitForTimeout(550);
  await page.reload();
  if (isPhone(info)) await hold(page, block(page, 'Lead', 1));
  else await block(page, 'Lead', 1).click();
  await expect(step(4)).toHaveAttribute('data-held', '5');
  await press(page, info, step(2));
  await expect(step(0)).toHaveAttribute('aria-pressed', 'false');
  await expect(step(4)).toHaveAttribute('aria-pressed', 'false');
});

test('note keys hold a pitch, move the cursor and record on the nearest playing step', async ({ page }, info) => {
  test.skip(isPhone(info), 'physical keyboard and desktop keycaps');
  const editor = await editLead(page, info);
  await editor.locator('[data-step-grid]').focus();
  await expect(editor.locator('[data-row-key="1"]')).toBeVisible();
  await page.keyboard.down('1');
  await page.waitForTimeout(340);
  await page.keyboard.up('1');
  const low = editor.locator('[data-row="7"][data-step="0"]');
  await expect(low).toHaveAttribute('aria-pressed', 'true');
  await expect(low).toHaveAttribute('data-held', /^[2-9]/);
  await expect(page.locator('[data-status]')).toContainText('R record');
  await page.keyboard.press('Backspace');
  await expect(low).toHaveAttribute('aria-pressed', 'false');
  await expect(block(page, 'Lead', 1)).toBeVisible();
  await page.keyboard.press('Shift+ArrowRight');
  await expect(editor.locator('[data-step="5"]').first()).toHaveClass(/cursor/);
  await page.keyboard.press('r');
  await expect(editor.locator('[data-record-notes]')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Space');
  await expect(editor.locator('[data-step].now').first()).toBeVisible();
  await page.keyboard.press('Numpad2');
  await expect(editor.locator('[data-row="6"][aria-pressed="true"]')).toHaveCount(1);
  await page.keyboard.press('Space');
  await page.keyboard.press('Escape');
  await expect(editor.locator('[data-step-grid]')).toHaveCount(0);
});

test('Record loops the block at half speed and keeps taking number keys after Play is clicked', async ({ page }, info) => {
  test.skip(isPhone(info), 'physical keyboard and desktop keycaps');
  const editor = await editLead(page, info);
  await editor.locator('[data-record-notes]').click();
  await expect(editor.getByRole('radiogroup', { name: 'Recording speed' }).getByRole('radio', { name: '½ speed' })).toBeChecked();
  await editor.locator('[data-record-play]').click();
  await expect(editor.locator('[data-step].now').first()).toBeVisible();
  for (const key of ['Digit1', 'Digit3', 'Numpad5']) {
    await page.keyboard.press(key);
    await page.waitForTimeout(200);
  }
  await expect(editor.locator('[data-step][aria-pressed="true"]')).toHaveCount(3);
  await expect(editor.locator('[data-record-feedback]')).toContainText('bar 1');
  await editor.locator('[data-record-play]').click();
  await expect(page.locator('[data-play]')).toHaveAttribute('aria-pressed', 'false');
});

test('New offers all seven styles and previews and saves the chosen starter', async ({ page }, info) => {
  await openApp(page);
  await needsSound(page);
  await press(page, info, page.locator('[data-open="more"]'));
  await press(page, info, page.locator('[data-more="new"]'));
  const picker = panel(page, 'styles');
  await expect(picker.getByRole('heading', { name: 'Start a song' })).toBeVisible();
  await expect(picker.locator('[data-style-empty]')).toBeInViewport();
  await expect(picker.locator('[data-style-pick]')).toHaveCount(7);
  await press(page, info, picker.locator('[data-style-preview="edm"]'));
  await expect(picker.getByRole('button', { name: 'Stop EDM' })).toBeVisible();
  await expect(picker.getByRole('status')).toHaveCount(0);
  if (isPhone(info)) {
    const play = page.locator('[data-play]');
    await press(page, info, play);
    await expect(play).toHaveAttribute('aria-pressed', 'true');
    await expect(picker.getByRole('button', { name: 'Preview EDM' })).toBeVisible();
    await press(page, info, play);
  }
  await expect(picker.getByRole('button', { name: 'Start with EDM' })).toBeVisible();
  await press(page, info, picker.getByRole('button', { name: 'Start with EDM' }));
  await expect(page).toHaveTitle('EDM · Loopbox');
  await expect(page.locator('[data-counter]')).toHaveAttribute('aria-label', /of 16/);
  await expect(page.locator('[data-track]')).toHaveCount(4);
  await expect(toast(page)).toContainText('Started EDM');
  await page.reload();
  await expect(page).toHaveTitle('EDM · Loopbox');
});

test('effect groups only offer effects that fit the scope', async ({ page }, info) => {
  const editor = await editLead(page, info);
  await press(page, info, editor.locator('[data-fx-step="0"]'));
  const picker = page.locator('[data-effect-picker]');
  await expect(picker.getByRole('heading', { name: 'Tone' })).toBeVisible();
  await expect(picker.getByRole('heading', { name: 'Notes' })).toBeVisible();
  await expect(picker.getByRole('heading', { name: 'Build-ups and endings' })).toHaveCount(0);
  await expect(picker.locator('[data-effect="dive"]')).toBeVisible();
  const scope = picker.getByRole('radiogroup', { name: 'Plays on' });
  await press(page, info, scope.getByRole('radio', { name: /^Bar 1,/ }).first());
  await expect(picker.getByRole('heading', { name: 'Build-ups and endings' })).toBeVisible();
  await expect(picker.locator('[data-effect="rise"]')).toBeVisible();
  await press(page, info, picker.locator('[data-effect="rise"]'));
  await expect(page.locator('[data-fx-picture="rise"]')).toBeVisible();
});
