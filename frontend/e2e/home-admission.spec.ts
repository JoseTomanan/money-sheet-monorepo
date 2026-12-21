import { expect, test } from "@playwright/test";
import { interceptGas, seedConnection } from "./gas-fixture";

test.use({ timezoneId: "Asia/Manila" });

for (const outcome of ["confirmed", "uncertain"] as const) {
  test(`Home shows an immediate estimate and settles after ${outcome} delivery`, async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-03T12:00:00+08:00"));
    await seedConnection(page);
    const delivery = Promise.withResolvers<void>();
    const coreRead = Promise.withResolvers<void>();
    let saved: Record<string, unknown> | undefined;
    const requests = await interceptGas(page, async ({ action, body, route }) => {
      if (action === "addEntry") {
        await delivery.promise;
        if (outcome === "uncertain") {
          await route.abort("failed");
        } else {
          saved = { ...body, id: 1, row: 3, mainCategory: "FOOD" };
          await route.fulfill({ json: { ok: true, entry: saved } });
        }
      } else if (action === "getEntries") {
        if (saved) await coreRead.promise;
        await route.fulfill({ json: { entries: saved ? [saved] : [] } });
      } else if (action === "getMaster") {
        const amount = saved ? 58 : 100;
        await route.fulfill({ json: { master: { onHand: amount, budgets: { FOOD: amount } } } });
      } else if (action === "getCategories") {
        await route.fulfill({ json: { categories: { FOOD: ["Dining"] } } });
      } else if (action === "getConfig") {
        await route.fulfill({ json: { config: { currency: "$" } } });
      } else {
        return;
      }
      return true;
    });

    const onHand = page.locator(".hero-amount");
    const food = page.locator(".category").filter({ hasText: "FOOD" }).locator(".category-amount");
    try {
      await page.goto("/");
      await expect(onHand).toHaveText("$100.00");
      await expect(food).toHaveText("$100.00");
      await page.getByRole("button", { name: "Add entry", exact: true }).click();
      const draft = page.getByRole("dialog", { name: "Add entry" });
      await draft.getByLabel("Description").fill("Estimated lunch");
      await draft.getByRole("button", { name: "FOOD", exact: true }).click();
      await draft.getByRole("button", { name: "Dining", exact: true }).click();
      await draft.getByLabel("Amount", { exact: true }).fill("42");
      await page.keyboard.press("Control+Enter");
      await expect(draft).toBeHidden();
      const sync = page.getByRole("button", { name: "Sync status" });
      const syncDialog = page.getByRole("dialog", { name: "Sync status" });
      const estimate = syncDialog.getByText("Home is showing estimated balances.", { exact: false });
      await expect(onHand).toHaveText("$58.00");
      await expect(food).toHaveText("$58.00");
      await sync.click();
      await expect(estimate).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(syncDialog).toBeHidden();
      delivery.resolve();

      if (outcome === "confirmed") {
        await expect.poll(() => requests.filter(({ action }) => action === "getEntries").length).toBe(2);
        await expect(onHand).toHaveText("$58.00");
        await expect(food).toHaveText("$58.00");
        coreRead.resolve();
        await expect(page.getByRole("button", { name: "Sync status: Up to date" })).toBeVisible();
        await sync.click();
        await expect(syncDialog).toBeVisible();
        await expect(estimate).toHaveCount(0);
        await page.keyboard.press("Escape");
        await expect(syncDialog).toBeHidden();
        await expect(onHand).toHaveText("$58.00");
        await expect(food).toHaveText("$58.00");
      } else {
        await expect(page.getByRole("button", { name: "Sync status: Waiting to sync" })).toBeVisible();
        await sync.click();
        await expect(syncDialog).toBeVisible();
        await expect(estimate).toHaveCount(0);
        await page.keyboard.press("Escape");
        await expect(syncDialog).toBeHidden();
        await expect(onHand).toHaveText("$100.00");
        await expect(food).toHaveText("$100.00");
      }
    } finally {
      delivery.resolve();
      coreRead.resolve();
    }
  });
}
