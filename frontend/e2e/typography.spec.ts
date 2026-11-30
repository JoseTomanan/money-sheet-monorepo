import { test, expect } from './fixtures';

for (const width of [390, 1440]) {
  for (const theme of ['light', 'dark']) {
    test(`system typography fits financial views at ${width}px in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.addInitScript(theme => localStorage.setItem('theme-preference', theme), theme);
      await page.goto('/#/home');
      await expect(page.locator('.hero-amount')).toBeVisible();
      await page.evaluate(async () => {
        const root = '/money-sheet-monorepo/src/lib/';
        const { store } = await import(root + 'store.svelte.ts');
        store.master.onHand = -12345678;
        store.master.budgets.HOUSING = 0;
        store.master.budgets.FOOD = -12345678;
      });
      const hero = page.locator('.hero-amount span');
      await expect(hero).toContainText('-₱12,345,678.00');
      await expect(hero).toHaveCSS('font-weight', '600');
      await expect(hero).toHaveCSS('font-variant-numeric', 'tabular-nums');
      const fits = await hero.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const parent = el.closest('.hero-card')!.getBoundingClientRect();
        return rect.left >= parent.left && rect.right <= parent.right;
      });
      expect(fits).toBe(true);
      for (const route of ['home', 'entries', 'summary', 'summary/statistics']) {
        await page.goto(`/#/${route}`);
        await expect(page.locator('.page-title')).toBeVisible();
        expect(await page.locator('.page-title').evaluate(el => getComputedStyle(el).fontFamily)).toContain('system-ui');
        await page.screenshot({ path: test.info().outputPath(`${route.replace('/', '-')}-${theme}-${width}.png`), fullPage: true });
      }
    });
  }
}
