import { expect, test, type Locator } from "@playwright/test";

async function expectDockedAmount(amount: Locator, strip: Locator, bottom: number, top = 0) {
  await expect.poll(async () => {
    const box = await strip.boundingBox();
    return box && Math.round(box.y + box.height);
  }).toBe(bottom);
  await expect(amount).toBeInViewport({ ratio: 1 });
  const field = (await amount.boundingBox())!;
  const keys = (await strip.boundingBox())!;
  expect(field.y).toBeGreaterThanOrEqual(top);
  expect(field.y + field.height).toBeLessThanOrEqual(keys.y);
}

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

test("desktop hides Remainder for new splits and keeps an active mobile total reversible", async ({ page }) => {
  const draft = page.getByRole("dialog", { name: "Add entry" });
  const remainder = draft.getByRole("button", { name: "Remainder" });
  await draft.getByLabel("Amount", { exact: true }).fill("10");
  await draft.getByRole("button", { name: "Add split" }).click();
  const second = draft.getByLabel("Split amount 2");
  await expect(second).toBeFocused();
  await expect(remainder).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await remainder.click();
  await draft.getByLabel("Transaction total").fill("50");
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(draft).toHaveClass(/modal-dialog/);
  await remainder.click();
  await expect(second).toHaveValue("40");
  await expect(remainder).toHaveCount(0);
});

test("a final split leg can unlink and restore the original leg in Edit", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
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

  const row = page.getByRole("button", { name: /\^\^ ₱40\.00$/ });
  await page.setViewportSize({ width: 1280, height: 800 });
  await row.click();
  const edit = page.getByRole("dialog", { name: "Edit entry" });
  const link = edit.getByRole("checkbox", { name: /FOOD/ });
  await expect(edit.getByLabel("Transaction total")).toHaveValue("50");
  await expect(link).toBeChecked();
  await edit.getByLabel("Transaction total").fill("50+1");
  await expect(edit.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await edit.getByLabel("Transaction total").fill("50");
  await link.uncheck();
  const remainder = edit.getByRole("button", { name: "Remainder" });
  await remainder.click();
  await expect(edit.getByLabel("Amount", { exact: true })).toHaveValue("50");
  await remainder.click();
  await expect(link).not.toBeChecked();
  await edit.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: /\^\^ ₱50\.00$/ }).click();
  await expect(link).not.toBeChecked();
  await link.check();
  await edit.getByRole("button", { name: "Save", exact: true }).click();
  await expect(row).toBeVisible();
});

