import { test, expect } from "@playwright/test";
import { interceptGas, seedConnection } from "./gas-fixture";

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [390, 1280]) {
    test(`borderless dialogs in ${colorScheme} at ${width}px`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await seedConnection(page);
      await interceptGas(page);
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto("/");
      const settingsButton = page.getByRole("button", { name: "Settings" });
      await settingsButton.click();
      const settings = page.getByRole("dialog", { name: "Settings" });
      await expect(settings).toHaveCSS("border-width", "0px");
      const surface = await settings.evaluate((element) => {
        const style = getComputedStyle(element);
        return [style.backgroundColor, style.borderRadius, style.boxShadow];
      });
      await page.keyboard.press("Escape");
      await expect(settingsButton).toBeFocused();
      await page.setViewportSize({ width, height: 900 });
      if (width === 390) {
        await settingsButton.click();
        await expect(settings).toHaveCSS("border-width", "0px");
        await page.keyboard.press("Escape");
        await expect(settingsButton).toBeFocused();
      }

      for (const name of ["Command menu", "Keyboard shortcuts", "Sync status"]) {
        if (name === "Command menu") await page.keyboard.press("Control+k");
        if (name === "Keyboard shortcuts") await page.keyboard.press("?");
        if (name === "Sync status") await page.getByRole("button", { name: /^Sync status:/ }).click();
        const dialog = page.getByRole("dialog", { name });
        await expect(dialog).toHaveCSS("border-width", "0px");
        await expect(dialog).toHaveCSS("background-color", surface[0]);
        await expect(dialog).toHaveCSS("border-radius", surface[1]);
        await expect(dialog).toHaveCSS("box-shadow", surface[2]);
        const close = dialog.getByRole("button", { name: new RegExp("^Close " + name + "$", "i") });
        await expect(close).toHaveCSS("min-width", "44px");
        await expect(close).toHaveCSS("min-height", "44px");
        if (name === "Command menu") {
          await expect(dialog.locator(".command-menu-list")).toHaveCSS("border-top-width", "0px");
          await expect(dialog.locator(".command-menu-help")).toHaveCSS("border-top-width", "0px");
          const search = dialog.getByRole("combobox");
          await expect(search).toBeFocused();
          await expect(search).not.toHaveCSS("box-shadow", "none");
          await expect(dialog.getByRole("option", { selected: true })).not.toHaveCSS("box-shadow", "none");
        }
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
      }
    });
  }
}

const background = "rgb(0, 0, 0)";
const card = "rgb(28, 28, 28)";
const elevated = "rgb(36, 36, 36)";
const field = "rgb(48, 48, 48)";
const selected = "rgb(60, 60, 60)";
const approvedDarkBases = [
  ["HOUSING", "151 181 220"],
  ["FOOD", "155 195 164"],
  ["TRANSIT", "221 160 152"],
  ["HEALTH", "215 173 132"],
  ["FINANCE", "201 184 94"],
  ["LIFESTYLE", "184 185 194"],
  ["MISC", "185 168 216"],
] as const;

