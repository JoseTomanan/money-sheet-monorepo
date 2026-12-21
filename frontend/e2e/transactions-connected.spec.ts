import { test, expect, type Locator } from '@playwright/test';
import { FIXTURE_GAS_URL, interceptGas, seedConnection } from './gas-fixture';

test.use({ timezoneId: 'Asia/Manila' });

async function chooseTag(dialog: Locator, label: string, category: string, sub?: string) {
  const picker = dialog.getByRole('group', { name: label, exact: true });
  await picker.getByRole('button', { name: category, exact: true }).click();
  if (sub) await picker.getByRole('button', { name: sub, exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-03T12:00:00+08:00'));
});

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

for (const rejected of [true, false]) {
  test(`split admission stays atomic after ${rejected ? 'definitive rejection' : 'a lost response'}`, async ({ page }) => {
    const delivery = Promise.withResolvers<void>();
    let entries: Record<string, unknown>[] = [];
    let attempts = 0;
    const requests = await interceptGas(page, async ({ action, body, route }) => {
      if (action === 'getCategories') {
        await route.fulfill({ json: { categories: { FOOD: ['Dining', 'Groceries'] } } });
      } else if (action === 'getEntries') {
        await route.fulfill({ json: { entries } });
      } else if (action === 'addEntries') {
        attempts++;
        await delivery.promise;
        if (rejected) {
          await route.fulfill({ json: { ok: false, code: 'validation', error: 'Batch rejected', message: 'Batch rejected' } });
        } else {
          entries = (body!.entries as Record<string, unknown>[]).map((leg, index) => ({
            ...leg, id: index + 1, row: index + 3, mainCategory: 'FOOD',
          }));
          if (attempts === 1) await route.abort('failed');
          else await route.fulfill({ json: { ok: true, entries } });
        }
      } else {
        return;
      }
      return true;
    });
    const queue = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '[]'), `next_ms_queue:v2:${JSON.stringify(FIXTURE_GAS_URL)}`);
    try {
      await seedConnection(page);
      await page.goto('/entries/?week=2026-11-29');
      await page.getByRole('button', { name: 'Add entry', exact: true }).click();
      const draft = page.getByRole('dialog', { name: 'Add entry' });
      await draft.getByLabel('Description').fill('Atomic lunch');
      await chooseTag(draft, 'Tag', 'FOOD', 'Dining');
      await draft.getByLabel('Amount', { exact: true }).fill('42');
      await draft.getByRole('button', { name: 'Add split' }).click();
      await chooseTag(draft, 'Split tag 2', 'FOOD', 'Groceries');
      await draft.getByLabel('Split amount 2').fill('8');
      await draft.getByRole('button', { name: 'Save', exact: true }).evaluate((button: HTMLButtonElement) => {
        button.click();
        button.click();
      });
      await expect(draft).toBeHidden();
      await expect.poll(() => attempts).toBe(1);
      const writes = () => requests.filter(({ action }) => action === 'addEntries');
      const original = writes()[0].body!;
      expect(typeof original.mutationId).toBe('string');
      expect(original.entries).toEqual([
        expect.objectContaining({ amount: 42, description: 'Atomic lunch' }),
        expect.objectContaining({ amount: 8, description: '^^' }),
      ]);
      const firstLeg = page.getByRole('button', { name: /Atomic lunch/ });
      const secondLeg = page.getByRole('button', { name: /\^\^/ });
      await expect(firstLeg).toBeDisabled();
      await expect(secondLeg).toBeDisabled();
      const admitted = await queue();
      expect(admitted).toHaveLength(1);
      expect(admitted[0]).toMatchObject({ op: 'addBatch', mutationId: original.mutationId });
      delivery.resolve();

      if (rejected) {
        await expect(firstLeg).toHaveCount(0);
        await expect(secondLeg).toHaveCount(0);
        await expect(page.getByRole('alert').filter({ hasText: 'Batch rejected' })).toBeVisible();
        expect(attempts).toBe(1);
      } else {
        const waiting = page.getByRole('button', { name: 'Sync status: Waiting to sync' });
        await expect(waiting).toBeVisible();
        expect(await queue()).toEqual(admitted);
        await waiting.press('Enter');
        const sync = page.getByRole('dialog', { name: 'Sync status' });
        await sync.getByRole('button', { name: 'Sync now' }).click();
        await expect(sync).toContainText('Up to date');
        await page.keyboard.press('Escape');
        expect(writes().map(({ body }) => body)).toEqual([original, original]);
        await expect(firstLeg).toBeEnabled();
        await expect(secondLeg).toBeEnabled();
      }
      expect(await queue()).toEqual([]);
    } finally {
      delivery.resolve();
    }
  });
}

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
  await page.getByRole('button', { name: 'Commands' }).click();
  await page.getByRole('dialog', { name: 'Command menu' }).getByRole('option', { name: 'Sync now' }).click();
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
