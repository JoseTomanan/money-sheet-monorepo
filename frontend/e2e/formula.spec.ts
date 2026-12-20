import { expect, test } from "@playwright/test";

test.use({ timezoneId: "Asia/Manila" });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-03T12:00:00+08:00"));
  await page.goto("/entries/?week=2026-11-29");
  await page.getByRole("button", { name: "Add entry", exact: true }).click();
});

const blurCases = [
  ["=10+5", "15"],
  ["=100-SUM(30,20,15)", "35"],
  ["=-(1+2)/2", "-2"],
  ["50.00", null],
  ["120+35", "155"],
] as const;

for (const [raw, result] of blurCases) {
  test(`Amount preserves ${raw} on blur`, async ({ page }) => {
    const draft = page.getByRole("dialog", { name: "Add entry" });
    const amount = draft.getByLabel("Amount", { exact: true });
    await draft.getByRole("button", { name: "FOOD", exact: true }).click();
    await draft.getByRole("button", { name: "Dining", exact: true }).click();
    await amount.fill(raw);
    await expect(draft.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
    await amount.blur();
    await expect(amount).toHaveValue(raw);
    if (result !== null) await expect(draft.getByText(`= ${result}`, { exact: true })).toBeVisible();
    if (raw === "=10+5") {
      await draft.getByLabel("Description").fill("Blurred formula");
      await draft.getByRole("button", { name: "Save", exact: true }).click();
      await expect(draft).toBeHidden();
      const saved = page.getByRole("button", { name: /Blurred formula/ });
      await expect(saved).toContainText("₱15.00");
      await saved.click();
      const edit = page.getByRole("dialog", { name: "Edit entry" });
      await expect(edit.getByLabel("Amount", { exact: true })).toHaveValue(raw);
      await edit.getByLabel("Description").fill("Edited formula");
      await edit.getByRole("button", { name: "Save", exact: true }).click();
      await page.getByRole("button", { name: /Edited formula/ }).click();
      const editAmount = edit.getByLabel("Amount", { exact: true });
      await expect(editAmount).toHaveValue(raw);
      await editAmount.fill("17.25");
      await editAmount.press("Control+Enter");
      const replaced = page.getByRole("button", { name: /Edited formula/ });
      await expect(replaced).toContainText("₱17.25");
      await replaced.click();
      await expect(editAmount).toHaveValue("17.25");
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
    await expect(amount).toHaveValue("-5");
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
  const error = draft.getByText(/^Enter a finite number or arithmetic/);
  const save = draft.getByRole("button", { name: "Save", exact: true });
  await expect(error).toBeVisible();
  await expect(save).toBeDisabled();
  await amount.fill("50");
  await amount.blur();
  await expect(error).toHaveCount(0);
  await expect(save).toBeEnabled();
});

test("a final split leg can unlink and restore the original leg in Edit", async ({ page }) => {
  const draft = page.getByRole("dialog", { name: "Add entry" });
  await draft.getByLabel("Description").fill("Split with remainder");
  await draft.getByRole("group", { name: "Tag", exact: true }).getByRole("button", { name: "FOOD" }).click();
  await draft.getByLabel("Amount", { exact: true }).fill("10.25");
  await draft.getByRole("button", { name: "Add split" }).click();
  await draft.getByRole("group", { name: "Split tag 2" }).getByRole("button", { name: "TRANSIT" }).click();
  await draft.getByRole("button", { name: "Remainder" }).click();
  const total = draft.getByLabel("Transaction total");
  await total.fill("50");
  await expect(draft.getByText("= 40", { exact: true })).toBeVisible();
  await total.press("Control+Enter");
  await expect(draft).toBeHidden();

  const row = page.locator("[data-entry-row]").filter({ hasText: "₱40.00" });
  await row.click();
  const edit = page.getByRole("dialog", { name: "Edit entry" });
  const link = edit.getByRole("checkbox", { name: /FOOD/ });
  await expect(edit.getByLabel("Transaction total")).toHaveValue("50");
  await expect(link).toBeChecked();
  await link.uncheck();
  await edit.getByRole("button", { name: "Save", exact: true }).click();
  const unlinked = page.locator("[data-entry-row]").filter({ hasText: "^^" }).filter({ hasText: "₱50.00" });
  await unlinked.click();
  await expect(link).not.toBeChecked();
  await link.check();
  await edit.getByRole("button", { name: "Save", exact: true }).click();
  await expect(row).toBeVisible();
});

test.describe("mobile Amount symbols", () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });

  test("keeps symbols reachable when the keyboard opens before viewport metrics update", async ({ page }) => {
    const draft = page.getByRole("dialog", { name: "Add entry" });
    const amount = draft.getByLabel("Amount", { exact: true });
    const strip = draft.getByRole("group", { name: "Amount symbols" });
    await amount.tap();
    await expect(amount).toBeFocused();
    await expect(strip).toBeVisible();
    const amountBox = (await amount.boundingBox())!;
    const stripBox = (await strip.boundingBox())!;
    expect(stripBox.y + stripBox.height).toBeLessThanOrEqual(amountBox.y);
    await strip.getByRole("button", { name: "Minus", exact: true }).tap();
    await expect(amount).toHaveValue("-");
    await expect(amount).toBeFocused();
    await amount.blur();
    await expect(strip).toBeHidden();
  });

  test("inserts at the selection and follows a simulated keyboard resize across split legs", async ({ page }) => {
    const draft = page.getByRole("dialog", { name: "Add entry" });
    const first = draft.getByLabel("Amount", { exact: true });
    const strip = draft.getByRole("group", { name: "Amount symbols" });
    const resize = (keyboardHeight: number, offsetTop = 0) => page.evaluate(({ height, offsetTop }) => {
      const viewport = window.visualViewport!;
      Object.defineProperty(viewport, "height", { configurable: true, value: window.innerHeight - height });
      Object.defineProperty(viewport, "offsetTop", { configurable: true, value: offsetTop });
      viewport.dispatchEvent(new Event("resize"));
    }, { height: keyboardHeight, offsetTop });
    await expect(strip).toBeHidden();
    await first.fill("12035");
    await resize(310);
    await expect(strip).toBeVisible();
    await expect(draft).toHaveCSS("bottom", "310px");
    await first.evaluate((input: HTMLInputElement) => input.setSelectionRange(3, 3));
    await strip.getByRole("button", { name: "Plus", exact: true }).tap();
    await expect(first).toHaveValue("120+35");
    await expect(first).toBeFocused();
    expect(await first.evaluate((input: HTMLInputElement) => input.selectionStart)).toBe(4);
    await first.evaluate((input: HTMLInputElement) => input.setSelectionRange(3, 4));
    await strip.getByRole("button", { name: "Minus", exact: true }).tap();
    await expect(first).toHaveValue("120-35");
    await draft.getByRole("button", { name: "Add split" }).click();
    const second = draft.getByLabel("Split amount 2");
    await expect(second).toBeFocused();
    await resize(270, 45);
    await expect(draft).toHaveCSS("bottom", "225px");
    await strip.getByRole("button", { name: "SUM", exact: true }).tap();
    await expect(second).toHaveValue("=SUM(");
    await expect(second).toBeFocused();
    await expect(first).toHaveValue("120-35");
    await resize(0);
    await expect(strip).toBeHidden();
    await second.tap();
    await expect(strip).toBeVisible();
    await second.evaluate((input: HTMLInputElement) => input.setSelectionRange(input.value.length, input.value.length));
    await strip.getByRole("button", { name: "Close parenthesis", exact: true }).tap();
    await expect(second).toHaveValue("=SUM()");
  });
});
