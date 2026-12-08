import { expect, test } from "@playwright/test";

test.use({ timezoneId: "Asia/Manila" });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-03T12:00:00+08:00"));
  await page.goto("/entries/?week=2026-11-29");
  await page.getByRole("button", { name: "Add entry", exact: true }).click();
});

const blurCases = [
  ["=10+5", "15.00"],
  ["=100-SUM(30,20,15)", "35.00"],
  ["=5-10", "-5.00"],
  ["50.00", "50.00"],
  ["100-50", "50.00"],
] as const;

for (const [raw, result] of blurCases) {
  test(`Amount resolves ${raw} to ${result} on blur`, async ({ page }) => {
    const draft = page.getByRole("dialog", { name: "Add entry" });
    const amount = draft.getByLabel("Amount", { exact: true });
    await draft.getByRole("button", { name: "FOOD", exact: true }).click();
    await draft.getByRole("button", { name: "Dining", exact: true }).click();
    await amount.fill(raw);
    await expect(draft.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
    await amount.blur();
    await expect(amount).toHaveValue(result);
    await expect(draft.getByText("Invalid formula", { exact: true })).toHaveCount(0);
    if (raw === "=10+5") {
      await draft.getByLabel("Description").fill("Blurred formula");
      await draft.getByRole("button", { name: "Save", exact: true }).click();
      await expect(draft).toBeHidden();
      await expect(page.getByRole("button", { name: /Blurred formula/ })).toContainText("₱15.00");
    }
  });
}

for (const [raw, result] of [["100-30", "70.00"], ["=SUM(10,5)", "15.00"]]) {
  test(`keyboard submits ${raw} without blurring Amount`, async ({ page }) => {
    const draft = page.getByRole("dialog", { name: "Add entry" });
    await draft.getByLabel("Description").fill("Unblurred expression");
    await draft.getByRole("button", { name: "FOOD", exact: true }).click();
    await draft.getByRole("button", { name: "Dining", exact: true }).click();
    const amount = draft.getByLabel("Amount", { exact: true });
    await amount.fill(raw);
    await expect(amount).toBeFocused();
    await page.keyboard.press("Control+Enter");
    await expect(draft).toBeHidden();
    await expect(page.getByRole("button", { name: /Unblurred expression/ })).toContainText(`₱${result}`);
  });
}

for (const direction of ["Incoming", "Outgoing"] as const) {
  test(`${direction} accepts zero and negative Amount`, async ({ page }) => {
    const draft = page.getByRole("dialog", { name: "Add entry" });
    await draft.getByRole("button", { name: direction, exact: true }).click();
    await draft.getByRole("button", { name: "FOOD", exact: true }).click();
    if (direction === "Outgoing") await draft.getByRole("button", { name: "Dining", exact: true }).click();
    const amount = draft.getByLabel("Amount", { exact: true });
    const save = draft.getByRole("button", { name: "Save", exact: true });
    await amount.fill("0");
    await amount.blur();
    await expect(save).toBeEnabled();
    await expect(draft.getByText("Invalid formula", { exact: true })).toHaveCount(0);
    await amount.fill("-5");
    await amount.blur();
    await expect(amount).toHaveValue("-5.00");
    await expect(save).toBeEnabled();
    await expect(draft.getByText("Invalid formula", { exact: true })).toHaveCount(0);
  });
}

test("an invalid formula preserves the raw Amount and disables Save until corrected", async ({ page }) => {
  const draft = page.getByRole("dialog", { name: "Add entry" });
  await draft.getByRole("button", { name: "FOOD", exact: true }).click();
  await draft.getByRole("button", { name: "Dining", exact: true }).click();
  const amount = draft.getByLabel("Amount", { exact: true });
  await amount.fill("=10+abc");
  await amount.blur();
  await expect(amount).toHaveValue("=10+abc");
  const error = draft.getByText("Invalid formula", { exact: true });
  const save = draft.getByRole("button", { name: "Save", exact: true });
  await expect(error).toBeVisible();
  await expect(save).toBeDisabled();
  await amount.fill("50");
  await amount.blur();
  await expect(error).toHaveCount(0);
  await expect(save).toBeEnabled();
});