test.describe("mobile Amount symbols", () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });

  const allKeys = ["+", "−", "×", "÷", "(", ")", "=", ".", ",", "SUM"];
  const totalKeys = ["+", "−", "."];

  test("scrolls one row of touch targets to SUM without inserting on swipe", async ({ page }) => {
    const draft = page.getByRole("dialog", { name: "Add entry" });
    const strip = draft.getByRole("group", { name: "Amount symbols" });
    const amount = draft.getByLabel("Amount", { exact: true });
    await amount.fill("100-");
    await page.setViewportSize({ width: 390, height: 534 });
    const buttons = strip.getByRole("button");
    await expect(buttons).toHaveText(allKeys);
    // Wait for the opening motion before sending raw touch coordinates.
    await buttons.first().tap({ trial: true });
    const boxes = await buttons.evaluateAll((keys) => keys.map((key) => key.getBoundingClientRect().toJSON()));
    for (const box of boxes) {
      expect(box.y).toBe(boxes[0].y);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    expect(boxes.some(({ left, right }) => left < 390 && right > 390)).toBe(true);

    const touch = await page.context().newCDPSession(page);
    const y = boxes[5].y + 22;
    const swipe = (type: "touchStart" | "touchMove" | "touchEnd", x: number) =>
      touch.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    await swipe("touchStart", boxes[5].x + 22);
    // Dispatch a continuous drag across frames so Chrome can latch the scroll.
    for (const x of [228, 180, 132, 84, 30]) {
      await swipe("touchMove", x);
      await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    }
    await swipe("touchEnd", 30);
    const sum = strip.getByRole("button", { name: "SUM" });
    await expect(sum).toBeInViewport({ ratio: 1 });
    await expect(amount).toHaveValue("100-");
    await expect(amount).toBeFocused();
    await sum.tap();
    await expect(amount).toHaveValue("100-SUM(");
    await expect(amount).toBeFocused();
    expect(await amount.evaluate((input: HTMLInputElement) => input.selectionStart)).toBe(8);
    await draft.getByRole("button", { name: "Add split" }).tap();
    await expect.poll(() => strip.evaluate((row) => row.scrollLeft)).toBe(0);
    await expect(strip.getByRole("button", { name: "Plus" })).toBeInViewport({ ratio: 1 });
  });

  test("keeps Remainder beside the field and restores the draft until a valid total", async ({ page }) => {
    const draft = page.getByRole("dialog", { name: "Add entry" });
    const strip = draft.getByRole("group", { name: "Amount symbols" });
    const remainder = draft.getByRole("button", { name: "Remainder" });
    const first = draft.getByLabel("Amount", { exact: true });
    await first.fill("40");
    await page.setViewportSize({ width: 390, height: 534 });
    await expect(strip).toBeVisible();
    await expect(remainder).toHaveCount(0);
    await draft.getByRole("button", { name: "Add split" }).tap();
    const second = draft.getByLabel("Split amount 2");
    await second.fill("120+35");
    await expect(draft.getByRole("region", { name: "Leg 2" }).getByRole("button", { name: "Remainder" })).toBeVisible();
    await expect(remainder).toHaveAttribute("aria-pressed", "false");
    await remainder.tap();
    const total = draft.getByLabel("Transaction total");
    await expect(total).toBeFocused();
    await expect(total).toHaveValue("");
    await expect(remainder).toHaveAttribute("aria-pressed", "true");
    await expect(strip.getByRole("button")).toHaveText(totalKeys);
    await remainder.tap();
    await expect(second).toBeFocused();
    await expect(second).toHaveValue("120+35");
    await expect(strip.getByRole("button")).toHaveText(allKeys);
    await remainder.tap();
    await total.fill("100+5");
    await expect(draft.locator(".entry-amount-preview")).toHaveCount(0);
    await remainder.tap();
    await expect(second).toHaveValue("120+35");
    await remainder.tap();
    await total.fill("100");
    await expect(draft.getByText("= 60", { exact: true })).toBeVisible();
    await remainder.tap();
    await expect(second).toBeFocused();
    await expect(second).toHaveValue("60");
    await first.focus();
    await expect(strip.getByRole("button")).toHaveText(allKeys);
    await expect(remainder).toHaveCount(1);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(strip).toBeHidden();
    await expect(remainder).toBeVisible();
  });

  test("waits for keyboard geometry before showing the docked strip", async ({ page }) => {
    const now = new Date("2026-12-03T12:00:00+08:00");
    await page.clock.install({ time: now });
    await page.clock.pauseAt(new Date(now.getTime() + 1_000));
    const draft = page.getByRole("dialog", { name: "Add entry" });
    const amount = draft.getByLabel("Amount", { exact: true });
    const strip = draft.getByRole("group", { name: "Amount symbols" });

    await amount.tap();
    await page.clock.runFor(500);
    await expect(amount).toBeFocused();
    expect(await strip.count()).toBe(0);

    await page.setViewportSize({ width: 390, height: 534 });
    await page.clock.runFor(500);
    await expect(strip).toHaveCount(1);
    await expectDockedAmount(amount, strip, 534);
  });

  test("docks symbols when Safari includes browser controls in innerHeight", async ({ page }) => {
    const draft = page.getByRole("dialog", { name: "Add entry" });
    const amount = draft.getByLabel("Amount", { exact: true });
    const strip = draft.getByRole("group", { name: "Amount symbols" });
    await amount.tap();
    await page.evaluate(() => {
      const viewport = window.visualViewport!;
      Object.defineProperty(window, "innerHeight", { value: 944 });
      Object.defineProperties(viewport, {
        height: { value: 434 },
        offsetTop: { value: 45 },
      });
      viewport.dispatchEvent(new Event("resize"));
    });
    await expectDockedAmount(amount, strip, 479, 45);
  });

  test("keeps symbols hidden during hardware input, ordinary resize and zoom", async ({ page }) => {
    const draft = page.getByRole("dialog", { name: "Add entry" });
    const amount = draft.getByLabel("Amount", { exact: true });
    const strip = draft.getByRole("group", { name: "Amount symbols" });

    await amount.focus();
    await page.keyboard.type("25");
    await expect(amount).toHaveValue("25");
    await expect(strip).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 784 });
    await expect(strip).toHaveCount(0);
    await page.setViewportSize({ width: 500, height: 534 });
    await expect(strip).toHaveCount(0);
    await page.evaluate(() => {
      const viewport = window.visualViewport!;
      Object.defineProperties(viewport, {
        height: { value: 267 },
        scale: { value: 2 },
      });
      viewport.dispatchEvent(new Event("resize"));
    });
    await expect(strip).toHaveCount(0);
    await expect(draft).toHaveCSS("bottom", "0px");
  });

  test("docks symbols while editing a saved Entry", async ({ page }) => {
    const draft = page.getByRole("dialog", { name: "Add entry" });
    await draft.getByLabel("Description").fill("Mobile formula edit");
    await draft.getByRole("button", { name: "FOOD", exact: true }).tap();
    const draftAmount = draft.getByLabel("Amount", { exact: true });
    await draftAmount.fill("100");
    await draftAmount.press("Control+Enter");
    await expect(draft).toBeHidden();
    await page.getByRole("button", { name: /Mobile formula edit/ }).tap();
    const edit = page.getByRole("dialog", { name: "Edit entry" });
    const amount = edit.getByLabel("Amount", { exact: true });
    const strip = edit.getByRole("group", { name: "Amount symbols" });
    await amount.tap();
    await expect(amount).toHaveAttribute("inputmode", "decimal");
    await page.setViewportSize({ width: 390, height: 534 });
    await expectDockedAmount(amount, strip, 534);
    await amount.evaluate((input: HTMLInputElement) => input.select());
    await strip.getByRole("button", { name: "SUM", exact: true }).tap();
    await expect(amount).toHaveValue("=SUM(");
    expect(await amount.evaluate((input: HTMLInputElement) => input.selectionStart)).toBe(5);
    await expect(amount).toBeFocused();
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
    await expectDockedAmount(second, strip, 619, 45);
    await strip.getByRole("button", { name: "SUM", exact: true }).tap();
    await expect(second).toHaveValue("=SUM(");
    await expect(second).toBeFocused();
    await expect(first).toHaveValue("120-35");
    await page.setViewportSize({ width: 844, height: 390 });
    await resize(160);
    await expectDockedAmount(second, strip, 230);
    await page.setViewportSize({ width: 390, height: 844 });
    await resize(270, 45);
    await expectDockedAmount(second, strip, 619, 45);
    await resize(844);
    await expectDockedAmount(second, strip, 619, 45);
    // A single full-height sample can also arrive while the keyboard stays open.
    await resize(0);
    await expect(strip).toBeVisible({ timeout: 300 });
    await resize(270, 45);
    await expectDockedAmount(second, strip, 619, 45);
    await resize(0);
    await expect(strip).toBeHidden();
    await expect(second).toBeFocused();
    await expect(draft).toHaveCSS("bottom", "0px");
    // Reopening may only emit a viewport event on the still-focused field.
    await resize(270, 45);
    await expectDockedAmount(second, strip, 619, 45);
    await second.evaluate((input: HTMLInputElement) => input.setSelectionRange(input.value.length, input.value.length));
    await strip.getByRole("button", { name: "Close parenthesis", exact: true }).tap();
    await expect(second).toHaveValue("=SUM()");
    await second.fill("120+35");
    await draft.getByLabel("Description").focus();
    await expect(second).toHaveValue("120+35");
    await expect(draft.getByText("= 155", { exact: true })).toBeVisible();
    await expect(strip).toBeHidden();
    await expect(draft).toHaveCSS("bottom", "0px");
  });
});
