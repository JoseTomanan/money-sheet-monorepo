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

test('a connected lifetime no longer presents the mock banner', async ({ page }) => {
  await interceptGas(page);
  await page.goto('/?gasUrl=https%3A%2F%2Ffixture.invalid%2Fexec&apiSecret=fixture');
  await expect(page.getByText("You're viewing mock data")).toBeHidden();
});

test('Sync status exposes a manual refresh for the active Connection', async ({ page }) => {
  const requests = await interceptGas(page);
  await page.goto('/?gasUrl=https%3A%2F%2Ffixture.invalid%2Fexec&apiSecret=fixture');
  await page.getByRole('button', { name: 'Sync status' }).click();
  await page.getByRole('button', { name: 'Refresh data' }).click();
  await expect.poll(() => requests.filter(request => request.action === 'getEntries').length).toBeGreaterThan(1);
});

test('setup import preserves unrelated URL and history state', async ({ page }) => {
  await interceptGas(page);
  await page.addInitScript(() => history.replaceState({ ...history.state, fixtureMarker: 'kept' }, '', location.href));
  await page.goto('/?keep=value&gasUrl=https%3A%2F%2Ffixture.invalid%2Fexec&apiSecret=fixture#anchor');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('next_ms_connection'))).not.toBeNull();
  await expect(page).toHaveURL('/?keep=value#anchor');
  expect(await page.evaluate(() => history.state?.fixtureMarker)).toBe('kept');
});

test('isolated mode leaves Svelte financial records untouched', async ({ page }) => {
  await interceptGas(page);
  const records = { ms_connection: JSON.stringify({ gasUrl: 'https://fixture.invalid/exec', apiSecret: 'svelte' }), ms_mock_dismissed: '1', ms_queue: '[{"op":"delete","id":9}]', ms_cache: '{"fixture":true}', ms_queue_legacy_owner: 'fixture' };
  await page.addInitScript(values => { for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value); }, records);
  await page.goto('/?gasUrl=https%3A%2F%2Ffixture.invalid%2Fexec&apiSecret=next');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('next_ms_connection'))).toContain('next');
  expect(await page.evaluate(keys => Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)])), Object.keys(records))).toEqual(records);
});

test('fixture compatibility restores Svelte Connection', async ({ page }) => {
  test.skip(process.env.NEXT_PUBLIC_STORAGE_MODE !== 'fixture-svelte', 'fixture compatibility build only');
  await interceptGas(page);
  await page.addInitScript(() => localStorage.setItem('ms_connection', JSON.stringify({ gasUrl: 'https://fixture.invalid/exec', apiSecret: 'svelte' })));
  await page.goto('/');
  await expect(page.getByText("You're viewing mock data")).toBeHidden();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('ms_mock_dismissed'))).toBe('1');
});

test('failed validation keeps the existing Connection and its values usable', async ({ page }) => {
  await interceptGas(page, async ({ action, body, route }) => {
    if (action === 'validate' && body?.secret === 'bad') { await route.fulfill({ json: { ok: false, code: 'auth', message: 'Rejected', error: 'unauthorized' } }); return true; }
  });
  await page.addInitScript(() => localStorage.setItem('next_ms_connection', JSON.stringify({ gasUrl: 'https://fixture.invalid/exec', apiSecret: 'old' })));
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByLabel('GAS web app URL')).toHaveValue('https://fixture.invalid/exec');
  await expect(page.getByLabel('API secret')).toHaveValue('old');
  await page.getByLabel('API secret').fill('bad');
  await page.getByRole('button', { name: 'Save Connection' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('next_ms_connection')!).apiSecret)).toBe('old');
});
