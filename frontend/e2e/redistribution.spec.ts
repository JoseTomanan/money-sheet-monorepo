import { test, expect } from "@playwright/test";
import { interceptGas, seedConnection } from "./gas-fixture";

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`pointer opens and closes Redistribution with ${reducedMotion} motion`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.emulateMedia({ reducedMotion });
    await page.goto("/entries/");
    const trigger = page.getByRole("button", { name: "Redistribute", exact: true });
    const dialog = page.getByRole("dialog", { name: "Redistribute Funds" });
    const transitions = await page.evaluateHandle(() => {
      const events: string[] = [];
      document.addEventListener("transitionrun", (event) => {
        if (!(event.target instanceof HTMLElement)) return;
        const surface = event.target.dataset.slot;
        if (surface !== "sheet-content" && surface !== "sheet-overlay") return;
        const phase = event.target.hasAttribute("data-sheet-closing") ? "exit" : "enter";
        events.push(`${phase} ${surface} ${event.propertyName}`);
      });
      return events;
    });
    const properties = reducedMotion === "reduce" ? ["opacity"] : ["opacity", "transform"];

    await trigger.click();
    await expect.poll(() => transitions.jsonValue()).toEqual(
      expect.arrayContaining([...properties.map((property) => `enter sheet-content ${property}`), "enter sheet-overlay opacity"]),
    );
    const bounds = (await dialog.boundingBox())!;
    expect(bounds.x + bounds.width / 2).toBeCloseTo(640, 0);
    expect(bounds.y + bounds.height / 2).toBeCloseTo(360, 0);
    await expect(dialog.locator(".sheet-handle")).toBeHidden();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    const events = await transitions.jsonValue();
    expect(events.sort()).toEqual([
      ...properties.flatMap((property) => [`enter sheet-content ${property}`, `exit sheet-content ${property}`]),
      "enter sheet-overlay opacity", "exit sheet-overlay opacity",
    ].sort());
  });
}

