import { expect, test } from './fixtures';

test('Add Entry presents one named native date value', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00+08:00'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const sheet = page.locator('.sheet[data-state="open"]');
  const date = sheet.getByLabel('Date', { exact: true });
  await expect(date).toHaveValue('2026-11-30');
  await expect(date.locator('..')).toHaveText('Date');
  await date.fill('2026-12-01');
  await expect(date).toHaveValue('2026-12-01');
});

test('the Date row opens the native picker and preserves keyboard focus', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const sheet = page.locator('.sheet[data-state="open"]');
  const date = sheet.getByLabel('Date', { exact: true });
  await date.evaluate((input: HTMLInputElement) => {
    input.showPicker = () => { input.dataset.pickerOpened = 'yes'; };
  });
  await sheet.getByText('Date', { exact: true }).click();
  await expect(date).toHaveAttribute('data-picker-opened', 'yes');
  await expect(date).toBeFocused();
  await expect(date.locator('..')).toHaveCSS('box-shadow', /.+/);
  await date.fill('2026-11-30');
  await date.focus();
  await page.keyboard.press('ArrowUp');
  await expect(date).not.toHaveValue('2026-11-30');
});

for (const [locale, timezoneId, width, colorScheme] of [
  ['en-US', 'America/Los_Angeles', 390, 'light'],
  ['en-GB', 'Pacific/Kiritimati', 1440, 'dark'],
] as const) {
  test.describe(`${locale} in ${timezoneId}`, () => {
    test.use({ locale, timezoneId, colorScheme, viewport: { width, height: width === 390 ? 844 : 900 } });
    test('saves and edits the same calendar day', async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));
      await page.goto('/#/entries/2026-11-29');
      await page.getByRole('button', { name: 'Add entry', exact: true }).click();
      const sheet = page.locator('.sheet[data-state="open"]');
      const date = sheet.getByLabel('Date', { exact: true });
      await expect(date).toHaveValue(timezoneId === 'Pacific/Kiritimati' ? '2026-12-01' : '2026-11-30');
      await date.fill('2026-12-01');
      await sheet.getByPlaceholder('0.00').fill('42');
      await sheet.getByRole('button', { name: 'FOOD', exact: true }).click();
      await sheet.getByPlaceholder(/e.g. lunch/).fill('Boundary date test');
      await sheet.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(sheet).toHaveCount(0);
      await page.locator('[data-entry-row]').filter({ hasText: 'Boundary date test' }).click();
      await expect(sheet.getByLabel('Date', { exact: true })).toHaveValue('2026-12-01');
      await expect(sheet.getByLabel('Date', { exact: true }).locator('..')).toHaveText('Date');
    });
  });
}

test.describe('touch Date row', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('opens the native picker when the Date label is tapped', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Add entry', exact: true }).tap();
    const sheet = page.locator('.sheet[data-state="open"]');
    const date = sheet.getByLabel('Date', { exact: true });
    await date.evaluate((input: HTMLInputElement) => {
      input.showPicker = () => { input.dataset.pickerOpened = 'yes'; };
    });
    await sheet.getByText('Date', { exact: true }).tap();
    await expect(date).toHaveAttribute('data-picker-opened', 'yes');
    await expect(date).toHaveCSS('font-size', '16px');
  });
});
