import { test, expect } from "@playwright/test";
import { interceptGas, seedConnection } from "./gas-fixture";

test("dock links have accessible names and decorative icons", async ({ page }) => {
  await page.goto("/");
  const dock = page.getByRole("navigation", { name: "Main navigation" });
  for (const label of ["Home", "Entries", "Summary"]) {
    const link = dock.getByRole("link", { name: label, exact: true });
    await expect(link).toBeVisible();
    const icon = link.locator("svg");
    await expect(icon).toHaveAttribute("aria-hidden", "true");
    await expect(icon).toHaveCSS("width", "20px");
    await expect(icon).toHaveAttribute("stroke-width", "2");
  }

  const commandIcon = page.getByRole("button", { name: "Commands" }).locator("svg");
  await expect(commandIcon).toHaveCSS("width", "16px");
  await expect(commandIcon).toHaveAttribute("stroke-width", "2");
  const entriesIcon = page.getByRole("link", { name: "All entries", exact: true }).locator("svg");
  await expect(entriesIcon).toHaveCSS("width", "12px");
  await expect(entriesIcon).toHaveAttribute("aria-hidden", "true");
});

test("Home empty latest card opens current Sunday week", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-03T04:00:00Z"));
  await interceptGas(page);
  await seedConnection(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Go to entries" }).filter({ hasText: "No entries yet." }).click();
  await expect(page).toHaveURL(/\/entries\/\?week=2026-11-29/);
});

test("Home links support keyboard navigation to current week and Summary", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-03T04:00:00Z"));
  await interceptGas(page);
  await seedConnection(page);
  await page.goto("/");
  const all = page.getByRole("link", { name: "All entries" });
  await all.focus();
  await expect(all).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/entries\/\?week=2026-11-29/);
  await page.goBack();
  const see = page.getByRole("link", { name: "See all" });
  await see.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/summary\/$/);
  await expect(page.getByText("Funds health").first()).toBeVisible();
  await page.getByRole("link", { name: "Deeper statistics" }).click();
  await expect(
    page.getByRole("link", { name: "Back to Summary" }).first(),
  ).toBeVisible();
});

test("Shift+N restores focus to Add when the page has no focused control", async ({ page }) => {
  await page.goto("/");
  const add = page.getByRole("button", { name: "Add entry", exact: true });
  await expect(add).toBeEnabled();
  await expect(page.locator("body")).toBeFocused();
  await page.keyboard.press("Shift+N");
  await expect(page.getByRole("dialog", { name: "Add entry" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(add).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Add entry" })).toBeVisible();
});

test("desktop labels overlay the page and stay open across portal controls", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 760 });
  await page.goto("/");
  const sidebar = page.locator(".dock-position");
  const add = sidebar.getByRole("button", { name: "Add entry", exact: true });
  const labels = sidebar.locator("button > span:last-child, .dock-label, .desktop-wordmark");
  const geometry = () => page.locator(".topbar, main, .dock-position svg, .sidebar-sync > :first-child")
    .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
  await expect(add).toBeEnabled();
  await expect(sidebar).toHaveCSS("width", "72px");
  await expect(labels).toHaveCount(9);
  const initial = await geometry();
  await add.hover();
  await expect(sidebar).toHaveCSS("width", "216px");
  await expect.poll(() => labels.evaluateAll((items) =>
    items.every((item) => getComputedStyle(item).opacity === "1"),
  )).toBe(true);
  expect(await geometry()).toEqual(initial);
  await sidebar.getByText("Summary", { exact: true }).hover();
  await sidebar.locator(".sidebar-settings").hover();
  await sidebar.locator(".sidebar-sync").hover();
  await expect(sidebar).toHaveCSS("width", "216px");
  await page.keyboard.press("Escape");
  await expect(sidebar).toHaveCSS("width", "72px");
  await page.mouse.move(500, 200);
  await add.hover();
  await page.mouse.move(500, 200);
  await expect(sidebar).toHaveCSS("width", "72px");
  await expect(sidebar.locator(".dock-label").first()).toHaveCSS("opacity", "0");

  await add.focus();
  await expect(sidebar).toHaveCSS("width", "216px");
  await page.keyboard.press("Escape");
  await expect(add).toBeFocused();
  await expect(sidebar).toHaveCSS("width", "72px");
  await page.keyboard.press("Tab");
  await expect(sidebar.locator(".sidebar-command")).toBeFocused();
  await expect(sidebar).toHaveCSS("width", "216px");
  await page.getByRole("main").getByRole("link").first().focus();
  await expect(sidebar).toHaveCSS("width", "72px");
});

