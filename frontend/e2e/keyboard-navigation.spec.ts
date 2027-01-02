import { expect, test, type Locator, type Page } from "@playwright/test";
import { FIXTURE_GAS_URL, interceptGas } from "./gas-fixture";

async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let step = 0; step < 32; step++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  await expect(target).toBeFocused();
}

test("Theme is one Tab stop and Settings wraps to Close", async ({ page }) => {
  await page.goto("/");
  const settings = page.getByRole("button", { name: "Settings", exact: true });
  await tabTo(page, settings);
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog", { name: "Settings" });
  const close = panel.getByRole("button", { name: "Close settings" });
  await expect(close).toBeFocused();
  const theme = panel.getByRole("radio", { checked: true });
  await tabTo(page, theme);
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(theme).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(settings).toBeFocused();
});

test("keyboard navigation from Home lands on a visible Entries action", async ({ page }) => {
  await page.goto("/");
  await tabTo(page, page.locator("main a").first());
  await page.keyboard.press("Enter");
  await expect(page.locator(".entries-redistribute")).toBeFocused();
});

test("mobile ledger rows accept Space for editing above the dock", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 710 });
  await page.clock.setFixedTime(new Date("2026-12-03T12:00:00"));
  await page.goto("/entries/");
  const rows = page.locator("button[data-entry-row]");
  await expect(rows.first()).toBeVisible();
  await tabTo(page, rows.first());
  const count = await rows.count();
  for (let i = 1; i < count; i++) {
    await page.keyboard.press("Tab");
    await expect(rows.nth(i)).toBeFocused();
    const box = (await rows.nth(i).boundingBox())!;
    const dock = (await page.locator(".dock").boundingBox())!;
    expect(box.y + box.height).toBeLessThan(dock.y);
  }
  await page.keyboard.press("Space");
  await expect(page.getByRole("dialog", { name: "Edit entry" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(rows.last()).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(rows.nth(-2)).toBeFocused();
});

test.describe("touch focus", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("taps keep the sheet and fields ring-free until keyboard navigation", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Add entry", exact: true }).tap();
    const dialog = page.getByRole("dialog", { name: "Add entry" });
    await expect(dialog).toBeFocused();
    await expect(dialog).toHaveCSS("outline-style", "none");

    const amount = dialog.getByLabel("Amount", { exact: true });
    const field = dialog.locator(".amount-value").first();
    await amount.tap();
    await expect(amount).toBeFocused();
    await page.keyboard.type("12");
    await expect(amount).toHaveCSS("outline-style", "none");
    await expect(field).toHaveCSS("outline-style", "none");

    await page.keyboard.press("Tab");
    await expect(dialog.locator(".form-tag:focus")).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Shift+Tab");
    await expect(field).toHaveCSS("outline-style", "solid");
    await amount.tap();
    await expect(field).toHaveCSS("outline-style", "none");
  });
});

test("Tab reveals the whole focused category on narrow split panels", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 650 });
  await page.goto("/");
  const add = page.getByRole("button", { name: "Add entry", exact: true });
  await tabTo(page, add);
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Add entry" });
  const amount = dialog.getByLabel("Amount", { exact: true });
  await tabTo(page, amount);
  await expect(dialog.locator(".amount-value").first()).toHaveCSS("outline-style", "solid");
  const last = dialog.getByRole("group", { name: "Category", exact: true }).getByRole("button").last();
  await tabTo(page, last);
  await expect(last).toBeInViewport({ ratio: 1 });
  await expect(last).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Space");
  await page.keyboard.press("Control+Enter");
  await expect(amount).toBeFocused();
  await page.keyboard.type("10");
  await page.keyboard.press("Control+Enter");
  await expect(dialog).toBeHidden();
  await expect(add).toBeFocused();
});

test("setup takes Enter, retains focus after rejection and returns to navigation on success", async ({ page }) => {
  let reject = true;
  await interceptGas(page, async ({ action, route }) => {
    if (action !== "validate" || !reject) return;
    reject = false;
    await route.fulfill({ json: { ok: false, code: "auth", message: "Rejected" } });
    return true;
  });
  await page.goto("/");
  await tabTo(page, page.getByRole("button", { name: "Exit Mock Mode" }));
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("link").first()).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.type(FIXTURE_GAS_URL);
  await page.keyboard.press("Tab");
  await page.keyboard.type("fixture");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Save", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(page.locator('nav a[aria-current="page"]')).toBeFocused();
});
