import { test, expect } from './fixtures';

test('entry descriptions truncate with an ellipsis, including in selection mode', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const assertTruncated = async (row: ReturnType<typeof page.locator>) => {
    const description = row.locator('.entry-desc');
    await expect(description).toBeVisible();
    await description.evaluate(el => {
      el.textContent = 'A long description that should stop before the amount and end with an ellipsis';
    });
    await expect(description).toHaveCSS('white-space', 'nowrap');
    await expect(description).toHaveCSS('text-overflow', 'ellipsis');
    await expect(description).toHaveCSS('overflow', 'hidden');
    expect(await description.evaluate(el => el.scrollWidth)).toBeGreaterThan(
      await description.evaluate(el => el.clientWidth),
    );
  };
  const homeRow = page.locator('.today-row').first();
  await expect(homeRow.locator('.entry-date-lead')).toBeVisible();
  await assertTruncated(homeRow);

  await page.getByRole('button', { name: 'Go to entries' }).click();
  const rows = page.locator('[data-entry-row]');
  await expect(rows.first()).toBeVisible();
  const weekTrigger = page.locator('[data-week-trigger]');
  await expect(weekTrigger).toBeVisible();
  const weekLabel = (await weekTrigger.textContent())!.trim();
  await expect(page.getByText(weekLabel, { exact: true })).toHaveCount(1);
  await assertTruncated(rows.first());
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
  await assertTruncated(rows.first());
  await assertContained();
});
