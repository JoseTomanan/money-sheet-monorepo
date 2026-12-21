import { expect, test } from "@playwright/test";
import { interceptGas, seedConnection } from "./gas-fixture";

test.use({ timezoneId: "Asia/Manila" });

test("passive Command Menu interactions issue no requests and availability follows a cold read", async ({ page }) => {
  await seedConnection(page);
  const cold = Promise.withResolvers<void>();
  const requests = await interceptGas(page, async ({ action }) => {
    if (action.startsWith("get")) await cold.promise;
  });
  try {
    await page.goto("/entries/?week=2026-11-29");
    await expect.poll(() => requests.length).toBe(5);
    await page.getByRole("button", { name: "Commands" }).click();
    const palette = page.getByRole("dialog", { name: "Command menu" });
    const add = palette.getByRole("option", { name: /^Add entry\b/i });
    const redistribute = palette.getByRole("option", { name: /^Fund Redistribution\b/i });
    await expect(add).toBeDisabled();
    await expect(redistribute).toBeDisabled();
    await expect(palette.getByRole("group", { name: "Sync" })
      .getByRole("option", { name: "Refresh data" })).toBeEnabled();
    const search = palette.getByRole("combobox");
    await search.fill("Add Entry");
    await page.keyboard.press("Enter");
    await expect(palette).toBeVisible();
    expect(requests).toHaveLength(5);

    cold.resolve();
    await expect(add).toBeEnabled();
    await expect(add).toHaveAttribute("aria-selected", "true");
    await search.clear();
    await expect(redistribute).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(palette).toBeHidden();
    await expect(page.getByRole("button", { name: "Sync status: Up to date" })).toBeVisible();
    expect(requests).toHaveLength(5);
    expect(requests.every(({ body }) => body === null)).toBe(true);
  } finally {
    cold.resolve();
  }
});

test("two explicit Command Menu refreshes join one financial and metadata read", async ({ page }) => {
  await seedConnection(page);
  let hold = false;
  const refresh = Promise.withResolvers<void>();
  const requests = await interceptGas(page, async ({ action }) => {
    if (hold && action.startsWith("get")) await refresh.promise;
  });
  try {
    await page.goto("/");
    const ready = page.getByRole("button", { name: "Sync status: Up to date" });
    await expect(ready).toBeVisible();
    const before = requests.length;
    const launcher = page.getByRole("button", { name: "Commands" });
    const palette = page.getByRole("dialog", { name: "Command menu" });

    await launcher.click();
    await palette.getByRole("combobox").fill("refresh");
    await page.keyboard.press("Escape");
    await expect(palette).toBeHidden();
    expect(requests).toHaveLength(before);

    hold = true;
    for (let i = 0; i < 2; i++) {
      await launcher.click();
      await palette.getByRole("option", { name: "Refresh data" }).click();
      await expect(palette).toBeHidden();
      await expect(page.getByRole("button", { name: "Sync status: Syncing" })).toBeVisible();
    }
    await expect.poll(() => requests.length).toBe(before + 5);
    refresh.resolve();
    await expect(ready).toBeVisible();
    expect(requests.slice(before).map(({ action }) => action).sort())
      .toEqual(["getCategories", "getConfig", "getEntries", "getMaster", "getStats"]);
    expect(requests.every(({ body }) => body === null)).toBe(true);
  } finally {
    refresh.resolve();
  }
});
