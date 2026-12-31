import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { interceptGas, seedConnection } from "./gas-fixture";
import type { GasRequest } from "./gas-fixture";

async function holdColdReads(
  page: Page,
  recover: (request: GasRequest) => Promise<boolean | void>,
) {
  const firstRead = Promise.withResolvers<void>();
  const failFirstReads = Promise.withResolvers<void>();
  let unavailable = true;
  await seedConnection(page);
  await interceptGas(page, async (request) => {
    const { action, route } = request;
    if (action !== "getEntries" && action !== "getMaster") return;
    if (!unavailable) return recover(request);
    firstRead.resolve();
    await failFirstReads.promise;
    await route.fulfill({ status: 503, json: {} });
    return true;
  });
  return {
    started: firstRead.promise,
    fail: failFirstReads.resolve,
    recover: () => {
      unavailable = false;
    },
  };
}

test("Entries recovers a cold load and offers Add Entry for a confirmed empty week", async ({
  page,
}) => {
  const reads = await holdColdReads(page, async ({ action, route }) => {
    if (action !== "getEntries") return;
    await route.fulfill({
      json: {
        entries: [
          {
            id: 1,
            date: "2026-11-30",
            tag: "FOOD",
            mainCategory: "FOOD",
            description: "Recovered groceries",
            direction: "O",
            amount: 125,
          },
        ],
      },
    });
    return true;
  });
  await page.goto("/entries/?week=2026-11-29");
  await reads.started;
  const main = page.getByRole("main");
  const loading = main.getByRole("status", {
    name: "Loading your money sheet",
  });
  const add = page.getByRole("button", { name: "Add entry", exact: true });
  try {
    await expect(loading).toBeVisible();
    expect(
      await loading.evaluate(
        (panel) => panel.getAnimations({ subtree: true }).length,
      ),
    ).toBeGreaterThan(0);
    await expect(
      page.getByRole("button", { name: "Sync status: Syncing" }),
    ).toBeVisible();
    await expect(add).toHaveCount(0);
  } finally {
    reads.fail();
  }

  const error = main.getByRole("alert");
  await expect(error).toContainText("HTTP 503");
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(1);
  await expect(loading).toHaveCount(0);
  await expect(add).toHaveCount(0);
  const checkSettings = error.getByRole("button", { name: "Check Settings" });
  await checkSettings.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(checkSettings).toBeFocused();

  // A successful Categories read is cached even when the core reads fail.
  await page.reload();
  await expect(error).toContainText("HTTP 503");
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(1);

  reads.recover();
  await error.getByRole("button", { name: "Retry" }).click();
  await expect(error).toHaveCount(0);
  await expect(main.getByText("Recovered groceries")).toBeVisible();
  await page.getByRole("button", { name: /choose week/i }).click();
  await page.getByRole("button", { name: "More week options" }).click();
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(add).toBeEnabled();
  await add.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Add entry" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(add).toBeFocused();
});

test("Summary recovers a cold load with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const reads = await holdColdReads(page, async ({ action, route }) => {
    if (action !== "getMaster") return;
    await route.fulfill({
      json: { master: { onHand: 7654, budgets: { FOOD: 7654 } } },
    });
    return true;
  });
  await page.goto("/summary/");
  await reads.started;
  const main = page.getByRole("main");
  const loading = main.getByRole("status", {
    name: "Loading your money sheet",
  });
  try {
    await expect(loading).toBeVisible();
    expect(
      await loading.evaluate(
        (panel) => panel.getAnimations({ subtree: true }).length,
      ),
    ).toBe(0);
    await expect(main.getByText("₱7,654.00")).toHaveCount(0);
  } finally {
    reads.fail();
  }

  const error = main.getByRole("alert");
  await expect(error).toContainText("HTTP 503");
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(1);
  await expect(loading).toHaveCount(0);
  reads.recover();
  await error.getByRole("button", { name: "Retry" }).click();
  await expect(main.getByText("₱7,654.00")).toBeVisible();
});

