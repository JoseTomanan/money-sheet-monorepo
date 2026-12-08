import { expect, test } from './fixtures';

test('floating Add restores focus and gives way to the selection bar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/entries/');
  const add = page.getByRole('button', { name: 'Add entry', exact: true });
  await expect(add).toBeVisible();
  const hash = await page.evaluate(() => location.hash);
  await add.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await page.evaluate(() => location.hash)).toBe(hash);
  await page.keyboard.press('Escape');
  await expect(add).toBeFocused();
  await page.getByRole('button', { name: 'Enter bulk-select mode' }).click();
  const selection = page.locator('.select-bar');
  await expect(add).toBeHidden();
  await expect(selection).toContainText('0 selected');
  await selection.getByRole('button', { name: 'Cancel' }).click();
  await expect(add).toBeVisible();
});

test('selection keeps navigation positions and places its actions above the dock', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/#/entries/');
  const dock = page.locator('.tab-bar-pill');
  const entries = dock.getByRole('button', { name: 'Entries' });
  const before = (await entries.boundingBox())!;
  await page.getByRole('button', { name: 'Enter bulk-select mode' }).click();
  const after = (await entries.boundingBox())!;
  expect(after.x).toBe(before.x);
  expect(after.width).toBe(before.width);
  const bar = (await page.locator('.select-bar').boundingBox())!;
  const dockBox = (await dock.boundingBox())!;
  expect(bar.x).toBe(dockBox.x);
  expect(bar.width).toBe(dockBox.width);
  expect(bar.y + bar.height).toBeLessThanOrEqual(dockBox.y);
  await expect(page.locator('.delete-sel-btn')).toBeDisabled();
});

for (const width of [320, 390, 430, 1023, 1024]) {
  test(`dock and Add remain usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/#/home');
    const dock = page.locator('.tab-bar-pill');
    const add = page.getByRole('button', { name: 'Add entry', exact: true });
    await expect(add).toBeVisible();
    await expect(dock.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    await expect(dock.getByRole('button')).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width === 390) {
      const dockBox = (await dock.boundingBox())!;
      const addBox = (await add.boundingBox())!;
      expect(dockBox).toEqual({ x: 20, y: 772, width: 350, height: 56 });
      expect(addBox.x + addBox.width).toBe(dockBox.x + dockBox.width);
      expect(dockBox.y - addBox.y - addBox.height).toBe(8);
    }
    for (const name of ['Home', 'Entries', 'Summary']) {
      const box = (await dock.getByRole('button', { name }).boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  });
}

test.describe('touch Add', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('returns focus to the button and opens with Amount unfocused', async ({ page }) => {
    await page.goto('/#/home');
    const add = page.getByRole('button', { name: 'Add entry', exact: true });
    await add.tap();
    await expect(page.locator('[data-entry-amount]')).not.toBeFocused();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).tap();
    await expect(add).toBeFocused();
  });
});

test('keyboard shortcut without a focused opener returns to the visible Add control', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/home');
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press('Shift+N');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Add entry', exact: true })).toBeFocused();
});

test('enlarged text keeps the dock and selection row usable without horizontal scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/#/entries/');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.getByRole('button', { name: 'Enter bulk-select mode' }).click();
  const dock = page.locator('.tab-bar-pill');
  const bar = page.locator('.select-bar');
  await expect(bar.getByRole('button', { name: 'Cancel' })).toBeVisible();
  expect((await bar.boundingBox())!.y + (await bar.boundingBox())!.height).toBeLessThanOrEqual((await dock.boundingBox())!.y);
  const dockBox = (await dock.boundingBox())!;
  for (const name of ['Home', 'Entries', 'Summary']) {
    const box = (await dock.getByRole('button', { name }).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(dockBox.x);
    expect(box.x + box.width).toBeLessThanOrEqual(dockBox.x + dockBox.width);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const theme of ['light', 'dark'] as const) {
  test(`the active destination uses a neutral pill in ${theme} mode`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(theme => localStorage.setItem('theme-preference', theme), theme);
    await page.goto('/#/home');
    const dock = page.getByRole('navigation', { name: 'Main navigation' });
    const home = dock.getByRole('button', { name: 'Home' });
    const summary = dock.getByRole('button', { name: 'Summary' });
    const foreground = await dock.evaluate(el => getComputedStyle(el).getPropertyValue('--foreground').trim());
    const neutralColors = await dock.evaluate((el, { foreground, theme }) => {
      const sample = document.createElement('span');
      sample.style.color = foreground;
      sample.style.backgroundColor = theme === 'dark' ? '#2f2f2f' : `color-mix(in oklab, ${foreground} 12%, transparent)`;
      el.append(sample);
      const { color, backgroundColor } = getComputedStyle(sample);
      sample.remove();
      return { color, backgroundColor };
    }, { foreground, theme });

    expect(await dock.evaluate(el => parseFloat(getComputedStyle(el).borderTopLeftRadius) >= el.clientHeight / 2)).toBe(true);
    await expect(home).toHaveCSS('color', neutralColors.color);
    await expect(home).toHaveCSS('background-color', neutralColors.backgroundColor);
    await expect(summary).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await summary.click();
    await expect(summary).toHaveCSS('background-color', neutralColors.backgroundColor);
    await expect(home).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  });
}

test('an actionable notification stays above selection controls', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/#/entries/');
  await page.getByRole('button', { name: 'Enter bulk-select mode' }).click();
  await page.evaluate(async () => {
    const path = '/money-sheet-monorepo/src/lib/toast.svelte.ts';
    const { toast } = await import(path);
    toast.show('Try again', { label: 'Retry', run: () => toast.dismiss() }, 'destructive');
  });
  const notification = page.getByRole('region', { name: 'Notification' });
  await expect(notification).toBeVisible();
  const box = (await notification.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual((await page.locator('.select-bar').boundingBox())!.y);
  await notification.getByRole('button', { name: 'Retry' }).click();
  await expect(notification).toBeHidden();
});
