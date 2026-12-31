import { expect, test, type Page } from "@playwright/test";
import { interceptGas, seedConnection } from "./gas-fixture";

test.use({ timezoneId: "Asia/Manila" });

const routes = [
  { path: "/", heading: "Overview" },
  { path: "/entries/?week=2026-11-29", heading: "Entries" },
  { path: "/summary/", heading: "Summary" },
];

async function measureLayout(page: Page, selectors: string[]) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return Promise.all(selectors.map(async (selector) => {
    const box = await page.locator(selector).first().boundingBox({ timeout: 3000 });
    expect(box, selector).not.toBeNull();
    const { x, y, width, height } = box!;
    return [x, y, width, height].map((value) => Math.round(value * 16) / 16);
  }));
}

async function holdDashboardReads(page: Page) {
  await page.clock.setFixedTime(new Date("2026-12-03T12:00:00+08:00"));
  await seedConnection(page);
  const entries = Promise.withResolvers<void>();
  const stats = Promise.withResolvers<void>();
  await interceptGas(page, async ({ action, route }) => {
    if (action === "getEntries") {
      await entries.promise;
      await route.fulfill({ json: { entries: [
        { id: 1, row: 2, date: "2026-12-01", direction: "O", tag: "FOOD",
          mainCategory: "FOOD", description: "Lunch", amount: 10 },
        { id: 2, row: 3, date: "2026-12-02", direction: "I", tag: "FOOD",
          mainCategory: "FOOD", description: "Reimbursement", amount: 80 },
      ] } });
      return true;
    }
    if (action === "getStats") {
      await stats.promise;
      await route.fulfill({ json: { stats: {
        categoryMonthChange: [],
        spendingPace: [{ day: 1, cumulativeThisMonth: 10, cumulativeUsual: 5 }],
        windowTotals: [{ window: "30d", incoming: 80, outgoing: 10, net: 70 }],
        windowCategorySpend: [{ window: "30d", category: "FOOD", outgoing: 10 }],
      } } });
      return true;
    }
  });
  return { entries, stats };
}

