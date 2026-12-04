import { test, expect, type Locator } from '@playwright/test';

async function chooseTag(dialog: Locator, label: string, category: string, sub?: string) {
  const picker = dialog.getByRole('group', { name: label, exact: true });
  await picker.getByRole('button', { name: category, exact: true }).click();
  if (sub) await picker.getByRole('button', { name: sub, exact: true }).click();
}

test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(new Date('2026-12-03T12:00:00')); });
import type { Page, Route } from '@playwright/test';


async function seedConnection(page: Page) {
  await page.addInitScript(() => localStorage.setItem('next_ms_connection', JSON.stringify({ gasUrl: 'https://fixture.invalid/exec', apiSecret: 'fixture-secret' })));
}
async function interceptGas(page: Page, override: (call: { action: string; body: Record<string, unknown> | null; route: Route }) => Promise<boolean | void>) {
  const requests: { action: string; body: Record<string, unknown> | null; route: Route }[] = [];
  await page.route('https://fixture.invalid/exec**', async route => {
    const req = route.request();
    const body = req.method() === 'POST' ? req.postDataJSON() as Record<string, unknown> : null;
    const action = String(body?.action ?? new URL(req.url()).searchParams.get('action') ?? '');
    const call = { action, body, route }; requests.push(call);
    if (await override(call)) return;
    const data: Record<string, unknown> = { getEntries: { entries: [] }, getMaster: { master: { onHand: 0, budgets: {} } }, getCategories: { categories: {} }, getConfig: { config: {} }, getStats: { stats: { categoryMonthChange: [], spendingPace: [], windowTotals: [], windowCategorySpend: [] } } };
    await route.fulfill({ json: data[action] ?? { ok: true } });
  });
  return requests;
}

test('split admission dismisses before delivery and sends one ordered batch', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const requests = await interceptGas(page, async ({ action, body, route }) => {
    if (action === 'getCategories') { await route.fulfill({ json: { categories: { FOOD: ['Dining', 'Groceries'] } } }); return true; }
    if (action === 'addEntries') {
      await gate;
      const entries = (body!.entries as Record<string, unknown>[]).map((leg, i) => ({ ...leg, id: i + 1, mainCategory: 'FOOD' }));
      await route.fulfill({ json: { ok: true, entries } }); return true;
    }
  });
  await seedConnection(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add entry' });
  await dialog.getByLabel('Description').fill('Shared meal');
  await chooseTag(dialog, 'Tag', 'FOOD', 'Dining');
  await dialog.getByLabel('Amount').fill('50');
  await dialog.getByRole('button', { name: 'Add split' }).click();
  await chooseTag(dialog, 'Split tag 2', 'FOOD', 'Groceries');
  await dialog.getByLabel('Split amount 2').fill('25');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => requests.filter(r => r.action === 'addEntries').length).toBe(1);
  const body = requests.find(r => r.action === 'addEntries')!.body!;
  expect(body.mutationId).toEqual(expect.any(String));
  expect(body.entries).toEqual([expect.objectContaining({ description: 'Shared meal', tag: 'Dining', amount: 50 }), expect.objectContaining({ description: '^^', tag: 'Groceries', amount: 25 })]);
  release();
});

test('storage refusal keeps the draft and sends no write', async ({ page }) => {
  const requests = await interceptGas(page, async ({ action, route }) => {
    if (action === 'getCategories') { await route.fulfill({ json: { categories: { FOOD: ['Dining'] } } }); return true; }
  });
  await seedConnection(page);
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key.startsWith('next_ms_queue')) throw new DOMException('Storage full', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add entry' });
  await dialog.getByLabel('Description').fill('Keep draft');
  await chooseTag(dialog, 'Tag', 'FOOD', 'Dining');
  await dialog.getByLabel('Amount').fill('50');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.getByLabel('Description')).toHaveValue('Keep draft');
  expect(requests.filter(r => r.action === 'addEntry')).toHaveLength(0);
});

test('ambiguous save remains frozen and retries with the original Mutation ID', async ({ page }) => {
  let saved: Record<string, unknown> | null = null;
  let attempts = 0;
  const requests = await interceptGas(page, async ({ action, body, route }) => {
    if (action === 'getCategories') { await route.fulfill({ json: { categories: { FOOD: ['Dining'] } } }); return true; }
    if (action === 'getEntries') { await route.fulfill({ json: { entries: saved ? [saved] : [] } }); return true; }
    if (action === 'addEntry') {
      attempts++;
      saved = { id: 1, date: body!.date, tag: body!.tag, mainCategory: 'FOOD', description: body!.description, direction: body!.direction, amount: body!.amount };
      if (attempts === 1) { await route.abort('failed'); return true; }
      await route.fulfill({ json: { ok: true, entry: saved } }); return true;
    }
  });
  await seedConnection(page);
  await page.goto('/entries/?week=2026-11-29');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add entry' });
  await dialog.getByLabel('Description').fill('Retry meal');
  await chooseTag(dialog, 'Tag', 'FOOD', 'Dining');
  await dialog.getByLabel('Amount').fill('50');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => attempts).toBe(1);
  const row = page.locator('[data-entry-row]').filter({ hasText: 'Retry meal' });
  await expect(row).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('button', { name: 'Sync status' }).click();
  await expect(page.getByRole('dialog', { name: 'Sync status' }).getByRole('button', { name: 'Sync now' })).toBeVisible();
  await page.getByRole('button', { name: 'Close sync status' }).click();
  await page.getByRole('button', { name: 'Command menu' }).click();
  await page.getByRole('dialog', { name: 'Command menu' }).getByRole('button', { name: 'Sync now' }).click();
  await expect.poll(() => attempts).toBe(2);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const writes = requests.filter(r => r.action === 'addEntry');
  expect(writes[1].body!.mutationId).toBe(writes[0].body!.mutationId);
  expect(writes[1].body).toEqual(writes[0].body);
  await expect(page.locator('[data-entry-row]').filter({ hasText: 'Retry meal' })).toHaveCount(1);
});


test('definitive rejection removes the optimistic entry', async ({ page }) => {
  let reject!: () => void;
  const gate = new Promise<void>(resolve => { reject = resolve; });
  const requests = await interceptGas(page, async ({ action, route }) => {
    if (action === 'getCategories') { await route.fulfill({ json: { categories: { FOOD: ['Dining'] } } }); return true; }
    if (action === 'addEntry') { await gate; await route.fulfill({ json: { ok: false, code: 'validation', error: 'Rejected by fixture', message: 'Rejected by fixture' } }); return true; }
  });
  await seedConnection(page);
  await page.goto('/entries/?week=2026-11-29');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add entry' });
  await dialog.getByLabel('Description').fill('Rejected meal');
  await chooseTag(dialog, 'Tag', 'FOOD', 'Dining');
  await dialog.getByLabel('Amount').fill('50');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();
  const row = page.locator('[data-entry-row]').filter({ hasText: 'Rejected meal' });
  await expect(row).toBeVisible();
  await expect.poll(() => requests.filter(r => r.action === 'addEntry').length).toBe(1);
  reject();
  await expect(row).toHaveCount(0);
});

