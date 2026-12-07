import { expect, test } from "@playwright/test";
import { interceptGas, seedConnection } from "./gas-fixture";

test.use({ timezoneId: "Asia/Manila" });

const routes = [
  { path: "/", heading: "Hi!" },
  { path: "/entries/?week=2026-11-29", heading: "Entries" },
  { path: "/summary/", heading: "Summary" },
];

for (const width of [390, 1280]) {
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
            await expect(page.getByRole("button", { name: "+ ADD ENTRY" })).toBeVisible();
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
