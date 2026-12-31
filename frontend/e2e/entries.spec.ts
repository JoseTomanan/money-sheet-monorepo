import { test, expect } from "@playwright/test";
import { interceptGas, seedConnection } from "./gas-fixture";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-03T12:00:00"));
});

test("Entries opens a selected week from the static export", async ({
  page,
}) => {
  await page.goto("/entries/?week=2026-11-29");
  await expect(page.getByRole("heading", { name: "Entries" })).toBeVisible();
  await expect(page.locator("[data-week-trigger]")).toContainText("Nov 29");
  await expect(page).toHaveURL(/week=2026-11-29/);
});

test("missing week defaults to the current Sunday", async ({ page }) => {
  await page.goto("/entries/");
  await expect(page.locator("[data-week-trigger]")).toContainText("Nov 29");
  await expect(page).toHaveURL(/week=2026-11-29/);
});

test("the selected week shows its fixture entries in sheet order", async ({
  page,
}) => {
  await page.goto("/entries/?week=2026-11-29");
  const rows = page.locator("[data-entry-row]");
  await expect(rows.filter({ hasText: "bon app" })).toBeVisible();
  await expect(rows.filter({ hasText: "safe travels" })).toBeVisible();
  const descriptions = await rows.allTextContents();
  expect(descriptions.findIndex((s) => s.includes("bon app"))).toBeLessThan(
    descriptions.findIndex((s) => s.includes("safe travels")),
  );
});

