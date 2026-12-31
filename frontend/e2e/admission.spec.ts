import { expect, test, type Page } from "@playwright/test";
import type { Entry } from "../lib/types";
import { interceptGas, seedConnection } from "./gas-fixture";

test.use({ timezoneId: "Asia/Manila" });
const date = "2026-12-03";
const entriesUrl = "/entries/?week=2026-11-29";
const existing: Entry = { id: 1, row: 3, date, tag: "Dining", mainCategory: "FOOD", direction: "O", description: "Existing lunch", amount: 10 };
const sibling: Entry = { ...existing, id: 2, row: 4, description: "Keep this lunch" };

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-03T12:00:00+08:00"));
  await seedConnection(page);
});

async function refuseQueueWrites(page: Page) {
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Object.defineProperty(window, "restoreQueueWrites", {
      configurable: true,
      value: () => { Storage.prototype.setItem = setItem; },
    });
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("next_ms_queue:v2:")) throw new DOMException("Storage full", "QuotaExceededError");
      setItem.call(this, key, value);
    };
  });
}

test("keyboard save retries the intact unblurred draft and refused bulk Delete keeps selection", async ({ page }) => {
  const entries = [existing];
  const requests = await interceptGas(page, async ({ action, body, route }) => {
    if (action === "getEntries") {
      await route.fulfill({ json: { entries } });
    } else if (action === "getCategories") {
      await route.fulfill({ json: { categories: { FOOD: ["Dining"] } } });
    } else if (action === "addEntry") {
      const entry = { ...existing, id: 2, row: 4, amount: Number(body!.amount),
        amountExpression: String(body!.amountExpression), description: String(body!.description) };
      entries.push(entry);
      await route.fulfill({ json: { ok: true, entry } });
    } else {
      return;
    }
    return true;
  });
  const writes = () => requests.filter(({ body }) => body);
  await page.goto(entriesUrl);
  await expect(page.getByRole("button", { name: /Existing lunch/ })).toBeVisible();
  await page.keyboard.press("Shift+N");
  const draft = page.getByRole("dialog", { name: "Add entry" });
  await draft.getByLabel("Description").fill("Retry lunch");
  await draft.getByRole("button", { name: "FOOD", exact: true }).click();
  await draft.getByRole("button", { name: "Dining", exact: true }).click();
  const amount = draft.getByLabel("Amount", { exact: true });
  await amount.fill("100-30");
  await refuseQueueWrites(page);
  await page.keyboard.press("Control+Enter");
  await expect(draft.getByRole("alert")).toContainText("Couldn't write pending saves on this device");
  await expect(page.locator(".toast")).toHaveCount(0);
  await expect(amount).toHaveValue("100-30");
  await expect(draft.getByLabel("Description")).toHaveValue("Retry lunch");
  expect(writes()).toHaveLength(0);

  await page.evaluate(() => Reflect.get(window, "restoreQueueWrites")());
  await page.keyboard.press("Control+Enter");
  await expect(draft).toBeHidden();
  await expect(page.locator(".toast")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Retry lunch/ })).toBeEnabled();
  expect(writes()).toHaveLength(1);
  expect(writes()[0].body).toMatchObject({ action: "addEntry", amount: 70, amountExpression: "100-30", tag: "Dining", date });

  await page.getByRole("button", { name: "Enter bulk-select mode" }).click();
  await page.keyboard.press("Control+a");
  await expect(page.getByText("2 selected", { exact: true })).toBeVisible();
  await page.keyboard.press("Delete");
  const confirm = page.getByRole("alertdialog", { name: "Delete entries" });
  await refuseQueueWrites(page);
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(confirm.getByRole("alert")).toContainText("Couldn't write pending saves on this device");
  await expect(page.locator(".toast")).toHaveCount(0);
  expect(writes()).toHaveLength(1);
  await page.keyboard.press("Escape");
  await expect(page.getByText("2 selected", { exact: true })).toBeVisible();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(2);
});

