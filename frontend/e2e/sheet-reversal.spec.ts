import { expect, test } from "@playwright/test";

for (const width of [390, 1280]) {
  const desktop = width >= 1024;
  for (const kind of ["settings", "bulk"]) {
    test(`${kind === "settings" ? "Settings" : "Bulk delete"} reverses from the displayed ${desktop ? "dialog" : "sheet"} and backdrop`, async ({ page }) => {
      const height = 844;
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: "no-preference" });
      if (kind === "bulk") {
        // Mock entries are generated relative to today. Keep them in the selected week.
        await page.clock.setFixedTime(new Date("2026-12-03T12:00:00"));
      }
      await page.goto(kind === "settings" ? "/" : "/entries/?week=2026-11-29");
      const selector = kind === "settings" ? ".settings-sheet" : ".bulk-confirm";
      const backdrop = kind === "settings" ? '[data-slot="sheet-overlay"]' : '[data-slot="alert-dialog-overlay"]';
      await page.evaluate((surfaces) => {
        document.addEventListener("animationstart", (event) => {
          const panel = event.target;
          if (!(panel instanceof HTMLElement) || !panel.matches(surfaces)) return;
          for (const animation of panel.getAnimations()) {
            animation.pause();
            animation.currentTime = event.animationName.endsWith("in") ? 40 : 0;
          }
          panel.dataset.animationChecked = event.animationName;
        });
      }, `${selector}, ${backdrop}`);
      if (kind === "settings") {
        await page.getByRole("button", { name: "Settings", exact: true }).click();
      } else {
        await page.getByRole("button", { name: "Enter bulk-select mode" }).click();
        await page.getByRole("checkbox").first().click();
        await page.getByRole("button", { name: "Delete", exact: true }).click();
      }
      await page.locator(selector + '[data-animation-checked$="-in"]').waitFor();
      await page.locator(backdrop + '[data-animation-checked$="-in"]').waitFor();
      const panel = page.locator(selector);
      const overlay = page.locator(backdrop);
      const entered = await panel.evaluate((node, desktop) => {
        const transform = new DOMMatrix(getComputedStyle(node).transform);
        return desktop ? transform.a : transform.m42;
      }, desktop);
      const enteredOpacity = await overlay.evaluate((node) => Number(getComputedStyle(node).opacity));
      if (desktop) {
        const bounds = (await panel.boundingBox())!;
        expect(bounds.x + bounds.width / 2).toBeCloseTo(width / 2, 0);
        expect(bounds.y + bounds.height / 2).toBeCloseTo(height / 2, 0);
        await expect(panel.locator(".sheet-handle")).toHaveCount(0);
        expect(entered).toBeGreaterThan(.97);
        expect(entered).toBeLessThan(1);
      } else {
        await expect(panel.locator(".sheet-handle")).toBeVisible();
        expect(entered).toBeGreaterThan(0);
      }
      expect(enteredOpacity).toBeGreaterThan(0);
      expect(enteredOpacity).toBeLessThan(1);
      await panel.getByRole("button", { name: kind === "settings" ? "Close settings" : "Cancel" }).click();
      await page.locator(selector + '[data-animation-checked$="-out"]').waitFor({ state: "attached" });
      await page.locator(backdrop + '[data-animation-checked$="-out"]').waitFor({ state: "attached" });
      const exit = await panel.evaluate((node, desktop) => {
        const transform = new DOMMatrix(getComputedStyle(node).transform);
        return desktop ? transform.a : transform.m42;
      }, desktop);
      const exitOpacity = await overlay.evaluate((node) => Number(getComputedStyle(node).opacity));
      expect(exit).toBeCloseTo(entered);
      expect(exitOpacity).toBeCloseTo(enteredOpacity);
      await page.locator(`${selector}, ${backdrop}`).evaluateAll((surfaces) => {
        for (const surface of surfaces) {
          for (const animation of surface.getAnimations()) animation.finish();
        }
      });
      await expect(panel).not.toBeAttached();
    });
  }
}
