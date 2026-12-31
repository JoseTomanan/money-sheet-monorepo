import { test, expect } from "@playwright/test";

test("command menu restores focus after keyboard and pointer dismissal", async ({ page }) => {
  await page.goto("/");
  const launcher = page.getByRole("button", { name: "Commands" });
  await page.keyboard.press("Control+k");
  const menu = page.getByRole("dialog", { name: "Command menu" });
  const search = menu.getByRole("combobox", { name: "Search commands" });
  await search.fill("entry");
  await page.keyboard.press("ArrowDown");
  await expect(search).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(launcher).toBeFocused();

  await launcher.click();
  await menu.getByRole("button", { name: "Close command menu" }).click();
  await expect(launcher).toBeFocused();

  await launcher.click();
  await page.mouse.click(4, 4);
  await expect(menu).toBeHidden();
  await expect(launcher).toBeFocused();
});
test("command search remains focused while arrows select and typing filters", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Commands" }).click();
  const search = page.getByRole("combobox", { name: "Search commands" });
  await expect(search).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("entries");
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("entries");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/entries/);
});

test("character shortcuts navigate and opt out from Help across reloads", async ({
  page,
}) => {
  await page.goto("/");
  await page.keyboard.press("g");
  await page.keyboard.press("e");
  await expect(page).toHaveURL(/\/entries/);
  await page.keyboard.press("?");
  const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(help).toBeVisible();
  await expect(help).toHaveCSS("transition-duration", "0s");
  await help.getByRole("switch", { name: "Enable character shortcuts" }).press("Space");
  await page.keyboard.press("Escape");
  await page.reload();
  await page.keyboard.press("g");
  await page.keyboard.press("h");
  await expect(page).toHaveURL(/\/entries/);
  await page
    .getByRole("button", { name: "Keyboard shortcuts" })
    .first()
    .click();
  await expect(
    page.getByRole("switch", { name: "Enable character shortcuts" }),
  ).not.toBeChecked();
});

test("moving focus between G and E cancels Entries navigation", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-09T12:00:00+08:00"));
  await page.goto("/");
  const launcher = page.getByRole("button", { name: "Commands" });
  await expect(launcher).toBeVisible();

  await page.keyboard.press("g");
  await launcher.focus();
  await expect(launcher).toBeFocused();
  // Observe whether the window shortcut consumed the key before looking at the URL.
  await page.evaluate(() => {
    window.addEventListener("keydown", (event) => {
      document.documentElement.dataset.shortcutHandled = String(event.defaultPrevented);
    }, { once: true });
  });
  await page.keyboard.press("e");
  await expect(page.locator("html")).toHaveAttribute("data-shortcut-handled", "false");
  await expect(page).toHaveURL("/");

  await page.keyboard.press("g");
  await page.keyboard.press("e");
  await expect(page).toHaveURL(/\/entries\//);
});

test("returning to a previous query context requires a fresh G", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-09T12:00:00+08:00"));
  await page.goto("/?view=original");
  await expect(page.getByRole("button", { name: "Commands" })).toBeVisible();

  await page.keyboard.press("g");
  for (const view of ["alternate", "original"]) {
    await page.evaluate(async (view) => {
      window.history.replaceState(null, "", `/?view=${view}`);
      // Let the App Router commit each URL change before changing context again.
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    }, view);
  }
  const handled = await page.evaluate(() => !document.body.dispatchEvent(
    new KeyboardEvent("keydown", { key: "e", bubbles: true, cancelable: true }),
  ));
  expect(handled).toBe(false);
  await expect(page).toHaveURL("/?view=original");

  await page.keyboard.press("g");
  await page.keyboard.press("e");
  await expect(page).toHaveURL(/\/entries\//);
});

test("G sequences expire after a timeout or another key", async ({ page }) => {
  const today = new Date("2026-12-09T12:00:00+08:00");
  await page.clock.setFixedTime(today);
  await page.goto("/entries/");
  await expect(page.getByRole("button", { name: "Commands" })).toBeVisible();
  const homeKeyWasHandled = () => page.evaluate(() => !document.body.dispatchEvent(
    new KeyboardEvent("keydown", { key: "h", bubbles: true, cancelable: true }),
  ));

  await page.keyboard.press("g");
  await page.keyboard.press("s");
  await expect(page).toHaveURL("/summary/");

  await page.keyboard.press("g");
  await page.clock.setFixedTime(new Date(today.getTime() + 1001));
  expect(await homeKeyWasHandled()).toBe(false);
  await expect(page).toHaveURL("/summary/");

  await page.keyboard.press("g");
  await page.keyboard.press("x");
  expect(await homeKeyWasHandled()).toBe(false);
  await expect(page).toHaveURL("/summary/");

  await page.keyboard.press("g");
  await page.keyboard.press("h");
  await expect(page).toHaveURL("/");
});

test("Settings follows keyboard activation and dismissal immediately", async ({ page }) => {
  await page.goto("/");
  const launcher = page.getByRole("button", { name: "Settings" });
  const settings = page.getByRole("dialog", { name: "Settings" });

  await launcher.press("Enter");
  await expect(settings).toHaveCSS("animation-name", "none");
  await page.keyboard.press("Escape");
  await expect(launcher).toBeFocused();

  await launcher.click();
  await expect(settings).toHaveCSS("animation-name", "modal-dialog-in");
  await page.keyboard.press("Escape");
  expect(await settings.evaluateAll((dialogs) =>
    dialogs.every((dialog) => getComputedStyle(dialog).animationName === "none"),
  )).toBe(true);
  await expect(launcher).toBeFocused();
});