test("a refused edit keeps the draft and leaves no alert after cancellation", async ({ page }) => {
  const requests = await interceptGas(page, async ({ action, route }) => {
    if (action === "getEntries") {
      await route.fulfill({ json: { entries: [existing] } });
    } else if (action === "getCategories") {
      await route.fulfill({ json: { categories: { FOOD: ["Dining"] } } });
    } else {
      return;
    }
    return true;
  });
  await page.goto(entriesUrl);
  const row = page.getByRole("button", { name: /Existing lunch/ });
  await row.press("Enter");
  const edit = page.getByRole("dialog", { name: "Edit entry" });
  await edit.getByLabel("Description").fill("Revised lunch");
  await refuseQueueWrites(page);
  await edit.getByRole("button", { name: "Save", exact: true }).click();
  await expect(edit.getByRole("alert")).toContainText("Couldn't write pending saves on this device");
  await expect(edit.getByLabel("Description")).toHaveValue("Revised lunch");
  await expect(page.locator(".toast")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(edit).toBeHidden();
  await expect(page.getByText("Couldn't write pending saves on this device", { exact: true })).toHaveCount(0);
  await expect(row).toBeVisible();
  expect(requests.filter(({ body }) => body)).toHaveLength(0);
});

test("single Delete preserves the draft on dismissal and can retry a refused admission", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  let entries = [existing, sibling];
  const requests = await interceptGas(page, async ({ action, body, route }) => {
    if (action === "getEntries") {
      await route.fulfill({ json: { entries } });
    } else if (action === "deleteEntry") {
      entries = entries.filter(({ id }) => id !== body!.id);
      await route.fulfill({ json: { ok: true } });
    } else {
      return;
    }
    return true;
  });
  const writes = () => requests.filter(({ body }) => body);
  await page.goto(entriesUrl);
  const row = page.getByRole("button", { name: /Existing lunch/ });
  await row.press("Enter");
  const edit = page.getByRole("dialog", { name: "Edit entry" });
  const description = edit.getByLabel("Description");
  await description.fill("Unsaved edit");
  const deleteEntry = edit.getByRole("button", { name: "Delete entry" });
  await deleteEntry.press("Enter");
  const confirm = page.getByRole("alertdialog", { name: "Delete entry" });
  const cancel = confirm.getByRole("button", { name: "Cancel" });
  const action = confirm.getByRole("button", { name: "Delete", exact: true });
  await expect(confirm).toHaveAccessibleDescription("Delete this entry?");
  await expect(cancel).toBeFocused();
  await expect(cancel).toBeInViewport({ ratio: 1 });
  await expect(action).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Shift+Tab");
  await expect(action).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(cancel).toBeFocused();
  await page.locator('[data-slot="alert-dialog-overlay"]').click({ position: { x: 8, y: 8 } });
  await page.keyboard.press("Control+Enter");
  await expect(confirm).toBeVisible();
  await expect(edit).toBeHidden();
  await expect(page.locator(".toast")).toHaveCount(0);
  await cancel.click();
  await expect(deleteEntry).toBeFocused();
  await expect(description).toHaveValue("Unsaved edit");
  expect(writes()).toHaveLength(0);

  await deleteEntry.press("Enter");
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(deleteEntry).toBeFocused();
  await expect(description).toHaveValue("Unsaved edit");
  expect(writes()).toHaveLength(0);

  await deleteEntry.press("Enter");
  await refuseQueueWrites(page);
  await action.click();
  await expect(confirm.getByRole("alert")).toContainText("Couldn't write pending saves on this device");
  await expect(page.locator(".toast")).toHaveCount(0);
  await expect(page.locator(".entry-form-sheet").getByLabel("Description")).toHaveValue("Unsaved edit");
  expect(writes()).toHaveLength(0);

  await page.evaluate(() => Reflect.get(window, "restoreQueueWrites")());
  await action.click();
  await expect(confirm).toBeHidden();
  await expect(edit).toBeHidden();
  await expect(page.locator(".toast")).toHaveCount(0);
  await expect(row).toHaveCount(0);
  const surviving = page.getByRole("button", { name: /Keep this lunch/ });
  await expect(surviving).toBeVisible();
  await expect(surviving.or(page.getByRole("button", { name: "Enter bulk-select mode" }))).toHaveCount(2);
  await expect(page.locator(":focus").and(surviving.or(page.getByRole("button", { name: "Enter bulk-select mode" })))).toHaveCount(1);
  await expect.poll(() => writes().map(({ action, body }) => [action, body?.id])).toEqual([["deleteEntry", 1]]);
});
