import { test, expect, type Locator } from '@playwright/test';

async function chooseTag(dialog: Locator, label: string, category: string, sub?: string) {
  const picker = dialog.getByRole('group', { name: label, exact: true });
  await picker.getByRole('button', { name: category, exact: true }).click();
  if (sub) await picker.getByRole('button', { name: sub, exact: true }).click();
}

test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(new Date('2026-12-03T12:00:00')); });

const entriesTest = process.env.NEXT_ENTRIES_TESTS === '1' ? test : test.skip;

test('keyboard command menu filters and restores focus', async ({ page }) => {
  await page.goto('/');
  const focus = page.getByRole('link', { name: 'Home' });
  await focus.focus();
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Command menu' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('textbox').fill('add entry');
  await expect(dialog.getByRole('button', { name: 'Add entry' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(focus).toBeFocused();
});

test('adds an entry with an unblurred amount expression', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+k');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add entry' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Description').fill('Test lunch');
  await chooseTag(dialog, 'Tag', 'FOOD', 'Dining');
  await dialog.getByLabel('Amount').fill('100-25');
  await page.keyboard.press('Control+Enter');
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Test lunch')).toBeVisible();
  await expect(page.getByText(/75\.00/).first()).toBeVisible();
});

test('saves split legs together with a ditto description', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+k');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add entry' });
  await dialog.getByLabel('Description').fill('Split meal');
  await chooseTag(dialog, 'Tag', 'FOOD', 'Dining');
  await dialog.getByLabel('Amount').fill('50');
  await dialog.getByRole('button', { name: 'Add split' }).click();
  await chooseTag(dialog, 'Split tag 2', 'FOOD', 'Groceries');
  await dialog.getByLabel('Split amount 2').fill('25');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Split meal')).toBeVisible();
  await expect(page.getByText('^^', { exact: true })).toBeVisible();
});


test('keyboard selects and dispatches a filtered command', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Command menu' });
  await dialog.getByRole('textbox').fill('add entry');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Add entry' })).toBeVisible();
});

test('returns focus to the launcher after a command opens and closes a sheet', async ({ page }) => {
  await page.goto('/');
  const launcher = page.getByRole('link', { name: 'Home' });
  await launcher.focus();
  await page.keyboard.press('Control+k');
  await page.getByRole('dialog', { name: 'Command menu' }).getByRole('button', { name: 'Add entry' }).click();
  await page.getByRole('dialog', { name: 'Add entry' }).getByRole('button', { name: 'Cancel' }).click();
  await expect(launcher).toBeFocused();
});

