import { test, expect } from './fixtures';

test('secondary labels are readable sentence case and retain field names', async ({ page }) => {
  await page.goto('/');
  const caption = page.getByText('On hand', { exact: true });
  await expect(caption).toBeVisible();
  const section = page.getByText('By category', { exact: true });
  await expect(section).toBeVisible();
  for (const label of [caption, section]) {
    await expect(label).toHaveCSS('text-transform', 'none');
    expect(parseFloat(await label.evaluate(el => getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12);
  }
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const description = page.getByLabel('Description', { exact: true });
  await expect(description).toBeVisible();
  const label = page.getByText('Description', { exact: true });
  await expect(label).toHaveCSS('text-transform', 'none');
  expect(parseFloat(await label.evaluate(el => getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12);
});
