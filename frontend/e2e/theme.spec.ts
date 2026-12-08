import { test, expect } from "@playwright/test";

const background = "rgb(20, 20, 20)";
const card = "rgb(32, 32, 32)";
const elevated = "rgb(40, 40, 40)";
const field = "rgb(53, 53, 53)";
const selected = "rgb(66, 66, 66)";

for (const width of [390, 1280]) {
  for (const preference of ["dark", "system"] as const) {
    test(`Graphite colors with ${preference} preference at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({
        colorScheme: preference === "dark" ? "light" : "dark",
        reducedMotion: "reduce",
      });
      await page.addInitScript((value) => {
        localStorage.setItem("theme-preference", value);
      }, preference);
      await page.goto("/");

      await expect(page.locator("body")).toHaveCSS("background-color", background);
      await expect(page.locator(".latest-card")).toHaveCSS("background-color", card);
      const nav = page.getByRole("navigation", { name: "Main navigation" });
      const home = nav.getByRole("link", { name: "Home" });
      await expect(width < 1024 ? home : home.locator(".dock-icon")).toHaveCSS(
        "background-color", selected,
      );
      const settingsButton = page.getByRole("button", { name: "Settings" });
      await page.keyboard.press("Tab");
      await settingsButton.focus();
      await expect(settingsButton).toHaveCSS("outline-color", "rgb(196, 196, 196)");
      await expect(settingsButton).toHaveCSS("outline-style", "solid");
      await settingsButton.press("Enter");

      const settings = page.getByRole("dialog", { name: "Settings" });
      await expect(settings).toHaveCSS("background-color", elevated);
      await expect(page.locator(".settings-sheet-overlay")).toHaveCSS(
        "background-color", "rgba(0, 0, 0, 0.52)",
      );
      const selectedTheme = settings.locator("label").filter({
        has: page.getByRole("radio", { checked: true }),
      });
      await expect(selectedTheme).toHaveText(preference === "dark" ? "Dark" : "System");
      await expect(selectedTheme).toHaveCSS("background-color", selected);
      const save = settings.getByRole("button", { name: "Save", exact: true });
      await expect(save).toBeDisabled();
      await settings.getByLabel("GAS URL").fill("https://fixture.invalid/exec");
      await settings.getByLabel("API Secret").fill("fixture");
      await expect(save).toBeEnabled();
      await expect(save).toHaveCSS("background-color", "rgb(224, 224, 224)");
      await expect(save).toHaveCSS("color", card);
      await settings.getByRole("button", { name: "Close settings" }).click();

      await page.getByRole("button", { name: "Add entry", exact: true }).click();
      const add = page.getByRole("dialog", { name: "Add entry" });
      await expect(add).toHaveCSS("background-color", elevated);
      await expect(add.locator(".entry-details")).toHaveCSS("background-color", field);
      await add.getByRole("button", { name: "Incoming", exact: true }).click();
      await expect(add.getByRole("button", { name: "Incoming", exact: true })).toHaveCSS(
        "color", "rgba(125, 186, 143, 0.9)",
      );
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: "Command menu" }).click();
      const menu = page.getByRole("dialog", { name: "Command menu" });
      await expect(menu).toHaveCSS("background-color", elevated);
      await expect(menu.getByRole("combobox")).toHaveCSS("background-color", field);
      await page.keyboard.press("Escape");

      await nav.getByRole("link", { name: "Entries" }).click();
      await expect(page.locator('.entries-direction [aria-pressed="true"]')).toHaveCSS(
        "background-color", selected,
      );
      await page.getByRole("button", { name: /Choose week/ }).click();
      const weeks = page.getByRole("dialog", { name: "Available weeks" });
      await expect(weeks).toHaveCSS("background-color", elevated);
      await expect(weeks.locator("[aria-current]")).toHaveCSS("background-color", selected);
      await page.keyboard.press("Escape");

      await nav.getByRole("link", { name: "Summary" }).click();
      await expect(page.locator(".summary-card").first()).toHaveCSS("background-color", card);
      await page.getByRole("link", { name: "Deeper statistics" }).click();
      await expect(page.locator(".stats-categories")).toHaveCSS("background-color", card);
    });
  }
}
