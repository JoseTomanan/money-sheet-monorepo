import { expect, test } from "@playwright/test";
import { interceptGas, seedConnection } from "./gas-fixture";

test.use({ timezoneId: "Asia/Manila" });

test("Add Entry explains and focuses Date before Tag", async ({ page }) => {
  const requests = await interceptGas(page, async ({ action, route }) => {
    if (action !== "getCategories") return;
    await route.fulfill({ json: { categories: { FOOD: ["Dining"] } } });
    return true;
  });
  await seedConnection(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Add entry", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add entry" });
  const save = dialog.getByRole("button", { name: "Save", exact: true });
  const date = dialog.getByLabel("Date");
  const description = dialog.getByLabel("Description");
  const food = dialog.getByRole("group", { name: "Tag", exact: true })
    .getByRole("button", { name: "FOOD", exact: true });

  await date.fill("");
  await description.fill("Keep this draft");
  await expect(save).toBeDisabled();
  await expect(save).toHaveAccessibleDescription("Choose a date.");
  await description.press("Control+Enter");
  await expect(dialog.getByRole("alert")).toHaveText("Choose a date.");
  await expect(date).toBeFocused();

  await date.fill("2026-12-03");
  await expect(date).toBeFocused();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await expect(save).toHaveAccessibleDescription("Pick a tag");
  await date.press("Meta+Enter");
  await expect(dialog.getByRole("alert")).toHaveText("Pick a tag");
  await expect(food).toBeFocused();
  await expect(food).toHaveAttribute("aria-pressed", "false");
  await expect(description).toHaveValue("Keep this draft");
  expect(requests.filter(({ body }) => body)).toHaveLength(0);
});

test("Split Entry focuses the first problem in the current leg order", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  const requests = await interceptGas(page, async ({ action, route }) => {
    if (action !== "getCategories") return;
    await route.fulfill({ json: { categories: { FOOD: ["Dining"], TRANSIT: ["Fuel"] } } });
    return true;
  });
  await seedConnection(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Add entry", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add entry" });
  const save = dialog.getByRole("button", { name: "Save", exact: true });
  const firstTag = dialog.getByRole("group", { name: "Tag", exact: true })
    .getByRole("button", { name: "FOOD", exact: true });
  const description = dialog.getByLabel("Description");
  await dialog.getByLabel("Amount", { exact: true }).fill("10");
  await dialog.getByRole("button", { name: "Add split" }).click();
  await dialog.getByRole("group", { name: "Split tag 2" })
    .getByRole("button", { name: "TRANSIT", exact: true }).click();
  const secondAmount = dialog.getByLabel("Split amount 2");
  await secondAmount.fill("5/0");
  await description.focus();
  await expect(description).toBeFocused();

  await expect(save).toHaveAccessibleDescription("Pick a tag");
  await page.keyboard.press("Control+Enter");
  await expect(dialog.getByRole("alert")).toHaveText("Pick a tag");
  await expect(firstTag).toBeFocused();
  await expect(firstTag).toHaveAttribute("aria-pressed", "false");
  await firstTag.press("Enter");
  await expect(firstTag).toBeFocused();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await expect(save).toHaveAccessibleDescription(/^Enter a finite number or arithmetic/);

  await page.keyboard.press("Control+Enter");
  await expect(dialog.getByRole("alert")).toHaveText(/^Enter a finite number or arithmetic/);
  await expect(secondAmount).toBeFocused();
  await expect(secondAmount).toBeInViewport({ ratio: 1 });

  await dialog.getByRole("button", { name: "Remove split 1", exact: true }).click();
  const remainingAmount = dialog.getByLabel("Amount", { exact: true });
  await expect(remainingAmount).toHaveValue("5/0");
  await description.press("Control+Enter");
  await expect(dialog.getByRole("alert")).toHaveText(/^Enter a finite number or arithmetic/);
  await expect(remainingAmount).toBeFocused();

  await dialog.getByRole("button", { name: "Incoming", exact: true }).click();
  await expect(remainingAmount).toHaveValue("");
  await expect(save).toHaveAccessibleDescription("Pick a tag");
  await description.press("Control+Enter");
  await expect(firstTag).toBeFocused();
  expect(requests.filter(({ body }) => body)).toHaveLength(0);
});

