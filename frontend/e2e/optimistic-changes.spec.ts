import { expect, test } from "@playwright/test";
import type { Entry } from "../lib/types";
import { interceptGas, seedConnection } from "./gas-fixture";

test.use({ timezoneId: "Asia/Manila" });

const entry: Entry = {
  id: 11, row: 3, date: "2026-12-03", direction: "O", tag: "Dining",
  mainCategory: "FOOD", description: "Lunch to change", amount: 50,
};

for (const operation of ["Edit", "Delete"] as const) {
  for (const outcome of ["confirmed", "rejected", "queued"] as const) {
    test(`${operation} applies immediately and settles a ${outcome} delivery`, async ({ page }) => {
      await page.clock.setFixedTime(new Date("2026-12-03T12:00:00+08:00"));
      await seedConnection(page);
      let entries = [entry];
      let attempts = 0;
      const delivery = Promise.withResolvers<void>();
      const reconciliation = Promise.withResolvers<void>();
      const mutation = operation === "Edit" ? "updateEntry" : "deleteEntry";
      const requests = await interceptGas(page, async ({ action, body, route }) => {
        if (action === "getEntries") {
          if (entries[0] !== entry) await reconciliation.promise;
          await route.fulfill({ json: { entries } });
        } else if (action === "getCategories") {
          await route.fulfill({ json: { categories: { FOOD: ["Dining"] } } });
        } else if (action === "getConfig") {
          await route.fulfill({ json: { config: { currency: "$" } } });
        } else if (action === mutation) {
          attempts++;
          await delivery.promise;
          if (outcome === "queued" && attempts === 1) {
            await route.abort("failed");
          } else if (outcome === "rejected") {
            await route.fulfill({ json: { ok: false, code: "validation", message: "The change was rejected", error: "The change was rejected" } });
          } else {
            entries = operation === "Edit" ? [{ ...entry, amount: 998, amountExpression: String(body!.amountExpression) }] : [];
            await route.fulfill({ json: { ok: true, ...(operation === "Edit" && { entry: entries[0] }) } });
          }
        } else {
          return;
        }
        return true;
      });

      try {
        await page.goto("/entries/?week=2026-11-29");
        const row = page.getByRole("table", { name: "Weekly Entries" }).getByRole("row", { name: /Lunch to change/ });
        const action = row.getByRole("button", { name: /Lunch to change/ });
        const amountCell = row.getByRole("cell").last();
        await expect(amountCell).toHaveText("$50.00");
        await action.click();
        const edit = page.getByRole("dialog", { name: "Edit entry" });
        if (operation === "Edit") {
          const amount = edit.getByLabel("Amount", { exact: true });
          await amount.fill("1000-1");
          await page.keyboard.press("Control+Enter");
        } else {
          await edit.getByRole("button", { name: "Delete entry" }).press("Enter");
          const confirmation = page.getByRole("alertdialog", { name: "Delete entry" });
          await confirmation.getByRole("button", { name: "Delete", exact: true }).click();
          await expect(confirmation).toBeHidden();
        }
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await expect.poll(() => attempts).toBe(1);
        if (operation === "Edit") {
          await expect(amountCell).toHaveText("$999.00");
          await expect(action).toBeDisabled();
          await expect(action).toContainText("Pending sync");
        } else {
          await expect(row).toHaveCount(0);
        }
        const writes = () => requests.filter(({ action }) => action === mutation);
        expect(writes()[0].body).toMatchObject({ id: 11, ...(operation === "Edit" ? { amount: 999, amountExpression: "1000-1" } : {}) });
        delivery.resolve();

        if (outcome === "rejected") {
          await expect(amountCell).toHaveText("$50.00");
          await expect(action).toBeEnabled();
          await expect(page.getByRole("alert").filter({ hasText: "The change was rejected" })).toBeVisible();
          expect(attempts).toBe(1);
          return;
        }
        if (outcome === "queued") {
          const sync = page.getByRole("button", { name: "Sync status: waiting" });
          if (operation === "Edit") await expect(action).toContainText("Pending sync");
          await sync.press("Enter");
          const dialog = page.getByRole("dialog", { name: "Sync status" });
          await dialog.getByRole("button", { name: "Sync now" }).click();
          await expect.poll(() => attempts).toBe(2);
          expect(writes()[1].body).toEqual(writes()[0].body);
          await page.keyboard.press("Escape");
        }
        await expect.poll(() => requests.filter(({ action }) => action === "getEntries").length).toBe(2);
        if (operation === "Edit") {
          await expect(amountCell).toHaveText("$998.00");
          await expect(action).toBeEnabled();
          await expect(action).not.toContainText("Pending sync");
          await action.press("Enter");
          await expect(edit.getByLabel("Amount", { exact: true })).toHaveValue("1000-1");
          await page.keyboard.press("Escape");
        }
        reconciliation.resolve();
        await expect(page.getByRole("button", { name: "Sync status: ready" })).toBeVisible();
        if (operation === "Edit") await expect(amountCell).toHaveText("$998.00");
        else await expect(row).toHaveCount(0);
      } finally {
        delivery.resolve();
        reconciliation.resolve();
      }
    });
  }
}