test("a blocking validation failure presents one page-level recovery action", async ({ page }) => {
  await seedConnection(page);
  await interceptGas(page, async ({ action, route }) => {
    if (action !== "getMaster") return;
    await route.fulfill({
      json: {
        ok: false,
        code: "validation",
        message: "Balances are temporarily unavailable.",
      },
    });
    return true;
  });
  await page.goto("/summary/");
  const error = page.getByRole("main").getByRole("alert");
  await expect(error).toContainText("Balances are temporarily unavailable.");
  await expect(error.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Dismiss error" })).toHaveCount(0);
});

test("a failed refresh keeps confirmed balances and offers the workflow's Retry", async ({
  page,
}) => {
  let response: "initial" | "failure" | "recovered" = "initial";
  await seedConnection(page);
  await interceptGas(page, async ({ action, route }) => {
    if (action !== "getMaster") return;
    if (response === "failure") {
      await route.fulfill({
        json: {
          ok: false,
          code: "validation",
          message: "Balances are temporarily unavailable.",
        },
      });
    } else {
      const balance = response === "initial" ? 7654 : 8765;
      await route.fulfill({
        json: { master: { onHand: balance, budgets: { FOOD: balance } } },
      });
    }
    return true;
  });
  await page.goto("/summary/");
  const balance = page.getByText("₱7,654.00");
  await expect(balance).toBeVisible();
  const sync = page.getByRole("button", { name: /^Sync status/ });
  await expect(sync).toHaveAccessibleName("Sync status: Up to date");

  response = "failure";
  await sync.click();
  const dialog = page.getByRole("dialog", { name: "Sync status" });
  await dialog.getByRole("button", { name: "Refresh data" }).click();
  await expect(dialog).toContainText("Balances are temporarily unavailable.");
  await dialog.getByRole("button", { name: "Close sync status" }).click();
  await expect(sync).toHaveAccessibleName("Sync status: Waiting to sync");
  await expect(balance).toBeVisible();

  const notice = page
    .getByRole("alert")
    .filter({ has: page.getByRole("button", { name: "Dismiss error" }) });
  await expect(notice).toContainText("Not updated: balances.");
  await expect(notice).toHaveCSS("border-width", "0px");
  await expect(notice.getByRole("button", { name: "Dismiss error" })).toHaveCSS("width", "44px");
  response = "recovered";
  await notice.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("₱8,765.00")).toBeVisible();
  await expect(notice).toHaveCount(0);
  await expect(sync).toHaveAccessibleName("Sync status: Up to date");
});

test("the short desktop sidebar exposes cold-load recovery and keeps report navigation local", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 320 });
  const reads = await holdColdReads(page, async () => {});
  await page.goto("/summary/statistics/");
  await reads.started;
  const sync = page.locator(".sidebar-footer").getByRole("button", { name: /^Sync status:/ });
  try {
    await expect(sync).toHaveText("Syncing");
  } finally {
    reads.fail();
  }

  const error = page.getByRole("main").getByRole("alert");
  await expect(error).toContainText("HTTP 503");
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(1);
  await expect(page.locator(".topbar").getByRole("link", { name: "Back to Summary" })).toBeVisible();
  await expect(sync).toHaveText("Waiting to sync");
  await expect(sync).toBeInViewport({ ratio: 1 });
  await sync.click();
  const dialog = page.getByRole("dialog", { name: "Sync status" });
  await expect(dialog).toHaveAttribute("data-sync-motion", "pointer");
  await expect(dialog).toContainText("HTTP 503");
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog", { name: "Command menu" })).toHaveCount(0);

  reads.recover();
  await dialog.getByRole("button", { name: "Refresh data" }).click();
  await expect(dialog.getByRole("heading", { name: "Up to date" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sync).toHaveText("Up to date");
  await expect(sync).toBeFocused();
  await expect(error).toHaveCount(0);
});
