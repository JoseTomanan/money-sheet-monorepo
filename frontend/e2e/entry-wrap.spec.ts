import { test, expect } from './fixtures';

test('entry descriptions wrap without displacing amounts, including in selection mode', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const homeRow = page.locator('.today-row').first();
  await expect(homeRow.locator('.entry-desc')).toBeVisible();
  await homeRow.locator('.entry-desc').evaluate(el => { el.textContent = 'A long description that should wrap across two lines and remain contained'; });
  const homeLines = await homeRow.locator('.entry-desc').evaluate(el => ({
    height: el.getBoundingClientRect().height,
    lineHeight: parseFloat(getComputedStyle(el).lineHeight),
  }));
  expect(homeLines.height).toBeGreaterThan(homeLines.lineHeight);
  expect(homeLines.height).toBeLessThanOrEqual(homeLines.lineHeight * 2 + 1);

  await page.getByRole('button', { name: 'Go to entries' }).click();
  const rows = page.locator('[data-entry-row]');
  await expect(rows.first()).toBeVisible();
  await expect(page.locator('.date-group h3').first()).toBeVisible();
  const assertContained = async () => {
    const geometry = await rows.first().evaluate(row => {
      const description = row.querySelector('.entry-desc')!.getBoundingClientRect();
      const amount = row.querySelector('.entry-amount-wrap')!.getBoundingClientRect();
      const bounds = row.getBoundingClientRect();
      return { descriptionRight: description.right, amountLeft: amount.left, amountRight: amount.right, rowRight: bounds.right };
    });
    expect(geometry.descriptionRight).toBeLessThanOrEqual(geometry.amountLeft);
    expect(geometry.amountRight).toBeLessThanOrEqual(geometry.rowRight);
  };
  await assertContained();
  await page.getByRole('button', { name: 'Enter bulk-select mode' }).click();
  await assertContained();
});
