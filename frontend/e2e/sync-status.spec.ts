import { expect, test } from "@playwright/test";
import { interceptGas, seedConnection } from "./gas-fixture";

test.use({ timezoneId: "Asia/Manila" });

test("only the Sync dialog displays the confirmed update time and opening sends no requests", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-03T12:00:00+08:00"));
  await seedConnection(page);
  const requests = await interceptGas(page);
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Sync status: Up to date" });
  await expect(trigger).toBeVisible();
  const initialRequests = requests.length;
  await expect(page.getByText(/^Last updated/)).toHaveCount(0);
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Sync status" });
  await expect(dialog.getByRole("heading", { name: "Up to date" })).toBeVisible();
  await expect(dialog.getByText(/^Last updated 12:00 PM$/i)).toBeVisible();
  expect(requests).toHaveLength(initialRequests);

  await page.clock.setFixedTime(new Date("2026-12-03T12:05:00+08:00"));
  await dialog.getByRole("button", { name: "Refresh data" }).click();
  await expect(dialog.getByText(/^Last updated 12:05 PM$/i)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(page.getByText(/^Last updated/)).toHaveCount(0);
});

test("Escape skips the pointer exit after opening Sync with a click", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await seedConnection(page);
  await interceptGas(page);
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Sync status: Up to date" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Sync status" });
  await expect(dialog).toHaveAttribute("data-sync-motion", "pointer");

  const exitChanges = await dialog.evaluateHandle((panel) => {
    const records: MutationRecord[] = [];
    const observer = new MutationObserver((changes) => records.push(...changes));
    observer.observe(panel, { attributeFilter: ["data-sync-closing"] });
    return { observer, records };
  });
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(await exitChanges.evaluate(({ observer, records }) => {
    const count = records.length + observer.takeRecords().length;
    observer.disconnect();
    return count;
  })).toBe(0);
});

for (const width of [390, 1440]) {
  test(`Sync dialog controls stay in place when the first read finishes at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await seedConnection(page);
    const firstRead = Promise.withResolvers<void>();
    await interceptGas(page, async () => { await firstRead.promise; });

    try {
      await page.goto("/");
      const trigger = page.getByRole("button", { name: /^Sync status:/ });
      await expect(trigger).toHaveAccessibleName("Sync status: Syncing");
      const triggerBounds = await trigger.boundingBox();
      if (width < 1024) {
        expect(triggerBounds).toMatchObject({ width: 44, height: 44 });
      } else {
        await expect(trigger).toHaveText("Syncing");
      }
      const busyIcon = trigger.locator(".lucide-refresh-cw");
      await expect(busyIcon).toHaveCSS("animation-name", "sync-rotate");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(busyIcon).toHaveCSS("animation-name", "none");
      const iconBounds = await busyIcon.boundingBox();
      await trigger.press("Enter");
      const dialog = page.getByRole("dialog", { name: "Sync status" });
      await expect(dialog.getByRole("heading", { name: "Syncing" })).toBeVisible();
      const close = dialog.getByRole("button", { name: "Close sync status" });
      const refresh = dialog.getByRole("button", { name: "Refresh data" });
      const busyBounds = await Promise.all([dialog.boundingBox(), close.boundingBox(), refresh.boundingBox()]);
      expect(busyBounds).not.toContain(null);

      firstRead.resolve();
      await expect(dialog.getByText(/^Last updated/)).toBeVisible();
      await expect(dialog.getByRole("heading", { name: "Up to date" })).toBeVisible();
      expect(await Promise.all([dialog.boundingBox(), close.boundingBox(), refresh.boundingBox()])).toEqual(busyBounds);
      await expect(close).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      if (width < 1024) expect(await trigger.boundingBox()).toEqual(triggerBounds);
      const readyIcon = trigger.locator(".lucide-circle-check-big");
      await expect(readyIcon).toHaveCSS("animation-name", "none");
      expect(await readyIcon.boundingBox()).toEqual(iconBounds);
    } finally {
      firstRead.resolve();
    }
  });
}

for (const width of [390, 1440]) {
  test.describe(`sync indicator at ${width}px`, () => {
    test.use({ viewport: { width, height: 844 }, hasTouch: true });

    test("shows waiting after a failed refresh or while offline, then returns to ready", async ({ page, context }) => {
      await seedConnection(page);
      let failRefresh = false;
      const requests = await interceptGas(page, async ({ action, route }) => {
        if (action !== "getMaster" || !failRefresh) return;
        await route.fulfill({ json: { ok: false, code: "validation", message: "Balances are temporarily unavailable." } });
        return true;
      });
      await page.goto("/");
      const trigger = page.getByRole("button", { name: /^Sync status:/ });
      const readyIcon = trigger.locator(".lucide-circle-check-big");
      const waitingIcon = trigger.locator(".lucide-refresh-cw-off");
      await expect(readyIcon).toBeVisible();
      const initialRequests = requests.length;

      failRefresh = true;
      await trigger.tap();
      const dialog = page.getByRole("dialog", { name: "Sync status" });
      await expect(dialog).toBeVisible();
      expect(requests).toHaveLength(initialRequests);
      await dialog.getByRole("button", { name: "Refresh data" }).tap();
      await expect(dialog).toContainText("Balances are temporarily unavailable.");
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await expect(trigger).toHaveAccessibleName("Sync status: Waiting to sync");
      await expect(waitingIcon).toHaveCSS("animation-name", "none");

      failRefresh = false;
      await trigger.tap();
      await dialog.getByRole("button", { name: "Refresh data" }).tap();
      await expect(dialog.getByRole("heading", { name: "Up to date" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(readyIcon).toBeVisible();

      await context.setOffline(true);
      await expect(waitingIcon).toBeVisible();
      await expect(trigger).toHaveAccessibleDescription(/^Offline\./);
      await context.setOffline(false);
      await expect(readyIcon).toBeVisible();
    });
  });
}