for (const width of [1024, 1280, 1440]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`desktop Entries shows populated and empty Mock Mode weeks at ${width}px in ${colorScheme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 850 });
      await page.emulateMedia({ colorScheme });
      await page.goto("/entries/?week=2026-11-29");
      const nav = page.getByRole("navigation", { name: "Main navigation" });
      const add = page.getByRole("button", { name: "Add entry", exact: true });
      const list = page.getByRole("region", { name: "Weekly Entries" });
      const lunch = list.getByRole("button", { name: /bon app/ });
      const date = lunch.locator(".entry-date");
      const stripe = lunch.locator(".entry-stripe");
      await expect(lunch).toBeVisible();
      await expect(date).toHaveText("Dec 3");
      expect((await date.boundingBox())!.x).toBeLessThan((await stripe.boundingBox())!.x);
      const filters = page.getByRole("group", { name: "Ledger filters" });
      const week = filters.getByRole("button", { name: /Choose week/ });
      await expect(filters.getByRole("combobox", { name: "Direction" })).toBeVisible();
      await expect(filters.getByRole("group", { name: "Category" })).toBeVisible();
      expect((await nav.boundingBox())!.x + (await nav.boundingBox())!.width).toBeLessThan((await list.boundingBox())!.x);
      await expect(lunch.locator(".entry-amount")).toBeInViewport({ ratio: 1 });
      await expect(add).toBeInViewport({ ratio: 1 });
      await add.press("Enter");
      await expect(page.getByRole("dialog", { name: "Add entry" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(add).toBeFocused();

      await week.press("Enter");
      await page.getByRole("button", { name: "More week options" }).click();
      await page.getByLabel("Week", { exact: true }).fill("2026-01-04");
      await page.keyboard.press("Escape");
      await expect(list).toContainText("No Entries this week.");
      await expect(add).toBeInViewport({ ratio: 1 });
      await page.goBack();
      await expect(lunch).toBeVisible();
      await page.goForward();
      await expect(list).toContainText("No Entries this week.");
    });
  }
}

test("desktop Edit restores the filtered entry row and scroll position", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 540 });
  await seedConnection(page);
  await interceptGas(page, async ({ action, route }) => {
    if (action === "getCategories") {
      await route.fulfill({ json: { categories: { FOOD: ["Dining"] } } });
      return true;
    }
    if (action !== "getEntries") return;
    await route.fulfill({ json: { entries: Array.from({ length: 40 }, (_, index) => ({
      id: index + 1, row: index + 2, date: "2026-12-01", direction: "O", tag: "Dining",
      mainCategory: "FOOD", description: `Lunch ${index + 1}`, amount: index + 1,
    })) } });
    return true;
  });
  await page.goto("/entries/?week=2026-11-29");
  const direction = page.getByRole("combobox", { name: "Direction" });
  const food = page.getByRole("group", { name: "Category" }).getByRole("button", { name: /^Food/ });
  await direction.selectOption("O");
  await food.click();
  const row = page.getByRole("region", { name: "Weekly Entries" }).getByRole("button", { name: /Lunch 30/ });
  await row.scrollIntoViewIfNeeded();
  const scrollArea = page.locator(".app:has(.entries-view)");
  const offset = await scrollArea.evaluate((element) => element.scrollTop);
  expect(offset).toBeGreaterThan(200);
  await expect(page.getByRole("button", { name: "Add entry", exact: true })).toBeInViewport();
  await row.press("Enter");
  await expect(page.getByRole("dialog", { name: "Edit entry" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(row).toBeFocused();
  await expect(page).toHaveURL(/week=2026-11-29$/);
  await expect(direction).toHaveValue("O");
  await expect(food).toHaveAttribute("aria-pressed", "true");
  expect(await scrollArea.evaluate((element) => element.scrollTop)).toBe(offset);
});

test("main navigation opens Entries and browser Back returns Home", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Entries", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Entries" })).toBeVisible();
  await expect(page).toHaveURL(/\/entries\/?\?week=2026-11-29$/);
  await page.goBack();
  await expect(page).toHaveURL("/");
  await expect(page.getByText("On hand")).toBeVisible();
});

for (const width of [390, 1280]) {
  test(`Entries keeps its layout when loading finishes at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: width === 390 ? "dark" : "light" });
    await seedConnection(page);
    const entriesResponse = Promise.withResolvers<void>();
    await interceptGas(page, async ({ action, route }) => {
      if (action === "getCategories") {
        await route.fulfill({ json: { categories: { FOOD: [] } } });
        return true;
      }
      if (action !== "getEntries") return;
      await entriesResponse.promise;
      await route.fulfill({ json: { entries: [{
        id: 1, row: 2, date: "2026-12-01", direction: "O", tag: "FOOD",
        mainCategory: "FOOD", description: "Lunch", amount: 10,
      }] } });
      return true;
    });

    try {
      await page.goto("/entries/?week=2026-11-29");
      const loading = page.locator(".loading-entries").and(page.getByRole("status", { name: "Loading your money sheet" }));
      await expect(loading).toBeVisible();
      await expect(loading.getByRole("button")).toHaveCount(0);
      await expect(loading.locator(".entry").first()).toBeVisible();
      const desktop = width >= 1024;
      const measure = async () => {
        const [topbar, heading, categories, list] = await Promise.all(
          [".topbar", ".entries-heading", ".entries-categories", desktop ? ".entries-list" : ".entry"].map(
            (region) => page.locator(region).first().boundingBox({ timeout: 2000 }),
          ),
        );
        // Desktop loading rows and the populated list can have different heights.
        return {
          topbar, heading, categoryTop: categories?.y,
          list: desktop && list ? { x: list.x, y: list.y, width: list.width } : list,
        };
      };
      const before = await measure();

      entriesResponse.resolve();
      await expect(page.getByRole("heading", { name: "Entries" })).toBeVisible();
      await expect(page.getByRole("button", { name: /Choose week/ })).toBeVisible();
      await expect(page.getByRole("group", { name: "Category" }).getByRole("button", { name: /Food/ })).toBeVisible();
      await expect(page.getByText("Lunch", { exact: true })).toBeVisible();
      await expect(loading).toHaveCount(0);
      expect(await measure()).toEqual(before);
    } finally {
      entriesResponse.resolve();
    }
  });
}

test("legacy Entries bookmark opens the corresponding Sunday and preserves setup query", async ({
  page,
}) => {
  await page.goto("/?setup=1#/entries/2026-12-03");
  await expect(page.getByRole("heading", { name: "Entries" })).toBeVisible();
  await expect(page).toHaveURL(/\/entries\/\?setup=1&week=2026-11-29$/);
  await expect(page.locator("[data-week-trigger]")).toContainText("Nov 29");
  await expect(page).toHaveURL(/week=2026-11-29/);
});

