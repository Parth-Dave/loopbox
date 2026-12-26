/* The kit's own promises, checked on the gallery page (#gallery):
   the floating-panel rules and the gesture recogniser
   (docs/redesign/03-ui-kit.md). */
const { test, expect } = require('@playwright/test');
const { isPhone, openApp, press, hold, flickUp, holdDrag, mouseDrag, toast, panel } = require('./helpers');

test.beforeEach(async ({ page }) => {
  await openApp(page, '#gallery');
  await expect(page.locator('[data-gallery]')).toBeVisible();
});

test('panels: only one is open, and the opener stays lit', async ({ page }, info) => {
  const first = page.locator('[data-open="first"]');
  const second = page.locator('[data-open="second"]');
  await press(page, info, first);
  await expect(panel(page, 'first')).toBeVisible();
  await expect(first).toHaveAttribute('data-panel-open', 'true');
  await expect(page.locator('[role="dialog"]')).toHaveCount(1);

  // Pressing another opener switches in one press.
  await press(page, info, second);
  await expect(panel(page, 'second')).toBeVisible();
  await expect(panel(page, 'first')).toBeHidden();
  await expect(first).not.toHaveAttribute('data-panel-open', 'true');
  await expect(page.locator('[role="dialog"]')).toHaveCount(1);

  // Pressing its own opener again closes it.
  await press(page, info, second);
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
});

test('panels: outside press, Esc and Done close', async ({ page }, info) => {
  const first = page.locator('[data-open="first"]');
  await press(page, info, first);
  await expect(panel(page, 'first')).toBeVisible();
  await press(page, info, page.getByRole('heading', { name: 'Kit gallery' }));
  await expect(panel(page, 'first')).toBeHidden();

  await press(page, info, first);
  await page.keyboard.press('Escape');
  await expect(panel(page, 'first')).toBeHidden();
  // Esc and Done hand the keyboard back to the opener.
  await expect(first).toBeFocused();

  await press(page, info, first);
  await press(page, info, panel(page, 'first').getByRole('button', { name: 'Done' }));
  await expect(panel(page, 'first')).toBeHidden();
  await expect(first).toBeFocused();
});

test('panels: going deeper swaps the content and shows a back arrow', async ({ page }, info) => {
  await press(page, info, page.locator('[data-open="first"]'));
  await expect(page.getByRole('button', { name: 'Back' })).toHaveCount(0);
  await press(page, info, page.locator('[data-deeper]'));
  await expect(panel(page, 'first-deeper')).toBeVisible();
  await expect(page.locator('[role="dialog"]')).toHaveCount(1);
  await press(page, info, page.getByRole('button', { name: 'Back' }));
  await expect(panel(page, 'first')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back' })).toHaveCount(0);
});

test('panels: a sheet on the phone, a popover by its opener on desktop', async ({ page }, info) => {
  const first = page.locator('[data-open="first"]');
  await press(page, info, first);
  const box = await panel(page, 'first').boundingBox();
  const view = page.viewportSize();
  if (isPhone(info)) {
    expect(Math.round(box.x)).toBe(0);
    expect(Math.round(box.width)).toBe(view.width);
    expect(Math.round(box.y + box.height)).toBe(view.height);
  } else {
    const opener = await first.boundingBox();
    expect(box.width).toBeLessThan(view.width / 2);
    expect(box.y).toBeGreaterThanOrEqual(opener.y + opener.height);
    expect(box.y - (opener.y + opener.height)).toBeLessThan(20);
  }
});

test('gestures: tap, hold, flick, drag and menu are told apart', async ({ page }, info) => {
  const demo = page.locator('[data-cell="demo"]');
  const log = page.locator('[data-gesture-log]');
  await demo.scrollIntoViewIfNeeded();
  if (isPhone(info)) {
    await demo.tap();
    await expect(log).toContainText('tap');
    await hold(page, demo);
    await expect(log).toContainText('hold');
    await flickUp(page, demo);
    await expect(log).toContainText('flick up');
    await holdDrag(page, demo, page.locator('[data-kick]'));
    await expect(log).toContainText('drop');
  } else {
    await demo.click();
    await expect(log).toContainText('tap');
    await demo.click({ button: 'right' });
    await expect(log).toContainText('menu');
    await mouseDrag(page, demo, page.locator('[data-kick]'));
    await expect(log).toContainText('drop');
    // The keyboard reaches it too.
    await demo.focus();
    await page.keyboard.press('Enter');
    await expect(log).toContainText('tap');
  }
});

test('toast offers an action and goes away', async ({ page }, info) => {
  await press(page, info, page.locator('[data-toast]'));
  await expect(toast(page)).toContainText('Something happened');
  await press(page, info, toast(page).getByRole('button', { name: 'Undo' }));
  await expect(toast(page)).toBeHidden();
  await expect(page.locator('[data-gesture-log]')).toContainText('undo pressed');
});

test('hover hints show on desktop only', async ({ page }, info) => {
  const target = page.getByText('Hover me (desktop)');
  await target.scrollIntoViewIfNeeded();
  if (isPhone(info)) {
    await target.tap();
    await page.waitForTimeout(800);
    await expect(page.getByRole('tooltip')).toHaveCount(0);
  } else {
    await target.hover();
    await expect(page.getByRole('tooltip')).toHaveText('A hover hint');
  }
});

test('nothing is wider than the screen', async ({ page }) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('knob: drag either way, Shift for fine steps, wheel, click the ring, double-click to go back, keys', async ({ page }, info) => {
  test.skip(isPhone(info), 'mouse, wheel and keyboard input; touch drag uses the same code path');
  const dial = page.getByRole('slider', { name: 'Brightness' });
  const shown = page.locator('[data-knob-value]');
  await expect(shown).toHaveText('Knob: 30');
  const b = await dial.boundingBox();
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;

  // Up 100 px is half the range.
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx, cy - 50, { steps: 5 });
  await page.mouse.move(cx, cy - 100, { steps: 5 });
  await page.mouse.up();
  await expect(shown).toHaveText('Knob: 80');
  // Left turns it down, just as down does.
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 60, cy, { steps: 6 });
  await page.mouse.up();
  await expect(shown).toHaveText('Knob: 50');

  // Shift: four times slower.
  await page.keyboard.down('Shift');
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx, cy - 80, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(shown).toHaveText('Knob: 60');

  // Wheel: small steps.
  await page.mouse.move(cx, cy);
  await page.mouse.wheel(0, -100);
  await expect(shown).toHaveText('Knob: 62');

  // A click at the top of the ring is the middle of the range.
  await page.mouse.click(cx, b.y + 3);
  await expect(shown).toHaveText('Knob: 50');

  // Double-click goes back to the sound's own value (the tick on the ring).
  await page.mouse.dblclick(cx, cy);
  await expect(shown).toHaveText('Knob: 62');

  // Keys.
  await dial.focus();
  await page.keyboard.press('End');
  await expect(shown).toHaveText('Knob: 100');
  await page.keyboard.press('Home');
  await expect(shown).toHaveText('Knob: 0');
  await page.keyboard.press('PageUp');
  await page.keyboard.press('ArrowUp');
  await expect(shown).toHaveText('Knob: 11');
  await expect(dial).toHaveAttribute('aria-valuetext', '11 · dark');
});