test("desktop sidebar retracts its rows and surface together on pointer leave", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const sidebar = page.locator(".dock-position");
  const add = sidebar.getByRole("button", { name: "Add entry", exact: true });
  await expect(add).toBeEnabled();
  const compact = await add.boundingBox();
  await add.hover();
  await sidebar.evaluate(rail => Promise.all(rail.getAnimations({ subtree: true }).map(a => a.finished)));
  const expanded = await add.boundingBox();

  // Sample the exit before it finishes, independently of the test runner's speed.
  await sidebar.evaluate(rail => {
    rail.addEventListener("pointerleave", () => {
      for (const animation of rail.getAnimations({ subtree: true })) {
        animation.pause();
        animation.currentTime = 50;
      }
    }, { once: true });
  });
  await page.mouse.move(500, 200);
  const offset = await sidebar.evaluate(rail =>
    new DOMMatrix(getComputedStyle(rail, "::before").transform).m41,
  );
  expect(offset).toBeLessThan(0);
  expect(offset).toBeGreaterThan(compact!.width - expanded!.width);
  expect(await add.boundingBox()).toEqual(expanded);
  await sidebar.evaluate(rail => rail.getAnimations({ subtree: true }).forEach(a => a.play()));
  await expect.poll(() => add.boundingBox()).toEqual(compact);
});

test.describe("touch-only desktop", () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 768 } });

  test("shows labels and navigates on the first tap", async ({ page }) => {
    await page.goto("/");
    const sidebar = page.locator(".dock-position");
    await expect(sidebar).toHaveCSS("width", "216px");
    await expect(sidebar.locator(".dock-label").first()).toHaveCSS("opacity", "1");
    await sidebar.getByRole("link", { name: "Summary" }).tap();
    await expect(page).toHaveURL(/\/summary\/$/);
  });
});

test("desktop sidebar keeps its icons in place while dialogs are open", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  const sidebar = page.locator(".dock-position");
  // Radix hides the dialog's background from the accessibility tree.
  const add = sidebar.locator(".add-launcher");
  const controls = [add, sidebar.locator("[data-command-launcher]"), sidebar.locator(".dock a").first()];
  const positions = () => Promise.all(controls.map((control) => control.locator("svg").boundingBox()));

  await expect(add).toBeEnabled();
  await expect(add).toBeVisible();
  const initial = await positions();

  for (const [button, title] of [
    ["Add entry", "Add entry"],
    ["Commands", "Command menu"],
    ["Settings", "Settings"],
    [/^Sync status:/, "Sync status"],
  ] as const) {
    const opener = sidebar.getByRole("button", { name: button, exact: true });
    await opener.press("Enter");
    const dialog = page.getByRole("dialog", { name: title, exact: true });
    await expect(dialog).toBeVisible();
    await expect(add).toBeDisabled();
    await expect(add).toBeVisible();
    expect(await positions()).toEqual(initial);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(add).toBeEnabled();
    expect(await positions()).toEqual(initial);
  }
});