test("week changes normalize and participate in browser history", async ({
  page,
}) => {
  await page.goto("/entries/?week=2026-12-03&view=compact");
  await expect(page.locator("[data-week-trigger]")).toContainText("Nov 29");
  await expect(page).toHaveURL(/week=2026-11-29/);
  await page.getByRole("button", { name: /Choose week/ }).click();
  await page.getByRole("button", { name: "More week options" }).click();
  await page.getByLabel("Week", { exact: true }).fill("2026-12-10");
  await expect(page.getByLabel("Week", { exact: true })).toHaveValue(
    "2026-12-06",
  );
  await expect(page).toHaveURL(/week=2026-12-06.*view=compact/);
  await page.goBack();
  await expect(page.locator("[data-week-trigger]")).toContainText("Nov 29");
  await expect(page).toHaveURL(/week=2026-11-29/);
  await page.goForward();
  await expect(page.locator("[data-week-trigger]")).toContainText("Dec 6");
  await expect(page).toHaveURL(/week=2026-12-06/);
});

test("arrow keys traverse Entries rows", async ({ page }) => {
  await page.goto("/entries/?week=2026-11-29");
  const rows = page.locator("[data-entry-row]");
  await expect(rows.first()).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(rows.first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(rows.nth(1)).toBeFocused();
});

for (const width of [390, 1280]) {
  test(`Entries reveals the next batch and moves focus at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await seedConnection(page);
    await interceptGas(page, async ({ action, route }) => {
      if (action !== "getEntries") return;
      await route.fulfill({ json: {
        entries: Array.from({ length: 205 }, (_, index) => ({
          id: index + 1, row: index + 2, date: "2026-12-01", direction: "O", tag: "FOOD",
          mainCategory: "FOOD", description: `Page fixture ${index + 1}`, amount: 5,
        })),
      } });
      return true;
    });
    await page.goto("/entries/?week=2026-11-29");
    const rows = page.locator("[data-entry-row]");
    await expect(rows).toHaveCount(100);

    await rows.last().focus();
    await page.keyboard.press("ArrowDown");
    await expect(rows).toHaveCount(200);
    await expect(rows.nth(100)).toBeFocused();

    await page.getByRole("button", { name: "Show more entries" }).click();
    await expect(rows).toHaveCount(205);
    await expect(rows.nth(200)).toBeFocused();
  });
}

test("direction filters constrain the selected week", async ({ page }) => {
  await page.goto("/entries/?week=2026-11-29");
  await expect(
    page.locator("[data-entry-row]").filter({ hasText: "bon app" }),
  ).toBeVisible();
  const direction = page.getByRole("combobox", { name: "Direction" });
  await expect(direction).toHaveValue("all");
  await direction.selectOption("I");
  await expect(
    page.locator("[data-entry-row]").filter({ hasText: "bon app" }),
  ).toHaveCount(0);
  await direction.selectOption("O");
  await expect(
    page.locator("[data-entry-row]").filter({ hasText: "bon app" }),
  ).toBeVisible();
  await direction.selectOption("all");
  await expect(
    page.locator("[data-entry-row]").filter({ hasText: "bon app" }),
  ).toBeVisible();
});

test("bulk selection can select and clear eligible rows", async ({ page }) => {
  await page.goto("/entries/?week=2026-11-29");
  await page.getByRole("button", { name: "Enter bulk-select mode" }).click();
  await page.getByRole("button", { name: "Select all" }).click();
  await expect(page.getByText(/\d+ selected/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Delete", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page.getByText("0 selected")).toBeVisible();
});

test("category filters constrain entries and toggle off", async ({ page }) => {
  await page.goto("/entries/?week=2026-11-29");
  await page.getByRole("button", { name: /Food/ }).click();
  await expect(
    page.locator("[data-entry-row]").filter({ hasText: "bon app" }),
  ).toBeVisible();
  await expect(
    page.locator("[data-entry-row]").filter({ hasText: "safe travels" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: /Food/ }).click();
  await expect(
    page.locator("[data-entry-row]").filter({ hasText: "safe travels" }),
  ).toBeVisible();
});

test("current week control returns to this Sunday", async ({ page }) => {
  await page.goto("/entries/?week=2026-11-01");
  await page.getByRole("button", { name: /Choose week/ }).click();
  await page.locator('[data-week-key="2026-11-29"]').click();
  await expect(page.locator("[data-week-trigger]")).toContainText("Nov 29");
  await expect(page).toHaveURL(/week=2026-11-29/);
  await expect(page).toHaveURL(/week=2026-11-29/);
});

test("entries are grouped by date", async ({ page }) => {
  await page.goto("/entries/?week=2026-11-29");
  const groups = page.locator("[data-date-group]");
  await expect(groups.first()).toBeVisible();
  const dates = await groups.evaluateAll((nodes) =>
    nodes.map((n) => n.getAttribute("data-date-group")),
  );
  expect(new Set(dates).size).toBe(dates.length);
});

test("empty week offers Add Entry", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto("/entries/?week=2000-01-02");
  await expect(
    page.locator(".entries-view").getByRole("button", { name: /add entry/i }),
  ).toBeVisible();
});

test("navigation marks Entries as current", async ({ page }) => {
  await page.goto("/entries/");
  await expect(
    page.getByRole("link", { name: "Entries", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "Home" })).not.toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("Entries offers redistribution", async ({ page }) => {
  await page.goto("/entries/");
  await expect(
    page.getByRole("button", { name: "Redistribute" }),
  ).toBeVisible();
});

test("week arrows move by seven days", async ({ page }) => {
  await page.goto("/entries/?week=2026-11-29");
  await page.getByRole("button", { name: /Choose week/ }).click();
  await page.getByRole("button", { name: "More week options" }).click();
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(page.getByLabel("Week", { exact: true })).toHaveValue("2026-11-22");
  await page.getByRole("button", { name: "Next week" }).click();
  await expect(page.locator("[data-week-trigger]")).toContainText("Nov 29");
  await expect(page).toHaveURL(/week=2026-11-29/);
});

test("bulk selection supports keyboard select all and Escape", async ({
  page,
}) => {
  await page.goto("/entries/?week=2026-11-29");
  await page.getByRole("button", { name: "Enter bulk-select mode" }).click();
  await page.keyboard.press("Control+a");
  const deleteAction = page.getByRole("button", { name: "Delete", exact: true });
  const confirmation = page.getByRole("alertdialog", { name: "Delete entries" });
  await expect(deleteAction).toBeEnabled();
  await page.keyboard.press("Delete");
  await expect(confirmation.getByRole("button", { name: "Cancel" })).toBeFocused();
  await expect(confirmation).toHaveCSS("border-width", "0px");
  await expect(confirmation).toHaveCSS("animation-name", "none");
  await page.keyboard.press("Escape");
  await expect(deleteAction).toBeFocused();

  await deleteAction.click();
  await expect(confirmation).toHaveCSS("animation-name", "modal-dialog-in");
  await page.keyboard.press("Escape");
  expect(await confirmation.evaluateAll((dialogs) =>
    dialogs.every((dialog) => getComputedStyle(dialog).animationName === "none"),
  )).toBe(true);
  await expect(deleteAction).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Enter bulk-select mode" }),
  ).toBeFocused();
});

for (const width of [390, 1280]) {
  test(`Entries remains usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/entries/?week=2026-11-29");
    await expect(page.locator("[data-entry-row]").first()).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "Enter bulk-select mode" }).click();
    await expect(
      page.getByRole("button", { name: "Select all" }),
    ).toBeVisible();
  });
}

