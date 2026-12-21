import { expect, test } from "@playwright/test";
import { interceptGas, seedConnection } from "./gas-fixture";

test.use({ timezoneId: "Asia/Manila" });

test("cold startup, ten successful writes, reload, and force refresh bound metadata reads", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-03T12:00:00+08:00"));
  await seedConnection(page);
  let currency = "$";
  let subcategory = "Dining";
  const entries: Record<string, unknown>[] = [];
  const requests = await interceptGas(page, async ({ action, body, route }) => {
    if (action === "addEntry") {
      const { date, description, tag, direction, amount, mutationId } = body!;
      const entry = { id: entries.length + 1, row: entries.length + 3, mainCategory: "FOOD", date, description, tag, direction, amount, mutationId };
      entries.push(entry);
      await route.fulfill({ json: { ok: true, entry } });
    } else if (action === "getEntries") {
      await route.fulfill({ json: { entries } });
    } else if (action === "getCategories") {
      await route.fulfill({ json: { categories: { FOOD: [subcategory] } } });
    } else if (action === "getConfig") {
      await route.fulfill({ json: { config: { currency } } });
    } else {
      return;
    }
    return true;
  });
  const ready = page.getByRole("button", { name: "Sync status: Up to date" });
  const expectReads = (financial: number, metadata: number) => {
    const reads = requests.filter(({ action }) => action.startsWith("get")).map(({ action }) => action);
    expect(reads.sort()).toEqual([
      ...Array(financial).fill("getEntries"),
      ...Array(financial).fill("getMaster"),
      ...Array(financial).fill("getStats"),
      ...Array(metadata).fill("getCategories"),
      ...Array(metadata).fill("getConfig"),
    ].sort());
  };

  await page.goto("/");
  await expect(ready).toBeVisible();
  expectReads(1, 1);
  const add = page.getByRole("button", { name: "Add entry", exact: true });
  const draft = page.getByRole("dialog", { name: "Add entry" });
  for (let i = 0; i < 10; i++) {
    const description = `Reconciliation ${i + 1}`;
    await add.click();
    await draft.getByLabel("Description").fill(description);
    await draft.getByRole("button", { name: "FOOD", exact: true }).click();
    await draft.getByRole("button", { name: "Dining", exact: true }).click();
    await draft.getByLabel("Amount", { exact: true }).fill("10");
    await page.keyboard.press("Control+Enter");
    await expect(draft).toBeHidden();
    await expect(ready).toBeVisible();
    await expect(page.getByText(description, { exact: true })).toBeVisible();
  }
  expect(entries).toHaveLength(10);
  expectReads(11, 1);

  await page.reload();
  await expect(ready).toBeVisible();
  expectReads(12, 1);

  currency = "USD";
  subcategory = "New category";
  await ready.focus();
  await page.keyboard.press("Enter");
  const sync = page.getByRole("dialog", { name: "Sync status" });
  await expect(sync.getByRole("button", { name: "Close sync status" })).toBeFocused();
  await page.keyboard.press("Tab");
  const refresh = sync.getByRole("button", { name: "Refresh data" });
  await expect(refresh).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(sync).toContainText("Up to date");
  expectReads(13, 2);
  await page.keyboard.press("Escape");
  await expect(page.locator(".hero-amount")).toHaveText("USD0.00");
  await add.click();
  await draft.getByRole("button", { name: "FOOD", exact: true }).click();
  await expect(draft.getByRole("button", { name: "New category" })).toBeVisible();
  await expect(draft.getByRole("button", { name: "Dining" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await ready.click();
  await refresh.click();
  await expect(sync).toContainText("Up to date");
  expectReads(14, 3);
});
