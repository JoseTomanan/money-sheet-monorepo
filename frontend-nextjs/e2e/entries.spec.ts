import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-03T12:00:00"));
});

test("Entries opens a selected week from the static export", async ({
  page,
}) => {
  await page.goto("/entries/?week=2026-11-29");
  await expect(page.getByRole("heading", { name: "Entries" })).toBeVisible();
  await expect(page.getByLabel("Week", { exact: true })).toHaveValue(
    "2026-11-29",
  );
});

test("missing week defaults to the current Sunday", async ({ page }) => {
  await page.goto("/entries/");
  await expect(page.getByLabel("Week", { exact: true })).toHaveValue(
    "2026-11-29",
  );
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

test("main navigation opens Entries and browser Back returns Home", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Entries", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Entries" })).toBeVisible();
  await page.goBack();
  await expect(page.getByText("On hand")).toBeVisible();
});

test("legacy Entries bookmark opens the corresponding Sunday and preserves setup query", async ({
  page,
}) => {
  await page.goto("/?setup=1#/entries/2026-12-03");
  await expect(page.getByRole("heading", { name: "Entries" })).toBeVisible();
  await expect(page).toHaveURL(/\/entries\/\?setup=1&week=2026-11-29$/);
  await expect(page.getByLabel("Week", { exact: true })).toHaveValue(
    "2026-11-29",
  );
});

test("week changes normalize and participate in browser history", async ({
  page,
}) => {
  await page.goto("/entries/?week=2026-12-03&view=compact");
  await expect(page.getByLabel("Week", { exact: true })).toHaveValue(
    "2026-11-29",
  );
  await page.getByLabel("Week", { exact: true }).fill("2026-12-10");
  await expect(page.getByLabel("Week", { exact: true })).toHaveValue(
    "2026-12-06",
  );
  await expect(page).toHaveURL(/week=2026-12-06.*view=compact/);
  await page.goBack();
  await expect(page.getByLabel("Week", { exact: true })).toHaveValue(
    "2026-11-29",
  );
  await page.goForward();
  await expect(page.getByLabel("Week", { exact: true })).toHaveValue(
    "2026-12-06",
  );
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

test("direction filters constrain the selected week", async ({ page }) => {
  await page.goto("/entries/?week=2026-11-29");
  await expect(
    page.locator("[data-entry-row]").filter({ hasText: "bon app" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Incoming", exact: true }).click();
  await expect(
    page.locator("[data-entry-row]").filter({ hasText: "bon app" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "All", exact: true }).first().click();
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
  await page.getByRole("button", { name: "Current week" }).click();
  await expect(page.getByLabel("Week", { exact: true })).toHaveValue(
    "2026-11-29",
  );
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
  await page.goto("/entries/?week=2000-01-02");
  await expect(
    page.locator(".entries-view").getByRole("button", { name: /add entry/i }),
  ).toBeVisible();
});

test("navigation marks Entries as current", async ({ page }) => {
  await page.goto("/entries/");
  await expect(page.getByRole("link", { name: "Entries", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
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
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(page.getByLabel("Week", { exact: true })).toHaveValue(
    "2026-11-22",
  );
  await page.getByRole("button", { name: "Next week" }).click();
  await expect(page.getByLabel("Week", { exact: true })).toHaveValue(
    "2026-11-29",
  );
});

test("bulk selection supports keyboard select all and Escape", async ({
  page,
}) => {
  await page.goto("/entries/?week=2026-11-29");
  await page.getByRole("button", { name: "Enter bulk-select mode" }).click();
  await page.keyboard.press("Control+a");
  await expect(
    page.getByRole("button", { name: "Delete", exact: true }),
  ).toBeEnabled();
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
  await expect(page.getByLabel("Week", { exact: true })).toHaveValue(
    "2026-11-29",
  );
});

test("browser Back to Home does not add a week parameter", async ({ page }) => {
  await page.goto("/?view=compact");
  await page.getByRole("link", { name: "Entries", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Entries" })).toBeVisible();
  await page.goBack();
  await expect(page.getByText("On hand")).toBeVisible();
  await expect(page).toHaveURL(/\/\?view=compact$/);
});

test("invalid week falls back to the current week and normalizes the URL", async ({
  page,
}) => {
  await page.goto("/entries/?week=2026-02-30&view=compact");
  await expect(page.getByLabel("Week", { exact: true })).toHaveValue(
    "2026-11-29",
  );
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
  await expect(page.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
});

test("category All resets the filter and counts span weeks for the selected direction", async ({ page }) => {
  await page.goto("/entries/?week=2026-11-29");
  const categories = page.getByRole("group", { name: "Category" });
  const all = categories.getByRole("button", { name: /^All\b/ });
  const food = categories.getByRole("button", { name: /^Food\b/i });
  await expect(all).toContainText(/\d+/);
  await expect(food).toContainText(/\d+/);
  const count = await food.innerText();
  await food.click();
  await expect(page.locator("[data-entry-row]").filter({ hasText: "safe travels" })).toHaveCount(0);
  await all.click();
  await expect(page.locator("[data-entry-row]").filter({ hasText: "safe travels" })).toBeVisible();
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(food).toHaveText(count);
  await page.getByRole("button", { name: "Incoming", exact: true }).click();
  await expect(all).toContainText(/\d+/);
  await expect(all).toHaveAttribute("aria-pressed", "true");
});