for (const width of [390, 1280]) {
  for (const preference of ["dark", "system"] as const) {
    test(`Graphite colors with ${preference} preference at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.clock.setFixedTime(new Date("2026-12-03T12:00:00"));
      await page.emulateMedia({
        colorScheme: preference === "dark" ? "light" : "dark",
        reducedMotion: "reduce",
      });
      await page.addInitScript((value) => {
        localStorage.setItem("theme-preference", value);
      }, preference);
      await page.goto("/");

      const { palette, selectedSidebar, warning } = await page.evaluate((bases) => {
        const sample = document.createElement("span");
        document.body.append(sample);
        const color = (value: string) => {
          sample.style.color = value;
          return getComputedStyle(sample).color;
        };
        const result = Object.fromEntries(bases.map(([category, rgb]) => {
          const inkChroma = category === "LIFESTYLE" ? "0" : "min(calc(c * 1.5), 0.17)";
          const markerChroma = category === "LIFESTYLE" ? "0" : "min(calc(c * 1.6), 0.17)";
          const ink = color(`oklch(from rgb(${rgb}) 0.79 ${inkChroma} h)`);
          return [category, {
            ink,
            marker: color(`oklch(from rgb(${rgb}) 0.76 ${markerChroma} h)`),
            soft: color(`oklch(from rgb(${rgb}) 0.79 ${inkChroma} h / 0.06)`),
            incoming: color(`color-mix(in srgb, ${ink} 15%, transparent)`),
          }];
        }));
        const selectedSidebar = color("color-mix(in oklab, var(--accent) 12%, var(--card))");
        const warning = color("var(--destructive)");
        sample.remove();
        return { palette: result, selectedSidebar, warning };
      }, approvedDarkBases);
      for (const [category, { ink, marker }] of Object.entries(palette)) {
        const label = category[0] + category.slice(1).toLowerCase();
        const budget = page.locator(".category").filter({
          has: page.getByText(label, { exact: true }),
        });
        await expect(budget.locator(".dot")).toHaveCSS("background-color", marker);
        const amount = budget.locator(".category-amount");
        const negative = (await amount.innerText()).startsWith("-");
        await expect(amount).toHaveCSS("color", negative ? warning : ink);
      }
      const homeStripe = page.locator(".latest-card .entry").filter({ hasText: "bon app" }).locator(".entry-stripe");
      await expect(homeStripe).toHaveCSS("background-color", palette.FOOD.marker);
      await expect(homeStripe).toHaveCSS("opacity", "0.8");

      await expect(page.locator("body")).toHaveCSS("background-color", background);
      await expect(page.locator(".latest-card")).toHaveCSS("background-color", background);
      await expect(page.locator(".latest-card")).toHaveCSS("row-gap", "4px");
      await expect(page.locator(".latest-card .entry").first()).toHaveCSS("background-color", card);
      const nav = page.getByRole("navigation", { name: "Main navigation" });
      const home = nav.getByRole("link", { name: "Home" });
      await expect(home).toHaveCSS("background-color", width < 1024 ? selected : selectedSidebar);
      const settingsButton = page.getByRole("button", { name: "Settings" });
      await page.keyboard.press("Tab");
      await settingsButton.focus();
      await expect(settingsButton).toHaveCSS("outline-color", "rgb(196, 196, 196)");
      await expect(settingsButton).toHaveCSS("outline-style", "solid");
      await settingsButton.press("Enter");

      const settings = page.getByRole("dialog", { name: "Settings" });
      await expect(settings).toHaveCSS("background-color", elevated);
      await expect(page.locator("[data-slot=sheet-overlay]")).toHaveCSS(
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
      await expect(add).toHaveCSS("border-width", "0px");
      await expect(add).toHaveCSS("background-color", elevated);
      await expect(add.locator(".entry-details")).toHaveCSS("background-color", field);
      await add.getByRole("button", { name: "Incoming", exact: true }).click();
      await expect(add.getByRole("button", { name: "Incoming", exact: true })).toHaveCSS(
        "color", "rgba(125, 186, 143, 0.9)",
      );
      for (const [category, { ink, soft }] of Object.entries(palette)) {
        const tag = add.getByRole("button", { name: category, exact: true });
        await expect(tag).toHaveCSS("color", ink);
        await expect(tag).toHaveCSS("background-color", soft);
      }
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: width < 1024 ? "Command menu" : "Commands" }).click();
      const menu = page.getByRole("dialog", { name: "Command menu" });
      await expect(menu).toHaveCSS("background-color", elevated);
      await expect(menu.getByRole("combobox")).toHaveCSS("background-color", field);
      await page.keyboard.press("Escape");

      await nav.getByRole("link", { name: "Entries" }).click();
      const direction = page.getByRole("combobox", { name: "Direction" });
      const weekTrigger = page.getByRole("button", { name: /Choose week/ });
      await expect(direction).toHaveValue("all");
      await expect(direction).toHaveCSS("color", await weekTrigger.evaluate(
        (element) => getComputedStyle(element).color,
      ));
      const foodFilter = page.getByRole("group", { name: "Category", exact: true }).getByRole("button", { name: /^Food / });
      await expect(foodFilter.locator(".entries-category-dot")).toHaveCSS("background-color", palette.FOOD.marker);
      await foodFilter.click();
      await expect(foodFilter).toHaveCSS("color", palette.FOOD.ink);
      if (width < 1024) {
        const stripe = page.locator("[data-entry-row]").filter({ hasText: "bon app" }).locator(".entry-stripe");
        await expect(stripe).toHaveCSS("background-color", palette.FOOD.marker);
        await expect(stripe).toHaveCSS("opacity", "0.8");
      } else {
        const lunch = page.getByRole("region", { name: "Weekly Entries" }).getByRole("button", { name: /bon app/ });
        await expect(lunch.locator(".entry-stripe")).toHaveCSS("background-color", palette.FOOD.marker);
        await expect(lunch.locator(".entry")).toHaveCSS("background-color", card);
        const amount = lunch.locator(".entry-amount");
        await expect(amount).toHaveCSS("color", await lunch.evaluate((row) => getComputedStyle(row).color));
        await expect(amount).toHaveCSS("font-weight", "500");
      }
      await page.getByRole("button", { name: /Choose week/ }).click();
      const weeks = page.getByRole("dialog", { name: "Available weeks" });
      await expect(weeks).toHaveCSS("background-color", elevated);
      await expect(weeks.locator("[aria-current]")).toHaveCSS("background-color", selected);
      await page.keyboard.press("Escape");
      await page.goto("/entries/?week=2026-11-22");
      if (width < 1024) {
        const housingBand = page.locator(".entry-description-band.incoming").filter({ hasText: "payment from mysterious benefactor" }).first();
        await expect(housingBand).toHaveCSS("color", palette.HOUSING.ink);
        await expect(housingBand).toHaveCSS("background-color", palette.HOUSING.incoming);
        const dateGroup = page.locator(".date-group:has([data-entry-row] + [data-entry-row])").first();
        await expect(dateGroup).toHaveCSS("background-color", background);
        await expect(dateGroup).toHaveCSS("row-gap", "2px");
      } else {
        const housing = page.getByRole("region", { name: "Weekly Entries" }).getByRole("button", { name: /payment from mysterious benefactor/ }).first();
        await expect(housing.locator(".entry-description-band")).toHaveCSS("background-color", palette.HOUSING.incoming);
        const amount = housing.locator(".entry-amount");
        await expect(amount).toHaveClass(/positive/);
        await expect(amount).toHaveCSS("font-weight", "600");
        await expect(amount).toHaveCSS("color", await amount.evaluate((value) => {
          const reference = document.createElement("span");
          reference.style.color = "var(--positive)";
          value.append(reference);
          const color = getComputedStyle(reference).color;
          reference.remove();
          return color;
        }));
      }

      await nav.getByRole("link", { name: "Summary" }).click();
      await expect(page.locator(".summary-list")).toHaveCSS("background-color", background);
      await expect(page.locator(".summary-list")).toHaveCSS("row-gap", "4px");
      await expect(page.locator(".summary-row").first()).toHaveCSS("background-color", card);
      await expect(page.locator(".summary-row").filter({ hasText: "Housing" }).locator(".summary-dot"))
        .toHaveCSS("background-color", palette.HOUSING.marker);
      await page.getByRole("link", { name: "Deeper statistics" }).click();
      await expect(page.locator(".stats-categories")).toHaveCSS("background-color", card);
      const statsRows = page.locator(".stats-categories .row-group");
      await expect(statsRows).toHaveCSS("background-color", background);
      await expect(statsRows).toHaveCSS("row-gap", "4px");
      const housingStats = page.locator(".stats-category").filter({ hasText: "Housing" });
      await expect(housingStats.locator(".summary-dot")).toHaveCSS("background-color", palette.HOUSING.marker);
      await expect(housingStats.locator(".stats-track")).toHaveCSS("background-color", palette.HOUSING.soft);
      await expect(housingStats.locator(".stats-track > div")).toHaveCSS("background-color", palette.HOUSING.ink);
    });
  }
}

test("explicit Light keeps light Category colors with a dark system preference", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => localStorage.setItem("theme-preference", "light"));
  await page.goto("/");
  const housing = page.locator(".category").filter({ hasText: "Housing" });
  await expect(housing.locator(".dot")).toHaveCSS("background-color", "rgb(47, 120, 188)");
  await expect(housing.locator(".category-amount")).toHaveCSS("color", "rgb(42, 88, 153)");
});

test("browser chrome keeps the Settings theme through route navigation and reload", async ({ page }) => {
  const themeColor = () => page.locator("head").evaluate((head) =>
    Array.from(head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'))
      .find((meta) => meta.content && (!meta.media || matchMedia(meta.media).matches))?.content,
  );

  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect.poll(themeColor).toBe("#000000");

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByRole("radio", { name: "Light", exact: true }).click();
  await expect.poll(themeColor).toBe("#f4f5f6");
  await settings.getByRole("button", { name: "Close settings" }).click();

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Entries" }).click();
  await expect(page.getByRole("button", { name: /Choose week/ })).toBeVisible();
  await expect.poll(themeColor).toBe("#f4f5f6");
  await page.reload();
  await expect.poll(themeColor).toBe("#f4f5f6");

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.locator("#app-theme-color")).toHaveCount(1);
  await settings.getByRole("radio", { name: "System", exact: true }).click();
  await expect.poll(themeColor).toBe("#000000");
});