for (const [width, bannerHeight] of [[390, 44], [1440, 32]]) {
  test(`Mock Mode reserves the banner and keeps the shell in place at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const scripts = Promise.withResolvers<void>();
    await page.route("**/_next/static/chunks/*.js", async (route) => {
      await scripts.promise;
      await route.continue();
    });
    const header = page.locator(".topbar");
    const navigation = page.getByRole("navigation", { name: "Main navigation" });
    let initialNavigation;
    try {
      await page.goto("/", { waitUntil: "commit" });
      await expect(page.locator(".app")).toHaveCSS("margin-top", `${bannerHeight}px`);
      await expect(page.getByRole("button", { name: "Exit Mock Mode" })).toHaveCount(0);
      expect((await header.boundingBox())?.y).toBe(bannerHeight);
      if (width >= 1024) {
        await expect(navigation).toBeVisible();
        initialNavigation = await navigation.boundingBox();
      }
    } finally {
      scripts.resolve();
    }
    await expect(page.getByRole("button", { name: "Exit Mock Mode" })).toBeVisible();
    expect((await header.boundingBox())?.y).toBe(bannerHeight);
    if (width >= 1024) {
      await expect(page.getByRole("button", { name: "Add entry", exact: true })).toBeEnabled();
      expect(await navigation.boundingBox()).toEqual(initialNavigation);
    }
  });
}

for (const width of [390, 1280]) {
  test.describe(`dashboard layout at ${width}px`, () => {
    test.use({ viewport: { width, height: 850 }, colorScheme: width === 390 ? "dark" : "light" });

    test("Home keeps the balance, latest rows, and category layout", async ({ page }) => {
      const { entries, stats } = await holdDashboardReads(page);
      try {
        await page.goto("/entries/");
        await page.getByRole("link", { name: "Home", exact: true }).click();
        const loading = page.getByRole("status", { name: "Loading your money sheet" });
        await expect(loading).toBeVisible();
        await expect(loading.getByRole("link")).toHaveCount(0);
        const regions = [
          ".topbar", ".home .page-heading", ".home .hero", ".home .hero-amount",
          ".home .section-heading", ".home .latest-card", ".home .latest-card .entry:first-child",
          ".home .latest-card .entry:nth-child(2)",
          ".home .categories .section-heading", ".home .category-list", ".home .category",
          ".home .category:last-child", ".home .category-amount",
        ];
        const before = await measureLayout(page, regions);
        entries.resolve();
        await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
        await expect(loading).toHaveCount(0);
        expect(await measureLayout(page, regions)).toEqual(before);
      } finally {
        entries.resolve();
        stats.resolve();
      }
    });

    test("Summary keeps its rows and chart through both loading stages", async ({ page }) => {
      const { entries, stats } = await holdDashboardReads(page);
      try {
        await page.goto("/");
        await page.getByRole("link", { name: "Summary", exact: true }).click();
        const loading = page.getByRole("status", { name: "Loading your money sheet" });
        await expect(loading).toBeVisible();
        await expect(loading.getByRole("link")).toHaveCount(0);
        const heading = [".topbar", ".summary-heading"];
        const regions = [
          ".summary-list", ".summary-row", ".summary-row:last-child",
          ".summary-section-heading", ".pace-card", ".pace-legend",
        ];
        const beforeHeading = await measureLayout(page, heading);
        const before = await measureLayout(page, regions);

        entries.resolve();
        await expect(page.getByRole("status", { name: "Loading statistics" })).toBeVisible();
        await expect(loading).toHaveCount(0);
        expect(await measureLayout(page, heading)).toEqual(beforeHeading);
        const status = page.locator(".stats-status");
        await expect(status).toHaveCount(0);
        expect(await measureLayout(page, regions)).toEqual(before);

        stats.resolve();
        await expect(page.getByRole("img", { name: /Cumulative spending/ })).toBeVisible();
        await expect(status).toHaveCount(0);
        expect(await measureLayout(page, heading)).toEqual(beforeHeading);
        expect(await measureLayout(page, regions)).toEqual(before);
      } finally {
        entries.resolve();
        stats.resolve();
      }
    });
  });

  test(`Statistics keeps card positions while loading and switching to an empty window at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const { entries, stats } = await holdDashboardReads(page);
    try {
      entries.resolve();
      await page.goto("/summary/statistics/");
      await expect(page.locator(".stats-categories-loading")).toBeVisible();
      const regions = [
        ".stats-windows", ".stats-net", ".stats-flow", ".stats-categories",
        ".stats-category:first-child", ".stats-category:last-child",
      ];
      const before = await measureLayout(page, regions);
      stats.resolve();
      await expect(page.locator(".stats-category-amount").first()).toBeVisible();
      expect(await measureLayout(page, regions)).toEqual(before);
      await page.getByRole("radio", { name: "3 months" }).check();
      await expect(page.locator(".stats-no-spend")).toBeVisible();
      expect(await measureLayout(page, regions)).toEqual(before);
    } finally {
      entries.resolve();
      stats.resolve();
    }
  });

  for (const { path, heading } of routes) {
    for (const preference of ["reduce", "no-preference"] as const) {
      test(`${path} cold placeholders at ${width}px with ${preference}`, async ({ page }) => {
        await page.clock.setFixedTime(new Date("2026-12-03T12:00:00+08:00"));
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ reducedMotion: preference });
        await seedConnection(page);
        const initial = Promise.withResolvers<void>();
        await interceptGas(page, async () => { await initial.promise; });

        try {
          await page.goto(path);
          const loading = page.getByRole("status", { name: "Loading your money sheet" });
          const placeholders = loading.locator('[class*="skeleton-"], .summary-skeleton');
          await expect(placeholders.first()).toBeVisible();
          const inspect = () => placeholders.evaluateAll((elements) => elements.map((element) => {
            const rect = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            return {
              geometry: [rect.x, rect.y, rect.width, rect.height],
              name: style.animationName,
              duration: style.animationDuration,
              iteration: style.animationIterationCount,
              opacity: style.opacity,
              background: style.backgroundColor,
              running: element.getAnimations().filter((animation) => animation.playState === "running").length,
            };
          }));
          const before = await inspect();
          expect(before.every(({ name }) => name === (preference === "reduce" ? "none" : "shimmer"))).toBe(true);
          if (preference === "no-preference") {
            expect(before.every(({ duration, iteration }) => duration === "1s" && iteration === "infinite")).toBe(true);
            await page.emulateMedia({ reducedMotion: "reduce" });
          }
          const after = await inspect();
          expect(after.map(({ geometry }) => geometry)).toEqual(before.map(({ geometry }) => geometry));
          expect(after.every(({ name, running, opacity, background }) =>
            name === "none" && running === 0 && opacity === "1" && background !== "rgba(0, 0, 0, 0)",
          )).toBe(true);
          initial.resolve();
          await expect(loading).toHaveCount(0);
          if (path.startsWith("/entries/")) {
            await expect(page.getByRole("button", { name: width < 1024 ? "+ Add Entry" : "Add entry", exact: true })).toBeVisible();
          } else {
            await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
          }
        } finally {
          initial.resolve();
        }
      });
    }
  }
}
