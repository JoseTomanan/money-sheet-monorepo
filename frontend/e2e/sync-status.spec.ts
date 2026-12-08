import { expect, test } from "@playwright/test";
import { interceptGas, seedConnection } from "./gas-fixture";

test.use({ timezoneId: "Asia/Manila" });

test("only the Sync dialog displays the confirmed update time and opening sends no requests", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-03T12:00:00+08:00"));
  await seedConnection(page);
  const requests = await interceptGas(page);
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Sync status: ready" });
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