test("keyboard opens and dismisses Redistribution immediately", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/entries/");
  const trigger = page.getByRole("button", { name: "Redistribute", exact: true });
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Redistribute Funds" });
  expect(await dialog.evaluate((sheet) => sheet.getAnimations().length)).toBe(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("Command Menu waits for a click and hands off pointer activation to Redistribution", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/entries/");
  const launcher = page.getByRole("button", { name: "Commands" });
  await launcher.click();
  const menu = page.getByRole("dialog", { name: "Command menu" });
  const action = menu.getByRole("option", { name: "Fund Redistribution" });
  await action.hover();
  await page.mouse.down();
  await menu.getByRole("combobox").hover();
  await page.mouse.up();
  await expect(menu).toBeVisible();

  const pointerAnimation = await page.evaluateHandle(() => {
    const state = { started: false };
    document.addEventListener("transitionrun", (event) => {
      if (event.target instanceof HTMLElement &&
          event.target.dataset.slot === "sheet-content" && event.propertyName === "transform") {
        state.started = true;
      }
    });
    return state;
  });
  await action.click();
  const dialog = page.getByRole("dialog", { name: "Redistribute Funds" });
  await expect(dialog).toBeVisible();
  await expect.poll(() => pointerAnimation.jsonValue()).toEqual({ started: true });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(launcher).toBeFocused();
});

test("Entries opens redistribution and Cancel restores focus", async ({
  page,
}) => {
  await interceptGas(page, async ({ action, route }) => {
    if (action === "getCategories") {
      await route.fulfill({ json: { categories: { FOOD: [], FINANCE: [] } } });
      return true;
    }
  });
  await seedConnection(page);
  await page.goto("/entries/");
  const trigger = page.getByRole("button", {
    name: "Redistribute",
    exact: true,
  });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Redistribute Funds" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("Category arrows move focus without selecting; Enter commits", async ({
  page,
}) => {
  await interceptGas(page, async ({ action, route }) => {
    if (action === "getCategories") {
      await route.fulfill({ json: { categories: { FOOD: [], FINANCE: [] } } });
      return true;
    }
  });
  await seedConnection(page);
  await page.goto("/entries/");
  await page.getByRole("button", { name: "Redistribute", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Redistribute Funds" });
  const source = dialog.getByRole("group", { name: "From (source)" });
  const food = source.getByRole("button", { name: "FOOD" });
  const finance = source.getByRole("button", { name: "FINANCE" });
  await food.focus();
  await food.press("ArrowRight");
  await expect(finance).toBeFocused();
  await expect(finance).toHaveAttribute("aria-pressed", "false");
  await finance.press("Enter");
  await expect(finance).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Cancel" }).click();
});

test("amount blur shows the validation error and clears it after a valid expression", async ({ page }) => {
  await interceptGas(page);
  await seedConnection(page);
  await page.goto("/entries/");
  await page.getByRole("button", { name: "Redistribute", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Redistribute Funds" });
  const amount = dialog.getByLabel("Amount to move");
  await amount.fill("5*3");
  await amount.blur();
  await expect(dialog.getByText("Invalid formula")).toBeVisible();
  await amount.fill("5+3");
  await amount.blur();
  await expect(amount).toHaveValue("8.00");
  await expect(dialog.getByText("Invalid formula")).toBeHidden();
});

test("command availability follows Entries and keyboard submits a rounded ordered pair", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const requests = await interceptGas(page, async ({ action, route }) => {
    if (action === "getCategories") {
      await route.fulfill({ json: { categories: { FOOD: [], FINANCE: [] } } });
      return true;
    }
    if (action === "getMaster") {
      await route.fulfill({
        json: {
          master: { onHand: 1000, budgets: { FOOD: 400, FINANCE: 600 } },
        },
      });
      return true;
    }
    if (action === "addEntries") {
      await gate;
      await route.abort("failed");
      return true;
    }
  });
  await seedConnection(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Commands" }).click();
  await page.getByLabel("Search commands").fill("redistribution");
  await expect(
    page.getByRole("option", { name: /Fund Redistribution/ }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Entries", exact: true }).click();
  await page.getByRole("button", { name: "Commands" }).click();
  await page.getByLabel("Search commands").fill("redistribution");
  await expect(
    page.getByRole("option", { name: /Fund Redistribution/ }),
  ).toBeEnabled();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Redistribute Funds" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Commands" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Commands" }).click();
  await page.getByLabel("Search commands").fill("redistribution");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  const amount = dialog.getByLabel("Amount to move");
  await dialog
    .getByRole("group", { name: "From (source)" })
    .getByRole("button", { name: "FOOD" })
    .click();
  await dialog
    .getByRole("group", { name: "To (target)" })
    .getByRole("button", { name: "FOOD" })
    .click();
  await amount.fill("0.001+0");
  await expect(
    dialog.getByRole("button", { name: "Redistribute" }),
  ).toBeDisabled();
  await amount.fill("-5");
  await expect(
    dialog.getByRole("button", { name: "Redistribute" }),
  ).toBeDisabled();
  await dialog
    .getByRole("group", { name: "To (target)" })
    .getByRole("button", { name: "FINANCE" })
    .click();
  await expect(dialog.getByRole("group", { name: "To (target)" }).getByRole("button", { name: "FINANCE" })).toHaveAttribute("aria-pressed", "true");
  await expect(
    dialog.getByRole("button", { name: "Redistribute" }),
  ).toBeDisabled();
  await amount.fill("3.333+0");
  await amount.press("Control+Enter");
  await expect(dialog).toBeHidden();
  await expect
    .poll(() => requests.filter((r) => r.action === "addEntries").length)
    .toBe(1);
  const body = requests.find((r) => r.action === "addEntries")!.body!;
  expect(body.mutationId).toEqual(expect.any(String));
  expect(body.entries).toEqual([
    expect.objectContaining({
      tag: "FOOD",
      direction: "I",
      amount: -3.33,
      description: "[REDISTRIBUTE]",
    }),
    expect.objectContaining({
      tag: "FINANCE",
      direction: "I",
      amount: 3.33,
      description: "[REDISTRIBUTE]",
    }),
  ]);
  await page.getByRole("link", { name: "Home" }).click();
  await expect(page.locator(".hero-amount")).toContainText("1,000");
  await expect(
    page.locator(".category").filter({ hasText: "Food" }),
  ).toContainText("396.67");
  await expect(
    page.locator(".category").filter({ hasText: "Finance" }),
  ).toContainText("603.33");
  release();
});

test("refused admission preserves the complete draft", async ({ page }) => {
  const requests = await interceptGas(page, async ({ action, route }) => {
    if (action === "getCategories") {
      await route.fulfill({ json: { categories: { FOOD: [], FINANCE: [] } } });
      return true;
    }
  });
  await seedConnection(page);
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("next_ms_queue"))
        throw new DOMException("Storage full", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  await page.goto("/entries/");
  await page.getByRole("button", { name: "Redistribute", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Redistribute Funds" });
  await dialog
    .getByRole("group", { name: "From (source)" })
    .getByRole("button", { name: "FOOD" })
    .click();
  await dialog
    .getByRole("group", { name: "To (target)" })
    .getByRole("button", { name: "FINANCE" })
    .click();
  await dialog.getByLabel("Amount to move").fill("50");
  await dialog.getByRole("button", { name: "Redistribute" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(page.locator(".toast")).toHaveCount(0);
  await expect(dialog.getByLabel("Amount to move")).toHaveValue("50");
  await expect(
    dialog.getByRole("button", { name: "FOOD" }).first(),
  ).toHaveAttribute("aria-pressed", "true");
  expect(requests.filter((r) => r.action === "addEntries")).toHaveLength(0);
});

test("ambiguous delivery freezes both legs and replays identical payload", async ({
  page,
}) => {
  let attempts = 0;
  const requests = await interceptGas(page, async ({ action, body, route }) => {
    if (action === "getCategories") {
      await route.fulfill({ json: { categories: { FOOD: [], FINANCE: [] } } });
      return true;
    }
    if (action === "addEntries") {
      attempts++;
      if (attempts === 1) {
        await route.abort("failed");
        return true;
      }
      const entries = (body!.entries as Record<string, unknown>[]).map(
        (entry, i) => ({ ...entry, id: i + 1, mainCategory: entry.tag }),
      );
      await route.fulfill({ json: { ok: true, entries } });
      return true;
    }
  });
  await seedConnection(page);
  await page.goto("/entries/");
  await page.getByRole("button", { name: "Redistribute", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Redistribute Funds" });
  await dialog
    .getByRole("group", { name: "From (source)" })
    .getByRole("button", { name: "FOOD" })
    .click();
  await dialog
    .getByRole("group", { name: "To (target)" })
    .getByRole("button", { name: "FINANCE" })
    .click();
  await dialog.getByLabel("Amount to move").fill("25");
  await dialog.getByRole("button", { name: "Redistribute" }).click();
  await expect.poll(() => attempts).toBe(1);
  const rows = page
    .locator("[data-entry-row]")
    .filter({ hasText: "[REDISTRIBUTE]" });
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveAttribute("aria-disabled", "true");
  await expect(rows.nth(1)).toHaveAttribute("aria-disabled", "true");
  await page.getByRole("button", { name: "Sync status" }).click();
  await page
    .getByRole("dialog", { name: "Sync status" })
    .getByRole("button", { name: "Sync now" })
    .click();
  await expect.poll(() => attempts).toBe(2);
  const writes = requests.filter((r) => r.action === "addEntries");
  expect(writes[1].body).toEqual(writes[0].body);
  expect(writes[0].body!.mutationId).toEqual(expect.any(String));
});

test.describe("touch", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  test("selects Categories and cancels at phone width", async ({ page }) => {
    await interceptGas(page, async ({ action, route }) => {
      if (action === "getCategories") {
        await route.fulfill({
          json: { categories: { FOOD: [], FINANCE: [] } },
        });
        return true;
      }
    });
    await seedConnection(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/entries/");
    const trigger = page.getByRole("button", {
      name: "Redistribute",
      exact: true,
    });
    await trigger.tap();
    const dialog = page.getByRole("dialog", { name: "Redistribute Funds" });
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate(
      (sheet) => Math.round(sheet.getBoundingClientRect().bottom) === innerHeight,
    )).toBe(true);
    await dialog
      .getByRole("group", { name: "From (source)" })
      .getByRole("button", { name: "FOOD" })
      .tap();
    await dialog
      .getByRole("group", { name: "To (target)" })
      .getByRole("button", { name: "FINANCE" })
      .tap();
    await dialog.getByLabel("Amount to move").fill("25");
    await expect(
      dialog.getByRole("button", { name: "Redistribute" }),
    ).toBeEnabled();
    await dialog.getByRole("button", { name: "Cancel" }).tap();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});

test('explains incomplete redistribution selections', async ({ page }) => {
  await interceptGas(page);
  await seedConnection(page);
  await page.goto('/entries/');
  await page.getByRole('button', { name: 'Redistribute', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Redistribute Funds' });
  await expect(dialog.getByRole('button', { name: 'Redistribute', exact: true })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Redistribute', exact: true })).toHaveAccessibleDescription('Choose a source Category.');
});
