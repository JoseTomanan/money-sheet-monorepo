import { test, expect } from "@playwright/test";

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
  await page.getByRole("link", { name: /Deeper stats/ }).click();
  await expect(
    page.getByRole("heading", { name: "Deeper stats" }),
  ).toBeVisible();
  await expect(page.getByText("Net over the window")).toBeVisible();
  await page.getByRole("radio", { name: "3 months" }).check();
  await expect(page.getByRole("radio", { name: "3 months" })).toBeChecked();
  await expect(page.getByText("Where it went")).toBeVisible();
});

test("Summary navigation, history and legacy bookmarks use native paths", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Summary", exact: true }).click();
  await expect(page).toHaveURL(/\/summary\/$/);
  await page.getByRole("link", { name: /Deeper stats/ }).click();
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
      await page.getByRole("link", { name: /Deeper stats/ }).click();
      await expect(page.getByText("Where it went")).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
    });
  }
