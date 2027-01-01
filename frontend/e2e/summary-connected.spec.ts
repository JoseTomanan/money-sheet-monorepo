import { test, expect } from "@playwright/test";
import type { Page, Route } from "@playwright/test";
const url = "https://fixture.invalid/exec";
async function seedConnection(page: Page) {
  await page.addInitScript(
    ({ url }) =>
      localStorage.setItem(
        "next_ms_connection",
        JSON.stringify({ gasUrl: url, apiSecret: "fixture-secret" }),
      ),
    { url },
  );
}
async function interceptGas(
  page: Page,
  override: (request: {
    action: string;
    route: Route;
  }) => Promise<boolean | void>,
) {
  await page.route(`${url}**`, async (route) => {
    const action =
      new URL(route.request().url()).searchParams.get("action") ?? "";
    if (await override({ action, route })) return;
    const data: Record<string, unknown> = {
      getEntries: { entries: [] },
      getMaster: { master: { onHand: 0, budgets: {} } },
      getCategories: { categories: {} },
      getConfig: { config: {} },
      getStats: {
        stats: {
          categoryMonthChange: [],
          spendingPace: [],
          windowTotals: [],
          windowCategorySpend: [],
        },
      },
    };
    await route.fulfill({ json: data[action] ?? { ok: true } });
  });
}

const stats = {
  categoryMonthChange: [
    { category: "FOOD", incoming: 900, outgoing: 111, netChange: 789 },
  ],
  spendingPace: [{ day: 1, cumulativeThisMonth: 111, cumulativeUsual: 50 }],
  windowTotals: [
    { window: "30d", incoming: 1234, outgoing: 111, net: 1123 },
    { window: "3mo", incoming: 4567, outgoing: 222, net: 4345 },
    { window: "12mo", incoming: 8901, outgoing: 333, net: 8568 },
  ],
  windowCategorySpend: [
    { window: "30d", category: "FOOD", outgoing: 111 },
    { window: "3mo", category: "FOOD", outgoing: 222 },
    { window: "12mo", category: "FOOD", outgoing: 333 },
  ],
};
test("retains confirmed sheet statistics and reports stale after a malformed refresh", async ({
  page,
}) => {
  let broken = false;
  await seedConnection(page);
  await interceptGas(page, async ({ action, route }) => {
    if (action === "getMaster") {
      await route.fulfill({
        json: { master: { onHand: 7654, budgets: { FOOD: 7654 } } },
      });
      return true;
    }
    if (action === "getStats") {
      await route.fulfill({
        json: {
          stats: broken
            ? {
                ...stats,
                windowTotals: [
                  { window: "30d", incoming: "#REF!", outgoing: 0, net: 0 },
                ],
              }
            : stats,
        },
      });
      return true;
    }
  });
  await page.goto("/summary/");
  await expect(page.getByText("₱7,654.00")).toBeVisible();
  await page.getByRole("link", { name: "Deeper statistics" }).click();
  await expect(page.getByText("₱1,234.00")).toBeVisible();
  await expect(page.getByText("+₱1,123.00")).toBeVisible();
  await page.getByRole("radio", { name: "3 months" }).check();
  await expect(page.getByText("₱4,567.00")).toBeVisible();
  broken = true;
  await page.getByRole("button", { name: "Sync status" }).click();
  await page.getByRole("button", { name: "Refresh data" }).click();
  await page.getByRole("button", { name: "Close sync status" }).click();
  await expect(page.getByText("Statistics awaiting sync")).toBeVisible();
  await expect(page.getByText("₱4,567.00")).toBeVisible();
});

test("cold unavailable statistics leave confirmed budgets and Home usable", async ({
  page,
}) => {
  await seedConnection(page);
  await interceptGas(page, async ({ action, route }) => {
    if (action === "getMaster") {
      await route.fulfill({
        json: { master: { onHand: 7654, budgets: { FOOD: 7654 } } },
      });
      return true;
    }
    if (action === "getStats") {
      await route.fulfill({ status: 503, body: "unavailable" });
      return true;
    }
  });
  await page.goto("/summary/");
  await expect(page.getByText("₱7,654.00")).toBeVisible();
  await expect(
    page.getByText("Statistics unavailable", { exact: false }).first(),
  ).toBeVisible();
  await page.getByRole("link", { name: "Deeper statistics" }).click();
  await expect(
    page.getByText("Statistics unavailable.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByText("On hand")).toBeVisible();
  await expect(page.locator(".hero-amount")).toHaveText("₱7,654.00");
});

test("spending pace compares the latest sheet values", async ({ page }) => {
  await seedConnection(page);
  await interceptGas(page, async ({ action, route }) => {
    if (action === "getStats") {
      await route.fulfill({ json: { stats } });
      return true;
    }
  });
  await page.goto("/summary/");
  await expect(page.getByText("+122% vs usual")).toBeVisible();
  const balances = page.getByRole("table", { name: "Category balances" });
  await expect(balances.getByRole("columnheader", { name: "Change this month" })).toHaveCount(1);
  const housing = balances.getByRole("row", { name: /Housing/ });
  expect((await housing.boundingBox())?.y).toBe((await balances.boundingBox())?.y);
  await expect(balances.getByRole("row", { name: /Food/ })).toContainText("+₱789.00");
});