test("Redistribution explains and focuses each problem in order", async ({ page }) => {
  const requests = await interceptGas(page, async ({ action, body, route }) => {
    if (action === "getCategories") {
      await route.fulfill({ json: { categories: { FOOD: [], TRANSIT: [] } } });
    } else if (action === "addEntries") {
      const entries = (body!.entries as Record<string, unknown>[]).map((leg, index) => ({
        ...leg, id: index + 1, row: index + 3, mainCategory: leg.tag,
      }));
      await route.fulfill({ json: { ok: true, entries } });
    } else {
      return;
    }
    return true;
  });
  await seedConnection(page);
  await page.goto("/entries/");
  await page.getByRole("button", { name: "Redistribute", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Redistribute Funds" });
  const redistribute = dialog.getByRole("button", { name: "Redistribute", exact: true });
  const amount = dialog.getByLabel("Amount to move");
  const source = dialog.getByRole("group", { name: "From (source)" });
  const target = dialog.getByRole("group", { name: "To (target)" });
  const foodFrom = source.getByRole("button", { name: "FOOD", exact: true });
  const foodTo = target.getByRole("button", { name: "FOOD", exact: true });
  const transitTo = target.getByRole("button", { name: "TRANSIT", exact: true });
  const feedback = dialog.getByRole("alert");
  const writes = () => requests.filter(({ body }) => body);

  await amount.fill("0.001+0.001");
  await expect(redistribute).toBeDisabled();
  await expect(redistribute).toHaveAccessibleDescription("Choose a source Category.");
  await page.keyboard.press("Control+Enter");
  await expect(feedback).toHaveText("Choose a source Category.");
  await expect(foodFrom).toBeFocused();
  await expect(foodFrom).toHaveAttribute("aria-pressed", "false");

  await foodFrom.press("Enter");
  await expect(foodFrom).toBeFocused();
  await expect(feedback).toHaveCount(0);
  await expect(redistribute).toHaveAccessibleDescription("Choose a target Category.");
  await page.keyboard.press("Meta+Enter");
  await expect(feedback).toHaveText("Choose a target Category.");
  await expect(foodTo).toBeFocused();
  await expect(foodTo).toHaveAttribute("aria-pressed", "false");

  await foodTo.press("Enter");
  await expect(redistribute).toHaveAccessibleDescription("Choose different Categories.");
  await page.keyboard.press("Control+Enter");
  await expect(feedback).toHaveText("Choose different Categories.");
  await expect(transitTo).toBeFocused();
  await expect(foodTo).toHaveAttribute("aria-pressed", "true");
  await expect(transitTo).toHaveAttribute("aria-pressed", "false");

  await transitTo.press("Enter");
  await expect(redistribute).toHaveAccessibleDescription("Amount must be positive");
  await page.keyboard.press("Control+Enter");
  await expect(feedback).toHaveText("Amount must be positive");
  await expect(amount).toBeFocused();
  expect(writes()).toHaveLength(0);

  await amount.fill("100-30");
  await expect(feedback).toHaveCount(0);
  await expect(amount).toBeFocused();
  await expect(redistribute).toBeEnabled();
  await page.keyboard.press("Control+Enter");
  await expect(dialog).toBeHidden();
  await expect.poll(() => writes().length).toBe(1);
  expect(writes()[0].body).toMatchObject({
    action: "addEntries",
    entries: [
      { tag: "FOOD", direction: "I", amount: -70 },
      { tag: "TRANSIT", direction: "I", amount: 70 },
    ],
  });
});

test("Edit Entry focuses Date and then offers a valid Tag for an orphaned Entry", async ({ page }) => {
  const requests = await interceptGas(page, async ({ action, route }) => {
    if (action === "getEntries") {
      await route.fulfill({ json: { entries: [{
        id: 1, row: 3, date: "2026-12-03", direction: "O", tag: "Retired",
        mainCategory: "FOOD", amount: -10, description: "Orphaned Tag",
      }] } });
    } else if (action === "getCategories") {
      await route.fulfill({ json: { categories: { FOOD: ["Dining"] } } });
    } else {
      return;
    }
    return true;
  });
  await seedConnection(page);
  await page.goto("/entries/?week=2026-11-29");
  await page.getByRole("button", { name: /Orphaned Tag/ }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Edit entry" });
  const save = dialog.getByRole("button", { name: "Save", exact: true });
  const date = dialog.getByLabel("Date");
  const description = dialog.getByLabel("Description");
  const food = dialog.getByRole("group", { name: "Tag", exact: true })
    .getByRole("button", { name: "FOOD", exact: true });

  await date.fill("");
  await expect(save).toHaveAccessibleDescription("Choose a date.");
  await description.press("Control+Enter");
  await expect(dialog.getByRole("alert")).toHaveText("Choose a date.");
  await expect(date).toBeFocused();
  await date.fill("2026-12-03");
  await expect(save).toHaveAccessibleDescription("Tag must be a Subcategory or Category");

  await description.press("Control+Enter");
  await expect(dialog.getByRole("alert")).toHaveText("Tag must be a Subcategory or Category");
  await expect(food).toBeFocused();
  await expect(food).toHaveAttribute("aria-pressed", "false");
  await food.press("Enter");
  await expect(save).toBeEnabled();
  await expect(dialog.getByLabel("Amount", { exact: true })).toHaveValue("-10");
  expect(requests.filter(({ body }) => body)).toHaveLength(0);

});