for (const width of [390, 1280])
  for (const theme of ["light", "dark"]) {
    test(`navigation and launcher align at ${width} in ${theme}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.addInitScript(
        (value) => localStorage.setItem("theme-preference", value),
        theme,
      );
      await page.goto("/");
      const nav = page.getByRole("navigation", { name: "Main navigation" });
      const links = nav.getByRole("link");
      const boxes = await links.evaluateAll((items) =>
        items.map((item) => item.getBoundingClientRect().toJSON()),
      );
      const dock = (await nav.boundingBox())!;
      const add = (await page
        .getByRole("button", { name: "Add entry" })
        .boundingBox())!;
      expect(
        Math.max(...boxes.map((b) => b.width)) -
          Math.min(...boxes.map((b) => b.width)),
      ).toBeLessThan(2);
      if (width < 1024) {
        expect(add.x + add.width).toBeLessThanOrEqual(dock.x + dock.width + 1);
        expect(add.y).toBeGreaterThanOrEqual(dock.y);
        expect(add.y + add.height).toBeLessThanOrEqual(dock.y + dock.height);
        expect(add.x).toBeGreaterThanOrEqual(boxes[2].x + boxes[2].width);
      } else {
        expect(add.x).toBeGreaterThanOrEqual(dock.x);
        expect(add.x + add.width).toBeLessThanOrEqual(dock.x + dock.width + 1);
        expect(add.y + add.height).toBeLessThan(dock.y);
        expect(boxes[0].y).toBeLessThan(boxes[1].y);
        expect(boxes[1].y).toBeLessThan(boxes[2].y);
      }
      const icon = (await links.first().locator("svg").boundingBox())!;
      const label = (await links.first().locator(".dock-label").boundingBox())!;
      if (width < 1024) {
        expect(icon.y + icon.height).toBeLessThanOrEqual(label.y);
      } else {
        expect(icon.x + icon.width).toBeLessThanOrEqual(label.x);
        expect(icon.x + icon.width / 2).toBe(add.x + add.width / 2);
      }
    });
  }

test("Shell actions move between the desktop sidebar and mobile placements at 1024px", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.goto("/entries/");

  const settings = page.getByRole("button", { name: "Settings", exact: true });
  const headerSettings = page.locator(".header-actions").getByRole("button", { name: "Settings", exact: true });
  const sidebarSettings = page.locator(".dock-position").getByRole("button", { name: "Settings", exact: true });
  const dialog = page.getByRole("dialog", { name: "Settings" });
  const sidebar = page.locator(".dock-position");
  const topbar = page.locator(".topbar");
  const commands = sidebar.getByRole("button", { name: "Commands" });
  const headerCommands = topbar.getByRole("button", { name: "Command menu" });
  const help = page.getByRole("button", { name: "Keyboard shortcuts" });
  const helpDialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  const sync = page.getByRole("button", { name: /^Sync status:/ });

  await expect(commands).toHaveText("Commands");
  await expect(headerCommands).toHaveCount(0);
  await expect(sidebar.getByRole("button", { name: /^Sync status:/ })).toHaveCount(1);
  await expect(sync).toHaveCount(1);
  await expect(sidebar.getByRole("button", { name: "Keyboard shortcuts" })).toBeVisible();
  await help.click();
  await expect(helpDialog).toHaveAccessibleDescription("Entries");
  await helpDialog.getByRole("button", { name: "Close keyboard shortcuts" }).click();
  await expect(help).toBeFocused();

  await expect(sidebarSettings).toBeVisible();
  await expect(settings).toHaveCount(1);
  await sidebarSettings.press("Enter");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sidebarSettings).toBeFocused();

  await sidebarSettings.hover();
  await expect(sidebar).toHaveCSS("width", "216px");
  await page.setViewportSize({ width: 1023, height: 700 });
  await expect(sidebar.locator(".dock-label").first()).toHaveCSS("opacity", "1");
  await expect(sidebarSettings).toHaveCount(0);
  await expect(headerSettings).toBeVisible();
  await expect(settings).toHaveCount(1);
  await expect(commands).toHaveCount(0);
  await expect(headerCommands).toBeVisible();
  await expect(help).toHaveCount(0);
  await expect(sync).toHaveCount(1);
  await expect(sync).toHaveAccessibleName("Sync status: Sync inactive");
  await expect(sync).toHaveCSS("position", "fixed");
  await headerSettings.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Keyboard shortcuts" }).click();
  await expect(helpDialog).toHaveAccessibleDescription("Settings");
  await page.keyboard.press("Escape");
  await expect(helpDialog).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.mouse.move(500, 200);
  await page.setViewportSize({ width: 1024, height: 700 });
  await expect(sidebarSettings).toHaveCount(1);
  await expect(sidebar).toHaveCSS("width", "72px");
  await expect(sync).toHaveCount(1);
});

test("Keyboard navigation can scroll the desktop sidebar without moving its footer", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 320 });
  await page.goto("/");
  const sidebar = page.locator(".dock-position");
  const add = sidebar.getByRole("button", { name: "Add entry" });
  const commands = sidebar.getByRole("button", { name: "Commands" });
  const navigation = sidebar.getByRole("navigation", { name: "Main navigation" });
  const upper = sidebar.locator(".sidebar-navigation");
  const sync = sidebar.getByRole("button", { name: /^Sync status:/ });
  const settings = sidebar.getByRole("button", { name: "Settings" });
  const help = sidebar.getByRole("button", { name: "Keyboard shortcuts" });

  await expect(add).toBeInViewport({ ratio: 1 });
  await expect(commands).toBeInViewport({ ratio: 1 });
  for (const label of ["Home", "Entries", "Summary"]) {
    await expect(navigation.getByRole("link", { name: label, exact: true })).toBeInViewport({ ratio: 1 });
  }
  expect(await upper.evaluate((region) => region.scrollTop)).toBe(0);

  await page.setViewportSize({ width: 1024, height: 260 });
  await add.focus();
  await page.keyboard.press("Tab");
  await expect(commands).toBeFocused();
  const initialFooter = await Promise.all([sync.boundingBox(), settings.boundingBox(), help.boundingBox()]);
  for (const label of ["Home", "Entries", "Summary"]) {
    await page.keyboard.press("Tab");
    const link = navigation.getByRole("link", { name: label, exact: true });
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport({ ratio: 1 });
  }
  expect(await upper.evaluate((region) => region.scrollTop)).toBeGreaterThan(0);
  for (const control of [sync, settings, help]) {
    await page.keyboard.press("Tab");
    await expect(control).toBeFocused();
    await expect(control).toBeInViewport({ ratio: 1 });
    await expect(control).toHaveCSS("outline-style", "solid");
  }
  expect(await Promise.all([sync.boundingBox(), settings.boundingBox(), help.boundingBox()])).toEqual(initialFooter);
});

test.describe("touch controls", () => {
  test.use({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });

  test("shows a subdued fill on touch-down and clears it on cancel", async ({ page }) => {
    await page.goto("/");
    const entries = page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "Entries" });
    const box = (await entries.boundingBox())!;
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const idleFill = await entries.evaluate((link) => getComputedStyle(link).backgroundColor);
    const cdp = await page.context().newCDPSession(page);

    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
    await expect(entries).toHaveAttribute("data-pressed", "");
    await expect(entries).not.toHaveCSS("background-color", idleFill);
    await expect(entries).toHaveCSS("box-shadow", "none");
    await expect(entries).toHaveCSS("-webkit-tap-highlight-color", "rgba(0, 0, 0, 0)");
    await expect(page).toHaveURL(/\/$/);

    await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await expect(entries).toHaveCSS("background-color", idleFill);
    await entries.tap();
    await expect(page).toHaveURL(/\/entries\//);
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`shell and Entries controls give immediate press feedback in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto("/entries/");
      const cdp = await page.context().newCDPSession(page);
      const settings = page.getByRole("button", { name: "Settings" });
      const select = page.getByRole("button", { name: "Enter bulk-select mode" });
      const controls = [
        [settings, "background-color"],
        [page.getByRole("button", { name: /^Sync status:/ }), "background-color"],
        [page.getByRole("button", { name: "Add entry", exact: true }), "opacity"],
        [page.getByRole("button", { name: "Redistribute", exact: true }), "background-color"],
        [select, "background-color"],
        [page.getByRole("button", { name: /^Choose week/ }), "background-color"],
        [page.locator("[data-entry-row]").first(), "opacity"],
      ] as const;

      for (const [control, feedback] of controls) {
        await expect(control).toBeEnabled();
        await control.scrollIntoViewIfNeeded();
        const box = (await control.boundingBox())!;
        const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        const idle = await control.evaluate((element, property) => {
          const style = getComputedStyle(element);
          return { feedback: style.getPropertyValue(property), shadow: style.boxShadow };
        }, feedback);

        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
        await expect(control).toHaveAttribute("data-pressed", "");
        await expect(control).not.toHaveCSS(feedback, idle.feedback);
        await expect(control).toHaveCSS("box-shadow", idle.shadow);
        await expect(control).toHaveCSS("outline-style", "none");
        await expect(control).toHaveCSS("-webkit-tap-highlight-color", "rgba(0, 0, 0, 0)");
        await expect(control).toHaveCSS("user-select", "none");

        await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
        await expect(control).not.toHaveAttribute("data-pressed");
        await expect(control).toHaveCSS(feedback, idle.feedback);
      }

      await expect(page.getByRole("dialog")).toHaveCount(0);
      await settings.tap();
      const dialog = page.getByRole("dialog", { name: "Settings" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("textbox", { name: "GAS URL" })).toHaveCSS("user-select", "auto");
      await dialog.getByRole("button", { name: "Close settings" }).tap();
      await expect(dialog).toBeHidden();
      await select.tap();
      await expect(page.getByRole("checkbox").first()).toBeVisible();
    });
  }
});

