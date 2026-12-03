import { test, expect } from '@playwright/test';
import { interceptGas } from './gas-fixture';

test('setup link saves the connection in the isolated namespace and removes credentials', async ({ page }) => {
  await interceptGas(page);
  await page.goto('/?gasUrl=https%3A%2F%2Ffixture.invalid%2Fexec&apiSecret=fixture');
  await expect(page).toHaveURL('/');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('next_ms_connection'))).toBe('{"gasUrl":"https://fixture.invalid/exec","apiSecret":"fixture"}');
});

test('Settings validates before replacing a saved Connection', async ({ page }) => {
  await page.route('https://fixture.invalid/exec**', async route => {
    const body = route.request().postDataJSON();
    await route.fulfill({ json: body?.secret === 'bad' ? { ok: false, code: 'auth', message: 'Rejected', error: 'unauthorized' } : { ok: true } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('GAS web app URL').fill('https://fixture.invalid/exec');
  await page.getByLabel('API secret').fill('bad');
  await page.getByRole('button', { name: 'Save Connection' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('next_ms_connection'))).toBeNull();
  await page.getByLabel('API secret').fill('good');
  await page.getByRole('button', { name: 'Save Connection' }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('next_ms_connection'))).toContain('good');
});
