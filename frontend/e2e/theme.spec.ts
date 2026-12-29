import { test, expect } from "@playwright/test";

import { CATEGORY_ORDER } from "../lib/theme";

for (const width of [390, 1280]) {
  for (const preference of ["dark", "system"] as const) {
    test(`Shared dark colors with ${preference} preference at ${width}px`, async ({ page }) => {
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

      const colors = await page.evaluate(() => {
        const sample = document.createElement("span");
        document.body.append(sample);
        const color = (value: string) => {
          sample.style.color = value;
          return getComputedStyle(sample).color;
        };
        const tokens = {
          background: color("var(--ink)"),
          card: color("var(--card)"),
          elevated: color("var(--modal-surface)"),
          field: color("var(--modal-field)"),
          selected: color("var(--dark-selected)"),
          selectedSidebar: color("color-mix(in oklab, var(--accent) 12%, var(--card))"),
          accent: color("var(--accent)"),
          text: color("var(--foreground)"),
          border: color("var(--border)"),
          muted: color("var(--muted)"),
          overlay: color("var(--overlay-bg)"),
          incoming: color("color-mix(in srgb, var(--accent) 15%, transparent)"),
          positive: color("var(--positive)"),
        };
        sample.remove();
        return tokens;
      });
      const { background, card, elevated, field, selected, selectedSidebar, accent } = colors;
      expect(background).toBe("rgb(20, 45, 50)");
      expect(accent).toBe("color(srgb 0.52 0.721412 0.698824)");
      for (const category of CATEGORY_ORDER) {
        const label = category[0] + category.slice(1).toLowerCase();
        const budget = page.locator(".category").filter({
          has: page.getByText(label, { exact: true }),
        });
        await expect(budget.locator(".category-icon")).toHaveCSS("color", accent);
        if (!(await budget.getAttribute("data-negative"))) {
          await expect(budget.locator(".category-amount")).toHaveCSS("color", colors.text);
        }
      }
      const homeStripe = page.locator(".latest-card .entry").filter({ hasText: "bon app" }).locator(".entry-stripe");
      await expect(homeStripe).toHaveCSS("background-color", accent);
      await expect(homeStripe).toHaveCSS("opacity", "0.8");

      await expect(page.locator("body")).toHaveCSS("background-color", background);
      await expect(page.locator(".latest-card")).toHaveCSS("background-color", colors.border);
      await expect(page.locator(".latest-card")).toHaveCSS("row-gap", "1px");
      await expect(page.locator(".latest-card .entry").first()).toHaveCSS("background-color", card);
      const nav = page.getByRole("navigation", { name: "Main navigation" });
      const home = nav.getByRole("link", { name: "Home" });
      await expect(home).toHaveCSS("background-color", width < 1024 ? selected : selectedSidebar);
      const settingsButton = page.getByRole("button", { name: "Settings" });
      await page.keyboard.press("Tab");
      await settingsButton.focus();
      await expect(settingsButton).toHaveCSS("outline-color", accent);
      await expect(settingsButton).toHaveCSS("outline-style", "solid");
      await settingsButton.press("Enter");

      const settings = page.getByRole("dialog", { name: "Settings" });
      await expect(settings).toHaveCSS("background-color", elevated);
      await expect(page.locator(".settings-sheet-overlay")).toHaveCSS(
        "background-color", colors.overlay,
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
      await expect(save).toHaveCSS("background-color", accent);
      await expect(save).toHaveCSS("color", background);
      await settings.getByRole("button", { name: "Close settings" }).click();

      await page.getByRole("button", { name: "Add entry", exact: true }).click();
      const add = page.getByRole("dialog", { name: "Add entry" });
      await expect(add).toHaveCSS("background-color", elevated);
      await expect(add.locator(".entry-details")).toHaveCSS("background-color", field);
      await add.getByRole("button", { name: "Incoming", exact: true }).click();
      await expect(add.getByRole("button", { name: "Incoming", exact: true })).toHaveCSS(
        "color", colors.positive,
      );
      for (const category of CATEGORY_ORDER) {
        const tag = add.getByRole("button", { name: category, exact: true });
        await expect(tag).toHaveCSS("color", accent);
        await expect(tag).toHaveCSS("background-color", colors.muted);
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
      await expect(foodFilter.locator(".category-icon")).toHaveCSS("color", accent);
      await foodFilter.click();
      await expect(foodFilter).toHaveCSS("color", background);
      if (width < 1024) {
        const stripe = page.locator("[data-entry-row]").filter({ hasText: "bon app" }).locator(".entry-stripe");
        await expect(stripe).toHaveCSS("background-color", accent);
        await expect(stripe).toHaveCSS("opacity", "0.8");
      } else {
        const lunch = page.getByRole("region", { name: "Weekly Entries" }).getByRole("button", { name: /bon app/ });
        await expect(lunch.locator(".entry-stripe")).toHaveCSS("background-color", accent);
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
        await expect(housingBand).toHaveCSS("color", accent);
        await expect(housingBand).toHaveCSS("background-color", colors.incoming);
        const dateGroup = page.locator(".date-group:has([data-entry-row] + [data-entry-row])").first();
        await expect(dateGroup).toHaveCSS("background-color", colors.border);
        await expect(dateGroup).toHaveCSS("row-gap", "1px");
      } else {
        const housing = page.getByRole("region", { name: "Weekly Entries" }).getByRole("button", { name: /payment from mysterious benefactor/ }).first();
        await expect(housing.locator(".entry-description-band")).toHaveCSS("background-color", colors.incoming);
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
      await expect(page.locator(".summary-list")).toHaveCSS("background-color", colors.border);
      await expect(page.locator(".summary-list")).toHaveCSS("row-gap", "1px");
      await expect(page.locator(".summary-row").first()).toHaveCSS("background-color", card);
      await expect(page.locator(".summary-row").filter({ hasText: "Housing" }).locator(".category-icon"))
        .toHaveCSS("color", accent);
      await page.getByRole("link", { name: "Deeper statistics" }).click();
      await expect(page.locator(".stats-categories")).toHaveCSS("background-color", card);
      const statsRows = page.locator(".stats-categories .row-group");
      await expect(statsRows).toHaveCSS("background-color", colors.border);
      await expect(statsRows).toHaveCSS("row-gap", "1px");
      const housingStats = page.locator(".stats-category").filter({ hasText: "Housing" });
      await expect(housingStats.locator(".category-icon")).toHaveCSS("color", accent);
      await expect(housingStats.locator(".stats-track")).toHaveCSS("background-color", colors.muted);
      await expect(housingStats.locator(".stats-track > div")).toHaveCSS("background-color", accent);
    });
  }
}

test("explicit Light keeps light Category colors with a dark system preference", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => localStorage.setItem("theme-preference", "light"));
  await page.goto("/");
  const housing = page.locator(".category").filter({ hasText: "Housing" });
  await expect(housing.locator(".category-icon")).toHaveCSS("color", "rgb(0, 107, 95)");
  await expect(housing.locator(".category-amount")).toHaveCSS("color", "rgb(20, 45, 50)");
});

test("browser chrome keeps the Settings theme through route navigation and reload", async ({ page }) => {
  const themeColor = () => page.locator("head").evaluate((head) =>
    Array.from(head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'))
      .find((meta) => meta.content && (!meta.media || matchMedia(meta.media).matches))?.content,
  );

  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect.poll(themeColor).toBe("#142d32");

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByRole("radio", { name: "Light", exact: true }).click();
  await expect.poll(themeColor).toBe("#f3f6f6");
  await settings.getByRole("button", { name: "Close settings" }).click();

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Entries" }).click();
  await expect(page.getByRole("button", { name: /Choose week/ })).toBeVisible();
  await expect.poll(themeColor).toBe("#f3f6f6");
  await page.reload();
  await expect.poll(themeColor).toBe("#f3f6f6");

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.locator("#app-theme-color")).toHaveCount(1);
  await settings.getByRole("radio", { name: "System", exact: true }).click();
  await expect.poll(themeColor).toBe("#142d32");
});