test("week picker lists current and available weeks", async ({ page }) => {
  await page.goto("/entries/?week=2026-11-01");
  await page.getByRole("button", { name: /Choose week/ }).click();
  await expect(page.getByText("This week", { exact: true })).toBeVisible();
  await page.locator('[data-week-key="2026-11-29"]').click();
  await expect(page.locator("[data-week-trigger]")).toContainText("Nov 29");
  await expect(page).toHaveURL(/week=2026-11-29/);
});

test("browser Back to Home does not add a week parameter", async ({ page }) => {
  await page.goto("/?view=compact");
  await page.getByRole("link", { name: "Entries", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Entries" })).toBeVisible();
  await expect(page).toHaveURL(/\/entries\//);
  await page.goBack();
  await expect(page.getByText("On hand")).toBeVisible();
  await expect(page).toHaveURL(/\/\?view=compact$/);
});

test("invalid week falls back to the current week and normalizes the URL", async ({
  page,
}) => {
  await page.goto("/entries/?week=2026-02-30&view=compact");
  await expect(page.locator("[data-week-trigger]")).toContainText("Nov 29");
  await expect(page).toHaveURL(/week=2026-11-29/);
  await expect(page).toHaveURL(/week=2026-11-29&view=compact$/);
});

test("week picker restores focus after selection", async ({ page }) => {
  await page.goto("/entries/?week=2026-11-01");
  const trigger = page.getByRole("button", { name: /Choose week/ });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await page.locator('[data-week-key="2026-11-01"]').click();
  await expect(trigger).toBeFocused();
});

test("keyboard opening focuses a week and Escape returns focus to the trigger", async ({ page }) => {
  await page.goto("/entries/?week=2026-11-29");
  const trigger = page.getByRole("button", { name: /Choose week/ });
  const currentWeek = page.locator('[data-week-key="2026-11-29"]');
  await trigger.press("Enter");
  await expect(currentWeek).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(currentWeek).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("opening Week Picker scrolls the selected historical week into view", async ({ page }) => {
  await page.goto("/entries/?week=2026-01-04");
  const trigger = page.getByRole("button", { name: /Choose week/ });
  const selectedWeek = page.locator('[data-week-key="2026-01-04"]');

  await trigger.press("Enter");
  await expect(selectedWeek).toBeFocused();
  await expect(selectedWeek).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

test("Week Picker reveals advanced controls immediately with pointer and keyboard", async ({ page }) => {
  await page.goto("/entries/?week=2026-11-29");
  const trigger = page.getByRole("button", { name: /Choose week/ });
  const picker = page.getByRole("dialog", { name: "Available weeks" });
  const more = picker.getByRole("button", { name: "More week options" });
  const advanced = picker.locator("#entries-other-weeks");

  await trigger.click();
  await expect(picker).toHaveCSS("transition-duration", "0s");
  await more.click();
  await expect(advanced).toHaveCSS("opacity", "1");
  await expect(advanced).toHaveCSS("transition-duration", "0s");
  await more.click();
  await expect(advanced).toHaveCount(0);

  await more.press("Enter");
  await expect(advanced).toHaveCSS("transition-duration", "0s");
  await expect(more).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test.describe("touch Week Picker", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("keeps touch controls usable in a short landscape viewport", async ({ page }) => {
    await page.setViewportSize({ width: 568, height: 320 });
    await page.goto("/entries/?week=2026-01-04");
    const trigger = page.getByRole("button", { name: /Choose week/ });
    const picker = page.getByRole("dialog", { name: "Available weeks" });
    const more = picker.getByRole("button", { name: "More week options" });
    const selectedWeek = picker.locator('[data-week-key="2026-01-04"]');

    await trigger.tap();
    await expect(picker).toBeInViewport({ ratio: 1 });
    await expect(selectedWeek).toBeInViewport({ ratio: 1 });
    await expect(selectedWeek).toHaveCSS("min-height", "44px");
    await page.keyboard.press("Tab");
    await expect(more).toBeFocused();
    await expect(more).toBeInViewport({ ratio: 1 });
    await expect(more).toHaveCSS("height", "44px");
    await more.tap();
    const previous = picker.getByRole("button", { name: "Previous week" });
    await expect(previous).toHaveCSS("min-width", "44px");
    await previous.tap();
    await expect(page).toHaveURL(/week=2025-12-28$/);
  });

  test("dismisses outside and keeps advanced week navigation in browser history", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/entries/?week=2026-11-29");
    const trigger = page.getByRole("button", { name: /Choose week/ });
    const more = page.getByRole("button", { name: "More week options" });
    await trigger.tap();
    await expect(more).toBeVisible();
    await page.touchscreen.tap(4, 400);
    await expect(more).toBeHidden();

    await trigger.tap();
    await more.tap();
    await expect(page.locator("#entries-other-weeks")).toHaveCSS("transition-duration", "0s");
    await page.getByLabel("Week", { exact: true }).fill("2026-11-18");
    await expect(page).toHaveURL(/week=2026-11-15$/);
    await page.getByRole("button", { name: "Next week" }).tap();
    await expect(page).toHaveURL(/week=2026-11-22$/);
    await page.goBack();
    await expect(page).toHaveURL(/week=2026-11-15$/);
    await page.goForward();
    await expect(page).toHaveURL(/week=2026-11-22$/);
  });
});

test("Cancel returns focus to the Select trigger", async ({ page }) => {
  await page.goto("/entries/?week=2026-11-29");
  const select = page.getByRole("button", { name: "Enter bulk-select mode" });
  await select.click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(select).toBeFocused();
});

test("keyboard entry into bulk selection focuses Cancel", async ({ page }) => {
  await page.goto("/entries/?week=2026-11-29");
  await page.getByRole("button", { name: "Enter bulk-select mode" }).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "Cancel", exact: true }),
  ).toBeFocused();
});

test("category All resets the filter and counts span weeks for the selected direction", async ({
  page,
}) => {
  await page.goto("/entries/?week=2026-11-29");
  const categories = page.getByRole("group", { name: "Category" });
  const all = categories.getByRole("button", { name: /^All\b/ });
  const food = categories.getByRole("button", { name: /^Food\b/i });
  await expect(all).toContainText(/\d+/);
  await expect(food).toContainText(/\d+/);
  const count = await food.innerText();
  await food.click();
  await expect(
    page.locator("[data-entry-row]").filter({ hasText: "safe travels" }),
  ).toHaveCount(0);
  await all.click();
  await expect(
    page.locator("[data-entry-row]").filter({ hasText: "safe travels" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Choose week/ }).click();
  await page.getByRole("button", { name: "More week options" }).click();
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(food).toHaveText(count);
  await page.keyboard.press("Escape");
  await food.click();
  await page.getByRole("combobox", { name: "Direction" }).selectOption("I");
  await expect(all).toContainText(/\d+/);
  await expect(all).toHaveAttribute("aria-pressed", "true");
});

for (const width of [390, 1280]) {
  test(`selection controls and filters stay usable at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 500 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light" });
    await interceptGas(page, async ({ action, route }) => {
      if (action === "getCategories") {
        await route.fulfill({ json: { categories: { FOOD: [] } } });
        return true;
      }
      if (action !== "getEntries") return;
      await route.fulfill({
        json: {
          entries: Array.from({ length: 30 }, (_, i) => ({
            id: i + 1,
            date: "2026-12-01",
            tag: "FOOD",
            mainCategory: "FOOD",
            description: `Sample ${i + 1}`,
            direction: "O",
            amount: 5,
          })),
        },
      });
      return true;
    });
    await seedConnection(page);
    await page.goto("/entries/?week=2026-11-29");
    const week = page.getByRole("button", { name: /Choose week/ });
    const direction = page.getByRole("combobox", { name: "Direction" });
    await expect(week).toBeInViewport({ ratio: 1 });
    await expect(direction).toBeInViewport({ ratio: 1 });
    const weekBox = (await week.boundingBox())!;
    const directionBox = (await direction.boundingBox())!;
    expect(directionBox.x).toBeGreaterThan(weekBox.x + weekBox.width);
    expect(directionBox.y).toBe(weekBox.y);
    await page.getByRole("button", { name: "Enter bulk-select mode" }).click();
    const row = page.getByRole("checkbox").first();
    await row.click();
    await expect(row).toHaveAttribute("aria-checked", "true");
    await expect(row.locator(".bulk-checkbox svg")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Add entry", exact: true }),
    ).toHaveCount(0);
    const list = page.locator(".app:has(.entries-view)");
    await list.evaluate((element) => element.scrollTo(0, 400));
    await expect
      .poll(() => list.evaluate((element) => element.scrollTop))
      .toBeGreaterThan(200);
    const categories = page.getByRole("group", { name: "Category" });
    const cancel = page.getByRole("button", { name: "Cancel", exact: true });
    if (width === 390) {
      await expect(categories).not.toBeInViewport();
      await expect(cancel).toBeInViewport();
    } else {
      await expect(categories).toBeInViewport();
      await expect(cancel).not.toBeInViewport();
    }
    const deleteAction = page.getByRole("button", { name: "Delete", exact: true });
    await expect(deleteAction).toBeInViewport();
    await deleteAction.click();
    const confirmation = page.getByRole("alertdialog", { name: "Delete entries" });
    const cancelDelete = confirmation.getByRole("button", { name: "Cancel" });
    await expect(cancelDelete).toBeFocused();
    await expect(cancelDelete).toBeInViewport({ ratio: 1 });
    await expect(confirmation.getByRole("button", { name: "Delete", exact: true })).toBeInViewport({ ratio: 1 });
    await cancelDelete.click();
    await expect(deleteAction).toBeFocused();
    await cancel.click();
    await expect(
      page.getByRole("button", { name: "Add entry", exact: true }),
    ).toBeVisible();
    await direction.scrollIntoViewIfNeeded();
    await expect(direction).toBeInViewport();
  });
}

test("confirmed bulk Delete sends only the selected eligible Entry", async ({
  page,
}) => {
  const requests = await interceptGas(page, async ({ action, route }) => {
    if (action !== "getEntries") return;
    await route.fulfill({
      json: {
        entries: [
          {
            id: 11,
            date: "2026-12-01",
            tag: "FOOD",
            mainCategory: "FOOD",
            description: "Selected eligible",
            direction: "O",
            amount: 10,
          },
          {
            id: 12,
            date: "2026-12-01",
            tag: "FOOD",
            mainCategory: "FOOD",
            description: "Unselected eligible",
            direction: "O",
            amount: 20,
          },
        ],
      },
    });
    return true;
  });
  await seedConnection(page);
  await page.goto("/entries/?week=2026-11-29");
  await page.getByRole("button", { name: "Enter bulk-select mode" }).click();
  await page.locator('[data-entry-row="11"]').click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete entries" });
  await expect(dialog).toContainText("Delete 1 entry?");
  await expect(dialog).toContainText("permanently removed");
  await expect
    .poll(() => requests.filter((r) => r.action === "deleteEntry").length)
    .toBe(0);
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect
    .poll(() => requests.filter((r) => r.action === "deleteEntry").length)
    .toBe(1);
  expect(requests.find((r) => r.action === "deleteEntry")?.body).toMatchObject({
    id: 11,
  });
});

test("bulk confirmation cancellation retains the selection without a delete and restores focus", async ({ page }) => {
  const requests = await interceptGas(page, async ({ action, route }) => {
    if (action !== "getEntries") return;
    await route.fulfill({ json: { entries: [{ id: 11, row: 2, date: "2026-12-01", tag: "FOOD", mainCategory: "FOOD", description: "Selected", direction: "O", amount: 10 }] } });
    return true;
  });
  await seedConnection(page);
  await page.goto("/entries/?week=2026-11-29");
  await page.getByRole("button", { name: "Enter bulk-select mode" }).click();
  await page.getByRole("checkbox").first().click();
  const deleteAction = page.getByRole("button", { name: "Delete", exact: true });
  await deleteAction.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("alertdialog", { name: "Delete entries" });
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  const confirm = dialog.getByRole("button", { name: "Delete", exact: true });
  await expect(dialog).toHaveAccessibleDescription(
    "This action cannot be undone. The selected entry will be permanently removed.",
  );
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(confirm).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(cancel).toBeFocused();
  await page.locator('[data-slot="alert-dialog-overlay"]').click({ position: { x: 8, y: 8 } });
  await expect(dialog).toBeVisible();
  await cancel.click();
  await expect(deleteAction).toBeFocused();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(1);

  await page.keyboard.press("Enter");
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(deleteAction).toBeFocused();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(1);
  expect(requests.filter((request) => request.action === "deleteEntry")).toHaveLength(0);
});

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test(`week options open and close without animation with ${reducedMotion} motion`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/entries/?week=2026-11-29");
    const trigger = page.getByRole("button", { name: /Choose week/ });
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    const options = page.locator(".week-options");
    await expect(options.getByRole("button").first()).toBeVisible();
    await expect(options).toHaveCSS("animation-name", "none");
    expect(await options.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0);
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(options.getByRole("button")).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
}

test("Entries keeps the last row clear and restores the scroll after browser Back", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await interceptGas(page, async ({ action, route }) => {
    if (action !== "getEntries") return;
    await route.fulfill({
      json: {
        entries: Array.from({ length: 30 }, (_, index) => ({
          id: index + 1,
          row: index + 2,
          date: "2026-12-01",
          tag: "FOOD",
          mainCategory: "FOOD",
          description: `Scroll fixture ${index + 1}`,
          direction: "O",
          amount: 5,
        })),
      },
    });
    return true;
  });
  await seedConnection(page);
  await page.goto("/entries/?week=2026-11-29");
  const lastRow = page.locator("[data-entry-row]").last();
  const scrollArea = page.locator(".app:has(.entries-view)");
  await expect(lastRow).toBeVisible();
  const offset = await scrollArea.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    return element.scrollTop;
  });
  expect(offset).toBeGreaterThan(200);
  const dock = page.getByRole("navigation", { name: "Main navigation" });
  const rowRect = (await lastRow.boundingBox())!;
  expect(rowRect.y + rowRect.height).toBeLessThan((await dock.boundingBox())!.y);
  await dock.getByRole("link", { name: "Home" }).click();
  await expect(page.getByText("On hand")).toBeVisible();
  await page.goBack();
  await expect(lastRow).toBeVisible();
  await expect.poll(() => scrollArea.evaluate((element) => element.scrollTop)).toBe(offset);
});
