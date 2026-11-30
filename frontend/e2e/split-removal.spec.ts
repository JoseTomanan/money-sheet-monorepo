import { test, expect } from './fixtures';

for (const width of [390, 1440]) {
  for (const direction of ['Outgoing', 'Incoming']) {
    test(`simple ${direction} draft survives splitting and removal at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/');
      await page.getByRole('button', { name: 'Add entry', exact: true }).click();
      const sheet = page.locator('.sheet[data-state="open"]');
      await sheet.getByRole('button', { name: direction, exact: true }).click();
      const first = sheet.getByLabel('Amount for leg 1');
      await first.fill('42');
      await sheet.getByRole('button', { name: 'FOOD', exact: true }).first().click();
      if (direction === 'Outgoing') await sheet.getByRole('button', { name: 'Dining', exact: true }).first().click();
      const description = sheet.locator('.field-input');
      await description.fill('Draft preserved');
      const date = sheet.locator('input[type=date]');
      const initialDate = await date.inputValue();
      await expect(sheet.getByText('Leg 1 of 1')).toHaveCount(0);
      await expect(sheet.getByRole('button', { name: 'Remove', exact: true })).toHaveCount(0);
      await sheet.getByRole('button', { name: 'Split entry', exact: true }).click();
      await expect(sheet.getByLabel('Amount for leg 2')).toBeFocused();
      await expect(sheet.getByText('Leg 1 of 2')).toBeVisible();
      await sheet.getByRole('button', { name: 'Add leg', exact: true }).click();
      await expect(sheet.getByLabel('Amount for leg 3')).toBeFocused();
      await sheet.getByRole('button', { name: 'Remove', exact: true }).last().click();
      await sheet.getByRole('button', { name: 'Remove', exact: true }).last().click();
      await expect(first).toBeFocused();
      await expect(first).toHaveValue('42');
      await expect(description).toHaveValue('Draft preserved');
      await expect(date).toHaveValue(initialDate);
      await expect(sheet.getByRole('button', { name: 'Split entry', exact: true })).toBeVisible();
      await expect(sheet.getByRole('button', { name: 'Remove', exact: true })).toHaveCount(0);
      await expect(sheet.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
    });
  }
}

for (const width of [390, 1440]) {
  test(`pointer removal is visible above the sheet at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Add entry', exact: true }).click();
    const sheet = page.locator('.sheet[data-state="open"]');
    await sheet.evaluate(async el => { await Promise.all(el.getAnimations().map(a => a.finished)); });
    await sheet.getByRole('button', { name: 'Split entry', exact: true }).click();
    await sheet.getByLabel('Amount for leg 2').fill('42');
    await page.evaluate(() => {
      const original = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        const animation = original.apply(this, args);
        if (this.hasAttribute('inert')) { animation.pause(); animation.currentTime = 40; }
        return animation;
      };
    });
    await sheet.getByRole('button', { name: 'Remove', exact: true }).last().click();
    const ghost = page.locator('body > div > .leg-card[inert]');
    await expect(ghost).toBeVisible();
    await expect(sheet.getByLabel('Amount for leg 1')).toBeFocused();
    expect(await ghost.evaluate(el => {
      const layer = el.parentElement!;
      return [getComputedStyle(layer).zIndex, getComputedStyle(layer).overflow];
    })).toEqual(['201', 'hidden']);
    await sheet.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(ghost).toHaveCount(0);
  });
}