test.describe("Small touch screens", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 568 } });

  for (const [screen, path] of [["Home", "/"], ["Summary", "/summary/"]]) {
    test(`${screen} scrolls when swiping up on the content`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("main h1")).toHaveText(screen === "Home" ? "Overview" : screen);

      const touch = await page.context().newCDPSession(page);
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchStart", touchPoints: [{ x: 160, y: 380 }],
      });
      for (const y of [340, 300, 260, 220, 180, 140]) {
        await touch.send("Input.dispatchTouchEvent", {
          type: "touchMove", touchPoints: [{ x: 160, y }],
        });
      }
      await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    });
  }
});

test("Scroll to top follows reduced motion and hides at the top", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 400 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/summary/statistics/");
  await expect(
    page.getByRole("heading", { name: "Where it went" }),
  ).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 350));
  const button = page.getByRole("button", { name: "Scroll to top" });
  await expect(button).toBeVisible();
  await button.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(button).toBeHidden();
});

test("Scroll to top requests an instant jump on Enter with ordinary motion", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 400 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/summary/statistics/");
  await expect(page.getByRole("heading", { name: "Where it went" })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 350));
  const button = page.getByRole("button", { name: "Scroll to top" });
  await expect(button).toBeVisible();
  const behaviors = await page.evaluateHandle(() => {
    const requested: (ScrollBehavior | undefined)[] = [];
    const scrollTo = window.scrollTo.bind(window);
    window.scrollTo = (options?: ScrollToOptions | number, top?: number) => {
      if (typeof options === "number") {
        scrollTo(options, top!);
      } else {
        if (options?.top === 0) requested.push(options.behavior);
        scrollTo(options);
      }
    };
    return requested;
  });

  await button.press("Enter");
  expect(await behaviors.jsonValue()).toEqual(["instant"]);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(button).toBeHidden();
});

test("Back and Forward restore the prior route scroll position", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 400 });
  await page.goto("/summary/statistics/");
  await expect(
    page.getByRole("heading", { name: "Where it went" }),
  ).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 350));
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(200);
  const previous = await page.evaluate(() => window.scrollY);
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Summary" })
    .click();
  await expect(page).toHaveURL(/\/summary\/$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/summary\/statistics\/$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(previous);
  await page.goForward();
  await expect(page).toHaveURL(/\/summary\/$/);
  await expect(
    page.getByRole("link", { name: "Summary", exact: true }),
  ).toHaveAttribute("aria-current", "page");
});