test("Settings Help returns focus to its launcher", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    document.addEventListener("transitionrun", (event) => {
      if (event.propertyName !== "transform" || !(event.target instanceof HTMLElement) || !event.target.classList.contains("keyboard-help--nested")) return;
      const { x, y, width, height } = event.target.getBoundingClientRect();
      const centered = Math.abs(x + width / 2 - innerWidth / 2) < 1 && Math.abs(y + height / 2 - innerHeight / 2) < 1;
      event.target.dataset.centeredDuringEntrance = String(centered);
    });
  });
  await page.getByRole("button", { name: "Settings" }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  const launcher = settings.getByRole("button", { name: "Keyboard shortcuts" });
  await launcher.click();
  const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(help).toHaveAttribute("data-centered-during-entrance", "true");
  await expect(help).toHaveCSS("transition-property", "opacity, transform");
  await expect(help).toHaveCSS("transition-duration", "0.2s, 0.2s");
  await page.keyboard.press("Escape");
  await expect(help).toHaveCount(0);
  await expect(launcher).toBeFocused();

  await launcher.press("Enter");
  await expect(help).toHaveCSS("transition-duration", "0s");
  await page.keyboard.press("Escape");
  await expect(launcher).toBeFocused();

  await page.keyboard.press("?");
  await expect(help).toHaveCSS("transition-duration", "0s");
  await page.keyboard.press("Escape");
  await expect(launcher).toBeFocused();
});

test("disabled command explains why and cannot be invoked", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Commands" }).click();
  const search = page.getByRole("combobox", { name: "Search commands" });
  await search.fill("  REDISTRIBUTION  ");
  const menu = page.getByRole("dialog", { name: "Command menu" });
  const unavailable = menu.getByRole("option", { name: "Fund Redistribution" });
  await expect(unavailable).toBeDisabled();
  await expect(
    page.getByText("Go to Entries to redistribute funds."),
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await unavailable.click({ force: true });
  await expect(menu).toBeVisible();
  await expect(search).toBeFocused();

  await search.fill("no matching command");
  await expect(menu.getByRole("status")).toHaveText("No commands found. Try another search.");
  await expect(menu.getByRole("option")).toHaveCount(0);
});

test("only plain non-repeating Enter dispatches a command outside composition", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Commands" }).click();
  const menu = page.getByRole("dialog", { name: "Command menu" });
  const search = menu.getByRole("combobox", { name: "Search commands" });
  await search.fill("add entry");
  await expect(menu.getByRole("option", { name: "Add entry" })).toHaveAttribute("aria-selected", "true");

  for (const modifier of ["Control", "Meta", "Alt", "Shift"]) {
    await search.press(`${modifier}+Enter`);
    await expect(menu).toBeVisible();
  }
  for (const guard of [{ repeat: true }, { isComposing: true }, { keyCode: 229 }]) {
    await search.dispatchEvent("keydown", { key: "Enter", ...guard });
    await expect(menu).toBeVisible();
  }

  await search.press("Enter");
  await expect(page.getByRole("dialog", { name: "Add entry" })).toBeVisible();
});

test("Cmd+K opens search and Shift+N focuses Amount", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Meta+k");
  await expect(
    page.getByRole("combobox", { name: "Search commands" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Shift+N");
  await expect(
    page
      .getByRole("dialog", { name: "Add entry" })
      .getByLabel("Amount", { exact: true }),
  ).toBeFocused();
});

test("Command Menu opens on Deeper Statistics with character shortcuts disabled", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("next_ms_character_shortcuts", "false"));
  await page.goto("/summary/statistics/");
  const launcher = page.getByRole("button", { name: "Commands" });
  const menu = page.getByRole("dialog", { name: "Command menu" });
  for (const binding of ["Control+k", "Meta+k"]) {
    await page.keyboard.press(binding);
    await expect(menu.getByRole("combobox", { name: "Search commands" })).toBeFocused();
    await expect(menu.getByRole("group", { name: "Actions" })).toBeVisible();
    await expect(menu.getByRole("group", { name: "Navigation" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(launcher).toBeFocused();
  }
  await launcher.click();
  await expect(menu.getByRole("combobox", { name: "Search commands" })).toBeFocused();
});

test("mobile Settings provides Help and preference", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  const preference = settings.getByRole("switch", { name: "Enable character shortcuts" });
  const settingsDescription = await preference.getAttribute("aria-describedby");
  await preference.uncheck();
  await settings.getByRole("button", { name: "Keyboard shortcuts" }).click();
  const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  const nested = help.getByRole("switch");
  await expect(nested).not.toBeChecked();
  await expect(nested).toHaveAccessibleDescription(/Shift\+N/);
  expect(await nested.getAttribute("aria-describedby")).not.toBe(settingsDescription);
  await nested.press("Space");
  await help.getByRole("button", { name: "Close keyboard shortcuts" }).click();
  await expect(preference).toBeChecked();
});

test.describe("touch Help motion", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("Settings Help fades without scale after a tap with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.getByRole("button", { name: "Settings" }).tap();
    const settings = page.getByRole("dialog", { name: "Settings" });
    await settings.getByRole("button", { name: "Keyboard shortcuts" }).tap();
    const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(help).toHaveCSS("transition-property", "opacity");
    await expect(help).toHaveCSS("transition-duration", "0.08s");
  });
});

test("Entry Help owns Ctrl+Enter and preserves the draft", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add entry", exact: true }).click();
  const entry = page.getByRole("dialog", { name: "Add entry" });
  await entry.getByLabel("Description").fill("Draft retained");
  const launcher = entry.getByRole("button", { name: "Keyboard shortcuts" });
  await launcher.click();
  const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(help).toHaveCSS("transition-property", "opacity, transform");
  await page.keyboard.press("Control+Enter");
  await expect(help).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
  await expect(launcher).toBeFocused();
  await expect(entry.getByLabel("Description")).toHaveValue("Draft retained");
});
