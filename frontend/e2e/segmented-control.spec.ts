import { test, expect } from './fixtures';

test('Direction is a single keyboard-operated selection', async ({ page }) => {
  await page.goto('/');
  await page.locator('.loading-spinner').waitFor({ state: 'detached' });
  await page.locator('.tab-bar-pill').getByRole('button', { name: 'Entries' }).click();
  const group = page.getByRole('radiogroup', { name: 'Direction' });
  const all = group.getByRole('radio', { name: 'All' });
  await all.focus();
  await page.keyboard.press('ArrowRight');
  await expect(group.getByRole('radio', { name: 'Outgoing' })).toBeChecked();
  await expect(group.getByRole('radio', { name: 'Outgoing' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(group.getByRole('radio', { name: 'Incoming' })).not.toBeFocused();
});

test('desktop Direction fits wider system font metrics in the sidebar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.locator('.loading-spinner').waitFor({ state: 'detached' });
  await page.locator('.tab-bar-pill').getByRole('button', { name: 'Entries' }).click();
  await page.addStyleTag({ content: '[aria-label="Direction"] [role="radio"] { letter-spacing: 1px; }' });

  const group = page.getByRole('radiogroup', { name: 'Direction' });
  const { clientWidth, scrollWidth } = await group.evaluate(el => ({
    clientWidth: el.clientWidth,
    scrollWidth: el.scrollWidth,
  }));
  expect(scrollWidth, 'Direction fits in the sidebar').toBeLessThanOrEqual(clientWidth);
  const sizes = await group.getByRole('radio').evaluateAll(options => options.map(option => ({
    label: option.textContent?.trim(),
    clientWidth: option.clientWidth,
    scrollWidth: option.scrollWidth,
  })));
  expect(sizes).toHaveLength(3);
  for (const { label, clientWidth, scrollWidth } of sizes) {
    expect(scrollWidth, `${label} fits in its segment`).toBeLessThanOrEqual(clientWidth);
  }
});

for (const width of [390, 1440]) {
  for (const theme of ['light', 'dark'] as const) {
    test(`all groups retain visible selection and keyboard access at ${width}px in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.addInitScript(value => localStorage.setItem('theme-preference', value), theme);
      await page.goto('/');
      await page.locator('.loading-spinner').waitFor({ state: 'detached' });

      async function checkGroup(name: string, first: string, second: string) {
        const group = page.getByRole('radiogroup', { name });
        const selected = group.getByRole('radio', { name: first });
        const next = group.getByRole('radio', { name: second });
        await expect(selected).toBeChecked();
        for (const option of await group.getByRole('radio').all()) {
          const box = await option.boundingBox();
          expect(box!.width).toBeGreaterThanOrEqual(44);
          expect(box!.height).toBeGreaterThanOrEqual(44);
          expect(await option.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        }
        expect(await selected.evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe(await next.evaluate(el => getComputedStyle(el).backgroundColor));
        await selected.focus();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        await expect(selected).toBeFocused();
        await expect(selected).toHaveCSS('outline-style', 'solid');
        await page.keyboard.press('ArrowRight');
        await expect(next).toBeChecked();
        await expect(next).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(group.getByRole('radio', { checked: true })).not.toBeFocused();
        await selected.click();
        await expect(selected).toBeChecked();
      }

      await page.locator('.tab-bar-pill').getByRole('button', { name: 'Entries' }).click();
      await checkGroup('Direction', 'All', 'Outgoing');
      await page.locator('.tab-bar-pill').getByRole('button', { name: 'Summary' }).click();
      await page.getByRole('button', { name: 'Deeper statistics' }).click();
      await checkGroup('Rolling window', '30 days', '3 months');
      if (width === 1440) expect((await page.getByRole('radiogroup', { name: 'Rolling window' }).boundingBox())!.width).toBeLessThanOrEqual(384);
      await page.getByRole('button', { name: 'Open settings' }).click();
      await checkGroup('Theme', theme === 'light' ? 'Light' : 'Dark', theme === 'light' ? 'Dark' : 'System');
    });
  }
}
