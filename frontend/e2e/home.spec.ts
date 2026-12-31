import { test, expect } from "@playwright/test";

for (const scheme of ["light", "dark"] as const) {
  test(`Home uses a matching balance card in ${scheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/");
    const hero = page.locator(".hero").filter({ hasText: "On hand" });
    await expect(hero).toBeVisible();
    await expect(hero).toHaveCSS("background-image", "none");
    await expect(hero).toHaveCSS("border-width", "0px");
    await expect(hero).toHaveCSS("box-shadow", /rgba?\(/);
    await expect(hero).toHaveCSS("background-color", scheme === "dark" ? "rgb(28, 28, 28)" : "rgb(255, 255, 255)");
    await expect(hero).toHaveCSS("color", scheme === "dark" ? "rgb(242, 242, 242)" : "rgb(24, 24, 27)");
    const balance = hero.locator(".hero-amount > span");
    await balance.evaluate((element) => element.classList.add("home-money-negative"));
    await expect(balance).toHaveCSS(
      "color",
      scheme === "dark" ? "rgba(233, 158, 147, 0.9)" : "rgb(193, 74, 50)",
    );
  });
}

for (const width of [390, 1280]) {
  test(`Home shows one category column and recent entries at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.clock.setFixedTime(new Date("2026-12-03T12:00:00"));
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Recent entries" })).toBeVisible();
    await expect(page.locator(".latest-card .entry")).toHaveCount(width < 1024 ? 2 : 4);
    const categories = page.locator(".category-list .category");
    await expect(categories).toHaveCount(7);
    const rows = await categories.evaluateAll((items) =>
      items.map((item) => item.getBoundingClientRect().toJSON()),
    );
    for (const [index, row] of rows.entries()) {
      expect(row.left).toBe(rows[0].left);
      expect(row.right).toBeLessThanOrEqual(width);
      if (index > 0) expect(row.top).toBeGreaterThanOrEqual(rows[index - 1].bottom);
    }
  });
}

test("static Home loads shared Mock fixtures without GAS and preserves Svelte data", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.addInitScript(() => {
    localStorage.setItem(
      "ms_connection",
      '{"gasUrl":"https://example.invalid/exec","apiSecret":"fixture"}',
    );
    localStorage.setItem("ms_queue", '[{"fixture":true}]');
  });
  await page.goto("/");
  await expect(page.getByText("On hand")).toBeVisible();
  await expect(page.getByText("THIS IS MOCK DATA — bon appétit")).toBeVisible();
  await expect(
    page.getByText("THIS IS MOCK DATA — safe travels"),
  ).toBeVisible();
  await expect(page.getByText("₱120.00")).toBeVisible();
  await expect(page.getByText("₱55.00")).toBeVisible();
  await expect(page.getByRole("link", { name: "Home" })).toHaveAttribute(
    "href",
    "/",
  );
  expect(
    requests.every((url) => new URL(url).origin === new URL(page.url()).origin),
  ).toBeTruthy();
  expect(
    await page.evaluate(() => [
      localStorage.getItem("ms_connection"),
      localStorage.getItem("ms_queue"),
    ]),
  ).toEqual([
    '{"gasUrl":"https://example.invalid/exec","apiSecret":"fixture"}',
    '[{"fixture":true}]',
  ]);
});

test("Home hash is replaced while unrelated query survives", async ({
  page,
}) => {
  await page.goto("/?view=compact#/home");
  await expect(page).toHaveURL(/\?view=compact$/);
  expect(await page.evaluate(() => history.length)).toBe(2);
});

test("settings supports keyboard dismissal, focus restoration, and persistent themes", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Settings" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await page.getByLabel("Light", { exact: true }).check();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/theme-light/);
  await trigger.click();
  await page.getByLabel("System", { exact: true }).check();
  await page.keyboard.press("Escape");
  await expect(page.locator("html")).not.toHaveClass(/theme-light|theme-dark/);
  expect(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).colorScheme,
    ),
  ).toBe("dark");
  await trigger.click();
  await page.getByLabel("Dark", { exact: true }).check();
  await page.locator(".overlay:visible").click({ position: { x: 5, y: 5 } });
  await expect(trigger).toBeFocused();
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/theme-dark/);
});

test("month heading follows the browser clock instead of the export clock", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2030-04-15T12:00:00"));
  await page.goto("/");
  await expect(page.getByText("April 2030")).toBeVisible();
});

test("the desktop sidebar stays in place across Home and Summary", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const home = nav.getByRole("link", { name: "Home", exact: true });
  const summary = nav.getByRole("link", { name: "Summary" });
  await expect(home).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("On hand")).toBeVisible();
  const before = (await nav.boundingBox())!;
  const homeIcon = home.locator("svg");
  const iconPosition = await homeIcon.boundingBox();
  expect(before.x + before.width).toBeLessThan((await page.getByRole("main").boundingBox())!.x);
  await summary.click();
  await expect(page.getByRole("heading", { name: "Summary", exact: true })).toBeVisible();
  await expect(summary).toHaveAttribute("aria-current", "page");
  expect(await homeIcon.boundingBox()).toEqual(iconPosition);
  await page.mouse.move(500, 200);
  await expect(nav).toHaveCSS("width", `${before.width}px`);
  expect(await nav.boundingBox()).toEqual(before);
});

for (const width of [390, 1280])
  for (const theme of ["light", "dark"]) {
    test(`Home remains readable at ${width}px in ${theme} mode`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 850 });
      await page.addInitScript(
        (value) => localStorage.setItem("theme-preference", value),
        theme,
      );
      await page.goto("/");
      await expect(page.getByText("On hand")).toBeVisible();
      await expect(page.getByText("By category")).toBeVisible();
      await expect(
        page.getByText("THIS IS MOCK DATA — bon appétit"),
      ).toBeVisible();
      await expect(page.locator("html")).toHaveClass(
        new RegExp("theme-" + theme),
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
    });
  }
