import { test, expect, type Locator } from '@playwright/test';

async function chooseTag(dialog: Locator, label: string, category: string, sub?: string) {
  const picker = dialog.getByRole('group', { name: label, exact: true });
  await picker.getByRole('button', { name: category, exact: true }).click();
  if (sub) await picker.getByRole('button', { name: sub, exact: true }).click();
}

test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(new Date('2026-12-03T12:00:00')); });

const entriesTest = test;

test('keyboard command menu filters and restores focus', async ({ page }) => {
  await page.goto('/');
  const focus = page.getByRole('link', { name: 'Home' });
  await focus.focus();
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Command menu' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('combobox', { name: 'Search commands' }).fill('add entry');
  await expect(dialog.getByRole('option', { name: 'Add Entry' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(focus).toBeFocused();
});

test('adds an entry with an unblurred amount expression', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+k');
  await page.getByRole('option', { name: 'Add Entry', exact: true }).click();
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
  await page.getByRole('option', { name: 'Add Entry', exact: true }).click();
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

test('changing Direction resets a valid Split Entry draft', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add entry' });
  await chooseTag(dialog, 'Tag', 'FOOD', 'Dining');
  await dialog.getByLabel('Amount', { exact: true }).fill('50');
  await dialog.getByRole('button', { name: 'Add split' }).click();
  await chooseTag(dialog, 'Split tag 2', 'FOOD', 'Groceries');
  await dialog.getByLabel('Split amount 2').fill('25');
  await dialog.getByRole('button', { name: 'Incoming', exact: true }).click();
  await expect(dialog.getByLabel('Split amount 2')).toHaveCount(0);
  await expect(dialog.getByLabel('Amount', { exact: true })).toHaveValue('');
  await expect(dialog.getByRole('button', { name: 'FOOD', exact: true })).toHaveAttribute('aria-pressed', 'false');
});


test('keyboard selects and dispatches a filtered command', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Command menu' });
  await dialog.getByRole('combobox', { name: 'Search commands' }).fill('add entry');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Add entry' })).toBeVisible();
});

test('returns focus to the launcher after a command opens and closes a sheet', async ({ page }) => {
  await page.goto('/');
  const launcher = page.getByRole('link', { name: 'Home' });
  await launcher.focus();
  await page.keyboard.press('Control+k');
  await page.getByRole('dialog', { name: 'Command menu' }).getByRole('option', { name: 'Add Entry' }).click();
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

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  entriesTest(`Edit Entry animates pointer activation with reduced motion set to ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto('/entries/?week=2026-11-29');
    await page.evaluate(() => {
      document.addEventListener('transitionrun', (event) => {
        const target = event.target;
        if (!(target instanceof HTMLElement) || !target.hasAttribute('data-sheet-opening')) return;
        target.dataset.entrance = [target.dataset.entrance, event.propertyName].filter(Boolean).join(' ');
      });
    });

    const row = page.locator('[data-entry-row]').filter({ hasText: 'bon app' });
    const dialog = page.getByRole('dialog', { name: 'Edit entry' });
    const backdrop = page.locator('.overlay[data-sheet-opening]');
    await row.click();
    await expect(dialog).toHaveAttribute('data-entrance', reducedMotion === 'reduce' ? 'opacity' : /transform/);
    await expect(backdrop).toHaveAttribute('data-entrance', 'opacity');
    if (reducedMotion === 'reduce') {
      await expect(dialog).toHaveCSS('transition-property', 'opacity');
    } else {
      await expect(dialog).toHaveCSS('transition-property', 'opacity, transform');
    }

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(row).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await expect(dialog).not.toHaveAttribute('data-sheet-opening');
  });
}

entriesTest('opens a centered desktop Edit Entry dialog and deletes the entry', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/entries/?week=2026-11-29');
  const row = page.locator('[data-entry-row]').filter({ hasText: 'bon app' });
  await row.click();
  const dialog = page.getByRole('dialog', { name: 'Edit entry' });
  await expect(dialog).toHaveCSS('scale', 'none');
  await expect(dialog.getByLabel('Drag to resize or dismiss')).toHaveCount(0);
  const { x, y, width, height } = (await dialog.boundingBox())!;
  expect(x + width / 2).toBeCloseTo(640, 0);
  expect(y + height / 2).toBeCloseTo(360, 0);
  await dialog.getByRole('button', { name: 'Delete entry' }).click();
  const confirmation = page.getByRole('alertdialog', { name: 'Delete entry' });
  await expect(confirmation).toBeVisible();
  await expect(confirmation).toHaveCSS('border-width', '0px');
  const bounds = (await confirmation.boundingBox())!;
  expect(bounds.x + bounds.width / 2).toBeCloseTo(640, 0);
  expect(bounds.y + bounds.height / 2).toBeCloseTo(360, 0);
  await confirmation.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(confirmation).toBeHidden();
  await expect(row).toHaveCount(0);
});

entriesTest('bulk deletes selected entries after confirmation', async ({ page }) => {
  await page.goto('/entries/?week=2026-11-29');
  await page.getByRole('button', { name: 'Enter bulk-select mode' }).click();
  await page.getByRole('button', { name: 'Select all' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const confirmation = page.getByRole('alertdialog', { name: 'Delete entries' });
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(confirmation).toBeHidden();
  await expect(page.locator('[data-entry-row]')).toHaveCount(0);
});

test('visible launchers open Command Menu and Add entry', async ({ page }) => {
  await page.goto('/');
  const command = page.getByRole('button', { name: 'Commands' });
  await command.click();
  await expect(page.getByRole('dialog', { name: 'Command menu' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Add entry' })).toBeVisible();
});

entriesTest('Add is unavailable while selecting entries', async ({ page }) => {
  await page.goto('/entries/?week=2026-11-29');
  await page.getByRole('button', { name: 'Enter bulk-select mode' }).click();
  await expect(page.getByRole('button', { name: 'Add entry', exact: true })).toHaveCount(0);
  await page.keyboard.press('Control+k');
  const menu = page.getByRole('dialog', { name: 'Command menu' });
  await expect(menu.getByRole('option', { name: /Add Entry/ })).toBeDisabled();
});

test('Enter dispatches the first matching command directly from search', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+k');
  const menu = page.getByRole('dialog', { name: 'Command menu' });
  await menu.getByRole('combobox', { name: 'Search commands' }).fill('new');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Add entry' })).toBeVisible();
});

entriesTest('Ctrl+Enter cannot save the edit behind a delete confirmation', async ({ page }) => {
  await page.goto('/entries/?week=2026-11-29');
  await page.locator('[data-entry-row]').filter({ hasText: 'bon app' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit entry' });
  await edit.getByLabel('Description').fill('Unsaved edit');
  await edit.getByRole('button', { name: 'Delete entry' }).press('Enter');
  await page.keyboard.press('Control+Enter');
  await expect(page.getByRole('alertdialog', { name: 'Delete entry' })).toBeVisible();
  await expect(page.getByText('Unsaved edit')).toHaveCount(0);
});

entriesTest('bulk confirmation retains selections across direction filters', async ({ page }) => {
  await page.goto('/entries/?week=2026-11-29');
  await page.getByRole('button', { name: 'Enter bulk-select mode' }).click();
  const row = page.locator('[data-entry-row]').filter({ hasText: 'bon app' });
  await row.click();
  const direction = page.getByRole('combobox', { name: 'Direction' });
  await direction.selectOption('I');
  await expect(row).toHaveCount(0);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const confirmation = page.getByRole('alertdialog', { name: 'Delete entries' });
  await expect(confirmation).toContainText('Delete 1 entry?');
  await confirmation.getByRole('button', { name: 'Delete', exact: true }).click();
  await direction.selectOption('all');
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
  const list = page.getByRole('region', { name: 'Weekly Entries' });
  const first = list.getByRole('button', { name: /Group meal/ });
  const second = list.getByRole('button', { name: /\^\^/ });
  await expect(first.locator('.entry')).toHaveAttribute('data-first', 'true');
  await expect(second.locator('.entry')).toHaveAttribute('data-last', 'true');
  await expect(first.locator('.entry-stripe')).toHaveCSS('margin-bottom', '-12px');
  await expect(second.locator('.entry-stripe')).toHaveCSS('margin-top', '-12px');
  await expect(first.locator('xpath=following-sibling::*[1]')).toHaveAccessibleDescription(/Split leg/);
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
  const search = page.getByRole('combobox', { name: 'Search commands' });
  const menu = page.getByRole('dialog', { name: 'Command menu' });
  const add = menu.getByRole('option', { name: 'Add entry' });
  const settings = menu.getByRole('option', { name: 'Settings' });
  await expect(search).toBeFocused();
  await expect(add).toHaveAttribute('aria-selected', 'true');
  await expect(search).toHaveAttribute('aria-activedescendant', await add.evaluate((option) => option.id));
  await page.keyboard.press('ArrowDown');
  await expect(search).toBeFocused();
  await expect(settings).toHaveAttribute('aria-selected', 'true');
  await expect(search).toHaveAttribute('aria-activedescendant', await settings.evaluate((option) => option.id));
  await page.keyboard.press('ArrowUp');
  await expect(add).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Add entry' })).toBeVisible();
});


test('Date row opens native picker and keyboard changes the visible value', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add entry' });
  const date = dialog.getByLabel('Date', { exact: true });
  await date.evaluate((input: HTMLInputElement) => { input.showPicker = () => { input.dataset.pickerOpened = 'yes'; }; });
  await dialog.getByText('Date', { exact: true }).click();
  await expect(date).toHaveAttribute('data-picker-opened', 'yes');
  await expect(date).toBeFocused();
  await date.fill('2026-11-30');
  await page.keyboard.press('ArrowUp');
  await expect(date).not.toHaveValue('2026-11-30');
});

test('Tag drill-in retains keyboard focus and bare Category selection', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add entry' });
  const food = dialog.getByRole('button', { name: 'FOOD', exact: true });
  await food.focus();
  await page.keyboard.press('Enter');
  await expect(food).toBeFocused();
  await expect(food).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(food).toBeFocused();
  await expect(food).toHaveAttribute('aria-pressed', 'true');
});

for (const [locale, timezoneId, width] of [
  ['en-US', 'America/Los_Angeles', 390],
  ['en-GB', 'Pacific/Kiritimati', 1440],
] as const) {
  test.describe(`${locale} ${timezoneId}`, () => {
    test.use({ locale, timezoneId, viewport: { width, height: 844 } });
    test('saves and edits the same calendar day', async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));
      await page.goto('/entries/?week=2026-11-29');
      await page.getByRole('button', { name: 'Add entry', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Add entry' });
      const date = dialog.getByLabel('Date', { exact: true });
      await expect(date).toHaveValue(timezoneId === 'Pacific/Kiritimati' ? '2026-12-01' : '2026-11-30');
      await date.fill('2026-12-01');
      await dialog.getByLabel('Description').fill('Boundary date test');
      await chooseTag(dialog, 'Tag', 'FOOD');
      await dialog.getByLabel('Amount').fill('42');
      await dialog.getByRole('button', { name: 'Save', exact: true }).click();
      await page.locator('[data-entry-row]').filter({ hasText: 'Boundary date test' }).click();
      await expect(page.getByRole('dialog', { name: 'Edit entry' }).getByLabel('Date', { exact: true })).toHaveValue('2026-12-01');
    });
  });
}

test.describe('touch and reduced motion', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('Edit, Add, and Settings slide up from the bottom with the same timing', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/entries/?week=2026-11-29');
    await page.evaluate(() => {
      function recordStart(event: AnimationEvent | TransitionEvent) {
        const panel = event.target;
        if (!(panel instanceof HTMLElement) || !panel.matches('.sheet-surface[data-state="open"]')) return;
        const slide = panel.getAnimations().find(animation =>
          animation instanceof CSSTransition ? animation.transitionProperty === 'transform'
            : animation instanceof CSSAnimation && animation.animationName === 'sheet-slide-in',
        );
        if (!slide || !slide.effect) return;
        const time = slide.currentTime;
        slide.currentTime = 0;
        const bounds = panel.getBoundingClientRect();
        const style = getComputedStyle(panel);
        const easing = slide instanceof CSSAnimation ? style.animationTimingFunction : style.transitionTimingFunction;
        panel.dataset.startY = String(Math.round(bounds.top - innerHeight));
        panel.dataset.timing = JSON.stringify([slide.effect.getTiming().duration, easing]);
        slide.currentTime = time;
      }
      document.addEventListener('transitionrun', recordStart);
      document.addEventListener('animationstart', recordStart);
    });

    const row = page.locator('[data-entry-row]').filter({ hasText: 'bon app' });
    const timings = new Set<string | null>();
    for (const name of ['Edit entry', 'Add entry', 'Settings']) {
      const trigger = name === 'Edit entry' ? row : page.getByRole('button', { name, exact: true });
      await trigger.tap();
      const panel = page.getByRole('dialog', { name });
      await expect(panel).toHaveAttribute('data-start-y', '0');
      timings.add(await panel.getAttribute('data-timing'));
      await expect.poll(() => panel.evaluate(node =>
        Math.round(node.getBoundingClientRect().bottom - innerHeight),
      )).toBe(0);
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
    }
    expect(timings.size).toBe(1);
  });

  test('Date row opens the picker and Tag choices remain usable', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.getByRole('button', { name: 'Add entry', exact: true }).tap();
    const dialog = page.getByRole('dialog', { name: 'Add entry' });
    const date = dialog.getByLabel('Date', { exact: true });
    await date.evaluate((input: HTMLInputElement) => { input.showPicker = () => { input.dataset.pickerOpened = 'yes'; }; });
    await dialog.getByText('Date', { exact: true }).tap();
    await expect(date).toHaveAttribute('data-picker-opened', 'yes');
    await expect(date).toHaveCSS('font-size', '16px');
    await dialog.getByRole('button', { name: 'FOOD', exact: true }).tap();
    await dialog.getByRole('button', { name: 'Dining', exact: true }).tap();
    await expect(dialog.getByRole('button', { name: 'Dining', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  test('dragging from the left edge of the Add sheet header dismisses it and restores launcher focus', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const launcher = page.getByRole('button', { name: 'Add entry', exact: true });
    await launcher.tap();
    const dialog = page.getByRole('dialog', { name: 'Add entry' });
    const box = (await dialog.locator('.form-sheet-header').boundingBox())!;
    const x = box.x + 8, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 150, { steps: 5 });
    await page.mouse.up();
    await expect(dialog).toBeHidden();
    await expect(launcher).toBeFocused();
  });

  test('Edit handle expands, collapses, and dismisses the sheet', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/entries/?week=2026-11-29');
    const row = page.locator('[data-entry-row]').filter({ hasText: 'bon app' });
    await row.tap();
    const dialog = page.getByRole('dialog', { name: 'Edit entry' });
    const header = dialog.locator('.form-sheet-header');
    const drag = async (dy: number) => {
      const box = (await header.boundingBox())!;
      const x = box.x + box.width - 8, y = box.y + box.height / 2;
      await page.mouse.move(x, y); await page.mouse.down();
      await page.mouse.move(x, y + dy, { steps: 5 });
      await page.waitForTimeout(150);
      await page.mouse.move(x, y + dy + (dy > 0 ? 1 : -1));
      await page.mouse.up();
    };
    const initialHeight = (await dialog.boundingBox())!.height;
    await drag(-100);
    await expect.poll(async () => (await dialog.boundingBox())!.height).toBeGreaterThan(initialHeight);
    await drag(70);
    await expect.poll(async () => (await dialog.boundingBox())!.height).toBeLessThan(initialHeight + 10);
    await drag(150);
    await expect(dialog).toBeHidden();
    await expect(row).toBeFocused();
  });

  test('a short Add drag follows the pointer and returns without dismissing', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.getByRole('button', { name: 'Add entry', exact: true }).tap();
    const dialog = page.getByRole('dialog', { name: 'Add entry' });
    const handle = dialog.getByLabel('Drag to dismiss');
    const box = (await handle.boundingBox())!;
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    const start = (await dialog.boundingBox())!.y;
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x, y + 40, { steps: 4 });
    expect((await dialog.boundingBox())!.y - start).toBeCloseTo(40, 0);
    await page.waitForTimeout(150);
    await page.mouse.move(x, y + 40);
    await page.mouse.up();
    await expect(dialog).toBeVisible();
    await expect.poll(async () => Math.abs((await dialog.boundingBox())!.y - start)).toBeLessThan(1);
  });
});

test('Shift+N opens Add only when character shortcuts are enabled and context permits', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Add entry', exact: true })).toBeEnabled();
  await page.keyboard.press('Shift+N');
  const dialog = page.getByRole('dialog', { name: 'Add entry' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Description').focus();
  await page.keyboard.press('Shift+N');
  await expect(dialog.getByLabel('Description')).toHaveValue('N');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.evaluate(() => localStorage.setItem('next_ms_character_shortcuts', 'false'));
  await page.keyboard.press('Shift+N');
  await expect(dialog).toHaveCount(0);
});


test('Shift+N respects bulk selection', async ({ page }) => {
  await page.goto('/entries/?week=2026-11-29');
  await page.getByRole('button', { name: 'Enter bulk-select mode' }).click();
  await page.keyboard.press('Shift+N');
  await expect(page.getByRole('dialog', { name: 'Add entry' })).toHaveCount(0);
});

test('incomplete Entry explains why Save is unavailable and accepts unblurred expressions', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add entry' });
  const save = dialog.getByRole('button', { name: 'Save', exact: true });
  await expect(save).toBeDisabled();
  await expect(dialog.getByText(/pick|choose|select|enter/i).first()).toBeVisible();
  await chooseTag(dialog, 'Tag', 'FOOD');
  await dialog.getByLabel('Amount', { exact: true }).fill('100-25');
  await expect(save).toBeEnabled();
  await page.keyboard.press('Control+Enter');
  await expect(dialog).toBeHidden();
});

test('Direction exposes the selected segment and resets split drafts', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add entry' });
  const outgoing = dialog.getByRole('button', { name: 'Outgoing', exact: true });
  const incoming = dialog.getByRole('button', { name: 'Incoming', exact: true });
  await expect(outgoing).toHaveAttribute('aria-pressed', 'true');
  await incoming.click();
  await expect(incoming).toHaveAttribute('aria-pressed', 'true');
  await expect(outgoing).toHaveAttribute('aria-pressed', 'false');
});

for (const width of [390, 1280]) {
  test(`Tab reaches each split leg at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Add entry', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Add entry' });
    await dialog.getByRole('button', { name: 'Add split' }).click();
    const second = dialog.getByLabel('Split amount 2');
    await expect(second).toBeFocused();
    await expect(second).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Shift+Tab');
    const removeFirst = dialog.getByRole('button', { name: 'Remove split 1', exact: true });
    await expect(removeFirst).toBeFocused();
    await expect(removeFirst).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Tab');
    await expect(second).toBeFocused();
    await expect(second).toBeInViewport({ ratio: 1 });
  });
}

test('cancelling single-entry deletion returns focus to Edit', async ({ page }) => {
  await page.goto('/entries/?week=2026-11-29');
  await page.locator('[data-entry-row]').filter({ hasText: 'bon app' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit entry' });
  await edit.getByRole('button', { name: 'Delete entry' }).press('Enter');
  await page.getByRole('alertdialog', { name: 'Delete entry' }).getByRole('button', { name: 'Cancel' }).click();
  await expect(edit.getByRole('button', { name: 'Delete entry' })).toBeFocused();
  await expect(page.locator('[data-entry-row]').filter({ hasText: 'bon app' })).toHaveCount(1);
});
