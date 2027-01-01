import { test, expect } from "@playwright/test";

const housingDarkMarker = "oklch(0.76 0.104275 255.16)";
const housingDarkInk = "oklch(0.79 0.0977574 255.16)";

test("Summary displays confirmed budgets and spending pace", async ({
  page,
}) => {
  await page.goto("/summary/");
  await expect(page.getByRole("heading", { name: "Summary" })).toBeVisible();
  await expect(page.getByText("Housing", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("img", {
      name: "Cumulative spending, This month versus Usual",
    }),
  ).toBeVisible();
});

test("Deeper stats changes rolling windows using the sheet totals", async ({
  page,
}) => {
  await page.goto("/summary/");
  await page.getByRole("link", { name: "Deeper statistics" }).click();
  await expect(
    page.getByRole("heading", { name: "Deeper stats" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Net" })).toBeVisible();
  await page.getByRole("radio", { name: "3 months" }).check();
  await expect(page.getByRole("radio", { name: "3 months" })).toBeChecked();
  await expect(page.getByRole("heading", { name: "Spending" })).toBeVisible();
});

test("Summary navigation, history and legacy bookmarks use native paths", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Summary", exact: true }).click();
  await expect(page).toHaveURL(/\/summary\/$/);
  await page.getByRole("link", { name: "Deeper statistics" }).click();
  await expect(
    page.getByRole("link", { name: "Summary", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("heading", { name: "Deeper stats" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Deeper stats" }),
  ).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Summary" })).toBeVisible();
  await page.goForward();
  await expect(
    page.getByRole("heading", { name: "Deeper stats" }),
  ).toBeVisible();
  for (const [hash, path] of [
    ["#/summary", "summary"],
    ["#/summary/statistics", "summary/statistics"],
  ]) {
    await page.goto("/?fixture=1" + hash);
    await expect(page).toHaveURL(new RegExp("/" + path + "/?\\?fixture=1$"));
  }
});

for (const width of [390, 1280])
  for (const theme of ["light", "dark"]) {
    test(`Summary charts fit ${width}px in ${theme} mode`, async ({ page }) => {
      await page.setViewportSize({ width, height: 850 });
      await page.addInitScript(
        (value) => localStorage.setItem("theme-preference", value),
        theme,
      );
      await page.goto("/summary/");
      await expect(
        page.getByRole("img", { name: /Cumulative spending/ }),
      ).toBeVisible();
      await expect(page.locator("html")).toHaveClass(
        new RegExp("theme-" + theme),
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
      await page.getByRole("link", { name: "Deeper statistics" }).click();
      await expect(page.getByRole("heading", { name: "Spending" })).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
    });
  }

test("Command Menu opens Summary through its registered command", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Commands" }).click();
  const menu = page.getByRole("dialog", { name: "Command menu" });
  await menu.getByRole("combobox", { name: "Search commands" }).fill("summary");
  await menu.getByRole("option", { name: "Summary" }).click();
  await expect(page).toHaveURL(/\/summary\/$/);
  await expect(page.getByRole("heading", { name: "Summary" })).toBeVisible();
});

test("category charts use the pinned dark palette", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("theme-preference", "dark"),
  );
  await page.goto("/summary/statistics/");
  const dot = page
    .locator(".stats-category")
    .filter({ hasText: "Housing" })
    .locator(".summary-dot");
  await expect(dot).toHaveCSS("background-color", housingDarkMarker);
});

test("system dark colors apply to charts without a saved theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/summary/statistics/");
  const housing = page.locator(".stats-category").filter({ hasText: "Housing" });
  await expect(housing.locator(".summary-dot")).toHaveCSS("background-color", housingDarkMarker);
  await expect(housing.locator(".stats-track > div")).toHaveCSS("background-color", housingDarkInk);
});

test("export serves Next navigation segments from their requested URLs", async ({
  request,
}) => {
  for (const path of [
    "/summary/__next.summary.__PAGE__.txt",
    "/summary/statistics/__next.summary.statistics.__PAGE__.txt",
    "/entries/__next.entries.__PAGE__.txt",
  ]) {
    expect((await request.get(path)).status()).toBe(200);
  }
});

test("negative Summary budgets retain the financial warning color", async ({
  page,
}) => {
  await page.goto("/summary/");
  const transit = page.locator(".summary-row").filter({ hasText: "Transit" });
  await expect(transit.locator("strong")).toHaveCSS(
    "color",
    "rgb(193, 74, 50)",
  );
});