entriesTest('edits an existing entry and restores focus to its row', async ({ page }) => {
  await page.goto('/entries/?week=2026-11-29');
  const row = page.locator('[data-entry-row]').filter({ hasText: 'bon app' });
  await row.click();
  const dialog = page.getByRole('dialog', { name: 'Edit entry' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Description').fill('Updated lunch');
  await dialog.getByLabel('Amount').fill('100-25');
  await page.keyboard.press('Control+Enter');
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-entry-row]').filter({ hasText: 'Updated lunch' })).toBeFocused();
});

entriesTest('confirms and deletes an existing entry', async ({ page }) => {
  await page.goto('/entries/?week=2026-11-29');
  const row = page.locator('[data-entry-row]').filter({ hasText: 'bon app' });
  await row.click();
  await page.getByRole('dialog', { name: 'Edit entry' }).getByRole('button', { name: 'Delete entry' }).click();
  const confirmation = page.getByRole('dialog', { name: 'Delete entry' });
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(confirmation).toBeHidden();
  await expect(row).toHaveCount(0);
});

entriesTest('bulk deletes selected entries after confirmation', async ({ page }) => {
  await page.goto('/entries/?week=2026-11-29');
  await page.getByRole('button', { name: 'Enter bulk-select mode' }).click();
  await page.getByRole('button', { name: 'Select all' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: 'Delete entries' });
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(confirmation).toBeHidden();
  await expect(page.locator('[data-entry-row]')).toHaveCount(0);
});

test('visible launchers open Command Menu and Add entry', async ({ page }) => {
  await page.goto('/');
  const command = page.getByRole('button', { name: 'Command menu' });
  await command.click();
  await expect(page.getByRole('dialog', { name: 'Command menu' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Add entry' })).toBeVisible();
});

entriesTest('Add is unavailable while selecting entries', async ({ page }) => {
  await page.goto('/entries/?week=2026-11-29');
  await page.getByRole('button', { name: 'Enter bulk-select mode' }).click();
  await expect(page.getByRole('button', { name: 'Add entry', exact: true })).toBeDisabled();
  await page.keyboard.press('Control+k');
  const menu = page.getByRole('dialog', { name: 'Command menu' });
  await expect(menu.getByRole('button', { name: 'Add entry' })).toBeDisabled();
});

test('Enter dispatches the first matching command directly from search', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+k');
  const menu = page.getByRole('dialog', { name: 'Command menu' });
  await menu.getByRole('textbox').fill('new');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Add entry' })).toBeVisible();
});

entriesTest('Ctrl+Enter cannot save the edit behind a delete confirmation', async ({ page }) => {
  await page.goto('/entries/?week=2026-11-29');
  await page.locator('[data-entry-row]').filter({ hasText: 'bon app' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit entry' });
  await edit.getByLabel('Description').fill('Unsaved edit');
  await edit.getByRole('button', { name: 'Delete entry' }).click();
  await page.keyboard.press('Control+Enter');
  await expect(page.getByRole('dialog', { name: 'Delete entry' })).toBeVisible();
  await expect(page.getByText('Unsaved edit')).toHaveCount(0);
});

entriesTest('bulk confirmation retains selections across direction filters', async ({ page }) => {
  await page.goto('/entries/?week=2026-11-29');
  await page.getByRole('button', { name: 'Enter bulk-select mode' }).click();
  const row = page.locator('[data-entry-row]').filter({ hasText: 'bon app' });
  await row.click();
  await page.getByRole('button', { name: 'Incoming', exact: true }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: 'Delete entries' });
  await expect(confirmation).toContainText('1 selected entries');
  await confirmation.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(row).toHaveCount(0);
});

entriesTest('Split Entry legs display as one grouped run', async ({ page }) => {
  await page.goto('/entries/?week=2026-11-29');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add entry' });
  await dialog.getByLabel('Description').fill('Group meal');
  await chooseTag(dialog, 'Tag', 'FOOD', 'Dining');
  await dialog.getByLabel('Amount').fill('50');
  await dialog.getByRole('button', { name: 'Add split' }).click();
  await chooseTag(dialog, 'Split tag 2', 'FOOD', 'Groceries');
  await dialog.getByLabel('Split amount 2').fill('25');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  const first = page.locator('[data-entry-row]').filter({ hasText: 'Group meal' });
  const second = page.locator('[data-entry-row]').filter({ hasText: '^^' });
  await expect(first.locator('[data-group]')).toHaveAttribute('data-first', 'true');
  await expect(second.locator('[data-group]')).toHaveAttribute('data-last', 'true');
});


test('Tag picker arrows move focus without committing a Category', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add entry' });
  const choices = dialog.getByRole('group', { name: 'Category', exact: true });
  const housing = choices.getByRole('button', { name: 'HOUSING' });
  await housing.focus();
  await page.keyboard.press('ArrowRight');
  await expect(choices.getByRole('button', { name: 'FOOD' })).toBeFocused();
  await expect(choices.getByRole('button', { name: 'FOOD' })).toHaveAttribute('aria-pressed', 'false');
});

entriesTest('editing an Outgoing entry opens its existing Subcategory', async ({ page }) => {
  await page.goto('/entries/?week=2026-11-29');
  await page.locator('[data-entry-row]').filter({ hasText: 'bon app' }).click();
  const picker = page.getByRole('dialog', { name: 'Edit entry' }).getByRole('group', { name: 'Tag', exact: true });
  await expect(picker.getByRole('button', { name: 'Dining', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('arrow keys traverse command results and dispatch the selected action', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+k');
  const menu = page.getByRole('dialog', { name: 'Command menu' });
  await menu.getByRole('textbox').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('button', { name: 'Add entry' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Add entry' })).toBeVisible();
});
